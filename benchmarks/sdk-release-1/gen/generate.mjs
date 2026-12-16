// Copyright (c) 2026 Tymofii Pidlisnyi
// SPDX-License-Identifier: Apache-2.0
//
// Fixture generator for the SDK benchmark (benchmarks/sdk-release-1).
//
// TEST MATERIAL ONLY. Every key below is derived from a published label and is public.
// Nothing generated here may be used to authorize anything.
//
// Records are issued with agent-passport-system 9.0.5 from npm. Issuance is not measured.
// Expected verification results do not come from running any verifier: they are copied
// from cases.json, where each one is written from the draft and the released
// documentation, with its source named. The diagnostic run then checks both SDKs
// against those expectations.
//
// Usage: node gen/generate.mjs <config.json>   (writes fixtures/ and fixtures/manifest.json)

import { createHash } from 'node:crypto'
import { mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  publicKeyFromPrivate, issueAuthorityDelegation, issueSubAuthorityDelegation,
  InMemoryAuthorityRevocationStore, createAuthorityRevocationResolver,
  issueAuthorityRevocation, recordAuthorityRevocation,
  createActionReferenceInputV2, computeActionRefV2, computePayloadRefV1,
  createReceiptV1, buildDecisionRefV1,
} from 'agent-passport-system'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '..')
const config = JSON.parse(readFileSync(process.argv[2] ?? join(root, 'pilot.json'), 'utf8'))
const cases = JSON.parse(readFileSync(join(root, 'cases.json'), 'utf8'))
const LABEL = 'aps-sdk-bench-release-1:TEST-ONLY'
const sha256 = (s) => createHash('sha256').update(s).digest('hex')

// Identities. did:example:bench-<name>, key id <did>#key-1, seed from the label.
const keyCache = new Map()
function party(name) {
  if (!keyCache.has(name)) {
    const id = `did:example:bench-${name}`
    const privateKey = sha256(`${LABEL}:seed:${name}`)
    keyCache.set(name, { id, vm: `${id}#key-1`, privateKey, publicKey: publicKeyFromPrivate(privateKey) })
  }
  return keyCache.get(name)
}
const resolveKey = (issuer, vm) => {
  for (const p of keyCache.values()) if (p.id === issuer && p.vm === vm) return p.publicKey
  return { outcome: 'not_found' }
}
const nonce = (...parts) => sha256(`${LABEL}:nonce:${parts.join(':')}`).slice(0, 32)

const T0 = '2026-12-01T09:00:00.000Z'
const T_END = '2026-12-31T09:00:00.000Z'
const NOW = cases.evaluation_time // frozen verification time used by every run

function delegationBody({ issuer, subject, parent, grants, remaining, n }) {
  return {
    record_type: 'aps:authority-delegation:v1', version: '1.0',
    parent_delegation_id: parent, issuer: issuer.id, subject: subject.id,
    verification_method: issuer.vm, issued_at: T0, nonce: n,
    authority: {
      scope: { profile: 'aps-hierarchical-v1', grants },
      spend: { mode: 'unbounded' },
      depth: { remaining },
      time: { not_before: T0, not_after: T_END },
      reputation: { profile: 'aps-score-0-100-v1', ceiling: 100 },
      values: { profile: 'aps-values-identifiers-v1', required: [] },
      reversibility: { profile: 'aps-tci-v1', ceiling: 'compensable' },
    },
  }
}

// A chain of `depth` records: principal -> agent-1 -> ... -> agent-depth.
function makeChain(depth, grantCount, inst, tag) {
  const grants = Array.from({ length: grantCount }, (_, i) => `bench:g${String(i).padStart(3, '0')}:*`)
  const store = new InMemoryAuthorityRevocationStore()
  const resolveRevocation = createAuthorityRevocationResolver(store, { resolveVerificationKey: resolveKey })
  const issueOptions = { now: NOW, resolveVerificationKey: resolveKey, resolveRevocation }
  const principal = party('principal')
  const chain = [issueAuthorityDelegation(delegationBody({
    issuer: principal, subject: party('agent-1'), parent: null, grants, remaining: depth - 1, n: nonce(tag, inst, 0),
  }), principal.privateKey)]
  store.track(chain[0].delegation_id)
  for (let i = 1; i < depth; i++) {
    const issuer = party(`agent-${i}`)
    const child = issueSubAuthorityDelegation(chain[i - 1], delegationBody({
      issuer, subject: party(`agent-${i + 1}`), parent: chain[i - 1].delegation_id, grants, remaining: depth - 1 - i, n: nonce(tag, inst, i),
    }), issuer.privateKey, issueOptions)
    store.track(child.delegation_id)
    chain.push(child)
  }
  return chain
}

