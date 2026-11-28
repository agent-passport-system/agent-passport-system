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
})
