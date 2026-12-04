// Copyright (c) 2026 Tymofii Pidlisnyi
// SPDX-License-Identifier: Apache-2.0
//
// Independent verifier: no SDK imports. Recomputes the strict JCS (RFC 8785)
// canonical form, the tagged digests, the evidence tie-back digests from the
// input fixtures, and the Ed25519 signatures for all three committed vectors
// using node builtins only, and prints PASS or FAIL per check. A third party
// holding record.json, input.json and the public key can reproduce exactly
// this.
//
// Payload constructions mirrored here (from the SDK's published tags):
//   receipt id:   sha256("APS-RECEIPT-ID-V1" \0 JCS(receipt minus receipt_id, signatures))
//   receipt sig:  Ed25519 over "APS-RECEIPT-SIG-V1" \0 JCS({receipt: minus signatures, signer: descriptor})
//   observation:  Ed25519 over JCS(record minus signature)
//   evidence ref: sha256(JCS(input artifact)) must equal the committed evidence_refs entry,
//                 where authorization_details is digested as the bare array and
//                 delegation_chain is digested wrapped, as sha256(JCS({"delegation_chain": [...]}))
//   action_ref:   sha256("APS-ACTION-REF-V2" \0 JCS(action input)), the eight-member input in
//                 README.md "Construction of action_ref and decision_ref"
//   decision_ref: sha256("APS-DECISION-REF-V1" \0 JCS(ref input)), where each component ref is
//                 sha256("<component tag>" \0 JCS(component)), with components and tags in README.md
//   delegation_ref: "liu-chain:sha256:" + sha256(JCS({"delegation_chain": [...]}))

import { createHash, verify as cryptoVerify, createPublicKey } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join, resolve } from 'node:path'

const HERE = dirname(fileURLToPath(import.meta.url))
// Optional first argument: a directory holding a vectors/ tree in the same
// layout. Defaults to this directory, so `node independent-verify.mjs` checks the
// committed vectors. test.ts passes a temporary copy to run the tamper cases.
const ROOT = process.argv[2] ? resolve(process.argv[2]) : HERE
const load = (...p) => JSON.parse(readFileSync(join(ROOT, ...p), 'utf8'))

// Minimal RFC 8785 JCS: sorted keys by UTF-16 code units, JSON.stringify
// number/string semantics. Rejects non-finite numbers and undefined.
function jcs(value) {
  if (value === null || typeof value === 'boolean') return JSON.stringify(value)
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new Error('jcs: non-finite number')
    return JSON.stringify(value)
  }
  if (typeof value === 'string') return JSON.stringify(value)
  if (Array.isArray(value)) return `[${value.map(jcs).join(',')}]`
  if (typeof value === 'object') {
    const keys = Object.keys(value).sort()
    return `{${keys.map(k => `${JSON.stringify(k)}:${jcs(value[k])}`).join(',')}}`
  }
  throw new Error(`jcs: unsupported type ${typeof value}`)
}

const sha256Hex = s => createHash('sha256').update(s, 'utf8').digest('hex')

// Raw 32-byte Ed25519 public key hex to a KeyObject via SPKI DER framing.
function ed25519Key(publicKeyHex) {
  const raw = Buffer.from(publicKeyHex, 'hex')
  if (raw.length !== 32) throw new Error('public key must be 32 bytes')
  const spki = Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), raw])
  return createPublicKey({ key: spki, format: 'der', type: 'spki' })
}

function ed25519Verify(message, signatureHex, publicKeyHex) {
  return cryptoVerify(null, Buffer.from(message, 'utf8'), ed25519Key(publicKeyHex), Buffer.from(signatureHex, 'hex'))
}

