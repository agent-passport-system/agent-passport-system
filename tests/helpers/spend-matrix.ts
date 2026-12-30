// Shared numerical matrix for StorageBackend spend accounting. It uses only the public
// storage interface, so the same cases run against every backend.
//
// Checked in these cases, with a limit that does not change and amounts that a JavaScript
// number holds exactly: committed and pending spend stay finite and non-negative, their sum
// stays within the limit, and a refusal leaves both as they were.

import assert from 'node:assert/strict'

export interface SpendBackend {
  putDelegation(d: unknown): Promise<void>
  reserveSpend(delegationId: string, amount: number, currency: string, ttlSeconds?: number):
    Promise<{ success: boolean; reservationId?: string }>
  commitSpend(reservationId: string): Promise<boolean>
  releaseSpend(reservationId: string): Promise<boolean>
  getSpentAmount(delegationId: string): Promise<number>
}

export interface MatrixCase { name: string; run: (make: () => Promise<SpendBackend>) => Promise<void> }

async function withDelegation(make: () => Promise<SpendBackend>, spendLimit: unknown) {
  const b = await make()
  await b.putDelegation({
    delegationId: 'd', delegatedTo: 'agent', delegatedBy: 'principal', scope: ['commerce'],
    spendLimit, expiresAt: '2099-01-01T00:00:00.000Z', createdAt: '2026-01-01T00:00:00.000Z',
  })
  return b
}

/** Check that the remaining capacity is exactly `rest`: reserving `rest` succeeds and one
 * more fails. The probe reservation is released again, so state ends as it started. */
async function assertRemaining(b: SpendBackend, rest: number, where: string) {
  if (rest > 0) {
    const fits = await b.reserveSpend('d', rest, 'usd')
    assert.equal(fits.success, true, `${where}: ${rest} should still fit`)
    const over = await b.reserveSpend('d', 1, 'usd')
    assert.equal(over.success, false, `${where}: capacity should be exactly ${rest}`)
    assert.equal(await b.releaseSpend(fits.reservationId!), true, `${where}: release probe`)
  } else {
    assert.equal((await b.reserveSpend('d', 1, 'usd')).success, false, `${where}: no capacity left`)
  }
}

const refusedAmounts: [string, unknown][] = [
  ['NaN', NaN], ['Infinity', Infinity], ['-Infinity', -Infinity], ['negative', -500],
  ['numeric string', '50'], ['null', null], ['undefined', undefined], ['object', {}],
  ['above max safe integer', Number.MAX_SAFE_INTEGER + 2],
]

