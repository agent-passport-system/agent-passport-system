// ══════════════════════════════════════════════════════════════════
// x402 governance adapter: an example of checking a payment before it is made
// ══════════════════════════════════════════════════════════════════
// When a seller answers with HTTP 402, this adapter
//   1. checks the offer against what the agent may spend,
//   2. asks the caller's signer for a payment,
//   3. verifies the signature over the exact transfer it approved,
//   4. checks again that the permission is still active, and
//   5. sends the payment.
// Each step can refuse. The record says how far the payment got.
//
// Supported: x402 version 1 offers in the response body, scheme "exact", EVM
// networks, EIP-3009 TransferWithAuthorization. Everything else is refused.
//
// The adapter trusts three things the caller supplies:
// - `verifyTypedData`, which must return true only for a valid EIP-712
//   signature by the given address. viem's function of that name fits for
//   ordinary accounts. Contract wallets need one that asks the chain.
// - `isActive`, which says whether a delegation is still in force.
// - The payer and token details in the configuration. They are never taken
//   from the seller's offer.
//
// Not established here:
// - Settlement. A seller can answer 200, or report a transaction, without one.
//   Only the chain shows that a payment settled.
// - Permission at the moment of sending. `isActive` gives the last status seen
//   before it. A withdrawal between that answer and the request isn't noticed.
// - Withdrawal after sending. Whoever holds a sent authorization can use it
//   until it expires, so `maxValiditySeconds` limits how long that is.
// - What the wallet or signer does on its own. The adapter governs only the
//   payments it sends, and a signature it refuses to send still exists.
// - Spend across processes or restarts. It is counted in memory, and an
//   approved amount stays counted even if the payment is never sent.
// - An answer from the signer, the verifier or `isActive`. There is no timeout.
//   While one of them doesn't answer, nothing is sent and no record exists yet.
// ══════════════════════════════════════════════════════════════════

type Hex = `0x${string}`

/** One x402 offer, from `accepts` in the 402 response body */
export interface X402PaymentDetails {
  scheme: string
  network: string
  /** Amount in the asset's smallest unit */
  maxAmountRequired: string
  /** Address of the token contract */
  asset: string
  /** Recipient address */
  payTo: string
  /** Other fields of the offer, passed to the signer unchanged */
  readonly [field: string]: unknown
}

/** A token contract, as its EIP-712 domain identifies it. Copy it from a source you trust. */
export interface X402Token {
  chainId: number
  address: string
  name: string
  version: string
}

/**
 * Permission to spend one token. The limit is in the token's smallest unit, so
 * no exchange rate or decimals are assumed.
 */
export interface X402CommerceDelegation {
  id: string
  principalId: string
  /** Allowed payment scopes: "x402", the payment scheme, or "*" */
  scopes: string[]
  /** Network name, exactly as sellers write it in their offers (e.g., "base") */
  network: string
  token: X402Token
  /** Most that may be spent, as a whole number in the smallest unit */
  spendLimit: string
  /** Already spent, in the same unit. Default "0" */
  spentAmount?: string
  /** Approved recipient addresses. Empty means any recipient */
  approvedMerchants: string[]
  /** Expiry timestamp. A signed payment may not stay valid after it */
  expiresAt: string
}

export interface X402TypedData {
  address: Hex
  domain: { name: string; version: string; chainId: number; verifyingContract: Hex }
  types: typeof TRANSFER_TYPES
  primaryType: 'TransferWithAuthorization'
  message: { from: Hex; to: Hex; value: bigint; validAfter: bigint; validBefore: bigint; nonce: Hex }
  signature: Hex
}

export interface X402GovernanceConfig {
  /** Address of the account that pays */
  payer: string
  delegations: X402CommerceDelegation[]
  /** Longest time a signed payment may remain usable, in seconds */
  maxValiditySeconds: number
  verifyTypedData: (data: X402TypedData) => Promise<boolean>
  /** Whether the delegation is in force now. Asked right before a payment is sent */
  isActive: (delegationId: string) => Promise<boolean>
}

/** What is known about one finished payment attempt. Later fields never follow from earlier ones. */
export interface X402PaymentRecord {
  /** Did the offer pass the spending policy? */
  policy: 'approved' | 'refused'
  /** Was a signature over exactly the approved transfer verified? */
  signature: 'not_requested' | 'verified' | 'refused'
  /** Last status seen before sending. The check and the sending are separate steps */
  authorityAtDispatch: 'not_checked' | 'active' | 'refused'
  /** "unknown" means the request failed after it started, so the seller may hold the payment */
  dispatch: 'not_sent' | 'response_received' | 'unknown'
  /** This adapter never reports a confirmed settlement */
  settlement: 'not_established'
  /** The seller's own statement, unverified, if it sent one */
  sellerReport?: { success: boolean; transaction?: string }
  reason: string
  delegationId?: string
  /** The offer, as received */
  offer: unknown
  recordedAt: string
}

