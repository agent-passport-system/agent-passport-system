// Copyright (c) 2026 Tymofii Pidlisnyi
// SPDX-License-Identifier: Apache-2.0
// Governance transition approval, contract version 1.
//
// `authorizeGovernanceTransition` answers one question: does this transition satisfy the relying
// party's policy, given the state, the policy and the time the relying party supplied? It keeps no
// state and reads no clock. It does not establish that the supplied state is current, that the
// transition is committed once, or that a running process still follows the committed rules. Those are
// the application's duties, listed in docs/governance/transitions.md.

import { createHash } from 'node:crypto'
import { sign, verify } from '../crypto/keys.js'
import { canonicalize } from './canonical.js'
import { canonicalizeJCSForWrite } from './canonical-jcs.js'
import { parseRfc3339, formatRfc3339 } from './rfc3339.js'
import type { GovernanceApproval, GovernanceArtifact } from '../types/governance.js'
import { verifyApproval } from './governance.js'
import {
  GOVERNANCE_APPROVAL_CONTRACT,
  type CurrentGovernance, type GovernanceApprovalRejection, type GovernanceComparison,
  type GovernanceInForceResult, type GovernanceReason, type GovernanceState,
  type GovernanceTransitionApproval, type GovernanceTransitionPolicy, type GovernanceTransitionReport, type GovernanceTransitionResult,
  type HistoricalGovernanceApprovals,
} from '../types/governance-transition.js'

export { GOVERNANCE_APPROVAL_CONTRACT } from '../types/governance-transition.js'

const ARTIFACT_DIGEST_DOMAIN = 'aps:governance-artifact-digest:v1'
const POLICY_DIGEST_DOMAIN = 'aps:governance-policy-digest:v1'

// ── reading input ──────────────────────────────────────────────────────────

const KEY = /^[0-9a-f]{64}$/
const DIGEST = /^sha256:[0-9a-f]{64}$/
const isText = (v: unknown): v is string => typeof v === 'string' && v !== ''
const isCount = (v: unknown, min: number): v is number => Number.isSafeInteger(v) && (v as number) >= min
const isRecord = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v)
const isTexts = (v: unknown): v is string[] => Array.isArray(v) && v.every(x => typeof x === 'string')
const hasOnly = (v: unknown, names: readonly string[]): v is Record<string, unknown> =>
  isRecord(v) && Object.keys(v).length === names.length && names.every(n => Object.hasOwn(v, n))

/** An unpaired surrogate has no UTF-8 form. Node writes U+FFFD in its place, so two different texts would
 *  have one hash. */
const wellFormed = (s: string): boolean => !/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(s)

/** A frozen private copy of plain JSON data. Everything is read once, here, so a getter, a proxy or a
 *  comparison function cannot show one value to a check and another to the digest. Anything that is not
 *  plain JSON is refused, because it could serialize to the bytes of a different value. */
function snapshot<T>(value: T, depth = 0): T {
  if (depth > 64) throw new TypeError('nested too deeply')
  if (value === null || typeof value === 'boolean') return value
  if (typeof value === 'string') {
    if (!wellFormed(value)) throw new TypeError('unpaired surrogate')
    return value
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new TypeError('not a JSON number')
    return (value === 0 ? 0 : value) as T // -0 and 0 have the same bytes
  }
  if (typeof value !== 'object') throw new TypeError('not JSON data')
  const list = Array.isArray(value)
  const proto = Object.getPrototypeOf(value)
  if (list ? proto !== Array.prototype : proto !== Object.prototype && proto !== null) throw new TypeError('not plain JSON data')
  const out: any = list ? [] : {}
  const keys = Reflect.ownKeys(value as object)
  if (list && keys.length !== (value as unknown[]).length + 1) throw new TypeError('not a plain list')
  for (const key of keys) {
    if (list && key === 'length') continue
    const d = Object.getOwnPropertyDescriptor(value, key)
    // An accessor has no `value`, so the call below refuses it like any other undefined value.
    if (typeof key !== 'string' || !d || !d.enumerable) throw new TypeError('not plain JSON data')
    Object.defineProperty(out, key, { value: snapshot(d.value, depth + 1), enumerable: true })
  }
  return Object.freeze(out)
}

