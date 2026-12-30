// A reservation counts against the limit until it is committed or released, whatever its age.
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { VolatileBackend } from '../src/storage/volatile-backend.js'
import { generateKeyPair } from '../src/crypto/keys.js'

const delegation = (spendLimit: number, extra: object = {}): any => ({ delegationId: 'd', spendLimit, ...extra })

// The clock is replaced so that a lifetime can end without waiting.
async function at(run: (b: VolatileBackend, clock: { now: number }) => Promise<void>): Promise<void> {
  const realNow = Date.now
  const clock = { now: 1_000_000_000 }
  Date.now = () => clock.now
  try {
    const b = new VolatileBackend()
    await b.putDelegation(delegation(100))
    await run(b, clock)
  } finally { Date.now = realNow }
}
const full = async (b: VolatileBackend): Promise<void> => {
  assert.equal((await b.reserveSpend('d', 1, 'usd')).success, false, 'no capacity is left')
}

describe('spend reservation lifetime', () => {
  it('holds capacity just before, at and long after the end of the default lifetime', () => at(async (b, clock) => {
    const r = await b.reserveSpend('d', 100, 'usd')
    for (const ms of [29_999, 1, 1, 365 * 86_400_000]) { clock.now += ms; await full(b) }
    assert.equal(await b.commitSpend(r.reservationId!), true)
    assert.equal(await b.getSpentAmount('d'), 100)
  }))

  it('holds capacity when the clock goes back', () => at(async (b, clock) => {
    const r = await b.reserveSpend('d', 100, 'usd', 10)
    clock.now += 20_000; await full(b)
    clock.now -= 500_000; await full(b)
    assert.equal(await b.commitSpend(r.reservationId!), true)
  }))

  it('a reservation with a lifetime of zero can be committed', () => at(async (b, clock) => {
    const r = await b.reserveSpend('d', 100, 'usd', 0)
    clock.now += 1; await full(b)
    assert.equal(await b.commitSpend(r.reservationId!), true)
    assert.equal(await b.getSpentAmount('d'), 100)
  }))

  it('pruning, rebuilding, a checkpoint, close and initialize do not return capacity', () => at(async (b, clock) => {
    const r = await b.reserveSpend('d', 100, 'usd', 10)
    clock.now += 60_000
    await b.pruneExpired(); await full(b)
    await b.rebuildDerivedState(); await full(b)
    await b.createCheckpoint('gw', generateKeyPair().privateKey); await full(b)
    await b.close(); await b.initialize(); await full(b)
    assert.equal(await b.commitSpend(r.reservationId!), true)
  }))

  it('a release after the lifetime and after pruning returns the capacity', () => at(async (b, clock) => {
    const r = await b.reserveSpend('d', 100, 'usd', 10)
    clock.now += 60_000
    await b.pruneExpired(); await full(b)
    assert.equal(await b.releaseSpend(r.reservationId!), true)
    assert.equal(await b.commitSpend(r.reservationId!), false)
    assert.equal((await b.reserveSpend('d', 100, 'usd')).success, true)
  }))

  it('a rolled back release or commit leaves an old reservation holding its capacity', () => at(async (b, clock) => {
    const r = await b.reserveSpend('d', 100, 'usd', 10)
    clock.now += 60_000
    for (const end of ['releaseSpend', 'commitSpend'] as const) {
      await assert.rejects(b.transaction(async (outer) => {
        await (outer as VolatileBackend).transaction(async (inner) => { assert.equal(await inner[end](r.reservationId!), true) })
        throw new Error('fail')
      }), /fail/)
      await full(b)
      assert.equal(await b.getSpentAmount('d'), 0)
    }
    assert.equal(await b.commitSpend(r.reservationId!), true)
    assert.equal(await b.getSpentAmount('d'), 100)
  }))

  it('concurrent late commits and a release take effect once', () => at(async (b, clock) => {
    const r = await b.reserveSpend('d', 100, 'usd', 10)
    clock.now += 60_000
    const id = r.reservationId!
    const results = await Promise.all([b.commitSpend(id), b.releaseSpend(id), b.commitSpend(id)])
    assert.equal(results.filter(Boolean).length, 1)
    assert.equal(await b.getSpentAmount('d'), 100)
  }))

  it('a commit records spend that was reserved under an earlier, higher limit', () => at(async (b, clock) => {
    const r = await b.reserveSpend('d', 100, 'usd', 10)
    await b.putDelegation(delegation(10))
    clock.now += 60_000
    assert.equal(await b.commitSpend(r.reservationId!), true, 'the action may have happened, so it is recorded')
    assert.equal(await b.getSpentAmount('d'), 100)
    await full(b)
  }))

  // Amounts are JavaScript numbers. These two cases record what that means for decimals.
  it('decimal amounts can be refused although they add up to the limit', () => at(async (b) => {
    await b.putDelegation(delegation(0.3))
    assert.equal((await b.reserveSpend('d', 0.1, 'usd')).success, true)
    assert.equal((await b.reserveSpend('d', 0.2, 'usd')).success, false)
  }))

  it('decimal amounts committed in another order can end just above the limit', () => at(async (b) => {
    await b.putDelegation(delegation(0.6))
    const ids: string[] = []
    for (const amount of [0.3, 0.2, 0.1]) ids.push((await b.reserveSpend('d', amount, 'usd')).reservationId!)
    for (const id of ids.reverse()) assert.equal(await b.commitSpend(id), true)
    assert.equal(await b.getSpentAmount('d'), 0.6000000000000001)
  }))
})
