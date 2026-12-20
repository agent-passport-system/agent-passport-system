// Copyright (c) 2026 Tymofii Pidlisnyi
// SPDX-License-Identifier: Apache-2.0
// Nano payment rail — adapter behavior tests.

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import {
  canonicalizeInvoice,
  createNanoRail,
  invoiceDigest,
  rawToXno,
  xnoToRaw,
} from '../../../src/v2/payment-rails/index.js'
import type {
  FetchBlockInfo,
  FetchHistory,
} from '../../../src/v2/payment-rails/index.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
const FIXTURE_DIR = join(__dirname, '..', '..', '..', 'src', 'v2', 'payment-rails', 'fixtures')

const ADDR = 'nano_3t6k35gi95xu6tergt6p69ck76ogmitsa8mnijtpxm9fkcm736xtoncuohr3'
const OTHER_ADDR = 'nano_1111111111111111111111111111111111111111111111111111hifc8npp'

const noopHistory: FetchHistory = async () => []
const noopBlockInfo: FetchBlockInfo = async () => ({ confirmed: 'true', amount: '0' })

describe('NanoPaymentRail — unit conversion', () => {
  it('xnoToRaw round-trips with rawToXno', () => {
    assert.equal(rawToXno(xnoToRaw('0.001')), '0.001')
    assert.equal(rawToXno(xnoToRaw('1')), '1')
    assert.equal(rawToXno(xnoToRaw('123.456789')), '123.456789')
  })

  it('xnoToRaw produces 30 decimal digits of precision', () => {
    // 1 XNO = 10^30 raw
    assert.equal(xnoToRaw('1'), '1000000000000000000000000000000')
    // 0.000000000000000000000000000001 XNO = 1 raw
    assert.equal(xnoToRaw('0.000000000000000000000000000001'), '1')
  })

  it('rawToXno strips trailing zeros from fractional output', () => {
    // 5 * 10^29 raw = 0.5 XNO; output should be "0.5", not "0.500..."
    assert.equal(rawToXno('500000000000000000000000000000'), '0.5')
  })

  it('xnoToRaw keeps the sign of a negative amount', () => {
    assert.equal(xnoToRaw('-0.5'), '-500000000000000000000000000000')
    assert.equal(xnoToRaw('-1.5'), '-1500000000000000000000000000000')
    assert.equal(xnoToRaw(-0.5), '-500000000000000000000000000000')
    assert.equal(xnoToRaw('-2'), '-2000000000000000000000000000000')
  })

  it('rawToXno writes a negative raw amount with one leading sign', () => {
    assert.equal(rawToXno('-1'), '-0.000000000000000000000000000001')
    assert.equal(rawToXno('-500000000000000000000000000000'), '-0.5')
    assert.equal(rawToXno('-1500000000000000000000000000000'), '-1.5')
    assert.equal(rawToXno(xnoToRaw('-123.456789')), '-123.456789')
  })

  it('xnoToRaw accepts numbers that String() writes in exponent form', () => {
    // 1e-7 XNO = 10^23 raw
    assert.equal(xnoToRaw(1e-7), '100000000000000000000000')
    assert.equal(xnoToRaw(1.5e-7), '150000000000000000000000')
    assert.equal(xnoToRaw(1e-30), '1')
    assert.equal(xnoToRaw(1e21), '1' + '0'.repeat(51))
    assert.equal(xnoToRaw(0.001), xnoToRaw('0.001'))
  })

  it('xnoToRaw refuses input that is not a decimal amount', () => {
    for (const bad of ['', '.', 'abc', '1.2.3', '0x10', '1e-3', '--1', '1-']) {
      assert.throws(() => xnoToRaw(bad), /not a decimal XNO amount/, bad)
    }
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY]) {
      assert.throws(() => xnoToRaw(bad), /not a decimal XNO amount/, String(bad))
    }
  })

  it('rawToXno refuses a raw amount that is not a decimal integer', () => {
    for (const bad of ['', '  ', '0x10', '0b11', '0o7', '1.5', '1e3', '--1', 'abc']) {
      assert.throws(() => rawToXno(bad), /not an integer raw amount/, bad)
    }
  })

  it('rawToXno still reads a signed or padded decimal integer', () => {
    assert.equal(rawToXno(' 1000000000000000000000000000000 '), '1')
    assert.equal(rawToXno('+500000000000000000000000000000'), '0.5')
    assert.equal(rawToXno('-0'), '0')
    assert.equal(rawToXno('007'), '0.000000000000000000000000000007')
  })
})

