// Copyright (c) 2026 Tymofii Pidlisnyi
// SPDX-License-Identifier: Apache-2.0
// ══════════════════════════════════════
// LAYER 6 — Coordination Primitives
// ══════════════════════════════════════
// Protocol-native task coordination for multi-agent units.
// Every operation is Ed25519 signed. Every handoff is verifiable.

import { randomBytes } from 'node:crypto'
import { canonicalize, canonicalizeForWrite } from './canonical.js'
import { parseRfc3339 } from './rfc3339.js'
import { sign, verify } from '../crypto/keys.js'
import type {
  TaskBrief, TaskRoleSpec, DeliverableSpec,
  TaskAssignment, EvidencePacket, EvidenceClaim,
  ReviewDecision, ReviewVerdict, ReviewIssue,
  EvidenceHandoff, Deliverable, TaskCompletion,
  TaskMetrics, TaskUnit, CoordinationRole, TaskStatus,
} from '../types/coordination.js'

// ═══════════════════════════════════════
// Task Brief — Operator decomposes work
// ═══════════════════════════════════════

export function createTaskBrief(opts: {
  title: string
  description: string
  operatorPublicKey: string
  operatorPrivateKey: string
  roles: Omit<TaskRoleSpec, 'assignedTo' | 'delegationId'>[]
  deliverables: Omit<DeliverableSpec, 'deliverableId'>[]
  acceptanceCriteria: string[]
  deadline?: string
}): TaskBrief {
  const taskId = `task-${Date.now().toString(36)}-${randomBytes(4).toString('hex')}`

  const roles: TaskRoleSpec[] = opts.roles.map(r => ({
    ...r,
    assignedTo: undefined,
    delegationId: undefined,
  }))

  const deliverables: DeliverableSpec[] = opts.deliverables.map((d, i) => ({
    ...d,
    deliverableId: `${taskId}-del-${i}`,
  }))

  const brief: Omit<TaskBrief, 'signature'> = {
    taskId,
    version: '1.0',
    title: opts.title,
    description: opts.description,
    createdBy: opts.operatorPublicKey,
    createdAt: new Date().toISOString(),
    deadline: opts.deadline,
    roles,
    deliverables,
    acceptanceCriteria: opts.acceptanceCriteria,
    status: 'draft' as TaskStatus,
  }

  const signature = sign(canonicalizeForWrite(brief), opts.operatorPrivateKey)
  return { ...brief, signature }
}

export function verifyTaskBrief(brief: TaskBrief): { valid: boolean; errors: string[] } {
  const errors: string[] = []
  const { signature, ...content } = brief
  try {
    if (!verify(canonicalize(content), signature, brief.createdBy)) {
      errors.push('Invalid operator signature on task brief')
    }
  } catch (e) {
    errors.push(`Signature verification failed: ${(e as Error).message}`)
  }

  // Validate structure
  if (!brief.roles.length) errors.push('Task brief must have at least one role')
  if (!brief.deliverables.length) errors.push('Task brief must have at least one deliverable')
  if (!brief.acceptanceCriteria.length) errors.push('Task brief must have acceptance criteria')

  // Validate role constraints
  const roleNames = brief.roles.map(r => r.role)
  for (const del of brief.deliverables) {
    if (!roleNames.includes(del.producedBy)) {
      errors.push(`Deliverable "${del.name}" assigned to role "${del.producedBy}" which is not in the task`)
    }
  }

  return { valid: errors.length === 0, errors }
}

// ═══════════════════════════════════════
// Task Assignment — Link delegation to role
// ═══════════════════════════════════════

