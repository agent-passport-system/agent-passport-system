# APS formal model (Lean 4)

Machine-checked proofs of the authority properties specified in draft-pidlisnyi-aps
section 4.2, written against the TypeScript implementation in
`src/v2/authority-delegation`, plus executable cross-checks against that
implementation. This is not formal verification of the SDK.

Lean 4.14.0, no Mathlib. Build from this directory:

    lake build

Most theorems end with `#print axioms`, but those commands are not the CI inventory. The
`lean` workflow runs `audit/check.sh`, which builds from scratch, lists every declaration
of every `APSFormal` module from the compiled environment, reports the axioms each one
depends on, and fails on an unfinished proof, a declared axiom, `unsafe`, `partial`,
`implemented_by` or `extern` constructs, `native_decide`, any dependency outside `propext`,
`Quot.sound` and `Classical.choice`, a module the root file does not import (directly or
transitively), a forbidden token in the root file `APSFormal.lean` or in any model file
including nested directories (this covers anonymous `example`s, which the environment does
not keep), or an expected theorem or witness in `audit/expected-inventory.txt` that has no
result, has a duplicate result, has an unexpected extra result, or could not be checked. See `audit/README.md` for what it does not check.

Before the checker in `audit/` (revisions up to and including d182475) the workflow did
not enforce all of this: its first two checks were written `! grep` and could not fail the
step, so only the final axiom whitelist over the `#print axioms` lines in the build log
could fail it, and a theorem with no `#print axioms` line was not inspected at all. Do not
read that earlier workflow as having enforced the list above.

## What is modelled

| Module | Facet | Machine-checked theorems |
|---|---|---|
| `APSFormal/Scope.lean` | scope grants (`*`, exact, `prefix:*`) | coverage is reflexive, transitive and antisymmetric. List containment is reflexive and transitive, and antisymmetric on irredundant sorted lists. The fast checks in `scopeNarrows` and `grantsAreCanonical` equal their pairwise definitions |
| `APSFormal/Spend.lean` | spend (`unbounded`, bounded unit and two limits) | partial order, unbounded is greatest, unit change is incomparable |
| `APSFormal/Facets.lean` | depth, time, reputation, values, reversibility | each is a partial order. Depth containment is reflexive and kept apart from the strict delegation step, and an identical depth cannot be delegated |
| `APSFormal/Authority.lean` | the seven-facet vector, one step, chains | containment is a partial order on canonical vectors. A valid step implies containment, and no record is a valid step from itself. In a chain of valid steps every record is contained in every ancestor, depth falls at least one per hop, and the chain has at most 256 records, a bound a constructed 256-record chain reaches |
| `APSFormal/Revocation.lean` | current validity and revocation of every member | given that the earlier verification phases passed, the result is valid exactly when every member is current and active. A revoked or unknown member anywhere means never valid, though the reported code can be an earlier failure or REVOCATION_UNKNOWN rather than REVOKED |

`Spend.lean` and `Facets.lean` have a DISAGREEMENTS block that records where the
TypeScript code or the draft text differs from the model. A disagreement is recorded,
not resolved by changing the model to match the code.

## What the proofs do not establish

- A partial order, not a lattice. Nothing here shows that every pair of authority
  vectors has a greatest lower bound or least upper bound, and some do not: two
  bounded spends in different units have no common lower bound, and neither do two
  disjoint time windows.
- Antisymmetry holds on the modelled canonical domain only: scope grants irredundant
  and strictly sorted, values identifiers sorted and unique, recognised profiles.
  It says nothing about arbitrary wire representations or unsupported profiles.
- `Revocation.lean` abstracts the earlier phases of `verifyAuthorityDelegationChain`
  (shape, identifiers, signatures, trust root, parent linkage, attenuation) as one
  pass or fail input. Current and active members alone do not make a chain valid.
- The 256-record bound is a mathematical consequence of remaining depth at most 255
  and a strict decrease per hop. It is separate from the verifier's own 256-record
  ceiling, which the implementation reports as indeterminate when exceeded. The two
  happen to be equal.
