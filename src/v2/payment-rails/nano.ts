// Copyright (c) 2026 Tymofii Pidlisnyi
// SPDX-License-Identifier: Apache-2.0
// ══════════════════════════════════════════════════════════════════
// Nano payment rail — public reference adapter
// ══════════════════════════════════════════════════════════════════
// Ported from aeoess-gateway/src/payment-rails/nano.ts. The gateway
// version embeds custodial wallet + DB persistence + event bus. This
// reference adapter ships:
//
//   - Unit conversion: xnoToRaw / rawToXno (BigInt-safe)
//   - createInvoice: amount-uniqueness fingerprint via random raw offset
//   - checkStatus: in-memory invoice cache + poll-once caller-supplied
//                  account history (no built-in RPC — caller injects)
//   - verifyTransaction: caller-supplied block_info (no built-in RPC)
//   - revokeWallet / isWalletRevoked: in-memory revocation set
//
// What this adapter DOES NOT do:
//   - Custodial wallet (master seed, HD derivation) — gateway only
//   - Outbound sendPayment — requires wallet credentials, gateway only
//   - DB persistence — gateway routes own this
//   - Network I/O — caller injects nanoRpc and walletStatus callables
//
// The contract is: rails are pure adapters over caller-injected I/O.
// Every state-changing call must go through the GovernanceHooks
// (see hooks.ts) before the rail-side state changes.
// ══════════════════════════════════════════════════════════════════

import { randomUUID } from 'node:crypto'
import type {
  CreateInvoiceOpts,
  PaymentInvoice,
  PaymentRail,
  VerifyTransactionResult,
} from './types.js'

// ── Unit conversion ───────────────────────────────────────────────

const RAW_PER_XNO = BigInt('1000000000000000000000000000000') // 10^30

/** An optional sign, then digits with at most one decimal point. */
const XNO_DECIMAL = /^([+-]?)(\d*)(?:\.(\d*))?$/

/** Convert XNO (decimal string or number) to raw (integer string).
 *  Digits past the 30th decimal place (below 1 raw) are dropped. */
export function xnoToRaw(xno: string | number): string {
  const text = typeof xno === 'number' ? _numberToDecimal(xno) : String(xno).trim()
  const m = XNO_DECIMAL.exec(text)
  if (m === null || (m[2] === '' && (m[3] ?? '') === '')) {
    throw new Error(`not a decimal XNO amount: ${String(xno)}`)
  }
  const [, sign, wholeStr, fracStr = ''] = m
  const raw =
    BigInt(wholeStr || '0') * RAW_PER_XNO +
    BigInt(fracStr.padEnd(30, '0').slice(0, 30))
  return (sign === '-' ? -raw : raw).toString()
}

/** An optional sign, then decimal digits. */
const RAW_INTEGER = /^[+-]?\d+$/

/** Convert raw (integer string) to XNO (decimal string).
 *  BigInt() alone reads '' as 0 and '0x10' as 16, so the text is
 *  checked to be a decimal integer first. */
export function rawToXno(raw: string): string {
  const text = String(raw).trim()
  if (!RAW_INTEGER.test(text)) {
    throw new Error(`not an integer raw amount: ${String(raw)}`)
  }
  const bigRaw = BigInt(text)
  const sign = bigRaw < 0n ? '-' : ''
  const abs = bigRaw < 0n ? -bigRaw : bigRaw
  const whole = abs / RAW_PER_XNO
  const frac = abs % RAW_PER_XNO
  if (frac === 0n) return `${sign}${whole}`
  const fracStr = frac.toString().padStart(30, '0').replace(/0+$/, '')
  return `${sign}${whole}.${fracStr}`
}

/** A finite number as a plain decimal string. String() writes numbers
 *  below 1e-6 and from 1e21 up in exponent form (1e-7, 1.5e+21). */
function _numberToDecimal(n: number): string {
  if (!Number.isFinite(n)) {
    throw new Error(`not a decimal XNO amount: ${String(n)}`)
  }
  const text = String(n)
  const m = /^(-?)(\d)(?:\.(\d+))?e([+-]\d+)$/.exec(text)
  if (m === null) return text
  const [, sign, lead, rest = '', exp] = m
  const digits = lead + rest
  const point = 1 + Number(exp)
  if (point <= 0) return `${sign}0.${'0'.repeat(-point)}${digits}`
  if (point >= digits.length) return `${sign}${digits}${'0'.repeat(point - digits.length)}`
  return `${sign}${digits.slice(0, point)}.${digits.slice(point)}`
}

// ── Caller-injected I/O ───────────────────────────────────────────

/**
 * Read-only callback the rail uses to fetch recent receive blocks
 * for the configured receiving address. The shape mirrors what the
 * Nano JSON-RPC `account_history` action returns; callers can wrap
 * any RPC client (public node, internal node, mock for tests).
 */
export interface NanoHistoryEntry {
  hash: string
  type?: string
  subtype?: string
  account?: string
  /** Raw amount as string. */
  amount: string
  local_timestamp?: string
}

export type FetchHistory = (
  address: string,
  count: number,
) => Promise<NanoHistoryEntry[]>

