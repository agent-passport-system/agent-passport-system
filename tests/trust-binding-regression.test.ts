// Copyright (c) 2026 Tymofii Pidlisnyi
// SPDX-License-Identifier: Apache-2.0
// Whose key, which event, how many people. Each case pairs the refusal with
// the genuine artifact that must still be accepted.
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import * as A from '../src/index.js'
import { buildGoldenValid } from './conformance/generate.js'

const k = () => A.generateKeyPair()
const stranger = k(), other = k()

// Made with the published 10.0.0 source. The private keys were not kept.
const RELEASED_ANSWERS = [
  {
    "witnessId": "w0",
    "publicKey": "150779de6c179e1b0e58666d516bb8e8658bfb4cf66a9fe0b56cb9703b041fb4",
    "provider": "p0",
    "modelFamily": "m0",
    "observation": "yes",
    "confidence": 1,
    "signature": "3d41f3ab5b0013b5f4c858152168fb93440202092b13b19b7208ac81734582f5055a54c604e3aa15a9800e39f1bbdeaaf417b22bd93652b490c1269e95df2f0e",
    "timestamp": "2026-12-26T05:38:45.033Z"
  },
  {
    "witnessId": "w1",
    "publicKey": "92af4fb838181ddc9d6de753b1ed722a616d7a055e1144de75199a3db3b0ed29",
    "provider": "p1",
    "modelFamily": "m1",
    "observation": "yes",
    "confidence": 1,
    "signature": "6055a93abba718d5b39d2d8af8ca3bdacfe8c2ccf83d6f0d835d8edf575dd810f136f33af30eee3883ed4fdfedfe8a02141cfb9c08a5341162f289afa6dbfc0a",
    "timestamp": "2026-12-26T05:38:45.035Z"
  },
  {
    "witnessId": "w2",
    "publicKey": "27ae19e62e46ab48408ccc67f6d3e86e51238c9cc09381ad15eb67632d7b44f9",
    "provider": "p2",
    "modelFamily": "m2",
    "observation": "yes",
    "confidence": 1,
    "signature": "d8430650afe8c6d9cb9aa5141ce53536842ec452ce3c6c97b996f05e851af043d1e14ea873cf136efb70c3ebf54358a5aeefdd6b2df93a34fcf08efa01f39b08",
    "timestamp": "2026-12-26T05:38:45.035Z"
  }
]

describe('cross principal data flow', () => {
  const src = k(), dst = k()
  const permit = (sId: string, s: typeof src, dId: string, d: typeof src) => A.countersignPermit(A.createCrossChainPermit({
    sourcePrincipalId: sId, sourcePrincipalPublicKey: s.publicKey, sourceDataClasses: ['*'],
    destPrincipalId: dId, destPrincipalPublicKey: d.publicKey, destAllowedScopes: ['*'], purpose: 'x', sourcePrivateKey: s.privateKey }), d.privateKey)
  const flow = (sId: string, dId: string, p: unknown[], extra: object = {}) => A.checkDataFlow({
    inputTaint: A.mergeTaints(A.createTaintLabel(sId, 'c', 'd')), actionPrincipalId: dId, actionScope: 'email:send', permits: p, ...extra } as never).verdict
  it('permits when both principals signed', () => assert.equal(flow(src.publicKey, dst.publicKey, [permit(src.publicKey, src, dst.publicKey, dst)]), 'permitted'))
  it('blocks a permit naming both principals but signed by other keys', () => assert.equal(flow(src.publicKey, dst.publicKey, [permit(src.publicKey, stranger, dst.publicKey, other)]), 'blocked'))
  it('blocks when only the source key is substituted', () => assert.equal(flow(src.publicKey, dst.publicKey, [permit(src.publicKey, stranger, dst.publicKey, dst)]), 'blocked'))
  it('permits named principals the caller can resolve', () => assert.equal(
    flow('alice', 'bob', [permit('alice', src, 'bob', dst)], { resolvePrincipalKey: (i: string) => ({ alice: src.publicKey, bob: dst.publicKey } as Record<string, string>)[i] }), 'permitted'))
  it('blocks a permit with no principal key, without throwing', () => {
    const p = structuredClone(permit(src.publicKey, src, dst.publicKey, dst)) as { sourceContext: { principalPublicKey?: string } }
    delete p.sourceContext.principalPublicKey
    assert.equal(flow(src.publicKey, dst.publicKey, [p]), 'blocked')
  })
  it('permits a principal key written in capitals', () => {
    const up = { ...src, publicKey: src.publicKey.toUpperCase() }
    assert.equal(flow(up.publicKey, dst.publicKey, [permit(up.publicKey, up, dst.publicKey, dst)]), 'permitted')
    assert.equal(flow('alice', 'bob', [permit('alice', up, 'bob', dst)], { resolvePrincipalKey: (i: string) => ({ alice: src.publicKey, bob: dst.publicKey } as Record<string, string>)[i] }), 'permitted')
  })
  it('blocks named principals the caller cannot resolve', () => assert.equal(flow('alice', 'bob', [permit('alice', src, 'bob', dst)]), 'blocked'))
})

