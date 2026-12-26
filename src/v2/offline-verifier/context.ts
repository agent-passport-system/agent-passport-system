// Copyright (c) 2026 Tymofii Pidlisnyi
// SPDX-License-Identifier: Apache-2.0
// ══════════════════════════════════════════════════════════════════
// Receipt context-layer verification (shippable)
// ══════════════════════════════════════════════════════════════════
// The crypto layer (verifyActionReceipt) answers "is this receipt a
// well-formed, correctly-signed, un-tampered aps:action:v1 receipt".
// That is necessary but not sufficient. A cryptographically sound
// receipt can still be presented OUTSIDE the envelope it was issued
// for: against an expired or revoked delegation, over budget, by the
// wrong principal, under a stale policy, replayed, or as proof of a
// claim it never made. Those are CONTEXT rejections.
//
// None of the context inputs live inside the signed bytes. They are
// the relying party's own ground truth (its revocation view, its
// budget ceiling, the principal it expects to be accountable, the
// receipt_ids it has already honored). A conformant verifier MUST
// apply both layers.
//
// This module was promoted from the conformance generator so the
// offline verifier and the relying-party middleware can consume it as
// shippable API. The reason taxonomy and the check ORDER are pinned:
// the golden negative fixtures assert WHY each rejection happens, so a
// reorder or rename would break the conformance corpus. Extend by
// adding new reasons at the end, never by reordering existing checks.
//
// SCOPE OF CLAIM (dogfooded):
//   Proves: a receipt that passes both layers is a well-formed,
//     correctly-signed receipt presented inside the envelope the
//     relying party's supplied context describes.
//   Does NOT prove: that the off-protocol side effect the receipt
//     names actually happened, that the signer's key was honestly
//     held, or that the relying party's context is itself accurate. A
//     receipt is a signed declaration, not a causal proof.
// ══════════════════════════════════════════════════════════════════

import { verifyActionReceipt } from '../accountability/verify/action.js'
import { isRecord } from '../../core/is-record.js'
import { parseRfc3339 } from '../../core/rfc3339.js'
import { canonicalizeJCS } from '../../core/canonical-jcs.js'
import type { ActionReceipt } from '../accountability/types/action.js'

// ── Reasons a conformant verifier rejects a receipt ─────────────────
// The crypto layer (verifyActionReceipt) closes three modes directly.
// The remaining modes are CONTEXT rejections: the signature is fine but
// the receipt is being used outside the envelope it was issued for.
export type RejectReason =
  // crypto-layer (verifyActionReceipt)
  | 'INVALID_CLAIM_TYPE'
  | 'RECEIPT_ID_MISMATCH' // mismatched-hash / tampered body
  | 'SIGNATURE_INVALID' // invalid signature
  // context-layer (verifyReceiptContext)
  | 'DELEGATION_EXPIRED' // expired delegation
  | 'DELEGATION_REVOKED' // revoked / stale revocation not honored
  | 'OVER_BUDGET' // over-budget action
  | 'WRONG_PRINCIPAL' // wrong-principal: receipt principal != asserted beneficiary
  | 'STALE_POLICY' // policy version evaluated is older than the active one
  | 'REPLAYED' // receipt_id already seen in this verification window
  | 'WRONG_CLAIM' // valid receipt presented as proof of a claim it does not make
  | 'POLICY_NOT_EXECUTED' // policy evaluated but execution never happened
  | 'DELEGATION_ROOT_MISMATCH' // receipt's chain root is not the root the verifier treats as authoritative
  | 'INVALID_TIMESTAMP' // a timestamp on either side of a window check is not a readable instant
  | 'UNTRUSTED_SIGNER' // signed by a key the relying party does not accept
  | 'ACTION_MISMATCH' // a genuine receipt for a different action

/** The closed set of crypto-layer reasons, for callers that want to
 *  branch on which layer surfaced a rejection without re-running the
 *  verifier. Mirrors {@link RejectReason}'s crypto subset. */
export const CRYPTO_LAYER_REASONS: readonly RejectReason[] = [
  'INVALID_CLAIM_TYPE',
  'RECEIPT_ID_MISMATCH',
  'SIGNATURE_INVALID',
]