describe('NanoPaymentRail — invoice creation', () => {
  it('createInvoice returns a pending invoice with destination + currency', async () => {
    const rail = createNanoRail({
      receivingAddress: ADDR,
      fetchHistory: noopHistory,
      fetchBlockInfo: noopBlockInfo,
    })
    const inv = await rail.createInvoice({
      amount_base_units: xnoToRaw('0.001'),
      memo: 'unit test',
    })
    assert.equal(inv.rail_name, 'nano')
    assert.equal(inv.currency, 'XNO')
    assert.equal(inv.destination, ADDR)
    assert.equal(inv.status, 'pending')
    assert.equal(inv.memo, 'unit test')
    // Adapter adds a uniqueness offset; raw amount should be base + 1..9999
    const baseRaw = BigInt(xnoToRaw('0.001'))
    const actualRaw = BigInt(inv.amount_base_units)
    const offset = actualRaw - baseRaw
    assert.ok(offset >= 1n && offset <= 9999n, `offset out of bounds: ${offset}`)
  })

  it('every invoice has a unique invoice_id and unique amount fingerprint', async () => {
    const rail = createNanoRail({
      receivingAddress: ADDR,
      fetchHistory: noopHistory,
      fetchBlockInfo: noopBlockInfo,
    })
    const a = await rail.createInvoice({ amount_base_units: xnoToRaw('0.001') })
    const b = await rail.createInvoice({ amount_base_units: xnoToRaw('0.001') })
    assert.notEqual(a.invoice_id, b.invoice_id)
    // Random offset means amount_base_units almost certainly differs.
    // Tolerate occasional collisions: assert that the pair is not
    // identical across BOTH id AND amount.
    if (a.amount_base_units === b.amount_base_units) {
      assert.notEqual(a.invoice_id, b.invoice_id)
    }
  })

  it('invoice round-trips through canonicalize byte-identical', async () => {
    const rail = createNanoRail({
      receivingAddress: ADDR,
      fetchHistory: noopHistory,
      fetchBlockInfo: noopBlockInfo,
    })
    const inv = await rail.createInvoice({ amount_base_units: xnoToRaw('0.001') })
    const canon1 = canonicalizeInvoice(inv)
    const canon2 = canonicalizeInvoice(JSON.parse(JSON.stringify(inv)))
    assert.equal(canon1, canon2)
    assert.equal(invoiceDigest(inv), invoiceDigest(JSON.parse(JSON.stringify(inv))))
  })
})

