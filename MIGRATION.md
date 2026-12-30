# 10.0.5: a Cycles permit must match the decision of its reserve

If you don't verify Cycles permit receipts with their evidence envelope, there is nothing to change. No call has a new argument.

With an envelope, a permit is now refused in these cases:

| Reserve envelope | Reason | Start of `detail`, or `correspondence.field` |
|---|---|---|
| `payload.reserve.request` is missing or isn't an object | `EVIDENCE_CORRESPONDENCE_FIELD_MISSING` | `payload.reserve.request` |
| `dry_run` is present and isn't a boolean | `EVIDENCE_CORRESPONDENCE_FIELD_MISSING` | `payload.reserve.request.dry_run` |
| `dry_run` is `true` | `EVIDENCE_CORRESPONDENCE_MISMATCH` | `payload.reserve.request.dry_run` |
| `payload.reserve.response.decision` is missing, empty or isn't text | `EVIDENCE_CORRESPONDENCE_FIELD_MISSING` | `payload.reserve.response.decision` |
| The decision differs from the permit's | `EVIDENCE_CORRESPONDENCE_MISMATCH` | `decision` |

- A request that leaves out `dry_run` is a real reserve and is still accepted.
- An envelope you fetch through `resolveEvidence` is reported in `correspondence`. `verify.valid` can still be `true`, so check that `correspondence.status` is `matched`.
- If you store envelopes, keep the whole signed envelope, with `request`.
- Amount, action and server identity are still not compared. Denial receipts get no correspondence check, and release receipts are checked as before.

# 10.0.4: a spend reservation counts until you end it