describe('governance approvals', () => {
  const issuer = k(), a1 = k(), a2 = k()
  const art = A.createGovernanceArtifact({ artifactType: 'policy', version: '2', previousVersion: '1', content: 'c',
    issuerPublicKey: issuer.publicKey, issuerPrivateKey: issuer.privateKey, changeType: 'weakening', removals: ['r'] } as never)
  const by = (x: typeof a1) => A.approveArtifact(art, x.privateKey, x.publicKey)
  const load = (ap: unknown[], who?: Record<string, string>, more: object = {}) => A.loadGovernanceArtifact(A.createGovernanceEnvelope(art, ap as never),
    { ...A.DEFAULT_LOAD_POLICY, allowedIssuers: [issuer.publicKey], ...(who ? { approverPrincipals: who } : {}), ...more } as never) as { valid: boolean; approverAuthority?: string }
  const two = { [a1.publicKey]: 'alice', [a2.publicKey]: 'bob' }
  // The earlier format signs an ID and a content hash. Counting it correctly was not enough, because the
  // same approvals fit another change. tests/governance-transition.test.ts covers how approvals count now.
  it('no number of approvals in the earlier format makes a change load', () => {
    for (const ap of [[], [by(a1)], [by(a1), by(a2)], [by(a1), by(a2), by(k())]]) for (const who of [undefined, {}, two]) {
      const r = load(ap, who); assert.equal(r.valid, false); assert.equal(r.approverAuthority, 'not_established')
      const all = A.loadGovernanceArtifact(A.createGovernanceEnvelope(art, ap as never), { ...A.DEFAULT_LOAD_POLICY, requireApprovals: 2 }, null)
      assert.equal(all.approvalsValid, false); assert.ok(all.errors.includes('Requires 2 approvals'))
    }
  })
  it('does not require approvers when the policy needs no approvals', () => {
    const r = load([], undefined, { requireApprovalsForRemoval: 0, requireApprovalsForWeakening: 0 }); assert.equal(r.valid, true); assert.equal(r.approverAuthority, 'not_required')
  })
})