export const TRANSFER_TYPES = {
  TransferWithAuthorization: [
    { name: 'from', type: 'address' },
    { name: 'to', type: 'address' },
    { name: 'value', type: 'uint256' },
    { name: 'validAfter', type: 'uint256' },
    { name: 'validBefore', type: 'uint256' },
    { name: 'nonce', type: 'bytes32' },
  ],
} as const

const isAddress = (v: unknown): v is Hex => typeof v === 'string' && /^0x[0-9a-fA-F]{40}$/.test(v)
const isWhole = (v: unknown): v is string => typeof v === 'string' && /^(0|[1-9][0-9]*)$/.test(v)
const isNonce = (v: unknown): v is Hex => typeof v === 'string' && /^0x[0-9a-fA-F]{64}$/.test(v)
const isHex = (v: unknown): v is Hex => typeof v === 'string' && /^0x[0-9a-fA-F]+$/.test(v)
const sameAddress = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()
const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)
const readBase64Json = (v: string): unknown => {
  try { return JSON.parse(Buffer.from(v, 'base64').toString('utf8')) } catch { return undefined }
}

function deepFreeze<T>(v: T): T {
  if (typeof v === 'object' && v !== null) {
    Object.values(v).forEach(deepFreeze)
    Object.freeze(v)
  }
  return v
}

/** The offer, if it has the one shape this adapter can check. Otherwise the reason it does not. */
function readOffer(offer: unknown): X402PaymentDetails | string {
  if (!isRecord(offer)) return 'there is no version 1 offer to read'
  if (offer.scheme !== 'exact') return 'only the scheme "exact" is supported'
  if (typeof offer.network !== 'string') return 'the offer has no network'
  if (!isWhole(offer.maxAmountRequired)) return 'maxAmountRequired is not a whole number'
  // `amount` is the version 2 name. Two names for the amount leave it open which one is signed.
  if ('amount' in offer) return 'the offer also has an amount field'
  if (!isAddress(offer.asset)) return 'asset is not an address'
  if (!isAddress(offer.payTo)) return 'payTo is not an address'
  return offer as unknown as X402PaymentDetails
}

export class X402GovernanceAdapter {
  private readonly payer: Hex
  private readonly delegations: readonly X402CommerceDelegation[]
  private readonly maxValiditySeconds: number
  private readonly verifyTypedData: X402GovernanceConfig['verifyTypedData']
  private readonly isActive: X402GovernanceConfig['isActive']
  private readonly counted = new Map<string, bigint>()
  private readonly records: X402PaymentRecord[] = []

  constructor(config: X402GovernanceConfig) {
    if (!isAddress(config.payer)) throw new Error('payer must be an address')
    if (!Number.isSafeInteger(config.maxValiditySeconds) || config.maxValiditySeconds <= 0) {
      throw new Error('maxValiditySeconds must be a positive whole number')
    }
    if (typeof config.verifyTypedData !== 'function' || typeof config.isActive !== 'function') {
      throw new Error('verifyTypedData and isActive are required')
    }
    this.payer = config.payer
    this.maxValiditySeconds = config.maxValiditySeconds
    this.verifyTypedData = config.verifyTypedData
    this.isActive = config.isActive
    // A copy, so a later change to the caller's object cannot change a limit.
    this.delegations = deepFreeze(structuredClone(config.delegations))
    for (const d of this.delegations) {
      if (this.counted.has(d.id)) throw new Error(`Delegation ${d.id} is configured twice`)
      if (!isWhole(d.spendLimit) || !isWhole(d.spentAmount ?? '0')) {
        throw new Error(`Delegation ${d.id}: spendLimit and spentAmount must be whole numbers in the token's smallest unit`)
      }
      if (!isAddress(d.token.address) || !Number.isSafeInteger(d.token.chainId) || d.token.chainId <= 0 ||
          typeof d.token.name !== 'string' || typeof d.token.version !== 'string') {
        throw new Error(`Delegation ${d.id}: token needs an address, chainId, name and version`)
      }
      if (!d.approvedMerchants.every(isAddress)) throw new Error(`Delegation ${d.id}: approvedMerchants must be addresses`)
      if (Number.isNaN(Date.parse(d.expiresAt))) throw new Error(`Delegation ${d.id}: expiresAt is not a date`)
      this.counted.set(d.id, BigInt(d.spentAmount ?? '0'))
    }
  }

