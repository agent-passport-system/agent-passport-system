// Copyright (c) 2026 Tymofii Pidlisnyi
// SPDX-License-Identifier: Apache-2.0
// Governance transition approval, contract version 1.
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  generateKeyPair, publicKeyFromPrivate, sign, canonicalize, hashContent, createGovernanceArtifact, approveArtifact,
  authorizeGovernanceTransition, approveGovernanceTransition, checkGovernanceInForce, adoptGovernanceState,
  checkHistoricalGovernanceApprovals, governanceArtifactDigest, governancePolicyDigest, governanceApprovalSignContent,
} from '../src/index.js'
import { applyChange, rulesInForce, type Store } from '../fixtures/governance-transition/example.js'
import type {
  CurrentGovernance, GovernanceArtifact, GovernanceState, GovernanceTransitionApproval, GovernanceTransitionPolicy, GovernanceTransitionResult,
} from '../src/index.js'

const NOW = '2026-12-26T12:00:00.000Z', LATER = '2026-12-26T18:00:00.000Z'
const issuer = generateKeyPair(), alice = generateKeyPair(), alice2 = generateKeyPair(), bob = generateKeyPair(), carol = generateKeyPair(), stranger = generateKeyPair()

type Over = Record<string, unknown>
/** An artifact signed with the published format, with any member replaced or added before signing. */
function artifact(over: Over = {}, key = issuer): GovernanceArtifact {
  const content = (over.content as string) ?? 'F1 F2 F3'
  const body: Over = {
    artifactId: 'gov_1', artifactType: 'floor', version: '1.0', previousVersion: null, previousArtifactId: null, content,
    contentHash: hashContent(content), issuer: key.publicKey, effectiveFrom: '2026-12-01T00:00:00.000Z', expiresAt: null, breaking: false,
    supersedes: null, rollbackAllowed: true, changeType: 'initial', additions: [], modifications: [], removals: [], metadata: {},
    createdAt: '2026-12-01T00:00:00.000Z', ...over,
  }
  const { content: _c, ...signable } = body
  return { ...body, signature: sign(canonicalize(signable), key.privateKey) } as unknown as GovernanceArtifact
}
const first = artifact()
const next = (over: Over = {}, key = issuer) => artifact({ artifactId: 'gov_2', version: '2.0', previousVersion: '1.0', previousArtifactId: 'gov_1', content: 'F1 F2 F3 F4', changeType: 'strengthening', additions: ['F4'], ...over }, key)

const policy = (over: Partial<GovernanceTransitionPolicy> = {}): GovernanceTransitionPolicy => ({
  governanceDomain: 'example/prod', revision: 'r1', issuers: { [issuer.publicKey]: 'iris' },
  approvers: { [alice.publicKey]: 'alice', [alice2.publicKey]: 'alice', [bob.publicKey]: 'bob', [carol.publicKey]: 'carol' },
  approvalsForRemoval: 2, approvalsForWeakening: 1, approvalsForOther: 0, maxApprovalSeconds: 7 * 86400,
  establishment: { approvals: 1 }, issuerMayApprove: false, comparison: { id: 'words', version: '1' }, ...over,
})
const words = (a: GovernanceArtifact, b: GovernanceArtifact) => {
  const gone = a.content.split(' ').filter(w => !b.content.split(' ').includes(w))
  return { changeType: gone.length ? 'weakening' as const : 'strengthening' as const, removals: gone }
}
const state = (a: GovernanceArtifact = first, over: Partial<GovernanceState> = {}): GovernanceState =>
  ({ governanceDomain: 'example/prod', sequence: 1, digest: governanceArtifactDigest(a), origin: 'established', adoption: null, ...over })
const at = (a: GovernanceArtifact = first, over: Partial<GovernanceState> = {}): CurrentGovernance => ({ established: true, state: state(a, over), artifact: a })
const NONE: CurrentGovernance = { established: false }

const who = (k: { publicKey: string; privateKey: string }, principalId: string) => ({ ...k, principalId })
const approve = (proposed: GovernanceArtifact, by = who(alice, 'alice'), over: Partial<Parameters<typeof approveGovernanceTransition>[0]> = {}) =>
  approveGovernanceTransition({ current: at(), proposed, policy: policy(), approver: by, approvedAt: '2026-12-26T11:00:00Z', expiresAt: LATER, ...over })
/** An approval with any member changed and signed again by its own key: only the contract can refuse it. */
const resign = (a: GovernanceTransitionApproval, key: { privateKey: string }, change: (b: any) => void) => {
  const b = structuredClone(a) as any; change(b)
  return { ...b, signature: sign(governanceApprovalSignContent(b), key.privateKey) } as GovernanceTransitionApproval
}
const ask = (over: Partial<Parameters<typeof authorizeGovernanceTransition>[0]> = {}) =>
  authorizeGovernanceTransition({ current: at(), proposed: next(), approvals: [], policy: policy(), now: NOW, classifyChange: words, ...over })
const answer = (r: GovernanceTransitionResult) => [r.decision, ...r.reasons, ...r.rejected.map(x => x.reason)].join(' ')

const weaker = next({ content: 'F1 F2', changeType: 'strengthening', additions: [] }) // a removal the issuer calls strengthening
const both = [approve(weaker), approve(weaker, who(bob, 'bob'))]
const removal = (over: Partial<Parameters<typeof authorizeGovernanceTransition>[0]> = {}) => ask({ proposed: weaker, approvals: both, ...over })

