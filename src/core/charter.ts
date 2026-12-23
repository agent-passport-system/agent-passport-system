// Copyright (c) 2026 Tymofii Pidlisnyi
// SPDX-License-Identifier: Apache-2.0
// ══════════════════════════════════════════════════════════════════
// Charter — Pure Functions for Institutional Governance
// ══════════════════════════════════════════════════════════════════
// Create, verify, amend charters. Evaluate multi-class thresholds.
// Manage office transfers and succession. All functions are pure —
// no side effects, no storage, no gateway calls.
// ══════════════════════════════════════════════════════════════════

import { v4 as uuidv4 } from 'uuid'
import { sign, verify } from '../crypto/keys.js'
import { canonicalize, canonicalizeForWrite } from './canonical.js'
import { canonicalizeJCSForWrite } from './canonical-jcs.js'
import { parseRfc3339, formatRfc3339 } from './rfc3339.js'
import { createHash } from 'crypto'
import type {
  CharterCore, CharterStatus, CharterSignature,
  Office, OfficeHolder, OfficeDelegationPolicy,
  OfficeRegistry, OfficeTransfer,
  CharterAmendment, CharterVerification, AmendmentVerification,
  DelegationSurvival, DissolutionPolicy, DisputeVenue,
  SuccessionRule, SuccessionTrigger, QuorumFailurePolicy,
} from '../types/charter.js'
import type {
  MultiClassThresholdPolicy, KeyClassRequirement,
  ApprovalRequest, ApprovalSignature, ApprovalAction, ApprovalContext,
  ApprovalEvaluation, KeyClassStatus, ApprovalPolicy,
} from '../types/approval.js'
import { checkArtifactCitations } from '../v2/attribution-consent/index.js'
import type { AttributionReceipt } from '../v2/attribution-consent/index.js'

// ══════════════════════════════════════
// CONTENT HASHING
// ══════════════════════════════════════

function charterHash(content: string): string {
  return createHash('sha256').update(content, 'utf8').digest('hex')
}

/** The identity of a public key. Hex in upper and lower case is the same key,
 *  so keys are compared, counted and looked up only through this function. */
function keyId(publicKey: string): string {
  return String(publicKey).toLowerCase()
}

const namesKey = (list: string[], publicKey: string): boolean =>
  list.some(k => keyId(k) === keyId(publicKey))

// ══════════════════════════════════════
// CREATE CHARTER
// ══════════════════════════════════════

export interface CreateCharterOptions {
  name: string
  offices: Office[]
  amendmentPolicy: MultiClassThresholdPolicy
  dissolutionPolicy: DissolutionPolicy
  delegationSurvival: DelegationSurvival
  disputeVenue?: DisputeVenue
  founderPrivateKey: string
  founderPublicKey: string
  founderRole: string           // key class: 'board', 'recovery', etc.
  version?: string              // defaults to '1.0.0'
  /** Optional AttributionConsent citations. See verifyCharter. */
  citations?: import('../v2/attribution-consent/index.js').ArtifactCitation[]
}

/** Create a new charter. The founder signs it as the first founding signatory.
 *  Additional signatories can be added with signCharter() until the
 *  amendment policy threshold is met. */
export function createCharter(opts: CreateCharterOptions): CharterCore {
  const now = new Date().toISOString()

  // Validate offices
  const officeIds = opts.offices.map(o => o.officeId)
  const duplicateOffice = officeIds.find((id, i) => officeIds.indexOf(id) !== i)
  if (duplicateOffice) {
    throw new Error(`Duplicate office ID: ${duplicateOffice}`)
  }

  // Build charter without signature first
  const charter: Omit<CharterCore, 'contentHash' | 'signature'> = {
    charterId: 'charter_' + uuidv4().slice(0, 12),
    version: opts.version ?? '1.0.0',
    previousVersion: null,
    name: opts.name,
    status: 'active' as CharterStatus,
    offices: opts.offices,
    amendmentPolicy: opts.amendmentPolicy,
    dissolutionPolicy: opts.dissolutionPolicy,
    delegationSurvival: opts.delegationSurvival,
    disputeVenue: opts.disputeVenue,
    createdAt: now,
    foundingSignatures: [],
    ...(opts.citations ? { citations: opts.citations } : {}),
  }

  // Hash the charter content
  const contentHash = charterHash(canonicalizeForWrite(charter))

  // Founder signs the content hash
  const founderSig: CharterSignature = {
    publicKey: opts.founderPublicKey,
    role: opts.founderRole,
    signedAt: now,
    signature: sign(contentHash, opts.founderPrivateKey),
  }

  // Sign the full charter (content hash + founding signatures)
  const withSigs = { ...charter, contentHash, foundingSignatures: [founderSig] }
  const canonical = canonicalizeForWrite(withSigs)
  const signature = sign(canonical, opts.founderPrivateKey)

  return { ...withSigs, signature }
}

// ══════════════════════════════════════
// SIGN CHARTER (add founding signature)
// ══════════════════════════════════════

/** Add a founding signature to a charter. Returns a new charter
 *  with the additional signature and a re-signed outer signature. */
export function signCharter(
  charter: CharterCore,
  signerPrivateKey: string,
  signerPublicKey: string,
  signerRole: string,
  resignerPrivateKey: string,
): CharterCore {
  // Check for duplicate signer
  if (charter.foundingSignatures.some(s => keyId(s.publicKey) === keyId(signerPublicKey))) {
    throw new Error(`Signer ${signerPublicKey.slice(0, 8)}... already signed this charter`)
  }

  const newSig: CharterSignature = {
    publicKey: signerPublicKey,
    role: signerRole,
    signedAt: new Date().toISOString(),
    signature: sign(charter.contentHash, signerPrivateKey),
  }

  const updatedSigs = [...charter.foundingSignatures, newSig]
  const withSigs = { ...charter, foundingSignatures: updatedSigs }
  const { signature: _old, ...signable } = withSigs
  const canonical = canonicalizeForWrite(signable)
  const signature = sign(canonical, resignerPrivateKey)

  return { ...withSigs, signature }
}