  /**
   * Fetch a URL and pay for it if the seller asks for payment and the agent is
   * allowed to pay. `paymentSigner` returns an x402 version 1 X-PAYMENT value.
   *
   * `response` is the 402 when no payment was sent, and null when the paid
   * request failed without a response. `record` is null when nothing was asked.
   */
  async governedFetch(
    url: string,
    options: {
      fetchOptions?: RequestInit
      paymentSigner: (details: X402PaymentDetails) => Promise<string>
    }
  ): Promise<{ response: Response | null; record: X402PaymentRecord | null }> {
    if (new Headers(options.fetchOptions?.headers).has('x-payment')) {
      throw new Error('fetchOptions must not carry an X-PAYMENT header')
    }
    const initial = await fetch(url, options.fetchOptions)
    if (initial.status !== 402) return { response: initial, record: null }

    // Read a copy, so the caller still gets a response with an unread body.
    const body: unknown = await initial.clone().json().catch(() => null)
    // The check, the signer and the verification all use this one frozen offer.
    const offer: unknown = deepFreeze(
      isRecord(body) && body.x402Version === 1 && Array.isArray(body.accepts) ? body.accepts[0] : undefined)

    const state: Omit<X402PaymentRecord, 'reason' | 'recordedAt'> = {
      policy: 'refused', signature: 'not_requested', authorityAtDispatch: 'not_checked',
      dispatch: 'not_sent', settlement: 'not_established', offer,
    }
    const finish = (response: Response | null, reason: string) => {
      const record = Object.freeze({ ...state, reason, recordedAt: new Date().toISOString() })
      this.records.push(record)
      return { response, record }
    }

    const approval = this.approve(offer)
    if (typeof approval === 'string') return finish(initial, approval)
    const { payment, delegation } = approval
    state.policy = 'approved'
    state.delegationId = delegation.id

    state.signature = 'refused'
    let returned: unknown
    try { returned = await options.paymentSigner(payment) } catch { return finish(initial, 'The signer failed') }
    const verified = await this.verifySigned(returned, payment, delegation)
    if ('refused' in verified) return finish(initial, `Payment not sent: ${verified.refused}`)
    state.signature = 'verified'

    // Signing and verifying take time, so the permission is asked for again here.
    state.authorityAtDispatch = 'refused'
    let active = false
    try { active = (await this.isActive(delegation.id)) === true } catch { /* no answer is a refusal */ }
    if (!active) return finish(initial, 'Payment not sent: the delegation is not confirmed as active')
    const stale = this.outsideWindow(verified.validAfter, verified.validBefore, delegation)
    if (stale) return finish(initial, `Payment not sent: ${stale}`)
    state.authorityAtDispatch = 'active'

    const headers = new Headers(options.fetchOptions?.headers)
    headers.set('X-PAYMENT', verified.header)
    state.dispatch = 'unknown'
    let response: Response
    try {
      // A redirect would carry the signed payment to an address nobody checked.
      response = await fetch(url, { ...options.fetchOptions, headers, redirect: 'error' })
    } catch {
      return finish(null, 'The paid request failed. The seller may hold the payment')
    }
    state.dispatch = 'response_received'
    const report = readBase64Json(response.headers.get('X-PAYMENT-RESPONSE') ?? '')
    if (isRecord(report) && typeof report.success === 'boolean') {
      state.sellerReport = Object.freeze({
        success: report.success,
        ...(typeof report.transaction === 'string' ? { transaction: report.transaction } : {}),
      })
    }
    return finish(response, `Payment sent, and the seller answered ${response.status}`)
  }

  /** Every finished payment attempt, in the order they finished */
  getRecords(): X402PaymentRecord[] {
    return [...this.records]
  }

  /** Approved amounts per delegation, in the token's smallest unit. Not a statement about settlement */
  getSpendSummary(): { delegationId: string; counted: string; limit: string; remaining: string }[] {
    return this.delegations.map(d => {
      const counted = this.counted.get(d.id)!
      return {
        delegationId: d.id, counted: counted.toString(), limit: d.spendLimit,
        remaining: (BigInt(d.spendLimit) - counted).toString(),
      }
    })
  }

