// Copyright (c) 2026 Tymofii Pidlisnyi
// SPDX-License-Identifier: Apache-2.0
// The example of docs/governance/transitions.md. tests/governance-transition.test.ts runs it and compares the two.
import {
  authorizeGovernanceTransition, checkGovernanceInForce,
  type CurrentGovernance, type GovernanceArtifact, type GovernanceComparison,
  type GovernanceTransitionApproval, type GovernanceTransitionPolicy,
} from '../../src/index.js'

/** Your database. */
export interface Store {
  read(): Promise<{ current: CurrentGovernance; policy: GovernanceTransitionPolicy }>
  /** One transaction. First lock the state and the policy, so that nobody can change either until the
   *  transaction ends. Then check all of this, and write `to` and return true only if it holds. Otherwise
   *  write nothing and return false.
   *  - The stored state is still `from.state`, every member of it, or nothing is stored when
   *    `from.established` is false.
   *  - `governancePolicyDigest` of the stored policy is still `only.policyDigest`.
   *  - The store's clock, read after the locks were taken, is before `only.validUntil`, unless that is null.
   *  - What was stored is what was authorized: read the artifact back inside the transaction, and
   *    `governanceArtifactDigest` of it is `to.state.digest`. If not, undo the write. The digest leaves out
   *    the issuer's `signature`, so store that too.
   *  One conditional UPDATE is not enough when the policy is in another row: it can wait for a lock and
   *  then use a policy and a time it read before the wait. */
  replace(from: CurrentGovernance, to: CurrentGovernance, only: { policyDigest: string; validUntil: string | null }): Promise<boolean>
  /** A clock you trust, as RFC 3339. */
  now(): string
}

/** Members that every new version changes, and the issuer's own claims. */
const ABOUT_THE_VERSION = ['artifactId', 'version', 'previousVersion', 'previousArtifactId', 'supersedes', 'createdAt', 'effectiveFrom',
  'contentHash', 'signature', 'changeType', 'additions', 'modifications', 'removals', 'breaking', 'rollbackAllowed']

/** Your comparison, declared in the policy as { id: 'rule-lines', version: '1' }. This one is right only if
 *  a rule is a line, the order does not matter, and a line can restrict and never allow. Every member
 *  outside the text, except the ones listed above, counts as a removal when it changes. */
const compareRuleLines: GovernanceComparison = (current, proposed) => {
  const rest = (a: GovernanceArtifact) =>
    JSON.stringify(Object.entries(a).filter(([name]) => name !== 'content' && !ABOUT_THE_VERSION.includes(name)).sort())
  const next = proposed.content.split('\n')
  const removals = current.content.split('\n').filter(line => !next.includes(line))
  if (rest(current) !== rest(proposed)) removals.push('something outside the text changed')
  return { changeType: removals.length > 0 ? 'weakening' : 'strengthening', removals }
}

/** Authorize, then commit under the conditions the answer depends on. */
export async function applyChange(store: Store, artifact: GovernanceArtifact, approvals: GovernanceTransitionApproval[]): Promise<void> {
  const proposed = structuredClone(artifact) // nobody else can change this copy between the answer and the write
  const { current, policy } = await store.read()
  const answer = authorizeGovernanceTransition({ current, proposed, approvals, policy, now: store.now(), classifyChange: compareRuleLines })
  if (answer.decision !== 'authorized') throw new Error(`${answer.decision}: ${answer.reasons.join(', ')}`)
  const next: CurrentGovernance = { established: true, state: answer.proposedState, artifact: proposed }
  const committed = await store.replace(current, next, { policyDigest: answer.policy.digest, validUntil: answer.validUntil })
  if (!committed) throw new Error('the state, the policy or the time moved on, ask again')
}

/** Call this before a decision that depends on the rules, and not only when the process starts. */
export async function rulesInForce(store: Store): Promise<GovernanceArtifact> {
  const { current, policy } = await store.read()
  if (!current.established) throw new Error('no rules are established')
  const { state, artifact } = current
  const { answer } = checkGovernanceInForce({ governanceDomain: policy.governanceDomain, state, artifact, now: store.now() })
  if (answer !== 'in_force') throw new Error(`the rules are not in force: ${answer}`)
  return artifact
}
