// Copyright (c) 2026 Tymofii Pidlisnyi
// SPDX-License-Identifier: Apache-2.0
// Writes governance-transition-v1.json. Run: npx tsx fixtures/governance-transition/build.ts
// The keys are made from fixed bytes and are public. Never use them for anything else.
import { writeFileSync } from 'node:fs'
import {
  approveGovernanceTransition, authorizeGovernanceTransition, adoptGovernanceState, canonicalize, governanceApprovalSignContent,
  governanceArtifactDigest, governancePolicyDigest, hashContent, publicKeyFromPrivate, sign,
} from '../../src/index.js'
import type { CurrentGovernance, GovernanceArtifact, GovernanceTransitionPolicy } from '../../src/index.js'

const key = (n: number) => { const privateKey = n.toString(16).padStart(2, '0').repeat(32); return { privateKey, publicKey: publicKeyFromPrivate(privateKey) } }
const iris = key(1), alice = key(2), bob = key(3), eve = key(4)
const now = '2026-12-26T12:00:00.000Z'
type Over = Record<string, unknown>

function artifact(over: Over, by = iris): GovernanceArtifact {
  const content = (over.content as string) ?? 'R1 r\u00e8gle\nR2\nR3'
  const signable: Over = {
    artifactId: 'gov_a', artifactType: 'policy', version: '1', previousVersion: null, previousArtifactId: null, contentHash: hashContent(content),
    issuer: by.publicKey, effectiveFrom: '2026-12-01T00:00:00Z', expiresAt: null, breaking: false, supersedes: null, rollbackAllowed: true,
    changeType: 'initial', additions: [], modifications: [], removals: [], metadata: { ratio: 1.5, note: '\u20ac', none: null }, createdAt: '2026-12-01T00:00:00Z', ...over,
  }
  delete signable.content
  return { ...signable, content, signature: sign(canonicalize(signable), by.privateKey) } as unknown as GovernanceArtifact
}
const first = artifact({})
const next = (over: Over = {}, by = iris) =>
  artifact({ artifactId: 'gov_b', version: '2', previousVersion: '1', previousArtifactId: 'gov_a', content: 'R1 r\u00e8gle\nR2', changeType: 'neutral', ...over }, by)

const policy: GovernanceTransitionPolicy = {
  governanceDomain: 'example/prod', revision: '7', issuers: { [iris.publicKey]: 'iris' }, approvers: { [alice.publicKey]: 'alice', [bob.publicKey]: 'bob' },
  approvalsForRemoval: 2, approvalsForWeakening: 1, approvalsForOther: 0, maxApprovalSeconds: 86400, establishment: { approvals: 1 }, issuerMayApprove: false,
  comparison: { id: 'rule-lines', version: '1' },
}
const at = (a: GovernanceArtifact, sequence = 1, governanceDomain = 'example/prod'): CurrentGovernance => ({
  established: true, artifact: a,
  state: { governanceDomain, sequence, digest: governanceArtifactDigest(a), origin: sequence === 1 ? 'established' : 'transition', adoption: null },
})
type ApproveOver = Partial<Parameters<typeof approveGovernanceTransition>[0]>
const approve = (proposed: GovernanceArtifact, by: typeof alice, principalId: string, over: ApproveOver = {}) =>
  approveGovernanceTransition({ current: at(first), proposed, policy, approver: { ...by, principalId }, approvedAt: '2026-12-26T11:00:00Z', expiresAt: '2026-12-26T18:00:00+01:00', ...over })
const both = (p: GovernanceArtifact, over: ApproveOver = {}) => [approve(p, alice, 'alice', over), approve(p, bob, 'bob', over)]
const earlier = (k: typeof alice) => {
  const p = { approvedAt: '2026-12-26T11:00:00Z', approver: k.publicKey, artifactId: 'gov_b', contentHash: next().contentHash }
  return { ...p, signature: sign(canonicalize(p), k.privateKey) }
}