/** The snapshot, or null when the value cannot be read as plain JSON data. */
function read<T>(value: T, depth = 0): T | null {
  try { return value === undefined ? null : snapshot(value, depth) } catch { return null }
}

/** Each entry read by itself, so one that cannot be read does not hide the others. Null when the list
 *  itself cannot be read. */
function readList(list: unknown): unknown[] | null {
  try {
    if (!Array.isArray(list)) return null
    return Array.from({ length: list.length }, (_, i) => read(Object.getOwnPropertyDescriptor(list, i)?.value))
  } catch { return null }
}

/** The years 0000 to 9999 in UTC. An offset can put a time outside them, and RFC 3339 cannot write that. */
const FIRST_WRITABLE = -62167219200000, LAST_WRITABLE = 253402300799999

function digest(domain: string, value: unknown): string {
  return 'sha256:' + createHash('sha256').update(canonicalizeJCSForWrite({ domain, value }), 'utf8').digest('hex')
}

// ── the artifact ───────────────────────────────────────────────────────────

const ARTIFACT_TYPES = ['floor', 'policy', 'config', 'delegation-template', 'custom']
const textOrNull = (v: unknown) => v === null || typeof v === 'string'
const isFlag = (v: unknown) => typeof v === 'boolean'
const isTime = (v: unknown) => parseRfc3339(v).ok
const ARTIFACT_MEMBERS: Record<string, (v: unknown) => boolean> = {
  artifactId: isText, artifactType: v => ARTIFACT_TYPES.includes(v as string), version: isText,
  previousVersion: textOrNull, previousArtifactId: textOrNull,
  contentHash: v => typeof v === 'string' && KEY.test(v), content: v => typeof v === 'string',
  issuer: v => typeof v === 'string' && KEY.test(v.toLowerCase()),
  effectiveFrom: isTime, expiresAt: v => v === null || isTime(v), breaking: isFlag, supersedes: textOrNull, rollbackAllowed: isFlag,
  changeType: isText, additions: isTexts, modifications: isTexts, removals: isTexts, metadata: isRecord,
  createdAt: isTime, signature: isText,
}
const OPTIONAL_ARTIFACT_MEMBERS: Record<string, (v: unknown) => boolean> = { credentialLifecycle: isRecord }

function usableArtifact(a: unknown): a is GovernanceArtifact {
  return isRecord(a)
    && Object.entries(ARTIFACT_MEMBERS).every(([name, ok]) => Object.hasOwn(a, name) && ok(a[name]))
    && Object.entries(OPTIONAL_ARTIFACT_MEMBERS).every(([name, ok]) => !Object.hasOwn(a, name) || ok(a[name]))
}
const uninterpreted = (a: GovernanceArtifact): string[] =>
  Object.keys(a).filter(k => !Object.hasOwn(ARTIFACT_MEMBERS, k) && !Object.hasOwn(OPTIONAL_ARTIFACT_MEMBERS, k)).sort()

function withoutContentAndSignature(a: GovernanceArtifact): Record<string, unknown> {
  const { content: _content, signature: _signature, ...rest } = a
  return rest
}

/** The digest an approval names: every member of the artifact, known to this version or not, except
 *  `content`, which `contentHash` stands for, and the issuer's `signature`. It throws when the artifact
 *  is not usable or its content does not match its hash. */
export function governanceArtifactDigest(artifact: GovernanceArtifact): string {
  const a = snapshot(artifact)
  if (!usableArtifact(a)) throw new TypeError('not a usable governance artifact')
  if (!contentMatches(a)) throw new TypeError('the content does not match contentHash')
  return digest(ARTIFACT_DIGEST_DOMAIN, withoutContentAndSignature(a))
}

const contentMatches = (a: GovernanceArtifact): boolean =>
  createHash('sha256').update(a.content, 'utf8').digest('hex') === a.contentHash