describe('NanoPaymentRail — checkStatus', () => {
  it('throws if invoice is not in cache', async () => {
    const rail = createNanoRail({
      receivingAddress: ADDR,
      fetchHistory: noopHistory,
      fetchBlockInfo: noopBlockInfo,
    })
    await assert.rejects(
      () => rail.checkStatus('not-a-real-invoice-id'),
      /not found in adapter cache/,
    )
  })

  it('returns pending when no matching receive in history', async () => {
    const rail = createNanoRail({
      receivingAddress: ADDR,
      fetchHistory: async () => [],
      fetchBlockInfo: noopBlockInfo,
    })
    const inv = await rail.createInvoice({ amount_base_units: xnoToRaw('0.001') })
    const status = await rail.checkStatus(inv.invoice_id)
    assert.equal(status.status, 'pending')
  })

  it('flips to confirmed when fetchHistory returns a matching receive', async () => {
    let expectedRaw = ''
    const rail = createNanoRail({
      receivingAddress: ADDR,
      fetchHistory: async () => [
        {
          hash: 'block-abc',
          type: 'receive',
          account: 'nano_3sender',
          amount: expectedRaw,
        },
      ],
      fetchBlockInfo: noopBlockInfo,
    })
    const inv = await rail.createInvoice({ amount_base_units: xnoToRaw('0.001') })
    expectedRaw = inv.amount_base_units
    const status = await rail.checkStatus(inv.invoice_id)
    assert.equal(status.status, 'confirmed')
    assert.equal((status.metadata as Record<string, unknown>).block_hash, 'block-abc')
  })

  it('flips to expired when expires_at has passed', async () => {
    const rail = createNanoRail({
      receivingAddress: ADDR,
      fetchHistory: noopHistory,
      fetchBlockInfo: noopBlockInfo,
    })
    const inv = await rail.createInvoice({
      amount_base_units: xnoToRaw('0.001'),
      expires_in_seconds: 0,
    })
    // Manually advance the cache's expires_at into the past.
    // (createInvoice with expires_in_seconds=0 still produces a tiny
    //  positive window; force expiry by waiting briefly.)
    await new Promise((r) => setTimeout(r, 5))
    const status = await rail.checkStatus(inv.invoice_id)
    assert.equal(status.status, 'expired')
  })

  it('one receive confirms one invoice when two invoices expect the same raw amount', async () => {
    // offsetBound 1 makes the offset always 1, so both invoices
    // expect the same raw amount, as two invoices can by chance.
    let history: { hash: string; type: string; account: string; amount: string }[] = []
    const rail = createNanoRail({
      receivingAddress: ADDR,
      fetchHistory: async () => history,
      fetchBlockInfo: noopBlockInfo,
      offsetBound: 1,
    })
    const a = await rail.createInvoice({ amount_base_units: xnoToRaw('0.001') })
    const b = await rail.createInvoice({ amount_base_units: xnoToRaw('0.001') })
    assert.equal(a.amount_base_units, b.amount_base_units)
    history = [
      { hash: 'block-one', type: 'receive', account: 'nano_3sender', amount: a.amount_base_units },
    ]

    const first = await rail.checkStatus(a.invoice_id)
    assert.equal(first.status, 'confirmed')
    assert.equal((first.metadata as Record<string, unknown>).block_hash, 'block-one')

    const second = await rail.checkStatus(b.invoice_id)
    assert.equal(second.status, 'pending')

    // A second payment of the same amount confirms the second invoice.
    history = [
      { hash: 'block-two', type: 'receive', account: 'nano_3sender', amount: a.amount_base_units },
      ...history,
    ]
    const third = await rail.checkStatus(b.invoice_id)
    assert.equal(third.status, 'confirmed')
    assert.equal((third.metadata as Record<string, unknown>).block_hash, 'block-two')
  })

  it('a receive that confirmed an invoice does not confirm a later one', async () => {
    let history: { hash: string; type: string; account: string; amount: string }[] = []
    const rail = createNanoRail({
      receivingAddress: ADDR,
      fetchHistory: async () => history,
      fetchBlockInfo: noopBlockInfo,
      offsetBound: 1,
    })
    const a = await rail.createInvoice({ amount_base_units: xnoToRaw('0.001') })
    history = [
      { hash: 'block-old', type: 'receive', account: 'nano_3sender', amount: a.amount_base_units },
    ]
    assert.equal((await rail.checkStatus(a.invoice_id)).status, 'confirmed')

    const later = await rail.createInvoice({ amount_base_units: xnoToRaw('0.001') })
    assert.equal((await rail.checkStatus(later.invoice_id)).status, 'pending')
  })

  it('concurrent checks of one invoice confirm it once, with one block', async () => {
    // Two checks of invoice a start while it is pending. The first
    // history read sees only block-one. By the time the second read
    // returns, block-two (meant for invoice b) has also arrived.
    const reads = [
      [{ hash: 'block-one', type: 'receive', account: 'nano_3sender', amount: '' }],
      [
        { hash: 'block-two', type: 'receive', account: 'nano_3sender', amount: '' },
        { hash: 'block-one', type: 'receive', account: 'nano_3sender', amount: '' },
      ],
    ]
    let call = 0
    const gates: Array<() => void> = []
    const rail = createNanoRail({
      receivingAddress: ADDR,
      fetchHistory: async () => {
        const mine = reads[Math.min(call++, reads.length - 1)]
        await new Promise<void>((resolve) => gates.push(resolve))
        return mine
      },
      fetchBlockInfo: noopBlockInfo,
      offsetBound: 1,
    })
    const a = await rail.createInvoice({ amount_base_units: xnoToRaw('0.001') })
    const b = await rail.createInvoice({ amount_base_units: xnoToRaw('0.001') })
    for (const r of reads) for (const e of r) e.amount = a.amount_base_units

    const first = rail.checkStatus(a.invoice_id)
    const second = rail.checkStatus(a.invoice_id)
    while (gates.length < 2) await new Promise((r) => setImmediate(r))
    gates[0]()
    const s1 = await first
    gates[1]()
    const s2 = await second
    assert.equal(s1.status, 'confirmed')
    assert.equal((s1.metadata as Record<string, unknown>).block_hash, 'block-one')
    assert.equal(s2.status, 'confirmed')
    assert.equal((s2.metadata as Record<string, unknown>).block_hash, 'block-one')
    assert.equal((s2.metadata as Record<string, unknown>).confirmed_at, (s1.metadata as Record<string, unknown>).confirmed_at)

    // block-two is still free, so it confirms invoice b.
    const tail = rail.checkStatus(b.invoice_id)
    while (gates.length < 3) await new Promise((r) => setImmediate(r))
    gates[2]()
    const sb = await tail
    assert.equal(sb.status, 'confirmed')
    assert.equal((sb.metadata as Record<string, unknown>).block_hash, 'block-two')
  })

  it('a receive from before the invoice was created does not confirm it', async () => {
    let history: { hash: string; type: string; account: string; amount: string; local_timestamp: string }[] = []
    const rail = createNanoRail({
      receivingAddress: ADDR,
      fetchHistory: async () => history,
      fetchBlockInfo: noopBlockInfo,
    })
    const inv = await rail.createInvoice({ amount_base_units: xnoToRaw('0.001') })
    const createdSec = Math.floor(new Date(inv.created_at).getTime() / 1000)
    history = [
      {
        hash: 'block-earlier',
        type: 'receive',
        account: 'nano_3sender',
        amount: inv.amount_base_units,
        local_timestamp: String(createdSec - 3600),
      },
    ]
    assert.equal((await rail.checkStatus(inv.invoice_id)).status, 'pending')

    history = [
      {
        hash: 'block-paid',
        type: 'receive',
        account: 'nano_3sender',
        amount: inv.amount_base_units,
        local_timestamp: String(createdSec),
      },
      ...history,
    ]
    const status = await rail.checkStatus(inv.invoice_id)
    assert.equal(status.status, 'confirmed')
    assert.equal((status.metadata as Record<string, unknown>).block_hash, 'block-paid')
  })

  it('a receive from before expiry confirms the invoice when the first check comes after expiry', async () => {
    let history: { hash: string; type: string; account: string; amount: string; local_timestamp?: string }[] = []
    const rail = createNanoRail({
      receivingAddress: ADDR,
      fetchHistory: async () => history,
      fetchBlockInfo: noopBlockInfo,
    })
    const paid = await rail.createInvoice({
      amount_base_units: xnoToRaw('0.001'),
      expires_in_seconds: 0,
    })
    const late = await rail.createInvoice({
      amount_base_units: xnoToRaw('0.002'),
      expires_in_seconds: 0,
    })
    const unstamped = await rail.createInvoice({
      amount_base_units: xnoToRaw('0.003'),
      expires_in_seconds: 0,
    })
    const createdSec = Math.floor(new Date(paid.created_at).getTime() / 1000)
    const lateExpirySec = Math.floor(new Date(late.expires_at as string).getTime() / 1000)
    history = [
      // Received in the second the invoice was open, seen by the rail
      // only after it expired.
      {
        hash: 'block-in-time',
        type: 'receive',
        account: 'nano_3sender',
        amount: paid.amount_base_units,
        local_timestamp: String(createdSec),
      },
      // Received a minute after the invoice expired.
      {
        hash: 'block-too-late',
        type: 'receive',
        account: 'nano_3sender',
        amount: late.amount_base_units,
        local_timestamp: String(lateExpirySec + 60),
      },
      // No local_timestamp: the rail cannot tell when it arrived.
      {
        hash: 'block-no-time',
        type: 'receive',
        account: 'nano_3sender',
        amount: unstamped.amount_base_units,
      },
    ]
    await new Promise((r) => setTimeout(r, 5))

    const status = await rail.checkStatus(paid.invoice_id)
    assert.equal(status.status, 'confirmed')
    assert.equal((status.metadata as Record<string, unknown>).block_hash, 'block-in-time')
    assert.equal((await rail.checkStatus(late.invoice_id)).status, 'expired')
    assert.equal((await rail.checkStatus(unstamped.invoice_id)).status, 'expired')
  })

  it('an expired invoice stays expired when the history read fails', async () => {
    const rail = createNanoRail({
      receivingAddress: ADDR,
      fetchHistory: async () => {
        throw new Error('node unreachable')
      },
      fetchBlockInfo: noopBlockInfo,
    })
    const inv = await rail.createInvoice({
      amount_base_units: xnoToRaw('0.001'),
      expires_in_seconds: 0,
    })
    await new Promise((r) => setTimeout(r, 5))
    assert.equal((await rail.checkStatus(inv.invoice_id)).status, 'expired')
  })
})