interface Input {
  current?: CurrentGovernance; proposed: GovernanceArtifact; approvals: unknown[]; policy: GovernanceTransitionPolicy; now: string
  comparison: { changeType: string; removals: string[] } | null
}
const removal = { changeType: 'weakening', removals: ['R3'] }, harmless = { changeType: 'neutral', removals: [] }
const cases: Array<{ name: string; input: Input }> = []
const add = (name: string, over: Partial<Input>) =>
  cases.push({ name, input: { current: at(first), proposed: next(), approvals: both(next()), policy, now, comparison: removal, ...over } })

add('a removal with two approvals', {})
add('a removal with one approval', { approvals: both(next()).slice(0, 1) })
add('a harmless change with no approvals', { approvals: [], comparison: harmless })
add('a change nobody compared', { policy: { ...policy, comparison: null }, comparison: null, approvals: [] })
add('approvals from another starting state', { current: at(artifact({ content: 'R1\nR9' })) })
add('approvals used again after the same rules came back', { current: at(first, 3) })
for (const [name, over] of Object.entries({
  'another artifact type': { artifactType: 'floor' }, 'another lifecycle': { credentialLifecycle: { maxAgeSeconds: 315360000 } },
  'another expiry': { expiresAt: '2036-01-01T00:00:00Z' }, 'other metadata': { metadata: { ratio: 1.5, note: '\u20ac', none: null, mode: 'off' } },
  'a member this version does not know': { onlyOnWeekends: true },
})) add(`approvals used for ${name}`, { proposed: next(over) })
add('approvals used for another issuer', { proposed: next({}, eve), policy: { ...policy, issuers: { ...policy.issuers, [eve.publicKey]: 'eve' } } })
add('approvals under another policy revision', { policy: { ...policy, revision: '8' } })
add('approvals for another system', { approvals: both(next(), { policy: { ...policy, governanceDomain: 'example/test' }, current: at(first, 1, 'example/test') }) })
add('approvals after their window', { now: '2026-12-26T17:00:00Z' })
add('approvals before their window', { now: '2026-12-26T10:59:59.999Z' })
add('one approval twice', { approvals: [both(next())[0], both(next())[0]] })
add('approvals in the earlier format', { approvals: [alice, bob].map(earlier) })
add('a change with a later date', { proposed: next({ effectiveFrom: '2026-12-27T00:00:00Z' }), approvals: both(next({ effectiveFrom: '2026-12-27T00:00:00Z' })) })
add('a first establishment with one approval', { current: { established: false }, proposed: first, approvals: [approve(first, alice, 'alice', { current: { established: false } })], comparison: harmless })
add('a missing current state', { current: undefined, proposed: first })
add('a change after adoption', { current: { established: true, artifact: first, state: adoptGovernanceState({ governanceDomain: 'example/prod', artifact: first, recordedAt: '2026-12-20T00:00:00Z' }) } })
add('a policy member this version does not know', { policy: { ...policy, quorumOf: 5 } as never })

const out = {
  description: "Governance transition approval, contract aps:governance-approval:v1. `comparison` is what the relying party's comparison answers, or null when it has none.",
  contract: 'aps:governance-approval:v1',
  digests: { current: governanceArtifactDigest(first), proposed: governanceArtifactDigest(next()), policy: governancePolicyDigest(policy) },
  signed: both(next()).map(a => ({ publicKey: a.approver.publicKey, bytesUtf8: governanceApprovalSignContent(a), signature: a.signature })),
  cases: cases.map(({ name, input: { comparison, ...input } }) => ({
    name, input: { ...input, comparison },
    expected: authorizeGovernanceTransition({ ...(input as Omit<Input, 'comparison'>), ...(comparison && input.policy.comparison ? { classifyChange: () => comparison } : {}) } as never),
  })),
}
writeFileSync(new URL('./governance-transition-v1.json', import.meta.url), JSON.stringify(out, null, 2) + '\n')