  /** Check the offer against the policy and count its amount. Returns the reason if refused. */
  private approve(offer: unknown): { payment: X402PaymentDetails; delegation: X402CommerceDelegation } | string {
    const payment = readOffer(offer)
    if (typeof payment === 'string') return `Offer refused: ${payment}`

    const covering = this.delegations.filter(d =>
      (d.scopes.includes('*') || d.scopes.includes('x402') || d.scopes.includes(payment.scheme)) &&
      d.network === payment.network && sameAddress(d.token.address, payment.asset) &&
      Date.parse(d.expiresAt) > Date.now())
    if (covering.length === 0) return 'No unexpired delegation covers this scope, network and token'

    const forMerchant = covering.filter(d =>
      d.approvedMerchants.length === 0 || d.approvedMerchants.some(m => sameAddress(m, payment.payTo)))
    if (forMerchant.length === 0) return `Recipient ${payment.payTo} is not approved`

    const amount = BigInt(payment.maxAmountRequired)
    const delegation = forMerchant.find(d => this.counted.get(d.id)! + amount <= BigInt(d.spendLimit))
    if (!delegation) return `Payment of ${amount} would exceed the limit`
    this.counted.set(delegation.id, this.counted.get(delegation.id)! + amount)
    return { payment, delegation }
  }

  /**
   * Verify that the signer authorized exactly the approved transfer. The header
   * that comes back is rebuilt from the verified values, so nothing else the
   * signer returned is sent.
   */
  private async verifySigned(
    returned: unknown, payment: X402PaymentDetails, delegation: X402CommerceDelegation
  ): Promise<{ header: string; validAfter: bigint; validBefore: bigint } | { refused: string }> {
    const signed = typeof returned === 'string' ? readBase64Json(returned) : undefined
    if (!isRecord(signed) || !isRecord(signed.payload) || !isRecord(signed.payload.authorization)) {
      return { refused: 'the signer returned no EIP-3009 authorization' }
    }
    const { signature } = signed.payload
    const { from, to, value, validAfter, validBefore, nonce } = signed.payload.authorization
    if (signed.x402Version !== 1 || signed.scheme !== payment.scheme || signed.network !== payment.network) {
      return { refused: 'the signed version, scheme or network is different' }
    }
    if (!isAddress(from) || !sameAddress(from, this.payer)) return { refused: 'the signed payer is different' }
    if (!isAddress(to) || !sameAddress(to, payment.payTo)) return { refused: 'the signed recipient is different' }
    if (!isWhole(value) || value !== payment.maxAmountRequired) return { refused: 'the signed amount is different' }
    if (!isWhole(validAfter) || !isWhole(validBefore)) return { refused: 'the signed validity period cannot be read' }
    if (!isNonce(nonce) || !isHex(signature)) return { refused: 'the nonce or signature is malformed' }
    const window = { validAfter: BigInt(validAfter), validBefore: BigInt(validBefore) }
    const outside = this.outsideWindow(window.validAfter, window.validBefore, delegation)
    if (outside) return { refused: outside }

    const { name, version, chainId, address } = delegation.token
    let valid = false
    try {
      valid = (await this.verifyTypedData({
        address: this.payer,
        domain: { name, version, chainId, verifyingContract: address as Hex },
        types: TRANSFER_TYPES,
        primaryType: 'TransferWithAuthorization',
        message: { from, to, value: BigInt(value), ...window, nonce },
        signature,
      })) === true
    } catch { /* a verifier that cannot answer has not verified anything */ }
    if (!valid) return { refused: 'the signature does not verify for this payer, token, network and transfer' }

    const header = Buffer.from(JSON.stringify({
      x402Version: 1, scheme: payment.scheme, network: payment.network,
      payload: { signature, authorization: { from, to, value, validAfter, validBefore, nonce } },
    })).toString('base64')
    return { header, ...window }
  }

  /** Why the payment may not be used now, or null if it may. */
  private outsideWindow(validAfter: bigint, validBefore: bigint, delegation: X402CommerceDelegation): string | null {
    const now = Date.now(), expiry = Date.parse(delegation.expiresAt)
    if (expiry <= now) return 'the delegation has expired'
    const seconds = BigInt(Math.floor(now / 1000))
    // EIP-3009 requires validAfter < block time < validBefore.
    if (validAfter >= seconds || validBefore <= seconds) return 'the signed payment is not valid now'
    if (validBefore > seconds + BigInt(this.maxValiditySeconds)) return 'the signed payment stays valid for too long'
    if (validBefore * 1000n > BigInt(expiry)) return 'the signed payment outlives the delegation'
    return null
  }
}

export function createX402GovernanceAdapter(config: X402GovernanceConfig): X402GovernanceAdapter {
  return new X402GovernanceAdapter(config)
}