/**
 * Read-only callback for `verifyTransaction`. Wraps `block_info`.
 */
export interface NanoBlockInfo {
  /** 'true' | 'false' from RPC; rail interprets as boolean. */
  confirmed?: string
  /** Raw amount as string. */
  amount?: string
  block_account?: string
  /** State block subtype from `block_info` with `json_block`:
   *  'send' | 'receive' | 'open' | 'change' | 'epoch'. */
  subtype?: string
  contents?: { link_as_account?: string }
  local_timestamp?: string
}

export type FetchBlockInfo = (txProof: string) => Promise<NanoBlockInfo>

// ── Invoice cache (in-memory only) ────────────────────────────────

interface CachedInvoice extends PaymentInvoice {
  /** Expected raw amount including the uniqueness offset. */
  expected_raw: string
}

// ── NanoPaymentRail ───────────────────────────────────────────────

export interface NanoRailConfig {
  /** Receiving Nano address (xrb_... or nano_...) the gateway controls. */
  receivingAddress: string
  /** Caller-supplied history fetcher. Required for checkStatus. */
  fetchHistory: FetchHistory
  /** Caller-supplied block_info fetcher. Required for verifyTransaction. */
  fetchBlockInfo: FetchBlockInfo
  /** Optional uniqueness-offset bound (default 9999 raw). The rail adds
   *  a random raw offset in [1, offsetBound] to each invoice so distinct
   *  invoices have distinct on-chain fingerprints. */
  offsetBound?: number
}

export class NanoPaymentRail implements PaymentRail {
  readonly name = 'nano'
  readonly currency = 'XNO'

  private readonly config: NanoRailConfig
  private readonly invoices = new Map<string, CachedInvoice>()
  private readonly revokedWallets = new Set<string>()
  /** Receive block hash -> the invoice it confirmed. One payment
   *  confirms one invoice. */
  private readonly creditedBlocks = new Map<string, string>()
  private readonly offsetBound: number

  constructor(config: NanoRailConfig) {
    this.config = config
    this.offsetBound = config.offsetBound ?? 9999
  }

  async createInvoice(opts: CreateInvoiceOpts): Promise<PaymentInvoice> {
    const baseRaw = BigInt(opts.amount_base_units)
    const offset = BigInt(Math.floor(Math.random() * this.offsetBound) + 1)
    const uniqueRaw = (baseRaw + offset).toString()

    const invoiceId = randomUUID()
    const now = new Date()
    const expiresMs = (opts.expires_in_seconds ?? 3600) * 1000
    const expiresAt = new Date(now.getTime() + expiresMs).toISOString()

    // RFC 8785 / canonicalize_jcs preserves null for object values.
    // JSON.stringify(...) drops undefined entirely. To keep an invoice's
    // canonical form round-trippable across JSON encode/decode, we omit
    // optional keys when the caller didn't supply them rather than
    // setting them to undefined.
    const metadata: Record<string, unknown> = {
      amount_raw: uniqueRaw,
      amount_xno_human: rawToXno(uniqueRaw),
    }
    if (opts.settlement_id !== undefined) metadata.settlement_id = opts.settlement_id
    if (opts.agent_id !== undefined) metadata.agent_id = opts.agent_id

    const invoice: PaymentInvoice = {
      invoice_id: invoiceId,
      rail_name: this.name,
      amount_base_units: uniqueRaw,
      amount_human: `${rawToXno(uniqueRaw)} XNO`,
      currency: this.currency,
      destination: this.config.receivingAddress,
      status: 'pending',
      created_at: now.toISOString(),
      expires_at: expiresAt,
      metadata,
    }
    if (opts.memo !== undefined) invoice.memo = opts.memo

    this.invoices.set(invoiceId, { ...invoice, expected_raw: uniqueRaw })
    return invoice
  }

