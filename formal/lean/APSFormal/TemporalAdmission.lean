/-
APS formal model, F8e.1: atomic admission at dispatch.

Design: formal/lean/F8-DESIGN.md and the README section for this module.

F8a to F8c admit a new dispatch through a completed valid session begun after the
reservation. T3-zero and T3-gap show that this can admit a chain whose root was revoked
after an observation. F8e.1 adds one event, `admit`, that reads every member's status
from the store in the same step that moves the reservation from reserved to dispatched,
and an execution profile in which that event is the only way to make the move.

Profiles:
  legacy     every F8a to F8d event behaves exactly as before. `admit` is available too
  admission  a legacy dispatch that would start a new transition from reserved is
             refused. Every other legacy event behaves exactly as before

Decisions recorded here:
  The admission key is the reservation's action reference (F7 `Ref`). The chain that is
  checked comes from the association the reserve recorded, never from the request, so a
  request cannot rebind an admission and there is no conflict case. The recorded
  verifier is kept through provenance. No verifier is consulted at admission.
  The action is bound at reservation, because F7 keys the reservation by its action
  reference.
  `admit` takes no verification session. In the admission profile, the atomic read at
  the admission step replaces the requirement of a session begun after the reservation.
  This rests on the fixed registry and stable key resolution assumptions, under which
  structure and windows are functions of the chain and the instant.
  A new admission is a step that finds the reservation reserved and leaves it
  dispatched. Every theorem about current authority is stated for new admissions. A
  retry on a reservation that is no longer reserved gets F7's answer, exactly as the
  legacy dispatch retry does, and admits nothing.

Proved here:
  E1/E2  a new admission at a step finds every member of the recorded chain active in
         the store at that step (so no revocation record is stored for any member), the
         chain admissible, and every member inside its window at the admission instant
  no bypass  in the admission profile, a step that moves a reservation from reserved to
         dispatched is an `admit` for that reservation that passed the atomic check
  E4     a retry on a reservation that is not reserved returns F7's dispatch answer and
         changes the ledger exactly as the legacy retry does
  E5     once a reservation is dispatched or committed it is never reserved again, so an
         action reference has at most one new admission over any trace
  E6     the ledger after any extended trace is the F7 chain run of the operations the
         trace passed to it, so F7's reachable state results hold after every prefix
  E7     legacy traces in the legacy profile give exactly the F8 results and states
  composition  F8c's association completeness and provenance, and F8a's store growth,
         hold on extended traces with positions that count every extended event. So
         the chain an admission checks is the chain of the latest reserve that charged
         the reference, and a record stored at any earlier state refuses the admission

Modeling assumptions, in addition to F8a's. The store and the admission step share one
ordering domain, the trace order. The request is authenticated and its sender is
entitled to admit the current reservation under the reference. The admission instant is
an input that stands for one reading of a trusted clock. The model does not check it.
An action reference is an abstract identifier. That it names one intended action, and
that the action released for execution is that action, are requirements on an
implementation and are not proved here. F7 lets a cancelled reference be reserved again,
and an admission then checks the latest association. The admission point does not
establish that the external action ran.
-/
import APSFormal.TemporalComposition

namespace APS.TemporalAdmission

open APS.Ledger APS.ChainLedger APS.Temporal

inductive Profile where
  | legacy
  | admission
  deriving DecidableEq, Repr

/-- An extended event: a legacy event, or an atomic admission of reservation `r` at
time `t`. -/
inductive XEv where
  | base (x : TEv)
  | admit (t : Time) (r : Ref)

/-- The atomic admission check: the idealized atomic verifier over the recorded chain,
at the admission instant, against the store as it stands at this step. -/
def admitOk (R : Registry) (S : Store) (a : Assoc) (t : Time) : Bool :=
  decide (atomicOutcome R S a.chain t = .valid)

/-- A legacy dispatch on a reservation that is reserved, so it would start a new
transition. -/
def legacyNewDispatch (σ : St) (x : TEv) : Bool :=
  match x.ev with
  | .dispatch r _ =>
      match σ.L.res r with
      | some p => decide (p.state = .reserved)
      | none => false
  | _ => false

def blocked (prof : Profile) (σ : St) (x : TEv) : Bool :=
  decide (prof = .admission) && legacyNewDispatch σ x

/-- The F7 operation an admission passes to the ledger. A reserved reservation moves on
only if its association exists and the atomic check passes. A reservation that is not
reserved, or does not exist, passes through to F7 as the legacy dispatch retry does. -/
def admitOp (R : Registry) (σ : St) (t : Time) (r : Ref) : Option COp :=
  match σ.L.res r with
  | some p =>
      if p.state = .reserved then
        match σ.assoc r with
        | some a => if admitOk R σ.store a t then some (.dispatch r) else none
        | none => none
      else some (.dispatch r)
  | none => some (.dispatch r)

def emittedX (R : Registry) (cfg : Config) (prof : Profile) (σ : St) : XEv → Option COp
  | .base x => if blocked prof σ x then none else emitted R cfg σ x
  | .admit t r => admitOp R σ t r

def stepX (R : Registry) (cfg : Config) (prof : Profile) (σ : St) : XEv → Res × St
  | .base x =>
      if blocked prof σ x then (.refused .authority, { σ with pos := σ.pos + 1 })
      else Temporal.step R cfg σ x
  | .admit t r =>
      match admitOp R σ t r with
      | some o =>
          let out := cstep R σ.L o
          (.ledger out.1, { σ with L := out.2, pos := σ.pos + 1 })
      | none => (.refused .authority, { σ with pos := σ.pos + 1 })