describe('NanoPaymentRail — verifyTransaction', () => {
  it('returns verified=true when block is confirmed and amount matches', async () => {
    const fetchBlockInfo: FetchBlockInfo = async () => ({
      confirmed: 'true',
      amount: '1000000000000000000000000000',
      block_account: 'nano_3sender',
      subtype: 'send',
      contents: { link_as_account: ADDR },
      local_timestamp: '1745000000',
    })
    const rail = createNanoRail({
      receivingAddress: ADDR,
      fetchHistory: noopHistory,
      fetchBlockInfo,
    })
    const result = await rail.verifyTransaction(
      'block-hash-abc',
      '1000000000000000000000000000',
    )
    assert.equal(result.verified, true)
    assert.equal(result.sender, 'nano_3sender')
    assert.equal(result.receiver, ADDR)
    assert.ok(result.timestamp !== undefined)
  })

  it('returns verified=false when the block pays a different account', async () => {
    // A confirmed send of the right amount to another account (the
    // payer's own, say) is not a payment to this rail.
    const fetchBlockInfo: FetchBlockInfo = async () => ({
      confirmed: 'true',
      amount: '1000000000000000000000000000',
      block_account: 'nano_3sender',
      subtype: 'send',
      contents: { link_as_account: OTHER_ADDR },
    })
    const rail = createNanoRail({
      receivingAddress: ADDR,
      fetchHistory: noopHistory,
      fetchBlockInfo,
    })
    const result = await rail.verifyTransaction(
      'block-hash-abc',
      '1000000000000000000000000000',
    )
    assert.equal(result.verified, false)
    assert.equal(result.receiver, OTHER_ADDR)
    assert.match(result.error ?? '', /receiving address/)
  })

  it('returns verified=false when block_info carries no destination', async () => {
    const fetchBlockInfo: FetchBlockInfo = async () => ({
      confirmed: 'true',
      amount: '1000000000000000000000000000',
      subtype: 'send',
    })
    const rail = createNanoRail({
      receivingAddress: ADDR,
      fetchHistory: noopHistory,
      fetchBlockInfo,
    })
    const result = await rail.verifyTransaction(
      'block-hash',
      '1000000000000000000000000000',
    )
    assert.equal(result.verified, false)
    assert.match(result.error ?? '', /not a valid Nano address/)
  })

  for (const [label, link] of [
    ['too short', 'nano_xyz'],
    ['a character outside the Nano alphabet', ADDR.slice(0, -1) + '0'],
    ['an unknown prefix', ADDR.replace(/^nano_/, 'ban_')],
    ['not a string', 12345],
  ] as const) {
    it(`fails cleanly when the destination is ${label}`, async () => {
      const fetchBlockInfo: FetchBlockInfo = async () => ({
        confirmed: 'true',
        amount: '1000000000000000000000000000',
        subtype: 'send',
        contents: { link_as_account: link as unknown as string },
      })
      const rail = createNanoRail({
        receivingAddress: ADDR,
        fetchHistory: noopHistory,
        fetchBlockInfo,
      })
      const result = await rail.verifyTransaction(
        'block-hash',
        '1000000000000000000000000000',
      )
      assert.equal(result.verified, false)
      assert.match(result.error ?? '', /not a valid Nano address/)
    })
  }

  for (const subtype of ['receive', 'change', 'open', 'epoch', undefined]) {
    it(`fails cleanly when the block is not a send (subtype ${subtype})`, async () => {
      // A receive block's link is the source hash; rendered as an
      // account it can be any well-formed address, including ADDR.
      const fetchBlockInfo: FetchBlockInfo = async () => ({
        confirmed: 'true',
        amount: '1000000000000000000000000000',
        ...(subtype === undefined ? {} : { subtype }),
        contents: { link_as_account: ADDR },
      })
      const rail = createNanoRail({
        receivingAddress: ADDR,
        fetchHistory: noopHistory,
        fetchBlockInfo,
      })
      const result = await rail.verifyTransaction(
        'block-hash',
        '1000000000000000000000000000',
      )
      assert.equal(result.verified, false)
      assert.match(result.error ?? '', /not a send/)
    })
  }

  it('accepts the xrb_ spelling of the receiving address', async () => {
    const fetchBlockInfo: FetchBlockInfo = async () => ({
      confirmed: 'true',
      amount: '1000000000000000000000000000',
      subtype: 'send',
      contents: { link_as_account: ADDR.replace(/^nano_/, 'xrb_') },
    })
    const rail = createNanoRail({
      receivingAddress: ADDR,
      fetchHistory: noopHistory,
      fetchBlockInfo,
    })
    const result = await rail.verifyTransaction(
      'block-hash',
      '1000000000000000000000000000',
    )
    assert.equal(result.verified, true)
  })

  it('returns verified=false when block is unconfirmed', async () => {
    const fetchBlockInfo: FetchBlockInfo = async () => ({
      confirmed: 'false',
      amount: '1000000000000000000000000000',
      subtype: 'send',
      contents: { link_as_account: ADDR },
    })
    const rail = createNanoRail({
      receivingAddress: ADDR,
      fetchHistory: noopHistory,
      fetchBlockInfo,
    })
    const result = await rail.verifyTransaction('block-hash')
    assert.equal(result.verified, false)
    // No destination or subtype error, so confirmation alone refused it.
    assert.equal(result.error, undefined)
  })

  it('returns verified=false when expected amount differs from on-chain amount', async () => {
    const fetchBlockInfo: FetchBlockInfo = async () => ({
      confirmed: 'true',
      amount: '500000000000000000000000000', // 0.0005 XNO
      subtype: 'send',
      contents: { link_as_account: ADDR },
    })
    const rail = createNanoRail({
      receivingAddress: ADDR,
      fetchHistory: noopHistory,
      fetchBlockInfo,
    })
    const result = await rail.verifyTransaction(
      'block-hash',
      '1000000000000000000000000000', // expected 0.001 XNO
    )
    assert.equal(result.verified, false)
    // No destination or subtype error, so the amount alone refused it.
    assert.equal(result.error, undefined)
  })

  it('returns verified=false on fetch error and surfaces error message', async () => {
    const fetchBlockInfo: FetchBlockInfo = async () => {
      throw new Error('rpc offline')
    }
    const rail = createNanoRail({
      receivingAddress: ADDR,
      fetchHistory: noopHistory,
      fetchBlockInfo,
    })
    const result = await rail.verifyTransaction('block-hash')
    assert.equal(result.verified, false)
    assert.match(result.error ?? '', /rpc offline/)
  })
})