describe('governance kind of change', () => {
  const issuer = k(), a1 = k(), a2 = k()
  const mk = (over: object) => A.createGovernanceArtifact({ artifactType: 'floor', version: '1', content: 'F-001\nF-002',
    issuerPublicKey: issuer.publicKey, issuerPrivateKey: issuer.privateKey, ...over } as never)
  const v1 = mk({})
  const next = (over: object) => mk({ version: '2', previousVersion: '1', previousArtifactId: v1.artifactId, content: 'F-001', ...over })
  const rules = (a: { content: string }) => a.content.split('\n').filter(Boolean)
  const byRules = (p: { content: string }, n: { content: string }) => A.classifyGovernanceChange(rules(p), rules(n))
  const load = (art: ReturnType<typeof mk>, more: object = {}, approvers: Array<typeof a1> = [], prev: typeof v1 | null = v1) =>
    A.loadGovernanceArtifact(A.createGovernanceEnvelope(art, approvers.map(x => A.approveArtifact(art, x.privateKey, x.publicKey))),
      { ...A.DEFAULT_LOAD_POLICY, allowedIssuers: [issuer.publicKey], approverPrincipals: { [a1.publicKey]: 'alice', [a2.publicKey]: 'bob' }, ...more } as never, prev)
  for (const [name, label] of Object.entries({ 'no label': {}, neutral: { changeType: 'neutral' }, strengthening: { changeType: 'strengthening', additions: ['F-009'] },
    initial: { changeType: 'initial' }, 'neutral with the removal listed': { changeType: 'neutral', removals: ['F-002'] }, 'an unknown type': { changeType: 'editorial' } })) {
    it(`refuses a removal labeled as ${name}, with and without a comparison`, () => {
      for (const more of [{}, { classifyChange: byRules }]) {
        const r = load(next(label), more); assert.equal(r.valid, false); assert.equal(r.weakeningApproved, false)
        assert.equal(load(next(label), more, [a1]).valid, false)
        assert.equal(load(next(label), more, [a1, a2]).valid, false)
      }
    })
  }
  it('a listed removal raises the requirement above the comparison, and a failing comparison never loads', () => {
    const more = { requireApprovalsForWeakening: 0, classifyChange: () => ({ changeType: 'strengthening', removals: [] }) }
    assert.equal(load(next({ content: 'F-001\nF-002\nF-003' }), more).valid, true)
    assert.equal(load(next({ content: 'F-001\nF-002\nF-003', removals: ['F-002'] }), more).valid, false)
    assert.equal(load(next({}), { blockWeakeningWithoutApproval: false }).valid, true)
    assert.equal(load(next({}), { blockWeakeningWithoutApproval: false, classifyChange: () => { throw new Error() } }).valid, false)
  })
  it('asks who was in force only when the policy guards removals', () => {
    const env = A.createGovernanceEnvelope(v1), open = { ...A.DEFAULT_LOAD_POLICY, allowedIssuers: [issuer.publicKey], blockWeakeningWithoutApproval: false }
    assert.equal(A.loadGovernanceArtifact(env, open).valid, true)
    assert.equal(A.loadGovernanceArtifact(env, { ...open, blockWeakeningWithoutApproval: true, requireApprovalsForRemoval: 0, requireApprovalsForWeakening: 0 }).valid, true)
    assert.equal(A.loadGovernanceArtifact(env, { ...open, blockWeakeningWithoutApproval: true }).valid, false)
  })
  it('a policy that leaves out a guard gets the documented default', () => {
    for (const name of ['requireApprovalsForRemoval', 'requireApprovalsForWeakening', 'blockWeakeningWithoutApproval']) for (const value of [undefined, null, 'x', NaN]) {
      assert.equal(load(next({}), { [name]: value }).valid, false, `${name} ${value}`)
      assert.equal(load(next({}), { [name]: value, classifyChange: () => ({ changeType: 'weakening', removals: [] }) }).valid, false, `${name} ${value}`)
    }
  })
  it('a requireApprovals that cannot be read asks for approvals', () => {
    for (const requireApprovals of ['x', NaN, -1, 0.5, {}]) assert.equal(load(v1, { requireApprovals }, [], null).valid, false, String(requireApprovals))
    for (const requireApprovals of [undefined, null, 0]) assert.equal(load(v1, { requireApprovals }, [], null).valid, true)
  })
  it('a comparison that answers initial is not usable', () =>
    assert.equal(load(next({}), { classifyChange: () => ({ changeType: 'initial', removals: [] }) }).valid, false))
  it('a removal never needs less than a weakening', () => {
    const more = { requireApprovalsForRemoval: 0, requireApprovalsForWeakening: 1, classifyChange: byRules }
    for (const changeType of ['weakening', 'mixed', 'neutral']) assert.equal(load(next({ changeType }), more).valid, false)
  })
  it('rules already in force are checked and not loaded again at a restart', () => {
    const v2 = next({ content: 'F-001\nF-002\nF-003' }) // needs its predecessor to be judged as a change
    assert.equal(load(v2, {}, [], null).valid, false)
    assert.equal(A.verifyGovernanceArtifact(v2).valid, true)
    const state = A.adoptGovernanceState({ governanceDomain: 'x', artifact: v2, recordedAt: '2026-12-26T00:00:00Z' })
    assert.equal(A.checkGovernanceInForce({ governanceDomain: 'x', state, artifact: v2, now: new Date().toISOString() }).answer, 'in_force')
  })
  it('does not take a missing predecessor for a first load', () => {
    const env = A.createGovernanceEnvelope(v1), policy = { ...A.DEFAULT_LOAD_POLICY, allowedIssuers: [issuer.publicKey] }
    assert.equal(A.loadGovernanceArtifact(env, policy, null).valid, true)
    const r = A.loadGovernanceArtifact(env, policy); assert.equal(r.valid, false); assert.match(r.errors.join(), /pass it, or null/)
    for (const nothing of [undefined, false, 0, '', NaN]) assert.equal(A.loadGovernanceArtifact(env, policy, nothing as never).valid, false, String(nothing))
  })
  it('counts another type, lifecycle, issuer or metadata as a change even when the content is the same', () => {
    const same = { content: v1.content }, other = k()
    assert.equal(load(next(same)).valid, true)
    for (const over of [{ artifactType: 'policy' }, { metadata: { mode: 'off' } },
      { issuerPublicKey: other.publicKey, issuerPrivateKey: other.privateKey }]) {
      const r = load(next({ ...same, ...over }), { allowedIssuers: ['*'] }); assert.equal(r.valid, false); assert.equal(r.changeClassification, 'not_established')
    }
    const { content, signature: _s, ...rest } = { ...next(same), credentialLifecycle: { maxAgeSeconds: 1 } } // the create function has no lifecycle option
    const signed = { ...rest, content, signature: A.sign(A.canonicalize(rest), issuer.privateKey) } as never
    assert.equal(A.verifyGovernanceArtifact(signed).signatureValid, true)
    assert.equal(load(signed).changeClassification, 'not_established')
  })
  it('refuses an unlabeled removal under the default policy', () =>
    assert.equal(A.loadGovernanceArtifact(A.createGovernanceEnvelope(next({}), []), A.DEFAULT_LOAD_POLICY, v1).valid, false))
  it('holds any difference to the removal threshold when nobody compared it', () => {
    const r = load(next({ content: 'F-001\nF-002\nF-003', changeType: 'strengthening' }))
    assert.equal(r.valid, false); assert.equal(r.changeClassification, 'not_established')
  })
  it('accepts an addition the relying party compared', () => {
    const r = load(next({ content: 'F-001\nF-002\nF-003' }), { classifyChange: byRules })
    assert.equal(r.valid, true); assert.equal(r.changeClassification, 'established')
  })
  it('the label can raise the requirement', () =>
    assert.equal(load(next({ content: 'F-001\nF-002\nF-003', changeType: 'weakening' }), { classifyChange: byRules }).valid, false))
  it('refuses when the comparison throws or answers nothing usable', () => {
    for (const classifyChange of [() => { throw new Error('x') }, () => undefined, () => ({ changeType: 'neutral' }), () => ({ changeType: 'fine', removals: [] })]) {
      assert.equal(load(next({}), { classifyChange }, [a1, a2]).valid, false)
    }
  })
  it('refuses a follow-up artifact when the one in force is not supplied', () => {
    const r = load(next({}), {}, [], null); assert.equal(r.valid, false); assert.equal(r.changeClassification, 'not_established')
  })
  it('loads a first artifact and an unchanged one without approvals', () => {
    assert.equal(load(v1, {}, [], null).changeClassification, 'initial'); assert.equal(load(v1, {}, [], null).valid, true)
    const same = load(next({ content: v1.content })); assert.equal(same.valid, true); assert.equal(same.changeClassification, 'unchanged')
  })
  it('a listed removal counts whatever the type says and whatever the comparison found', () =>
    assert.equal(load(next({ content: 'F-001\nF-002\nF-003', changeType: 'strengthening', removals: ['F-009'] }), { classifyChange: byRules }).valid, false))
  it('a new artifact type is a change even when the content is the same', () =>
    assert.equal(load(next({ content: v1.content, artifactType: 'policy' })).changeClassification, 'not_established'))
  it('a new credential lifecycle is a change even when the content is the same', () => {
    const { signature: _s, content, ...rest } = next({ content: v1.content })
    const body = { ...rest, credentialLifecycle: { maxSessionDurationSeconds: 999999 } }
    const art = { ...body, content, signature: A.sign(A.canonicalize(body), issuer.privateKey) } as ReturnType<typeof mk>
    const r = load(art); assert.equal(r.signatureValid, true); assert.equal(r.changeClassification, 'not_established'); assert.equal(r.valid, false)
  })
  it('requires nothing when the policy switches the control off', () =>
    assert.equal(load(next({}), { blockWeakeningWithoutApproval: false }).valid, true))
})

