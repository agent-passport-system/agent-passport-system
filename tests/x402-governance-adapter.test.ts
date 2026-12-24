import { afterEach, describe, it, mock } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { verifyTypedData } from 'viem'
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts'
import {
  createX402GovernanceAdapter, TRANSFER_TYPES, type X402CommerceDelegation, type X402GovernanceConfig,
} from '../integrations/x402-adapter/x402-governance.js'

// Keys are made for this run. Signatures are real EIP-712 signatures, checked by viem.
const payer = privateKeyToAccount(generatePrivateKey()), stranger = privateKeyToAccount(generatePrivateKey())
const addr = (n: number) => ('0x' + n.toString(16).padStart(40, '0')) as `0x${string}`
const TOKEN = { chainId: 8453, address: addr(0xabcdef), name: 'USD Coin', version: '2' }
const SELLER = addr(0x5e11e4), OTHER = addr(0xbad)
const offer = (f: object = {}) => ({ scheme: 'exact', network: 'base', asset: TOKEN.address, payTo: SELLER, maxAmountRequired: '500000', ...f })
const delegation = (f: Partial<X402CommerceDelegation> = {}): X402CommerceDelegation => ({
  id: 'd1', principalId: 'p', scopes: ['x402'], network: 'base', token: TOKEN, spendLimit: '1000000',
  approvedMerchants: [SELLER], expiresAt: '2099-01-01T00:00:00Z', ...f })
const make = (config: Partial<X402GovernanceConfig> = {}) => createX402GovernanceAdapter({
  payer: payer.address, delegations: [delegation()], maxValiditySeconds: 300,
  verifyTypedData: d => verifyTypedData(d), isActive: async () => true, ...config })

interface Changes { auth?: object; after?: object; domain?: object; top?: object; by?: typeof payer }
/** Signs the offer. `auth` and `domain` change what is signed, `after` and `top` change it after signing. */
async function sign(d: any, c: Changes = {}) {
  const now = Math.floor(Date.now() / 1000)
  const a: any = { from: payer.address, to: d.payTo, value: d.maxAmountRequired, validAfter: String(now - 60),
    validBefore: String(now + 120), nonce: generatePrivateKey(), ...c.auth }
  const signature = await (c.by ?? payer).signTypedData({
    domain: { name: TOKEN.name, version: TOKEN.version, chainId: TOKEN.chainId, verifyingContract: TOKEN.address, ...c.domain } as any,
    types: TRANSFER_TYPES, primaryType: 'TransferWithAuthorization',
    message: { ...a, value: BigInt(a.value), validAfter: BigInt(a.validAfter), validBefore: BigInt(a.validBefore) } })
  return encode({ x402Version: 1, scheme: d.scheme, network: d.network, payload: { signature, authorization: { ...a, ...c.after } }, ...c.top })
}
const encode = (v: unknown) => Buffer.from(JSON.stringify(v)).toString('base64')
const v1 = (...accepts: unknown[]) => ({ x402Version: 1, accepts })