- Wire decoding (string splitting, decimal quantities, timestamp syntax and order),
  signatures, identifiers and parent linkage are outside the model. Action admission
  is a later case.

## Spend ledger (`Ledger.lean`)

Proved for every sequence of reserve, dispatch, commit and cancel calls from an empty
ledger, under one fixed limit table (`ledger_safe`):

- Budget ceiling: at every delegation id, reserved plus committed stays at or below the
  cumulative limit (`ceiling`).
- Accounting consistency: each id's reserved counter equals the sum of its reserved and
  dispatched reservations, and its committed counter equals the sum of its committed
  ones (`conservation`). This is what "conservation" names in the file. It is not itself
  a budget ceiling, which is the theorem above.
- A failed call changes nothing (`step_fail`). A newly completed reserve, commit or cancel
  changes exactly the reservation's ancestors (`reserve_all_or_none`,
  `commit_all_or_none`, `cancel_all_or_none`). Commit keeps reserved plus committed
  unchanged (`commit_preserves_charged`). The natural-number subtraction in commit and
  cancel never truncates on a reachable ledger (`reachable_holds`).
- Each completed operation writes only its own entry, with its preconditions
  (`commit_correct`, `reserve_res`, `dispatch_res`, `cancel_res`). An idempotent retry
  changes nothing (`step_idempotent`). Committed entries never change and committed
  counters never fall (`run_keeps_committed`, `run_committed_mono`). Unit and per_action
  limits hold for every recorded entry (`run_limInv`). The ceiling also holds over the
  reservation records themselves (`records_fit`), and `ledger_sound` states all of these
  on one reachable ledger.
- Acceptance in both directions: each completed result code holds exactly when its
  conditions hold (`reserve_reserved_iff`, `dispatch_dispatched_iff`,
  `commit_committed_iff`, `cancel_cancelled_iff`).

## Chain-driven ledger (`ChainLedger.lean`)

The ledger above charges the ids it is given. `ChainLedger.lean` derives them from the
chain. A registry maps each id to its record and parent, a chain is admissible when it
is rooted, linked and an F3 valid chain, and the charged ids are its bounded members.

- An admissible chain ending at `x` holds exactly the ancestors of `x`
  (`chain_eq_ancestors`), so the charged ids are exactly the bounded ancestors of `x`,
  each once (`derived_iff_bounded_ancestor`, `derived_nodup`), charged against their own
  records' limits.
- In a valid chain unbounded members only stand above every bounded member
  (`bounded_downward`).
- A successful chain reserve charges every bounded ancestor of the leaf and nothing else
  (`chain_reserve_charges`). Reservations under leaves that share a bounded ancestor fit
  inside its one limit (`chain_shared_ancestor`).
- Every reachable chain-driven ledger satisfies `ledger_sound` under the records' own
  limits, and every recorded reservation charges exactly the bounded ancestors of an
  admissible chain's leaf (`chain_ledger_sound`).
- Kernel-evaluated examples: with a root of 100 and two children, the second child's 80
  is refused, and a chain with the root cut off or a link skipped is refused.

What the ledger proofs do not establish:

- That the SDK chooses the ids the same way. `ChainLedger.lean` proves the derivation
  on the model's chain. Matching budget.ts and the verifier to it is a reading of the
  code, not a theorem.
- Signatures, and authority that changes after issuance. The registry is fixed.
- The SDK's quantity domain. Amounts are unbounded naturals here, where the SDK accepts
  canonical decimals up to 2^63 - 1.
- Behaviour on a ledger that was not built by these calls. Counters always exist in the
  model, while the SDK keeps them in a map and rejects a missing entry. Restore, import or
  external corruption is outside the model.
- Releasing a dispatched reservation on trusted evidence that it was never executed.
  Draft-04 section 4.4 allows it. Neither the SDK nor the model exposes that transition.
- Anything beyond one sequential ledger: distributed linearizability, persistence, crash
  recovery, approval consumption or exactly-once execution of the external effect.

