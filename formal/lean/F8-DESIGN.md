# F8 design: authority over time (revision 4.1)

Status: revision 4.1, accepted. F8a (`Temporal.lean`, PR #329) and F8b (`TemporalLifecycle.lean`, PR #330) are merged. F8c is `TemporalComposition.lean`. F8d follows. F8e.1, atomic admission, is `TemporalAdmission.lean` (see README). F5 and F7 are unchanged. Each stage was reviewed independently before merge.
Author: Tymofii Pidlisnyi (Agent Passport System), 2026-11-28.

## Why

F5 says what one verification at one instant concludes. F7 says the chain-driven ledger keeps its accounting invariants across any sequence of operations. Neither says what happens when authority changes while an action moves through verification, reservation, dispatch and settlement. The SDK work this week showed where mistakes live: a handle verified at 10:00 still reserved at 10:21 after a 10:20 revocation, a chain could expire while verification ran, and selection reported scope authority with no later check. The selection fix stays covered by the 9.0.4 tests and is outside F8 (see Out of scope). F8 states that behaviour as theorems about a model, and keeps three kinds of result apart: theorems about the model, executable correspondence between the model and the SDKs over a shared corpus, and guarantees that an SDK enforces in code.

## Decisions taken (2026-11-28)

1. Settlement after revocation is allowed under F7's existing state rules. Commit still needs the reservation to be reserved or dispatched, and cancel still needs it to be reserved. A successful commit records an accounting transition. It does not establish that dispatch happened or that an external effect was authorized.
2. A current-authority check before dispatch becomes a draft-05 candidate requirement after F8, stated as a security property, not as a required function call.
3. A reference dispatch admission function is planned for the SDKs after F8 fixes its contract. It establishes admission at one instant and cannot promise that a remote action executes atomically with the check.

## What the SDKs actually do (TypeScript read on main at 06bc049, Python store and resolver read on main the same day)

- Store. `InMemoryAuthorityRevocationStore` (`src/v2/authority-revocation/store.ts`, Python `v2/authority_revocation/store.py`) has `track`, `tracks`, `get` and `insertVerifiedRevocation`. Insert is first wins: when a record exists it returns `inserted: false` with the stored record and changes nothing. A new insert stores the record and also tracks the delegation. Insert does not verify the record. Nothing removes or replaces the stored entry. At 06bc049 the stores kept the caller's record object, so its contents were not protected from later mutation through that reference. Since agent-passport-system #333 and agent-passport-python #41 the stores keep their own frozen or copied record. The resolver verifies the stored record again on every query, before and after that change. So in the SDK the same stored record can answer unknown while key resolution fails and revoked once it recovers, without a second insert. The model's claim that a first record that does not verify leaves the delegation unknown for good holds under its two assumptions, a fixed verification predicate and immutable records. The SDK stores now enforce the second. The first remains an assumption about the key resolver.
- Resolver. `createAuthorityRevocationResolver` answers `revoked` when the store holds a record that verifies against the delegation, `unknown` when the stored record does not verify, `active` when the delegation is tracked with no record, and `unknown` otherwise. A delegation id mismatch or a thrown error also gives `unknown`. Verification cannot reach the mismatch case, because the verifier recomputes ids in an earlier phase. The resolver never compares `revoked_at` with any time. Verifying the stored record resolves the revoker's key at the record's own `revoked_at` and takes no `now`.
- Consequence. A revocation takes effect for the resolver when the store accepts it, not at the time the record asserts. The resolver is a current resolver, not a historical one, which is what the Python 5.0.0 run showed.
- Verification order (`src/v2/authority-delegation/verify.ts`). The chain is captured, then `evaluatedAt` is read. Windows are checked for every member at `evaluatedAt`, and the first failure returns before any revocation query. The resolver is then queried member by member in chain order, with the clock read at the start and end of each query. The loop stops at the first revoked or unknown member. `verifiedAt` is read last, and the clock must not go backwards. The handle records `validFrom` as the maximum `not_before` and `validUntil` as the minimum `not_after` over the chain.
- Interleaving. TypeScript verification is synchronous, and the in-memory insert has no await. So in the SDK as shipped, a revocation can land between two member queries only through a reentrant callback (clock, key resolver, trust root, revocation resolver) or through a store that is not in memory. The model allows interleaving because it is the general case, and F8d realizes it with a resolver wrapper.
- Handle gate (`consumeVerifiedAuthorityChain`). Registered, same verifier, `verifiedAt ≤ t`, `validFrom ≤ t < validUntil`, and with the optional `maxVerificationAgeMs`, `t - verifiedAt ≤ a`. It reads no revocation state. The reserver runs it before its idempotency check.
- Dispatch. `markDispatched` makes no authority check and returns idempotent on a retry.

## Model

Time and traces. Time is `Nat` milliseconds. A trace is a list of events, each with a time. A well formed trace has nondecreasing times. Events with equal times are ordered by position. Every event carries a time, including commit and cancel. Results are defined by a fold over the trace that also records each event's position, so "earlier" always means earlier position.

Registry. The F7 `Registry` (records and parents). A chain `ids : List Id` is structurally valid exactly when F7 `admissible? R` accepts it. This replaces F5's abstract structural result, so every chain that verifies can drive the F7 ledger. Admissibility covers the modeled chain structure and attenuation only. The registry is assumed authenticated, as in F7: signature checks, record id hashing, root trust and the historical authority of keys are done by the SDK verifier and are not modeled.

Store. Store events are `Track d` and `Accept d rec`. `Accept` is first wins, also tracks `d`, and takes records whether or not they verify. A record names its `target` delegation, carries an asserted `revokedAt`, and has a `signed` flag fixed for the whole trace. It verifies for `d` when it is signed and its target is `d`. The fixed flag is how the model states that the key resolver gives stable answers and that stored records are never mutated. Status of `d`: revoked if a stored record verifies, unknown if a stored record does not verify, active if tracked with no record, unknown otherwise.

Verification sessions. A verification is a session `s` bound to a verifier `w`. Its lifecycle is not started, then observing after `Begin`, then completed after `Complete`. An `Observe` or `Complete` for a session that has not begun creates a placeholder session that is already malformed and can never complete valid, so events out of order are never silently forgotten. Completed is terminal: any later `Begin`, `Observe` or `Complete` for `s` is malformed and changes nothing, so a session's completion time, observed statuses, outcome and handle never change once set. This is an F8a invariant. The events are:
- `Begin s w ids` at time `e`. A second `Begin` for the same `s` is malformed.
- `Observe s i` at time `q i`. Member `i`'s status is read from the store produced by all earlier events.
- `Complete s` at time `v`. It returns F5's outcome: the structural result first (`admissible?`), then windows of every member at `e`, then the observed statuses in chain order up to the first one that is not active.
A session is well formed when its observations are `0, 1, ...` in order with no gaps and no repeats, and stop exactly at the first non-active observation or at the end of the chain. When the structural check or a window fails, a well formed session has no observations at all. A malformed session completes with a distinct `malformed` outcome, which no SDK trace produces. With this shape, every well formed session yields the same code and index as `Revocation.verify` would over the statuses it observed, which is what F8d replay compares. The idealized atomic verifier checks structure and windows at `e` exactly as the sequential one does, and reads every member's status from the single store state at `Complete`. Its outcome is recorded on the session at completion beside the sequential outcome. It is a separate definition used only for T2-atomic. It does not establish current authority at completion either: it reads revocation status at completion but still checks validity windows at the earlier evaluation instant `e`.

Handles. A valid session mints exactly one handle `⟨s, w, ids, e, v, validFrom, validUntil⟩` with `validFrom` the maximum `not_before` and `validUntil` the minimum `not_after` of the chain. The handle gate at `t` with optional maximum age `a : Option Nat` is the SDK's: registered, same verifier, `v ≤ t`, `validFrom ≤ t < validUntil`, and `t - v ≤ a` when `a` is set.

Reservation association. F7 keeps only the bounded ancestor footprint, which cannot drive a dispatch check, because an unbounded ancestor can be revoked and two all-unbounded chains share an empty footprint. F8 adds an overlay `assoc : Ref → Option Assoc` with `Assoc = ⟨chain, chargingPosition, verifier⟩`, the full chain, the trace position and the verifier of the handle whose reserve charged the budget. Rules:
- a reserve that F7 answers `reserved` (fresh, or again after cancel) sets `assoc r` to the handle's chain, the current position and the handle's verifier
- a reserve that F7 answers `idempotent` leaves `assoc r` unchanged, even when the retry presented a different chain with the same footprint, so dispatch rechecks the chain that charged the budget
- every refused reserve leaves `assoc r` unchanged
The overlay never feeds back into F7, so F7's footprint and conflict semantics are untouched.

Events and what each passes to F7. The step returns its result and an `Option COp` for the ledger.
- `Track`, `Accept`, `Begin`, `Observe`, `Complete`: no `COp`.
- `Reserve h r unit amount t`: handle gate at `t`. If it passes, emit `COp.reserve r unit amount h.ids` and run it through F7 `cstep`, then apply the `assoc` rule. If it refuses, no `COp`.
- `Dispatch r s t` with optional maximum session age `b : Option Nat`, in this fixed order:
  1. If F7 state of `r` is not `reserved`, emit `COp.dispatch r` and pass F7's code through (idempotent, notFound, invalidState), with no authority check. This matches the SDK's idempotent retry.
  2. Otherwise the authority gate: `s` is a completed valid session, bound to `(assoc r).verifier`, whose chain equals `(assoc r).chain`, whose `Begin` is later than `(assoc r).chargingPosition`, with `v ≤ t`, `validFrom ≤ t < validUntil` for that chain, and `t - v ≤ b` when `b` is set. If it passes, emit `COp.dispatch r`, and F7 moves `r` from reserved to dispatched. If it refuses, no `COp`.
  A session may be reused for several dispatches, because each dispatch checks it against its own reservation.

Dispatch outcomes are three, and they mean different things:
- dispatched: a new transition of `r` from reserved to dispatched was admitted through the authority gate.
- idempotent: an earlier transition is acknowledged. No authority was checked and nothing new is admitted. An execution component must never treat it as permission to run the external action again.
- refused: no new transition. This covers the authority gate refusing and F7's notFound and invalidState.

Three guarantees stay separate, and F8e must not merge them:
- verification recency: how long ago the session completed, `t - v`
- observation freshness: how long ago each member's status was observed, `t - q i`
- current authority: whether the chain is still valid at the admission instant
A maximum session age bounds the first only. It does not show that no revocation was accepted after a member was observed. T3-zero below is the witness. The mechanism that establishes current authority at the boundary is left open until F8e.
- `Commit r t`, `Cancel r t`: emit `COp.commit r` or `COp.cancel r`, no authority check.

Dispatch admission is the rule a conforming caller follows. The SDK does not enforce it today.

## Theorems

Each statement says which kind of result it is.

- T1 handle_not_current, model witness. A chain whose `validUntil` is after 10:21:00.000. Session completed at 10:00:00.000, accept of a verifying revocation of the root at 10:20:00.000, and a reserve with the earlier handle at 10:21:00.000 that returns `reserved` with no maximum age. The same trace with maximum age 60000 ms refuses that reserve with the reason stale. Gate refusals carry the SDK's reasons in its order: unverified, context mismatch, stale. A control reserve on a second ref at 10:00:30.000 succeeds under the same maximum age, which shows the gate is not refusing everything.
- T2 observed_revocation_blocks_verify, model. In a well formed session, if member `i` is observed and its stored record verifies at that observation, the session is not valid. T2-atomic: for the atomic verifier, a verifying record for any member present at `Complete` makes it not valid. T2-gap, model witness: the root is observed active, its revocation is accepted after that observation and before `Complete`, the child is observed active, and the session is valid. This states a property of sequential verification, not a defect.
- T3 revoke_blocks_new_dispatch, model. If a verifying record for a member of the dispatch session's chain is present at that member's observation, that session admits no new transition of any reservation from reserved to dispatched. A retry on an already dispatched reservation may still return idempotent, which by definition admits nothing. T3-zero, model witness: `Begin` at 10:01:00.000, the root observed active at 10:01:00.001, a verifying revocation of the root accepted at 10:01:00.002, `Complete` at 10:01:00.003 valid, and dispatch at 10:01:00.003 admitted with maximum session age 0. Zero session age does not close the observation gap. T3-gap, model witness: reserve at 10:00:00.000, a valid dispatch session completed at 10:01:00.000, revocation accepted at 10:20:00.000, dispatch at 10:21:00.000 admitted with no session age. The same dispatch with session age 60000 ms is refused. This shows the gap between admission and dispatch is the parameter F8e must decide.
- T4 store_and_session_events_preserve_accounting, model. `Track`, `Accept`, `Begin`, `Observe` and `Complete` leave the F7 ledger and `assoc` equal, so `ChainInv` and every accounting fact hold across them.
- T5 settlement_independent_of_authority, model. The result and next ledger of `Commit` and `Cancel` equal F7 `cstep` on `COp.commit` and `COp.cancel`, for every store, session set and `assoc`. This says the outcome does not depend on authority, not that it always succeeds.
- T6 reserve_not_dispatch, model witnesses. A trace where a reservation exists and dispatch is refused at the authority gate after a revocation, and a control trace with no revocation where dispatch is admitted and F7 returns `dispatched`. `ChainInv` holds in both.
- T7 unknown_blocks_fresh_observation, model. A member observed unknown makes the session not valid, so it admits no new transition from reserved to dispatched. An idempotent retry is unaffected, as in T3. T7-handle, model witness: a delegation whose first accepted record does not verify is unknown from then on, and an earlier registered handle over it still passes the handle gate, because the gate does not read the store.
- T8 ledger_refinement, model. Let `ledgerOps` collect the `COp` values the fold emits. For every prefix of every well formed trace, the F8 ledger equals F7 `crun R empty (ledgerOps prefix)`. So F7's reachable state results (`chain_ledger_sound`, `ChainInv`, the ceilings and accounting) hold at every point of every timed trace. F7's results about a single transition carry over only for the step that emitted the corresponding `COp`.
- T9 dispatch_authority_validity, model. Association completeness first, as an invariant of every reachable state: the ledger holds `r` exactly when `assoc r` is set, and then the reservation's ids are `derivedIds R (assoc r).chain`, its chain is admissible, its charging position is the position of the latest reserve of `r` that F7 answered `reserved`, and its verifier is that reserve's handle verifier. Then a dispatch of `r` at `t` that moves `r` from reserved to dispatched means: the session's chain is `(assoc r).chain`, its verifier is `(assoc r).verifier`, it began after `(assoc r).chargingPosition`, the chain is admissible, every member is inside its window at `e` and at `t`, every member was observed active, and the charged ids are the bounded ancestors of the chain's leaf (F7 `derived_iff_bounded_ancestor`). T9 says nothing about idempotent returns, which admit nothing. It is named authority validity, not authorization soundness, because action scope and other constraints are outside this model.

## Correspondence and evidence (F8d)

- Lean generates timed traces with expected codes, in the way `LedgerVectors.lean` generates the F7 corpus.
- TypeScript and Python replay them. A resolver wrapper reads the store and lets the harness apply an `Accept` between member queries, so interleaving is tested. Dispatch admission is a harness function in the order above, standing in for the reference API that comes later.
- Store growth, the insert-also-tracks rule, first wins with a non-verifying record, and the resolver rules are tested directly against both SDK stores.
- Mutation evidence as in F7: break the handle gate, first wins, the `assoc` rule, the dispatch order and the early stop, and show each breaks a replayed case.
- Limitations stay written down: dispatch admission is caller-enforced, the key resolver is assumed stable, the stores are in memory, and interleaving in the shipped TypeScript SDK needs a reentrant callback.

## Out of scope

Chain selection (the 9.0.4 completion time check is covered by SDK tests, and choosing among candidate chains is not a temporal property), signatures and key authority (assumed through the authenticated registry), clock skew between parties, distributed or replicated stores, a historical resolver, external side effects of a dispatched action, action scope at dispatch, and any wire format change.

## Milestones

- F8a temporal foundation: traces and well formedness, the fold with positions, store events, sessions with the terminal completion invariant and the atomic verifier, handles and the handle gate, `assoc`, the dispatch order, `ledgerOps`, and T4, T5, T8.
- F8b authority lifecycle: T2 with its atomic form and gap witness, T3 with its zero and gap witnesses, T7 with both halves, windows at `e` and at `t`.
- F8c composition and witnesses: T1, T6 with its control, T9 with association completeness.
- F8d executable correspondence: generated timed corpus, TypeScript and Python replay, store tests, mutation evidence, written limitations.
- F8e protocol and implementation, separately reviewed: the draft-05 candidate requirement, stated in terms of the three guarantees above, the mechanism for current authority at the boundary, and the reference dispatch admission API.

## Process

Every stage gets an independent review of the actual Lean before its PR, then the existing Lean CI, then merge. Mutation evidence accompanies each stage. F5 and F7 files are not edited.