type Paid = (res: import('node:http').ServerResponse, req: import('node:http').IncomingMessage) => void
async function run(body: unknown, o: { signer?: (d: any) => unknown; adapter?: ReturnType<typeof make>; paid?: Paid } = {}) {
  const adapter = o.adapter ?? make(), received: string[] = []
  let asked = 0
  const server = createServer((req, res) => {
    const payment = req.headers['x-payment']
    if (payment) { received.push(String(payment)); (o.paid ?? (r => { r.end('paid') }))(res, req); return }
    res.statusCode = 402
    res.end(typeof body === 'string' ? body : JSON.stringify(body))
  })
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done))
  try {
    const { response, record } = await adapter.governedFetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/`,
      { paymentSigner: async d => { asked++; return (o.signer ?? sign)(d) as string } })
    return { response, record: record!, asked, received, counted: adapter.getSpendSummary()[0].counted, adapter }
  } finally { server.closeAllConnections(); server.close() }
}
const stages = (r: any) => [r.record.policy, r.record.signature, r.record.authorityAtDispatch, r.record.dispatch]

afterEach(() => mock.timers.reset())

describe('x402 governance adapter: what is paid', () => {
  it('pays an offer inside the limit with a signature that verifies', async () => {
    const r = await run(v1(offer()))
    assert.deepEqual(stages(r), ['approved', 'verified', 'active', 'response_received'])
    assert.deepEqual([r.asked, r.received.length, r.counted, r.response!.status], [1, 1, '500000', 200])
  })
  it('pays exactly the limit, and ignores the seller\'s display price and token details', async () => {
    const r = await run(v1(offer({ price: '$900', maxAmountRequired: '1000000', extra: { name: 'Fake', version: '9' } })))
    assert.deepEqual([r.received.length, r.counted], [1, '1000000'])
  })
  it('sends only the values it verified', async () => {
    const r = await run(v1(offer()), { signer: d => sign(d, { top: { note: 'added' }, after: { extra: 'added' } }) })
    const sent = JSON.parse(Buffer.from(r.received[0], 'base64').toString())
    assert.deepEqual(Object.keys(sent), ['x402Version', 'scheme', 'network', 'payload'])
    assert.deepEqual(Object.keys(sent.payload.authorization), ['from', 'to', 'value', 'validAfter', 'validBefore', 'nonce'])
  })
  it('uses the type string of EIP-3009', () => {
    const fields = TRANSFER_TYPES.TransferWithAuthorization.map(f => `${f.type} ${f.name}`).join(',')
    assert.equal(fields, 'address from,address to,uint256 value,uint256 validAfter,uint256 validBefore,bytes32 nonce')
  })
})

describe('x402 governance adapter: refused before signing', () => {
  for (const [name, fields, reason] of [
    ['a low display price with an amount over the limit', { price: '$0.01', maxAmountRequired: '5000000000' }, /exceed/],
    ['an unreadable display price with an amount over the limit', { price: 'free', maxAmountRequired: '5000000000' }, /exceed/],
    ['one unit over the limit', { maxAmountRequired: '1000001' }, /exceed/],
    ['no amount', { maxAmountRequired: undefined }, /whole number/],
    ['a negative amount', { maxAmountRequired: '-1' }, /whole number/],
    ['a decimal amount', { maxAmountRequired: '0.5' }, /whole number/],
    ['an amount in exponent form', { maxAmountRequired: '1e3' }, /whole number/],
    ['a number instead of a string', { maxAmountRequired: 500000 }, /whole number/],
    ['a second amount field', { amount: '1' }, /amount field/],
    ['another scheme', { scheme: 'upto' }, /scheme/],
    ['another token', { asset: OTHER }, /No unexpired delegation/],
    ['another network', { network: 'base-sepolia' }, /No unexpired delegation/],
    ['another recipient', { payTo: OTHER }, /not approved/],
  ] as const) it(name, async () => {
    const r = await run(v1(offer(fields)))
    assert.deepEqual(stages(r), ['refused', 'not_requested', 'not_checked', 'not_sent'])
    assert.match(r.record.reason, reason)
    assert.deepEqual([r.asked, r.received.length, r.counted, r.response!.status, r.response!.bodyUsed], [0, 0, '0', 402, false])
  })
  for (const [name, body] of Object.entries({
    'a body that is not JSON': 'nope', 'an empty list of offers': v1(), 'an offer that is null': v1(null),
    'a version 2 body': { x402Version: 2, accepts: [offer()] },
  })) it(name, async () => {
    const r = await run(body)
    assert.deepEqual([r.record.policy, r.asked], ['refused', 0])
  })
  it('an expired delegation', async () => {
    const r = await run(v1(offer()), { adapter: make({ delegations: [delegation({ expiresAt: '2020-01-01T00:00:00Z' })] }) })
    assert.deepEqual([r.record.policy, r.asked], ['refused', 0])
  })
})

describe('x402 governance adapter: signed, but not sent', () => {
  const now = () => Math.floor(Date.now() / 1000)
  const cases: Record<string, [Changes | ((d: any) => unknown), RegExp]> = {
    'a signature for another token': [{ domain: { verifyingContract: OTHER } }, /does not verify/],
    'a signature for another chain': [{ domain: { chainId: 1 } }, /does not verify/],
    'a signature for another token name': [{ domain: { name: 'Other' } }, /does not verify/],
    'a signature for another token version': [{ domain: { version: '1' } }, /does not verify/],
    'a signature by another key': [{ by: stranger }, /does not verify/],
    'a larger signed amount shown as the approved one': [{ auth: { value: '5000000000' }, after: { value: '500000' } }, /does not verify/],
    'another signed recipient shown as the approved one': [{ auth: { to: OTHER }, after: { to: SELLER } }, /does not verify/],
    'a nonce changed after signing': [{ after: { nonce: '0x' + '1'.repeat(64) } }, /does not verify/],
    'a validity period changed after signing': [{ after: { validBefore: String(now() + 200) } }, /does not verify/],
    'a larger amount': [{ auth: { value: '5000000000' } }, /amount is different/],
    'another recipient': [{ auth: { to: OTHER } }, /recipient is different/],
    'another payer, validly signed by that payer': [{ auth: { from: stranger.address }, by: stranger }, /payer is different/],
    'another network name': [{ top: { network: 'base-sepolia' } }, /network is different/],
    'a payment that is not valid yet': [{ auth: { validAfter: String(now() + 100) } }, /not valid now/],
    'a payment that has expired': [{ auth: { validBefore: String(now() - 1) } }, /not valid now/],
    'a payment that stays valid for too long': [{ auth: { validBefore: String(now() + 3600) } }, /too long/],
    'text that is not a payment': [() => 'signature', /no EIP-3009/],
    'nothing': [() => undefined, /no EIP-3009/],
    'an error': [() => { throw new Error('no key') }, /signer failed/],
  }
  for (const [name, [change, reason]] of Object.entries(cases)) it(name, async () => {
    const r = await run(v1(offer()), { signer: typeof change === 'function' ? change : d => sign(d, change) })
    assert.deepEqual(stages(r), ['approved', 'refused', 'not_checked', 'not_sent'])
    assert.match(r.record.reason, reason)
    assert.deepEqual([r.asked, r.received.length, r.counted, r.response!.status], [1, 0, '500000', 402])
  })
  for (const [name, verify] of Object.entries({
    'a verifier that throws': async () => { throw new Error('offline') },
    'a verifier that answers with something other than true': async () => 'yes' as any,
  })) it(name, async () => {
    const r = await run(v1(offer()), { adapter: make({ verifyTypedData: verify }) })
    assert.deepEqual([r.record.signature, r.received.length], ['refused', 0])
  })
  it('a payment that outlives the delegation', async () => {
    const adapter = make({ delegations: [delegation({ expiresAt: new Date(Date.now() + 60_000).toISOString() })] })
    const r = await run(v1(offer()), { adapter })
    assert.match(r.record.reason, /outlives/)
    assert.equal(r.received.length, 0)
  })
})

describe('x402 governance adapter: permission when the payment is sent', () => {
  for (const [name, isActive] of Object.entries<() => Promise<boolean>>({
    'withdrawn while signing': async () => false,
    'status unavailable': async () => { throw new Error('offline') },
    'an answer other than true': async () => 1 as any,
  })) it(`does not send: ${name}`, async () => {
    const r = await run(v1(offer()), { adapter: make({ isActive }) })
    assert.deepEqual(stages(r), ['approved', 'verified', 'refused', 'not_sent'])
    assert.equal(r.received.length, 0)
  })
  it('asks about the delegation after signing', async () => {
    const order: string[] = []
    await run(v1(offer()), {
      adapter: make({ isActive: async id => { order.push(`active ${id}`); return true } }),
      signer: d => { order.push('sign'); return sign(d) } })
    assert.deepEqual(order, ['sign', 'active d1'])
  })
  it('does not send a payment that expires while the status is being checked', async () => {
    mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-24T12:00:00Z') })
    const r = await run(v1(offer()), { adapter: make({ isActive: async () => { mock.timers.setTime(Date.now() + 121_000); return true } }) })
    assert.deepEqual(stages(r), ['approved', 'verified', 'refused', 'not_sent'])
    assert.match(r.record.reason, /not valid now/)
  })
})

describe('x402 governance adapter: what the record claims', () => {
  it('never claims settlement, and keeps the seller\'s report apart', async () => {
    const paid: Paid = res => { res.setHeader('X-PAYMENT-RESPONSE', encode({ success: true, transaction: '0xabc' })); res.end('paid') }
    const r = await run(v1(offer()), { paid })
    assert.equal(r.record.settlement, 'not_established')
    assert.deepEqual(r.record.sellerReport, { success: true, transaction: '0xabc' })
  })
  it('records a seller that refuses the payment', async () => {
    const r = await run(v1(offer()), { paid: res => { res.statusCode = 402; res.end() } })
    assert.deepEqual([r.record.dispatch, r.response!.status, r.record.sellerReport], ['response_received', 402, undefined])
  })
  it('says unknown when the connection breaks after the payment was sent', async () => {
    const r = await run(v1(offer()), { paid: res => { res.destroy() } })
    assert.deepEqual([r.record.dispatch, r.response, r.received.length, r.counted], ['unknown', null, 1, '500000'])
  })
  it('says unknown for a redirect, and does not follow it with the payment', async () => {
    const r = await run(v1(offer()), { paid: res => { res.statusCode = 307; res.setHeader('location', '/elsewhere'); res.end() } })
    assert.deepEqual([r.record.dispatch, r.received.length], ['unknown', 1])
  })
  it('keeps one unchangeable record per attempt', async () => {
    const r = await run(v1(offer()))
    assert.throws(() => { (r.record as any).settlement = 'confirmed' }, TypeError)
    assert.deepEqual(r.adapter.getRecords(), [r.record])
  })
})

describe('x402 governance adapter: a dependency that does not answer', () => {
  for (const name of ['paymentSigner', 'verifyTypedData', 'isActive'] as const) it(`sends nothing and records nothing while ${name} is pending`, async () => {
    let release = () => {}, reached = () => {}
    const waiting = new Promise<void>(r => { reached = r })
    const hang = () => new Promise<never>((_, fail) => { release = () => fail(new Error('stopped')); reached() })
    const adapter = make(name === 'paymentSigner' ? {} : { [name]: hang })
    let paid = 0
    const done = run(v1(offer()), { adapter, signer: name === 'paymentSigner' ? hang : sign, paid: res => { paid++; res.end() } })
    await waiting
    assert.deepEqual([paid, adapter.getRecords().length, adapter.getSpendSummary()[0].counted], [0, 0, '500000'])
    release()
    assert.equal((await done).record.dispatch, 'not_sent')
  })
})

describe('x402 governance adapter: limits and configuration', () => {
  it('counts exactly above the range where a number is exact', async () => {
    const limit = 2n ** 64n, adapter = make({ delegations: [delegation({ spendLimit: limit.toString() })] })
    const pay = async (n: bigint) => (await run(v1(offer({ maxAmountRequired: n.toString() })), { adapter })).record.policy
    assert.deepEqual([await pay(limit - 1n), await pay(2n), await pay(1n), await pay(1n)], ['approved', 'refused', 'approved', 'refused'])
  })
  it('does not let simultaneous requests pass the limit together', async () => {
    const adapter = make()
    const rs = await Promise.all([1, 2, 3, 4].map(() => run(v1(offer()), { adapter })))
    assert.equal(rs.reduce((n, r) => n + r.received.length, 0), 2)
  })
  it('gives the signer an offer it cannot change', async () => {
    const r = await run(v1(offer({ extra: { name: 'x' } })), { signer: d => {
      assert.throws(() => { d.maxAmountRequired = '1' }, TypeError)
      assert.throws(() => { d.extra.name = 'y' }, TypeError)
      return sign(d) } })
    assert.equal(r.received.length, 1)
  })
  it('keeps the limits it was created with', async () => {
    const d = delegation(), adapter = make({ delegations: [d] })
    d.spendLimit = '9000000000'
    assert.equal((await run(v1(offer({ maxAmountRequired: '1000001' })), { adapter })).record.policy, 'refused')
  })
  it('refuses to start without a verifier, a status check or usable limits', () => {
    for (const c of [{ verifyTypedData: undefined }, { isActive: undefined }, { payer: 'me' }, { maxValiditySeconds: 0 }, { maxValiditySeconds: Infinity }]) {
      assert.throws(() => make(c as any))
    }
    for (const d of [{ spendLimit: '1.5' }, { spendLimit: 1 as any }, { spentAmount: '-1' }, { expiresAt: 'never' },
      { token: { ...TOKEN, address: 'USDC' } }, { token: { ...TOKEN, chainId: 0 } }, { approvedMerchants: ['shop'] }]) {
      assert.throws(() => make({ delegations: [delegation(d)] }))
    }
    assert.throws(() => make({ delegations: [delegation(), delegation()] }), /twice/)
  })
  it('refuses a caller header that already carries a payment', async () => {
    await assert.rejects(make().governedFetch('http://127.0.0.1:1/', { fetchOptions: { headers: { 'x-payment': 'x' } }, paymentSigner: sign }), /X-PAYMENT/)
  })
})