let failures = 0
function report(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`)
  if (!ok) failures++
}

for (const vector of ['v1-permit', 'v2-denial']) {
  const receipt = load('vectors', vector, 'record.json')
  const keys = load('vectors', vector, 'keys.json')
  const input = load('vectors', vector, 'input.json')

  const { receipt_id, signatures, ...idBody } = receipt
  const idPayload = `APS-RECEIPT-ID-V1\0${jcs(idBody)}`
  report(`${vector} receipt_id recomputes`, sha256Hex(idPayload) === receipt_id)

  const { signatures: _s, ...sigBody } = receipt
  for (const proof of signatures) {
    const { value, ...descriptor } = proof
    const payload = `APS-RECEIPT-SIG-V1\0${jcs({ receipt: sigBody, signer: descriptor })}`
    const keyOk = proof.signer === keys.signer && proof.key_id === keys.key_id
    report(`${vector} signature by ${proof.key_id}`, keyOk && ed25519Verify(payload, value, keys.public_key_hex))
  }

  // Tie-back: the receipt's evidence digests must equal digests recomputed
  // here from the Liu artifacts in input.json, so record and input cannot
  // drift apart silently.
  const wantEvidence = sha256Hex(jcs(input.authorization_details))
  const wantChain = sha256Hex(jcs({ delegation_chain: input.delegation_chain }))
  const byType = new Map(receipt.evidence_refs.map(r => [r.artifact_type, r.sha256]))
  report(`${vector} authorization_details digest ties back to input.json`,
    byType.get('liu-oauth-authorization-evidence-01/authorization_details') === wantEvidence)
  report(`${vector} delegation_chain digest ties back to input.json`,
    byType.get('liu-oauth-chain-delegation-00/delegation_chain') === wantChain)

  // action_ref, decision_ref and delegation_ref recomputed from input.json by the
  // construction in README.md. The tagged form is sha256(tag \0 JCS(value)).
  const tagged = (tag, value) => sha256Hex(`${tag}\0${jcs(value)}`)
  const ctx = input.rego_decision_context
  const evaluated = ctx.evaluated_input
  const finalHop = input.delegation_chain[input.delegation_chain.length - 1]
  const requested = evaluated.action
  const actionInput = {
    profile: 'aps-action-ref-v2',
    agent_id: finalHop.delegatee_id,
    action_type: requested,
    target: `item:${evaluated.item_id}`,
    payload_ref: sha256Hex(jcs(evaluated)),
    scope_required: [requested],
    issued_at: receipt.issued_at,
    nonce: sha256Hex(`liu-composition-${vector}`).slice(0, 32),
  }
  report(`${vector} action_ref recomputes from input.json`, tagged('APS-ACTION-REF-V2', actionInput) === receipt.action_ref)

  const policyRef = { ...ctx.policy_ref,
    hash: `sha256-${createHash('sha256').update(finalHop.delegated_policy.content, 'utf8').digest('base64')}` }
  const narrowed = [...new Set([...finalHop.delegated_policy.content.matchAll(/input\.action == "([^"]+)"/g)].map(m => m[1]))].sort()
  const authorityState = { delegation_chain: input.delegation_chain }
  const authorityRef = tagged('APS-DECISION-AUTHORITY-V1', authorityState)
  const context = { policy_ref: policyRef, input_hash: `sha256:${sha256Hex(jcs(evaluated))}`,
    result: ctx.result, evaluation_timestamp: ctx.evaluation_timestamp }
  const output = ctx.result === 'allow'
    ? { profile: 'aps-core-decision-output-v1', verdict: 'permit', effective_authority_ref: authorityRef, constraints: narrowed }
    : { profile: 'aps-core-decision-output-v1', verdict: 'deny', effective_authority_ref: null,
        constraints: [`requested_action_outside_narrowed_subset:${requested}`] }
  const refInput = {
    profile: 'aps-decision-ref-v1',
    action_ref: receipt.action_ref,
    authority_state_ref: authorityRef,
    policy_ref: tagged('APS-DECISION-POLICY-V1', policyRef),
    context_ref: tagged('APS-DECISION-CONTEXT-V1', context),
    decision_output_ref: tagged('APS-DECISION-OUTPUT-V1', output),
  }
  report(`${vector} decision_ref recomputes from input.json`, tagged('APS-DECISION-REF-V1', refInput) === receipt.decision_ref)
  report(`${vector} delegation_ref recomputes from input.json`, `liu-chain:sha256:${wantChain}` === receipt.delegation_ref)
}

{
  const record = load('vectors', 'v3-observation', 'record.json')
  const input = load('vectors', 'v3-observation', 'input.json')
  const { signature, ...body } = record
  report('v3-observation signature', ed25519Verify(jcs(body), signature, record.observer_key),
    `observer ${record.observer_key_id}`)
  report('v3-observation status_source is a SET reference',
    record.status_source && record.status_source.kind === 'set' && typeof record.status_source.jti === 'string')
  report('v3-observation SET jti ties back to input.json',
    record.status_source.jti === input.revocation_signal.set_jti)
}

process.exit(failures === 0 ? 0 : 1)