export function assignTask(opts: {
  brief: TaskBrief
  role: CoordinationRole
  agentId: string
  agentPublicKey: string
  delegationId: string
  operatorPrivateKey: string
}): { assignment: TaskAssignment; updatedBrief: TaskBrief } {
  const roleSpec = opts.brief.roles.find(r => r.role === opts.role)
  if (!roleSpec) {
    throw new Error(`Role "${opts.role}" not found in task brief`)
  }
  if (roleSpec.assignedTo) {
    throw new Error(`Role "${opts.role}" already assigned to ${roleSpec.assignedTo}`)
  }

  const assignmentId = `assign-${Date.now().toString(36)}-${randomBytes(4).toString('hex')}`

  const assignmentContent = {
    assignmentId,
    taskId: opts.brief.taskId,
    role: opts.role,
    agentId: opts.agentId,
    agentPublicKey: opts.agentPublicKey,
    delegationId: opts.delegationId,
    assignedBy: opts.brief.createdBy,
    assignedAt: new Date().toISOString(),
  }

  const operatorSignature = sign(canonicalizeForWrite(assignmentContent), opts.operatorPrivateKey)

  const assignment: TaskAssignment = {
    ...assignmentContent,
    operatorSignature,
  }

  // Update brief with assignment
  const updatedRoles = opts.brief.roles.map(r =>
    r.role === opts.role
      ? { ...r, assignedTo: opts.agentPublicKey, delegationId: opts.delegationId }
      : r
  )

  const allAssigned = updatedRoles.every(r => r.assignedTo)
  const { signature: _oldSig, ...briefContent } = opts.brief
  const updatedBriefContent = {
    ...briefContent,
    roles: updatedRoles,
    status: (allAssigned ? 'assigned' : 'draft') as TaskStatus,
  }
  const newSig = sign(canonicalizeForWrite(updatedBriefContent), opts.operatorPrivateKey)
  const updatedBrief: TaskBrief = { ...updatedBriefContent, signature: newSig }

  return { assignment, updatedBrief }
}

export function acceptTask(
  assignment: TaskAssignment,
  agentPrivateKey: string
): TaskAssignment {
  const acceptedAt = new Date().toISOString()
  const toSign = { assignmentId: assignment.assignmentId, taskId: assignment.taskId, acceptedAt }
  const agentSignature = sign(canonicalizeForWrite(toSign), agentPrivateKey)
  return { ...assignment, acceptedAt, agentSignature }
}

// ═══════════════════════════════════════
// Evidence Submission — Researcher output
// ═══════════════════════════════════════

export function submitEvidence(opts: {
  taskId: string
  submitterPublicKey: string
  submitterPrivateKey: string
  role: CoordinationRole
  claims: Omit<EvidenceClaim, 'claimId'>[]
  methodology: string
}): EvidencePacket {
  const packetId = `evid-${Date.now().toString(36)}-${randomBytes(4).toString('hex')}`

  const claims: EvidenceClaim[] = opts.claims.map((c, i) => ({
    ...c,
    claimId: `${packetId}-c${i}`,
  }))

  const gapCount = claims.filter(c => c.confidence === 'not_found').length
  const citedClaims = claims.filter(c => c.sourceUrl && c.confidence !== 'not_found').length

  const packetContent = {
    packetId,
    taskId: opts.taskId,
    submittedBy: opts.submitterPublicKey,
    role: opts.role,
    submittedAt: new Date().toISOString(),
    claims,
    metadata: {
      sourcesSearched: new Set(claims.map(c => c.sourceUrl).filter(Boolean)).size,
      totalClaims: claims.length,
      citedClaims,
      gapCount,
      methodology: opts.methodology,
    },
  }

  const signature = sign(canonicalizeForWrite(packetContent), opts.submitterPrivateKey)
  return { ...packetContent, signature }
}

export function verifyEvidence(packet: EvidencePacket): { valid: boolean; errors: string[] } {
  const errors: string[] = []
  const { signature, ...content } = packet

  try {
    if (!verify(canonicalize(content), signature, packet.submittedBy)) {
      errors.push('Invalid signature on evidence packet')
    }
  } catch (e) {
    errors.push(`Signature verification failed: ${(e as Error).message}`)
  }

  // Quality checks
  for (const claim of packet.claims) {
    if (claim.confidence !== 'not_found' && claim.quote.split(' ').length < 3) {
      errors.push(`Claim ${claim.claimId}: quote too short (< 3 words)`)
    }
  }

  return { valid: errors.length === 0, errors }
}

// ═══════════════════════════════════════
// Review Decision — Operator quality gate
// ═══════════════════════════════════════