// Context an external verifier checks the receipt against. None of this
// is inside the signed bytes; it is the verifier's own ground truth.
export interface ReceiptContext {
  now: string
  /** Delegation chain root the verifier currently treats as authoritative. */
  active_delegation_root: string
  /** Delegation expiry, ISO 8601. Receipt timestamp must be at or before this. */
  delegation_expires_at: string
  /** Delegation roots the verifier has seen revoked. */
  revoked_delegation_roots: string[]
  /** Budget ceiling, integer base units, zero or more. A value of another type
   *  leaves 'budget' unresolved, whatever the comparison says. */
  budget_base_units: bigint
  /** Cost the receipt's action draws against the budget, base units. */
  action_cost_base_units: bigint
  /** Principal the verifier expects to be accountable. */
  expected_principal_did: string
  /** Policy version the verifier currently enforces, a whole number of zero or
   *  more. A value of another type leaves 'policy_version' unresolved. */
  active_policy_version: number
  /** Policy version actually evaluated, carried in the receipt's policy_ref. */
  evaluated_policy_version: number
  /** receipt_ids the verifier has already accepted in this window. */
  seen_receipt_ids: string[]
  /** The claim the receipt is being presented to support. */
  presented_as_claim_type: string
  /** Whether an execution attestation accompanies the policy decision. */
  execution_attested: boolean
  /** Public keys the relying party accepts as receipt signers, from its own
   *  records. Without it 'signer' stays unresolved: the receipt then only shows
   *  that some key signed it. */
  trusted_signers?: string[]
  /** The action the relying party is about to rely on, compared whole. Without
   *  it 'action' stays unresolved. */
  expected_action?: ActionReceipt['action']
}

/** What {@link verifyReceiptContext} can check, in the order it checks. */
export const CONTEXT_CHECKS = [
  'integrity', 'claim_type', 'principal', 'revocation', 'expiry', 'budget',
  'policy_version', 'replay', 'execution', 'delegation_root', 'signer', 'action',
] as const
export type ContextCheck = (typeof CONTEXT_CHECKS)[number]

export interface ContextVerifyResult {
  /** True when no check that ran failed. It does NOT mean that every check
   *  ran, and it is the same verdict earlier releases returned. Code that reads
   *  only this field gets no new protection. Read it together with `coverage`. */
  valid: boolean
  /** 'complete' only when `valid` is true and every check in
   *  {@link CONTEXT_CHECKS} ran. Rely on a receipt for a decision only then. */
  coverage: 'complete' | 'partial'
  /** Checks that ran with usable input, including one that failed. */
  checked: ContextCheck[]
  /** Checks that did not run, because the caller supplied nothing usable for
   *  them or an earlier check had already failed. */
  unresolved: ContextCheck[]
  reason?: RejectReason
}

/** Whether the caller supplied something a check can use. In JavaScript a
 *  comparison with a missing number is false, two missing strings are equal, a
 *  string has an includes method and 'false' is truthy, so each of these would
 *  otherwise look like a check that passed. */
const isText = (v: unknown): boolean => typeof v === 'string' && v !== ''
function isTexts(v: unknown): boolean {
  if (!Array.isArray(v)) return false
  for (let i = 0; i < v.length; i++) if (!isText(v[i])) return false
  return true
}
const isAmount = (v: unknown): boolean => typeof v === 'bigint' && v >= 0n
const isVersion = (v: unknown): boolean => Number.isSafeInteger(v) && (v as number) >= 0

function sameAction(expected: unknown, actual: unknown): boolean {
  try {
    return isRecord(expected) && canonicalizeJCS(expected) === canonicalizeJCS(actual)
  } catch {
    return false
  }
}

/**
 * Context-layer verification. Runs the crypto verifier first, then the
 * verifier-responsibility checks an external party MUST apply before
 * treating a receipt as authoritative. Order matters: a tampered or
 * unsigned receipt is rejected before any context is consulted.
 *
 * Pure and offline. No I/O, no network, no clock read; the verifier's
 * notion of "now" and "already seen" is supplied entirely through
 * {@link ReceiptContext}.
 *
 * The result says which checks ran and which are unresolved. `valid: true`
 * with `coverage: 'partial'` means that nothing failed, not that the receipt
 * was authorized. Even complete coverage does not verify the delegation chain
 * itself. The receipt carries only the chain's root, so verify the signed chain
 * separately. The expiry check compares the receipt's own timestamp with the
 * delegation's expiry. It does not read `now`, so it does not show that the
 * delegation is still in force. The budget, policy, replay and execution checks
 * are only as good as the facts the caller supplies.
 */