function issuerSigned(a: GovernanceArtifact): boolean {
  // The artifact's own signature keeps its published format. It leaves out members that are null, and
  // the digest above does not, so two artifacts that differ only in a null member share a signature and
  // never a digest.
  const { content: _content, signature, ...signable } = a
  try { return verify(canonicalize(signable), signature, a.issuer) } catch { return false }
}

// ── the policy ─────────────────────────────────────────────────────────────

const POLICY_MEMBERS = ['governanceDomain', 'revision', 'issuers', 'approvers', 'approvalsForRemoval', 'approvalsForWeakening',
  'approvalsForOther', 'maxApprovalSeconds', 'establishment', 'issuerMayApprove', 'comparison'] as const

function usablePolicy(p: unknown): p is GovernanceTransitionPolicy {
  if (!hasOnly(p, POLICY_MEMBERS)) return false
  const people = (v: unknown): v is Record<string, string> => isRecord(v) && Object.entries(v).every(([k, who]) => KEY.test(k) && isText(who))
  if (!isText(p.governanceDomain) || !isText(p.revision) || !people(p.issuers) || !people(p.approvers)) return false
  // One key cannot stand for two principals.
  const { issuers, approvers } = p
  if (Object.keys(issuers).some(k => Object.hasOwn(approvers, k) && approvers[k] !== issuers[k])) return false
  if (!isCount(p.approvalsForRemoval, 1) || !isCount(p.approvalsForWeakening, 0) || !isCount(p.approvalsForOther, 0)) return false
  if (p.approvalsForWeakening > p.approvalsForRemoval || p.approvalsForOther > p.approvalsForWeakening) return false
  if (!isCount(p.maxApprovalSeconds, 1) || typeof p.issuerMayApprove !== 'boolean') return false
  const e = p.establishment, c = p.comparison
  if (!(hasOnly(e, ['artifactDigest']) && typeof e.artifactDigest === 'string' && DIGEST.test(e.artifactDigest))
    && !(hasOnly(e, ['approvals']) && isCount(e.approvals, 1))) return false
  return c === null || (hasOnly(c, ['id', 'version']) && isText(c.id) && isText(c.version))
}

/** The digest of the declared policy. Two evaluations with the same digest declared the same data. That
 *  does not show that their comparison functions, or the SDK versions they ran on, behaved the same. */
export function governancePolicyDigest(policy: GovernanceTransitionPolicy): string {
  const p = snapshot(policy)
  if (!usablePolicy(p)) throw new TypeError('not a usable governance transition policy')
  return digest(POLICY_DIGEST_DOMAIN, p)
}

// ── the state ──────────────────────────────────────────────────────────────

function usableState(s: unknown): s is GovernanceState {
  if (!hasOnly(s, ['governanceDomain', 'sequence', 'digest', 'origin', 'adoption'])) return false
  const { sequence } = s
  if (!isText(s.governanceDomain) || !isCount(sequence, 1) || typeof s.digest !== 'string' || !DIGEST.test(s.digest)) return false
  const a = s.adoption
  if (a !== null && !(hasOnly(a, ['sequence', 'recordedAt']) && isCount(a.sequence, 1) && a.sequence <= sequence && parseRfc3339(a.recordedAt).ok)) return false
  if (s.origin === 'adopted') return a !== null && a.sequence === sequence
  if (s.origin === 'established') return a === null && sequence === 1
  return s.origin === 'transition' && sequence > 1 && (a === null || (a.sequence as number) < sequence)
}

type Current = { from: null } | { from: { sequence: number; digest: string }; state: GovernanceState; artifact: GovernanceArtifact }

function readCurrent(input: CurrentGovernance | undefined | null, governanceDomain: string): Current | GovernanceReason {
  if (input === undefined || input === null) return 'STATE_NOT_SUPPLIED'
  const c = read(input, -1) as CurrentGovernance | null // the artifact in it has the full depth to itself
  if (hasOnly(c, ['established']) && c.established === false) return { from: null }
  if (!hasOnly(c, ['established', 'state', 'artifact']) || c.established !== true || !usableState(c.state)) return 'STATE_NOT_USABLE'
  const state = c.state, artifact = c.artifact
  if (state.governanceDomain !== governanceDomain) return 'STATE_OF_ANOTHER_DOMAIN'
  try {
    if (governanceArtifactDigest(artifact as GovernanceArtifact) !== state.digest) return 'STATE_ARTIFACT_MISMATCH'
  } catch { return 'STATE_NOT_USABLE' }
  if (!Number.isSafeInteger(state.sequence + 1)) return 'STATE_NOT_USABLE'
  return { from: { sequence: state.sequence, digest: state.digest }, state, artifact: artifact as GovernanceArtifact }
}

