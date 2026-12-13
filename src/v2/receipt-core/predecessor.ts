// Copyright (c) 2026 Tymofii Pidlisnyi
// SPDX-License-Identifier: Apache-2.0

import { computeReceiptIdV1, validateReceiptV1 } from './receipt.js'
import type { Hex64, ReceiptV1 } from './types.js'

/** The state of the predecessor axis for one receipt.
 *
 *  `not_applicable` is reserved for a record whose stage has no predecessor rule here, and
 *  `indeterminate` for the axis that could not be established because no predecessor was
 *  supplied. Neither is a pass: section 5.6 lines 1227-1228 forbid collapsing either into
 *  valid, and this result type keeps them apart rather than folding both into a boolean.
 */
export type ReceiptPredecessorStatusV1 = 'valid' | 'invalid' | 'indeterminate' | 'not_applicable'

/** This SDK's own vocabulary. The draft names states and reasons, not code strings, so a
 *  code here is not a protocol claim. */
export type ReceiptPredecessorFailureV1 =
  | 'predecessor_not_supplied'
  | 'predecessor_malformed'
  | 'predecessor_not_policy_decision'
  | 'prev_absent'
  | 'predecessor_receipt_id_mismatch'
  | 'decision_ref_absent'
  | 'decision_ref_mismatch'
  | 'predecessor_not_action_intent'
  | 'predecessor_is_deny'
  | 'predecessor_subject_agent_mismatch'
  | 'predecessor_action_ref_mismatch'
  | 'predecessor_delegation_ref_mismatch'

export interface ReceiptPredecessorVerificationV1 {
  /** True only when status is valid. */
  bound: boolean
  status: ReceiptPredecessorStatusV1
  /** The single reason this axis is not valid, or null when it is. One code, not a
   *  cascade: the checks short-circuit, so the code names the first thing that actually
   *  failed rather than everything downstream of it. */
  failure: ReceiptPredecessorFailureV1 | null
  /** Human-readable detail for `failure`, or null. Not a protocol claim. */
  detail: string | null
  /** The predecessor's receipt_id as recomputed from its own body, or null where the
   *  recomputation was never reached. Reporting the claimed field here would defeat the
   *  point of the check below. */
  recomputed_predecessor_receipt_id: Hex64 | null
}

const result = (
  status: ReceiptPredecessorStatusV1,
  failure: ReceiptPredecessorFailureV1 | null,
  detail: string | null,
  recomputed: Hex64 | null = null,
): ReceiptPredecessorVerificationV1 => ({
  bound: status === 'valid',
  status,
  failure,
  detail,
  recomputed_predecessor_receipt_id: recomputed,
})

/**
 * Check stage continuity between a receipt and the record its prev names.
 *
 * WHAT THE SPECIFICATION REQUIRES, AND WHAT THIS SDK MAKES OPTIONAL. draft-pidlisnyi-aps-05
 * section 7.6 step 9, unchanged in -06, requires a verifier that holds the predecessor to check
 * stage continuity for an action-result record and for a policy-decision record. This SDK runs
 * the check only when the caller supplies a predecessor. That is an SDK option, not an optional
 * protocol requirement: a caller that omits it has not established stage continuity, and a
 * composite result produced without it does not report that the requirement holds. Drafts -03
 * and -04 stated the prev link without a BCP 14 keyword, which is why the check began as opt-in
 * hardening in the first release that carried it.
 *
 * prev is a bare digest inside a signed body, so a record can name a predecessor the verifier
 * never obtains. Without this check, an action-result attesting to a dispatch can be presented
 * alongside any policy-decision at all, and nothing establishes that the decision in hand is the
 * one the result follows.
 *
 * The checks, in order, each with its own code:
 *
 *   1. `not_applicable`  the receipt is an action-intent or not a receipt at all. An
 *      action-intent has no predecessor. This is never a pass.
 *   2. `predecessor_not_supplied`  no predecessor was supplied. The axis is not established,
 *      which is `indeterminate` and never valid.
 *   3. `predecessor_malformed`  the predecessor is not a structurally valid ReceiptV1.
 *   4. `predecessor_not_policy_decision` or `predecessor_not_action_intent`  the predecessor is
 *      not of the stage section 7.3.3 requires: a policy-decision for an action-result, an
 *      action-intent for a policy-decision.
 *   5. `prev_absent`  the receipt carries no prev to compare.
 *   6. `predecessor_receipt_id_mismatch`  the predecessor's receipt_id, recomputed from its body,
 *      does not equal prev. The claimed receipt_id field sits outside its own preimage and is
 *      never consulted.
 *   7. `predecessor_is_deny`  for an action-result, the predecessor is a deny, which is terminal
 *      and is never the consumed decision.
 *   8. `predecessor_subject_agent_mismatch`, `predecessor_action_ref_mismatch`,
 *      `predecessor_delegation_ref_mismatch`  the member differs from the predecessor's.
 *   9. `decision_ref_absent` and `decision_ref_mismatch`  for an action-result, decision_ref is
 *      missing or differs from the predecessor's.
 *
 * Known difference from section 7.6. A supplied artifact that is not the record prev names
 * (checks 3, 4 and 6) is reported invalid. Section 7.6 separates a predecessor the verifier
 * cannot obtain, which is not established, from a contradiction in the record, which is invalid,
 * and the classification of a supplied non-matching artifact is left for the next draft revision.
 * The stage is also checked before the recomputed receipt_id, where section 7.6 lists the
 * receipt_id first.
 *
 * WHAT THIS DOES NOT ESTABLISH. It does not verify the predecessor's signatures or resolve any
 * key. The predecessor's content is bound only by the prev digest inside the receipt, so a
 * `valid` result means something only after the receipt itself was verified, with its signer and
 * the expected boundary identity. CALLERS VERIFY THE RECEIPT, AND THE PREDECESSOR IF THEY RELY ON
 * IT, SEPARATELY. It does not decide whether an approval was consumed, which is enforcement
 * boundary state. It does not make the composite verifier conform to every requirement of
 * section 7.6.
 */