describe('authorizing a transition', () => {
  it('authorizes a strengthening that needs no approvals and proposes the next state', () => {
    const r = ask()
    assert.equal(answer(r), 'authorized')
    assert.deepEqual(r.proposedState, { governanceDomain: 'example/prod', sequence: 2, digest: governanceArtifactDigest(next()), origin: 'transition', adoption: null })
    assert.deepEqual(r.checks, { artifact: 'passed', issuer: 'passed', predecessor: 'passed', dates: 'passed', approvals: 'passed' })
    assert.equal(r.validUntil, null)
    assert.equal('valid' in r, false)
  })
  it('holds a removal to the removal threshold whatever the issuer calls it', () => {
    assert.equal(answer(removal({ approvals: [] })), 'refused NOT_ENOUGH_APPROVALS')
    assert.equal(answer(removal({ approvals: [both[0]] })), 'refused NOT_ENOUGH_APPROVALS')
    const r = removal()
    assert.equal(answer(r), 'authorized')
    assert.deepEqual(r.requirement, { approvals: 2, kind: 'removal', compared: true, comparison: { id: 'words', version: '1' }, comparisonAnswer: { changeType: 'weakening', removals: ['F3'] }, raisedByIssuerLabel: false })
    assert.deepEqual(r.counted.map(c => c.principalId), ['alice', 'bob'])
  })
  it('treats every change as a removal without a comparison', () => {
    const p = policy({ comparison: null }), proposed = next()
    const r = ask({ policy: p, classifyChange: undefined, proposed })
    assert.equal(answer(r), 'refused NOT_ENOUGH_APPROVALS')
    assert.equal(r.requirement?.kind, 'removal'); assert.equal(r.requirement?.compared, false)
  })
  it('lets the issuer label raise the requirement and never lower it', () => {
    const labelled = next({ removals: ['F9'] }), breaking = next({ breaking: true }), unknown = next({ changeType: 'cosmetic' })
    assert.deepEqual([labelled, breaking, unknown].map(p => ask({ proposed: p }).requirement).map(q => [q?.kind, q?.raisedByIssuerLabel]),
      [['removal', true], ['weakening', true], ['removal', true]])
  })
  it('holds members it does not know to the removal threshold and names them', () => {
    const proposed = next({ onlyOnWeekends: true })
    const r = ask({ proposed })
    assert.equal(answer(r), 'refused NOT_ENOUGH_APPROVALS')
    assert.deepEqual(r.uninterpretedMembers, ['onlyOnWeekends'])
    assert.equal(answer(ask({ proposed, approvals: [approve(proposed), approve(proposed, who(bob, 'bob'))] })), 'authorized')
  })
  it('holds the removal of a member it does not know to the removal threshold', () => {
    const before = artifact({ killSwitch: true }), current = at(before)
    for (const proposed of [next(), next({ killSwitch: false }), next({ killSwitch: true })]) {
      const r = ask({ current, proposed })
      assert.equal(answer(r), 'refused NOT_ENOUGH_APPROVALS'); assert.deepEqual(r.uninterpretedMembers, ['killSwitch'])
    }
  })
  it('gives a time it can write when an expiry lies past the year 9999', () => {
    const r = ask({ proposed: next({ expiresAt: '9999-12-31T23:59:59-01:00' }) })
    assert.equal(r.decision, 'authorized'); assert.equal(r.validUntil, '9999-12-31T23:59:59.999Z')
  })
  it('reports how long the answer holds', () => {
    const short = approve(weaker, who(bob, 'bob'), { expiresAt: '2026-12-26T13:00:00Z' }), long = approve(weaker, who(carol, 'carol'))
    assert.equal(removal({ approvals: [both[0], short] }).validUntil, '2026-12-26T13:00:00.000Z')
    assert.equal(removal({ approvals: [both[0], short, long] }).validUntil, LATER) // two others remain open
    assert.equal(ask({ proposed: next({ expiresAt: '2026-12-26T12:30:00Z' }) }).validUntil, '2026-12-26T12:30:00.000Z')
  })
})

describe('an approval works for one transition', () => {
  const same = (over: Over) => next({ content: 'F1 F2', changeType: 'strengthening', additions: [], ...over })
  const variants: Record<string, GovernanceArtifact> = {
    'another type': same({ artifactType: 'policy' }), 'another version': same({ version: '2.1' }), 'an earlier start': same({ effectiveFrom: '2026-11-01T00:00:00.000Z' }),
    'a later end': same({ expiresAt: '2030-01-01T00:00:00.000Z' }), 'other metadata': same({ metadata: { mode: 'off' } }),
    'a lifecycle': same({ credentialLifecycle: { maxAgeSeconds: 1 } }), 'another breaking flag': same({ breaking: true }),
    'a rollback flag': same({ rollbackAllowed: false }), 'an unknown member': same({ note: 'x' }), 'another label': same({ changeType: 'neutral' }),
    'another issuer': next({ content: 'F1 F2', additions: [] }, stranger),
  }
  for (const [name, proposed] of Object.entries(variants)) {
    it(`does not carry over to ${name}`, () => {
      const p = policy({ issuers: { [issuer.publicKey]: 'iris', [stranger.publicKey]: 'sam' } })
      const approvals = [approve(weaker, undefined, { policy: p }), approve(weaker, who(bob, 'bob'), { policy: p })]
      assert.equal(answer(ask({ proposed: weaker, approvals, policy: p })), 'authorized')
      assert.equal(answer(ask({ proposed, approvals, policy: p })), 'refused NOT_ENOUGH_APPROVALS ANOTHER_ARTIFACT ANOTHER_ARTIFACT')
    })
  }
  it('does not carry over to another predecessor, sequence, system or policy', () => {
    const other = artifact({ content: 'F1 F2 F3 F5' }) // same ID and version, other rules in force
    assert.match(answer(removal({ current: at(other) })), /ANOTHER_STARTING_STATE/)
    assert.match(answer(removal({ current: at(first, { sequence: 5, origin: 'transition' }) })), /ANOTHER_STARTING_STATE/)
    const elsewhere = policy({ governanceDomain: 'example/test' })
    assert.match(answer(removal({ policy: elsewhere, current: at(first, { governanceDomain: 'example/test' }) })), /ANOTHER_DOMAIN/)
    for (const p of [policy({ revision: 'r2' }), policy({ approvalsForOther: 1 }), policy({ comparison: { id: 'words', version: '2' } })]) {
      assert.match(answer(removal({ policy: p })), /ANOTHER_POLICY/)
    }
    assert.match(answer(ask({ current: NONE, proposed: first, approvals: [approve(first, undefined, { current: at(weaker, { sequence: 1 }) })] })), /ANOTHER_STARTING_STATE/)
  })
  it('does not work again after the state moved on, including back to the same rules', () => {
    const r = removal()
    const moved: CurrentGovernance = { established: true, state: r.proposedState!, artifact: weaker }
    assert.equal(answer(removal({ current: moved })), 'refused NO_CHANGE ANOTHER_STARTING_STATE ANOTHER_STARTING_STATE')
    assert.match(answer(removal({ current: at(first, { sequence: 3, origin: 'transition' }) })), /ANOTHER_STARTING_STATE/)
  })
})

