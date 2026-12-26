// Copyright (c) 2026 Tymofii Pidlisnyi
// SPDX-License-Identifier: Apache-2.0
// Governance transition approval, contract version 1: types.
// An approval authorizes one transition: from one exact state to one exact new state, in one
// governed system, under one policy. See src/core/governance-transition.ts.

import type { GovernanceArtifact, GovernanceDiff } from './governance.js'

/** The version of the contract. It is the domain tag inside every signed approval. */
export const GOVERNANCE_APPROVAL_CONTRACT = 'aps:governance-approval:v1'

/** Where a chain of states came from an earlier system. The mark stays on every later state.
 *  Recording rules that were already in force does not show that they were ever authorized. */
export interface GovernanceAdoption {
  /** The sequence at which existing rules were recorded. Authorization was checked only after it. */
  sequence: number
  recordedAt: string
}

/** What the application stores, where the issuer cannot write. It changes only by a compare and set. */
export interface GovernanceState {
  governanceDomain: string
  /** Counts committed states, starting at 1. */
  sequence: number
  /** `governanceArtifactDigest` of the committed artifact. */
  digest: string
  origin: 'established' | 'transition' | 'adopted'
  adoption: GovernanceAdoption | null
}

/** The current situation, from the application's own store. There is no default: leaving it out gives
 *  `indeterminate`, never a first establishment. */
export type CurrentGovernance =
  | { established: false }
  | { established: true; state: GovernanceState; artifact: GovernanceArtifact }

/** The relying party's policy. Every member is required, and an unknown member is refused, because a
 *  rule this version cannot read must not be skipped. Keys are 64 lower case hexadecimal characters. */
export interface GovernanceTransitionPolicy {
  /** The governed system this policy is for. It stops an approval for one system from working in another. */
  governanceDomain: string
  /** Use a new value every time a policy takes effect. That also withdraws open approvals. */
  revision: string
  /** Accepted issuer keys, each with the principal that holds it. There is no wildcard. */
  issuers: Record<string, string>
  /** Approver keys, each with the principal that holds it. Principals are names this policy assigns:
   *  two principals are not shown to be two people. */
  approvers: Record<string, string>
  /** Approvals for a removal, and for every change nobody compared. At least 1. */
  approvalsForRemoval: number
  /** Approvals for a weakening without a removal. Not more than for a removal. */
  approvalsForWeakening: number
  /** Approvals for a change that the comparison found to weaken nothing. Not more than for a weakening. */
  approvalsForOther: number
  /** The longest time between an approval's `approvedAt` and `expiresAt`. */
  maxApprovalSeconds: number
  /** What a first establishment needs: exactly this artifact, or this many approvals (at least 1). */
  establishment: { artifactDigest: string } | { approvals: number }
  /** Whether an approval by the issuer's own principal counts. */
  issuerMayApprove: boolean
  /** The declared name and version of the application's comparison, or null when it has none. The
   *  policy digest covers this name and not the code behind it. */
  comparison: { id: string; version: string } | null
}

/** The application's own comparison of the artifact in force with the proposed one. It has to compare
 *  what each rule says, not only its identifier. */
export type GovernanceComparison = (
  current: GovernanceArtifact, proposed: GovernanceArtifact,
) => Pick<GovernanceDiff, 'changeType' | 'removals'>

/** What an approver signs, as RFC 8785 JCS bytes without `signature`. The object is closed. */
export interface GovernanceTransitionApproval {
  domain: typeof GOVERNANCE_APPROVAL_CONTRACT
  governanceDomain: string
  transition: {
    from: { sequence: number; digest: string } | null
    to: { sequence: number; digest: string }
  }
  policy: { revision: string; digest: string }
  approver: { principalId: string; publicKey: string }
  approvedAt: string
  expiresAt: string
  signature: string
}

export type GovernanceCheck = 'passed' | 'failed' | 'not_run'

export type GovernanceReason =
  // Something the relying party has to supply is missing or unreadable: `indeterminate`.
  | 'TIME_NOT_SUPPLIED' | 'POLICY_NOT_USABLE' | 'STATE_NOT_SUPPLIED' | 'STATE_NOT_USABLE'
  | 'STATE_ARTIFACT_MISMATCH' | 'STATE_OF_ANOTHER_DOMAIN' | 'APPROVALS_NOT_SUPPLIED'
  // The policy names a comparison and none was passed, or one was passed that the policy does not name.
  | 'COMPARISON_NOT_SUPPLIED' | 'COMPARISON_NOT_DECLARED'
  // The proposal does not pass: `refused`.
  | 'ARTIFACT_NOT_USABLE' | 'CONTENT_HASH_MISMATCH' | 'ISSUER_SIGNATURE_INVALID' | 'ISSUER_NOT_ACCEPTED'
  | 'PREDECESSOR_MISMATCH' | 'NO_CHANGE' | 'NOT_YET_EFFECTIVE' | 'ARTIFACT_EXPIRED'
  | 'ESTABLISHMENT_NOT_PINNED' | 'COMPARISON_FAILED' | 'NOT_ENOUGH_APPROVALS'