// ══════════════════════════════════════
// VERIFY CHARTER
// ══════════════════════════════════════

/** Verify a charter's integrity: content hash, signatures, office consistency. */
export function verifyCharter(
  charter: CharterCore,
  attributionReceipts?: AttributionReceipt[],
): CharterVerification {
  const errors: string[] = []

  // 1. Content integrity — strip signature + contentHash + foundingSignatures, re-hash
  const { signature, contentHash, foundingSignatures, ...body } = charter
  const expectedHash = charterHash(canonicalize({ ...body, foundingSignatures: [] }))
  const contentIntegrity = expectedHash === contentHash
  if (!contentIntegrity) errors.push('Content hash mismatch')

  // 2. Verify each founding signature against the content hash
  let signaturesValid = true
  for (const sig of foundingSignatures) {
    try {
      if (!verify(contentHash, sig.signature, sig.publicKey)) {
        signaturesValid = false
        errors.push(`Invalid signature from ${sig.publicKey.slice(0, 8)}...`)
      }
    } catch {
      signaturesValid = false
      errors.push(`Signature verification failed for ${sig.publicKey.slice(0, 8)}...`)
    }
  }

  // 3. Check if founding signatures meet the amendment policy threshold.
  // Founding signatures are produced over the charter contentHash
  // (createCharter/signCharter), so that is the threshold subject.
  const quorumEval = evaluateThreshold(
    charter.amendmentPolicy,
    foundingSignatures.map(s => ({ publicKey: s.publicKey, keyClass: s.role, signedAt: s.signedAt, signature: s.signature })),
    contentHash,
  )
  const quorumMet = quorumEval.met
  if (!quorumMet) errors.push('Founding signatures do not meet amendment policy threshold')

  // 4. Not dissolved
  const notDissolved = charter.status !== 'dissolved'
  if (!notDissolved) errors.push('Charter has been dissolved')

  // 5. Office validation — no duplicate IDs, succession references valid offices
  let officesValid = true
  const officeIds = new Set(charter.offices.map(o => o.officeId))
  for (const office of charter.offices) {
    for (const succId of office.successionOrder) {
      if (!officeIds.has(succId)) {
        officesValid = false
        errors.push(`Office ${office.officeId} succession references unknown office ${succId}`)
      }
    }
  }

  // 6. Incompatibility — no holder holds two incompatible offices (GPT #20)
  let incompatibilityClean = true
  const holderOffices = new Map<string, string[]>()
  for (const office of charter.offices) {
    for (const holder of office.holderSet) {
      const existing = holderOffices.get(keyId(holder.publicKey)) ?? []
      existing.push(office.officeId)
      holderOffices.set(keyId(holder.publicKey), existing)
    }
  }
  for (const office of charter.offices) {
    if (!office.incompatibleOffices?.length) continue
    for (const holder of office.holderSet) {
      const held = holderOffices.get(keyId(holder.publicKey)) ?? []
      for (const incomp of office.incompatibleOffices) {
        if (held.includes(incomp)) {
          incompatibilityClean = false
          errors.push(
            `Holder ${holder.publicKey.slice(0, 8)}... holds incompatible offices: ${office.officeId} and ${incomp}`
          )
        }
      }
    }
  }

  // 7. AttributionConsent gate — artifacts declaring citations must
  //    present valid signed AttributionReceipts at verify time.
  if (charter.citations && charter.citations.length > 0) {
    if (!attributionReceipts) {
      errors.push('citations present but no receipts supplied')
    } else {
      const r = checkArtifactCitations(
        { citations: charter.citations },
        attributionReceipts,
      )
      if (!r.valid) errors.push(`AttributionConsent: ${r.reason}`)
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    contentIntegrity,
    signaturesValid,
    quorumMet,
    notDissolved,
    officesValid,
    incompatibilityClean,
  }
}

// ══════════════════════════════════════
// EVALUATE MULTI-CLASS THRESHOLD
// ══════════════════════════════════════

/** Evaluate whether a set of signatures satisfies a multi-class threshold policy.
 *  All class requirements must be met (conjunction). Review Q5.
 *
 *  Day-145 fix (Track A / self-conflict 4): a signer counts toward a class
 *  only when its Ed25519 signature verifies over `signedContent` — the exact
 *  bytes the producer path signed. Callers must pass the producer-defined
 *  subject:
 *    - founding signatures (createCharter/signCharter): charter.contentHash
 *    - amendment signatures (createAmendment/signAmendment): amendmentSignContent(amendment)
 *    - approval signatures (addApprovalSignature): approvalSignContent(request, signature)
 *  Pass a function when each signer signs different bytes, as approvals do.
 *  A signature that is empty, malformed, or fails verification contributes
 *  zero and is reported in errors[]. BREAKING: signedContent is required. */
export function evaluateThreshold(
  policy: MultiClassThresholdPolicy,
  signatures: ApprovalSignature[],
  signedContent: string | ((signature: ApprovalSignature) => string),
): ApprovalEvaluation {
  const errors: string[] = []
  const classStatus: KeyClassStatus[] = []
  let totalValid = 0
  let totalRequired = 0

  // Verify every supplied signature over the signed content once.
  // verify() returns false (never throws) on empty, malformed, or forged
  // input; the explicit falsy guard keeps the intent obvious.
  const signatureValid = signatures.map(s => {
    if (!s.signature) return false
    try {
      const content = typeof signedContent === 'function' ? signedContent(s) : signedContent
      return verify(content, s.signature, s.publicKey)
    } catch {
      return false
    }
  })

  // A policy that names no signer, or a count that is not a whole number of
  // signers, is a configuration error. It must not read as an approval.
  const countsReadable = policy.requirements.every(
    r => Number.isSafeInteger(r.requiredSignatures) && r.requiredSignatures >= 0)
  const policyRequiresSigner = countsReadable &&
    policy.requirements.some(r => r.requiredSignatures > 0)
  if (!policyRequiresSigner) {
    errors.push('Threshold policy requires no signature or has an unreadable signature count')
  }

  // Class status is reported and counted by name, so a name used twice, or none,
  // cannot be told apart. One signature would fill both entries.
  const roles = policy.requirements.map(r => r.role)
  const rolesDistinct = new Set(roles).size === roles.length &&
    roles.every(role => typeof role === 'string' && role.length > 0)
  if (!rolesDistinct) errors.push('Threshold policy has an unnamed class or names a class twice')

  // One key counts once across the whole policy. The class a signer claims is
  // not covered by every signature this function reads, so a copy of one
  // signature under a second class must not fill that class as well. The first
  // valid entry whose class names the key is the one that counts, so an entry
  // that could not count anyway does not use up the key.
  const usedKeys = new Set<string>()
  const countable = signatures.map((s, i) => {
    if (!signatureValid[i] ||
        !policy.requirements.some(r => r.role === s.keyClass && namesKey(r.eligibleKeys, s.publicKey))) return false
    const key = keyId(s.publicKey)
    if (usedKeys.has(key)) return false
    usedKeys.add(key)
    return true
  })

  for (const req of policy.requirements) {
    // Count signers for this class: correct class, eligible key, AND a
    // verifying signature. Deduplicate — same key never counts twice.
    const counted = new Set<string>()
    for (let i = 0; i < signatures.length; i++) {
      const s = signatures[i]
      if (s.keyClass !== req.role) continue
      if (!namesKey(req.eligibleKeys, s.publicKey)) {
        errors.push(`Class '${req.role}': key ${s.publicKey.slice(0, 8)}... is not eligible`)
        continue
      }
      if (!signatureValid[i]) {
        errors.push(`Class '${req.role}': invalid signature from ${s.publicKey.slice(0, 8)}...`)
        continue
      }
      if (!countable[i]) {
        errors.push(`Class '${req.role}': key ${s.publicKey.slice(0, 8)}... counted once`)
        continue
      }
      counted.add(keyId(s.publicKey))
    }
    const collected = counted.size
    const satisfied = collected >= req.requiredSignatures

    if (!satisfied) {
      errors.push(`Class '${req.role}': ${collected}/${req.requiredSignatures} signatures`)
    }

    classStatus.push({
      role: req.role,
      required: req.requiredSignatures,
      collected,
      satisfied,
    })
    totalValid += collected
    totalRequired += req.requiredSignatures
  }

  return {
    // met is the conjunction of class satisfaction. errors[] may name
    // excluded signatures even when the threshold is met, so it can no
    // longer double as the met signal.
    met: policyRequiresSigner && rolesDistinct && classStatus.every(c => c.satisfied),
    classStatus,
    totalValidSignatures: totalValid,
    totalRequired,
    expired: false, // caller must check timeout externally
    errors,
  }
}

// ══════════════════════════════════════
// CREATE CHARTER AMENDMENT
// ══════════════════════════════════════

export interface CreateAmendmentOptions {
  charter: CharterCore
  proposedCharter: CharterCore
  description: string
  proposerPrivateKey: string
  proposerPublicKey: string
  effectiveAt?: string          // defaults to now
}

/** Canonical bytes that every amendment signer signs and the verifier checks.
 *  Binds the version transition and the full proposedCharter into the
 *  signature, so a signature collected for one amendment cannot be replayed
 *  onto a different proposedCharter with the same charterId and description
 *  (qntm#7 / re-audit finding). The mutable signatures/status fields are
 *  excluded so every co-signer signs identical bytes. */
interface AmendmentSignInput {
  charterId: string
  fromVersion: string
  toVersion: string
  description: string
  proposedCharter: CharterCore
}

function amendmentSignContentImpl(a: AmendmentSignInput, canon: (v: unknown) => string): string {
  return canon({
    charterId: a.charterId,
    fromVersion: a.fromVersion,
    toVersion: a.toVersion,
    description: a.description,
    proposedCharter: a.proposedCharter,
  })
}

function amendmentSignContent(a: AmendmentSignInput): string {
  return amendmentSignContentImpl(a, canonicalize)
}

/** Write-boundary twin of amendmentSignContent().
 *
 *  Shares one implementation body with amendmentSignContent() so the two can never drift apart
 *  on the field list. Emits the same bytes for every value it accepts; the only
 *  difference is that an integer-valued number outside the interoperable IEEE 754
 *  range is refused instead of serialized. Use at signing and new-write boundaries
 *  ONLY: amendmentSignContent() stays unrestricted so an artifact signed before this rule keeps
 *  verifying. */
function amendmentSignContentForWrite(a: AmendmentSignInput): string {
  return amendmentSignContentImpl(a, canonicalizeForWrite)
}

/** Create a charter amendment proposal. Does NOT apply it —
 *  signatures must be collected and threshold evaluated first. */
export function createAmendment(opts: CreateAmendmentOptions): CharterAmendment {
  const now = new Date().toISOString()

  if (opts.charter.status === 'dissolved') {
    throw new Error('Cannot amend a dissolved charter')
  }

  // INV-5: No amendment during active dissolution grace period
  if (opts.charter.status === 'suspended') {
    throw new Error('Cannot amend a suspended charter')
  }

  const founderSig: CharterSignature = {
    publicKey: opts.proposerPublicKey,
    role: 'proposer',
    signedAt: now,
    signature: sign(amendmentSignContentForWrite({
      charterId: opts.charter.charterId,
      fromVersion: opts.charter.version,
      toVersion: opts.proposedCharter.version,
      description: opts.description,
      proposedCharter: opts.proposedCharter,
    }), opts.proposerPrivateKey),
  }

  return {
    amendmentId: 'amend_' + uuidv4().slice(0, 12),
    charterId: opts.charter.charterId,
    fromVersion: opts.charter.version,
    toVersion: opts.proposedCharter.version,
    description: opts.description,
    proposedCharter: opts.proposedCharter,
    proposedBy: opts.proposerPublicKey,
    proposedAt: now,
    effectiveAt: opts.effectiveAt ?? now,
    signatures: [founderSig],
    status: 'proposed',
  }
}

/** Add a signature to a charter amendment. */
export function signAmendment(
  amendment: CharterAmendment,
  signerPrivateKey: string,
  signerPublicKey: string,
  signerRole: string,
): CharterAmendment {
  if (amendment.signatures.some(s => keyId(s.publicKey) === keyId(signerPublicKey))) {
    throw new Error(`Signer ${signerPublicKey.slice(0, 8)}... already signed this amendment`)
  }

  const sig: CharterSignature = {
    publicKey: signerPublicKey,
    role: signerRole,
    signedAt: new Date().toISOString(),
    signature: sign(amendmentSignContentForWrite(amendment), signerPrivateKey),
  }

  return { ...amendment, signatures: [...amendment.signatures, sig] }
}

// ══════════════════════════════════════
// VERIFY AMENDMENT
// ══════════════════════════════════════

/** Verify a charter amendment against the charter's amendment policy.
 *
 *  The signatures cover charterId, fromVersion, toVersion, description and
 *  proposedCharter. They do not cover amendmentId, proposedBy, proposedAt,
 *  effectiveAt or status, nor the role and signedAt of each signature. A valid
 *  result says nothing about those fields, so whoever can edit a stored
 *  amendment can change them. Take the effective date and the status from a
 *  source you trust. */
export function verifyAmendment(
  amendment: CharterAmendment,
  charter: CharterCore,
): AmendmentVerification {
  const errors: string[] = []

  // 1. Charter exists and matches
  const charterExists = charter.charterId === amendment.charterId
  if (!charterExists) errors.push('Amendment references unknown charter')

  // 2. Version matches
  const versionMatch = charter.version === amendment.fromVersion
  if (!versionMatch) errors.push(`Version mismatch: charter is ${charter.version}, amendment targets ${amendment.fromVersion}`)

  // 3. Verify individual signatures over the full amendment content,
  // including the proposedCharter, so a signature cannot be replayed onto a
  // different proposed charter.
  let signaturesValid = true
  const sigContent = amendmentSignContent(amendment)
  for (const sig of amendment.signatures) {
    try {
      if (!verify(sigContent, sig.signature, sig.publicKey)) {
        signaturesValid = false
        errors.push(`Invalid signature from ${sig.publicKey.slice(0, 8)}...`)
      }
    } catch {
      signaturesValid = false
      errors.push(`Signature verification failed for ${sig.publicKey.slice(0, 8)}...`)
    }
  }

  // 4. Threshold met. Amendment signatures are produced over
  // amendmentSignContent (createAmendment/signAmendment), so counting
  // re-verifies each signature over those exact bytes.
  const thresholdEval = evaluateThreshold(
    charter.amendmentPolicy,
    amendment.signatures.map(s => ({
      publicKey: s.publicKey,
      keyClass: s.role,
      signedAt: s.signedAt,
      signature: s.signature,
    })),
    sigContent,
  )
  const thresholdMet = thresholdEval.met
  if (!thresholdMet) errors.push('Amendment does not meet charter amendment policy threshold')

  // 5. Proposed charter is internally consistent
  const proposedVerification = verifyCharter(amendment.proposedCharter)
  const proposedCharterValid = proposedVerification.officesValid &&
    proposedVerification.incompatibilityClean

  if (!proposedCharterValid) {
    errors.push(...proposedVerification.errors.filter(e =>
      e.includes('office') || e.includes('incompatible')
    ))
  }

  return {
    valid: errors.length === 0,
    errors,
    charterExists,
    versionMatch,
    thresholdMet,
    signaturesValid,
    proposedCharterValid,
  }
}

// ══════════════════════════════════════
// OFFICE REGISTRY
// ══════════════════════════════════════

/** Create an OfficeRegistry from a charter's offices. */
export function createOfficeRegistry(
  charter: CharterCore,
  successionRules: SuccessionRule[],
  quorumFailurePolicies: QuorumFailurePolicy[],
  signerPrivateKey: string,
): OfficeRegistry {
  const registry: Omit<OfficeRegistry, 'contentHash' | 'signature'> = {
    charterId: charter.charterId,
    charterVersion: charter.version,
    offices: charter.offices,
    successionRules,
    quorumFailurePolicies,
    updatedAt: new Date().toISOString(),
  }
  const contentHash = charterHash(canonicalizeForWrite(registry))
  const signature = sign(canonicalizeForWrite({ ...registry, contentHash }), signerPrivateKey)

  return { ...registry, contentHash, signature }
}

// ══════════════════════════════════════
// OFFICE TRANSFER
// ══════════════════════════════════════

export interface CreateOfficeTransferOptions {
  charter: CharterCore
  officeId: string
  fromHolder: string | null
  toHolder: string | null
  trigger: SuccessionTrigger | 'appointment' | 'resignation'
  delegationHandling: 'frozen' | 'transferred' | 'revoked'
  approvalSignatures: CharterSignature[]
  signerPrivateKey: string
}

/** Record an office holder change. */
export function createOfficeTransfer(opts: CreateOfficeTransferOptions): OfficeTransfer {
  const office = opts.charter.offices.find(o => o.officeId === opts.officeId)
  if (!office) throw new Error(`Office ${opts.officeId} not found in charter`)

  const now = new Date().toISOString()
  const transfer: Omit<OfficeTransfer, 'signature'> = {
    transferId: 'transfer_' + uuidv4().slice(0, 12),
    charterId: opts.charter.charterId,
    officeId: opts.officeId,
    fromHolder: opts.fromHolder,
    toHolder: opts.toHolder,
    trigger: opts.trigger,
    transferredAt: now,
    delegationHandling: opts.delegationHandling,
    approvalSignatures: opts.approvalSignatures,
  }

  const signature = sign(canonicalizeForWrite(transfer), opts.signerPrivateKey)
  return { ...transfer, signature }
}

// ══════════════════════════════════════
// APPROVAL REQUEST LIFECYCLE
// ══════════════════════════════════════

const APPROVAL_POLICY_DOMAIN = 'aps:approval-policy:v2'
const APPROVAL_ACTION_DOMAIN = 'aps:approval-action:v2'
const APPROVAL_SIGNATURE_DOMAIN = 'aps:approval-signature:v2'
const APPROVAL_LINK_DOMAIN = 'aps:approval-link:v2'

/** Refuse anything that is not plain JSON data. A Map, a class instance or an
 *  accessor can serialize to the same bytes as a different value, and a digest
 *  over those bytes would not identify what was approved. */
function assertPlainJson(value: unknown, path: string): void {
  if (value === null || typeof value !== 'object') return
  const proto = Object.getPrototypeOf(value)
  if (Array.isArray(value) ? proto !== Array.prototype : proto !== Object.prototype && proto !== null) {
    throw new TypeError(`${path} is not plain JSON data`)
  }
  for (const key of Reflect.ownKeys(value)) {
    if (Array.isArray(value) && key === 'length') continue
    const d = Object.getOwnPropertyDescriptor(value, key)
    // A named property on an array is left out of the canonical bytes.
    const hidden = Array.isArray(value) && !(typeof key === 'string' && /^(0|[1-9]\d*)$/.test(key) && Number(key) < value.length)
    if (typeof key === 'symbol' || hidden || !d || !d.enumerable || !('value' in d)) {
      throw new TypeError(`${path} is not plain JSON data`)
    }
    assertPlainJson(d.value, `${path}.${key}`)
  }
}

function approvalDigest(domain: string, value: unknown, path: string): string {
  assertPlainJson(value, path)
  return charterHash(canonicalizeJCSForWrite({ domain, value }))
}

/** Digest of the complete policy, including its revision, office holders and
 *  eligible keys. Any change to the policy changes it. */
export function approvalPolicyDigest(policy: ApprovalPolicy): string {
  if (typeof policy?.policyId !== 'string' || !policy.policyId ||
      typeof policy.revision !== 'string' || !policy.revision) {
    throw new TypeError('An approval policy needs a policyId and a revision')
  }
  return approvalDigest(APPROVAL_POLICY_DOMAIN, policy, 'policy')
}

/** Digest of the complete action: subject, subjectType and content. */
export function approvalActionDigest(action: ApprovalAction): string {
  if (!action || typeof action.subject !== 'string' || !action.subject ||
      typeof action.subjectType !== 'string' || !action.subjectType ||
      action.content === undefined || action.content === null) {
    throw new TypeError('An approval action needs a subject, a subjectType and its content')
  }
  return approvalDigest(APPROVAL_ACTION_DOMAIN,
    { subject: action.subject, subjectType: action.subjectType, content: action.content }, 'action')
}

function approvalContextDigests(context: ApprovalContext): { policyDigest: string; actionDigest: string } {
  if (!context || typeof context !== 'object' || !context.policy || !context.action) {
    throw new TypeError('An approval context needs a policy and an action')
  }
  return {
    policyDigest: approvalPolicyDigest(context.policy),
    actionDigest: approvalActionDigest(context.action),
  }
}

/** The longest window the policy allows, or null when it states none that can
 *  be read. A threshold policy's own collection timeout also applies. */
function approvalWindowMs(policy: ApprovalPolicy): number | null {
  const limits = [policy.timeoutSeconds]
  if (policy.type === 'threshold' && policy.threshold) limits.push(policy.threshold.collectionTimeoutSeconds)
  if (!limits.every(v => typeof v === 'number' && Number.isFinite(v) && v > 0)) return null
  const ms = Math.floor(Math.min(...limits) * 1000)
  return ms > 0 ? ms : null
}

/** The request's window, read the same way when signing and when evaluating.
 *  It is open from requestedAt up to, and not including, expiresAt. An expiry
 *  that cannot be read is not a window anyone can hold open, so it is expired. */
function readApprovalWindow(request: ApprovalRequest, policy: ApprovalPolicy, now: number): {
  from: number; until: number; expired: boolean; error: string | null
} {
  const from = parseRfc3339(request.requestedAt)
  const until = parseRfc3339(request.expiresAt)
  const maxMs = approvalWindowMs(policy)
  const error =
    !until.ok ? `Approval request has an unreadable expiresAt (${until.reason})`
    : until.ms <= now ? 'Approval request has expired'
    : !from.ok ? `Approval request has an unreadable requestedAt (${from.reason})`
    : from.ms > now ? 'Approval request is not open yet'
    : maxMs === null ? 'Approval policy has no readable timeout'
    : until.ms - from.ms > maxMs ? 'Approval request is open for longer than its policy allows'
    : null
  return {
    from: from.ok ? from.ms : Infinity,
    until: until.ok ? until.ms : -Infinity,
    expired: !until.ok || until.ms <= now,
    error,
  }
}

/** Create an approval request for one action under one policy. The request
 *  carries digests of both and expires when the policy says it does. */
export function createApprovalRequest(
  context: ApprovalContext,
  requestedBy: string,
): ApprovalRequest {
  const digests = approvalContextDigests(context)
  const windowMs = approvalWindowMs(context.policy)
  if (windowMs === null) throw new TypeError('The approval policy needs a positive timeout')
  const now = Date.now()

  return {
    requestId: 'approval_' + uuidv4(),
    policyId: context.policy.policyId,
    policyDigest: digests.policyDigest,
    subject: context.action.subject,
    subjectType: context.action.subjectType,
    actionDigest: digests.actionDigest,
    requestedBy,
    requestedAt: formatRfc3339(now),
    expiresAt: formatRfc3339(now + windowMs),
    signatures: [],
    status: 'pending',
  }
}

/** Canonical content one approval signer signs: the request, the complete
 *  policy, the complete action, the validity window, the signer's own claims
 *  and, for a sequential policy, the signature this one follows.
 *  The request's status is not signed. */
export function approvalSignContent(
  request: Omit<ApprovalRequest, 'signatures' | 'status'>,
  signer: Omit<ApprovalSignature, 'signature'>,
): string {
  return canonicalizeJCSForWrite({
    domain: APPROVAL_SIGNATURE_DOMAIN,
    requestId: request.requestId,
    policyId: request.policyId,
    policyDigest: request.policyDigest,
    subject: request.subject,
    subjectType: request.subjectType,
    actionDigest: request.actionDigest,
    requestedBy: request.requestedBy,
    requestedAt: request.requestedAt,
    expiresAt: request.expiresAt,
    signer: {
      publicKey: signer.publicKey,
      keyClass: signer.keyClass,
      officeId: signer.officeId ?? null,
      signedAt: signer.signedAt,
    },
    previousSignature: signer.previousSignature ?? null,
  })
}

/** What the next signer of a sequential approval signs to show that this
 *  signature already existed. */
function approvalLinkDigest(request: ApprovalRequest, s: ApprovalSignature): string {
  return charterHash(canonicalizeJCSForWrite({
    domain: APPROVAL_LINK_DOMAIN,
    content: approvalSignContent(request, s),
    signature: s.signature.toLowerCase(),
  }))
}

/** Add a signature to an approval request. `context` is the policy and the
 *  action the signer has reviewed, taken from the signer's own source and not
 *  from the request. Signing is refused when the request names others. */
export function addApprovalSignature(
  request: ApprovalRequest,
  context: ApprovalContext,
  signerPrivateKey: string,
  signerPublicKey: string,
  keyClass: string,
  officeId?: string,
): ApprovalRequest {
  const digests = approvalContextDigests(context)
  if (request.policyId !== context.policy.policyId || request.policyDigest !== digests.policyDigest) {
    throw new Error('Approval request was made for a different policy')
  }
  if (request.subject !== context.action.subject || request.subjectType !== context.action.subjectType ||
      request.actionDigest !== digests.actionDigest) {
    throw new Error('Approval request was made for a different action')
  }
  if (request.status !== 'pending') {
    throw new Error(`Cannot sign ${request.status} approval request`)
  }
  const now = Date.now()
  const window = readApprovalWindow(request, context.policy, now)
  if (window.error) throw new Error(window.error)
  if (request.signatures.some(s => keyId(s.publicKey) === keyId(signerPublicKey))) {
    throw new Error(`Signer ${signerPublicKey.slice(0, 8)}... already signed`)
  }

  const last = request.signatures[request.signatures.length - 1]
  const unsigned: Omit<ApprovalSignature, 'signature'> = {
    publicKey: signerPublicKey,
    keyClass,
    ...(officeId === undefined ? {} : { officeId }),
    signedAt: formatRfc3339(now),
    ...(context.policy.type === 'sequential' && last
      ? { previousSignature: approvalLinkDigest(request, last) } : {}),
  }
  const sig: ApprovalSignature = {
    ...unsigned,
    signature: sign(approvalSignContent(request, unsigned), signerPrivateKey),
  }

  return {
    ...request,
    signatures: [...request.signatures, sig],
  }
}

/** Signatures that verify over this request and are dated inside its window and
 *  not in the future. The date is what the signer claimed, not observed time. */
function verifiedApprovalSignatures(
  request: ApprovalRequest,
  window: { from: number; until: number },
  now: number,
  errors: string[],
): ApprovalSignature[] {
  return request.signatures.filter(s => {
    const who = `${String(s?.publicKey).slice(0, 8)}...`
    const verifies = (content: () => string): boolean => {
      try { return !!s.signature && verify(content(), s.signature, s.publicKey) } catch { return false }
    }
    if (s) {
      if (verifies(() => approvalSignContent(request, s))) {
        const at = parseRfc3339(s.signedAt)
        if (at.ok && at.ms >= window.from && at.ms < window.until && at.ms <= now) return true
        errors.push(`Signature from ${who} is dated outside the approval window or in the future`)
        return false
      }
      // Never counted. Named only so the caller knows to collect it again.
      if (verifies(() => request.requestId + ':' + request.subject)) {
        errors.push(`Signature from ${who} uses the earlier approval format and must be collected again`)
        return false
      }
    }
    errors.push(`Invalid signature from ${who}`)
    return false
  })
}

/** Evaluate an approval request against the policy and the action the caller is
 *  about to carry out. Take both from sources you trust, never from the request.
 *
 *  A signature counts only when it verifies over approvalSignContent() with the
 *  digests of the supplied policy and action, and its key is one the policy
 *  names: the class's eligibleKeys for 'threshold', officeHolders for
 *  'role_required' and 'sequential', eligibleKeys for 'unanimous'. A change to
 *  the policy, its revision, its signers, the action or the window therefore
 *  needs fresh signatures. One key counts once.
 *
 *  For 'sequential' the order is read from the signatures: each one signs a
 *  digest of the signature before it. The order of the stored list is ignored.
 *
 *  A policy that is incomplete, names no signer, or has an unknown type is not
 *  met. Neither is a request that is rejected, expired, not yet valid, or open
 *  for longer than the policy allows.
 *
 *  Limits:
 *  - The result describes the moment of the call. Evaluate again immediately
 *    before acting, with the policy, revision and signers in force then.
 *  - It covers the action content the application supplied. It cannot show that
 *    the content was complete, or that the application did exactly that.
 *  - A revision only separates two periods if the application changes it.
 *  - For 'threshold' and 'role_required', if one key signed for two classes or
 *    offices, the first entry in the stored list that may count is the one that
 *    counts. The list order can then leave a request pending that another order
 *    would approve. addApprovalSignature() refuses a second signature by a key.
 *  - A key is not a person. The policy's author must make sure that different
 *    keys belong to different people where that matters.
 *  - The request's status is not signed. Whoever can edit a stored request can
 *    turn 'rejected' back into 'pending'. Keep rejections in a trusted store.
 *  - Evaluation does not consume the approval. The caller must record the
 *    requestId and act on it at most once. */
export function evaluateApprovalRequest(
  request: ApprovalRequest,
  context: ApprovalContext,
): { request: ApprovalRequest; evaluation: ApprovalEvaluation } {
  const now = Date.now()
  // Read again below against the policy. Expiry does not depend on the policy.
  const until = parseRfc3339(request.expiresAt)
  const expired = !until.ok || until.ms <= now
  const errors: string[] = []
  const rejected = request.status === 'rejected'
  if (rejected) errors.push('Approval request was rejected')
  let bound = true
  const mismatch = (reason: string) => { bound = false; errors.push(reason) }

  const finish = (evaluation: ApprovalEvaluation) => {
    const met = evaluation.met && !expired && !rejected && bound
    const status: ApprovalRequest['status'] =
      rejected ? 'rejected' : expired ? 'expired' : met ? 'approved' : 'pending'
    return {
      request: { ...request, status },
      evaluation: { ...evaluation, met, expired, errors: [...errors, ...evaluation.errors] },
    }
  }
  const unmet = (reason: string) => finish({
    met: false, classStatus: [], totalValidSignatures: 0, totalRequired: 0, expired, errors: [reason],
  })
  const named = (list: unknown): list is string[] =>
    Array.isArray(list) && list.length > 0 && list.every(v => typeof v === 'string' && v.length > 0)

  let digests: { policyDigest: string; actionDigest: string }
  try {
    digests = approvalContextDigests(context)
  } catch (e) {
    return unmet(`Approval context cannot be read: ${e instanceof Error ? e.message : String(e)}`)
  }
  const { policy, action } = context
  if (request.policyId !== policy.policyId || request.policyDigest !== digests.policyDigest) {
    mismatch('Approval request was made for a different policy')
  }
  if (request.subject !== action.subject || request.subjectType !== action.subjectType ||
      request.actionDigest !== digests.actionDigest) {
    mismatch('Approval request was made for a different action')
  }
  const window = readApprovalWindow(request, policy, now)
  if (window.error) mismatch(window.error)

  const evalErrors: string[] = []
  const verified = verifiedApprovalSignatures(request, window, now, evalErrors)
  // Apply only to entries that may count, so that one that may not count does
  // not use up its key.
  const oncePerKey = (entries: ApprovalSignature[]): ApprovalSignature[] => entries.filter((s, i) => {
    if (entries.findIndex(v => keyId(v.publicKey) === keyId(s.publicKey)) === i) return true
    evalErrors.push(`Key ${s.publicKey.slice(0, 8)}... counted once`)
    return false
  })

  if (policy.type === 'threshold') {
    if (!policy.threshold || !Array.isArray(policy.threshold.requirements) ||
        !policy.threshold.requirements.every(r => Array.isArray(r?.eligibleKeys))) {
      return unmet('Threshold policy is missing or incomplete')
    }
    const t = evaluateThreshold(policy.threshold, verified, s => approvalSignContent(request, s))
    return finish({ ...t, errors: [...evalErrors, ...t.errors] })
  }

  if (policy.type === 'role_required' || policy.type === 'sequential') {
    const offices = policy.type === 'role_required' ? policy.requiredRoles : policy.sequentialOrder
    if (!named(offices)) return unmet(`Policy type '${policy.type}' names no office`)
    if (policy.type === 'role_required' && new Set(offices).size !== offices.length) {
      return unmet('Policy names a required office twice')
    }
    const holders = policy.officeHolders
    const holds = (key: string, office: string): boolean =>
      !!holders && Object.prototype.hasOwnProperty.call(holders, office) &&
      Array.isArray(holders[office]) && namesKey(holders[office], key)
    const inOffice = (s: ApprovalSignature): boolean => {
      if (s.officeId && offices.includes(s.officeId) && holds(s.publicKey, s.officeId)) return true
      evalErrors.push(`Key ${s.publicKey.slice(0, 8)}... does not hold a required office: ${s.officeId ?? '(none)'}`)
      return false
    }

    let collected: boolean[]
    let count: number
    if (policy.type === 'role_required') {
      const counted = oncePerKey(verified.filter(inOffice))
      collected = offices.map(office => counted.some(s => s.officeId === office))
      count = counted.length
    } else {
      // Longest run of signatures that fills the offices in order, each one
      // naming the signature before it. Copies of one signature are kept once,
      // or each copy would multiply the walk. Every signature that is left has
      // one predecessor, so this walks a tree no larger than the list.
      const counted = new Map(verified.filter(inOffice)
        .map((s): [string, ApprovalSignature] => [approvalLinkDigest(request, s), s]))
      const walk = (position: number, previous: string | null, used: string[]): number => {
        if (position === offices.length) return position
        let best = position
        for (const [link, s] of counted) {
          if (s.officeId !== offices[position] || used.includes(keyId(s.publicKey)) ||
              (s.previousSignature ?? null) !== previous) continue
          best = Math.max(best, walk(position + 1, link, [...used, keyId(s.publicKey)]))
          if (best === offices.length) break
        }
        return best
      }
      count = walk(0, null, [])
      collected = offices.map((_, i) => i < count)
    }
    offices.forEach((office, i) => {
      if (!collected[i]) {
        evalErrors.push(policy.type === 'role_required'
          ? `Missing signature from office: ${office}`
          : `Position ${i}: expected office ${office}`)
      }
    })
    return finish({
      met: collected.every(Boolean),
      classStatus: offices.map((role, i) => ({
        role, required: 1, collected: collected[i] ? 1 : 0, satisfied: collected[i],
      })),
      totalValidSignatures: count,
      totalRequired: offices.length,
      expired,
      errors: evalErrors,
    })
  }

  if (policy.type === 'unanimous') {
    if (!named(policy.eligibleKeys)) return unmet('Unanimous policy names no eligible key')
    const required = new Set(policy.eligibleKeys.map(keyId))
    if (required.size !== policy.eligibleKeys.length) return unmet('Unanimous policy names a key twice')
    const counted = oncePerKey(verified.filter(s => {
      if (required.has(keyId(s.publicKey))) return true
      evalErrors.push(`Key ${s.publicKey.slice(0, 8)}... is not eligible`)
      return false
    }))
    if (counted.length < required.size) {
      evalErrors.push(`Unanimous: ${counted.length}/${required.size} signatures`)
    }
    return finish({
      met: counted.length === required.size,
      classStatus: [],
      totalValidSignatures: counted.length,
      totalRequired: required.size,
      expired,
      errors: evalErrors,
    })
  }

  return unmet(`Unknown approval policy type: ${String((policy as ApprovalPolicy).type)}`)
}

/** Read who holds each office from a charter, for ApprovalPolicy.officeHolders.
 *
 *  A valid charter only shows that its founders signed it, and anyone can found
 *  one. The caller must therefore supply the contentHash of the charter it
 *  trusts and considers current. Throws when the charter is another one, does
 *  not verify, or is suspended or dissolved.
 *
 *  Leaves out every office where one signature is not enough or nobody can
 *  sign now: vacant, suspended, abolished, not yet effective, held jointly
 *  ('co_holders', 'threshold'), or held by someone whose term has not begun or
 *  has ended. Use a 'threshold' policy for a jointly held office. */
export function officeHoldersFromCharter(
  charter: CharterCore,
  options: { expectedContentHash: string; at?: number; attributionReceipts?: AttributionReceipt[] },
): Record<string, string[]> {
  if (!options?.expectedContentHash || charter.contentHash !== options.expectedContentHash) {
    throw new Error('Charter is not the one the caller trusts')
  }
  const check = verifyCharter(charter, options.attributionReceipts)
  if (!check.valid) throw new Error(`Charter does not verify: ${check.errors.join('; ')}`)
  if (charter.status !== 'active' && charter.status !== 'amending') {
    throw new Error(`Charter is ${charter.status}`)
  }
  const at = options.at ?? Date.now()
  const begun = (t: string) => { const p = parseRfc3339(t); return p.ok && p.ms <= at }
  const ended = (t: string) => { const p = parseRfc3339(t); return !p.ok || p.ms <= at }
  const ids = charter.offices.map(o => o.officeId)
  if (new Set(ids).size !== ids.length) throw new Error('Charter names an office twice')

  return Object.fromEntries(charter.offices
    .filter(o => o.status === 'active' && (o.holderMode === 'single' || o.holderMode === 'interim') &&
      o.holderSet.length === 1 && begun(o.effectiveAt))
    .map((o): [string, string[]] => [o.officeId, o.holderSet
      .filter(h => begun(h.appointedAt) && (h.expiresAt === undefined || !ended(h.expiresAt)))
      .map(h => h.publicKey)])
    .filter(([, keys]) => keys.length > 0))
}

// ══════════════════════════════════════
// OFFICE HELPERS
// ══════════════════════════════════════

/** Find an office by ID within a charter. */
export function findOffice(charter: CharterCore, officeId: string): Office | undefined {
  return charter.offices.find(o => o.officeId === officeId)
}

/** Find which office(s) a public key holds. */
export function findOfficesByHolder(charter: CharterCore, publicKey: string): Office[] {
  return charter.offices.filter(o =>
    o.holderSet.some(h => keyId(h.publicKey) === keyId(publicKey))
  )
}

/** Resolve the successor office for a vacant office. Walks the
 *  succession order and returns the first non-vacant office. */
export function resolveSuccessor(charter: CharterCore, officeId: string): Office | null {
  const office = findOffice(charter, officeId)
  if (!office) return null

  for (const succId of office.successionOrder) {
    const succ = findOffice(charter, succId)
    if (succ && succ.status === 'active' && succ.holderSet.length > 0) {
      return succ
    }
  }
  return null
}

/** Check if a holder can take an office without violating
 *  incompatibility constraints (GPT #20). */
export function checkIncompatibility(
  charter: CharterCore,
  officeId: string,
  holderPublicKey: string,
): { compatible: boolean; conflicts: string[] } {
  const office = findOffice(charter, officeId)
  if (!office) return { compatible: false, conflicts: ['Office not found'] }

  const conflicts: string[] = []
  const heldOffices = findOfficesByHolder(charter, holderPublicKey)

  // Check if target office has incompatibility with currently held offices
  if (office.incompatibleOffices) {
    for (const held of heldOffices) {
      if (office.incompatibleOffices.includes(held.officeId)) {
        conflicts.push(`${officeId} is incompatible with ${held.officeId}`)
      }
    }
  }

  // Check reverse: do currently held offices declare this one incompatible?
  for (const held of heldOffices) {
    if (held.incompatibleOffices?.includes(officeId)) {
      conflicts.push(`${held.officeId} is incompatible with ${officeId}`)
    }
  }

  return { compatible: conflicts.length === 0, conflicts }
}

/** Check if an office has quorum per its QuorumFailurePolicy. */
export function checkQuorum(
  office: Office,
  policy: QuorumFailurePolicy | undefined,
): { hasQuorum: boolean; holders: number; required: number } {
  const holders = office.holderSet.length
  const required = policy?.minimumHolders ?? 1
  return {
    hasQuorum: holders >= required,
    holders,
    required,
  }
}

/** Check if a charter is in dissolution grace period. */
export function isInDissolutionGrace(charter: CharterCore): boolean {
  return charter.status === 'dissolved'
}
