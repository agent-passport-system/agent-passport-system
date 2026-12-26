# Governance transitions

An approval authorizes one change: from one exact set of rules to one exact new set, in one system, under one policy. Three steps bring a change into use, and only the first belongs to the SDK.

| Step | Who does it | What it means |
|---|---|---|
| **Authorize** | SDK, `authorizeGovernanceTransition` | This change satisfies your policy, for the state, policy and time you supplied. Nothing changed yet |
| **Commit** | Your application | Your stored state moved from the old rules to the new ones, in one compare and set |
| **Activate** | Your application | A process starts to follow the committed rules |

## Where you stand after an upgrade

These are four different states. Installing the package reaches only the first one.

| State | What you have |
|---|---|
| **1. The patched SDK is installed** | `loadGovernanceArtifact` stops accepting changes that need approvals, and stops taking a missing predecessor for a first load. Nothing new is authorized |
| **2. You keep using `loadGovernanceArtifact`** | Changes that your own comparison finds harmless load. So does everything your policy does not guard, for example with `blockWeakeningWithoutApproval: false`. Its `valid` means that the artifact passed that policy. It is not an authorization of the change. What it asks of a first load also depends on the policy, see below |
| **3. You call `authorizeGovernanceTransition`** | Each change is checked against the state you supply. If your application ignores the answer, or commits without a compare and set, a change can still be lost, applied twice or applied without approval |
| **4. Your application enforces the answer** | It meets every duty listed below. The SDK cannot check that it does |

### A first load in the two functions

| | `authorizeGovernanceTransition` | `loadGovernanceArtifact` |
|---|---|---|
| You do not say whether rules are in force | Always `indeterminate` | The change counts as a removal. It is refused only if the policy guards removals, which the default policy does |
| You say that nothing is in force | The policy has to pin the exact artifact or ask for at least one approval | It loads with no approval, unless `requireApprovals`, a `breaking` flag or the issuer's own label asks for one |
| The policy guards nothing | Not possible. Such a policy is not used | It loads, with or without that statement |

So only the first function requires an explicit first establishment. The old one keeps a conditional check for applications that have not moved yet, and it does not give every policy the same protection.

## Example

This code is tested. The store is yours to write.

```ts
import {
  authorizeGovernanceTransition, checkGovernanceInForce,
  type CurrentGovernance, type GovernanceArtifact, type GovernanceComparison,
  type GovernanceTransitionApproval, type GovernanceTransitionPolicy,
} from 'agent-passport-system'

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
```

The policy, and what an approver does:

```ts
const policy: GovernanceTransitionPolicy = {
  governanceDomain: 'example/prod',              // one name for each governed system
  revision: '2026-12-27.1',                      // new value whenever a policy takes effect
  issuers: { [issuerKey]: 'iris' },
  approvers: { [aliceKey]: 'alice', [bobKey]: 'bob' },
  approvalsForRemoval: 2, approvalsForWeakening: 1, approvalsForOther: 0,
  maxApprovalSeconds: 86400,
  establishment: { approvals: 2 },               // or { artifactDigest } for one exact first artifact
  issuerMayApprove: false,
  comparison: { id: 'rule-lines', version: '1' }, // or null, and then pass no classifyChange
}

// `current` and `policy` come from the approver's own view of the system, not from whoever asks.
const approval = approveGovernanceTransition({
  current, proposed, policy,
  approver: { principalId: 'alice', publicKey: aliceKey, privateKey: alicePrivateKey },
  approvedAt: '2026-12-27T09:00:00Z', expiresAt: '2026-12-27T17:00:00Z',
})
```

## The answer

`decision` is one of three words. Read it, and never treat the presence of a result as approval.

- `authorized`: commit `proposedState` before `validUntil`, or ask again. `validUntil` is null when no date limits the answer. The state and the policy limit it in every case.
- `refused`: `reasons` says why, and `rejected` gives one reason for each approval that did not count. When the artifact cannot be read, or its content does not match its hash, the approvals are not looked at, and `counted` and `rejected` are empty. Proposing exactly what is in force gives `NO_CHANGE`.
- `indeterminate`: you left something out or supplied something unreadable, for example the current state, the time, the policy, the list of approvals, or the comparison your policy names. Passing a comparison that the policy does not name gives this answer too. A missing current state is never read as a first establishment.