describe('principal endorsement', () => {
  const make = (id: string) => A.createPassport({ agentId: id, agentName: id, ownerAlias: 'o', mission: 'm', capabilities: ['x'],
    runtime: { platform: 'n', models: ['m'], toolsCount: 0, memoryType: 'none' } } as never)
  const agent = make('agent-A')
  const bank = A.createPrincipalIdentity({ displayName: 'Bank' }), fake = A.createPrincipalIdentity({ displayName: 'Bank' })
  const en = (p: typeof bank, id: string, key: string) => A.endorseAgent({ principal: p.principal, principalPrivateKey: p.keyPair.privateKey, agentId: id, agentPublicKey: key, scope: ['*'], relationship: 'operator' } as never)
  const strength = (e: unknown, trusted?: Record<string, string[]>) => A.verifyAgentIdentitySync(agent.signedPassport,
    { resolveDID: true, verifyPrincipal: true, verifyEntity: false, minimumStrength: 'key_only', ...(trusted ? { trustedPrincipals: trusted } : {}) } as never, e as never).strength
  const t = { [bank.principal.principalId]: [bank.keyPair.publicKey] }
  it('accepts a trusted principal endorsing this agent', () => assert.equal(strength(en(bank, 'agent-A', agent.keyPair.publicKey), t), 'principal_endorsed'))
  it('refuses an endorsement with no agent key, without throwing', () => {
    const { agentPublicKey: _k, ...bare } = en(bank, 'agent-A', agent.keyPair.publicKey)
    assert.notEqual(strength(bare, t), 'principal_endorsed')
  })
  it('accepts keys written in capitals', () => assert.equal(
    strength(en(bank, 'agent-A', agent.keyPair.publicKey.toUpperCase()), { [bank.principal.principalId]: [bank.keyPair.publicKey.toUpperCase()] }), 'principal_endorsed'))
  it('refuses an endorsement of another agent', () => assert.notEqual(strength(en(bank, 'agent-B', other.publicKey), t), 'principal_endorsed'))
  it('refuses a principal the gateway does not trust', () => assert.notEqual(strength(en(fake, 'agent-A', agent.keyPair.publicKey), t), 'principal_endorsed'))
  it('refuses a made-up key claiming a trusted principal id', () => {
    const imp = { ...fake, principal: { ...fake.principal, principalId: bank.principal.principalId } }
    assert.notEqual(strength(en(imp, 'agent-A', agent.keyPair.publicKey), t), 'principal_endorsed')
  })
  it('accepts a second known key of a trusted principal', () => {
    const rotated = { ...fake, principal: { ...fake.principal, principalId: bank.principal.principalId } }
    assert.equal(strength(en(rotated, 'agent-A', agent.keyPair.publicKey), { [bank.principal.principalId]: [bank.keyPair.publicKey, fake.keyPair.publicKey] }), 'principal_endorsed')
  })
  it('refuses when no trusted principals are configured', () => assert.notEqual(strength(en(bank, 'agent-A', agent.keyPair.publicKey)), 'principal_endorsed'))
})