export function reviewEvidence(opts: {
  taskId: string
  packet: EvidencePacket
  reviewerPublicKey: string
  reviewerPrivateKey: string
  verdict: ReviewVerdict
  score: number
  threshold: number
  rationale: string
  issues?: ReviewIssue[]
}): ReviewDecision {
  const reviewId = `review-${Date.now().toString(36)}-${randomBytes(4).toString('hex')}`

  // Auto-derive verdict from score vs threshold if not explicitly set
  let verdict = opts.verdict
  if (opts.score >= opts.threshold && verdict === 'rework') {
    // Operator can still force rework above threshold
  } else if (opts.score < opts.threshold && verdict === 'approve') {
    throw new Error(`Cannot approve: score ${opts.score} below threshold ${opts.threshold}`)
  }

  const decisionContent = {
    reviewId,
    taskId: opts.taskId,
    packetId: opts.packet.packetId,
    reviewedBy: opts.reviewerPublicKey,
    reviewedAt: new Date().toISOString(),
    verdict,
    score: opts.score,
    threshold: opts.threshold,
    rationale: opts.rationale,
    issues: opts.issues,
  }

  const signature = sign(canonicalizeForWrite(decisionContent), opts.reviewerPrivateKey)
  return { ...decisionContent, signature }
}

export function verifyReview(review: ReviewDecision): { valid: boolean; errors: string[] } {
  const errors: string[] = []
  const { signature, ...content } = review
  try {
    if (!verify(canonicalize(content), signature, review.reviewedBy)) {
      errors.push('Invalid signature on review decision')
    }
  } catch (e) {
    errors.push(`Signature verification failed: ${(e as Error).message}`)
  }
  if (review.score < 0 || review.score > 100) errors.push('Score must be 0-100')
  return { valid: errors.length === 0, errors }
}

// ═══════════════════════════════════════
// Evidence Handoff — Transfer between roles
// ═══════════════════════════════════════

export function handoffEvidence(opts: {
  taskId: string
  packet: EvidencePacket
  review: ReviewDecision
  fromRole: CoordinationRole
  toRole: CoordinationRole
  toAgentPublicKey: string
  operatorPrivateKey: string
}): EvidenceHandoff {
  if (opts.review.verdict !== 'approve') {
    throw new Error(`Cannot handoff: evidence not approved (verdict: ${opts.review.verdict})`)
  }
  if (opts.review.packetId !== opts.packet.packetId) {
    throw new Error('Review does not match evidence packet')
  }

  const handoffId = `handoff-${Date.now().toString(36)}-${randomBytes(4).toString('hex')}`

  const handoffContent = {
    handoffId,
    taskId: opts.taskId,
    packetId: opts.packet.packetId,
    reviewId: opts.review.reviewId,
    fromRole: opts.fromRole,
    toRole: opts.toRole,
    fromAgent: opts.packet.submittedBy,
    toAgent: opts.toAgentPublicKey,
    handoffAt: new Date().toISOString(),
  }

  const operatorSignature = sign(canonicalizeForWrite(handoffContent), opts.operatorPrivateKey)
  return { ...handoffContent, operatorSignature }
}

export function verifyHandoff(
  handoff: EvidenceHandoff,
  operatorPublicKey: string
): { valid: boolean; errors: string[] } {
  const errors: string[] = []
  const { operatorSignature, ...content } = handoff
  try {
    if (!verify(canonicalize(content), operatorSignature, operatorPublicKey)) {
      errors.push('Invalid operator signature on handoff')
    }
  } catch (e) {
    errors.push(`Signature verification failed: ${(e as Error).message}`)
  }
  return { valid: errors.length === 0, errors }
}

// ═══════════════════════════════════════
// Deliverable — Final output from a role
// ═══════════════════════════════════════

export function submitDeliverable(opts: {
  taskId: string
  specId: string
  submitterPublicKey: string
  submitterPrivateKey: string
  role: CoordinationRole
  content: string
  evidencePacketIds: string[]
  citationCount: number
  gapsFlagged: number
}): Deliverable {
  const deliverableId = `deliv-${Date.now().toString(36)}-${randomBytes(4).toString('hex')}`

  const delivContent = {
    deliverableId,
    taskId: opts.taskId,
    specId: opts.specId,
    submittedBy: opts.submitterPublicKey,
    role: opts.role,
    submittedAt: new Date().toISOString(),
    content: opts.content,
    evidencePacketIds: opts.evidencePacketIds,
    citationCount: opts.citationCount,
    gapsFlagged: opts.gapsFlagged,
  }

  const signature = sign(canonicalizeForWrite(delivContent), opts.submitterPrivateKey)
  return { ...delivContent, signature }
}