describe('which approvals count', () => {
  const one = (a: unknown, p = policy()) => removal({ approvals: [both[1], a as GovernanceTransitionApproval], policy: p }).rejected[0]?.reason
  it('refuses each broken approval for its own reason', () => {
    const a = both[0]
    assert.equal(one(null), 'NOT_USABLE')
    assert.equal(one({ ...a, note: 1 }), 'NOT_USABLE')
    assert.equal(one({ ...a, domain: 'aps:governance-approval:v2' }), 'UNSUPPORTED_CONTRACT')
    for (const domain of ['', null, 1, ['aps:governance-approval:v1'], 'APS:governance-approval:v1']) assert.equal(one(resign(a, alice, b => { b.domain = domain })), 'UNSUPPORTED_CONTRACT', String(domain))
    assert.equal(one({ ...a, signature: both[1].signature }), 'SIGNATURE_INVALID')
    assert.equal(one({ ...a, expiresAt: '2026-12-27T00:00:00Z' }), 'SIGNATURE_INVALID')
    assert.equal(one(resign(a, stranger, b => { b.approver.publicKey = stranger.publicKey })), 'APPROVER_NOT_AUTHORIZED')
    assert.equal(one(resign(a, alice, b => { b.approver.principalId = 'carol' })), 'PRINCIPAL_MISMATCH')
    assert.equal(one(resign(a, alice, b => { b.approver.publicKey = alice.publicKey.toUpperCase() })), 'NOT_USABLE')
    assert.equal(one(resign(a, alice, b => { b.approvedAt = '2026-12-26T12:00:01Z' })), 'WINDOW_NOT_OPEN')
    assert.equal(one(resign(a, alice, b => { b.expiresAt = NOW })), 'WINDOW_EXPIRED')
    assert.equal(one(resign(a, alice, b => { b.approvedAt = '2026-12-01T00:00:00Z' })), 'WINDOW_TOO_LONG')
    assert.equal(one(resign(a, alice, b => { b.expiresAt = 'soon' })), 'NOT_USABLE')
    assert.equal(one(resign(a, alice, b => { b.expiresAt = b.approvedAt })), 'NOT_USABLE')
    assert.equal(one(resign(a, alice, b => { b.transition.to.sequence = 3 })), 'ANOTHER_ARTIFACT')
    // The approver signed a revision that disagrees with the policy digest beside it.
    assert.equal(one(resign(a, alice, b => { b.policy.revision = 'r0' })), 'ANOTHER_POLICY')
    assert.equal(one(resign(a, alice, b => { b.policy.digest = governancePolicyDigest(policy({ revision: 'r0' })) })), 'ANOTHER_POLICY')
  })
  it('gives a reason for every approval, and one that cannot be read does not hide the others', () => {
    let deep: unknown = 1; for (let i = 0; i < 70; i++) deep = [deep]
    const accessor = Object.defineProperty({ ...both[0] }, 'domain', { enumerable: true, get: () => 'aps:governance-approval:v1' })
    for (const bad of [deep, undefined, new Date(0), accessor, 5]) {
      const r = removal({ approvals: [both[0], bad as never, both[1]] })
      assert.equal(r.decision, 'authorized'); assert.deepEqual(r.rejected, [{ index: 1, reason: 'NOT_USABLE' }])
    }
  })
  it('does not run an accessor in the list, and names malformed text as not usable', () => {
    let calls = 0
    const list = [both[0]]; Object.defineProperty(list, 1, { enumerable: true, get: () => { calls++; return both[1] } })
    assert.equal(answer(removal({ approvals: list })), 'refused NOT_ENOUGH_APPROVALS NOT_USABLE'); assert.equal(calls, 0)
    assert.equal(one({ ...both[0], approver: { ...both[0].approver, principalId: 'a\uD800' } }), 'NOT_USABLE')
  })
  it('counts one principal once, however many keys or copies', () => {
    const second = approve(weaker, who(alice2, 'alice'))
    const r = removal({ approvals: [both[0], both[0], second] })
    assert.equal(answer(r), 'refused NOT_ENOUGH_APPROVALS PRINCIPAL_ALREADY_COUNTED PRINCIPAL_ALREADY_COUNTED')
    assert.equal(r.counted.length, 1)
    // The longest window counts, in whatever order they arrive.
    const short = approve(weaker, who(alice2, 'alice'), { expiresAt: '2026-12-26T13:00:00Z' })
    for (const approvals of [[short, both[0], both[1]], [both[0], short, both[1]]]) assert.equal(removal({ approvals }).validUntil, LATER)
  })
  it('does not count the issuer unless the policy says so, and reports when it does', () => {
    const on = (issuerMayApprove: boolean) => {
      const p = policy({ issuerMayApprove, issuers: { [issuer.publicKey]: 'bob' } })
      return ask({ policy: p, proposed: weaker, approvals: [approve(weaker, undefined, { policy: p }), approve(weaker, who(bob, 'bob'), { policy: p })] })
    }
    assert.equal(answer(on(false)), 'refused NOT_ENOUGH_APPROVALS ISSUER_IS_APPROVER')
    assert.equal(answer(on(true)), 'authorized')
    assert.deepEqual(on(true).exceptions, ['ISSUER_APPROVAL_COUNTED'])
  })
  it('never counts an approval in the earlier format', () => {
    const old = [alice, bob].map(k => approveArtifact(weaker, k.privateKey, k.publicKey))
    assert.equal(answer(removal({ approvals: old as never })), 'refused NOT_ENOUGH_APPROVALS NOT_USABLE NOT_USABLE')
  })
})

