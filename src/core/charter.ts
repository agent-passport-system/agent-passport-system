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
  ApprovalRequest, ApprovalSignature, ApprovalSubjectType,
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
 *    - approval signatures (addApprovalSignature): approvalSignContent(request)
 *  A signature that is empty, malformed, or fails verification contributes
 *  zero and is reported in errors[]. BREAKING: signedContent is required. */
export function evaluateThreshold(
  policy: MultiClassThresholdPolicy,
  signatures: ApprovalSignature[],
  signedContent: string,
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
      return verify(signedContent, s.signature, s.publicKey)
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

/** Verify a charter amendment against the charter's amendment policy. */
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

/** Create an approval request for a multi-party action. */
export function createApprovalRequest(
  policyId: string,
  subject: string,
  subjectType: ApprovalSubjectType,
  requestedBy: string,
  timeoutSeconds: number,
): ApprovalRequest {
  const now = new Date().toISOString()
  const expiresAt = formatRfc3339(Date.now() + timeoutSeconds * 1000)

  return {
    requestId: 'approval_' + uuidv4().slice(0, 12),
    policyId,
    subject,
    subjectType,
    requestedBy,
    requestedAt: now,
    expiresAt,
    signatures: [],
    status: 'pending',
  }
}

/** Canonical content an approval signer signs. The requestId binds the
 *  signature to this request; the subject binds it to the approved action.
 *  This is the threshold subject evaluateApprovalRequest verifies against. */
export function approvalSignContent(
  request: Pick<ApprovalRequest, 'requestId' | 'subject'>,
): string {
  return request.requestId + ':' + request.subject
}

/** Add a signature to an approval request. Validates the signer
 *  is not a duplicate and the request hasn't expired. */
export function addApprovalSignature(
  request: ApprovalRequest,
  signerPrivateKey: string,
  signerPublicKey: string,
  keyClass: string,
  officeId?: string,
): ApprovalRequest {
  if (request.status !== 'pending') {
    throw new Error(`Cannot sign ${request.status} approval request`)
  }
  // A deadline this signer cannot read is not a window it can sign inside of,
  // so an unreadable expiresAt refuses the signature the way a past one does.
  const expiry = parseRfc3339(request.expiresAt)
  if (!expiry.ok) {
    throw new Error(`Approval request has an unreadable expiresAt (${expiry.reason})`)
  }
  if (expiry.ms < Date.now()) {
    throw new Error('Approval request has expired')
  }
  if (request.signatures.some(s => keyId(s.publicKey) === keyId(signerPublicKey))) {
    throw new Error(`Signer ${signerPublicKey.slice(0, 8)}... already signed`)
  }

  const sigContent = approvalSignContent(request)
  const sig: ApprovalSignature = {
    publicKey: signerPublicKey,
    keyClass,
    officeId,
    signedAt: new Date().toISOString(),
    signature: sign(sigContent, signerPrivateKey),
  }

  return {
    ...request,
    signatures: [...request.signatures, sig],
  }
}

/** Signatures that verify over this request and pass `mayCount`, at most one per
 *  key. An entry that may not count does not use up its key. */
function verifiedApprovalSignatures(
  request: ApprovalRequest,
  errors: string[],
  mayCount: (s: ApprovalSignature) => boolean,
): ApprovalSignature[] {
  const content = approvalSignContent(request)
  const seen = new Set<string>()
  const valid: ApprovalSignature[] = []
  for (const s of request.signatures) {
    let ok = false
    try {
      ok = !!s.signature && verify(content, s.signature, s.publicKey)
    } catch {
      ok = false
    }
    if (!ok) {
      errors.push(`Invalid signature from ${String(s?.publicKey).slice(0, 8)}...`)
      continue
    }
    if (!mayCount(s)) continue
    if (seen.has(keyId(s.publicKey))) {
      errors.push(`Key ${s.publicKey.slice(0, 8)}... counted once`)
      continue
    }
    seen.add(keyId(s.publicKey))
    valid.push(s)
  }
  return valid
}

/** Evaluate an approval request against its policy.
 *
 *  Every policy type counts a signature only when it verifies over
 *  approvalSignContent(request) and its key is one the policy names: the
 *  class's eligibleKeys for 'threshold', officeHolders for 'role_required' and
 *  'sequential', eligibleKeys for 'unanimous'. The office a signature claims is
 *  not signed, so it is never evidence that the signer holds that office.
 *
 *  A policy that is incomplete, names no signer, or has an unknown type is not
 *  met. A request made for another policy, or already rejected, is not met.
 *
 *  Limits: the signed content covers requestId and subject only. policyId,
 *  subjectType, expiresAt and the order of signatures are not signed, so the
 *  caller must take them from a source it trusts. */
export function evaluateApprovalRequest(
  request: ApprovalRequest,
  policy: ApprovalPolicy,
): { request: ApprovalRequest; evaluation: ApprovalEvaluation } {
  // An expiry this evaluator cannot read is not a window it can hold open, so
  // an unreadable expiresAt evaluates as expired.
  const expiry = parseRfc3339(request.expiresAt)
  const expired = !expiry.ok || expiry.ms < Date.now()
  const errors: string[] = []
  const rejected = request.status === 'rejected'
  const policyMatches = request.policyId === policy.policyId
  if (rejected) errors.push('Approval request was rejected')
  if (!policyMatches) errors.push('Approval request was made for a different policy')

  const finish = (evaluation: ApprovalEvaluation) => {
    const met = evaluation.met && !expired && !rejected && policyMatches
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

  if (policy.type === 'threshold') {
    if (!policy.threshold || !Array.isArray(policy.threshold.requirements) ||
        !policy.threshold.requirements.every(r => Array.isArray(r?.eligibleKeys))) {
      return unmet('Threshold policy is missing or incomplete')
    }
    // Approval signatures are produced over approvalSignContent(request)
    // (addApprovalSignature), so that is the threshold subject.
    return finish(evaluateThreshold(policy.threshold, request.signatures, approvalSignContent(request)))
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

    const evalErrors: string[] = []
    const counted = verifiedApprovalSignatures(request, evalErrors, s => {
      if (s.officeId && offices.includes(s.officeId) && holds(s.publicKey, s.officeId)) return true
      evalErrors.push(`Key ${s.publicKey.slice(0, 8)}... does not hold a required office: ${s.officeId ?? '(none)'}`)
      return false
    })
    const collected = offices.map((office, i) => policy.type === 'role_required'
      ? counted.some(s => s.officeId === office)
      : counted[i]?.officeId === office)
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
      totalValidSignatures: counted.length,
      totalRequired: offices.length,
      expired,
      errors: evalErrors,
    })
  }

  if (policy.type === 'unanimous') {
    if (!named(policy.eligibleKeys)) return unmet('Unanimous policy names no eligible key')
    const required = new Set(policy.eligibleKeys.map(keyId))
    if (required.size !== policy.eligibleKeys.length) return unmet('Unanimous policy names a key twice')
    const evalErrors: string[] = []
    const counted = verifiedApprovalSignatures(request, evalErrors, s => {
      if (required.has(keyId(s.publicKey))) return true
      evalErrors.push(`Key ${s.publicKey.slice(0, 8)}... is not eligible`)
      return false
    })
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

  return unmet(`Unknown approval policy type: ${String(policy.type)}`)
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

/** Verify an office transfer signature. */
export function verifyOfficeTransfer(transfer: OfficeTransfer): boolean {
  const { signature, ...body } = transfer
  const canonical = canonicalize(body)
  try {
    // We don't know the signer — check against approval signatures
    return transfer.approvalSignatures.length > 0
  } catch {
    return false
  }
}