/** Record rules that are already in force, when a system moves to this contract. It checks that the
 *  artifact is usable, that its content matches its hash and that its issuer signed it. It does not check
 *  who the issuer is, or that the dates are open, and it does not authorize the rules, now or for the
 *  past. The mark stays on every later state. Review the rules by hand before you record them. */
export function adoptGovernanceState(input: { governanceDomain: string; artifact: GovernanceArtifact; recordedAt: string }): GovernanceState {
  const { governanceDomain, recordedAt } = input
  if (!isText(governanceDomain) || !wellFormed(governanceDomain)) throw new TypeError('a governance domain is required')
  if (!parseRfc3339(recordedAt).ok) throw new TypeError('recordedAt is not a readable time')
  const artifact = snapshot(input.artifact)
  const digestOf = governanceArtifactDigest(artifact)
  if (!issuerSigned(artifact)) throw new Error('the issuer signature does not verify')
  return Object.freeze({
    governanceDomain, sequence: 1, digest: digestOf, origin: 'adopted' as const,
    adoption: Object.freeze({ sequence: 1, recordedAt }),
  })
}

// ── approvals ──────────────────────────────────────────────────────────────

const APPROVAL_MEMBERS = ['domain', 'governanceDomain', 'transition', 'policy', 'approver', 'approvedAt', 'expiresAt', 'signature'] as const

/** The exact text an approver signs. */
export function governanceApprovalSignContent(approval: Omit<GovernanceTransitionApproval, 'signature'>): string {
  const { domain, governanceDomain, transition, policy, approver, approvedAt, expiresAt } = snapshot(approval)
  return canonicalizeJCSForWrite({ domain, governanceDomain, transition, policy, approver, approvedAt, expiresAt })
}

/** Approve one transition. `current`, `proposed` and `policy` have to come from the approver's own
 *  view of the system and not from the person asking for the approval. */
export function approveGovernanceTransition(input: {
  current: CurrentGovernance
  proposed: GovernanceArtifact
  policy: GovernanceTransitionPolicy
  approver: { principalId: string; publicKey: string; privateKey: string }
  approvedAt: string
  expiresAt: string
}): GovernanceTransitionApproval {
  const policy = snapshot(input.policy)
  if (!usablePolicy(policy)) throw new TypeError('not a usable governance transition policy')
  const current = readCurrent(input.current, policy.governanceDomain)
  if (typeof current === 'string') throw new TypeError(`the current state is not usable: ${current}`)
  const { principalId, publicKey, privateKey } = input.approver
  if (!Object.hasOwn(policy.approvers, publicKey) || policy.approvers[publicKey] !== principalId) {
    throw new Error('the policy does not name this key and principal as an approver')
  }
  const from = parseRfc3339(input.approvedAt), until = parseRfc3339(input.expiresAt)
  if (!from.ok || !until.ok || until.ms <= from.ms || until.ms - from.ms > policy.maxApprovalSeconds * 1000) {
    throw new Error('the approval window is not readable, is empty or is longer than the policy allows')
  }
  const body: Omit<GovernanceTransitionApproval, 'signature'> = {
    domain: GOVERNANCE_APPROVAL_CONTRACT,
    governanceDomain: policy.governanceDomain,
    transition: {
      from: current.from,
      to: { sequence: (current.from?.sequence ?? 0) + 1, digest: governanceArtifactDigest(input.proposed) },
    },
    policy: { revision: policy.revision, digest: digest(POLICY_DIGEST_DOMAIN, policy) },
    approver: { principalId, publicKey },
    approvedAt: input.approvedAt,
    expiresAt: input.expiresAt,
  }
  return { ...body, signature: sign(governanceApprovalSignContent(body), privateKey) }
}