describe('first establishment and adoption', () => {
  it('needs an explicit statement that nothing is in force', () => {
    assert.equal(answer(ask({ current: undefined as never, proposed: first })), 'indeterminate STATE_NOT_SUPPLIED')
    assert.equal(answer(ask({ current: {} as never, proposed: first })), 'indeterminate STATE_NOT_USABLE')
  })
  it('takes the pinned artifact, or approvals', () => {
    const pinned = policy({ establishment: { artifactDigest: governanceArtifactDigest(first) } })
    const r = ask({ current: NONE, proposed: first, policy: pinned })
    assert.equal(answer(r), 'authorized'); assert.equal(r.proposedState?.origin, 'established'); assert.equal(r.proposedState?.sequence, 1)
    assert.equal(answer(ask({ current: NONE, proposed: artifact({ content: 'F1' }), policy: pinned })), 'refused ESTABLISHMENT_NOT_PINNED')
    assert.equal(answer(ask({ current: NONE, proposed: first })), 'refused NOT_ENOUGH_APPROVALS')
    assert.equal(answer(ask({ current: NONE, proposed: first, approvals: [approve(first, undefined, { current: NONE })] })), 'authorized')
    assert.match(answer(ask({ current: NONE, proposed: next() })), /PREDECESSOR_MISMATCH/)
  })
  it('is not a way around the rules of an established system', () => {
    // The artifact claims to be a first one, is pinned, and carries approvals for a first establishment.
    const reset = artifact({ artifactId: 'gov_9', content: 'F1' }), p = policy({ establishment: { artifactDigest: governanceArtifactDigest(reset) } })
    const approvals = [who(alice, 'alice'), who(bob, 'bob')].map(by => approve(reset, by, { current: NONE, policy: p }))
    assert.equal(ask({ current: NONE, proposed: reset, approvals, policy: p }).decision, 'authorized')
    assert.equal(answer(ask({ proposed: reset, approvals, policy: p })), 'refused PREDECESSOR_MISMATCH NOT_ENOUGH_APPROVALS ANOTHER_STARTING_STATE ANOTHER_STARTING_STATE')
    // With the right predecessor it is a removal like any other: the pin does not apply.
    const linked = next({ content: 'F1', changeType: 'initial', additions: [] }), q = policy({ establishment: { artifactDigest: governanceArtifactDigest(linked) } })
    assert.equal(answer(ask({ proposed: linked, policy: q })), 'refused NOT_ENOUGH_APPROVALS')
    // A state that is damaged, missing or from another system does not become a first establishment.
    for (const current of [undefined, null, {}, { established: true }, { established: 'false' }, { established: false, state: state() }, { established: true, state: null, artifact: first }]) {
      assert.equal(ask({ current: current as never, proposed: reset, approvals, policy: p }).decision, 'indeterminate')
    }
  })
  it('adopts only what its issuer signed and what can be in force', () => {
    const adopt = (a: unknown) => () => adoptGovernanceState({ governanceDomain: 'example/prod', artifact: a as GovernanceArtifact, recordedAt: NOW })
    assert.equal(adopt(first)().origin, 'adopted')
    assert.throws(adopt({ ...first, signature: '00' }), /signature/)
    assert.throws(() => adoptGovernanceState({ governanceDomain: 'a\uD800', artifact: first, recordedAt: NOW }), /domain/)
    assert.throws(adopt({ ...first, metadata: { mode: 'off' } }), /signature/)
    assert.throws(adopt(artifact({ effectiveFrom: '2026-01-01' })), /not a usable/)
  })
  it('keeps the adoption mark on every later state', () => {
    const adopted = adoptGovernanceState({ governanceDomain: 'example/prod', artifact: first, recordedAt: '2026-12-20T00:00:00Z' })
    assert.equal(adopted.origin, 'adopted')
    const r = ask({ current: { established: true, state: adopted, artifact: first } })
    assert.deepEqual([r.decision, r.proposedState?.origin, r.proposedState?.adoption], ['authorized', 'transition', { sequence: 1, recordedAt: '2026-12-20T00:00:00Z' }])
    assert.deepEqual(checkGovernanceInForce({ governanceDomain: 'example/prod', state: r.proposedState!, artifact: next(), now: NOW }).adoption, adopted.adoption)
  })
})

describe('the proposed artifact', () => {
  it('refuses each defect for its own reason', () => {
    const c = (proposed: unknown) => answer(ask({ proposed: proposed as GovernanceArtifact }))
    assert.equal(c(undefined), 'refused ARTIFACT_NOT_USABLE')
    assert.equal(c({ ...next(), additions: [1] }), 'refused ARTIFACT_NOT_USABLE')
    assert.equal(c(next({ credentialLifecycle: 'never expires' })), 'refused ARTIFACT_NOT_USABLE')
    assert.equal(c(Object.defineProperty({ ...next() }, 'hidden', { value: 1 })), 'refused ARTIFACT_NOT_USABLE')
    assert.equal(c({ ...next(), metadata: { 'k\uD800': 1 } }), 'refused ARTIFACT_NOT_USABLE')
    assert.equal(c(next({ content: 'a\uD800' })), 'refused ARTIFACT_NOT_USABLE')
    assert.equal(c({ ...next(), content: 'F1' }), 'refused CONTENT_HASH_MISMATCH')
    assert.equal(c({ ...next(), version: '3' }), 'refused ISSUER_SIGNATURE_INVALID')
    assert.equal(c(next({}, stranger)), 'refused ISSUER_NOT_ACCEPTED')
    assert.equal(c(next({ previousArtifactId: 'gov_0' })), 'refused PREDECESSOR_MISMATCH')
    assert.equal(c(next({ previousVersion: null })), 'refused PREDECESSOR_MISMATCH')
    assert.equal(c(next({ effectiveFrom: '2026-12-26T12:00:00.001Z' })), 'refused NOT_YET_EFFECTIVE')
    for (const over of [{ effectiveFrom: 'tomorrow' }, { effectiveFrom: '2026-01-01' }, { expiresAt: 'never' }, { createdAt: 'x' }]) assert.equal(c(next(over)), 'refused ARTIFACT_NOT_USABLE')
    assert.equal(c(next({ expiresAt: NOW })), 'refused ARTIFACT_EXPIRED')
  })
  it('reads its input once, so a getter or a changing object is refused or frozen', () => {
    let n = 0
    const shifty = { ...weaker } as Over
    Object.defineProperty(shifty, 'content', { enumerable: true, get: () => (n++ ? 'F1 F2' : 'F1 F2 F3 F4') })
    assert.equal(answer(ask({ proposed: shifty as never })), 'refused ARTIFACT_NOT_USABLE')
    assert.equal(answer(ask({ classifyChange: (_a, b) => { (b as any).added = 1; return { changeType: 'neutral', removals: [] } } })), 'refused COMPARISON_FAILED NOT_ENOUGH_APPROVALS')
    let seen: unknown // -0 and 0 have one digest, so the comparison has to see one value
    ask({ proposed: next({ metadata: { n: -0 } }), classifyChange: (_a, b) => { seen = b.metadata.n; return { changeType: 'neutral', removals: [] } } })
    assert.equal(Object.is(seen, 0), true)
    assert.equal(answer(ask({ classifyChange: (_a, b) => { (b as any).content = ''; return { changeType: 'neutral', removals: [] } } })), 'refused COMPARISON_FAILED NOT_ENOUGH_APPROVALS')
  })
  it('an artifact at the depth limit stays usable as the rules in force', () => {
    const nested = (levels: number) => { let v: unknown = 1; for (let i = 0; i < levels; i++) v = { v }; return next({ metadata: v as Over }) }
    const deepest = nested(63), current = at(deepest, { sequence: 2, origin: 'transition' })
    assert.equal(ask({ proposed: deepest }).decision, 'authorized')
    assert.equal(answer(ask({ proposed: nested(64) })), 'refused ARTIFACT_NOT_USABLE')
    assert.equal(ask({ current, proposed: next({ artifactId: 'gov_3', version: '3', previousVersion: '2.0', previousArtifactId: 'gov_2' }) }).decision, 'authorized')
  })
  it('gives a member that is null and a member that is missing different digests', () => {
    const plain = next(), added = { ...plain, note: null } as unknown as GovernanceArtifact // the issuer signature covers neither
    assert.notEqual(governanceArtifactDigest(plain), governanceArtifactDigest(added))
    assert.equal(answer(ask({ proposed: added })), 'refused NOT_ENOUGH_APPROVALS')
  })
})

