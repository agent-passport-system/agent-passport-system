// Copyright (c) 2026 Tymofii Pidlisnyi
// SPDX-License-Identifier: Apache-2.0
// The example of docs/governance/transitions.md. tests/governance-transition.test.ts runs it and compares the two.
import {
  authorizeGovernanceTransition, checkGovernanceInForce,
  type CurrentGovernance, type GovernanceArtifact, type GovernanceComparison,
  type GovernanceTransitionApproval, type GovernanceTransitionPolicy,
} from '../../src/index.js'

/** Your database. A transaction that throws must leave nothing behind. */
export interface Transaction {
  read(): Promise<{ current: CurrentGovernance; policy: GovernanceTransitionPolicy }>
  /** One atomic step. It writes `to` and returns true only if the stored sequence and digest are still
   *  those of `from`, or, when `from.established` is false, only if nothing is stored. */
  replace(from: CurrentGovernance, to: CurrentGovernance): Promise<boolean>
}
export interface Store {
  transaction<T>(work: (tx: Transaction) => Promise<T>): Promise<T>
  read: Transaction['read']
  /** A clock you trust, as RFC 3339. */
  now(): string
}

/** Your comparison, declared in the policy as { id: 'rule-lines', version: '1' }. Here a rule is a line,
 *  and anything outside the text counts as a removal. */
const compareRuleLines: GovernanceComparison = (current, proposed) => {
  const rest = (a: GovernanceArtifact) => JSON.stringify([a.artifactType, a.credentialLifecycle, a.metadata, a.expiresAt])
  const next = proposed.content.split('\n')
  const removals = current.content.split('\n').filter(line => !next.includes(line))
  if (rest(current) !== rest(proposed)) removals.push('something outside the text changed')
  return { changeType: removals.length > 0 ? 'weakening' : 'strengthening', removals }
}

/** Authorize and commit, in one transaction that also reads the policy. */
export async function applyChange(store: Store, proposed: GovernanceArtifact, approvals: GovernanceTransitionApproval[]): Promise<void> {
  await store.transaction(async tx => {
    const { current, policy } = await tx.read()
    const answer = authorizeGovernanceTransition({ current, proposed, approvals, policy, now: store.now(), classifyChange: compareRuleLines })
    if (answer.decision !== 'authorized') throw new Error(`${answer.decision}: ${answer.reasons.join(', ')}`)
    if (!await tx.replace(current, { established: true, state: answer.proposedState, artifact: proposed })) {
      throw new Error('the state changed, ask again')
    }
    // The answer may have run out while the store was working. Throwing takes the change back.
    if (answer.validUntil !== null && Date.parse(store.now()) >= Date.parse(answer.validUntil)) throw new Error('too late, ask again')
  })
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