function revocationFor(delegation, issuerName, tag, inst) {
  const issuer = party(issuerName)
  return issueAuthorityRevocation(delegation, {
    now: '2026-12-02T09:00:00.000Z', revoker: issuer.id, verification_method: issuer.vm,
    reason_code: 'task_complete', nonce: nonce(tag, inst, 'rev'),
  }, issuer.privateKey)
}

// Flip the last hex digit of a signature. Delegations carry `signature`, receipts carry
// `signatures[].value`.
const flipHex = (s) => s.slice(0, -1) + (s[s.length - 1] === '0' ? '1' : '0')
function flipSignature(record) {
  if (typeof record.signature === 'string') return { ...record, signature: flipHex(record.signature) }
  return { ...record, signatures: record.signatures.map((g, i) => i === 0 ? { ...g, value: flipHex(g.value) } : g) }
}

// Receipts for one governed action, with decision evidence padded to about `evidenceBytes`.
function makeReceipts(inst, tag, evidenceBytes, opts = {}) {
  const agent = party('agent-1'); const boundary = party('boundary'); const other = party('agent-other')
  const action = createActionReferenceInputV2({
    agent_id: agent.id, action_type: 'bench.read', target: `bench:target:${inst}`,
    payload_ref: computePayloadRefV1({ inst }), scope_required: ['bench:g000:read'],
    issued_at: NOW, nonce: nonce(tag, inst, 'action'),
  })
  const actionRef = computeActionRefV2(action)
  const delegationRef = `sha256:${sha256(`${LABEL}:delegation:${tag}:${inst}`)}`
  const intent = createReceiptV1({
    profile: 'aps-receipt-v1', receipt_type: 'aps:action-intent:v1', issuer: agent.id, subject_agent: agent.id,
    action_ref: actionRef, delegation_ref: delegationRef, issued_at: NOW, evidence_refs: [],
    result: { profile: 'aps-action-intent-result-v1', status: 'declared' },
  }, [{ signer: agent.id, key_id: agent.vm, private_key: agent.privateKey }])
  const decisionOutput = {
    profile: 'aps-core-decision-output-v1', verdict: 'permit',
    effective_authority_ref: delegationRef.slice('sha256:'.length), constraints: [],
    valid_until: '2026-12-11T12:01:00.000Z',
  }
  const base = {
    authority_state: { chain_state: 'valid', failures: [], delegation_ids: [delegationRef] },
    policy_input: { policy: 'bench-policy-v1', scope_required: ['bench:g000:read'], padding: '' },
    decision_context: { now: NOW, boundary: boundary.id, reason: null },
    decision_output: decisionOutput,
  }
  const overhead = Buffer.byteLength(JSON.stringify(base))
  base.policy_input.padding = 'p'.repeat(Math.max(0, evidenceBytes - overhead))
  const evidence = base
  const { decision_ref } = buildDecisionRefV1({ action_ref: actionRef, ...evidence })
  const bsign = [{ signer: boundary.id, key_id: boundary.vm, private_key: boundary.privateKey }]
  const decisionFields = {
    profile: 'aps-receipt-v1', receipt_type: 'aps:policy-decision:v1', issuer: boundary.id,
    subject_agent: agent.id, action_ref: actionRef, delegation_ref: delegationRef, decision_ref,
    issued_at: '2026-12-11T12:00:00.000Z', evidence_refs: [], result: { ...decisionOutput }, prev: intent.receipt_id,
  }
  const decision = createReceiptV1(decisionFields, bsign)
  // A second decision for the same action whose subject_agent differs. Only the
  // stage-continuity case uses it, as the predecessor its result names.
  const decisionOther = createReceiptV1({ ...decisionFields, subject_agent: other.id }, bsign)
  const resultFields = (prevDecision) => ({
    profile: 'aps-receipt-v1', receipt_type: 'aps:action-result:v1', issuer: boundary.id,
    subject_agent: agent.id, action_ref: actionRef, delegation_ref: delegationRef, decision_ref,
    issued_at: '2026-12-11T12:00:01.000Z', evidence_refs: [],
    result: { profile: 'aps-action-result-v1', status: 'succeeded', effect_ref: sha256(`effect:${inst}`), error_code: null },
    prev: prevDecision.receipt_id,
  })
  const result = createReceiptV1(resultFields(decision), bsign)
  const resultOther = createReceiptV1(resultFields(decisionOther), bsign)
  const evidenceTampered = { ...evidence, policy_input: { ...evidence.policy_input, policy: 'bench-policy-v1-tampered' } }
  return { intent, decision, decisionOther, result, resultOther, evidence, evidenceTampered, decisionBadSig: flipSignature(decision) }
}