A change with a later `effectiveFrom` is refused until that time. To schedule one, keep the artifact and its approvals and ask again when the time comes. The approvals have to be open then.

## How many approvals

For a first establishment, your policy fixes it: one exact artifact, or a number of approvals. The issuer's label and unknown members change nothing there, and `uninterpretedMembers` still names them.

For every later change, your comparison of the old rules with the new ones decides. Without a comparison, every change needs `approvalsForRemoval`. The issuer's own label can raise the number and never lower it. A top level member that this SDK version does not know, in the rules in force or in the new ones, also raises it to `approvalsForRemoval`, because nobody compared what it means. That includes dropping one. `uninterpretedMembers` names it. The SDK does not look inside `metadata` or `credentialLifecycle`, so that is for your comparison.

Your comparison answers `strengthening`, `neutral`, `weakening` or `mixed`, and lists what was removed. `mixed`, or any removal, needs `approvalsForRemoval`. Another answer, or an exception, refuses the change with `COMPARISON_FAILED`. The two artifacts it receives are frozen, so copy a list before you sort it. An issuer that sets `breaking` raises the number to at least `approvalsForWeakening`.

Compare what each rule says. `classifyGovernanceChange` compares identifiers, so it misses a rule that keeps its name and loses its force. A comparison also has to look at the type, the dates, the metadata and the credential lifecycle when they matter to your system. The SDK reads only the dates.

Principals are the names your policy gives to keys. One person behind two names counts twice. The issuer's own principal does not count unless you set `issuerMayApprove`, and `exceptions` then says so.

## What the SDK cannot do

`authorizeGovernanceTransition` keeps no state and reads no clock. Your application has to:

1. Store the current state where the issuer cannot write. If the store is empty when it should not be, or cannot be read, stop. Answering `{ established: false }` then would reopen the first establishment.
2. Commit with a compare and set on the old sequence and digest. For a first establishment there is nothing to compare, so write only if nothing is stored. Two changes can both be authorized from one state, and the same approvals give the same answer until a commit. Only this step stops the second one. The store has to do it as one atomic step, must not lose a confirmed write, and every writer has to use it.
3. Make the write depend on everything the answer depended on: the state, the policy, and the store's clock being before `validUntil`. Lock the state and the policy first, then check all three, then write, in one transaction, as the example asks. If one of them moved on, ask again. Reading the policy without a lock is not enough, and neither is one conditional UPDATE when the policy is in another row. Tested on PostgreSQL 16 with its default isolation: an UPDATE that waited for a lock wrote after the policy was replaced and after the time was over, and with both rows locked first it did not. Those runs show how that one setup behaves and are not a guarantee for yours. The time is judged just before the write, so **a transaction can still finish after `validUntil`**. Nothing in the SDK or in this example prevents that. Leave a margin if it matters.
4. Store exactly the artifact that was authorized. A database can change what you give it, for example by cutting long text or rounding numbers, and the object can be changed by other code before it is written. Authorize and store one private copy, read it back before the transaction ends, and compare its `governanceArtifactDigest` with `proposedState.digest`. `checkGovernanceInForce` answers `not_committed` when they differ, but by then the old rules are gone.
5. Give the policy a new `revision` every time it takes effect. That also withdraws approvals that are still open.
6. Take the time from a clock you trust.
7. Show approvers the real difference between the two artifacts.
8. Change the version in `comparison` whenever its code changes. The policy digest covers that name and not the code. Two equal policy digests show that the same policy was declared, not that two systems behaved the same.
9. **Keep checking while a process runs.** `checkGovernanceInForce` answers for the moment you call it. Someone can commit new rules a second later, or the rules can expire, and a process that checked only at its start will keep following the old ones. Read the stored state again before each decision that depends on it, or at an interval you can justify, and decide what happens when the store cannot be reached. This is not continuous enforcement, and the SDK does not provide that.