export function verifyReceiptPredecessorV1(
  receipt: ReceiptV1,
  predecessor?: ReceiptV1 | null,
): ReceiptPredecessorVerificationV1 {
  // Read through an unknown-shaped view: this primitive is exported, so it can be handed a
  // receipt that never passed validateReceiptV1, and a direct field access on a non-object
  // would throw where a defined result is required.
  const record = receipt as unknown as Record<string, unknown> | null
  const receiptType = typeof record === 'object' && record !== null && !Array.isArray(record)
    ? record.receipt_type
    : undefined
  if (receiptType !== 'aps:action-result:v1' && receiptType !== 'aps:policy-decision:v1') {
    return result('not_applicable', null, null)
  }
  const isResult = receiptType === 'aps:action-result:v1'
  const expectedType = isResult ? 'aps:policy-decision:v1' : 'aps:action-intent:v1'

  if (predecessor === undefined || predecessor === null) {
    return result('indeterminate', 'predecessor_not_supplied', 'no predecessor receipt was supplied, so the prev binding was not established')
  }

  try {
    validateReceiptV1(predecessor)
  } catch (err) {
    return result('invalid', 'predecessor_malformed', err instanceof Error ? err.message : String(err))
  }

  if (predecessor.receipt_type !== expectedType) {
    return result('invalid', isResult ? 'predecessor_not_policy_decision' : 'predecessor_not_action_intent',
      `predecessor receipt_type is ${predecessor.receipt_type}, not ${expectedType}`)
  }

  if (typeof receipt.prev !== 'string') {
    return result('invalid', 'prev_absent', `the ${isResult ? 'action-result' : 'policy-decision'} record carries no prev to compare`)
  }

  const recomputed = computeReceiptIdV1(predecessor)
  if (recomputed !== receipt.prev) {
    return result('invalid', 'predecessor_receipt_id_mismatch',
      `prev ${receipt.prev} does not name the predecessor, whose body recomputes to ${recomputed}`, recomputed)
  }

  // draft-pidlisnyi-aps-06 section 7.6, step 9: a deny record is terminal and is never the
  // consumed decision, so an action-result that follows one is invalid on this axis.
  if (isResult && (predecessor.result as { verdict?: unknown } | null)?.verdict === 'deny') {
    return result('invalid', 'predecessor_is_deny',
      'the predecessor is a policy-decision with verdict deny, which is terminal and never admits an action', recomputed)
  }

  // Section 7.6, step 9: subject_agent, action_ref and delegation_ref equal those of the
  // predecessor, for an action-result and for a policy-decision alike.
  for (const [member, code] of [
    ['subject_agent', 'predecessor_subject_agent_mismatch'],
    ['action_ref', 'predecessor_action_ref_mismatch'],
    ['delegation_ref', 'predecessor_delegation_ref_mismatch'],
  ] as const) {
    if (receipt[member] !== predecessor[member]) {
      return result('invalid', code,
        `${member} ${String(receipt[member])} does not equal the predecessor ${member} ${String(predecessor[member])}`, recomputed)
    }
  }

  if (isResult) {
    if (typeof receipt.decision_ref !== 'string') {
      return result('invalid', 'decision_ref_absent', 'the action-result record carries no decision_ref to compare', recomputed)
    }
    if (predecessor.decision_ref !== receipt.decision_ref) {
      return result('invalid', 'decision_ref_mismatch',
        `decision_ref ${receipt.decision_ref} does not equal the predecessor decision_ref ${String(predecessor.decision_ref)}`, recomputed)
    }
  }

  return result('valid', null, null, recomputed)
}