// --------------------------------------------------------------------------------------
rmSync(join(root, 'fixtures'), { recursive: true, force: true })
mkdirSync(join(root, 'fixtures'), { recursive: true })
const manifest = {
  test_material_only: true,
  label_prefix: LABEL,
  generator: 'gen/generate.mjs',
  issuing_package: { name: 'agent-passport-system', version: JSON.parse(readFileSync(join(root, 'node_modules/agent-passport-system/package.json'), 'utf8')).version },
  evaluation_time: NOW,
  config: config.name,
  points: [],
}

for (const point of config.points) {
  const c = cases.cases[point.case]
  if (!c) throw new Error(`unknown case ${point.case}`)
  const p = { ...c.params, ...(point.params ?? {}) }
  const total = point.warmup_instances + point.measured_instances
  const tag = `${point.case}:${JSON.stringify(p)}`
  const instances = []
  for (let inst = 0; inst < total; inst++) {
    let input
    if (c.op === 'O1a') {
      const signer = party('agent-1')
      const msg = sha256(`${LABEL}:o1a:${inst}`)
      const { sign } = await import('agent-passport-system')
      input = { message: msg, signature: sign(msg, signer.privateKey), public_key: signer.publicKey }
    } else if (c.op === 'O2') {
      let chain = makeChain(p.depth, p.grants, inst, tag)
      const revoked = []
      if (p.outcome === 'bad_signature_leaf') chain[chain.length - 1] = flipSignature(chain[chain.length - 1])
      if (p.outcome === 'revoked_leaf') {
        const leaf = chain[chain.length - 1]
        const leafIssuer = chain.length === 1 ? 'principal' : `agent-${chain.length - 1}`
        revoked.push({ delegation_index: chain.length - 1, revocation: revocationFor(leaf, leafIssuer, tag, inst) })
      }
      input = { chain, tracked: chain.map(d => d.delegation_id), revoked, trust_root_issuer: party('principal').id }
    } else if (c.op.startsWith('O3')) {
      const d = issueAuthorityDelegation(delegationBody({
        issuer: party('principal'), subject: party('agent-1'), parent: null, grants: ['bench:g000:*'], remaining: 0, n: nonce(tag, inst, 'd'),
      }), party('principal').privateKey)
      input = { delegation: d, tracked: p.state !== 'unknown', revocation: p.state === 'revoked' ? revocationFor(d, 'principal', tag, inst) : null }
    } else if (c.op === 'O1b' || c.op === 'O4') {
      const r = makeReceipts(inst, tag, p.evidence_bytes ?? 1024)
      const pick = {
        intent: r.intent, decision: r.decision, result: r.result,
        result_stage_mismatch: r.resultOther, decision_bad_signature: r.decisionBadSig,
      }
      const predecessors = { intent: r.intent, decision: r.decision, decision_other_subject: r.decisionOther }
      input = {
        receipt: pick[p.receipt],
        evidence: p.evidence === 'tampered' ? r.evidenceTampered : r.evidence,
        predecessor: p.predecessor ? predecessors[p.predecessor] : undefined,
        boundary_identity: party('boundary').id,
      }
    } else throw new Error(`no generator for ${c.op}`)
    instances.push(input)
  }
  const dir = join(root, 'fixtures', point.id)
  mkdirSync(dir, { recursive: true })
  // One instance per line. Both runners read these exact bytes, so the JSON-bytes
  // boundary decodes and parses the same input in both languages.
  const bytes = instances.map(i => JSON.stringify(i))
  writeFileSync(join(dir, 'instances.jsonl'), bytes.join('\n') + '\n')
  const sizes = bytes.map(b => Buffer.byteLength(b)).sort((a, b) => a - b)
  const evSizes = instances.filter(i => i.evidence).map(i => Buffer.byteLength(JSON.stringify(i.evidence))).sort((a, b) => a - b)
  manifest.points.push({
    id: point.id, case: point.case, op: c.op, params: p,
    warmup_instances: point.warmup_instances, measured_instances: point.measured_instances,
    store_size: p.store_size ?? null,
    expected: c.expected, expected_source: c.source,
    instance_bytes: { min: sizes[0], median: sizes[Math.floor(sizes.length / 2)], max: sizes[sizes.length - 1] },
    evidence_bytes: evSizes.length ? { min: evSizes[0], max: evSizes[evSizes.length - 1] } : null,
    file_sha256: sha256(readFileSync(join(dir, 'instances.jsonl'))),
  })
}
manifest.keys = [...keyCache.values()].map(k => ({ id: k.id, verification_method: k.vm, public_key: k.publicKey }))
writeFileSync(join(root, 'fixtures', 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n')
console.log(`wrote ${manifest.points.length} points, ${manifest.keys.length} test keys`)