def runX (R : Registry) (cfg : Config) (prof : Profile) : St → List XEv → St
  | σ, [] => σ
  | σ, e :: es => runX R cfg prof (stepX R cfg prof σ e).2 es

def ledgerOpsX (R : Registry) (cfg : Config) (prof : Profile) : St → List XEv → List COp
  | _, [] => []
  | σ, e :: es => (emittedX R cfg prof σ e).toList ++ ledgerOpsX R cfg prof (stepX R cfg prof σ e).2 es

/-! ### E7: legacy traces are unchanged -/

/-- In the legacy profile a legacy event steps exactly as in F8. -/
theorem stepX_legacy (R : Registry) (cfg : Config) (σ : St) (x : TEv) :
    stepX R cfg .legacy σ (.base x) = Temporal.step R cfg σ x := by
  simp [stepX, blocked]

/-- In the admission profile a legacy event that does not start a new dispatch steps
exactly as in F8. -/
theorem stepX_admission_other (R : Registry) (cfg : Config) (σ : St) (x : TEv)
    (h : legacyNewDispatch σ x = false) :
    stepX R cfg .admission σ (.base x) = Temporal.step R cfg σ x := by
  simp [stepX, blocked, h]

/-- E7. A legacy trace run in the legacy profile reaches exactly the F8 state, and
passes exactly the F8 operations to the ledger. -/
theorem runX_legacy (R : Registry) (cfg : Config) :
    ∀ (σ : St) (xs : List TEv), runX R cfg .legacy σ (xs.map .base) = Temporal.run R cfg σ xs
  | _, [] => rfl
  | σ, x :: xs => by
      simp only [List.map, runX, Temporal.run, stepX_legacy]
      exact runX_legacy R cfg _ xs

theorem ledgerOpsX_legacy (R : Registry) (cfg : Config) :
    ∀ (σ : St) (xs : List TEv),
      ledgerOpsX R cfg .legacy σ (xs.map .base) = Temporal.ledgerOps R cfg σ xs
  | _, [] => rfl
  | σ, x :: xs => by
      simp only [List.map, ledgerOpsX, Temporal.ledgerOps, stepX_legacy]
      have : emittedX R cfg .legacy σ (.base x) = emitted R cfg σ x := by
        simp [emittedX, blocked]
      rw [this, ledgerOpsX_legacy R cfg _ xs]

/-- E7, results. Each step of a legacy trace in the legacy profile returns the F8 result. -/
theorem stepX_legacy_result (R : Registry) (cfg : Config) (σ : St) (x : TEv) :
    (stepX R cfg .legacy σ (.base x)).1 = (Temporal.step R cfg σ x).1 := by
  rw [stepX_legacy]

/-! ### E6: ledger refinement -/