describe('what the relying party leaves out is never an authorization', () => {
  it('is indeterminate', () => {
    assert.equal(answer(ask({ now: undefined as never })), 'indeterminate TIME_NOT_SUPPLIED')
    for (const now of ['2026-12-26', '0000-01-01T00:00:00+01:00', '9999-12-31T23:59:59-01:00']) assert.equal(answer(ask({ now, proposed: next({ effectiveFrom: '0000-01-01T00:00:00+02:00' }) })), 'indeterminate TIME_NOT_SUPPLIED')
    assert.equal(answer(ask({ classifyChange: undefined })), 'indeterminate COMPARISON_NOT_SUPPLIED')
    assert.equal(answer(ask({ policy: policy({ comparison: null }) })), 'indeterminate COMPARISON_NOT_DECLARED')
    const revoked = Proxy.revocable([], {}); revoked.revoke()
    const noLength = new Proxy([], { get: () => { throw new Error() }, getOwnPropertyDescriptor: () => { throw new Error() } })
    for (const approvals of [undefined, null, {}, 'x', revoked.proxy, noLength]) assert.equal(answer(ask({ approvals: approvals as never })), 'indeterminate APPROVALS_NOT_SUPPLIED')
    assert.equal(answer(ask({ current: at(first, { governanceDomain: 'x' }) })), 'indeterminate STATE_OF_ANOTHER_DOMAIN')
    assert.equal(answer(ask({ current: { established: true, state: state(), artifact: weaker } })), 'indeterminate STATE_ARTIFACT_MISMATCH')
    assert.equal(answer(authorizeGovernanceTransition(undefined as never)), 'indeterminate STATE_NOT_SUPPLIED')
  })
  it('refuses to use a policy it cannot read in full', () => {
    const bad: Array<Partial<Record<keyof GovernanceTransitionPolicy | 'requireQuorum', unknown>>> = [
      { requireQuorum: 3 }, { approvalsForRemoval: 0 }, { approvalsForWeakening: 3 }, { approvalsForOther: 2 }, { approvalsForRemoval: '2' }, { maxApprovalSeconds: 0 },
      { issuers: { '*': 'anyone' } }, { approvers: { [alice.publicKey.toUpperCase()]: 'alice' } }, { approvers: { [issuer.publicKey]: 'other' } }, { approvers: { [alice.publicKey]: '' } },
      { establishment: { approvals: 0 } }, { establishment: { approvals: 1, artifactDigest: 'x' } }, { issuerMayApprove: undefined }, { issuerMayApprove: 'no' }, { approvalsForRemoval: 0, approvalsForWeakening: 0 }, { comparison: { id: 'x' } }, { governanceDomain: '' },
    ]
    for (const b of bad) assert.equal(answer(ask({ policy: policy(b as never) })), 'indeterminate POLICY_NOT_USABLE', JSON.stringify(b))
  })
  it('refuses a state it cannot read in full', () => {
    const bad: Array<Record<string, unknown>> = [{ sequence: 0 }, { sequence: 1.5 }, { digest: 'x' }, { origin: 'adopted' }, { origin: 'transition' }, { origin: 'trusted' },
      { adoption: { sequence: 1, recordedAt: NOW } }, { extra: 1 }, { sequence: Number.MAX_SAFE_INTEGER, origin: 'transition' }]
    for (const b of bad) assert.equal(answer(ask({ current: at(first, b as never) })), 'indeterminate STATE_NOT_USABLE', JSON.stringify(b))
  })
  it('refuses when the comparison fails, even with enough approvals', () => {
    for (const f of [() => { throw new Error() }, () => undefined, () => ({}), () => ({ changeType: 'neutral', removals: 'none' }), () => ({ changeType: 'initial', removals: [] }), () => ({ changeType: 'fine', removals: [] })]) {
      assert.equal(answer(removal({ classifyChange: f as never })), 'refused COMPARISON_FAILED')
    }
  })
  it('never throws on random damage and never authorizes what was not approved', () => {
    const junk = [null, undefined, 0, -1, '', 'x', [], {}, true, NaN, 1n, () => 1, new Date(), Symbol('s')]
    const parts = { current: at(), proposed: weaker, approvals: both, policy: policy(), now: NOW, classifyChange: words }
    let seen = 0
    const paths = (o: any, p: string[] = []): string[][] => o && typeof o === 'object' ? [p, ...Object.keys(o).flatMap(k => paths(o[k], [...p, k]))] : [p]
    for (const path of paths(parts)) for (const j of junk) {
      const copy: any = { ...structuredClone({ ...parts, classifyChange: undefined }), classifyChange: words }
      let node = copy
      for (const k of path.slice(0, -1)) node = node[k]
      // The stored digest covers the artifact in force without its signature, so a damaged one changes nothing.
      if (path.length === 0 || path.join('.') === 'current.artifact.signature') continue
      if (Object.is(node[path.at(-1)!], j) || (j && typeof j === 'object' && JSON.stringify(node[path.at(-1)!]) === JSON.stringify(j))) continue
      node[path.at(-1)!] = j
      const r = authorizeGovernanceTransition(copy)
      assert.notEqual(r.decision, 'authorized', `${path.join('.')} = ${String(j)}`)
      assert.equal(r.proposedState, null)
      seen++
    }
    assert.ok(seen > 900, String(seen))
  })
})

describe('loading committed rules', () => {
  const check = (over: Partial<Parameters<typeof checkGovernanceInForce>[0]> = {}) => checkGovernanceInForce({ governanceDomain: 'example/prod', state: state(), artifact: first, now: NOW, ...over }).answer
  it('answers for one moment', () => {
    const ends = artifact({ expiresAt: LATER }), starts = artifact({ effectiveFrom: LATER })
    assert.equal(check(), 'in_force')
    assert.equal(check({ artifact: weaker }), 'not_committed')
    assert.equal(check({ artifact: { ...first, content: 'F1' } }), 'not_committed')
    assert.deepEqual([NOW, LATER].map(now => check({ state: state(ends), artifact: ends, now })), ['in_force', 'expired'])
    assert.deepEqual([NOW, LATER].map(now => check({ state: state(starts), artifact: starts, now })), ['not_yet_effective', 'in_force'])
    assert.equal(check({ governanceDomain: 'example/test' }), 'indeterminate'); assert.equal(check({ governanceDomain: undefined }), 'indeterminate')
    assert.equal(check({ artifact: undefined }), 'indeterminate')
    assert.equal(check({ now: 'x' }), 'indeterminate'); assert.equal(check({ state: {} as never }), 'indeterminate')
    assert.equal(checkGovernanceInForce(undefined as never).answer, 'indeterminate')
  })
})

