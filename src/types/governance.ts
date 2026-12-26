// Copyright (c) 2026 Tymofii Pidlisnyi
// SPDX-License-Identifier: Apache-2.0
// Governance Artifact Provenance — Types
// Module 21: Sign, version, and verify governance artifacts (floor.yaml, policies, configs)
// Gap 8B: Monotonic governance — weakening requires higher approval thresholds

// Change classification for governance updates
// Monotonic governance: strengthening is normal, weakening requires escalation
export type GovernanceChangeType = 'strengthening' | 'neutral' | 'weakening' | 'mixed' | 'initial'

// Diff result from comparing two governance artifacts
export interface GovernanceDiff {
  changeType: GovernanceChangeType
  additions: string[]       // new items added
  modifications: string[]   // changed items
  removals: string[]        // items removed (governance weakening)
  isWeakening: boolean      // true if any removals or enforcement downgrades
  isStrengthening: boolean  // true if only additions or enforcement upgrades
}

export interface GovernanceArtifact {
  artifactId: string
  artifactType: 'floor' | 'policy' | 'config' | 'delegation-template' | 'custom'
  version: string                    // semver: "1.0.0"
  previousVersion: string | null     // null for initial version
  previousArtifactId: string | null  // forms a version chain
  contentHash: string                // sha256 of raw content
  content: string                    // the actual artifact content
  issuer: string                     // public key of the author
  effectiveFrom: string              // ISO timestamp
  expiresAt: string | null           // null = no expiry
  breaking: boolean                  // requires re-attestation?
  supersedes: string | null          // artifactId this replaces
  rollbackAllowed: boolean
  // Gap 8B: Change classification — monotonic governance
  changeType: GovernanceChangeType   // how this version relates to previous
  additions: string[]                // new principles/rules added
  modifications: string[]            // changed principles/rules
  removals: string[]                 // removed principles/rules (triggers higher threshold)
  credentialLifecycle?: CredentialLifecyclePolicy  // #1717: session/TTL/revocation policy
  metadata: Record<string, unknown>  // extensible
  createdAt: string
  signature: string                  // Ed25519 over canonical form (excludes signature + content)
}

export interface GovernanceEnvelope {
  artifact: GovernanceArtifact
  approvals: GovernanceApproval[]    // multi-party approval chain
}

export interface GovernanceApproval {
  approver: string       // public key
  approvedAt: string     // ISO timestamp
  artifactId: string     // what was approved
  contentHash: string    // hash at time of approval
  signature: string      // Ed25519 over canonical approval payload
}

export interface GovernanceVerification {
  valid: boolean
  errors: string[]
  /** Non-fatal notes about how the policy was interpreted. Carries the
   *  ignored-wildcard note, so a narrowed allowlist is legible rather than
   *  silently applied. */
  warnings: string[]
  contentIntegrity: boolean    // hash matches content
  signatureValid: boolean      // issuer signature valid
  chainValid: boolean          // version chain is consistent
  notExpired: boolean
  approvalsValid: boolean      // all approval signatures valid
  /** 'not_established' when approvals were required and the policy names no
   *  approver principals. Such a result is never valid. */
  approverAuthority?: 'established' | 'not_established' | 'not_required'
  weakeningApproved: boolean   // weakening changes have sufficient approvals
  /** Whether the kind of change was established by the relying party.
   *  'initial': no artifact in force was supplied and the new one names none.
   *  'unchanged': content, type and credential lifecycle equal the artifact in force.
   *  'established': `policy.classifyChange` compared the two.
   *  'not_established': they differ, or the artifact in force is missing, and
   *  nothing but the issuer's label says how. Held to the removal threshold. */
  changeClassification?: 'initial' | 'unchanged' | 'established' | 'not_established'
}

/** Wildcard entry for GovernanceLoadPolicy.allowedIssuers: accept an
 *  artifact from any issuer.
 *
 *  It is honoured ONLY when it is the SOLE entry of the list. This is not a
 *  style preference, it is the safety property: `['*']` is spread and
 *  appended to, and a wildcard that survived concatenation would turn the
 *  idiom an operator uses to HARDEN a policy
 *
 *      { ...DEFAULT_LOAD_POLICY,
 *        allowedIssuers: [...DEFAULT_LOAD_POLICY.allowedIssuers, myKey] }
 *
 *  into one that disables the check. Naming any issuer alongside the
 *  wildcard means the operator named issuers, so the list is read as a
 *  closed allowlist of the named ones and the wildcard is dropped with a
 *  warning on the result. */
export const ANY_ISSUER = '*'

export interface GovernanceLoadPolicy {
  requireSignature: boolean        // reject unsigned artifacts
  requireApprovals: number         // min approval count (0 = no requirement)
  /** Issuer public keys this policy accepts.
   *
   *    []                  accepts none, rejects every artifact
   *    ['*']               accepts any issuer (ANY_ISSUER, sole entry only)
   *    [k1, k2]            closed allowlist
   *    ['*', k1]           closed allowlist of [k1]; the wildcard is
   *                        dropped and reported in `warnings`
   *
   *  An empty list used to skip the check entirely, which made "no anchors"
   *  and "all anchors" the same input. */
  allowedIssuers: string[]
  /** Which principal each approver key belongs to, from the relying party's own
   *  records. An approval counts only when its key is listed here, and each
   *  principal counts once however many keys it holds. Absent means approver
   *  authority cannot be established, so no approval counts. */
  approverPrincipals?: Record<string, string>
  allowExpired: boolean            // default false
  allowBreakingWithoutApproval: boolean  // default false
  // Gap 8B: Differential thresholds for governance weakening
  requireApprovalsForWeakening: number   // min approvals for weakening changes (default: 1)
  requireApprovalsForRemoval: number     // min approvals for removals (default: 2)
  blockWeakeningWithoutApproval: boolean // hard-block weakening with 0 approvals (default: true)
  /** The relying party's own comparison of the artifact in force with the new
   *  one. The issuer's `changeType` is only its claim, so without this function
   *  every changed artifact needs `requireApprovalsForRemoval` approvals.
   *  Compare what each rule says and not only its identifier: a rule that keeps
   *  its identifier and loses its force is a weakening. The issuer's label can
   *  still raise the requirement. */
  classifyChange?: (previous: GovernanceArtifact, next: GovernanceArtifact) => Pick<GovernanceDiff, 'changeType' | 'removals'>
}

export const DEFAULT_LOAD_POLICY: GovernanceLoadPolicy = {
  requireSignature: true,
  requireApprovals: 0,
  // The shipped default has always accepted any issuer. It now says so
  // instead of expressing it as an empty allowlist.
  allowedIssuers: [ANY_ISSUER],
  allowExpired: false,
  allowBreakingWithoutApproval: false,
  requireApprovalsForWeakening: 1,
  requireApprovalsForRemoval: 2,
  blockWeakeningWithoutApproval: true,
}

// ── Credential Lifecycle Policy (#1717) ──

export interface CredentialLifecyclePolicy {
  /** Maximum session duration in seconds before re-authentication required */
  maxSessionDurationSeconds: number
  /** Optional URL for real-time revocation checks */
  revocationEndpoint?: string
  /** Credential time-to-live in seconds from issuance */
  credentialTTLSeconds: number
  /** How often (seconds) to poll revocation endpoint */
  revocationCheckFrequencySeconds: number
}