export function verifyDeliverable(deliverable: Deliverable): { valid: boolean; errors: string[] } {
  const errors: string[] = []
  const { signature, ...content } = deliverable
  try {
    if (!verify(canonicalize(content), signature, deliverable.submittedBy)) {
      errors.push('Invalid signature on deliverable')
    }
  } catch (e) {
    errors.push(`Signature verification failed: ${(e as Error).message}`)
  }
  return { valid: errors.length === 0, errors }
}

// ═══════════════════════════════════════
// Task Completion — Close the unit
// ═══════════════════════════════════════

export function completeTask(opts: {
  brief: TaskBrief
  unit: TaskUnit
  operatorPublicKey: string
  operatorPrivateKey: string
  status: 'completed' | 'failed' | 'partial'
  retrospective?: string
}): TaskCompletion {
  const deliverableIds = opts.unit.deliverables.map(d => d.deliverableId)

  // Calculate metrics. These are reported, not enforced: nothing in this
  // module or its callers gates on TaskMetrics. A createdAt this code cannot
  // read yields no interval to report, so the duration is reported as zero
  // rather than as an invented elapsed time — the metric says "not measured"
  // instead of carrying a number no clock produced.
  const briefTime = parseRfc3339(opts.brief.createdAt)
  const now = Date.now()
  const totalDuration = briefTime.ok ? Math.floor((now - briefTime.ms) / 1000) : 0

  // Sum handoff/review times as coordination overhead. Only how many
  // coordination events occurred feeds the estimate — the instants themselves
  // were never compared — so the count is taken directly and no timestamp is
  // interpreted here.
  const overheadEventCount = opts.unit.reviews.length + opts.unit.handoffs.length
  // Rough estimate: each review/handoff = ~30s overhead
  const coordinationOverhead = overheadEventCount * 30

  const taskWorkTime = totalDuration - coordinationOverhead
  const overheadRatio = taskWorkTime > 0 ? coordinationOverhead / taskWorkTime : 0

  const totalClaims = opts.unit.evidencePackets.reduce((s, p) => s + p.metadata.totalClaims, 0)
  const totalGaps = opts.unit.evidencePackets.reduce((s, p) => s + p.metadata.gapCount, 0)
  const evidenceGapRate = totalClaims > 0 ? totalGaps / totalClaims : 0

  const reworkCount = opts.unit.reviews.filter(r => r.verdict === 'rework').length
  const errorsCaught = opts.unit.reviews.reduce((s, r) => s + (r.issues?.length || 0), 0)

  const agentKeys = new Set([
    ...opts.unit.assignments.map(a => a.agentPublicKey),
  ])

  const metrics: TaskMetrics = {
    totalDuration,
    coordinationOverhead,
    taskWorkTime,
    overheadRatio: Math.round(overheadRatio * 100) / 100,
    evidenceGapRate: Math.round(evidenceGapRate * 100) / 100,
    reworkCount,
    errorsCaught,
    agentCount: agentKeys.size,
  }

  const completionContent = {
    taskId: opts.brief.taskId,
    completedBy: opts.operatorPublicKey,
    completedAt: new Date().toISOString(),
    status: opts.status,
    deliverableIds,
    metrics,
    retrospective: opts.retrospective,
  }

  const signature = sign(canonicalizeForWrite(completionContent), opts.operatorPrivateKey)
  return { ...completionContent, signature }
}

export function verifyCompletion(
  completion: TaskCompletion,
  operatorPublicKey: string
): { valid: boolean; errors: string[] } {
  const errors: string[] = []
  const { signature, ...content } = completion
  try {
    if (!verify(canonicalize(content), signature, operatorPublicKey)) {
      errors.push('Invalid operator signature on task completion')
    }
  } catch (e) {
    errors.push(`Signature verification failed: ${(e as Error).message}`)
  }
  return { valid: errors.length === 0, errors }
}

// ═══════════════════════════════════════
// Task Unit — Full lifecycle container
// ═══════════════════════════════════════

