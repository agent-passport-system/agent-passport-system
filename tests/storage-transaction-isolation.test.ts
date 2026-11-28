// Transaction isolation for VolatileBackend. A transaction is all or nothing for its own
// writes, and nothing outside it, read or write, sees or loses state because of it:
// outside calls wait until the transaction ends.

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { VolatileBackend } from '../src/storage/volatile-backend.js'

const delegation = (id: string, spendLimit: number, scope = ['commerce']) =>
  ({ delegationId: id, delegatedTo: 'agent', delegatedBy: 'principal', scope, spendLimit } as any)

function gate() {
  let open!: () => void
  const wait = new Promise<void>((resolve) => { open = resolve })
  return { wait, open }
}

describe('VolatileBackend transaction isolation', () => {
  it('an outside write waiting on a failed transaction survives it', async () => {
    const b = new VolatileBackend()
    await b.putDelegation(delegation('d', 100))
    const g = gate()
    const tx = b.transaction(async () => { await g.wait; throw new Error('fail') })
    const outside = (async () => {
      const r = await b.reserveSpend('d', 90, 'usd')
      return b.commitSpend(r.reservationId!)
    })()
    g.open()
    await assert.rejects(tx, /fail/)
    assert.equal(await outside, true)
    assert.equal(await b.getSpentAmount('d'), 90)
  })

  it('two concurrent successful transactions both keep their changes', async () => {
    const b = new VolatileBackend()
    await b.putDelegation(delegation('d', 100))
    const g = gate()
    const t1 = b.transaction(async (tx) => {
      await g.wait
      const r = await tx.reserveSpend('d', 30, 'usd')
      await tx.commitSpend(r.reservationId!)
    })
    const t2 = b.transaction(async (tx) => {
      const r = await tx.reserveSpend('d', 50, 'usd')
      await tx.commitSpend(r.reservationId!)
    })
    g.open()
    await Promise.all([t1, t2])
    assert.equal(await b.getSpentAmount('d'), 80)
  })

  it('a throwing callback releases the transaction for the next caller', async () => {
    const b = new VolatileBackend()
    await b.putDelegation(delegation('d', 100))
    await assert.rejects(b.transaction(async () => { throw new Error('boom') }), /boom/)
    const done = await Promise.race([
      b.reserveSpend('d', 10, 'usd').then((r) => r.success),
      new Promise((resolve) => setTimeout(() => resolve('timeout'), 1000)),
    ])
    assert.equal(done, true)
  })

  it('a transaction can use the backend itself without waiting on itself', async () => {
    const b = new VolatileBackend()
    await b.putDelegation(delegation('d', 100))
    const result = await Promise.race([
      b.transaction(async (tx) => {
        const r = await tx.reserveSpend('d', 20, 'usd')
        await b.commitSpend(r.reservationId!)
        return b.getSpentAmount('d')
      }),
      new Promise((resolve) => setTimeout(() => resolve('deadlock'), 1000)),
    ])
    assert.equal(result, 20)
  })

  it('a nested transaction is supported: an inner failure undoes only the inner writes', async () => {
    const b = new VolatileBackend()
    await b.putDelegation(delegation('d', 100))
    await b.transaction(async (outer) => {
      const r = await outer.reserveSpend('d', 10, 'usd')
      await outer.commitSpend(r.reservationId!)
      await assert.rejects(b.transaction(async (inner) => {
        const r2 = await inner.reserveSpend('d', 40, 'usd')
        await inner.commitSpend(r2.reservationId!)
        throw new Error('inner')
      }), /inner/)
    })
    assert.equal(await b.getSpentAmount('d'), 10)
  })

  it('a reservation that expires while a commit waits is not committed', async () => {
    const b = new VolatileBackend()
    await b.putDelegation(delegation('d', 100))
    const realNow = Date.now
    let now = 5_000_000
    Date.now = () => now
    try {
      const r = await b.reserveSpend('d', 40, 'usd', 10)
      const g = gate()
      const tx = b.transaction(async () => { await g.wait })
      const commit = b.commitSpend(r.reservationId!)
      now += 11_000
      g.open()
      await tx
      assert.equal(await commit, false)
      assert.equal(await b.getSpentAmount('d'), 0)
    } finally { Date.now = realNow }
  })

  it('an outside read never sees state that a failing transaction later rolls back', async () => {
    const b = new VolatileBackend()
    await b.putDelegation(delegation('d', 100, ['commerce']))
    const g = gate()
    const written = gate()
    const tx = b.transaction(async (t) => {
      await t.putDelegation(delegation('d', 1_000_000, ['admin:*']))
      await t.appendRevocation({ delegationId: 'gone', revokedBy: 'x' } as any)
      written.open()
      await g.wait
      throw new Error('fail')
    })
    // Started after the transaction has written its provisional changes.
    await written.wait
    const seen = Promise.all([b.getDelegation('d'), b.isRevoked('gone'), b.getSpentAmount('d')])
    g.open()
    await assert.rejects(tx, /fail/)
    const [d, revoked] = await seen
    assert.deepEqual(d!.scope, ['commerce'])
    assert.equal(d!.spendLimit, 100)
    assert.equal(revoked, false)
  })

  it('a guarded method that calls another guarded method does not wait on itself', async () => {
    const b = new VolatileBackend()
    const result = await Promise.race([
      b.exportReceipts({} as any).then(() => 'done'),
      new Promise((resolve) => setTimeout(() => resolve('timeout'), 1000)),
    ])
    assert.equal(result, 'done')
  })

  it('work a transaction leaves running after it ends waits like an outside call', async () => {
    const b = new VolatileBackend()
    let detached!: Promise<boolean>
    await b.transaction(async (t) => {
      detached = new Promise((resolve) => setTimeout(resolve, 20)).then(() => t.isRevoked('later'))
    })
    const second = b.transaction(async (t) => {
      await t.appendRevocation({ delegationId: 'later', revokedBy: 'x' } as any)
      await new Promise((resolve) => setTimeout(resolve, 60))
      throw new Error('fail')
    })
    await assert.rejects(second, /fail/)
    assert.equal(await detached, false)
  })

  it('a failed transaction restores a receipt it tombstoned', async () => {
    const b = new VolatileBackend()
    await b.appendReceipt({ receiptId: 'r1', agentId: 'a', action: { type: 'pay', target: 'shop', scopeUsed: 'commerce' }, result: { status: 'success', summary: 'paid' } } as any)
    await assert.rejects(b.transaction(async (t) => { await t.tombstoneReceipt('r1', 'gdpr'); throw new Error('fail') }), /fail/)
    const r = await b.getReceipt('r1')
    assert.equal(r!.tombstoned, undefined)
    assert.equal(r!.result.summary, 'paid')
  })

  it('records go in and come out as copies', async () => {
    const b = new VolatileBackend()
    const input = delegation('d', 10)
    await b.putDelegation(input)
    input.spendLimit = 1e9
    const out = (await b.getDelegation('d'))!
    out.spendLimit = 1e9
    assert.equal((await b.getDelegation('d'))!.spendLimit, 10)
    assert.equal((await b.reserveSpend('d', 1000, 'usd')).success, false)
  })

  it('a failed nested transaction keeps the writes of a nested transaction beside it', async () => {
    const b = new VolatileBackend()
    await b.transaction(async (t) => {
      await Promise.all([
        t.transaction(async (n) => { await new Promise((r) => setTimeout(r, 10)); await n.appendRevocation({ delegationId: 'inner', revokedBy: 'x' } as any); throw new Error('inner') }).catch(() => undefined),
        t.transaction(async (n) => { await n.appendRevocation({ delegationId: 'other', revokedBy: 'x' } as any) }),
      ])
    })
    assert.equal(await b.isRevoked('inner'), false)
    assert.equal(await b.isRevoked('other'), true)
  })

  it('a nested transaction can wait for work its outer transaction does meanwhile', async () => {
    const b = new VolatileBackend()
    await b.putAgent({ agentId: 'x' } as any)
    const result = await Promise.race([
      b.transaction(async (t) => {
        let found!: (v: unknown) => void
        const later = new Promise((r) => { found = r })
        const nested = t.transaction(async () => later)
        found(await t.getAgent('x'))
        setTimeout(() => { void b.getAgent('x') }, 0)
        return nested
      }).then(() => 'done'),
      new Promise((resolve) => setTimeout(() => resolve('timeout'), 1000)),
    ])
    assert.equal(result, 'done')
  })

  it('a checkpoint callback that never settles holds up only the call that created the checkpoint', async () => {
    const b = new VolatileBackend()
    b.onCheckpoint(() => new Promise<void>(() => {}))
    const key = 'a'.repeat(64)
    void b.createCheckpoint('gw', key).catch(() => undefined)
    const result = await Promise.race([
      b.getAgent('x').then(() => 'done'),
      new Promise((resolve) => setTimeout(() => resolve('timeout'), 1000)),
    ])
    assert.equal(result, 'done')
  })

  it('checkpoint callbacks run after the transaction commits and not after a rollback', async () => {
    const b = new VolatileBackend()
    const seen: number[] = []
    b.onCheckpoint(async (_root, seq) => { seen.push(seq) })
    const key = 'a'.repeat(64)
    await assert.rejects(b.transaction(async (t) => { await t.createCheckpoint('gw', key); throw new Error('fail') }), /fail/)
    assert.deepEqual(seen, [])
    let duringTx = -1
    await b.transaction(async (t) => { await t.createCheckpoint('gw', key); duringTx = seen.length })
    assert.equal(duringTx, 0)
    assert.deepEqual(seen, [1])
  })

  it('a data method called through the prototype takes the lock', async () => {
    const b = new VolatileBackend()
    const written = gate(); const g = gate()
    const tx = b.transaction(async (t) => { await t.putAgent({ agentId: 'x' } as any); written.open(); await g.wait; throw new Error('fail') })
    await written.wait
    const seen = VolatileBackend.prototype.getAgent.call(b, 'x')
    g.open()
    await assert.rejects(tx, /fail/)
    assert.equal(await seen, null)
  })

  it('a nested transaction the outer one does not await still ends before outside calls run', async () => {
    const b = new VolatileBackend()
    let nested!: Promise<unknown>
    await b.transaction(async (t) => {
      nested = t.transaction(async (n) => {
        await new Promise((r) => setTimeout(r, 30))
        await n.putAgent({ agentId: 'provisional' } as any)
        await new Promise((r) => setTimeout(r, 30))
        throw new Error('nested')
      }).catch(() => undefined)
    })
    const seen = b.getAgent('provisional')
    await b.putAgent({ agentId: 'outside' } as any)
    await nested
    assert.equal(await seen, null)
    assert.notEqual(await b.getAgent('outside'), null)
  })

  it('an outer rollback also undoes a nested transaction it did not await', async () => {
    const b = new VolatileBackend()
    await assert.rejects(b.transaction(async (t) => {
      void t.transaction(async (n) => {
        await new Promise((r) => setTimeout(r, 20))
        await n.putAgent({ agentId: 'nested' } as any)
      })
      throw new Error('outer')
    }), /outer/)
    assert.equal(await b.getAgent('nested'), null)
  })
})