  async checkStatus(invoiceId: string): Promise<PaymentInvoice> {
    const cached = this.invoices.get(invoiceId)
    if (cached === undefined) {
      throw new Error(`invoice ${invoiceId} not found in adapter cache`)
    }

    if (cached.status !== 'pending') return _stripExpected(cached)

    // A payment can arrive before expires_at and be seen only by a check
    // that runs after it. An expired invoice therefore gets one last
    // history read, in which only a receive stamped no later than the
    // second it expired counts.
    const expired =
      cached.expires_at !== undefined && new Date(cached.expires_at) < new Date()
    const expiresSec = expired
      ? Math.floor(new Date(cached.expires_at as string).getTime() / 1000)
      : undefined

    let history: NanoHistoryEntry[] = []
    try {
      history = await this.config.fetchHistory(this.config.receivingAddress, 50)
    } catch (e) {
      // Network/transient errors are non-fatal; invoice stays pending.
      // The rail does not surface a 'failed' status on a single transient
      // RPC error — that's a caller-side policy.
      return expired ? this._expire(invoiceId, cached) : _stripExpected(cached)
    }

    // Another check of this invoice may have confirmed it while the
    // history read was in flight. Confirm an invoice once, with one block.
    if (cached.status !== 'pending') return _stripExpected(cached)

    // account_history lists the account's latest blocks, including
    // receives from before this invoice existed. local_timestamp is in
    // whole seconds, so a block from the second the invoice was created
    // still counts.
    const createdSec = Math.floor(new Date(cached.created_at).getTime() / 1000)

    for (const block of history) {
      const isReceive = block.type === 'receive' || block.subtype === 'receive'
      if (isReceive && block.amount === cached.expected_raw) {
        if (block.local_timestamp !== undefined) {
          const seenSec = Number(block.local_timestamp)
          if (!Number.isFinite(seenSec) || seenSec < createdSec) continue
          if (expiresSec !== undefined && seenSec > expiresSec) continue
        } else if (expiresSec !== undefined) {
          // Without a timestamp there is no telling whether it came in time.
          continue
        }
        // Two pending invoices can carry the same expected_raw (the
        // offset is random in [1, offsetBound]), and a receive stays in
        // the history window after it confirmed an invoice. A block
        // that already confirmed another invoice does not pay this one.
        const creditedTo = this.creditedBlocks.get(block.hash)
        if (creditedTo !== undefined && creditedTo !== invoiceId) continue
        this.creditedBlocks.set(block.hash, invoiceId)
        cached.status = 'confirmed'
        cached.metadata = {
          ...cached.metadata,
          block_hash: block.hash,
          sender: block.account,
          confirmed_at: new Date().toISOString(),
          confirmation_time_ms:
            Date.now() - new Date(cached.created_at).getTime(),
        }
        this.invoices.set(invoiceId, cached)
        break
      }
    }

    if (expired && cached.status === 'pending') return this._expire(invoiceId, cached)
    return _stripExpected(cached)
  }

  private _expire(invoiceId: string, cached: CachedInvoice): PaymentInvoice {
    if (cached.status === 'pending') {
      cached.status = 'expired'
      this.invoices.set(invoiceId, cached)
    }
    return _stripExpected(cached)
  }

  async verifyTransaction(
    txProof: string,
    expectedAmountBaseUnits?: string,
  ): Promise<VerifyTransactionResult> {
    let info: NanoBlockInfo
    try {
      info = await this.config.fetchBlockInfo(txProof)
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      return { verified: false, amount_base_units: '0', error: msg }
    }

    const amountRaw = info.amount ?? '0'
    const confirmed = info.confirmed === 'true'

    let amountMatches = true
    if (expectedAmountBaseUnits !== undefined) {
      try {
        amountMatches = BigInt(amountRaw) === BigInt(expectedAmountBaseUnits)
      } catch {
        amountMatches = false
      }
    }

    // block_info answers for any block on the ledger, so a confirmed send
    // of the right amount to another account would otherwise verify.
    // Only a send block whose destination is this rail's receiving
    // address pays this rail. A receive, open, change or epoch block
    // fails, as does a destination that is not a Nano address.
    const isSend = info.subtype === 'send'
    const link = info.contents?.link_as_account
    const receiver = typeof link === 'string' ? link : undefined
    const receiverWellFormed =
      receiver !== undefined && _isNanoAddress(receiver)
    const receiverMatches =
      receiverWellFormed &&
      _accountKey(receiver) === _accountKey(this.config.receivingAddress)

    let error: string | undefined
    if (!isSend) {
      error = `block is not a send (subtype: ${String(info.subtype ?? 'none')})`
    } else if (!receiverWellFormed) {
      error = 'block destination is not a valid Nano address'
    } else if (!receiverMatches) {
      error = 'block does not pay the receiving address'
    }

    const verified = confirmed && amountMatches && error === undefined

    let timestamp: string | undefined
    if (info.local_timestamp !== undefined) {
      const epoch = Number(info.local_timestamp)
      if (!Number.isNaN(epoch)) {
        timestamp = new Date(epoch * 1000).toISOString()
      }
    }

    return {
      verified,
      amount_base_units: amountRaw,
      sender: info.block_account,
      receiver,
      timestamp,
      ...(error === undefined ? {} : { error }),
    }
  }

  async revokeWallet(walletId: string): Promise<boolean> {
    this.revokedWallets.add(walletId)
    return true
  }

  isWalletRevoked(walletId: string): boolean {
    return this.revokedWallets.has(walletId)
  }
}

/** An account with its xrb_ / nano_ prefix removed, so both spellings
 *  of the same account compare equal. */
function _accountKey(address: string): string {
  return address.replace(/^(?:nano|xrb)_/, '')
}

/** Shape check: nano_ or xrb_ followed by 60 characters of Nano's
 *  base32 alphabet (52 for the public key, 8 for the checksum). The
 *  checksum itself is not verified. */
function _isNanoAddress(address: string): boolean {
  return /^(?:nano|xrb)_[13][13456789abcdefghijkmnopqrstuwxyz]{59}$/.test(address)
}

function _stripExpected(c: CachedInvoice): PaymentInvoice {
  const { expected_raw: _ignored, ...rest } = c
  return rest
}

// ── Factory ───────────────────────────────────────────────────────

export function createNanoRail(config: NanoRailConfig): NanoPaymentRail {
  return new NanoPaymentRail(config)
}