export function createTaskUnit(brief: TaskBrief): TaskUnit {
  return {
    brief,
    assignments: [],
    evidencePackets: [],
    reviews: [],
    handoffs: [],
    deliverables: [],
    completion: undefined,
  }
}

export function getTaskStatus(unit: TaskUnit): TaskStatus {
  if (unit.completion) return unit.completion.status === 'completed' ? 'completed' : 'failed'
  if (unit.deliverables.length > 0) return 'delivered'
  if (unit.reviews.some(r => r.verdict === 'approve')) return 'approved'
  if (unit.reviews.some(r => r.verdict === 'rework')) return 'rework_requested'
  if (unit.reviews.length > 0) return 'under_review'
  if (unit.evidencePackets.length > 0) return 'evidence_submitted'
  if (unit.assignments.length > 0) {
    return unit.assignments.every(a => a.acceptedAt) ? 'in_progress' : 'assigned'
  }
  return 'draft'
}

/** The operator's signature on an assignment and, once accepted, the agent's. */
function assignmentSignatureErrors(a: TaskAssignment, operatorPublicKey: string): string[] {
  const errors: string[] = []
  const { operatorSignature, agentSignature, acceptedAt, ...content } = a
  const signed = (body: unknown, signature: string | undefined, key: string): boolean => {
    try { return typeof signature === 'string' && verify(canonicalize(body), signature, key) } catch { return false }
  }
  if (!signed(content, operatorSignature, operatorPublicKey)) {
    errors.push(`Assignment ${a.assignmentId}: invalid operator signature`)
  }
  if ((acceptedAt != null || agentSignature != null)
    && !signed({ assignmentId: a.assignmentId, taskId: a.taskId, acceptedAt }, agentSignature, a.agentPublicKey)) {
    errors.push(`Assignment ${a.assignmentId}: invalid agent acceptance signature`)
  }
  return errors
}

/**
 * Validate the unit's integrity: every signature, and every link between its
 * records. The operator is whoever the brief names in createdBy. This does not
 * show that the named operator is one you accept, so compare brief.createdBy
 * with your own record before relying on the result.
 *
 * A missing list of records counts as an empty one. A record that lacks a
 * required top-level field makes the unit invalid instead of throwing. This is
 * not a full schema check. It does not look inside evidence metadata or
 * completion metrics, or at the type of fields it only carries.
 */
export function validateTaskUnit(unit: TaskUnit): { valid: boolean; errors: string[] } {
  try {
    return checkTaskUnit({
      ...unit,
      assignments: unit.assignments ?? [],
      evidencePackets: unit.evidencePackets ?? [],
      reviews: unit.reviews ?? [],
      handoffs: unit.handoffs ?? [],
      deliverables: unit.deliverables ?? [],
    })
  } catch (e) {
    return { valid: false, errors: [`Task unit is incomplete or malformed: ${(e as Error).message}`] }
  }
}