## Moving an existing system

`adoptGovernanceState` records the rules you already run, so that later changes have a starting point. It checks that the artifact can be read, that its content matches its hash and that its issuer signed it. It does not check who the issuer is. **It does not authorize those rules, now or for the past.** They may have been loaded through the problems that this contract fixes, so review them by hand first. Do this once for each system. Adopting again starts the sequence at 1, and approvals from the first time could count again, so use a new policy revision if you ever have to.

The mark stays. Every later state carries `adoption`, with the sequence and the time at which the rules were recorded, and `checkGovernanceInForce` returns it. Keep it in your reports and do not describe the rules before that point as approved.

It refuses rules whose dates are not RFC 3339 with a time and an offset, such as `2026-01-01`, because they could never be found in force. `loadGovernanceArtifact` accepted such an `effectiveFrom`. Have the issuer sign the same rules again with full dates, and adopt those.

## Old approvals

An approval made with `approveArtifact` signs an artifact ID and a content hash. It does not cover the previous rules, the type, the dates, the lifecycle, the metadata, the issuer, the version or the system, so it never counts here and it cannot be converted. Ask the approvers to sign again.

`checkHistoricalGovernanceApprovals` tells you what old approvals show: how many signatures verify, for how many principals, and what they never covered. It gives no verdict. If you have to keep running on old approvals for some time, that is your own decision, and the SDK does not support it with any guarantee.

## The signed form

An approval signs the RFC 8785 JCS bytes of these members, in UTF-8, with Ed25519. `governanceApprovalSignContent` returns the exact text.

```json
{
  "domain": "aps:governance-approval:v1",
  "governanceDomain": "example/prod",
  "transition": {
    "from": { "sequence": 7, "digest": "sha256:..." },
    "to": { "sequence": 8, "digest": "sha256:..." }
  },
  "policy": { "revision": "2026-12-27.1", "digest": "sha256:..." },
  "approver": { "principalId": "alice", "publicKey": "..." },
  "approvedAt": "2026-12-27T09:00:00Z",
  "expiresAt": "2026-12-27T17:00:00Z"
}
```

- `from` is `null` for a first establishment.
- The object is closed. An approval with a missing or an unknown member does not count, and neither does one with another `domain`.
- Every digest is `sha256` over the JCS bytes of `{ "domain": tag, "value": value }`. The tags are `aps:governance-artifact-digest:v1` and `aps:governance-policy-digest:v1`.
- The artifact digest covers every member except `content`, which `contentHash` stands for, and the issuer's `signature`. Unknown members and members that are `null` are covered. The issuer's own signature leaves out members that are `null`, so two artifacts can share a signature and never a digest.
- The policy digest covers the whole policy object, and a policy with an unknown member is not used.
- Keys in policies and approvals are 64 lower case hexadecimal characters. The `issuer` of an artifact keeps its published format, which allows upper case, and is compared without regard to case. Times are RFC 3339 with a time and `Z` or an offset, and at most nine digits after the second. They are compared to the millisecond, and further digits are cut off.
- Artifacts, policies, states and approvals have to be plain JSON data: no accessors, no class instances, no unpaired surrogates, no integers outside the safe range, at most 64 levels deep. `-0` is read as `0`. An approval that breaks this does not count and gets the reason `NOT_USABLE`, and the others are still read.
- The stored digest leaves out the issuer's `signature`, so a stored artifact whose signature was damaged later is still the same rules. The SDK checks the signature when it authorizes or adopts an artifact.
- States and approvals are closed too. One with an unknown member is not used.
- One key cannot stand for two principals, also not once as an issuer and once as an approver. Such a policy is not used.

A digest shows that two parties mean the same data. It does not show that they read it the same way. Other implementations have to agree on the list above, and on what each member means, before they accept each other's approvals. [`governance-transition-v1.json`](https://github.com/agent-passport-system/agent-passport-system/blob/main/fixtures/governance-transition/governance-transition-v1.json) holds test cases with the expected answers and signed bytes.