export const spendMatrix: MatrixCase[] = [
  ...refusedAmounts.map(([label, amount]): MatrixCase => ({
    name: `amount ${label} is refused and changes nothing`,
    run: async (make) => {
      const b = await withDelegation(make, 100)
      const held = await b.reserveSpend('d', 30, 'usd')
      assert.equal(held.success, true)
      const r = await b.reserveSpend('d', amount as number, 'usd')
      assert.equal(r.success, false, label)
      assert.equal(await b.getSpentAmount('d'), 0)
      await assertRemaining(b, 70, label)
    },
  })),
  {
    name: 'amount zero follows the existing contract (accepted, charges nothing)',
    run: async (make) => {
      const b = await withDelegation(make, 100)
      const r = await b.reserveSpend('d', 0, 'usd')
      assert.equal(r.success, true)
      assert.equal(await b.commitSpend(r.reservationId!), true)
      assert.equal(await b.getSpentAmount('d'), 0)
      await assertRemaining(b, 100, 'zero')
    },
  },
  {
    name: 'exactly the remaining limit is accepted and one more is refused',
    run: async (make) => {
      const b = await withDelegation(make, 100)
      const a = await b.reserveSpend('d', 60, 'usd')
      assert.equal(await b.commitSpend(a.reservationId!), true)
      assert.equal((await b.reserveSpend('d', 41, 'usd')).success, false)
      const c = await b.reserveSpend('d', 40, 'usd')
      assert.equal(c.success, true)
      assert.equal((await b.reserveSpend('d', 1, 'usd')).success, false)
      assert.equal(await b.commitSpend(c.reservationId!), true)
      assert.equal(await b.getSpentAmount('d'), 100)
    },
  },
  {
    name: 'fractional amounts keep working under the limit',
    run: async (make) => {
      const b = await withDelegation(make, 1)
      const a = await b.reserveSpend('d', 0.25, 'usd')
      const c = await b.reserveSpend('d', 0.5, 'usd')
      assert.equal(a.success && c.success, true)
      assert.equal((await b.reserveSpend('d', 0.5, 'usd')).success, false)
      assert.equal(await b.commitSpend(a.reservationId!), true)
      assert.equal(await b.getSpentAmount('d'), 0.25)
    },
  },
  ...([['NaN', NaN], ['negative', -1], ['Infinity', Infinity], ['string', '100'], ['null', null]] as [string, unknown][])
    .map(([label, limit]): MatrixCase => ({
      name: `stored limit ${label} fails closed`,
      run: async (make) => {
        const b = await withDelegation(make, limit)
        assert.equal((await b.reserveSpend('d', 1, 'usd')).success, false, label)
        assert.equal(await b.getSpentAmount('d'), 0)
      },
    })),
  {
    name: 'no stored limit keeps its meaning (no cap)',
    run: async (make) => {
      const b = await withDelegation(make, undefined)
      const r = await b.reserveSpend('d', 1_000_000, 'usd')
      assert.equal(r.success, true)
      assert.equal(await b.commitSpend(r.reservationId!), true)
      assert.equal(await b.getSpentAmount('d'), 1_000_000)
    },
  },
  {
    name: 'a total past the safe integer range is refused',
    run: async (make) => {
      const b = await withDelegation(make, undefined)
      const a = await b.reserveSpend('d', Number.MAX_SAFE_INTEGER - 1, 'usd')
      assert.equal(a.success, true)
      assert.equal((await b.reserveSpend('d', 10, 'usd')).success, false)
    },
  },
  {
    name: 'reservation lifetime zero still holds capacity until it is released',
    run: async (make) => {
      const b = await withDelegation(make, 100)
      const r = await b.reserveSpend('d', 50, 'usd', 0)
      assert.equal(r.success, true)
      assert.equal((await b.reserveSpend('d', 51, 'usd')).success, false)
      assert.equal(await b.releaseSpend(r.reservationId!), true)
      assert.equal(await b.getSpentAmount('d'), 0)
      await assertRemaining(b, 100, 'ttl zero')
    },
  },
  ...([['NaN', NaN], ['negative', -5], ['Infinity', Infinity], ['huge finite', 1e306]] as [string, number][])
    .map(([label, ttl]): MatrixCase => ({
      name: `reservation lifetime ${label} is refused and changes nothing`,
      run: async (make) => {
        const b = await withDelegation(make, 100)
        assert.equal((await b.reserveSpend('d', 50, 'usd', ttl)).success, false, label)
        await assertRemaining(b, 100, `ttl ${label}`)
      },
    })),
  {
    name: 'a repeated commit is not counted twice',
    run: async (make) => {
      const b = await withDelegation(make, 100)
      const r = await b.reserveSpend('d', 40, 'usd')
      assert.equal(await b.commitSpend(r.reservationId!), true)
      assert.equal(await b.commitSpend(r.reservationId!), false)
      assert.equal(await b.getSpentAmount('d'), 40)
      await assertRemaining(b, 60, 'repeat commit')
    },
  },
  {
    name: 'a released reservation cannot be committed and frees its capacity',
    run: async (make) => {
      const b = await withDelegation(make, 100)
      const r = await b.reserveSpend('d', 70, 'usd')
      assert.equal(await b.releaseSpend(r.reservationId!), true)
      assert.equal(await b.commitSpend(r.reservationId!), false)
      assert.equal(await b.getSpentAmount('d'), 0)
      await assertRemaining(b, 100, 'released')
    },
  },
  {
    name: 'an unknown reservation id changes nothing',
    run: async (make) => {
      const b = await withDelegation(make, 100)
      assert.equal(await b.commitSpend('res_missing'), false)
      assert.equal(await b.releaseSpend('res_missing'), false)
      await assertRemaining(b, 100, 'unknown id')
    },
  },
]

export async function runSpendMatrix(make: () => Promise<SpendBackend>):
    Promise<{ name: string; ok: boolean; error?: string }[]> {
  const out: { name: string; ok: boolean; error?: string }[] = []
  for (const c of spendMatrix) {
    try { await c.run(make); out.push({ name: c.name, ok: true }) }
    catch (e) { out.push({ name: c.name, ok: false, error: (e as Error).message.split('\n')[0] }) }
  }
  return out
}