export type GovernanceApprovalRejection =
  | 'NOT_USABLE' | 'UNSUPPORTED_CONTRACT' | 'ANOTHER_DOMAIN' | 'ANOTHER_STARTING_STATE' | 'ANOTHER_ARTIFACT'
  | 'ANOTHER_POLICY' | 'APPROVER_NOT_AUTHORIZED' | 'PRINCIPAL_MISMATCH' | 'ISSUER_IS_APPROVER'
  | 'WINDOW_NOT_OPEN' | 'WINDOW_EXPIRED' | 'WINDOW_TOO_LONG' | 'SIGNATURE_INVALID' | 'PRINCIPAL_ALREADY_COUNTED'

/** The answer for the supplied state, policy and time, and for nothing after them.
 *
 *  `authorized`: this transition satisfies the policy now. Nothing changed yet, and it is not permission
 *  to use the new rules. The application first commits `proposedState` with a compare and set on the
 *  current sequence and digest.
 *  `refused`: it does not satisfy the policy. `indeterminate`: the relying party left something out, or
 *  supplied something unreadable. */
export type GovernanceTransitionResult = GovernanceTransitionReport & (
  | { decision: 'authorized'; proposedState: GovernanceState; policy: { revision: string; digest: string } }
  | { decision: 'refused' | 'indeterminate'; proposedState: null })

export interface GovernanceTransitionReport {
  contract: typeof GOVERNANCE_APPROVAL_CONTRACT
  reasons: GovernanceReason[]
  checks: {
    artifact: GovernanceCheck
    issuer: GovernanceCheck
    predecessor: GovernanceCheck
    dates: GovernanceCheck
    approvals: GovernanceCheck
  }
  /** How the number of approvals was set. */
  requirement: {
    approvals: number
    kind: 'establishment' | 'removal' | 'weakening' | 'other'
    /** Whether the application's comparison was used. Without it every change counts as a removal. */
    compared: boolean
    comparison: { id: string; version: string } | null
    /** What the comparison answered, so that a later review can run it again on the two artifacts. */
    comparisonAnswer: { changeType: string; removals: string[] } | null
    /** The issuer's own label, or its `breaking` flag, asked for more than the comparison did. */
    raisedByIssuerLabel: boolean
  } | null
  /** One entry for each principal that counted. Empty when evaluation stopped before the approvals. */
  counted: Array<{ principalId: string; publicKey: string; expiresAt: string }>
  rejected: Array<{ index: number; reason: GovernanceApprovalRejection }>
  /** Top level members that this version does not know, in the artifact in force or in the proposed one.
   *  The digest covers them and nothing here interprets them, so for a later change they hold it to the
   *  removal threshold, also when one is dropped. */
  uninterpretedMembers: string[]
  /** Exceptions the policy used. */
  exceptions: Array<'ISSUER_APPROVAL_COUNTED'>
  policy: { revision: string; digest: string } | null
  evaluatedAt: string | null
  /** Commit before this moment, or ask again. Given in UTC, to the millisecond. Null means that no date limits the answer. The state and
   *  the policy revision limit it in every case. */
  validUntil: string | null
}

/** Point in time answer for one process loading its rules. It is not continuous enforcement. */
export interface GovernanceInForceResult {
  answer: 'in_force' | 'not_committed' | 'not_yet_effective' | 'expired' | 'indeterminate'
  checkedAt: string | null
  /** The artifact's own expiry. A newer committed state ends this answer earlier, and only reading the
   *  stored state again shows that. */
  expiresAt: string | null
  /** Set when these rules descend from rules that were recorded and never authorized here. */
  adoption: GovernanceAdoption | null
}

/** What approvals in the earlier format show. There is no verdict in it on purpose. */
export interface HistoricalGovernanceApprovals {
  contract: 'artifact-approval-legacy'
  /** Whether the artifact's content matches the content hash the approvals name. */
  contentMatches: boolean
  /** Approvals whose signature verifies over this artifact ID and content hash. */
  signaturesVerified: number
  /** Distinct principals among them, when the caller names the keys. Null otherwise. */
  distinctPrincipals: number | null
  /** What those signatures never covered. */
  notCovered: readonly string[]
}