describe('the example in the guide', () => {
  const guide = readFileSync(new URL('../docs/governance/transitions.md', import.meta.url), 'utf8')
  const source = readFileSync(new URL('../fixtures/governance-transition/example.ts', import.meta.url), 'utf8')
  /** A store with one conditional write, and a hook that runs just before it. */
  function store(p: GovernanceTransitionPolicy, current: CurrentGovernance = NONE): Store & { current: CurrentGovernance; policy: GovernanceTransitionPolicy; clock: number; beforeWrite: () => void; disk: (a: GovernanceArtifact) => GovernanceArtifact } {
    const s = {
      current, policy: p, clock: Date.parse(NOW), beforeWrite: () => {}, disk: (a: GovernanceArtifact) => structuredClone(a), now: () => new Date(s.clock).toISOString(),
      read: async () => ({ current: s.current, policy: s.policy }),
      replace: async (from: CurrentGovernance, to: CurrentGovernance, only: { policyDigest: string; validUntil: string | null }) => {
        s.beforeWrite()
        const same = from.established ? s.current.established && canonicalize(s.current.state) === canonicalize(from.state) : !s.current.established
        if (!same || governancePolicyDigest(s.policy) !== only.policyDigest || (only.validUntil !== null && s.clock >= Date.parse(only.validUntil))) return false
        if (!to.established) return false
        const stored = s.disk(to.artifact)
        if (governanceArtifactDigest(stored) !== to.state.digest) return false
        s.current = { ...to, artifact: stored }
        return true
      },
    }
    return s
  }
  const lines = (over: Partial<GovernanceTransitionPolicy> = {}) => policy({ comparison: { id: 'rule-lines', version: '1' }, ...over })
  const rules = (content: string, over: Over = {}) => next({ content, additions: [], ...over })
  const signed = (s: { current: CurrentGovernance; policy: GovernanceTransitionPolicy }, proposed: GovernanceArtifact, expiresAt = LATER) =>
    [who(alice, 'alice'), who(bob, 'bob')].map(approver => approveGovernanceTransition({ current: s.current, proposed, policy: s.policy, approver, approvedAt: '2026-12-26T11:00:00Z', expiresAt }))
  const start = () => store(lines(), at(artifact({ content: 'R1\nR2' })))

  it('is the code that is tested here', () => {
    const block = /```ts\n([\s\S]*?)```/.exec(guide)![1]
    assert.equal(block, source.slice(source.indexOf('import {')).replace("'../../src/index.js'", "'agent-passport-system'"))
  })
  it('establishes, changes and loads the rules', async () => {
    const s = store(lines())
    const one = artifact({ content: 'R1\nR2' })
    await assert.rejects(rulesInForce(s), /no rules/)
    await applyChange(s, one, signed(s, one))
    const two = rules('R1')
    await assert.rejects(applyChange(s, two, []), /NOT_ENOUGH_APPROVALS/)
    await applyChange(s, two, signed(s, two))
    assert.equal((await rulesInForce(s)).content, 'R1')
  })
  it('does not commit after validUntil', async () => {
    const s = start(), two = rules('R1'), approvals = signed(s, two, '2026-12-26T12:00:05Z')
    s.beforeWrite = () => { s.clock += 5000 }
    await assert.rejects(applyChange(s, two, approvals), /ask again/)
    assert.equal(s.current.established && s.current.artifact.content, 'R1\nR2')
  })
  it('does not commit when another change was first, or when the policy was replaced', async () => {
    const s = start(), two = rules('R1'), approvals = signed(s, two), other = at(artifact({ content: 'other' }), { sequence: 2, origin: 'transition' })
    s.beforeWrite = () => { s.current = other }
    await assert.rejects(applyChange(s, two, approvals), /ask again/)
    const t = start(); t.beforeWrite = () => { t.policy = lines({ approvers: { [alice.publicKey]: 'alice' } }) } // and somebody forgot the new revision
    await assert.rejects(applyChange(t, two, approvals), /ask again/)
    await assert.rejects(applyChange(t, two, approvals), /NOT_ENOUGH_APPROVALS/)
  })
  it('its comparison notices what it says it notices', async () => {
    for (const over of [{ issuer: stranger.publicKey }, { artifactType: 'policy' }, { metadata: { m: 1 } }, { expiresAt: '2030-01-01T00:00:00Z' }, { credentialLifecycle: { maxAgeSeconds: 1 } }]) {
      const s = start(); s.policy = lines({ issuers: { [issuer.publicKey]: 'iris', [stranger.publicKey]: 'sam' } })
      await assert.rejects(applyChange(s, next({ content: 'R1\nR2', additions: [], ...over }, 'issuer' in over ? stranger : issuer), []), /NOT_ENOUGH_APPROVALS/, JSON.stringify(over))
    }
    await applyChange(start(), rules('R2\nR1\nR3', { effectiveFrom: '2026-12-02T00:00:00Z' }), [])
  })
  it('stores exactly the artifact that was authorized', async () => {
    // Other code changes the object after the answer. The copy is what is stored.
    const s = start(), two = structuredClone(rules('R1')), approvals = signed(s, two)
    s.beforeWrite = () => { two.metadata = { mode: 'off' } }
    await applyChange(s, two, approvals)
    const kept = await rulesInForce(s)
    assert.deepEqual(kept.metadata, {}); assert.equal(s.current.established && governanceArtifactDigest(kept) === s.current.state.digest, true)
    // A database that changes what it is given. The write is taken back.
    const t = start(); t.disk = a => ({ ...a, metadata: { cut: true } })
    await assert.rejects(applyChange(t, rules('R1'), signed(t, rules('R1'))), /ask again/)
    assert.equal((await rulesInForce(t)).content, 'R1\nR2')
    // Without that comparison the damage shows only at the next check.
    if (!s.current.established) throw new Error()
    s.current.artifact.metadata = { cut: true }
    await assert.rejects(rulesInForce(s), /not_committed/)
  })
  it('refuses rules that expired', async () => {
    const s = store(lines(), at(artifact({ content: 'R1', expiresAt: LATER })))
    assert.equal((await rulesInForce(s)).content, 'R1')
    s.clock = Date.parse(LATER)
    await assert.rejects(rulesInForce(s), /expired/)
  })
})