## Authority over time (`Temporal.lean`, F8a)

The F8 design, with its model, theorem statements and milestones, is in
[`F8-DESIGN.md`](F8-DESIGN.md).

F5 says what one verification at one instant concludes, and F7 says the chain-driven
ledger keeps its accounting. `Temporal.lean` puts both on one timeline. A trace is a
list of timed events: tracking and accepting revocation records, verification sessions
(begin, one observation per member, complete), reserve, dispatch, commit and cancel.
Revocation records go into a first-wins store, and a revocation counts from the moment
the store holds it. A verification is a session of events, so a revocation can be
accepted between two of its observations. A completed valid session is a handle, and
reserve checks it the way `consumeVerifiedAuthorityChain` does, without reading the
store. Dispatch checks the F7 state first and passes retries through to F7, and admits
a new transition from reserved to dispatched only through a fresh session over the
chain, verifier and position recorded for the reserve that charged the budget.

- Store and session events leave the ledger and the reservation association equal
  (`store_and_session_events_preserve_accounting`).
- Commit and cancel return exactly F7's result on the current ledger, whatever the store,
  the sessions and the association hold (`settlement_independent_of_authority`). This
  says the outcome does not depend on authority, not that settlement always succeeds.
- The ledger after any trace equals the F7 chain run of the operations that trace passed
  to F7 (`ledger_refinement`), so the accounting invariant, the cumulative ceilings and
  `ChainInv` hold after every prefix of every trace (`temporal_ledger_sound`).
- Gate refusals report the SDK's reasons in its order: unverified, context mismatch,
  stale. An observation or completion for a session that never began yields a session
  that can never complete valid. The idealized atomic verifier, which reads every status
  at completion, is recorded beside the sequential one for the F8b comparison.
- A completed session never changes again (`run_completed_terminal`): its chain,
  verifier, completion time and outcome, and so the handle it registered, stay fixed.
  The store only grows across any trace (`run_store_grows`).