/** Required fields that are absent, or of a type the checks below cannot compare. */
function unusableFields(unit: TaskUnit): string[] {
  const errors: string[] = []
  const text = (v: unknown): boolean => typeof v === 'string' && v !== ''
  const present = (v: unknown): boolean => v !== undefined && v !== null
  const need = <T extends object>(label: string, record: T, usable: (v: unknown) => boolean, ...fields: (keyof T & string)[]): void => {
    for (const f of fields) if (!usable(record[f])) errors.push(`${label} ${f} is missing or unusable`)
  }
  const { brief, completion } = unit
  need('Brief', brief, text, 'taskId', 'createdBy')
  need('Brief', brief, Array.isArray, 'roles', 'deliverables', 'acceptanceCriteria')
  need('Brief', brief, present, 'version', 'title', 'description', 'createdAt', 'status')
  for (const [i, r] of (brief.roles ?? []).entries()) need(`Brief role ${i}`, r, text, 'role')
  for (const [i, s] of (brief.deliverables ?? []).entries()) need(`Brief deliverable ${i}`, s, text, 'deliverableId', 'producedBy')
  for (const [i, a] of unit.assignments.entries()) {
    need(`Assignment ${i}`, a, text, 'assignmentId', 'role', 'agentPublicKey', 'delegationId')
    need(`Assignment ${i}`, a, present, 'agentId', 'assignedAt')
  }
  for (const [i, p] of unit.evidencePackets.entries()) {
    need(`Evidence ${i}`, p, text, 'packetId', 'role')
    need(`Evidence ${i}`, p, Array.isArray, 'claims')
    need(`Evidence ${i}`, p, present, 'submittedAt', 'metadata')
    for (const [j, c] of (p.claims ?? []).entries()) need(`Evidence ${i} claim ${j}`, c, present, 'claimId', 'claim', 'confidence')
  }
  for (const [i, r] of unit.reviews.entries()) {
    need(`Review ${i}`, r, text, 'reviewId', 'verdict')
    need(`Review ${i}`, r, Number.isFinite, 'score', 'threshold')
    need(`Review ${i}`, r, present, 'reviewedAt', 'rationale')
  }
  for (const [i, h] of unit.handoffs.entries()) {
    need(`Handoff ${i}`, h, text, 'handoffId', 'fromRole', 'toRole')
    need(`Handoff ${i}`, h, present, 'handoffAt')
  }
  for (const [i, d] of unit.deliverables.entries()) {
    need(`Deliverable ${i}`, d, text, 'deliverableId', 'role')
    need(`Deliverable ${i}`, d, Array.isArray, 'evidencePacketIds')
    need(`Deliverable ${i}`, d, present, 'submittedAt', 'content', 'citationCount', 'gapsFlagged')
  }
  if (completion !== undefined && completion !== null) {
    need('Completion', completion, Array.isArray, 'deliverableIds')
    need('Completion', completion, present, 'completedAt', 'status', 'metrics')
  }
  return errors
}