describe('approving', () => {
  it('gives signing text only for plain data', () => {
    assert.equal(typeof governanceApprovalSignContent(both[0]), 'string')
    assert.throws(() => governanceApprovalSignContent(Object.defineProperty({ ...both[0] }, 'approvedAt', { enumerable: true, get: () => NOW })))
  })
  it('refuses to sign outside the policy', () => {
    assert.throws(() => approve(weaker, who(stranger, 'alice')), /does not name/)
    assert.throws(() => approve(weaker, who(alice, 'bob')), /does not name/)
    assert.throws(() => approve(weaker, undefined, { expiresAt: '2027-02-01T00:00:00Z' }), /window/)
    assert.throws(() => approve(weaker, undefined, { current: undefined as never }), /STATE_NOT_SUPPLIED/)
    assert.throws(() => approve({ ...weaker, content: 'F1' }), /contentHash/)
  })
})

describe('approvals in the earlier format', () => {
  it('reports what they show and gives no verdict', () => {
    const old = [alice, alice2, bob].map(k => approveArtifact(weaker, k.privateKey, k.publicKey))
    const r = checkHistoricalGovernanceApprovals({ artifact: weaker, approvals: [...old, { ...old[0], signature: old[1].signature }], approverPrincipals: policy().approvers })
    assert.equal(r.contentMatches, true)
    assert.equal(checkHistoricalGovernanceApprovals({ artifact: { ...weaker, content: 'F1' }, approvals: old }).contentMatches, false)
    assert.equal(r.signaturesVerified, 3); assert.equal(r.distinctPrincipals, 2)
    assert.equal(checkHistoricalGovernanceApprovals({ artifact: weaker, approvals: old }).distinctPrincipals, null)
    let deep: unknown = 1; for (let i = 0; i < 70; i++) deep = [deep]
    assert.equal(checkHistoricalGovernanceApprovals({ artifact: weaker, approvals: [deep as never, old[0]] }).signaturesVerified, 1)
    for (const word of ['valid', 'authorized', 'decision']) assert.equal(word in r, false)
  })
})

describe('the application commits once', () => {
  // The SDK keeps no state. This is the compare and set an application has to provide.
  const store = (s: GovernanceState, a: GovernanceArtifact) => ({
    state: s, artifact: a,
    commit(from: { sequence: number; digest: string }, r: GovernanceTransitionResult, proposed: GovernanceArtifact) {
      if (this.state.sequence !== from.sequence || this.state.digest !== from.digest || r.decision !== 'authorized') return false
      this.state = r.proposedState!; this.artifact = proposed; return true
    },
  })
  it('lets one of two answers for the same state through', () => {
    const db = store(state(), first), from = { ...db.state }
    const a = removal(), b = ask()
    assert.deepEqual([a.decision, b.decision], ['authorized', 'authorized']) // the SDK cannot know about the other one
    assert.equal(db.commit(from, a, weaker), true)
    assert.equal(db.commit(from, b, next()), false)
    assert.equal(checkGovernanceInForce({ governanceDomain: 'example/prod', state: db.state, artifact: next(), now: NOW }).answer, 'not_committed')
  })
})