theorem stepX_L (R : Registry) (cfg : Config) (prof : Profile) (σ : St) (e : XEv) :
    (stepX R cfg prof σ e).2.L = crun R σ.L (emittedX R cfg prof σ e).toList := by
  cases e with
  | base x =>
      by_cases hb : blocked prof σ x = true
      · simp [stepX, emittedX, hb, crun]
      · have hb' : blocked prof σ x = false := by simpa using hb
        simp only [stepX, emittedX, hb', if_false, Bool.false_eq_true]
        exact step_L R cfg σ x
  | admit t r =>
      simp only [stepX, emittedX]
      cases admitOp R σ t r <;> simp [crun]

/-- E6. The ledger after any extended trace equals the F7 chain run of the operations
that trace passed to F7. -/
theorem ledger_refinementX (R : Registry) (cfg : Config) (prof : Profile) :
    ∀ (σ : St) (es : List XEv),
      (runX R cfg prof σ es).L = crun R σ.L (ledgerOpsX R cfg prof σ es)
  | _, [] => rfl
  | σ, e :: es => by
      rw [runX, ledgerOpsX, crun_append, ← stepX_L, ledger_refinementX R cfg prof _ es]

/-- E6. F7's reachable state results after every prefix of every extended trace. -/
theorem admission_ledger_sound (R : Registry) (cfg : Config) (prof : Profile)
    (es : List XEv) (n : Nat) :
    let L := (runX R cfg prof St.init (es.take n)).L
    (Accounting L ∧
      (∀ d, (L.counters d).reserved + (L.counters d).committed ≤ (limOf R d).cumulative)) ∧
    ChainInv R L := by
  intro L
  have hL : L = crun R empty (ledgerOpsX R cfg prof St.init (es.take n)) :=
    ledger_refinementX R cfg prof St.init (es.take n)
  refine ⟨?_, ?_⟩
  · have h := (chain_ledger_sound R (ledgerOpsX R cfg prof St.init (es.take n))).1
    rw [hL]
    exact ⟨h.1, h.2.1⟩
  · rw [hL]; exact crun_chainInv R empty _ (chainInv_empty R)

/-- Settlement independence carries over: commit and cancel are legacy events that are
never blocked, so T5 applies to them unchanged in both profiles. -/
theorem settle_not_blocked (prof : Profile) (σ : St) (t : Time) (r : Ref) :
    blocked prof σ ⟨t, .commit r⟩ = false ∧ blocked prof σ ⟨t, .cancel r⟩ = false := by
  simp [blocked, legacyNewDispatch]

/-! ### F7 facts used below -/

/-- The only F7 operation that moves a reserved reservation to dispatched is a dispatch
of that reservation. -/
theorem cstep_moves_to_dispatched (R : Registry) (L : Ledger) (o : COp) (r : Ref)
    (p q : Reservation) (hp : L.res r = some p) (hst : p.state = .reserved)
    (hq : (cstep R L o).2.res r = some q) (hqs : q.state = .dispatched) :
    o = .dispatch r := by
  unfold cstep at hq
  split at hq
  · cases o with
    | reserve r' u am ch =>
        exfalso
        simp only [toOp, Ledger.step, Ledger.reserve, Ledger.fresh] at hq
        by_cases e : r = r'
        · subst e
          simp only [hp] at hq
          repeat' split at hq
          all_goals (simp_all [setRes] <;> (subst hq; simp at hqs))
        · repeat' split at hq
          all_goals (simp_all [setRes] <;> (subst hq; simp at hqs))
    | dispatch r' =>
        by_cases e : r = r'
        · subst e; rfl
        · exfalso
          simp only [toOp, Ledger.step, Ledger.dispatch] at hq
          repeat' split at hq
          all_goals (simp_all [setRes] <;> (subst hq; simp at hqs))
    | commit r' =>
        exfalso
        simp only [toOp, Ledger.step, Ledger.commit] at hq
        by_cases e : r = r'
        · subst e
          simp only [hp] at hq
          repeat' split at hq
          all_goals (simp_all [setRes] <;> (subst hq; simp at hqs))
        · repeat' split at hq
          all_goals (simp_all [setRes] <;> (subst hq; simp at hqs))
    | cancel r' =>
        exfalso
        simp only [toOp, Ledger.step, Ledger.cancel] at hq
        by_cases e : r = r'
        · subst e
          simp only [hp] at hq
          repeat' split at hq
          all_goals (simp_all [setRes] <;> (subst hq; simp at hqs))
        · repeat' split at hq
          all_goals (simp_all [setRes] <;> (subst hq; simp at hqs))
  · simp_all

/-- A reservation that is dispatched or committed stays dispatched or committed. -/
theorem cstep_settled (R : Registry) (L : Ledger) (o : COp) (r : Ref) (p : Reservation)
    (hp : L.res r = some p) (hs : p.state = .dispatched ∨ p.state = .committed) :
    ∃ q, (cstep R L o).2.res r = some q ∧
      (q.state = .dispatched ∨ q.state = .committed) := by
  unfold cstep
  split
  · cases o with
    | reserve r' u am ch =>
        simp only [toOp, Ledger.step, Ledger.reserve, Ledger.fresh]
        by_cases e : r = r'
        · subst e
          simp only [hp]
          repeat' split
          all_goals rcases hs with hs | hs <;> simp_all [setRes]
        · repeat' split
          all_goals simp_all [setRes]
    | dispatch r' =>
        simp only [toOp, Ledger.step, Ledger.dispatch]
        by_cases e : r = r'
        · subst e
          simp only [hp]
          repeat' split
          all_goals rcases hs with hs | hs <;> simp_all [setRes]
        · repeat' split
          all_goals simp_all [setRes]
    | commit r' =>
        simp only [toOp, Ledger.step, Ledger.commit]
        by_cases e : r = r'
        · subst e
          simp only [hp]
          repeat' split
          all_goals rcases hs with hs | hs <;> simp_all [setRes]
        · repeat' split
          all_goals simp_all [setRes]
    | cancel r' =>
        simp only [toOp, Ledger.step, Ledger.cancel]
        by_cases e : r = r'
        · subst e
          simp only [hp]
          repeat' split
          all_goals rcases hs with hs | hs <;> simp_all [setRes]
        · repeat' split
          all_goals simp_all [setRes]
  · exact ⟨p, hp, hs⟩

/-! ### E1 and E2: current authority at a new admission -/

theorem admitOp_dispatch (R : Registry) (σ : St) (t : Time) (r : Ref) (o : COp)
    (he : admitOp R σ t r = some o) : o = .dispatch r := by
  simp only [admitOp] at he
  repeat' split at he
  all_goals simp_all

/-- The admission gate. A reserved reservation passes on only with an association whose
recorded chain passes the atomic check at this step. -/
theorem admit_gate (R : Registry) (σ : St) (t : Time) (r : Ref) (p : Reservation)
    (hp : σ.L.res r = some p) (hst : p.state = .reserved) (o : COp)
    (he : admitOp R σ t r = some o) :
    ∃ a, σ.assoc r = some a ∧ atomicOutcome R σ.store a.chain t = .valid := by
  simp only [admitOp, hp, hst, if_true] at he
  cases ha : σ.assoc r with
  | none => simp [ha] at he
  | some a =>
    simp only [ha] at he
    split at he
    · rename_i hok
      simp only [admitOk, decide_eq_true_eq] at hok
      exact ⟨a, rfl, hok⟩
    · simp at he

/-- An active status means the store holds no record at all for the delegation, valid
or not. -/
theorem status_active_no_record (S : Store) (d : Id) (h : S.status d = .active) :
    S.record d = none := by
  unfold Store.status at h
  cases hr : S.record d with
  | none => rfl
  | some rc =>
    simp only [hr] at h
    split at h <;> cases h

/-- E1 and E2 at the admission step. If an admission moves reservation `r` on from
reserved, then at that very step, against the store as it stands: the recorded chain is
admissible, every member is active, no revocation record of any kind is stored for any
member, and every member is inside its window at the admission instant `t`. -/
theorem new_admission_current_authority (R : Registry) (σ : St) (t : Time) (r : Ref)
    (p : Reservation) (hp : σ.L.res r = some p) (hst : p.state = .reserved)
    (o : COp) (he : admitOp R σ t r = some o) :
    ∃ a, σ.assoc r = some a ∧
      structural? R a.chain = none ∧
      (∀ d ∈ a.chain, σ.store.status d = .active) ∧
      (∀ d ∈ a.chain, σ.store.record d = none) ∧
      (∀ d ∈ a.chain, (R.record d).authority.time.not_before ≤ t ∧
        t < (R.record d).authority.time.not_after) := by
  obtain ⟨a, ha, hv⟩ := admit_gate R σ t r p hp hst o he
  have hall := atomic_valid_all_active R σ.store a.chain t hv
  obtain ⟨hs, hc, _⟩ := evalOutcome_valid (obs := a.chain.map σ.store.status) hv
  refine ⟨a, ha, hs, hall, fun d hd => status_active_no_record _ _ (hall d hd), ?_⟩
  intro d hd
  have hm : (⟨R.record d, .active⟩ : Revocation.Member) ∈ windowMembers R a.chain :=
    List.mem_map.mpr ⟨d, hd, rfl⟩
  exact (Revocation.currentPhase_none t 0 _).mp hc _ hm

/-- A step is a new admission of `r` when `r` is reserved before it and dispatched after
it. E1 and E2 for every new admission made by `admit`. -/
theorem admit_new_admission (R : Registry) (cfg : Config) (prof : Profile) (σ : St)
    (t : Time) (r : Ref) (p q : Reservation) (hp : σ.L.res r = some p)
    (hst : p.state = .reserved)
    (hq : (stepX R cfg prof σ (.admit t r)).2.L.res r = some q)
    (hqs : q.state = .dispatched) :
    ∃ o, admitOp R σ t r = some o := by
  cases ho : admitOp R σ t r with
  | some o => exact ⟨o, rfl⟩
  | none =>
    simp only [stepX, ho] at hq
    rw [hp] at hq; cases hq
    rw [hst] at hqs; cases hqs

/-! ### No bypass in the admission profile -/

/-- In the admission profile, every step that moves a reservation from reserved to
dispatched is an `admit` of that reservation whose recorded chain passed the atomic
check against the store at that step. No legacy event can make the move. -/
theorem no_bypass (R : Registry) (cfg : Config) (σ : St) (e : XEv) (r : Ref)
    (p q : Reservation) (hp : σ.L.res r = some p) (hst : p.state = .reserved)
    (hq : (stepX R cfg .admission σ e).2.L.res r = some q) (hqs : q.state = .dispatched) :
    ∃ t, e = .admit t r ∧ ∃ a, σ.assoc r = some a ∧
      atomicOutcome R σ.store a.chain t = .valid := by
  rw [stepX_L] at hq
  cases e with
  | base x =>
      exfalso
      cases ho : emittedX R cfg .admission σ (.base x) with
      | none =>
          simp only [ho, Option.toList, crun, hp] at hq
          cases hq; rw [hst] at hqs; cases hqs
      | some o =>
          simp only [ho, Option.toList, crun] at hq
          have hdo := cstep_moves_to_dispatched R σ.L o r p q hp hst hq hqs
          subst hdo
          simp only [emittedX] at ho
          split at ho
          · simp at ho
          · rename_i hb
            rcases x with ⟨t, ev⟩
            cases ev with
            | dispatch r' s =>
                have h' := emitted_dispatch_op R cfg σ t r' s _ ho
                cases h'
                simp [blocked, legacyNewDispatch, hp, hst] at hb
            | reserve h w r' u am =>
                simp only [emitted] at ho
                repeat' split at ho
                all_goals simp_all
            | _ => simp [emitted] at ho
  | admit t r' =>
      cases ho : emittedX R cfg .admission σ (.admit t r') with
      | none =>
          simp only [ho, Option.toList, crun, hp] at hq
          cases hq; rw [hst] at hqs; cases hqs
      | some o =>
          simp only [ho, Option.toList, crun] at hq
          have hdo := cstep_moves_to_dispatched R σ.L o r p q hp hst hq hqs
          subst hdo
          simp only [emittedX] at ho
          have h' := admitOp_dispatch R σ t r' _ ho
          cases h'
          exact ⟨t, rfl, admit_gate R σ t r p hp hst _ ho⟩

/-! ### E4: retries -/

/-- E4. An admission of a reservation that is not reserved, or does not exist, returns
F7's dispatch answer and changes the ledger exactly as the legacy dispatch retry does,
with any session. It never consults the store. -/
theorem admit_retry (R : Registry) (cfg : Config) (prof : Profile) (σ : St) (t : Time)
    (r : Ref) (s : Sid) (h : ∀ p, σ.L.res r = some p → p.state ≠ .reserved) :
    (stepX R cfg prof σ (.admit t r)).1 = (Temporal.step R cfg σ ⟨t, .dispatch r s⟩).1 ∧
      (stepX R cfg prof σ (.admit t r)).2.L = (Temporal.step R cfg σ ⟨t, .dispatch r s⟩).2.L := by
  cases hr : σ.L.res r with
  | none => simp [stepX, admitOp, Temporal.step, emitted, hr]
  | some p =>
      have hn := h p hr
      simp [stepX, admitOp, Temporal.step, emitted, hr, hn]

/-! ### E5: one new admission per action reference -/

theorem settled_stays (R : Registry) (cfg : Config) (prof : Profile) :
    ∀ (σ : St) (es : List XEv) (r : Ref) (p : Reservation),
      σ.L.res r = some p → (p.state = .dispatched ∨ p.state = .committed) →
      ∃ q, (runX R cfg prof σ es).L.res r = some q ∧
        (q.state = .dispatched ∨ q.state = .committed)
  | _, [], _, p, hp, hs => ⟨p, hp, hs⟩
  | σ, e :: es, r, p, hp, hs => by
      have hstep : ∃ q, (stepX R cfg prof σ e).2.L.res r = some q ∧
          (q.state = .dispatched ∨ q.state = .committed) := by
        rw [stepX_L]
        cases ho : emittedX R cfg prof σ e with
        | none => exact ⟨p, by simp [crun, hp], hs⟩
        | some o => simpa [crun] using cstep_settled R σ.L o r p hp hs
      obtain ⟨q, hq, hqs⟩ := hstep
      exact settled_stays R cfg prof _ es r q hq hqs

/-- E5. After a new admission the reservation is never reserved again, so no later step
can make a second new admission for the same action reference. This holds in both
profiles and for legacy dispatch as well. -/
theorem no_second_admission (R : Registry) (cfg : Config) (prof : Profile) (σ : St)
    (es : List XEv) (r : Ref) (p : Reservation) (hp : σ.L.res r = some p)
    (hs : p.state = .dispatched) (q : Reservation)
    (hq : (runX R cfg prof σ es).L.res r = some q) : q.state ≠ .reserved := by
  obtain ⟨q', hq', hqs'⟩ := settled_stays R cfg prof σ es r p hp (Or.inl hs)
  rw [hq] at hq'; cases hq'
  rcases hqs' with h | h <;> rw [h] <;> decide

/-! ### Composition: association, provenance and store growth on extended traces

F8c's results are about `Temporal.run`. An extended trace also holds `admit` events and
blocked dispatches, and each of them advances the trace position. The results are lifted
here by induction on the extended trace itself, so recorded positions index the extended
trace. -/

/-- Every extended event advances the trace position by one. -/
theorem stepX_pos (R : Registry) (cfg : Config) (prof : Profile) (σ : St) (e : XEv) :
    (stepX R cfg prof σ e).2.pos = σ.pos + 1 := by
  cases e with
  | base x =>
      by_cases hb : blocked prof σ x = true
      · simp [stepX, hb]
      · have hb' : blocked prof σ x = false := by simpa using hb
        simp [stepX, hb', Temporal.step]
  | admit t r =>
      cases h : admitOp R σ t r <;> simp [stepX, h]

/-- An admission changes only the ledger and the position. -/
theorem stepX_admit_frame (R : Registry) (cfg : Config) (prof : Profile) (σ : St) (t : Time)
    (r : Ref) :
    (stepX R cfg prof σ (.admit t r)).2.assoc = σ.assoc ∧
    (stepX R cfg prof σ (.admit t r)).2.store = σ.store ∧
    (stepX R cfg prof σ (.admit t r)).2.sess = σ.sess := by
  cases h : admitOp R σ t r <;> simp [stepX, h]

theorem assocInvX_step (R : Registry) (cfg : Config) (prof : Profile) (σ : St) (e : XEv)
    (h : AssocInv R σ) : AssocInv R (stepX R cfg prof σ e).2 := by
  cases e with
  | base x =>
      by_cases hb : blocked prof σ x = true
      · apply assocInv_of_settle h <;> simp [stepX, hb]
      · have hb' : blocked prof σ x = false := by simpa using hb
        have hs : stepX R cfg prof σ (.base x) = Temporal.step R cfg σ x := by
          simp [stepX, hb']
        rw [hs]; exact assocInv_step R cfg σ x h
  | admit t r =>
      apply assocInv_of_settle h (stepX_admit_frame R cfg prof σ t r).1
      intro x
      cases ho : admitOp R σ t r with
      | none => simp [stepX, ho]
      | some o =>
          have hd := admitOp_dispatch R σ t r o ho
          subst hd
          simp only [stepX, ho]
          exact cstep_settle_ids R σ.L (.dispatch r) (by intros; simp) x

theorem assocInvX_run (R : Registry) (cfg : Config) (prof : Profile) :
    ∀ (σ : St) (es : List XEv), AssocInv R σ → AssocInv R (runX R cfg prof σ es)
  | _, [], h => h
  | σ, e :: es, h => assocInvX_run R cfg prof _ es (assocInvX_step R cfg prof σ e h)

/-- Association completeness on extended traces. In every state reached from the initial
state, in either profile, the ledger holds a reservation exactly when the association
holds an entry for it, and then the reservation charges the derived ids of the recorded
chain, which is admissible. -/
theorem assoc_completeX (R : Registry) (cfg : Config) (prof : Profile) (es : List XEv) :
    AssocInv R (runX R cfg prof St.init es) :=
  assocInvX_run R cfg prof St.init es (assocInv_init R)

/-! #### Store growth -/

theorem stepX_store_grows (R : Registry) (cfg : Config) (prof : Profile) (σ : St) (e : XEv)
    (d : Id) :
    (σ.store.tracked d = true → (stepX R cfg prof σ e).2.store.tracked d = true) ∧
    (∀ rc, σ.store.record d = some rc →
      (stepX R cfg prof σ e).2.store.record d = some rc) := by
  cases e with
  | base x =>
      by_cases hb : blocked prof σ x = true
      · simp [stepX, hb]
      · have hb' : blocked prof σ x = false := by simpa using hb
        have hs : stepX R cfg prof σ (.base x) = Temporal.step R cfg σ x := by
          simp [stepX, hb']
        rw [hs]; exact store_grows R cfg σ x d
  | admit t r =>
      rw [(stepX_admit_frame R cfg prof σ t r).2.1]; exact ⟨id, fun _ h => h⟩

/-- The store only grows across any extended trace: a tracked delegation stays tracked
and a stored record never changes or disappears. -/
theorem runX_store_grows (R : Registry) (cfg : Config) (prof : Profile) :
    ∀ (σ : St) (es : List XEv) (d : Id),
      (σ.store.tracked d = true → (runX R cfg prof σ es).store.tracked d = true) ∧
      (∀ rc, σ.store.record d = some rc → (runX R cfg prof σ es).store.record d = some rc)
  | _, [], _ => ⟨id, fun _ h => h⟩
  | σ, e :: es, d =>
      have h1 := stepX_store_grows R cfg prof σ e d
      have h2 := runX_store_grows R cfg prof (stepX R cfg prof σ e).2 es d
      ⟨fun h => h2.1 (h1.1 h), fun rc h => h2.2 rc (h1.2 rc h)⟩

/-- E1 over history. A record stored for delegation `d` at any earlier state, verifying
or not, refuses every later admission of a reserved reservation whose recorded chain
holds `d`, after any extended trace. -/
theorem stored_record_blocks_admission (R : Registry) (cfg : Config) (prof : Profile)
    (σ : St) (es : List XEv) (d : Id) (rc : RevRecord) (hrec : σ.store.record d = some rc)
    (t : Time) (r : Ref) (p : Reservation)
    (hp : (runX R cfg prof σ es).L.res r = some p) (hst : p.state = .reserved)
    (a : Assoc) (ha : (runX R cfg prof σ es).assoc r = some a) (hd : d ∈ a.chain) :
    admitOp R (runX R cfg prof σ es) t r = none := by
  cases he : admitOp R (runX R cfg prof σ es) t r with
  | none => rfl
  | some o =>
    obtain ⟨a', ha', _, _, hnone, _⟩ := new_admission_current_authority R _ t r p hp hst o he
    rw [ha] at ha'; cases ha'
    have hkeep := (runX_store_grows R cfg prof σ es d).2 rc hrec
    rw [hnone d hd] at hkeep; cases hkeep

/-! #### Provenance -/

/-- Extended event `e` charges ref `r` from state `σ`: it is a legacy reserve of `r` that
F7 answered reserved. An `admit` never charges. -/
def ChargesX (R : Registry) (cfg : Config) (σ : St) (e : XEv) (r : Ref) : Prop :=
  ∃ x, e = .base x ∧ Charges R cfg σ x r

theorem charges_not_blocked (R : Registry) (cfg : Config) (prof : Profile) (σ : St) (x : TEv)
    (r : Ref) (hc : Charges R cfg σ x r) : blocked prof σ x = false := by
  obtain ⟨hh, w, u, am, hx, _⟩ := hc
  simp [blocked, legacyNewDispatch, hx]

theorem assoc_unchangedX (R : Registry) (cfg : Config) (prof : Profile) (σ : St) (e : XEv)
    (r : Ref) (hn : ¬ ChargesX R cfg σ e r) :
    (stepX R cfg prof σ e).2.assoc r = σ.assoc r := by
  cases e with
  | base x =>
      by_cases hb : blocked prof σ x = true
      · simp [stepX, hb]
      · have hb' : blocked prof σ x = false := by simpa using hb
        have hs : stepX R cfg prof σ (.base x) = Temporal.step R cfg σ x := by
          simp [stepX, hb']
        rw [hs]
        exact assoc_unchanged R cfg σ x r (fun hc => hn ⟨x, rfl, hc⟩)
  | admit t r' => rw [(stepX_admit_frame R cfg prof σ t r').1]

theorem assoc_provenance_genX (R : Registry) (cfg : Config) (prof : Profile) (r : Ref)
    (a : Assoc) :
    ∀ (es : List XEv) (σ : St), (runX R cfg prof σ es).assoc r = some a →
      (σ.assoc r = some a ∧
        ∀ k y, es[k]? = some y → ¬ ChargesX R cfg (runX R cfg prof σ (es.take k)) y r) ∨
      (∃ k x hh u am ses, es[k]? = some (.base x) ∧ a.pos = σ.pos + k ∧
        x.ev = .reserve hh a.verifier r u am ∧
        (runX R cfg prof σ (es.take k)).sess hh = some ses ∧ ses.ids = a.chain ∧
        ses.verifier = a.verifier ∧ Charges R cfg (runX R cfg prof σ (es.take k)) x r ∧
        ∀ j y, k < j → es[j]? = some y →
          ¬ ChargesX R cfg (runX R cfg prof σ (es.take j)) y r)
  | [], σ, h => Or.inl ⟨h, fun k y hy => by simp at hy⟩
  | e :: es, σ, h => by
      have ih := assoc_provenance_genX R cfg prof r a es (stepX R cfg prof σ e).2 h
      rcases ih with ⟨h1, hlater⟩ | ⟨k, y, hh, u, am, ses, hy, hpos, hev, hses, hids, hver, hch, hl⟩
      · by_cases hc : ChargesX R cfg σ e r
        · obtain ⟨x, hxe, hc'⟩ := hc
          subst hxe
          obtain ⟨hh, u, am, ses, hx, hs, hA⟩ := charges_spec R cfg σ x r hc'
          have hb := charges_not_blocked R cfg prof σ x r hc'
          have hA' : (stepX R cfg prof σ (.base x)).2.assoc r =
              some ⟨ses.ids, σ.pos, ses.verifier⟩ := by
            simpa [stepX, hb] using hA
          rw [hA', Option.some.injEq] at h1
          subst h1
          refine Or.inr ⟨0, x, hh, u, am, ses, by simp, by simp, hx, hs, rfl, rfl, hc', ?_⟩
          intro j z hj hz
          cases j with
          | zero => omega
          | succ j' => exact hlater j' z (by simpa using hz)
        · refine Or.inl ⟨by rw [← assoc_unchangedX R cfg prof σ e r hc]; exact h1, ?_⟩
          intro k z hz
          cases k with
          | zero =>
            simp only [List.getElem?_cons_zero, Option.some.injEq] at hz
            subst hz; exact hc
          | succ k' => exact hlater k' z (by simpa using hz)
      · refine Or.inr ⟨k + 1, y, hh, u, am, ses, by simpa using hy, ?_, hev, hses, hids, hver,
          hch, ?_⟩
        · rw [hpos, stepX_pos]; omega
        · intro j z hj hz
          cases j with
          | zero => omega
          | succ j' => exact hl j' z (by omega) (by simpa using hz)

/-- Provenance on extended traces. Every association entry in a state reached from the
initial state, in either profile, was written by an event of the extended trace: the
event at the recorded position is a legacy reserve of the same ref by the recorded
verifier, its handle's chain is the recorded chain, F7 answered reserved, and no later
event charged the same ref. Positions index the extended trace, admissions included. -/
theorem assoc_provenanceX (R : Registry) (cfg : Config) (prof : Profile) (es : List XEv)
    (r : Ref) (a : Assoc) (h : (runX R cfg prof St.init es).assoc r = some a) :
    ∃ x hh u am ses, es[a.pos]? = some (.base x) ∧ x.ev = .reserve hh a.verifier r u am ∧
      (runX R cfg prof St.init (es.take a.pos)).sess hh = some ses ∧ ses.ids = a.chain ∧
      ses.verifier = a.verifier ∧
      Charges R cfg (runX R cfg prof St.init (es.take a.pos)) x r ∧
      ∀ j y, a.pos < j → es[j]? = some y →
        ¬ ChargesX R cfg (runX R cfg prof St.init (es.take j)) y r := by
  rcases assoc_provenance_genX R cfg prof r a es St.init h with
    ⟨h1, _⟩ | ⟨k, x, hh, u, am, ses, hx, hpos, hev, hs, hid, hv, hc, hl⟩
  · simp [St.init] at h1
  · have hk : a.pos = k := by simpa [St.init] using hpos
    rw [hk]
    exact ⟨x, hh, u, am, ses, hx, hev, hs, hid, hv, hc, hl⟩

/-- Admission authority validity. A new admission of `r` in a state reached from the
initial state means: the chain checked is the chain of the latest reserve that charged
`r`, and that reserve is an event of the extended trace whose handle had the same chain.
The chain is admissible, the charged ids are its derived ids, every member is active in
the store at the admission step, and every member is inside its window at the supplied
admission instant. -/
theorem admission_authority_validity (R : Registry) (cfg : Config) (prof : Profile)
    (es : List XEv) (t : Time) (r : Ref) (p : Reservation)
    (hp : (runX R cfg prof St.init es).L.res r = some p) (hst : p.state = .reserved)
    (o : COp) (he : admitOp R (runX R cfg prof St.init es) t r = some o) :
    ∃ a, (runX R cfg prof St.init es).assoc r = some a ∧
      (∃ x hh u am hses, es[a.pos]? = some (.base x) ∧ x.ev = .reserve hh a.verifier r u am ∧
        (runX R cfg prof St.init (es.take a.pos)).sess hh = some hses ∧ hses.ids = a.chain) ∧
      Admissible R a.chain ∧ p.ids = derivedIds R a.chain ∧
      (∀ d ∈ a.chain, (runX R cfg prof St.init es).store.status d = .active) ∧
      (∀ d ∈ a.chain, (R.record d).authority.time.not_before ≤ t ∧
        t < (R.record d).authority.time.not_after) := by
  obtain ⟨a, ha, _, hall, _, hwin⟩ := new_admission_current_authority R _ t r p hp hst o he
  obtain ⟨hids, hadm⟩ := (assoc_completeX R cfg prof es).2 r p a hp ha
  obtain ⟨x, hh, u, am, hses, hx, hev, hs0, hc0, _, _, _⟩ :=
    assoc_provenanceX R cfg prof es r a ha
  exact ⟨a, ha, ⟨x, hh, u, am, hses, hx, hev, hs0, hc0⟩, hadm, hids, hall, hwin⟩

/-! ### Time

The admission instant `t` is an input of the model. It stands for one reading of a
trusted clock by the enforcing component. The model does not implement or check a
clock, and no theorem above needs the trace to be ordered in time. E2 says the members
are inside their windows at the supplied `t`. An implementation takes `t` from the
enforcing component, never from the requester. `OrderedX` is the condition a recorded
trace meets when its times come from one nondecreasing clock, for use in the executable
correspondence. -/

def timeOf : XEv → Time
  | .base x => x.time
  | .admit t _ => t

/-- Nondecreasing times. Events with equal times are ordered by position. -/
def OrderedX : List XEv → Prop
  | [] => True
  | [_] => True
  | a :: b :: rest => timeOf a ≤ timeOf b ∧ OrderedX (b :: rest)

/-- On legacy traces `OrderedX` is F8a's `Ordered`. -/
theorem orderedX_base : ∀ (xs : List TEv), OrderedX (xs.map .base) ↔ Ordered xs
  | [] => Iff.rfl
  | [_] => Iff.rfl
  | a :: b :: rest => by
      have ih := orderedX_base (b :: rest)
      show (a.time ≤ b.time ∧ OrderedX ((b :: rest).map .base)) ↔
        (a.time ≤ b.time ∧ Ordered (b :: rest))
      rw [ih]

/-! ### Witnesses -/

/-- The T3-gap trace from F8b as legacy events: reserved at 10:00, a session at 10:01,
the root revoked at 10:20. -/
def gapPrefix : List XEv :=
  (reservedAt10 ++ sessionAt 2 36060000 ++ [revokeRoot 37200000]).map .base

/-- Legacy profile: the legacy dispatch at 10:21 is still admitted, exactly as T3-gap. -/
example : (stepX wide noLimits .legacy (runX wide noLimits .legacy St.init gapPrefix)
    (.base ⟨37260000, .dispatch 10 2⟩)).1 = .ledger (.ledger .dispatched) := by decide

/-- Admission profile: the same legacy dispatch is refused. -/
example : (stepX wide noLimits .admission (runX wide noLimits .admission St.init gapPrefix)
    (.base ⟨37260000, .dispatch 10 2⟩)).1 = .refused .authority := by decide

/-- Admission profile: `admit` at 10:21 reads the root revoked and is refused. -/
example : (stepX wide noLimits .admission (runX wide noLimits .admission St.init gapPrefix)
    (.admit 37260000 10)).1 = .refused .authority := by decide

/-- `admit` refuses in the legacy profile too: the check does not depend on the profile. -/
example : (stepX wide noLimits .legacy (runX wide noLimits .legacy St.init gapPrefix)
    (.admit 37260000 10)).1 = .refused .authority := by decide

/-- With nothing revoked, `admit` at 10:01 admits with no verification session after the
reservation. -/
example : (stepX wide noLimits .admission
    (runX wide noLimits .admission St.init (reservedAt10.map .base))
    (.admit 36060000 10)).1 = .ledger (.ledger .dispatched) := by decide

/-- T3-zero: the revocation inside the session that makes the legacy dispatch at
completion admit is seen by `admit` at the same instant. -/
example : (stepX wide sessionAge0 .admission
    (runX wide sessionAge0 .admission St.init ((reservedAt10 ++ gapSession 2).map .base))
    (.admit 36060003 10)).1 = .refused .authority := by decide

/-- A root record that does not verify makes the root unknown, and `admit` refuses. -/
example : (stepX wide noLimits .admission
    (runX wide noLimits .admission St.init ((reservedAt10 ++ [unknownRoot]).map .base))
    (.admit 37260000 10)).1 = .refused .authority := by decide

/-- A window that has closed at the admission instant refuses, with nothing revoked. -/
example : (stepX wide noLimits .admission
    (runX wide noLimits .admission St.init (reservedAt10.map .base))
    (.admit 100000000 10)).1 = .refused .authority := by decide

/-- E4: after a new admission and a later revocation, a retry answers idempotent through
F7 and admits nothing new. -/
example : (stepX wide noLimits .admission
    (runX wide noLimits .admission St.init
      (reservedAt10.map .base ++ [.admit 36060000 10, .base (revokeRoot 37200000)]))
    (.admit 37260000 10)).1 = .ledger (.ledger .idempotent) := by decide

/-- Commit after a new admission settles through F7 as before. -/
example : (stepX wide noLimits .admission
    (runX wide noLimits .admission St.init
      (reservedAt10.map .base ++ [.admit 36060000 10, .base (revokeRoot 37200000)]))
    (.base ⟨37260000, .commit 10⟩)).1 = .ledger (.ledger .committed) := by decide

/-- F7's answers to an admission of a reservation that is not reserved differ by state.
Committed and cancelled answer invalid state, a missing reference answers not found.
Only an already dispatched reservation answers idempotent. -/
example : (stepX wide noLimits .admission
    (runX wide noLimits .admission St.init (reservedAt10.map .base ++ [.base ⟨36000000, .commit 10⟩]))
    (.admit 36060000 10)).1 = .ledger (.ledger .invalidState) := by decide

example : (stepX wide noLimits .admission
    (runX wide noLimits .admission St.init (reservedAt10.map .base ++ [.base ⟨36000000, .cancel 10⟩]))
    (.admit 36060000 10)).1 = .ledger (.ledger .invalidState) := by decide

example : (stepX wide noLimits .admission
    (runX wide noLimits .admission St.init (reservedAt10.map .base))
    (.admit 36060000 99)).1 = .ledger (.ledger .notFound) := by decide

/-- Cancel, then reserve the same action reference again through `[1, 5]`. An admission
checks the latest association: revoking 4, a member of the first chain only, does not
refuse it. -/
def reReserved : List XEv :=
  ((leavesReserved ++ [⟨0, .cancel 10⟩, ⟨0, .reserve 2 0 10 "usd" 5⟩] : List TEv)).map .base

example : (stepX twoLeaves noLimits .admission
    (runX twoLeaves noLimits .admission St.init (reReserved ++ [.base ⟨0, .accept 4 ⟨4, 0, true⟩⟩]))
    (.admit 0 10)).1 = .ledger (.ledger .dispatched) := by decide

/-- Revoking 5, a member of the latest chain, refuses it. -/
example : (stepX twoLeaves noLimits .admission
    (runX twoLeaves noLimits .admission St.init (reReserved ++ [.base ⟨0, .accept 5 ⟨5, 0, true⟩⟩]))
    (.admit 0 10)).1 = .refused .authority := by decide

/-- Positions index the extended trace: after an admission of another reference, a
reserve records the position that counts the admission. -/
example : (runX wide noLimits .admission St.init
    (reservedAt10.map .base ++ [.admit 36060000 10, .base ⟨36060000, .reserve 1 0 11 "usd" 20⟩])).assoc 11 =
      some ⟨[1, 2], 8, 0⟩ := by decide

end APS.TemporalAdmission

#print axioms APS.TemporalAdmission.runX_legacy

#print axioms APS.TemporalAdmission.ledgerOpsX_legacy

#print axioms APS.TemporalAdmission.admission_ledger_sound

#print axioms APS.TemporalAdmission.new_admission_current_authority

#print axioms APS.TemporalAdmission.admit_new_admission

#print axioms APS.TemporalAdmission.no_bypass

#print axioms APS.TemporalAdmission.admit_retry

#print axioms APS.TemporalAdmission.no_second_admission

#print axioms APS.TemporalAdmission.assoc_completeX

#print axioms APS.TemporalAdmission.assoc_provenanceX

#print axioms APS.TemporalAdmission.runX_store_grows

#print axioms APS.TemporalAdmission.stored_record_blocks_admission

#print axioms APS.TemporalAdmission.admission_authority_validity