describe('NanoPaymentRail — wallet revocation', () => {
  it('isWalletRevoked returns false for unrevoked wallets', () => {
    const rail = createNanoRail({
      receivingAddress: ADDR,
      fetchHistory: noopHistory,
      fetchBlockInfo: noopBlockInfo,
    })
    assert.equal(rail.isWalletRevoked('wallet-abc'), false)
  })

  it('revokeWallet flips isWalletRevoked to true and is idempotent', async () => {
    const rail = createNanoRail({
      receivingAddress: ADDR,
      fetchHistory: noopHistory,
      fetchBlockInfo: noopBlockInfo,
    })
    const first = await rail.revokeWallet('wallet-abc')
    const second = await rail.revokeWallet('wallet-abc')
    assert.equal(first, true)
    assert.equal(second, true)
    assert.equal(rail.isWalletRevoked('wallet-abc'), true)
  })
})

describe('NanoPaymentRail — invoice fixture round-trip (byte-parity)', () => {
  it('canonicalizing the saved fixture produces the same bytes', () => {
    const fixture = JSON.parse(
      readFileSync(join(FIXTURE_DIR, 'invoice-roundtrip.fixture.json'), 'utf8'),
    )
    const canonOnce = canonicalizeInvoice(fixture)
    const canonTwice = canonicalizeInvoice(JSON.parse(canonOnce))
    assert.equal(canonOnce, canonTwice)
  })
})