function usableApproval(a: unknown): a is GovernanceTransitionApproval {
  const point = (v: unknown) => hasOnly(v, ['sequence', 'digest']) && isCount(v.sequence, 1) && typeof v.digest === 'string' && DIGEST.test(v.digest)
  return hasOnly(a, APPROVAL_MEMBERS) && isText(a.governanceDomain)
    && hasOnly(a.transition, ['from', 'to']) && (a.transition.from === null || point(a.transition.from)) && point(a.transition.to)
    && hasOnly(a.policy, ['revision', 'digest']) && isText(a.policy.revision) && typeof a.policy.digest === 'string'
    && hasOnly(a.approver, ['principalId', 'publicKey']) && isText(a.approver.principalId) && typeof a.approver.publicKey === 'string' && KEY.test(a.approver.publicKey)
    && typeof a.signature === 'string'
}

// ── the requirement ────────────────────────────────────────────────────────

/** What a comparison may answer. */
const COMPARISON_TYPES = ['strengthening', 'neutral', 'weakening', 'mixed']
const LEVEL = { other: 0, weakening: 1, removal: 2 } as const
type Kind = keyof typeof LEVEL
const higher = (a: Kind, b: Kind): Kind => LEVEL[a] >= LEVEL[b] ? a : b

/** A type this version does not know counts as a removal. */
function kindOf(changeType: unknown, removals: unknown): Kind {
  if (!Array.isArray(removals) || removals.length > 0 || changeType === 'mixed') return 'removal'
  if (changeType === 'weakening') return 'weakening'
  return changeType === 'strengthening' || changeType === 'neutral' || changeType === 'initial' ? 'other' : 'removal'
}

// ── the decision ───────────────────────────────────────────────────────────

/** Does this transition satisfy the policy, for the supplied state and time? It never throws. Read
 *  `decision`, and commit `proposedState` with a compare and set on the current sequence and digest
 *  before anything uses the new rules. */