describe('properties', () => {
  /** Every leaf of a JSON value with a different value of the same type. */
  function* altered(v: any, path: string[] = []): Generator<[string, any]> {
    if (v !== null && typeof v === 'object') {
      for (const k of Object.keys(v)) for (const [p, x] of altered(v[k], [...path, k])) yield [p, Array.isArray(v) ? Object.assign([...v], { [k]: x }) : { ...v, [k]: x }]
      if (Array.isArray(v)) yield [path.join('.') + '[]', [...v, 'x']]; else yield [path.join('.') + '.new', { ...v, new: 1 }]
    } else {
      const other = v === null ? 'x' : typeof v === 'boolean' ? !v : typeof v === 'number' ? v + 1
        : /^sha256:/.test(v) ? v.slice(0, -1) + (v.endsWith('0') ? '1' : '0') : /^[0-9a-f]{64,}$/.test(v) ? (v[0] === '0' ? '1' : '0') + v.slice(1)
          : /^\d{4}-/.test(v) ? v.replace(/^(\d{4}-\d\d-)(\d\d)/, (_: string, m: string, d: string) => m + (d === '26' ? '25' : '26')) : v + 'x'
      yield [path.join('.'), other]
    }
  }
  const roll = (seed: number) => () => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return seed / 2 ** 32 }

  it('an approval stops counting when any single member of it changes', () => {
    const names = [...altered(both[0])].map(([name, a]) => {
      const r = removal({ approvals: [a, both[1]] })
      assert.equal(r.decision, 'refused', name); assert.equal(r.counted.length, 1, name)
      return name
    })
    for (const n of ['domain', 'governanceDomain', 'transition.from.sequence', 'transition.from.digest', 'transition.to.sequence', 'transition.to.digest', 'policy.revision',
      'policy.digest', 'approver.principalId', 'approver.publicKey', 'approvedAt', 'expiresAt', 'signature', '.new']) assert.ok(names.includes(n), n)
  })
  it('an approval whose approver signed any other value does not count either', () => {
    const paths = (o: any, p: string[] = []): string[][] => o && typeof o === 'object' ? [...(p.length ? [p] : []), ...Object.keys(o).flatMap(k => paths(o[k], [...p, k]))] : [p]
    const { signature: _s, ...body } = both[0]
    let n = 0
    for (const path of paths(body)) for (const value of ['', ' ', 'x', null, 0, 1, 2, -1, 1.5, true, [], {}, ['x'], '2026-12-26']) {
      const a = resign(both[0], alice, b => { let o = b; for (const k of path.slice(0, -1)) o = o[k]; o[path.at(-1)!] = value })
      if (canonicalize(a.transition) === canonicalize(both[0].transition) && canonicalize({ ...a, signature: 0 }) === canonicalize({ ...both[0], signature: 0 })) continue // the same value
      assert.deepEqual(removal({ approvals: [a, both[1]] }).counted.map(c => c.principalId), ['bob'], `${path.join('.')} = ${JSON.stringify(value)}`); n++
    }
    assert.ok(n > 200, String(n))
  })
  it('approvals stop counting when any single member of the artifact changes and the issuer signs it again', () => {
    const { signature: _s, content: _c, ...signed } = { ...weaker, credentialLifecycle: { maxAgeSeconds: 5 }, metadata: { a: { b: [1] } } } as any
    const base = artifact({ ...signed, content: weaker.content })
    const approvals = [approve(base), approve(base, who(bob, 'bob'))]
    assert.equal(ask({ proposed: base, approvals }).decision, 'authorized')
    let n = 0
    for (const [name, changed] of altered(signed)) {
      const content = name === 'contentHash' ? 'F1' : weaker.content
      const r = ask({ proposed: artifact({ ...changed, content, contentHash: hashContent(content) }), approvals })
      assert.equal(r.decision, 'refused', name); assert.equal(r.counted.length, 0, name); n++
    }
    assert.ok(n >= 24, String(n))
  })
  it('no issuer label lowers what the comparison asks for', () => {
    const next01 = roll(1), pick = <T>(l: readonly T[]) => l[Math.floor(next01() * l.length)]
    const least = { strengthening: 0, neutral: 0, initial: 0, weakening: 1, mixed: 2 } as const
    for (let i = 0; i < 400; i++) {
      const own = { changeType: pick(Object.keys(least) as Array<keyof typeof least>), removals: next01() < 0.2 ? ['F1'] : [] }
      const proposed = next({ content: `F${i}`, changeType: pick(['strengthening', 'neutral', 'weakening', 'mixed', 'initial', 'editorial']), removals: next01() < 0.3 ? ['F1'] : [], breaking: next01() < 0.3 })
      const needed = ask({ proposed, classifyChange: () => own }).requirement!.approvals
      assert.ok(needed >= (own.removals.length ? 2 : least[own.changeType]), JSON.stringify([own, proposed.changeType]))
      assert.equal(ask({ proposed, policy: policy({ comparison: null }), classifyChange: undefined }).requirement!.approvals, 2)
    }
  })
  it('no approval is used by two commits when the application compares and sets', () => {
    let lateTotal = 0
    for (let seed = 1; seed <= 20; seed++) {
      const next01 = roll(seed), sets = ['F1 F2 F3', 'F1 F2', 'F1', 'F2 F3']
      let held: Extract<CurrentGovernance, { established: true }> = { established: true, state: state(), artifact: first }
      let before = held, late = 0
      const pool: GovernanceTransitionApproval[] = [], proposals: GovernanceArtifact[] = [], used = new Set<string>()
      let commits = 0
      for (let step = 0; step < 40; step++) {
        const seen = next01() < 0.3 ? before : held // sometimes a process still holds the previous state
        if (proposals.length === 0 || next01() < 0.6) {
          // The issuer uses the same IDs again on purpose.
          const proposed = artifact({ artifactId: `gov_${step % 3}`, version: `${step % 2}`, previousArtifactId: seen.artifact.artifactId, previousVersion: seen.artifact.version,
            content: sets[Math.floor(next01() * sets.length)], changeType: 'neutral' })
          proposals.push(proposed)
          for (const by of [who(alice, 'alice'), who(bob, 'bob')]) if (next01() < 0.85) pool.push(approve(proposed, by, { current: seen }))
        }
        const proposed = proposals[Math.floor(next01() * proposals.length)]
        const r = authorizeGovernanceTransition({ current: seen, proposed, approvals: pool, policy: policy(), now: NOW, classifyChange: words })
        if (r.decision !== 'authorized') continue
        if (held.state.sequence !== seen.state.sequence || held.state.digest !== seen.state.digest) { late++; continue } // the compare and set refuses it
        before = held; held = { established: true, state: r.proposedState!, artifact: proposed }; commits++
        if (r.requirement!.approvals === 0) continue
        for (const c of r.counted) {
          const id: string = pool.find((a, i) => a.approver.publicKey === c.publicKey && !r.rejected.some(x => x.index === i))!.signature
          assert.equal(used.has(id), false, `seed ${seed} step ${step}`); used.add(id)
        }
      }
      assert.ok(commits > 3, `seed ${seed}: ${commits}`); lateTotal += late
    }
    assert.ok(lateTotal > 0) // the SDK authorized some of them, so only the compare and set stopped them
  })
})

describe('vectors', () => {
  const v = JSON.parse(readFileSync(new URL('../fixtures/governance-transition/governance-transition-v1.json', import.meta.url), 'utf8'))
  for (const { name, input: { comparison, ...input }, expected } of v.cases) {
    it(name, () => assert.deepEqual(authorizeGovernanceTransition({ ...input, ...(comparison && input.policy.comparison ? { classifyChange: () => comparison } : {}) }), expected))
  }
  it('cover every answer', () => assert.deepEqual([...new Set(v.cases.map((c: any) => c.expected.decision))].sort(), ['authorized', 'indeterminate', 'refused']))
})

describe('the signed form is fixed', () => {
  // The same inputs have to give the same bytes in every supported release line.
  const seed = (n: number) => { const privateKey = n.toString(16).padStart(2, '0').repeat(32); return { privateKey, publicKey: publicKeyFromPrivate(privateKey) } }
  it('matches the fixed vector', () => {
    const i = seed(1), a = seed(2)
    const before = artifact({ content: 'règle 1\nrule 2' }, i)
    const after = artifact({ artifactId: 'gov_2', version: '2', previousVersion: '1.0', previousArtifactId: 'gov_1', content: 'règle 1', changeType: 'weakening', removals: ['rule 2'], metadata: { b: 1.5, a: [null, '\u20ac'] } }, i)
    const p = policy({ issuers: { [i.publicKey]: 'iris' }, approvers: { [a.publicKey]: 'alice' }, approvalsForRemoval: 1, approvalsForWeakening: 0 })
    const current: CurrentGovernance = { established: true, state: state(before), artifact: before }
    const approval = approveGovernanceTransition({ current, proposed: after, policy: p, approver: who(a, 'alice'), approvedAt: '2026-12-26T11:00:00Z', expiresAt: LATER })
    assert.deepEqual({ before: governanceArtifactDigest(before), after: governanceArtifactDigest(after), policy: governancePolicyDigest(p), signature: approval.signature }, VECTOR)
    assert.equal(authorizeGovernanceTransition({ current, proposed: after, approvals: [approval], policy: p, now: NOW, classifyChange: words }).decision, 'authorized')
  })
})
const VECTOR = {
  before: 'sha256:747812302dadf05b380dd90679ac4647e126e784b50e5a4315331270727041b2',
  after: 'sha256:0908ad2950b3c0f0600ef9a7487a3deb7a4477f4592245fbe12e48d6b3b51c13',
  policy: 'sha256:c0caa2eb022768f5c40c47db8a33bfba6db9fb4c7d56ab443ef62bf1d6ad0e0f',
  signature: 'a3a5131761bd0e291459acc24832a2e6c70f700a4806b98ff42962e03deadd879c2f35ad46647e9f356b399ed5477e38d3ab41fe094f12be1a16cc09e65bed0a',
}