The advisory is [GHSA-jrh2-4gv2-77j2](https://github.com/agent-passport-system/agent-passport-system/security/advisories/GHSA-jrh2-4gv2-77j2). If you don't call `reserveSpend` on a storage backend, there is nothing to change.

**1. End every reservation yourself.** The lifetime no longer does it. Keep the reservation ID.

| What you know about the action | Call |
|---|---|
| It used the reserved amount | `commitSpend` |
| It is established that the action did not use the reserved amount and can't use it later | `releaseSpend` |
| Anything else, for example after a timeout or when only one of the two is known | Nothing yet. The amount must stay counted |

A reservation that you keep and never end blocks its capacity until the backend is discarded. If the transaction that made it rolls back, the reservation is gone and its capacity is free again. State is in memory, so a restart also loses the committed spend.

**2. Code that relied on the lifetime.**

- `commitSpend` now returns `true` after the lifetime. It still returns `false` for a reservation that was already committed or released.
- `reserveSpend` can be refused where it succeeded before, because older reservations still count.
- A lifetime of 0 holds capacity like any other.
- `pruneExpired` reports 0 reservations.

**3. Rules that already applied and are now documented.**

- The limit is checked when you reserve. If you store a delegation again under the same ID with a lower limit, open reservations can still be committed.
- Storing a delegation under an existing ID keeps that ID's reservations and committed spend, even if the recipient changes. Use a new ID for a separate budget.
- Inside `transaction()`, a reservation, commit or release is provisional until the outermost transaction succeeds. End the transaction before you start the action. A rollback can't undo an action.
- Amounts are JavaScript numbers. For exact limits, use whole units such as cents. With decimals, 0.1 and 0.2 don't fit a limit of 0.3.

**Check earlier records.** Upgrading doesn't restore spend that an earlier version did not record. If a `commitSpend` returned `false`, compare your records with the payments that were made.

# 10.0.3: more x402 settlements stay unresolved

The advisory is [GHSA-49x7-34qf-6982](https://github.com/agent-passport-system/agent-passport-system/security/advisories/GHSA-49x7-34qf-6982).

`submitPayment` now returns `unknown` where it returned `refused` when the facilitator answers `success: false` and names a transaction, or gives the reason `settlement_pending`. Code that already handles `unknown` needs no change. Code that treats `!outcome.settled` as a failure compiles and is wrong, because the payment may have settled. Switch on `outcome.settlement`.

Without an `attemptStore`, an unresolved settlement is lost on restart. With one, `recoverOpenAttempts` loads it again as unresolved, without the transaction the facilitator reported.

**Upgrade compatibility:** Applications upgrading from versions before 8.2.0 must review their settlement handling. An unresolved settlement is neither a confirmed payment nor a definite refusal. Some TypeScript consumers will also need to update their code to account for the new settlement outcome and invoice status.

**Check earlier records.** Upgrading doesn't correct records that an earlier version wrote. Compare failed x402 invoices with your facilitator's records or the chain.

# 10.0.2: approvals cover the change

**This patch release breaks some calls on purpose.** An application that updates automatically can refuse to load its rules until you follow the table below.

Two problems in governance changes are fixed. Both exist in every release from 1.15.0 to 10.0.1.

- `loadGovernanceArtifact` took the kind of change from the issuer. A removal without a label loaded with no approvals.
- An approval signed an artifact ID and a content hash, and not the change. Genuine approvals could be used again for another predecessor, type, lifecycle, date, issuer or system.

**Installing this release does not give your application the new guarantee.** There are four different states:

1. **The package is installed.** Changes that need approvals stop loading through `loadGovernanceArtifact`, whatever approvals they carry.
2. **You keep using `loadGovernanceArtifact`.** It still loads changes your policy does not guard and changes your own comparison finds harmless. Its `valid` is not an authorization.
3. **You move to `authorizeGovernanceTransition`.** Each change is checked against the state you supply.
4. **Your application enforces the answer.** It stores the state, commits with a compare and set, and keeps checking while it runs. The SDK cannot check that it does.

| If you call `loadGovernanceArtifact` | Now |
|---|---|
| for a change that needs approvals | `valid` is false. Collect new approvals and use `authorizeGovernanceTransition` |
| for a first load | Pass `null` as the third argument. Leaving it out no longer means that nothing is in force, and a policy that guards removals then refuses the load. The default policy does. A policy without that guard still loads it |
| at a restart, for rules already in force | Do not load them again, because that is not a change. Keep them where the issuer cannot write, and check them with `adoptGovernanceState` once and `checkGovernanceInForce` at each start. `verifyGovernanceArtifact` checks them without a stored state. With `null`, an artifact that names a predecessor needs the approvals of a removal, so it is refused |
| for a harmless change | Add `classifyChange` to the policy, with your own comparison of the old and new rules |
| for the same rules with a new version | Nothing, if the type, issuer, lifecycle, metadata and unknown members are also the same. The dates and the issuer's flags are not compared. A `breaking` flag or a weakening label still asks for approvals |
| with `blockWeakeningWithoutApproval: false` | Nothing, unless `requireApprovals` or a `breaking` artifact asks for approvals. Changes are not guarded otherwise |

A policy that leaves out `requireApprovalsForRemoval`, `requireApprovalsForWeakening` or `blockWeakeningWithoutApproval`, for example one read from JSON, now gets the documented defaults 2, 1 and true. Before, the guard was off.

`approverPrincipals` in this policy has no effect any more. `approverAuthority: 'established'` is not returned.

**To move an existing system:**

1. Review the rules you run today by hand, and above all every change that loaded without a label or on old approvals. This release does not confirm them.
2. Record them once with `adoptGovernanceState`. It refuses rules whose issuer signature does not verify or whose dates have no time and offset. Have those signed again first. This is a starting point and not an authorization of those rules, and the mark stays on every later state.
3. Store the state where the issuer cannot write, and give it a compare and set. Store exactly the artifact that was authorized, and compare its digest with the state before the transaction ends.
4. Write the new policy: a name for the system, a revision, issuers and approvers with their principals, and the longest approval window.
5. Ask the approvers to sign again with `approveGovernanceTransition`. Old approvals cannot be converted.
6. Before each decision that depends on the rules, or at an interval you can justify, read the state again and call `checkGovernanceInForce`. A check at the start of a process does not cover what is committed later.

[Governance transitions](docs/governance/transitions.md) has a complete example and the list of duties.

# 10.0.1: name the parties you trust

Five checks now need to know whom you trust. Take the values from your own records, never from the
artifact being checked. Until you supply them, the approvals, named permits, endorsements and witness
answers in the table do not count.

| If you call | Add |
|---|---|
| `loadGovernanceArtifact` with approvals | `approverPrincipals: { [approverPublicKey]: principalId }` in the policy |
| `checkDataFlow` with names as principal ids | `resolvePrincipalKey: id => publicKey` |
| `checkDataFlow` with public keys as principal ids | Nothing |
| `verifyAgentIdentitySync` or `verifyAgentIdentity`, when you rely on `principal_endorsed` | `trustedPrincipals: { [principalId]: [publicKey] }` in the config |
| `createWitnessPool` | `trustedWitnesses: { [witnessId]: { publicKey, provider, modelFamily } }` |
| `createAttestation` | `pool`, so that the answer is signed for that pool and question |
| `validateTaskUnit` | Nothing. Compare `unit.brief.createdBy` with the operator you accept |

**Witness answers.** Answers made by earlier releases still verify as signatures and never count toward
consensus, because they do not say which question they answer. Collect them again. Earlier releases refuse
the new answers, so update witnesses and evaluators together. The binding shows which pool and question an
answer was given for. It does not show that the answer is recent or still true, and nothing in the pool
expires. If you need a current answer, decide how old an answer may be, compare each `timestamp` with
your clock, and open a new pool for each decision. The witness writes the timestamp itself, so a new pool
is the stronger limit.

**Task units.** A unit with evidence and no assignment is now refused. Assign the agent first. `getTaskStatus`
still reads what the records say and verifies nothing, so call `validateTaskUnit` before relying on a status. Every record
needs its required top-level fields, role names have to be text, and a review needs a numeric score and
threshold. This is not a full schema check: the contents of `metadata` and `metrics`, and the type of fields
the check only carries, are what the signer wrote. A missing list of records still counts as an empty one.
In compatibility testing, a complete task unit generated with each of the 146 previously published npm
versions that provide the task API passed the new validator.

**Receipts.** Upgrading alone changes nothing for code that reads only `valid` from `verifyReceiptContext`, or
only `verdict` from `verifyOffline`. Those keep their earlier meaning: no check that ran failed. Before
relying on a receipt, supply `trusted_signers` and `expected_action` and require
`valid && coverage === 'complete'`, or `verdict === 'accept' && contextCoverage === 'complete'`. Budget
values have to be `bigint` and policy versions whole numbers, or the check counts as unresolved.
Even then, verify the signed delegation chain separately, because the receipt carries only the chain's root.
The expiry check asks whether the receipt was issued before the delegation expired, not whether the
delegation is in force now.

Review earlier decisions that relied on these five results.

# 10.0.0: approvals are signed and checked in full

`evaluateApprovalRequest` could report an approval that nobody authorized had given. Every
approval decision made with an earlier release should be reviewed, and every approval still
open must be collected again. Signatures in the earlier format are never counted. There is
no compatibility option.

The three approval functions now take a context: the policy, and the complete action. Whoever
creates, signs or evaluates an approval supplies both from a source they trust, not from the
stored request.

```ts
const context: ApprovalContext = {
  policy: {
    policyId: 'escrow-release', revision: '7', type: 'sequential', sequentialOrder: ['ops', 'treasury'],
    officeHolders: officeHoldersFromCharter(charter, { expectedContentHash: trustedCharterHash }),
    timeoutAction: 'deny', timeoutSeconds: 3600,
  },
  action: { subject: 'escrow_1', subjectType: 'escrow_release', content: { amount: '100', currency: 'USD' } },
}
let request = createApprovalRequest(context, requesterPublicKey)
request = addApprovalSignature(request, context, opsPrivateKey, opsPublicKey, 'board', 'ops')
request = addApprovalSignature(request, context, treasuryPrivateKey, treasuryPublicKey, 'board', 'treasury')
const { evaluation } = evaluateApprovalRequest(request, context)
```

| Before | Now |
|---|---|
| `createApprovalRequest(policyId, subject, subjectType, requestedBy, timeoutSeconds)` | `createApprovalRequest({ policy, action }, requestedBy)`. The policy sets the timeout |
| `addApprovalSignature(request, privateKey, publicKey, keyClass, officeId?)` | `addApprovalSignature(request, { policy, action }, privateKey, publicKey, keyClass, officeId?)` |
| `evaluateApprovalRequest(request, policy)` | `evaluateApprovalRequest(request, { policy, action })` |
| `approvalSignContent(request)` | `approvalSignContent(request, signerFields)` |

- `role_required` and `sequential` policies need `officeHolders`, and `unanimous` policies need
  `eligibleKeys`. Without them nobody can sign and the request stays pending.
- Every policy needs a `revision`. Use a new value each time the policy takes effect, also when
  the same text or an earlier signer returns, and never reuse one. Read it from the store that
  decides which policy is in force. The SDK cannot detect a revision that was not changed.
- Any change to the policy, its revision, its signers or the action needs fresh signatures. That includes a
  holder whose term ends while signatures are being collected.
- `action.content` must be plain JSON data and must not be empty. Put the complete terms in it.
- A request is open from `requestedAt` up to, and not including, `expiresAt`, both for signing and
  for evaluating. A signature dated outside that window, or later than the evaluator's clock, is
  not counted. Keep the clocks of requesters, signers and evaluators synchronized. The dates are
  what the signers claimed, not independently verified time.
- Collect `sequential` signatures one after another. Each signer signs a digest of the
  signature before, so signatures collected in parallel are refused.
- A stored `ApprovalRequest` has two new fields, `policyDigest` and `actionDigest`, and an
  `ApprovalSignature` may have `previousSignature`. Keep them when storing a request.
- `evaluateThreshold` counts one key once across all classes. A charter, amendment or approval that
  reached its threshold by counting the same key in two classes no longer verifies and needs a
  signature from another eligible key.
- The class on a charter or amendment signature is still a claim that is not signed. Where the class
  matters, list each key in one class only and do not let an eligible signer be the proposer.
  Approval signatures do cover the class.
- `evaluateThreshold` no longer reports a policy as met when it requires no signature. This
  also applies to charters and amendments.

## What the application still has to do

An approval is evidence that the named keys approved the policy and the action content the
application supplied. The SDK cannot show that the application supplied every relevant term, or
that it carried out exactly that action. The application must:

- evaluate again immediately before acting, against the policy, revision and signers in force then
- keep rejections in a store it trusts, because the request's status is not signed
- record each request ID and act on an approval at most once
- make sure that different keys belong to different people where the policy depends on it
- keep the requester's key out of the policy where nobody may approve their own request, because
  the SDK counts the requester like any other eligible signer
- carry out `timeoutAction`, `onTimeout` and `reevaluateOnRevocation` itself. The SDK does not read them
- take an amendment's `effectiveAt` and `status` from a source it trusts, because amendment
  signatures do not cover them

# 9.0.0: budget reservations take a verified chain

Authority budget reservation now enforces prior verification at runtime. Share one
configured verifier between verification, selection and the ledger. Replace array
arguments to `reserve` with the handle returned by successful verification.

```ts
const verifier = createAuthorityChainVerifier({
  policyId: 'application-policy-v1',
  revocationSourceId: 'application-revocations',
  now: () => new Date().toISOString(),
  resolveVerificationKey,
  trustRoot,
  resolveRevocation,
})
const ledger = new InMemoryAuthorityBudgetLedger(verifier)
const checked = verifyAuthorityChainForBudget(rawChain, verifier)
if (checked.ok) {
  const reservation = ledger.reserve(checked.chain, actionRef, unit, amountString)
}
```

Use `verifier` in `ChainSelectionInput` in place of `options`. Its identity must match
the ledger's verifier even when policy/source identifiers have equal text. Create a new
verifier identity when policy changes. Configured callbacks and the clock are captured
once, so create a new verifier when replacing them.

Handles expose deeply readonly, frozen `records` and `context`. They are local to the
producing module instance. After transport or copying, verify the records locally to
obtain a handle for the consuming ledger. The result-only
`verifyAuthorityDelegationChain` keeps its existing contract and does not issue handles.

Custom `AuthorityBudgetReserver` implementations must accept `VerifiedAuthorityChain`
and call `consumeVerifiedAuthorityChain(candidate, verifier, { now })` before reading
records, returning idempotent success or changing state. On success use only the helper's
frozen registered records. On failure return its code without changing state.

The reference ledger accepts optional `{ now, maxVerificationAgeMs }` constructor options.
Its default clock returns Date-based ISO timestamps. It rejects unregistered input with
`AUTHORITY_UNVERIFIED`, another verifier's handle with `AUTHORITY_CONTEXT_MISMATCH`, and
an invalid clock, rollback before `verifiedAt`, time outside `[validFrom, validUntil)` or
an exceeded configured verification age with `AUTHORITY_STALE`. These checks run before
idempotency, including retries of an existing action. Existing footprint, conflict,
cancellation, dispatch, commitment and shared-ancestor accounting rules remain in place.

`evaluatedAt` is the verification evaluation time and `verifiedAt` is its completion
time. `validFrom` and `validUntil` intersect all members' windows. Revocation query
start/completion times record when the configured source was queried. Source observation
time and revision remain null because the resolver does not supply them. No freshness
assurance is inferred. `markDispatched` does not verify the chain. Before dispatch, the
caller must verify the chain again to check current authority and revocation.

# 8.2.2: timestamps read as real instants

Attribution and settlement timestamps must name a real instant: fields in range, no day
past the end of its month, no hour 24 and no second 60. `aggregateAttributionPrimitives`
throws on any other value and `verifySettlementRecord` reports it as malformed. Every axis
period in a settlement record must equal the record period.

The `apsToAp2*Mandate` converters throw when `policy_context.valid_until` is missing, when
either bound is present but not an RFC 3339 instant, or when `valid_from` is later than
`valid_until`. Validate the delegation first, or catch the error. `verifyAp2Mandate`
rejects a mandate whose `iat` is later than its `exp`, whose bounds are not integer seconds
in RFC 3339 range (a millisecond value is out of range), or whose envelope timestamp is not
an RFC 3339 instant. `clock_skew_seconds` must be a finite non-negative number. AP2 bounds are seconds from 1970 up to the end of 9999, so a `valid_from` before 1970 can no longer be converted.

`checkClockSkew` has a new verdict, `malformed`. Treat any verdict other than `valid` as a
rejection.

# Migration to 8.2.1: second 60 rejected in every timestamp

Delegation, revocation, receipt-core, action-reference and external action-ref
timestamps must use seconds 00 through 59, as draft-pidlisnyi-aps-04 sections 4.3 and
5.2 require. Month-end `23:59:60` values that releases up to 8.2.0 accepted are rejected
from 8.2.1. Producers that emit from a platform clock never produce second 60. A record
already signed with second 60 cannot be repaired in place: changing the timestamp
changes the signed bytes and needs a new signature, and an external action-ref computed
over such a timestamp has no replacement digest.

# Migration to 8.0.0: Cycles receipt to envelope correspondence

Correspondence applies to permit and release receipts verified with an envelope,
supplied through `options.evidence` or fetched by the `*WithEvidence` verifiers.
Denials get no correspondence check. The receipt shape checks below apply to
every Cycles verifier, with or without an envelope, and the evidence-result
hardening applies to every `*WithEvidence` verifier, denials included.

## What changed

`verifyCyclesPermitReceipt`, `verifyCyclesReleaseReceipt` and their `WithDID`
forms now check, after the hash binding and the envelope signature, that the
supplied envelope is the event the receipt references:

- a permit receipt needs a `reserve` envelope whose
  `payload.reserve.response.reservation_id` equals the receipt's `reservation_id`
- a release receipt needs a `release` envelope whose
  `payload.release.reservation_id` equals the receipt's `reservation_id`
- the envelope's single payload variant must agree with its `artifact_type`

A previously valid result becomes `valid: false` with one of two new reasons:

- `EVIDENCE_CORRESPONDENCE_FIELD_MISSING` when a field the check needs is absent
  or malformed (the envelope's `artifact_type`, its payload variant, that
  variant's reservation_id, or the receipt's own `reservation_id`)
- `EVIDENCE_CORRESPONDENCE_MISMATCH` when the stage differs, the payload variant
  disagrees with `artifact_type`, or the reservation_id differs

`detail` names the field. A match means stage and reservation_id agree. Amount,
unit, action and server identity are not compared.

Permit and release verification first captures the receipt and any envelope
as their canonical JSON, the form the hash and the signatures cover, parsed into
prototype-free records. Every check then reads only that capture. A value
reachable by JavaScript property lookup but absent from that form (inherited,
non-enumerable, on `Object.prototype`, or inside a non-JSON container such as a
`Date`) counts as missing. Which stage is required comes from the verifier you
call, never from a field of the input.

If capture fails, verification stops with a structured result and reads nothing
further. A receipt with no canonical JSON form is `SIGNATURE_INVALID`, also when
no envelope is supplied. A supplied envelope with none is
`EVIDENCE_REF_HASH_MISMATCH`. A fetched envelope with none resolves as
`malformed`. Previously such inputs could throw. Plain parsed JSON is
unaffected.

The permit and release verifiers read each supported option once, by ordinary
property lookup as before, so options supplied through a prototype or as
non-enumerable properties still apply. A receipt whose `cycles_evidence` or
`scope_of_claim` is not an object is `MISSING_REQUIRED_FIELD`, and on the permit
and release `WithEvidence` paths a non-object evidence reference is reported
`malformed` without being resolved. The `scope_of_claim` check applies to all three receipt
kinds.

On every `WithEvidence` path, a resolver failure can only report a failure
status (`not_found`, `unreachable` or `malformed`). Any other reported status,
including `matched`, becomes `malformed`. Correspondence and signer authority read
only an envelope the resolution result itself carries, and correspondence also
requires `evidence.resolved === true`. A resolver answer counts only through its
own properties: success needs its own `ok: true` and its own `envelope`, and a
non-object answer is `malformed`. A key resolver answer likewise needs its own
`ok: true` and its own string `publicKeyHex` before signer authority can be
`authentic`, and a non-object answer is `signer_resolution_failed` rather than an
exception. The evidence descriptor is a prototype-free object. Prototype-free objects
(`evidence.envelope` on permit and release paths, and the descriptor) have no
`hasOwnProperty` method and do not compare equal to ordinary objects under
prototype-sensitive deep equality. Compare their fields instead.

The `*WithEvidence` results gain a `correspondence` field evaluated on the
fetched envelope when resolution matched. It is additive: `verify`, `evidence`
and `authority` keep their meanings, so a receipt can verify while
`correspondence.status` is `mismatch`. New exported type:
`CyclesEvidenceCorrespondence`. For permit and release receipts,
`evidence.envelope` is now the captured record that was hashed and checked, a
new prototype-free object rather than the one your resolver returned. Read its
fields directly, or use `Object.prototype.hasOwnProperty.call`, since it has no
`hasOwnProperty` method of its own.

## What to do

- If you pass `options.evidence`, pass the envelope of the event the receipt
  references, not a later or earlier stage of the reservation.
- If you match on `reason`, handle the two new values.
- If you use the `*WithEvidence` paths, `verify.valid` covers the receipt alone.
  To accept a permit or release receipt together with its fetched envelope,
  require `verify.valid`, `evidence.status === 'matched'` and
  `correspondence.status === 'matched'`. For a denial, `correspondence` is always
  `not_applicable`, so require only the first two. None of these establishes that the
  envelope's signer is authorized. When your claim needs that, also require the
  `authority` disposition you accept (for example `authentic`).

# Migration to 8.0.0: external action-ref v1 input checks

This applies only to callers of `computeExternalActionRefV1`, the external
cross-ecosystem `action_ref` v1 helper. The APS-native `computeActionRef` and
every other export are unchanged.

## What changed

`computeExternalActionRefV1` now rejects, with an error containing
`OUT_OF_PROFILE_DOMAIN`, two kinds of input it used to hash:

- a non-ASCII `agentId`, `actionType` or `scope`
- an empty `scope`

Every other rejection by the helper also gains the `OUT_OF_PROFILE_DOMAIN`
marker at the start of its message. The text after the marker is unchanged.
Digests for inputs that are still accepted are unchanged.

New export: `parseExternalActionRefV1Preimage(json)` parses serialized preimage
bytes and rejects duplicate keys and a non-object top level.

## What to do

- If you pass user text or display names as `actionType` or `scope`, map them
  to an ASCII label before calling the helper, or handle the error.
- If you used `""` for "no scope", pass a non-empty label instead. Any
  `action_ref` you computed over an empty or non-ASCII value cannot be
  reproduced by a verifier that follows the pinned profile.
- If you parse preimages from the wire, use `parseExternalActionRefV1Preimage`
  instead of `JSON.parse`, so duplicate keys are refused.
- If you match on error wording, match on `OUT_OF_PROFILE_DOMAIN`.

# Migration from v1.x to v2.0

v2.0 separates the Agent Passport protocol (public SDK) from the reference
gateway implementation.

> **Correction (December 2026).** Earlier versions of this guide said that
> moved code lives in an `@aeoess/gateway` package. That package is not
> available through the public npm registry. The moved code is source in the
> gateway repository (github.com/agent-passport-system/agent-passport-gateway), which is not
> published to npm. The gateway repository, the hosted gateway service and
> this SDK are separate things, and the SDK is the supported package. Where this
> guide shows an "After" import, it points at that source, not at a package
> you can install.

## TL;DR for most consumers

If you only use the core protocol primitives — `createDelegation`,
`verifyDelegation`, `subDelegate`, `scopeAuthorizes`, `scopeCovers`,
`createReceipt`, `verifyReceipt`, `verifyRevocation`, passport creation and
verification, any crypto primitive, or any type export — **nothing changes**.
Upgrade to v2.0 and keep using the same API.

What moved is the stateful, product-side half of the system: long-running
registries, analytics, workflow state machines, and compliance automation.
Those live in the gateway repository now (source only, not published to npm).

## What stayed in the SDK (preserved signatures)

### Delegation & authority
- `createDelegation`, `verifyDelegation`, `subDelegate`
- `scopeAuthorizes`, `scopeCovers`
- `createReceipt`, `verifyReceipt`, `verifyRevocation`
- All delegation, scope, receipt, and revocation **types**

Note: `verifyDelegation` is now a pure signature + expiry + notBefore check.
Revocation status is drawn exclusively from `opts.cachedRevocationState`.
Without a cached state, `revoked=false`. Cascade semantics require a
`DelegationStore` from the gateway repository (source only, not published to npm).

### Crypto & identity
- All Ed25519 / did:key / did:web / SPIFFE primitives
- All JWS / JWKS / rotation-chain functions
- Passport issuance, verification, VC/VP export

### Reputation primitives
- `computeEffectiveScore`, `createScopedReputation`
- `DEFAULT_K`, `MAX_SIGMA`, `INITIAL_MU`, `INITIAL_SIGMA`, `SCARRING_PENALTY`
- Tier definitions, `resolveAuthorityTier`, `classifyEvidence`
- `DEFAULT_PROMOTION_REQUIREMENTS`, `meetsPromotionRequirements`
- `updateReputationFromResult`, `applyTemporalDecay`

### Attribution primitives
- Merkle tree construction, proofs, `traceBeneficiary`
- `AttributionReceipt`, `signAttributionConsent`, `verifyAttributionConsent`
- `createAttributionReceipt`, `checkArtifactCitations`

### v2 primitives
- `signAttestation`, `assessV2AttestationQuality`
- `STOPWORDS`, `extractKeywords`, `computeSemanticDrift` (pure math)
- `evaluateSemanticConstraints` (pure predicate)
- `validateV2UncertaintyCompliance`
- `isV2MigrationFactorCompatible`
- All v2 types
- `human-escalation` module (kept whole — no state)
- `delegation-v2`, `emergency-v2`, `outcome-v2` modules (kept whole)
- `wallet-binding`, `provisional-statement`, `attribution-consent`,
  `attribution-settlement`

### Adapters (pure primitives)
- `a2a`, `adk`, `crewai` (v2 IBAC-pattern), `langchain` (v2 IBAC-pattern)
- `mcp`, `gonka`, `ibac`, `ibac-cedar`, `openshell`

### Credential check
- `verifyOnAccept`, `evaluateCredentialCheck`, `resolveCheckMode`
- `AcceptanceStamp`, `CredentialCheckMode`, `CredentialCheckPolicy`,
  `CredentialCheckResult`, `CredentialCheckDenialCode`

## Shape changes within preserved primitives

Some primitives stayed in the SDK but changed field-level shape.
Surfaced in response to partner cross-version compat tests (MoltyCel,
issue #16). Field-level diffs are enumerated here so consumers parsing
v1 output structures can port their parsers cleanly.

### Wallet binding: `wallet_ref` field diff (v1 → v2)

The `wallet-binding` primitive is preserved in v2, but the shape of the
`wallet_ref` record (the per-wallet entry inside `passport.bound_wallets`)
changed. Consumers that parse `wallet_ref.signature` or `wallet_ref.nonce`
from v1 attestations will see those fields missing in v2 output.

| Field | v1.x | v2.x | Notes |
|---|---|---|---|
| `address` | ✓ | ✓ | preserved |
| `chain` | ✓ | ✓ | preserved |
| `signature` | ✓ | removed | v1 field: raw wallet signature over nonce |
| `nonce` | ✓ | removed | v1 field: challenge bytes |
| `binding_signature` | — | added | v2 field: passport-key Ed25519 signature over the canonical binding payload (hex) |
| `bound_at` | — | added | v2 field: ISO 8601 timestamp, part of the canonical binding payload |

The semantic shift is intentional and strengthens the primitive: v1
bound wallets with a raw wallet signature (any holder of the wallet
key could produce one); v2 binds wallets with a passport-key signature
over a canonical binding payload (only the passport holder can produce
one, and the binding is cryptographically attributable to the identity
that made it).

**Verifier API reminder.** `verifyBoundWallet` takes positional
arguments, not a config object:

```ts
verifyBoundWallet(
  passport: SignedPassport,
  chain: WalletChain,
  address: string
): boolean
```

Returns `true` for any wallet currently bound to the passport.
Passing a config object (e.g. `verifyBoundWallet({ passport, chain,
address })`) will fail the internal lookup because the positional
slots for `chain` and `address` are `undefined`. The asymmetry with
`bindWallet` (which does accept a config object) is resolved in
v2.1.0 — both forms supported.

### Verdicts that used to stand in for "not checked"

Four verification surfaces returned a permissive verdict when a check had
not run. Each now separates "checked and passed" from "not checked", and
each fails closed where it used to fail open. Consumers that relied on the
permissive reading have to state their trust posture explicitly.

| Surface | Was | Is |
|---|---|---|
| `verifyApsTxt(doc)` with no public key | `{ valid: true, errors: [] }` | `{ valid: false, signatureChecked: false, reason: 'UNSIGNED' }` |
| `verifyDelegation(d, { revocationCheckPolicy: 'fail_closed' })` | identical to `fail_open`; accepted absent and stale revocation evidence | admits only against evidence present and inside `cacheGraceMs`; result carries `revocationEvidence` |
| `verifyAgoraMessage(msg, registry)` for an unlisted author | `{ valid: true, errors: ['Author not found in agent registry'] }` | `{ valid: false, signatureValid: true, knownAgent: false }` |
| `evaluateRequest(passport, opts)` with no trust anchors | admitted the self-signed passport | denies with `UNTRUSTED_ISSUER` unless `trustedIssuers` is non-empty or `allowSelfSigned: true` |
| the MCP, LangChain, CrewAI, Gonka and A2A gates with no trust anchors | admitted, ran the tool, minted a success receipt | deny unless `trustedIssuers` is non-empty or `allowSelfSigned: true` |
| `verifyDelegation` with `cacheGraceMs: Infinity` and an unparseable `checkedAt` | graded `fresh`, satisfied `fail_closed` | graded `stale`, refused |
| `verifyDelegation` with a typo'd policy such as `'FAIL_CLOSED'` | silently meant `fail_open` | throws |
| any gate with `trustedIssuers: {}`, `new Set([...])`, `NaN`, `0` or `true` | admitted everyone silently | denies with a reason naming the option |
| `verifySocialContract` with a malformed `trustedIssuers` | discarded the option; `overall: true`, `issuerErrors: []` | `issuerChecked: true`, `issuerTrusted: false`, `overall: false`, `issuerErrors` names the option (5.0.1) |
| `verifyPassport` with a malformed `trustedIssuers` | ignored it, kept `valid: true` | `valid: false`, error names the option |
| `GovernanceLoadPolicy.allowedIssuers: []` | skipped the check, admitted any issuer | admits none; write `['*']` (`ANY_ISSUER`) alone for wildcard trust |

Porting notes:

- Reading an aps.txt without authenticating it is `parseApsTxt`, which is
  what it was always for. `verifyApsTxt` is not a parser. Its `strict`
  option and `VerifyApsTxtOptions` are removed: once the unsigned verdict
  became unconditional, `strict` changed only the length of the `errors`
  array, and a security-shaped option that cannot change a security outcome
  is the thing this work exists to delete.
- A caller who wants the old `fail_closed` behaviour wanted `fail_open`;
  say so. A caller who genuinely wants fail-closed revocation has to supply
  `cachedRevocationState` from a live source. The posture is selectable
  from `subDelegate`, `createReceipt`, `verifyOnAccept`, `consultAdvisor`
  and the LangChain, CrewAI, Gonka and MCP adapters through a `revocation`
  field, all defaulting to `fail_open`.
- `evaluateRequest` on a closed network or a development gate takes
  `allowSelfSigned: true`. Every admit made that way carries the verifier's
  self-signed warning in `GateDecision.warnings`, which the gate used to
  discard.
- **Trust anchors must be an ARRAY of key strings.** A Set, a Map, an object
  or a bare key string is now a configuration error that denies, where it used
  to disable the issuer check silently. If you hold anchors in a Set, pass
  `[...mySet]`. `normalizeTrustAnchors` is exported if you want to validate a
  value before handing it over. In 5.0.0 this held at `verifyPassport`,
  `checkPassportTrustPosture`, the five adapter gates and the relying-party
  middleware, but NOT at `verifySocialContract`, which was a third reader of
  the option and was missed; the 5.0.0 release closes it. If you read
  `TrustVerification.overall` — deprecated, and the field this affected — a
  malformed anchor list used to leave it `true`.
- **The same posture is now required at the five adapter gates.** If you call
  `governMCPToolCall`, `governLangChainTool`, `verifyCrewMember`,
  `verifyGonkaHost` or `verifyA2AIdentity`, add `trustedIssuers: [...]` or
  `allowSelfSigned: true` to the config. Without one they deny, because a
  signature that verifies under a key the passport itself supplied is a
  self-issued claim of authority, not an authorization. The rule is one shared
  function, `checkPassportTrustPosture`, exported from the package root for
  anyone building their own gate.

### allowedIssuers: how the wildcard behaves under the spread idiom

An earlier draft of this note said that "only a policy that hand-wrote
`allowedIssuers: []` changes meaning". **That was wrong and it was the more
dangerous half of the change.** `'*'` survives array concatenation, so the
idiom an operator uses to HARDEN a policy

```ts
{ ...DEFAULT_LOAD_POLICY,
  allowedIssuers: [...DEFAULT_LOAD_POLICY.allowedIssuers, myKey] }
```

produced `['*', myKey]`, which admitted every issuer. The operator's own key
was appended to a list that no longer restricted anything. `tests/governance.test.ts`
spreads the default at eight sites, so the idiom is native to this codebase.

The wildcard is now honoured ONLY as the sole entry. Naming any issuer
alongside it means the operator named issuers, so the list is read as a
closed allowlist of the named ones and the ignored wildcard is reported in
`GovernanceVerification.warnings`. Every idiom now lands where it reads:

| Policy | Admits |
|---|---|
| `DEFAULT_LOAD_POLICY` | any issuer (unchanged) |
| `{...DEFAULT, allowedIssuers: [...DEFAULT.allowedIssuers, k]}` | **only `k`** |
| `{...DEFAULT, allowedIssuers: [k]}` | only `k` |
| `{...DEFAULT, allowedIssuers: []}` | nobody |
| `{allowedIssuers: ['*']}` | any issuer |

### Type-level breaks

Result interfaces gained required members. Code that READS these results is
unaffected. Code that CONSTRUCTS one, which in practice means test doubles,
mocks and re-implementations, must add them.

| Interface | Added / changed |
|---|---|
| `AgoraVerification` | required `signatureValid`, `registryChecked` |
| `VerifyApsTxtResult` | required `signatureChecked` |
| `GovernanceVerification` | required `warnings` |
| `TrustVerification` | required `issuerChecked`, `issuerTrusted`, `issuerErrors`, `structurallyValid`; `identity` gained required `warnings`; `overall` is an accessor that emits a `DeprecationWarning` |
| `GateDenyReason` | union widened with `UNTRUSTED_ISSUER`; an exhaustive `switch` over it no longer compiles without a new branch |
| `DelegationStatus` | optional `revocationEvidence` |
| `VerificationResult` | optional `issuerTrustChecked`, `selfSignedAccepted` |
| `VerifyApsTxtOptions` | **removed**, along with the third parameter of `verifyApsTxt` |

### Still open: verifyPassport and self-signed passports

`verifyPassport(signed)` with no `trustedIssuers` still returns `valid: true`
for a self-signed passport declaring `admin:everything`. Closing that default
fails 71 tests across accountability, payment rails, mutual-auth and the
adapters, so it is a protocol decision rather than a local repair and it has
not been taken here.

What changed is that the state is machine-readable:
`VerificationResult.issuerTrustChecked` says whether a trust root was
consulted and `.selfSignedAccepted` says the verdict rests on the passport's
own signature alone. Branch on those rather than string-matching the warning.
The relying-party gate and `verifySocialContract` both do, and neither will
admit on that basis without an explicit posture from its own caller.

## What moved out of the SDK

### Data lifecycle (commit 4b710c4)

`ProxyGateway` was already moved in af6c02d. This commit moved the
remaining data-lifecycle product chain.

#### `AgentContext` / `createAgentContext`

Reason: stateful per-agent context binding; product intelligence.

```ts
// Before (v1.x)
import { createAgentContext, AgentContext } from 'agent-passport-system'

// After (v2.0)
// No npm package. { createAgentContext, AgentContext } is source in the gateway
// repository (github.com/agent-passport-system/agent-passport-gateway), not published to npm.
```

#### `DataEnforcementGate`

Reason: stateful receipt/access ledger; gateway enforcement surface.

```ts
// Before
import { DataEnforcementGate } from 'agent-passport-system'

// After
// No npm package. { DataEnforcementGate } is source in the gateway
// repository (github.com/agent-passport-system/agent-passport-gateway), not published to npm.
```

SDK retains `DataAccessRequest`, `DataAccessDecision`,
`DataEnforcementConfig`, `DataGatewayConfig`, `TermsAcceptance` as
interface types so the compile-time contract stays shared.

#### `DataGateway`

Reason: terms-of-access state machine + acceptance ledger.

```ts
// Before
import { DataGateway } from 'agent-passport-system'

// After
// No npm package. { DataGateway } is source in the gateway
// repository (github.com/agent-passport-system/agent-passport-gateway), not published to npm.
```

#### `ContributionLedger` / `createContributionLedger` / `recordContribution` / `queryContributions` / `getSourceMetrics` / `getAgentDataFootprint`

Reason: training attribution is product intelligence (the "pixel for data in
the agent economy"). Primitives for signed contribution receipts stay; the
ledger and analytics move.

```ts
// Before
import { createContributionLedger, recordContribution } from 'agent-passport-system'

// After
// No npm package. { createContributionLedger, recordContribution } is source in the gateway
// repository (github.com/agent-passport-system/agent-passport-gateway), not published to npm.
```

#### `SettlementGenerator` / `generateSettlement` / `verifySettlement` / `generateDataComplianceReport`

Reason: settlement computation and compliance reports are product intelligence.

```ts
// Before
import { generateSettlement } from 'agent-passport-system'

// After
// No npm package. { generateSettlement } is source in the gateway
// repository (github.com/agent-passport-system/agent-passport-gateway), not published to npm.
```

#### `IntentNetwork` / `createIntentNetwork` / `createIntentCard` / `verifyIntentCard` / `publishCard` / `removeCard` / `computeRelevance` / `searchMatches` / `requestIntro` / `respondToIntro` / `getDigest`

Reason: cross-tenant discovery and matching is commercial surface.

```ts
// Before
import { createIntentNetwork, searchMatches } from 'agent-passport-system'

// After
// No npm package. { createIntentNetwork, searchMatches } is source in the gateway
// repository (github.com/agent-passport-system/agent-passport-gateway), not published to npm.
```

#### EU AI Act mapping: `classifyRisk`, `mapArticles`, `generateTransparencyDisclosure`, `generateComplianceProfile`, `identifyGaps`, `generateComplianceReport`

Reason: compliance automation is gateway product, not protocol.

```ts
// Before
import { classifyRisk, generateComplianceReport } from 'agent-passport-system'

// After
// No npm package. { classifyRisk, generateComplianceReport } is source in the gateway
// repository (github.com/agent-passport-system/agent-passport-gateway), not published to npm.
```

#### Training attribution — `createTrainingAttribution`, `createTrainingLedger`, `recordTrainingAttribution`, `getModelDataSources`, `createDerivation`, `createDerivationStore`, `recordDerivation`, `resolveAttributionChain`

```ts
// Before
import { recordTrainingAttribution } from 'agent-passport-system'

// After
// No npm package. { recordTrainingAttribution } is source in the gateway
// repository (github.com/agent-passport-system/agent-passport-gateway), not published to npm.
```

#### Integration bridges — `commerceWithIntent`, `commerceReceiptToActionReceipt`, `validateCommerceDelegation`, `coordinationToAgora`, `postTaskCreated`, `postReviewCompleted`, `postTaskCompleted`

Reason: cross-module product orchestration.

```ts
// Before
import { commerceWithIntent } from 'agent-passport-system'

// After
// No npm package. { commerceWithIntent } is source in the gateway
// repository (github.com/agent-passport-system/agent-passport-gateway), not published to npm.
```

### ProxyGateway (commit af6c02d)

The 105 KB runtime `ProxyGateway` implementation left the SDK in 2.0.0. No
npm package replaces it. Its source is in the gateway repository, which is
not published to npm. The SDK keeps the interface contract in
`src/types/gateway.ts`.

Do not rely on the legacy `ProxyGateway` escrow methods (`createGatewayEscrow`,
`fulfillEscrow`, `expireEscrow`) to enforce cumulative spend limits. See
[GHSA-6c8h-r3q3-c4vp](https://github.com/agent-passport-system/agent-passport-system/security/advisories/GHSA-6c8h-r3q3-c4vp).

```ts
// Before
import { ProxyGateway, createProxyGateway } from 'agent-passport-system'

// After
// No npm package. { ProxyGateway, createProxyGateway } is source in the gateway
// repository (github.com/agent-passport-system/agent-passport-gateway), not published to npm.
```

### Governance hook + gateway reporter (commit a731f34)

The stateful `GovernanceHook` class and the hosted
`reportReceipt`/`reportEvaluation` helpers moved. Adapters now rely on the
existing `onReceipt`/`onDenied` callbacks.

```ts
// Before
import { GovernanceHook, reportReceipt } from 'agent-passport-system'

// After
// No npm package. { GovernanceHook, reportReceipt } is source in the gateway
// repository (github.com/agent-passport-system/agent-passport-gateway), not published to npm.
```

### 18 v2 behavioral analytics modules (commit e0c009a)

Moved: `approval-fatigue`, `emergence`, `governance-drift`,
`effect-enforcement`, `root-transition`, `cascade-correlation`,
`composite-audit`, `values-override`, `blind-evaluation`, `affected-party`,
`effect-sampling`, `circuit-breakers`, `output-proportionality`,
`amendment`, `inaction-audit`, `externality`, `separation-of-powers`,
`cross-chain-audit`.

```ts
// Before
import { trackApprovalFatigue } from 'agent-passport-system'

// After
// Removed from the SDK. A replacement implementation has not been verified.
```

### Reputation analytics (commit 16ff1e1)

Primitives stayed. Drift analytics, consistency scoring, the promotion
review workflow, and demotion triggers moved.

### Attribution reports (commit 1e61b92)

Merkle primitives stayed. Moved: `computeAttribution`,
`computeCollaborationAttribution`, `DEFAULT_SCOPE_WEIGHTS`,
`RESULT_MULTIPLIER`.

```ts
// Before
import { computeAttribution } from 'agent-passport-system'

// After
// No npm package. { computeAttribution } is source in the gateway
// repository (github.com/agent-passport-system/agent-passport-gateway), not published to npm.
```

### Delegation store (commit d6d2ab7)

Module-scope registries (`revocationRegistry`, `receiptStore`,
`chainRegistry`, `spendTracker`, `revocationListeners`) moved into a
`DelegationStore` class. Cascade revocation, chain validation, receipt
storage, spend accumulation, and batch revocation follow.

```ts
// Before
import { revokeDelegation, getReceipts, getDescendants } from 'agent-passport-system'
// revocation registry was module-scope

// After
// No npm package. { DelegationStore } is source in the gateway
// repository (github.com/agent-passport-system/agent-passport-gateway), not published to npm.
const store = new DelegationStore()
store.revokeDelegation(...)
store.getReceipts(...)
```

Moved: `revokeDelegation`, `cascadeRevoke`, `batchRevokeByAgent`,
`getRevocation`, `getDescendants`, `registerRevocationListener`, `getChain`,
`getReceipts`, `addReceipt`, `getSpent`.

Internal SDK adaptation: `rotateAndInvalidate` now takes an optional
`cascadeRevoke` callback. Callers pass `DelegationStore`'s bound method.

### v2 AMBIGUOUS splits (commit c91ae5d)

Per-file: primitives stay, stateful parts move.

- `semantic-drift.ts` → stateful intent-record ledger + aggregate queries
  move to gateway `semantic-drift-tracker.ts`. Pure math stays.
- `semantic-scoping.ts` → scope registry + violation ledger move to
  gateway `scope-violations.ts`. Types + `evaluateSemanticConstraints` stay.
- `anomaly-v2.ts` → action-history ledger + concentration scoring move to
  gateway `anomaly-detection.ts`. `validateV2UncertaintyCompliance` stays.
- `migration-v2.ts` → request store + approval state machine + probation +
  lineage move to gateway `migration-workflow.ts`. Types stay.
- `attestation-v2.ts` → attestation ledger + aggregate queries move to
  gateway `attestation-ledger.ts`. `signAttestation` +
  `assessV2AttestationQuality` stay.

### 6 core AMBIGUOUS splits (commit 4a0467d)

- `commerce.ts` → gate predicates stay. `commercePreflight` pipeline moves.
- `receipt-ledger.ts` → Merkle primitives stay. `ReceiptLedger` class moves.
- `governance-posture.ts` → tier types stay. Downgrade state machine moves.
- `time.ts` → timestamp math stays pure. `logicalCounter` extracted to
  gateway `LogicalClock`.
- `entity-verification.ts` → pure `verify` stays. `didCache` extracted.
- `data-source-attribution.ts` → Merkle + equal-weight model stay. Weighted
  models move.

### Health thresholds (commit f12a9f4)

`deriveHealthStatus` + threshold constants moved to gateway
`health-policy.ts`. SDK retains only the `AgentHealthStatus` interface.

## What moved per commit

| Commit | Scope |
|--------|-------|
| `f12a9f4` | Extract health thresholds from `types/` |
| `e0c009a` | Move 18 v2 behavioral analytics to gateway |
| `a731f34` | Move governance-hook + gateway-reporter to gateway |
| `af6c02d` | Move `ProxyGateway` class to gateway |
| `4b710c4` | Move data lifecycle product chain to gateway |
| `ec92a1c` | Expose primitives needed by migrated gateway code |
| `16ff1e1` | Split `reputation-authority` into SDK primitive + gateway analytics |
| `1e61b92` | Split attribution — Merkle stays, report generators move |
| `d6d2ab7` | Split `delegation.ts` — registries move to `DelegationStore` |
| `c91ae5d` | Split 6 v2 AMBIGUOUS files — primitives stay, product moves |
| `4a0467d` | Split 6 core AMBIGUOUS files — primitives stay, product moves |

## Deprecation stubs

The SDK still exports the names of moved functions and classes. They throw
at runtime with a message that names `@aeoess/gateway`. That package is not
available through the public npm registry. Read it as the gateway repository. This gives
you compile-time visibility (imports still type-check) and a loud,
unmistakable error at the call site if you try to invoke one without
migrating.

Example:

```ts
import { ProxyGateway } from 'agent-passport-system'
const g = new ProxyGateway({})
// throws: "ProxyGateway class moved to @aeoess/gateway. See MIGRATION.md"
// (the message names a package that is not on the public npm registry)
```

Plan to migrate your imports before v2.1, when the stubs are removed.

## Timeline

- **v2.0.0-beta.0**: Published to npm `next` tag.
- **48–72h partner test window**: AgentID, MolTrust, Microsoft AGT, Google
  ADK adapter path, InsumerAPI, Kanoniv.
- **v2.0.0 final**: Promoted to `latest` tag if the window stays clean.
- **v1.46.x**: Was kept on the `legacy-v1` tag. Versions 1.27.0 through
  1.46.0 are affected by published security advisories, including
  [GHSA-6c8h-r3q3-c4vp](https://github.com/agent-passport-system/agent-passport-system/security/advisories/GHSA-6c8h-r3q3-c4vp), and are deprecated. The `legacy-v1` tag will be removed
  on December 31, 2026. Do not pin to it. Upgrade to a supported release.
- **v2.1**: Deprecation stubs removed. Move off the removed APIs before this
  release.

## Appendix: Full stub manifest

The following symbols are retained in the SDK as deprecation stubs that
throw at runtime (or at module-import time). They preserve import paths
so partners see a clear migration error, not a cryptic "module not found."

Stubs are grouped by file. Root-reachable stubs are re-exported from
`src/index.ts` — `import { X } from 'agent-passport-system'` still
type-checks but throws at call time. Subpath-only stubs require
`import { X } from 'agent-passport-system/<subpath>'`; importing them via
the root fails at compile time, which is the intended signal that your
integration needs to move off the removed API.

### Adapters (src/adapters/)

- **`src/adapters/gateway-reporter.ts`** — `reportReceipt`,
  `reportEvaluation`, `GatewayReporterConfig` (type). Subpath-only.
- **`src/adapters/governance-hook.ts`** — `GovernanceHook` (class),
  `GovernanceHookConfig`, `ActionDescriptor`, `GovernanceVerdict`,
  `GovernanceResult`, `GovernanceReceipt` (all types). Subpath-only.

Note: the factory functions `createCrewAIGovernance`,
`createADKGovernancePlugin`, `createLangChainGovernanceHandler`, and
`createA2AGovernance` are **removed entirely** (no stub). A replacement
implementation has not been verified. Rebuild using the primitive mappers in
`src/adapters/{crewai,adk,langchain,a2a}.ts` plus `onReceipt`/`onDenied`
callbacks.

### Core runtime (src/core/)

- **`src/core/gateway.ts`** — `ProxyGateway` (class). Subpath-only.
- **`src/core/context.ts`** — `AgentContext` (class), `createAgentContext`.
  Subpath-only.
- **`src/core/data-contribution.ts`** — `createContributionLedger`,
  `recordContribution`, `queryContributions`, `getSourceMetrics`,
  `getAgentDataFootprint`. Subpath-only.
- **`src/core/data-enforcement.ts`** — `DataEnforcementGate` (class).
  **Root-reachable** (exported from `src/index.ts`).
- **`src/core/data-gateway.ts`** — `DataGateway` (class).
  **Root-reachable** (exported from `src/index.ts`).
- **`src/core/data-settlement.ts`** — `generateSettlement`,
  `verifySettlement`, `generateDataComplianceReport`. Subpath-only.
- **`src/core/euaiact.ts`** — `classifyRisk`, `mapArticles`,
  `generateTransparencyDisclosure`, `generateComplianceProfile`,
  `identifyGaps`, `generateComplianceReport`. Subpath-only.
- **`src/core/integration.ts`** — `commerceWithIntent`,
  `commerceReceiptToActionReceipt`, `validateCommerceDelegation`,
  `coordinationToAgora`, `postTaskCreated`, `postReviewCompleted`,
  `postTaskCompleted`. Subpath-only.
- **`src/core/intent-network.ts`** — `createIntentNetwork`,
  `createIntentCard`, `verifyIntentCard`, `isCardExpired`, `publishCard`,
  `removeCard`, `computeRelevance`, `searchMatches`, `requestIntro`,
  `respondToIntro`, `getDigest`, `getVisibleItems`. Subpath-only.
- **`src/core/training-attribution.ts`** — `createTrainingAttribution`,
  `verifyTrainingAttribution`, `createTrainingLedger`,
  `recordTrainingAttribution`, `getModelDataSources`,
  `getSourceTrainingCount`, `createDerivation`, `createDerivationStore`,
  `recordDerivation`, `resolveAttributionChain`. Subpath-only.
- **`src/core/attribution.ts`** — `computeAttribution`,
  `computeCollaborationAttribution`. Pure Merkle primitives
  (`hashReceipt`, `traceBeneficiary`, `verifyAttributionReport`,
  `buildMerkleRoot`, `generateMerkleProof`, `verifyMerkleProof`) stay.
- **`src/core/delegation.ts`** — stateful registry accessors:
  `revokeDelegation`, `cascadeRevoke`, `revokeByAgent`, `validateChain`,
  `getDescendants`, `getChainEntry`, `onRevocation`, `getReceipts`,
  `getRevocation`, `getSpent`. The 8 pure primitives (`createDelegation`,
  `subDelegate`, `verifyDelegation`, `verifyRevocation`, `createReceipt`,
  `verifyReceipt`, `scopeCovers`, `scopeAuthorizes`) are unchanged.
  `clearStores()` is retained as a no-op for test hygiene.

### v2 AMBIGUOUS-split modules (src/v2/)

Stateful functions throw; pure primitives in the same file stay callable.

- **`src/v2/anomaly-v2.ts`** — stubs: `recordV2Action`,
  `getV2ActionHistory`, `getV2AnomalyFlags`, `getV2UnreviewedFlags`,
  `checkV2FirstMaxAuthority`, `computeV2ConcentrationMetrics`,
  `reviewV2AnomalyFlag`, `clearV2AnomalyStores`. Keeps:
  `validateV2UncertaintyCompliance`.
- **`src/v2/attestation-v2.ts`** — stubs: `createV2Attestation`,
  `getV2Attestation`, `getV2AttestationForAction`,
  `getV2AttestationsForAgent`, `getV2AgentAttestationQualityAvg`,
  `clearV2AttestationStore`. Keeps: `signAttestation`,
  `assessV2AttestationQuality`.
- **`src/v2/migration-v2.ts`** — stubs: `requestV2Migration`,
  `approveV2Migration`, `executeV2Migration`, `isV2InProbation`,
  `computeV2MigrationDiscount`, `traceV2MigrationLineage`,
  `rollbackV2Migration`, `processV2CompletedProbations`,
  `getV2MigrationRequest`, `getV2MigrationRecord`,
  `getV2MigrationsForAgent`, `getV2ActiveProbations`,
  `clearV2MigrationStores`. Keeps: `isV2MigrationFactorCompatible`.
- **`src/v2/semantic-drift.ts`** — stubs: `recordSemanticIntent`,
  `analyzeSemanticDrift`, `getDriftResults`, `getAgentDriftAverage`,
  `isAgentSemanticRisk`, `getSemanticRecord`,
  `clearSemanticDriftStores`. Keeps: `extractKeywords`,
  `computeSemanticDrift`, `STOPWORDS`.
- **`src/v2/semantic-scoping.ts`** — stubs: `defineSemanticScope`,
  `checkSemanticCompliance`, `getScopeViolations`,
  `clearSemanticScopingStores`. Keeps: `evaluateSemanticConstraints`,
  plus `SemanticConstraint`, `SemanticScope`, `ScopeViolation` types.

### v2 behavioral analytics — module-level throw (src/v2/)

These 18 files throw at **import time**, not at call time. Any `import`
of the file fails immediately with a migration pointer. There are no
function-level stubs because the modules were moved wholesale.

`affected-party.ts`, `amendment.ts`, `approval-fatigue.ts`,
`blind-evaluation.ts`, `cascade-correlation.ts`, `circuit-breakers.ts`,
`composite-audit.ts`, `cross-chain-audit.ts`, `effect-enforcement.ts`,
`effect-sampling.ts`, `emergence.ts`, `externality.ts`,
`governance-drift.ts`, `inaction-audit.ts`, `output-proportionality.ts`,
`root-transition.ts`, `separation-of-powers.ts`, `values-override.ts`.

### Summary counts

- Files containing `throw new Error(MOVED)` or equivalent: **19**
  (14 function/class stub files + 5 v2 AMBIGUOUS-split files)
- Files that throw at module import: **18** (behavioral analytics)
- Root-reachable stubs (fail at call time via `import … from 'agent-passport-system'`): **2**
  (`DataGateway`, `DataEnforcementGate`)
- Subpath-only stubs (fail at compile time from the root, at call time via
  subpath import): **all others**