export function authorizeGovernanceTransition(input: {
  current: CurrentGovernance
  proposed: GovernanceArtifact
  approvals: readonly GovernanceTransitionApproval[]
  policy: GovernanceTransitionPolicy
  /** The time from a clock the relying party trusts, as RFC 3339. */
  now: string
  /** Required exactly when the policy declares a `comparison`. */
  classifyChange?: GovernanceComparison
}): GovernanceTransitionResult {
  const r: GovernanceTransitionReport & { decision: GovernanceTransitionResult['decision']; proposedState: GovernanceState | null } = {
    contract: GOVERNANCE_APPROVAL_CONTRACT, decision: 'indeterminate', reasons: [],
    checks: { artifact: 'not_run', issuer: 'not_run', predecessor: 'not_run', dates: 'not_run', approvals: 'not_run' },
    requirement: null, counted: [], rejected: [], uninterpretedMembers: [], exceptions: [], policy: null,
    evaluatedAt: null, validUntil: null, proposedState: null,
  }
  const incomplete = (reason: GovernanceReason) => { r.reasons.push(reason); return r as GovernanceTransitionResult }

  // 1. What the relying party has to supply.
  let args: { current: unknown; proposed: unknown; approvals: unknown; policy: unknown; now: unknown; classifyChange: unknown }
  try {
    const { current, proposed, approvals, policy, now, classifyChange } = input
    args = { current, proposed, approvals, policy, now, classifyChange }
  } catch { return incomplete('STATE_NOT_SUPPLIED') }
  const now = parseRfc3339(args.now)
  if (!now.ok || now.ms < FIRST_WRITABLE || now.ms > LAST_WRITABLE) return incomplete('TIME_NOT_SUPPLIED')
  r.evaluatedAt = args.now as string
  const policy = read(args.policy)
  if (!usablePolicy(policy)) return incomplete('POLICY_NOT_USABLE')
  let policyDigest: string
  try { policyDigest = digest(POLICY_DIGEST_DOMAIN, policy) } catch { return incomplete('POLICY_NOT_USABLE') }
  r.policy = { revision: policy.revision, digest: policyDigest }
  const current = readCurrent(args.current as CurrentGovernance, policy.governanceDomain)
  if (typeof current === 'string') return incomplete(current)
  const compare = args.classifyChange
  if (policy.comparison !== null && typeof compare !== 'function') return incomplete('COMPARISON_NOT_SUPPLIED')
  if (policy.comparison === null && compare !== undefined) return incomplete('COMPARISON_NOT_DECLARED')
  const approvals = readList(args.approvals)
  if (approvals === null) return incomplete('APPROVALS_NOT_SUPPLIED')

  // 2. The proposed artifact. Without a usable one there is nothing to approve.
  r.decision = 'refused'
  const proposed = read(args.proposed)
  let to = ''
  if (!usableArtifact(proposed)) { r.checks.artifact = 'failed'; return incomplete('ARTIFACT_NOT_USABLE') }
  if (!contentMatches(proposed)) { r.checks.artifact = 'failed'; return incomplete('CONTENT_HASH_MISMATCH') }
  try { to = digest(ARTIFACT_DIGEST_DOMAIN, withoutContentAndSignature(proposed)) } catch { r.checks.artifact = 'failed'; return incomplete('ARTIFACT_NOT_USABLE') }
  r.uninterpretedMembers = [...new Set([...uninterpreted(proposed), ...(current.from === null ? [] : uninterpreted(current.artifact))])].sort()
  const fail = (check: keyof typeof r.checks, reason: GovernanceReason) => { r.checks[check] = 'failed'; r.reasons.push(reason) }
  r.checks.artifact = 'passed'
  if (!issuerSigned(proposed)) fail('artifact', 'ISSUER_SIGNATURE_INVALID')

  const issuerKey = proposed.issuer.toLowerCase()
  const issuer = Object.hasOwn(policy.issuers, issuerKey) ? policy.issuers[issuerKey] : null
  r.checks.issuer = 'passed'
  if (issuer === null) fail('issuer', 'ISSUER_NOT_ACCEPTED')

  r.checks.predecessor = 'passed'
  if (current.from === null) {
    if (proposed.previousArtifactId !== null || proposed.previousVersion !== null) fail('predecessor', 'PREDECESSOR_MISMATCH')
  } else if (to === current.from.digest) {
    fail('predecessor', 'NO_CHANGE')
  } else if (proposed.previousArtifactId !== current.artifact.artifactId || proposed.previousVersion !== current.artifact.version) {
    fail('predecessor', 'PREDECESSOR_MISMATCH')
  }

  const effective = parseRfc3339(proposed.effectiveFrom)
  const expiry = proposed.expiresAt === null ? null : parseRfc3339(proposed.expiresAt)
  r.checks.dates = 'passed'
  if (!effective.ok || effective.ms > now.ms) fail('dates', 'NOT_YET_EFFECTIVE')
  if (expiry && (!expiry.ok || expiry.ms <= now.ms)) fail('dates', 'ARTIFACT_EXPIRED')

  // 3. How many approvals. The issuer's label can raise the number and never lower it.
  let needed: number
  if (current.from === null) {
    if ('artifactDigest' in policy.establishment) {
      needed = 0
      if (policy.establishment.artifactDigest !== to) fail('approvals', 'ESTABLISHMENT_NOT_PINNED')
    } else needed = policy.establishment.approvals
    r.requirement = { approvals: needed, kind: 'establishment', compared: false, comparison: null, comparisonAnswer: null, raisedByIssuerLabel: false }
  } else {
    let found: Kind = 'removal', compared = false, comparisonAnswer: { changeType: string; removals: string[] } | null = null
    if (typeof compare === 'function') {
      try {
        const own = read(compare(current.artifact, proposed)) as { changeType?: unknown; removals?: unknown } | null
        if (!isRecord(own) || !COMPARISON_TYPES.includes(own.changeType as string) || !isTexts(own.removals)) throw new TypeError()
        found = kindOf(own.changeType, own.removals); compared = true
        comparisonAnswer = { changeType: own.changeType as string, removals: own.removals }
      } catch { fail('approvals', 'COMPARISON_FAILED') }
    }
    let label = kindOf(proposed.changeType, proposed.removals)
    if (proposed.breaking) label = higher(label, 'weakening')
    let kind = higher(found, label)
    if (r.uninterpretedMembers.length > 0) kind = 'removal'
    needed = { removal: policy.approvalsForRemoval, weakening: policy.approvalsForWeakening, other: policy.approvalsForOther }[kind]
    r.requirement = { approvals: needed, kind, compared, comparison: policy.comparison, comparisonAnswer, raisedByIssuerLabel: compared && LEVEL[label] > LEVEL[found] }
  }

  // 4. Which approvals count: this system, this start, this artifact, this policy, an authorized
  //    principal, an open window and a valid signature. The checks that name a difference come before
  //    the signature, so an approval of something else says what it was for.
  const best = new Map<string, { index: number; publicKey: string; until: number; expiresAt: string }>()
  const reject = (index: number, reason: GovernanceApprovalRejection) => { r.rejected.push({ index, reason }) }
  const check = (a: unknown, index: number): void => {
    if (isRecord(a) && Object.hasOwn(a, 'domain') && a.domain !== GOVERNANCE_APPROVAL_CONTRACT) return reject(index, 'UNSUPPORTED_CONTRACT')
    if (!usableApproval(a)) return reject(index, 'NOT_USABLE')
    if (a.governanceDomain !== policy.governanceDomain) return reject(index, 'ANOTHER_DOMAIN')
    const { from, to: target } = a.transition
    if ((from === null) !== (current.from === null)
      || (from && current.from && (from.sequence !== current.from.sequence || from.digest !== current.from.digest))) return reject(index, 'ANOTHER_STARTING_STATE')
    if (target.digest !== to || target.sequence !== (current.from?.sequence ?? 0) + 1) return reject(index, 'ANOTHER_ARTIFACT')
    if (a.policy.revision !== policy.revision || a.policy.digest !== policyDigest) return reject(index, 'ANOTHER_POLICY')
    const { principalId, publicKey } = a.approver
    if (!Object.hasOwn(policy.approvers, publicKey)) return reject(index, 'APPROVER_NOT_AUTHORIZED')
    if (policy.approvers[publicKey] !== principalId) return reject(index, 'PRINCIPAL_MISMATCH')
    if (principalId === issuer && !policy.issuerMayApprove) return reject(index, 'ISSUER_IS_APPROVER')
    const opened = parseRfc3339(a.approvedAt), until = parseRfc3339(a.expiresAt)
    if (!opened.ok || !until.ok || until.ms <= opened.ms) return reject(index, 'NOT_USABLE')
    if (until.ms - opened.ms > policy.maxApprovalSeconds * 1000) return reject(index, 'WINDOW_TOO_LONG')
    if (opened.ms > now.ms) return reject(index, 'WINDOW_NOT_OPEN')
    if (until.ms <= now.ms) return reject(index, 'WINDOW_EXPIRED')
    let signed = false
    try { signed = verify(governanceApprovalSignContent(a), a.signature, publicKey) } catch { signed = false }
    if (!signed) return reject(index, 'SIGNATURE_INVALID')
    // One principal counts once, with the approval that stays open longest.
    const known = best.get(principalId)
    if (known && known.until >= until.ms) return reject(index, 'PRINCIPAL_ALREADY_COUNTED')
    if (known) reject(known.index, 'PRINCIPAL_ALREADY_COUNTED')
    best.set(principalId, { index, publicKey, until: until.ms, expiresAt: a.expiresAt })
  }
  approvals.forEach(check)
  r.rejected.sort((a, b) => a.index - b.index)
  const counted = [...best.entries()].sort((a, b) => b[1].until - a[1].until || (a[0] < b[0] ? -1 : 1))
  r.counted = counted.map(([principalId, v]) => ({ principalId, publicKey: v.publicKey, expiresAt: v.expiresAt }))
  if (issuer !== null && best.has(issuer)) r.exceptions.push('ISSUER_APPROVAL_COUNTED')
  if (counted.length < needed) fail('approvals', 'NOT_ENOUGH_APPROVALS')
  else if (r.checks.approvals === 'not_run') r.checks.approvals = 'passed'

  if (r.reasons.length > 0) return r as GovernanceTransitionResult

  // 5. Authorized, for this state, this policy and this time.
  const ends = [
    ...(needed > 0 ? [counted[needed - 1][1].until] : []), // after this moment fewer than needed remain open
    ...(expiry?.ok ? [expiry.ms] : []),
  ]
  r.decision = 'authorized'
  r.validUntil = ends.length > 0 ? formatRfc3339(Math.min(...ends, LAST_WRITABLE)) : null
  r.proposedState = {
    governanceDomain: policy.governanceDomain, sequence: (current.from?.sequence ?? 0) + 1, digest: to,
    origin: current.from === null ? 'established' : 'transition',
    adoption: current.from === null ? null : current.state.adoption,
  }
  return r as GovernanceTransitionResult
}