describe('witness quorum', () => {
  type Pool = ReturnType<typeof A.createWitnessPool>
  type Key = ReturnType<typeof k>
  const w = [k(), k(), k()]
  const known = Object.fromEntries(w.map((x, i) => [`w${i}`, { publicKey: x.publicKey, provider: `p${i}`, modelFamily: `m${i}` }]))
  const att = (id: string, x: Key, pool?: Pool, p = 'claimed') => A.createAttestation({ witnessId: id, publicKey: x.publicKey, privateKey: x.privateKey,
    provider: p, modelFamily: p, observation: 'yes', confidence: 1, ...(pool ? { pool } : {}) })
  const mk = (context: string, trusted?: object, quorum = 3) => A.createWitnessPool({ context, quorum, ...(trusted ? { trustedWitnesses: trusted } : {}) } as never)
  const upper = (x: Key) => ({ ...x, publicKey: x.publicKey.toUpperCase() })
  it('reaches consensus with three accepted witnesses, using the policy provider', () => {
    let p = mk('Is payment A complete?', known); w.forEach((x, i) => { p = A.addAttestation(p, att(`w${i}`, x, p)) })
    assert.equal(p.status, 'quorum_met'); assert.equal(p.attestations[0].provider, 'p0')
    assert.equal(A.evaluateWitnessConsensus(p).reached, true)
  })
  it('refuses answers given for another question', () => {
    const a = mk('Is payment A complete?', known), b = mk('Is payment B complete?', known)
    const answers = w.map((x, i) => att(`w${i}`, x, a))
    for (const x of answers) assert.throws(() => A.addAttestation(b, x), /not bound to this pool/)
    const r = A.evaluateWitnessConsensus({ ...b, attestations: answers.map((x, i) => ({ ...x, provider: `p${i}`, modelFamily: `m${i}` })) })
    assert.equal(r.reached, false); assert.equal(r.failureReason, 'attestation_not_bound')
  })
  it('refuses answers from an earlier pool asking the same question', () => {
    const a = mk('q', known), b = mk('q', known)
    assert.throws(() => A.addAttestation(b, att('w0', w[0], a)), /not bound to this pool/)
  })
  it('refuses answers relabelled or stripped after signing', () => {
    const a = mk('q', known), b = mk('q', known), x = att('w0', w[0], a)
    const { poolId: _p, context: _c, ...bare } = x
    const { context: _d, ...half } = x
    assert.equal(A.verifyOracleWitnessAttestation(x), true)
    for (const y of [{ ...x, poolId: b.poolId }, bare, half]) assert.equal(A.verifyOracleWitnessAttestation(y), false)
  })
  it('answers signed by the published 10.0.0 still verify, and do not count', () => {
    const old = RELEASED_ANSWERS as Parameters<typeof A.addAttestation>[1][]
    const p = mk('q', Object.fromEntries(old.map(x => [x.witnessId, { publicKey: x.publicKey, provider: x.provider, modelFamily: x.modelFamily }])))
    for (const x of old) { assert.equal(A.verifyOracleWitnessAttestation(x), true); assert.throws(() => A.addAttestation(p, x), /not bound/) }
    const r = A.evaluateWitnessConsensus({ ...p, attestations: old })
    assert.equal(r.reached, false); assert.equal(r.failureReason, 'attestation_not_bound')
  })
  it('counts one key once', () => {
    const e = mk('q'); const p = A.addAttestation(e, att('w0', w[0], e)); assert.throws(() => A.addAttestation(p, att('w1', w[0], e)), /already attested/)
  })
  it('counts one key once when it is listed in two letter cases', () => {
    const twice = { w0: known.w0, w1: { ...known.w1, publicKey: w[0].publicKey.toUpperCase() } }
    const e = mk('q', twice, 2), one = att('w0', w[0], e), two = att('w1', upper(w[0]), e)
    assert.equal(A.verifyOracleWitnessAttestation(two), true)
    assert.throws(() => A.addAttestation(A.addAttestation(e, one), two), /already attested/)
    const p = { ...e, attestations: [{ ...one, provider: 'p0', modelFamily: 'm0' }, { ...two, provider: 'p1', modelFamily: 'm1' }] }
    assert.equal(A.evaluateWitnessConsensus(p).reached, false)
  })
  it('refuses an unknown key under a known witness id', () => {
    const p = mk('q', known); assert.throws(() => A.addAttestation(p, att('w0', stranger, p)), /not accepted/)
  })
  it('does not reach consensus when no witnesses were named', () => {
    let p = mk('q'); w.forEach((x, i) => { p = A.addAttestation(p, att(`w${i}`, x, p, `p${i}`)) })
    const r = A.evaluateWitnessConsensus(p)
    assert.notEqual(p.status, 'quorum_met'); assert.equal(r.reached, false); assert.equal(r.failureReason, 'witness_trust_not_established')
  })
  it('does not trust a pool assembled by hand', () => {
    const e = mk('q', known)
    const by = (keys: Key[]) => ({ ...e, status: 'quorum_met' as const, attestations: keys.map((x, i) => ({ ...att(`w${i}`, x, e), provider: `p${i}`, modelFamily: `m${i}` })) })
    assert.equal(A.evaluateWitnessConsensus(by(w)).reached, true)
    const bare = by(w); delete (bare.attestations[1] as { publicKey?: string }).publicKey
    assert.equal(A.evaluateWitnessConsensus(bare).reached, false)
    const r = A.evaluateWitnessConsensus(by([w[0], stranger, other]))
    assert.equal(r.reached, false); assert.equal(r.failureReason, 'witness_trust_not_established')
  })
})