export function verifyReceiptContext(
  receipt: ActionReceipt,
  ctx: ReceiptContext,
): ContextVerifyResult {
  // Each context field is read once, when its check runs, and the same value
  // decides both the verdict and whether the check is listed as checked. A
  // list is searched first and inspected after, so inspecting it cannot change
  // the verdict. The context is the caller's own: an array whose elements
  // change between two reads can still make the listing wrong.
  const checked: ContextCheck[] = []
  const ran = (check: ContextCheck, usable: boolean): void => { if (usable) checked.push(check) }
  const result = (reason?: RejectReason): ContextVerifyResult => {
    const unresolved = CONTEXT_CHECKS.filter(c => !checked.includes(c))
    const valid = reason === undefined
    return {
      valid,
      coverage: valid && unresolved.length === 0 ? 'complete' : 'partial',
      checked,
      unresolved,
      ...(valid ? {} : { reason }),
    }
  }

  // Null / undefined / non-object rejects at the crypto layer rather than
  // throwing on a downstream property access.
  ran('integrity', true)
  if (!isRecord(receipt)) return result('INVALID_CLAIM_TYPE')
  const crypto = verifyActionReceipt(receipt)
  if (!crypto.valid) return result(crypto.reason as RejectReason)

  // wrong-claim: the receipt is sound but does not make the claim it is
  // being presented to support.
  const claimType = ctx.presented_as_claim_type
  ran('claim_type', isText(claimType))
  if (claimType !== receipt.claim_type) return result('WRONG_CLAIM')

  // wrong-principal: receipt accountable party is not the expected one.
  const principal = ctx.expected_principal_did
  ran('principal', isText(principal))
  if (receipt.agent_did !== principal) return result('WRONG_PRINCIPAL')

  // revoked delegation: cascade revocation must be honored even if the
  // receipt itself is older than the revocation event.
  const revoked = ctx.revoked_delegation_roots
  const isRevoked = revoked.includes(receipt.delegation_chain_root)
  ran('revocation', isTexts(revoked))
  if (isRevoked) return result('DELEGATION_REVOKED')

  // expired delegation: the receipt was issued after the chain expired.
  //
  // Both sides are read as instants rather than compared as text. RFC 3339
  // gives one instant many spellings, and lexical order is not temporal order
  // across them: a receipt stamped '2026-01-01T01:00:00.000-09:00' is five
  // hours later than an expiry of '2026-01-01T05:00:00.000Z' and sorts before
  // it, so string comparison accepted a receipt issued after the delegation
  // had expired. The same divergence refused receipts issued before expiry,
  // and ordered two spellings of one instant as strictly apart.
  //
  // A timestamp neither side can read bounds nothing, so it rejects rather
  // than being compared. It reports INVALID_TIMESTAMP rather than
  // DELEGATION_EXPIRED because "the delegation had expired" is a different
  // claim from "this verifier could not tell", and only one of them is true.
  const receiptAt = parseRfc3339(receipt.timestamp)
  const expiresAt = parseRfc3339(ctx.delegation_expires_at)
  ran('expiry', receiptAt.ok && expiresAt.ok)
  if (!receiptAt.ok || !expiresAt.ok) return result('INVALID_TIMESTAMP')
  if (receiptAt.ms > expiresAt.ms) return result('DELEGATION_EXPIRED')

  // over-budget: the action draws more than the ceiling allows.
  const cost = ctx.action_cost_base_units
  const budget = ctx.budget_base_units
  ran('budget', isAmount(cost) && isAmount(budget))
  if (cost > budget) return result('OVER_BUDGET')

  // stale-policy: the policy version evaluated is older than the active
  // one the verifier now enforces.
  const evaluated = ctx.evaluated_policy_version
  const active = ctx.active_policy_version
  ran('policy_version', isVersion(evaluated) && isVersion(active))
  if (evaluated < active) return result('STALE_POLICY')

  // replay: the receipt_id has already been accepted in this window.
  const seen = ctx.seen_receipt_ids
  const isSeen = seen.includes(receipt.receipt_id)
  ran('replay', isTexts(seen))
  if (isSeen) return result('REPLAYED')

  // policy-evaluated-but-never-executed: a policy decision is not a
  // proof that the gated action ran. Without an execution attestation
  // the receipt cannot be treated as proof of execution.
  const executed = ctx.execution_attested
  ran('execution', typeof executed === 'boolean')
  if (!executed) return result('POLICY_NOT_EXECUTED')

  // wrong delegation root: the receipt's chain root is not the root this
  // verifier treats as authoritative. Distinct from DELEGATION_REVOKED: a
  // root the verifier does not recognise is not the same as one it has
  // seen revoked. Appended last so every pre-existing first-failure
  // classification is unchanged, per the extend-at-the-end rule above.
  const root = ctx.active_delegation_root
  ran('delegation_root', isText(root))
  if (receipt.delegation_chain_root !== root) return result('DELEGATION_ROOT_MISMATCH')

  // untrusted signer: the signature verifies, but under a key this relying
  // party does not accept. Hexadecimal keys verify in either letter case.
  // A list that is supplied but is not a list accepts nobody.
  const signers: unknown = ctx.trusted_signers
  if (signers !== undefined) {
    ran('signer', isTexts(signers))
    const signer = receipt.signer_did.toLowerCase()
    if (!Array.isArray(signers) || !signers.some(k => typeof k === 'string' && k.toLowerCase() === signer)) {
      return result('UNTRUSTED_SIGNER')
    }
  }

  // wrong action: a genuine receipt for something else.
  const expected: unknown = ctx.expected_action
  if (expected !== undefined) {
    ran('action', isRecord(expected))
    if (!sameAction(expected, receipt.action)) return result('ACTION_MISMATCH')
  }

  return result()
}