/** Is this artifact the committed one, and inside its own dates, at this moment? Call it when a process
 *  loads the rules, with the state read from the store just before. The answer holds for that moment. It
 *  does not watch anything: a state committed a second later, or an expiry, ends it without notice. A
 *  process that keeps running has to read the state again before the decisions that depend on it. */
export function checkGovernanceInForce(input: { governanceDomain: string; state: GovernanceState; artifact: GovernanceArtifact; now: string }): GovernanceInForceResult {
  const out: GovernanceInForceResult = { answer: 'indeterminate', checkedAt: null, expiresAt: null, adoption: null }
  try {
    const state = snapshot(input.state), artifact = read(input.artifact), at = input.now, now = parseRfc3339(at)
    if (!now.ok || !usableState(state) || artifact === null || state.governanceDomain !== input.governanceDomain) return out
    out.checkedAt = at
    out.adoption = state.adoption
    let same = false
    try { same = governanceArtifactDigest(artifact) === state.digest } catch { same = false }
    if (!same) { out.answer = 'not_committed'; return out }
    const a = artifact
    const effective = parseRfc3339(a.effectiveFrom), expiry = a.expiresAt === null ? null : parseRfc3339(a.expiresAt)
    if (!effective.ok || (expiry && !expiry.ok)) return out
    out.expiresAt = a.expiresAt
    out.answer = effective.ms > now.ms ? 'not_yet_effective' : expiry?.ok && expiry.ms <= now.ms ? 'expired' : 'in_force'
    return out
  } catch { return out }
}