describe('task unit', () => {
  const op = k(), res = k(), ana = k()
  const role = (r: string) => ({ role: r, description: r, allowedScopes: ['x'], forbiddenScopes: [] })
  const evidence = (taskId: string, x = res, r = 'researcher') => A.submitEvidence({ taskId, submitterPublicKey: x.publicKey, submitterPrivateKey: x.privateKey, role: r,
    claims: [{ dimension: 'd', subject: 's', claim: 'c', quote: 'three words here', sourceUrl: 'https://example.com', confidence: 'high' }], methodology: 'm' })
  const review = (taskId: string, packet: ReturnType<typeof evidence>, x = op) => A.reviewEvidence({ taskId, packet, reviewerPublicKey: x.publicKey, reviewerPrivateKey: x.privateKey,
    verdict: 'approve', score: 90, threshold: 70, rationale: 'r' })
  const deliver = (taskId: string, specId: string, ids: string[], x = ana, r = 'analyst') => A.submitDeliverable({ taskId, specId, submitterPublicKey: x.publicKey,
    submitterPrivateKey: x.privateKey, role: r, content: 'c', evidencePacketIds: ids, citationCount: 1, gapsFlagged: 0 })
  const build = () => {
    const draft = A.createTaskBrief({ title: 't', description: 'd', operatorPublicKey: op.publicKey, operatorPrivateKey: op.privateKey,
      roles: [role('researcher'), role('analyst')], deliverables: [{ name: 'n', description: 'd', format: 'json', producedBy: 'analyst' }], acceptanceCriteria: ['a'] })
    const one = A.assignTask({ brief: draft, role: 'researcher', agentId: 'r', agentPublicKey: res.publicKey, delegationId: 'd1', operatorPrivateKey: op.privateKey })
    const two = A.assignTask({ brief: one.updatedBrief, role: 'analyst', agentId: 'a', agentPublicKey: ana.publicKey, delegationId: 'd2', operatorPrivateKey: op.privateKey })
    const u = A.createTaskUnit(two.updatedBrief), id = u.brief.taskId
    u.assignments.push(A.acceptTask(one.assignment, res.privateKey), A.acceptTask(two.assignment, ana.privateKey))
    const packet = evidence(id), rev = review(id, packet)
    u.evidencePackets.push(packet); u.reviews.push(rev)
    u.handoffs.push(A.handoffEvidence({ taskId: id, packet, review: rev, fromRole: 'researcher', toRole: 'analyst', toAgentPublicKey: ana.publicKey, operatorPrivateKey: op.privateKey }))
    u.deliverables.push(deliver(id, u.brief.deliverables[0].deliverableId, [packet.packetId]))
    u.completion = A.completeTask({ brief: u.brief, unit: u, operatorPublicKey: op.publicKey, operatorPrivateKey: op.privateKey, status: 'completed' })
    return u
  }
  type Unit = ReturnType<typeof build>
  const zero = '00'.repeat(64)
  const refuses = (name: string, change: (u: Unit) => void, expected: RegExp) => it(`refuses ${name}`, () => {
    const u = build(); change(u); const r = A.validateTaskUnit(u)
    assert.equal(r.valid, false); assert.ok(r.errors.some(e => expected.test(e)), r.errors.join(' | '))
  })
  it('accepts a complete unit, also after a JSON round trip', () => {
    const u = build(); assert.deepEqual(A.validateTaskUnit(u), { valid: true, errors: [] })
    assert.deepEqual(A.validateTaskUnit(JSON.parse(JSON.stringify(u))), { valid: true, errors: [] })
  })
  it('accepts an assignment the agent has not accepted yet', () => {
    const u = build(); const { acceptedAt: _t, agentSignature: _s, ...open } = u.assignments[0]; u.assignments[0] = open
    assert.equal(A.validateTaskUnit(u).valid, true)
  })
  it('refuses a review without a threshold, also when the operator signed it', () => {
    const u = build(); const { signature: _s, ...content } = u.reviews[0]
    const open = { ...content, threshold: null }
    u.reviews[0] = { ...open, signature: A.sign(A.canonicalize(open), op.privateKey) } as unknown as Unit['reviews'][0]
    assert.deepEqual(A.verifyReview(u.reviews[0]).errors, [])
    assert.deepEqual(A.validateTaskUnit(u).errors, ['Review 0 threshold is missing or unusable'])
  })
  it('refuses an open assignment without an agent key', () => {
    const brief = A.createTaskBrief({ title: 't', description: 'd', operatorPublicKey: op.publicKey, operatorPrivateKey: op.privateKey, roles: [role('analyst')],
      deliverables: [{ name: 'n', description: 'd', format: 'json', producedBy: 'analyst' }], acceptanceCriteria: ['a'] })
    const { operatorSignature: _o, ...content } = A.assignTask({ brief, role: 'analyst', agentId: 'a', agentPublicKey: ana.publicKey, delegationId: 'd', operatorPrivateKey: op.privateKey }).assignment
    const check = (change: object) => {
      const body = JSON.parse(JSON.stringify({ ...content, ...change }))
      return A.validateTaskUnit({ ...A.createTaskUnit(brief), assignments: [{ ...body, operatorSignature: A.sign(A.canonicalize(body), op.privateKey) }] } as Unit).errors
    }
    assert.deepEqual(check({}), [])
    for (const agentPublicKey of [undefined, null, '', true, {}]) assert.deepEqual(check({ agentPublicKey }), ['Assignment 0 agentPublicKey is missing or unusable'])
  })
  it('refuses a signed record without a required field, or with a role that is not a name', () => {
    const again = (record: object, key: { privateKey: string }, changes: object) => {
      const { signature: _s, ...body } = JSON.parse(JSON.stringify({ ...record, ...changes }))
      return { ...body, signature: A.sign(A.canonicalize(body), key.privateKey) }
    }
    const cases: [string, (u: Unit) => object][] = [
      ['Deliverable 0 content', u => ({ deliverables: [again(u.deliverables[0], ana, { content: undefined })] })],
      ['Completion status', u => ({ completion: again(u.completion!, op, { status: undefined }) })],
      ['Evidence 0 claim 0 claim', u => ({ evidencePackets: [again(u.evidencePackets[0], res, { claims: [{ ...u.evidencePackets[0].claims[0], claim: undefined }] })] })],
      ['Brief role 2 role', u => ({ brief: again(u.brief, op, { roles: [...u.brief.roles, { description: 'd' }] }) })],
      ['Brief role 0 role', u => ({ brief: again(u.brief, op, { roles: [{ ...u.brief.roles[0], role: true }, u.brief.roles[1]] }) })],
    ]
    for (const [name, change] of cases) {
      const u = build()
      assert.deepEqual(A.validateTaskUnit({ ...u, ...change(u) } as Unit).errors, [`${name} is missing or unusable`])
    }
  })
  it('reads null acceptance fields as not accepted yet', () => {
    const u = build(); Object.assign(u.assignments[0], { acceptedAt: null, agentSignature: null })
    assert.equal(A.validateTaskUnit(u).valid, true)
  })
  it('refuses an incomplete unit or record without throwing', () => {
    for (const bad of [undefined, null, {}, { brief: null }] as unknown as Unit[]) assert.equal(A.validateTaskUnit(bad).valid, false)
    for (const list of ['assignments', 'evidencePackets', 'reviews', 'handoffs', 'deliverables'] as const) {
      for (const record of [null, {}]) {
        const u = build(); (u[list] as unknown[])[0] = record
        assert.equal(A.validateTaskUnit(u).valid, false, `${list} ${JSON.stringify(record)}`)
      }
      for (const [field, value] of Object.entries(build()[list][0])) {
        if (value === undefined) continue
        const u = build(); delete (u[list][0] as unknown as Record<string, unknown>)[field]
        assert.equal(A.validateTaskUnit(u).valid, false, `${list}.${field}`)
      }
    }
  })
  refuses('a forged operator signature on an assignment', u => { u.assignments[0].operatorSignature = zero }, /invalid operator signature/)
  refuses('an acceptance the agent did not sign', u => { u.assignments[0].agentSignature = zero }, /invalid agent acceptance/)
  refuses('an acceptance time without a signature', u => { delete u.assignments[0].agentSignature }, /invalid agent acceptance/)
  refuses('an assignment moved to another agent', u => { u.assignments[0].agentPublicKey = stranger.publicKey }, /invalid operator signature/)
  refuses('evidence from an agent nobody assigned', u => { u.evidencePackets.push(evidence(u.brief.taskId, stranger)) }, /submitter is not assigned/)
  refuses('a second packet under a used id', u => { u.evidencePackets.push(u.evidencePackets[0]) }, /used more than once/)
  refuses('a review signed by somebody else', u => { u.reviews.push(review(u.brief.taskId, u.evidencePackets[0], stranger)) }, /not signed by the operator/)
  refuses('a forged handoff', u => { u.handoffs[0].operatorSignature = zero }, /Invalid operator signature on handoff/)
  refuses('a handoff of a packet the review did not cover', u => { const p = evidence(u.brief.taskId); u.evidencePackets.push(p); u.handoffs[0].packetId = p.packetId }, /review is for another packet/)
  refuses('a deliverable from another task', u => { u.deliverables[0] = deliver('task-other', u.brief.deliverables[0].deliverableId, []) }, /Deliverable .*taskId mismatch/)
  refuses('a deliverable the brief did not ask for', u => { u.deliverables[0] = deliver(u.brief.taskId, 'nope', []) }, /not in brief/)
  refuses('a deliverable from an agent nobody assigned', u => { u.deliverables[0] = deliver(u.brief.taskId, u.brief.deliverables[0].deliverableId, [], stranger) }, /submitter is not assigned/)
  refuses('a completion taken from another unit', u => { u.completion = build().completion }, /Completion: taskId mismatch/)
  refuses('a deliverable added after completion', u => { u.deliverables.push(deliver(u.brief.taskId, u.brief.deliverables[0].deliverableId, [])) }, /do not match the deliverables/)
})