function checkTaskUnit(unit: TaskUnit): { valid: boolean; errors: string[] } {
  const errors = unusableFields(unit)
  if (errors.length > 0) return { valid: false, errors }
  const { taskId, createdBy: operator } = unit.brief
  const sameKey = (a: unknown, b: unknown): boolean =>
    typeof a === 'string' && typeof b === 'string' && a.toLowerCase() === b.toLowerCase()
  const holdsRole = (key: string, role: string): boolean =>
    unit.assignments.some(a => a.role === role && sameKey(a.agentPublicKey, key))
  const requireUnique = (kind: string, ids: string[]): void => {
    for (const id of new Set(ids.filter((id, i) => ids.indexOf(id) !== i))) errors.push(`${kind} ${id}: id used more than once`)
  }

  // 1. Brief
  const briefResult = verifyTaskBrief(unit.brief)
  errors.push(...briefResult.errors)

  // References below are by id, so an id has to name one record.
  requireUnique('Assignment', unit.assignments.map(a => a.assignmentId))
  requireUnique('Evidence', unit.evidencePackets.map(p => p.packetId))
  requireUnique('Review', unit.reviews.map(r => r.reviewId))
  requireUnique('Handoff', unit.handoffs.map(h => h.handoffId))
  requireUnique('Deliverable', unit.deliverables.map(d => d.deliverableId))

  // 2. Assignments are signed by the operator and reference valid roles
  for (const a of unit.assignments) {
    if (a.taskId !== taskId) {
      errors.push(`Assignment ${a.assignmentId}: taskId mismatch`)
    }
    const role = unit.brief.roles.find(r => r.role === a.role)
    if (!role) {
      errors.push(`Assignment ${a.assignmentId}: role "${a.role}" not in brief`)
    } else if (role.assignedTo != null
      && (!sameKey(role.assignedTo, a.agentPublicKey) || role.delegationId !== a.delegationId)) {
      errors.push(`Assignment ${a.assignmentId}: does not match the brief's assignment of role "${a.role}"`)
    }
    if (!sameKey(a.assignedBy, operator)) {
      errors.push(`Assignment ${a.assignmentId}: not assigned by the operator`)
    }
    errors.push(...assignmentSignatureErrors(a, operator))
  }

  // 3. Evidence packets reference this task and come from an assigned agent
  for (const p of unit.evidencePackets) {
    if (p.taskId !== taskId) {
      errors.push(`Evidence ${p.packetId}: taskId mismatch`)
    }
    if (!holdsRole(p.submittedBy, p.role)) {
      errors.push(`Evidence ${p.packetId}: submitter is not assigned role "${p.role}"`)
    }
    const evidResult = verifyEvidence(p)
    errors.push(...evidResult.errors)
  }

  // 4. Reviews are the operator's and reference valid packets
  for (const r of unit.reviews) {
    if (r.taskId !== taskId) {
      errors.push(`Review ${r.reviewId}: taskId mismatch`)
    }
    const packetExists = unit.evidencePackets.some(p => p.packetId === r.packetId)
    if (!packetExists) {
      errors.push(`Review ${r.reviewId}: references unknown packet ${r.packetId}`)
    }
    if (!sameKey(r.reviewedBy, operator)) {
      errors.push(`Review ${r.reviewId}: not signed by the operator`)
    }
    if (r.verdict === 'approve' && !(r.score >= r.threshold)) {
      errors.push(`Review ${r.reviewId}: approved below its threshold`)
    }
    const revResult = verifyReview(r)
    errors.push(...revResult.errors)
  }

  // 5. Handoffs are the operator's and move the evidence that was approved
  for (const h of unit.handoffs) {
    if (h.taskId !== taskId) {
      errors.push(`Handoff ${h.handoffId}: taskId mismatch`)
    }
    const review = unit.reviews.find(r => r.reviewId === h.reviewId)
    if (!review) {
      errors.push(`Handoff ${h.handoffId}: references unknown review ${h.reviewId}`)
    } else {
      if (review.verdict !== 'approve') {
        errors.push(`Handoff ${h.handoffId}: review not approved (verdict: ${review.verdict})`)
      }
      if (review.packetId !== h.packetId) {
        errors.push(`Handoff ${h.handoffId}: review is for another packet`)
      }
    }
    const packet = unit.evidencePackets.find(p => p.packetId === h.packetId)
    if (!packet) {
      errors.push(`Handoff ${h.handoffId}: references unknown packet ${h.packetId}`)
    } else if (!sameKey(packet.submittedBy, h.fromAgent) || packet.role !== h.fromRole) {
      errors.push(`Handoff ${h.handoffId}: sender did not submit packet ${h.packetId}`)
    }
    if (!holdsRole(h.toAgent, h.toRole)) {
      errors.push(`Handoff ${h.handoffId}: receiver is not assigned role "${h.toRole}"`)
    }
    errors.push(...verifyHandoff(h, operator).errors.map(e => `Handoff ${h.handoffId}: ${e}`))
  }

  // 6. Deliverables answer the brief, come from the assigned producer and
  //    reference valid evidence
  for (const d of unit.deliverables) {
    if (d.taskId !== taskId) {
      errors.push(`Deliverable ${d.deliverableId}: taskId mismatch`)
    }
    const spec = unit.brief.deliverables.find(s => s.deliverableId === d.specId)
    if (!spec) {
      errors.push(`Deliverable ${d.deliverableId}: spec ${d.specId} not in brief`)
    } else if (spec.producedBy !== d.role) {
      errors.push(`Deliverable ${d.deliverableId}: brief assigns this to role "${spec.producedBy}"`)
    }
    if (!holdsRole(d.submittedBy, d.role)) {
      errors.push(`Deliverable ${d.deliverableId}: submitter is not assigned role "${d.role}"`)
    }
    const delivResult = verifyDeliverable(d)
    errors.push(...delivResult.errors)
    for (const pId of d.evidencePacketIds) {
      const exists = unit.evidencePackets.some(p => p.packetId === pId)
      if (!exists) {
        errors.push(`Deliverable ${d.deliverableId}: references unknown packet ${pId}`)
      }
    }
  }

  // 7. Completion closes this task and lists what the unit holds
  if (unit.completion != null) {
    if (unit.completion.taskId !== taskId) {
      errors.push('Completion: taskId mismatch')
    }
    if (!sameKey(unit.completion.completedBy, operator)) {
      errors.push('Completion: not completed by the operator')
    }
    const listed = new Set(unit.completion.deliverableIds)
    const held = new Set(unit.deliverables.map(d => d.deliverableId))
    if (listed.size !== held.size || [...listed].some(id => !held.has(id))) {
      errors.push('Completion: deliverables listed do not match the deliverables in the unit')
    }
    const compResult = verifyCompletion(unit.completion, operator)
    errors.push(...compResult.errors)
  }

  return { valid: errors.length === 0, errors }
}