const LEGACY_NOT_COVERED = Object.freeze(['previous artifact', 'artifact type', 'version', 'issuer', 'effective and expiry dates',
  'credential lifecycle', 'change type and removals', 'metadata', 'governed system', 'policy', 'approval expiry'])

/** What approvals in the format before this contract show: which keys signed this artifact ID and
 *  content hash. It is a historical record and never an authorization, so it has no verdict. */
export function checkHistoricalGovernanceApprovals(input: {
  artifact: GovernanceArtifact
  approvals: readonly GovernanceApproval[]
  /** Principal of each key, from your own records of that time. */
  approverPrincipals?: Record<string, string>
}): HistoricalGovernanceApprovals {
  const artifact = read(input.artifact), approvals = readList(input.approvals) ?? [], who = input.approverPrincipals ? read(input.approverPrincipals) : null
  const good = isRecord(artifact)
    ? (approvals as GovernanceApproval[]).filter(a => isRecord(a) && typeof a.approver === 'string' && verifyApproval(a as GovernanceApproval, artifact as unknown as GovernanceArtifact)) : []
  const names = who === null ? null : new Set(good.filter(a => Object.hasOwn(who, a.approver)).map(a => who[a.approver]))
  return { contract: 'artifact-approval-legacy', contentMatches: isRecord(artifact) && typeof artifact.content === 'string' && contentMatches(artifact as unknown as GovernanceArtifact), signaturesVerified: good.length, distinctPrincipals: names === null ? null : names.size, notCovered: LEGACY_NOT_COVERED }
}