What F8a does not establish: the lifecycle results (an observed revocation or unknown
status refuses verification and a new dispatch), the witnesses (a handle verified
before a revocation still reserves after it, and neither handle age nor zero session age
closes the gap between an observation and dispatch), dispatch authority validity, and
the correspondence with the SDKs. Those are F8b to F8d. The model assumes an
authenticated registry, so signatures, record id hashing, root trust and historical key
authority are not modeled, and whether a stored revocation record verifies is fixed for
the whole trace. The SDK stores keep their own copy of each accepted record (since
agent-passport-system #333 and agent-passport-python #41) but verify it again on every
query, so a stable verdict is an assumption about the key resolver, not something the SDK
enforces. Dispatch admission is a rule for the caller. The SDK does not enforce it. The maximum
handle age and session age are part of the enforcing configuration, not of any event, so
in the model a requester cannot disable or raise them. Dispatch authority validity (F8c)
will establish authority as observed during the dispatch session, not authority at the
instant of dispatch.

## Authority lifecycle over time (`TemporalLifecycle.lean`, F8b)

F8b proves what revocation and unknown status do to the F8a model, and shows by
kernel-evaluated witnesses what they do not do.

- A session that completes valid, in any reachable state, observed every member of its
  chain in order, and every observation was active
  (`observed_revocation_blocks_verify`). Each observation is the store's status at that
  event (`observe_records_status`). So a member observed revoked, or unknown, makes the
  session not valid (`revoked_observation_not_valid`, `unknown_observation_not_valid`).
- The idealized atomic verifier is valid only when every member is active in the one
  store state it reads at completion (`atomic_valid_all_active`).
- A reservation in state reserved moves to dispatched only through a completed valid
  session over the chain, verifier and position recorded for its charging reserve, used
  inside its window and within the configured session age (`new_dispatch_gate`). A session that observed a revoked or unknown
  member admits no new dispatch (`revoke_blocks_new_dispatch`).
- An admitted new dispatch has an admissible chain, every member observed active, and
  every member inside its window at the evaluation instant and at the dispatch instant
  (`new_dispatch_observed_authority`). This is authority as observed during the session.

Witnesses:

- The root is observed active, its revocation is accepted, the child is observed active.
  The sequential session completes valid, and the atomic verifier says revoked.
- The same gap with dispatch at completion and a maximum session age of 0: admitted. A
  session age bounds how long ago verification completed, not how long ago each member
  was observed.
- A session at 10:01, the root revoked at 10:20, dispatch at 10:21: admitted with no
  session age, refused with a session age of 60 s. A fresh session after the revocation
  stops at the root with REVOKED at index 0, and the dispatch is refused.
- A retry on a reservation already dispatched answers idempotent through F7 after the
  revocation. It admits nothing new.
- After a record that does not verify makes the root unknown, the handle from 10:00 still
  reserves, because the handle gate does not read the store, and a fresh session comes out
  unknown.

None of these results says the chain is still unrevoked at the dispatch instant. How a
dispatch establishes current authority is left to the F8e protocol work.

## Which chain charged (`TemporalComposition.lean`, F8c)

F7 establishes what was charged. F8c establishes which authority chain charged it, from
the trace itself.

- Association completeness: in every state reached from the initial state, the ledger
  holds a reservation exactly when the association holds an entry for it, and then the
  reservation charges the derived ids of the recorded chain, which is admissible
  (`assoc_complete`).
- Provenance: every association entry was written by an event of the trace. The event at
  the recorded position is a reserve of that ref by the recorded verifier, its handle's
  chain is the recorded chain, F7 answered reserved, and no later event charged the same
  ref (`assoc_provenance`).
- Dispatch authority validity (T9): a new transition from reserved to dispatched means the
  dispatch session's chain and verifier are those of the charging reserve, the chain is
  admissible, every member was observed active and is inside its window at the evaluation
  and dispatch instants, and the charged ids are exactly the bounded ancestors of the
  chain's leaf (`dispatch_authority_validity`). This is authority as observed during the
  session, not authority at the dispatch instant, and not evidence that a remote effect
  happened.

Kernel-evaluated witnesses: a handle verified at 10:00 reserves at 10:21 after a 10:20
revocation, is refused as stale with a 60 s maximum age, and reserves at 10:00:30 under
that age (T1). A reservation whose dispatch is refused after a revocation, and a control
whose dispatch is admitted (T6). The association cases: a fresh reserve records chain,
position and verifier, a same-footprint retry and a different all-unbounded chain with the
same footprint keep the original entry, cancel then reserve records the latest charging
reserve, a refused reserve and an F7 conflict leave the entry unchanged, commit after
revocation follows F7, a refused dispatch leaves the accounting unchanged, and a
successful dispatch uses the recorded chain and verifier.

`assoc_provenance` and `dispatch_authority_validity` use `Classical.choice` through a case
split on whether an event charges a ref, as other modules in this library do.

## Executable correspondence over time (`TemporalVectors.lean`, F8d)

`TemporalVectors.lean` generates `tests/v2/fixtures/lean-temporal-sequences.json` from the
F8 model: 14 boundary traces and 120 generated traces, each event with the model's result
and its full state afterwards (revocation status of every member, every completed session
outcome, the reservation association, every bounded counter and every reservation).
`tests/v2/lean-temporal-sequences.test.ts` replays every trace against signed SDK records
and compares the full state after every event. Events inside a verification session are
compared from inside the SDK's own revocation queries: the state after each store event
that lands between two observations, and the state at each observation. Charged
delegations are compared in chain order, and every clock read must be one of the trace's
times.

    lake env lean --run TemporalVectors.lean > ../../tests/v2/fixtures/lean-temporal-sequences.json

Two layers are compared, and the test labels each assertion with its layer:

- SDK behaviour: chain verification with its revocation queries, the revocation store and
  resolver, the handle gate (`consumeVerifiedAuthorityChain` through `reserve`), reserve,
  `markDispatched` on a reservation that is not reserved, commit and cancel.
- Harness rules: the reservation association and the dispatch admission rule. The SDK does
  not implement either. A match here is correspondence with the rule as written in the
  model, not evidence that the SDK enforces it.

Boundary traces cover the zero-session-age witness, the 10:01 / 10:20 / 10:21 gap with and
without a session age, a revocation accepted at the same instant before and after a
member's observation, exact expiry, exact and zero maximum age, cancel then reserve,
idempotent dispatch and commit after revocation, a handle from another verifier, an
unknown root, a member not yet valid and inadmissible chains. Separate traces make each
dispatch check fail alone: the verifier, the chain, the charging position and the window
end. Three checks cannot fail alone in a time-ordered trace, and the replay asserts the order:
the window start (a valid session was evaluated at or after every member's start, and a
dispatch is no earlier than its completion), completion no later than the dispatch, and
the session being complete (only store events interleave with a session).
Generated traces also reach admitted dispatches.

Model abstractions the replay respects:

- Verifier identity: the SDK ledger is built with one verifier. Every reserve in the
  corpus names that verifier, and sessions run by a second verifier produce handles the
  ledger refuses as a context mismatch.
- Structural outcomes: the model reports every inadmissible chain as one structural
  failure at index 0. The replay checks only that the SDK result is invalid, never its
  specific code or member.
- Observation times: a session keeps its statuses, evaluation time and completion time,
  not a time per observation. The replay checks the order of the SDK's revocation queries
  and the clock reads around each query against the trace.
- Revocation records always name the delegation they are stored under. A record that does
  not verify is a record with a broken signature.

Mutation evidence: in the SDK, dropping the handle gate's maximum age check, dropping its
window end, letting the verifier continue past a revoked member, and letting a second
revocation insert replace the first each fail the replay. In the harness, dropping the
dispatch rule's verifier, chain or window end check fails it. Corrupting the expected
status, counters or completed sessions at an event inside a session, or moving a
revocation to after a later observation, fails it. This is correspondence over the listed
traces, not a refinement proof.

## Atomic admission (`TemporalAdmission.lean`, F8e.1)

F8b shows that a dispatch session can admit a chain whose root was revoked after it was
observed (T3-zero, T3-gap). F8e.1 adds one event, `admit`, that reads every member's
status from the store in the same step that moves the reservation from reserved to
dispatched. The store and the admission share one ordering domain, the trace order.

Two execution profiles. In the legacy profile every F8a to F8d event behaves exactly as
before. In the admission profile a legacy dispatch that would start a new transition
from reserved is refused, so `admit` is the only way to make that move. `admit` is
available in both.

Decisions. The admission key is the reservation's action reference, the F7 `Ref` that
the reservation is keyed by, so the action is bound at reservation. The chain checked
at admission comes from the association the reserve recorded, never from the request,
so a request cannot rebind an admission. The recorded verifier is kept through
provenance and no verifier is consulted at admission. The admission instant in the
event is supplied by the enforcing component, not by the requester. `admit` takes no
verification session. In the admission profile, the atomic read replaces the
requirement of a session begun after the reservation, which rests on the fixed registry
and stable key resolution assumptions. A new admission is a step that finds the
reservation reserved and leaves it dispatched. The request is assumed authenticated and
entitled to admit.

- E1 and E2. When `admit` moves a reservation on from reserved, then at that step the
  recorded chain is admissible, every member is active in the store, no revocation
  record of any kind is stored for any member, and every member is inside its window at
  the admission instant (`new_admission_current_authority`, `admit_new_admission`).
- No bypass. In the admission profile, every step that moves a reservation from reserved
  to dispatched is an `admit` of that reservation whose recorded chain passed the atomic
  check at that step (`no_bypass`). It rests on an F7 fact proved here: only a dispatch
  of a reservation moves it from reserved to dispatched (`cstep_moves_to_dispatched`).
- E4. An `admit` of a reservation that is not reserved returns F7's dispatch answer and
  changes the ledger exactly as the legacy dispatch retry does (`admit_retry`). It admits
  nothing.
- E5. A reservation that is dispatched or committed stays so over any trace
  (`settled_stays`), so an action reference has at most one new admission
  (`no_second_admission`). A cancelled reservation can be reserved again with the same
  footprint, as in F7, and that new charge records a new association.
- E6. The ledger after any extended trace is the F7 chain run of the operations the
  trace passed to it, and F7's accounting and ceiling results hold after every prefix
  (`ledger_refinementX`, `admission_ledger_sound`). Commit and cancel are never blocked,
  so settlement independence (T5) applies unchanged.
- E7. A legacy trace run in the legacy profile reaches exactly the F8 state and passes
  exactly the F8 operations to the ledger (`runX_legacy`, `ledgerOpsX_legacy`).
- Composition with F8c and F8a, proved by induction on the extended trace so that
  recorded positions count every extended event, admissions included. Association
  completeness (`assoc_completeX`). Provenance: every association entry was written by
  the legacy reserve at its recorded position, with the recorded chain and verifier, and
  no later event charged the same reference (`assoc_provenanceX`). The store only grows
  (`runX_store_grows`), so a record stored for a chain member at any earlier state
  refuses every later admission over that chain (`stored_record_blocks_admission`).
  Together: a new admission checks the chain of the latest reserve that charged the
  reference, that chain is admissible, its derived ids are the charged ids, every member
  is active at the admission step and inside its window at the admission instant
  (`admission_authority_validity`).

Answers to an `admit`, by the state of the reservation:

| Reservation | Answer |
|---|---|
| Reserved, check passes | dispatched, a new admission |
| Reserved, check fails | refused |
| Dispatched | idempotent, from F7 |
| Committed or cancelled | invalid state, from F7 |
| Missing | not found, from F7 |

Commit directly from reserved stays allowed, as in F7. It is settlement and admits
nothing.

Time. The admission instant is an input that stands for one reading of a trusted clock
by the enforcing component. The model does not implement or check a clock, and no
theorem needs the trace to be ordered in time. E2 is about the supplied instant. An
implementation takes it from the enforcing component, never from the requester.
`OrderedX` states nondecreasing times for a recorded trace and agrees with F8a's
`Ordered` on legacy traces (`orderedX_base`).

Action reference. `Ref` is an abstract identifier. Proved: at most one new admission
per reference. Assumed: the reference names the intended action without ambiguity.
Left to an implementation: the action released for execution is the one the reference
names. F7 lets a cancelled reference be reserved again, and an admission then checks the
latest association. A witness shows it: revoking a member of the first chain only does
not refuse, revoking a member of the latest chain does.

Witnesses, all kernel evaluated: the T3-gap legacy dispatch is still admitted in the
legacy profile and refused in the admission profile, and `admit` at 10:21 is refused in
both. `admit` with nothing revoked admits with no session after the reservation. The
T3-zero revocation inside a session is seen by `admit` at the same instant. A root
record that does not verify, and a window that has closed, both refuse. After a new
admission and a later revocation, a retry answers idempotent and commit settles.

Not established here: that the external action ran, that a provider observed a later
revocation, or anything about a revocation that the store has not accepted. A store
restored to an earlier state is outside the model, which assumes the revocation history
only grows. Mutation checks, each of which breaks the build: the atomic check always
passes, a legacy dispatch is never blocked, a retry is refused instead of passed to F7,
an admission erases the association, a blocked dispatch resets the store, and a refused
admission does not advance the position.

## Correspondence with the TypeScript code

`Vectors.lean` uses executable deciders, each shown in Lean to equal its declarative
relation by a Lean theorem, except the string sort check, to generate
`tests/v2/fixtures/lean-correspondence.json`. It includes 720 two-record step cases
that the test signs and runs through `verifyAuthorityDelegationChain`. The test
`tests/v2/authority-lean-correspondence.test.ts` runs the SDK on every case.

The corpus covers a small universe exhaustively. A pass means the SDK and the model
agree on those cases, which is executable evidence, not a proof that they agree on
every input.

    lake env lean --run Vectors.lean > ../../tests/v2/fixtures/lean-correspondence.json