describe('receipt context coverage', () => {
  const { receipt } = buildGoldenValid()
  const base: A.ReceiptContext = {
    now: '2026-05-01T12:00:00.000Z', active_delegation_root: receipt.delegation_chain_root, delegation_expires_at: '2027-01-01T00:00:00.000Z',
    revoked_delegation_roots: [], budget_base_units: 10n, action_cost_base_units: 1n, expected_principal_did: receipt.agent_did,
    active_policy_version: 3, evaluated_policy_version: 3, seen_receipt_ids: [], presented_as_claim_type: 'aps:action:v1', execution_attested: true,
  }
  const full = { ...base, trusted_signers: [receipt.signer_did], expected_action: receipt.action }
  const run = (change: object = {}) => A.verifyReceiptContext(receipt, { ...full, ...change } as A.ReceiptContext)

  it('is complete when every check had input and passed', () => {
    assert.deepEqual(run(), { valid: true, coverage: 'complete', checked: [...A.CONTEXT_CHECKS], unresolved: [] })
  })
  it('says signer and action are unresolved for an existing caller, and stays valid', () => {
    const r = A.verifyReceiptContext(receipt, base)
    assert.equal(r.valid, true); assert.equal(r.coverage, 'partial'); assert.deepEqual(r.unresolved, ['signer', 'action'])
  })
  it('refuses a signer the caller does not accept', () => {
    for (const trusted_signers of [[stranger.publicKey], [], null, 'x']) {
      const r = run({ trusted_signers }); assert.equal(r.valid, false); assert.equal(r.reason, 'UNTRUSTED_SIGNER')
      assert.equal(r.coverage, 'partial'); assert.ok(r.unresolved.includes('action')); assert.equal(r.checked.includes('signer'), Array.isArray(trusted_signers))
    }
  })
  it('accepts a trusted signer written in capitals', () => assert.equal(run({ trusted_signers: [receipt.signer_did.toUpperCase()] }).coverage, 'complete'))
  it('refuses a receipt for another action, and one compared with part of an action', () => {
    const [first, ...rest] = Object.keys(receipt.action)
    assert.ok(first !== undefined && rest.length > 0)
    const part = Object.fromEntries(Object.entries(receipt.action).slice(1))
    for (const expected_action of [{ ...receipt.action, [first]: 'other' }, part, {}, null]) assert.equal(run({ expected_action }).reason, 'ACTION_MISMATCH')
  })
  it('counts a budget or policy version only in its documented type', () => {
    for (const bad of [10, '10', -1n, true, NaN]) for (const field of ['budget_base_units', 'action_cost_base_units']) {
      const r = run({ budget_base_units: 100n, [field]: bad }); assert.ok(r.unresolved.includes('budget'), `${field} ${String(bad)}`); assert.equal(r.coverage, 'partial')
    }
    for (const bad of [3n, '3', 3.5, Infinity, true]) for (const field of ['active_policy_version', 'evaluated_policy_version']) {
      const r = run({ [field]: bad }); assert.ok(r.unresolved.includes('policy_version'), `${field} ${String(bad)}`); assert.equal(r.coverage, 'partial')
    }
    assert.equal(run({ budget_base_units: 0n, action_cost_base_units: 0n, active_policy_version: 0, evaluated_policy_version: 0 }).coverage, 'complete')
  })
  it('does not list a comparison as checked when a number is missing', () => {
    for (const field of ['budget_base_units', 'action_cost_base_units']) assert.deepEqual(run({ [field]: undefined }).unresolved, ['budget'])
    for (const field of ['active_policy_version', 'evaluated_policy_version']) assert.deepEqual(run({ [field]: NaN }).unresolved, ['policy_version'])
  })
  it('reads each input once, when its check runs', () => {
    let reads = 0
    const twice = Object.defineProperty({ ...full }, 'action_cost_base_units', { get: () => (reads++ === 0 ? undefined : 1n) }) as A.ReceiptContext
    const r = A.verifyReceiptContext(receipt, twice); assert.equal(reads, 1); assert.deepEqual(r.unresolved, ['budget'])
    const late = Object.defineProperty({ ...full, presented_as_claim_type: 'other' }, 'budget_base_units', { get: () => { throw new Error('read') } }) as unknown as A.ReceiptContext
    assert.equal(A.verifyReceiptContext(receipt, late).reason, 'WRONG_CLAIM')
  })
  it('inspecting a list does not change the verdict or trust its methods', () => {
    let reads = 0
    const list = Object.defineProperty([], 0, { enumerable: true, get: () => (reads++ === 0 ? receipt.receipt_id : 'other') })
    assert.equal(run({ seen_receipt_ids: list }).reason, 'REPLAYED')
    assert.equal(run({ seen_receipt_ids: Object.assign([], { every: null }) }).coverage, 'complete')
    assert.deepEqual(run({ seen_receipt_ids: Object.assign([null], { every: () => true }) }).unresolved, ['replay'])
  })
  it('does not list expiry as checked without a readable expiry', () => {
    for (const delegation_expires_at of [undefined, 'soon']) {
      const r = run({ delegation_expires_at }); assert.equal(r.reason, 'INVALID_TIMESTAMP'); assert.ok(r.unresolved.includes('expiry'))
    }
  })
  it('is never complete when a list or flag has the wrong type', () => {
    for (const [field, value, check] of [['revoked_delegation_roots', 'x', 'revocation'], ['revoked_delegation_roots', [null], 'revocation'], ['seen_receipt_ids', 'x', 'replay'],
      ['execution_attested', 'false', 'execution'], ['execution_attested', {}, 'execution']] as const) {
      const r = run({ [field]: value }); assert.equal(r.coverage, 'partial', field); assert.deepEqual(r.unresolved, [check])
    }
  })
  it('does not list a principal or root as checked when the receipt and the caller both lack it', () => {
    const key = k(), { receipt_id: _i, signature: _s, signer_did: _d, claim_type: _c, ...body } = receipt
    for (const [own, asked, check] of [['agent_did', 'expected_principal_did', 'principal'], ['delegation_chain_root', 'active_delegation_root', 'delegation_root']] as const) {
      const bare = A.createActionReceipt({ ...body, [own]: null } as unknown as Parameters<typeof A.createActionReceipt>[0], key.privateKey)
      const r = A.verifyReceiptContext(bare, { ...full, trusted_signers: [key.publicKey], [asked]: null } as unknown as A.ReceiptContext)
      assert.equal(r.valid, true); assert.equal(r.coverage, 'partial'); assert.deepEqual(r.unresolved, [check])
    }
  })
  it('lists the checks after a failure as unresolved', () => {
    const r = run({ expected_principal_did: 'did:other' })
    assert.deepEqual(r.checked, ['integrity', 'claim_type', 'principal']); assert.equal(r.unresolved.length, A.CONTEXT_CHECKS.length - 3)
  })
  it('verifyOffline keeps its verdicts and carries the coverage', () => {
    const none = A.verifyOffline(receipt)
    assert.equal(none.verdict, 'accept'); assert.equal(none.contextCoverage, 'not_run'); assert.deepEqual(none.unresolvedChecks, A.CONTEXT_CHECKS.slice(1))
    const partial = A.verifyOffline(receipt, { context: base })
    assert.equal(partial.verdict, 'accept'); assert.equal(partial.contextCoverage, 'partial'); assert.deepEqual(partial.unresolvedChecks, ['signer', 'action'])
    assert.equal(A.verifyOffline(receipt, { context: full }).contextCoverage, 'complete')
    assert.equal(A.verifyOffline({ ...receipt, signature: zero64 }).contextCoverage, 'not_run')
  })
})
const zero64 = '00'.repeat(64)
