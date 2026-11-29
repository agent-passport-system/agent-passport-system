/-
APS formal model, F8a: authority over time, temporal foundation.

Design: F8 revision 4 (project doc claude/f8-authority-over-time-design.md).

F5 says what one verification at one instant concludes. F7 says the chain-driven ledger
keeps its accounting invariants. This module puts both on one timeline. A trace is a
list of timed events. Revocation records arrive in a first-wins store. Verification is
a session of events (begin, one observation per member, complete), so a revocation can
be accepted between two observations. A completed valid session is a handle. Reserve
checks the handle gate and then runs the F7 chain step. Dispatch checks the F7 state
first and passes retries through, and admits a new transition from reserved to
dispatched only through a fresh session over the chain that charged the reservation.
Commit and cancel run the F7 step with no authority check.

Every event is folded in order. Each step returns its result and the F7 operation, if
any, that it passed to the ledger. The ledger changes only through that operation.

Proved in F8a:
  T4  store and session events leave the ledger and the reservation association equal
  T5  commit and cancel return exactly the F7 result on the ledger, whatever the
      store, the sessions and the association hold
  T8  the ledger after any trace equals the F7 chain run of the operations the trace
      passed to it, so F7's reachable state results hold after every prefix
  completion is terminal: a completed session never changes again
  the store only grows: tracking is never removed and a stored record never changes

Modeling assumptions. The registry is authenticated, as in F7: signatures, record id
hashing, root trust and the historical authority of keys are not modeled. Whether a
stored revocation record verifies is fixed for the whole trace, which states that the
revoker key resolver answers stably. Times are abstract milliseconds.

Not here: the lifecycle results (F8b), the witnesses and dispatch authority validity
(F8c), and the executable correspondence with the SDKs (F8d).
-/
import APSFormal.Revocation
import APSFormal.ChainLedger

namespace APS.Temporal

open APS.Ledger APS.ChainLedger

abbrev Time := Nat
abbrev Sid := Nat
abbrev Vid := Nat

/-! ### Revocation store -/

/-- A revocation record. `target` is the delegation it names. `signed` is whether its
signature and revoker key check out, fixed for the whole trace, which states that the
revoker key resolver answers stably and that a stored record is never mutated. -/
structure RevRecord where
  target : Id
  revokedAt : Time
  signed : Bool
  deriving DecidableEq, Repr

structure Store where
  tracked : Id → Bool
  record : Id → Option RevRecord

def Store.empty : Store := ⟨fun _ => false, fun _ => none⟩

/-- The resolver's answer. The asserted `revokedAt` is never compared with any time:
a revocation counts from the moment the store holds it. -/
def RevRecord.verifies (rc : RevRecord) (d : Id) : Bool := rc.signed && rc.target == d

def Store.status (S : Store) (d : Id) : Revocation.Status :=
  match S.record d with
  | some rc => if rc.verifies d then .revoked else .unknown
  | none => if S.tracked d then .active else .unknown

def Store.track (S : Store) (d : Id) : Store :=
  ⟨fun x => if x = d then true else S.tracked x, S.record⟩

/-- First wins. A new record is stored whether or not it verifies, and it also tracks. -/
def Store.accept (S : Store) (d : Id) (rc : RevRecord) : Store :=
  match S.record d with
  | some _ => S
  | none => ⟨fun x => if x = d then true else S.tracked x,
             fun x => if x = d then some rc else S.record x⟩

/-! ### Verification sessions -/

inductive Phase where
  | observing
  | completed
  deriving DecidableEq, Repr

/-- A session's outcome: F5's outcome, or `malformed` for a session whose events do not
follow the verifier's order. No SDK run produces `malformed`. -/
inductive SOut where
  | ok (o : Revocation.Outcome)
  | malformed
  deriving DecidableEq, Repr

structure Session where
  verifier : Vid
  ids : List Id
  e : Time
  obs : List Revocation.Status
  bad : Bool
  phase : Phase
  v : Time
  outcome : SOut
  beganAt : Nat
  /-- The idealized atomic verifier's outcome, set at completion. -/
  atomic : SOut

/-- The structural phases: the F7 admissibility of the chain. -/
def structural? (R : Registry) (ids : List Id) : Option Nat :=
  if admissible? R (.reserve 0 "" 0 ids) then none else some 0

/-- Members for the window phase. The status is not read there. -/
def windowMembers (R : Registry) (ids : List Id) : List Revocation.Member :=
  ids.map fun d => ⟨R.record d, .active⟩

/-- Members as observed, in chain order. -/
def observedMembers (R : Registry) (ids : List Id) (obs : List Revocation.Status) :
    List Revocation.Member :=
  (ids.zip obs).map fun p => ⟨R.record p.1, p.2⟩

/-- F5's phases in order: structure, windows at `e`, observed statuses. -/
def evalOutcome (R : Registry) (ids : List Id) (e : Time) (obs : List Revocation.Status) :
    Revocation.Outcome :=
  match structural? R ids with
  | some i => .invalid .structural i
  | none =>
    match Revocation.currentPhase e 0 (windowMembers R ids) with
    | some o => o
    | none =>
      match Revocation.revocationPhase 0 (observedMembers R ids obs) with
      | some o => o
      | none => .valid

/-- Whether the verifier reaches the revocation phase at all. -/
def expectsObs (R : Registry) (ids : List Id) (e : Time) : Bool :=
  (structural? R ids).isNone && (Revocation.currentPhase e 0 (windowMembers R ids)).isNone

/-- Observations in chain order that stop exactly at the first status that is not
active, or at the end of the chain. -/
def obsShape : List Id → List Revocation.Status → Bool
  | [], [] => true
  | _ :: _, [] => false
  | [], _ :: _ => false
  | _ :: ds, st :: sts => if st = .active then obsShape ds sts else sts.isEmpty

def finish (R : Registry) (ses : Session) : SOut :=
  if ses.bad then .malformed
  else if expectsObs R ses.ids ses.e then
    if obsShape ses.ids ses.obs then .ok (evalOutcome R ses.ids ses.e ses.obs) else .malformed
  else if ses.obs.isEmpty then .ok (evalOutcome R ses.ids ses.e ses.obs) else .malformed

/-- The idealized atomic verifier: structure and windows at `e` as in the sequential
verifier, and every member's status read from the single store state at completion. It
is a reference point for T2-atomic. The SDK verifier is the sequential one. -/
def atomicOutcome (R : Registry) (S : Store) (ids : List Id) (e : Time) : Revocation.Outcome :=
  evalOutcome R ids e (ids.map S.status)

/-- The placeholder session an orphan event creates. It can never complete valid. -/
def orphan (t : Time) (pos : Nat) : Session :=
  ⟨0, [], t, [], true, .observing, 0, .malformed, pos, .malformed⟩

/-! ### Handles and gates -/

def validFrom (R : Registry) (ids : List Id) : Time :=
  ids.foldl (fun a d => max a (R.record d).authority.time.not_before) 0

def validUntil (R : Registry) : List Id → Time
  | [] => 0
  | d :: ds => ds.foldl (fun a x => min a (R.record x).authority.time.not_after)
      (R.record d).authority.time.not_after

def ageOk (lim : Option Nat) (t v : Time) : Bool :=
  match lim with
  | none => true
  | some a => decide (t - v ≤ a)

/-- Why a gate refused, in the SDK's order: no handle, a handle from another verifier,
a handle outside its time window or age. `authority` is a refused dispatch admission. -/
inductive Refusal where
  | unverified
  | contextMismatch
  | stale
  | authority
  deriving DecidableEq, Repr

/-- The handle gate of `consumeVerifiedAuthorityChain` for a completed valid session
used at `t` by verifier `w`. It reads no revocation state. -/
def handleCheck (R : Registry) (ses : Session) (w : Vid) (t : Time) (lim : Option Nat) :
    Option Refusal :=
  if ses.phase ≠ .completed ∨ ses.outcome ≠ .ok .valid then some .unverified
  else if ses.verifier ≠ w then some .contextMismatch
  else if ses.v ≤ t ∧ validFrom R ses.ids ≤ t ∧ t < validUntil R ses.ids ∧ ageOk lim t ses.v = true
    then none
  else some .stale

def admits (R : Registry) (ses : Session) (w : Vid) (t : Time) (lim : Option Nat) : Bool :=
  (handleCheck R ses w t lim).isNone

/-- What a reservation keeps beside F7: the full chain, the trace position and the
verifier of the reserve that charged the budget. -/
structure Assoc where
  chain : List Id
  pos : Nat
  verifier : Vid
  deriving DecidableEq, Repr

/-- The authority gate for a new dispatch transition. -/
def dispatchOk (R : Registry) (ses : Session) (a : Assoc) (t : Time) (lim : Option Nat) :
    Bool :=
  admits R ses a.verifier t lim && decide (ses.ids = a.chain) && decide (a.pos < ses.beganAt)

/-! ### Events and the step -/

inductive Ev where
  | track (d : Id)
  | accept (d : Id) (rc : RevRecord)
  | begin (s : Sid) (w : Vid) (ids : List Id)
  | observe (s : Sid) (i : Nat)
  | complete (s : Sid)
  | reserve (h : Sid) (w : Vid) (r : Ref) (unit : String) (amount : Nat)
  | dispatch (r : Ref) (s : Sid)
  | commit (r : Ref)
  | cancel (r : Ref)

structure TEv where
  time : Time
  ev : Ev

/-- Maximum handle age at reserve and maximum session age at dispatch. -/
structure Config where
  maxAge : Option Nat
  maxSessionAge : Option Nat

structure St where
  store : Store
  sess : Sid → Option Session
  L : Ledger
  assoc : Ref → Option Assoc
  pos : Nat

def St.init : St := ⟨Store.empty, fun _ => none, empty, fun _ => none, 0⟩

/-- `none` for store and session events, `refused` when a gate passed nothing to F7. -/
inductive Res where
  | none
  | refused (why : Refusal)
  | ledger (c : CCode)
  deriving DecidableEq, Repr

def upd {α : Type} (f : Nat → Option α) (k : Nat) (v : Option α) : Nat → Option α :=
  fun x => if x = k then v else f x

/-- The F7 operation an event passes to the ledger. Dispatch checks the F7 state
first: a reservation that is not reserved passes through to F7 with no authority check,
so a retry gets F7's idempotent answer and nothing new is admitted. -/
def emitted (R : Registry) (cfg : Config) (σ : St) (x : TEv) : Option COp :=
  match x.ev with
  | .reserve h w r u a =>
      match σ.sess h with
      | some ses => if admits R ses w x.time cfg.maxAge then some (.reserve r u a ses.ids) else none
      | none => none
  | .dispatch r s =>
      match σ.L.res r with
      | some p =>
          if p.state = .reserved then
            match σ.assoc r, σ.sess s with
            | some a, some ses =>
                if dispatchOk R ses a x.time cfg.maxSessionAge then some (.dispatch r) else none
            | _, _ => none
          else some (.dispatch r)
      | none => some (.dispatch r)
  | .commit r => some (.commit r)
  | .cancel r => some (.cancel r)
  | _ => none

def newStore (σ : St) (x : TEv) : Store :=
  match x.ev with
  | .track d => σ.store.track d
  | .accept d rc => σ.store.accept d rc
  | _ => σ.store

/-- Session lifecycle. Not started, then observing, then completed. Completed is
terminal: later events for the session change nothing. -/
def newSess (R : Registry) (σ : St) (x : TEv) : Sid → Option Session :=
  match x.ev with
  | .begin s w ids =>
      match σ.sess s with
      | none =>
          upd σ.sess s (some ⟨w, ids, x.time, [], false, .observing, 0, .malformed, σ.pos, .malformed⟩)
      | some ses =>
          if ses.phase = .observing then upd σ.sess s (some { ses with bad := true }) else σ.sess
  | .observe s i =>
      match σ.sess s with
      | none => upd σ.sess s (some (orphan x.time σ.pos))
      | some ses =>
          if ses.phase = .observing then
            if i = ses.obs.length ∧ i < ses.ids.length then
              upd σ.sess s (some { ses with obs := ses.obs ++ [σ.store.status (ses.ids.getD i 0)] })
            else upd σ.sess s (some { ses with bad := true })
          else σ.sess
  | .complete s =>
      match σ.sess s with
      | none => upd σ.sess s (some { (orphan x.time σ.pos) with phase := .completed, v := x.time })
      | some ses =>
          if ses.phase = .observing then
            let ao := SOut.ok (atomicOutcome R σ.store ses.ids ses.e)
            upd σ.sess s (some { ses with phase := .completed, v := x.time, outcome := finish R ses, atomic := ao })
          else σ.sess
  | _ => σ.sess

/-- A reserve that F7 answers `reserved` records the charging chain, position and
verifier. Everything else leaves the association unchanged. -/
def newAssoc (σ : St) (x : TEv) (c : CCode) : Ref → Option Assoc :=
  match x.ev with
  | .reserve h _ r _ _ =>
      match σ.sess h with
      | some ses =>
          if c = .ledger .reserved then upd σ.assoc r (some ⟨ses.ids, σ.pos, ses.verifier⟩)
          else σ.assoc
      | none => σ.assoc
  | _ => σ.assoc

/-- The reason reported when a ledger event passed nothing to F7. -/
def whyRefused (R : Registry) (cfg : Config) (σ : St) (x : TEv) : Refusal :=
  match x.ev with
  | .reserve h w _ _ _ =>
      match σ.sess h with
      | some ses => (handleCheck R ses w x.time cfg.maxAge).getD .authority
      | none => .unverified
  | _ => .authority

def isLedgerEv : Ev → Bool
  | .reserve .. | .dispatch .. | .commit _ | .cancel _ => true
  | _ => false

def step (R : Registry) (cfg : Config) (σ : St) (x : TEv) : Res × St :=
  let op := emitted R cfg σ x
  let out : CCode × Ledger :=
    match op with
    | some o => cstep R σ.L o
    | none => (.refused, σ.L)
  let res : Res :=
    match op with
    | some _ => .ledger out.1
    | none => if isLedgerEv x.ev then .refused (whyRefused R cfg σ x) else .none
  (res, ⟨newStore σ x, newSess R σ x, out.2, newAssoc σ x out.1, σ.pos + 1⟩)

def run (R : Registry) (cfg : Config) : St → List TEv → St
  | σ, [] => σ
  | σ, x :: xs => run R cfg (step R cfg σ x).2 xs

/-- The F7 operations a trace passed to the ledger, in order. -/
def ledgerOps (R : Registry) (cfg : Config) : St → List TEv → List COp
  | _, [] => []
  | σ, x :: xs => (emitted R cfg σ x).toList ++ ledgerOps R cfg (step R cfg σ x).2 xs

/-- A well formed trace has nondecreasing times. Events with equal times are ordered by
their position. -/
def Ordered : List TEv → Prop
  | [] => True
  | [_] => True
  | a :: b :: rest => a.time ≤ b.time ∧ Ordered (b :: rest)

/-! ### T4: store and session events preserve accounting -/

def isStoreOrSession : Ev → Bool
  | .track _ | .accept .. | .begin .. | .observe .. | .complete _ => true
  | _ => false

theorem emitted_none (R : Registry) (cfg : Config) (σ : St) (x : TEv)
    (h : isStoreOrSession x.ev = true) : emitted R cfg σ x = none := by
  rcases x with ⟨t, ev⟩
  cases ev <;> simp_all [isStoreOrSession, emitted]

/-- T4. Track, accept, begin, observe and complete leave the F7 ledger and the
reservation association equal, and pass nothing to F7. -/
theorem store_and_session_events_preserve_accounting (R : Registry) (cfg : Config) (σ : St)
    (x : TEv) (h : isStoreOrSession x.ev = true) :
    (step R cfg σ x).1 = .none ∧ (step R cfg σ x).2.L = σ.L ∧
      (step R cfg σ x).2.assoc = σ.assoc := by
  have he := emitted_none R cfg σ x h
  rcases x with ⟨t, ev⟩
  cases ev <;> simp_all [isStoreOrSession, step, isLedgerEv, newAssoc]

/-! ### T5: settlement is independent of authority -/

/-- T5, commit. The result and the next ledger are F7's on the current ledger. Nothing
about the store, the sessions or the association enters. It does not say commit
succeeds. -/
theorem commit_independent (R : Registry) (cfg : Config) (σ : St) (t : Time) (r : Ref) :
    (step R cfg σ ⟨t, .commit r⟩).1 = .ledger (cstep R σ.L (.commit r)).1 ∧
      (step R cfg σ ⟨t, .commit r⟩).2.L = (cstep R σ.L (.commit r)).2 := by
  simp [step, emitted]

/-- T5, cancel. -/
theorem cancel_independent (R : Registry) (cfg : Config) (σ : St) (t : Time) (r : Ref) :
    (step R cfg σ ⟨t, .cancel r⟩).1 = .ledger (cstep R σ.L (.cancel r)).1 ∧
      (step R cfg σ ⟨t, .cancel r⟩).2.L = (cstep R σ.L (.cancel r)).2 := by
  simp [step, emitted]

/-- T5 stated as independence: two states with the same ledger settle identically. -/
theorem settlement_independent_of_authority (R : Registry) (cfg : Config) (σ σ' : St)
    (hL : σ.L = σ'.L) (t t' : Time) (r : Ref) :
    ((step R cfg σ ⟨t, .commit r⟩).1 = (step R cfg σ' ⟨t', .commit r⟩).1 ∧
      (step R cfg σ ⟨t, .commit r⟩).2.L = (step R cfg σ' ⟨t', .commit r⟩).2.L) ∧
    ((step R cfg σ ⟨t, .cancel r⟩).1 = (step R cfg σ' ⟨t', .cancel r⟩).1 ∧
      (step R cfg σ ⟨t, .cancel r⟩).2.L = (step R cfg σ' ⟨t', .cancel r⟩).2.L) := by
  simp [step, emitted, hL]

/-! ### T8: ledger refinement -/

theorem step_L (R : Registry) (cfg : Config) (σ : St) (x : TEv) :
    (step R cfg σ x).2.L = crun R σ.L (emitted R cfg σ x).toList := by
  cases h : emitted R cfg σ x <;> simp [step, h, crun]

theorem crun_append (R : Registry) : ∀ (L : Ledger) (a b : List COp),
    crun R L (a ++ b) = crun R (crun R L a) b
  | _, [], _ => rfl
  | L, o :: os, b => crun_append R (cstep R L o).2 os b

/-- T8. The ledger after any trace equals the F7 chain run of the operations that trace
passed to F7. -/
theorem ledger_refinement (R : Registry) (cfg : Config) :
    ∀ (σ : St) (xs : List TEv), (run R cfg σ xs).L = crun R σ.L (ledgerOps R cfg σ xs)
  | _, [] => rfl
  | σ, x :: xs => by
      rw [run, ledgerOps, crun_append, ← step_L, ledger_refinement R cfg _ xs]

/-- T8 for every prefix of a trace from the initial state. -/
theorem ledger_refinement_prefix (R : Registry) (cfg : Config) (xs : List TEv) (n : Nat) :
    (run R cfg St.init (xs.take n)).L = crun R empty (ledgerOps R cfg St.init (xs.take n)) :=
  ledger_refinement R cfg St.init (xs.take n)

theorem chainInv_empty (R : Registry) : ChainInv R empty := by
  intro r p h; simp [empty] at h

/-- F7's reachable state results after every prefix of every timed trace: the
accounting invariant and the cumulative ceiling of every bounded delegation. -/
theorem temporal_ledger_sound (R : Registry) (cfg : Config) (xs : List TEv) (n : Nat) :
    let L := (run R cfg St.init (xs.take n)).L
    (Accounting L ∧
      (∀ d, (L.counters d).reserved + (L.counters d).committed ≤ (limOf R d).cumulative)) ∧
    ChainInv R L := by
  intro L
  have hL : L = crun R empty (ledgerOps R cfg St.init (xs.take n)) :=
    ledger_refinement_prefix R cfg xs n
  refine ⟨?_, ?_⟩
  · have h := (chain_ledger_sound R (ledgerOps R cfg St.init (xs.take n))).1
    rw [hL]
    exact ⟨h.1, h.2.1⟩
  · rw [hL]; exact crun_chainInv R empty _ (chainInv_empty R)

/-! ### Completion is terminal -/

theorem upd_other {α : Type} (f : Nat → Option α) (k x : Nat) (v : Option α) (h : x ≠ k) :
    upd f k v x = f x := by simp [upd, h]

/-- A completed session never changes again. -/
theorem completed_terminal (R : Registry) (cfg : Config) (σ : St) (x : TEv) (s : Sid)
    (ses : Session) (hs : σ.sess s = some ses) (hc : ses.phase = .completed) :
    (step R cfg σ x).2.sess s = some ses := by
  rcases x with ⟨t, ev⟩
  simp only [step]
  cases ev with
  | begin s' w ids =>
      simp only [newSess]
      by_cases e : s = s'
      · subst e; simp [hs, hc]
      · cases hx : σ.sess s' with
        | none => simp [upd, e, hs]
        | some q => simp only [hx]; split <;> simp [upd, e, hs]
  | observe s' i =>
      simp only [newSess]
      by_cases e : s = s'
      · subst e; simp [hs, hc]
      · cases hx : σ.sess s' with
        | none => simp [upd, e, hs]
        | some q => simp only [hx]; split <;> (try split) <;> simp [upd, e, hs]
  | complete s' =>
      simp only [newSess]
      by_cases e : s = s'
      · subst e; simp [hs, hc]
      · cases hx : σ.sess s' with
        | none => simp [upd, e, hs]
        | some q => simp only [hx]; split <;> simp [upd, e, hs]
  | _ => simp [newSess, hs]

theorem run_completed_terminal (R : Registry) (cfg : Config) :
    ∀ (σ : St) (xs : List TEv) (s : Sid) (ses : Session),
      σ.sess s = some ses → ses.phase = .completed → (run R cfg σ xs).sess s = some ses
  | _, [], _, _, hs, _ => hs
  | σ, x :: xs, s, ses, hs, hc =>
      run_completed_terminal R cfg _ xs s ses (completed_terminal R cfg σ x s ses hs hc) hc

/-! ### The store only grows -/

theorem store_grows (R : Registry) (cfg : Config) (σ : St) (x : TEv) (d : Id) :
    (σ.store.tracked d = true → (step R cfg σ x).2.store.tracked d = true) ∧
    (∀ rc, σ.store.record d = some rc → (step R cfg σ x).2.store.record d = some rc) := by
  rcases x with ⟨t, ev⟩
  cases ev with
  | track d' =>
      constructor
      · intro h; simp [step, newStore, Store.track]; exact Or.inr h
      · intro rc h; simpa [step, newStore, Store.track] using h
  | accept d' rc' =>
      constructor
      · intro h
        simp only [step, newStore, Store.accept]
        split
        · exact h
        · simp; exact Or.inr h
      · intro rc h
        simp only [step, newStore, Store.accept]
        split
        · exact h
        · rename_i hn
          by_cases e : d = d'
          · subst e; simp_all
          · simp [e, h]
  | _ => exact ⟨fun h => by simpa [step, newStore] using h,
                fun rc h => by simpa [step, newStore] using h⟩

/-- The store only grows across any trace: a tracked delegation stays tracked and a
stored record never changes, whatever tracking and repeated insertion follow. -/
theorem run_store_grows (R : Registry) (cfg : Config) :
    ∀ (σ : St) (xs : List TEv) (d : Id),
      (σ.store.tracked d = true → (run R cfg σ xs).store.tracked d = true) ∧
      (∀ rc, σ.store.record d = some rc → (run R cfg σ xs).store.record d = some rc)
  | _, [], _ => ⟨id, fun _ h => h⟩
  | σ, x :: xs, d =>
      have h1 := store_grows R cfg σ x d
      have h2 := run_store_grows R cfg (step R cfg σ x).2 xs d
      ⟨fun h => h2.1 (h1.1 h), fun rc h => h2.2 rc (h1.2 rc h)⟩

/-! ### Kernel-evaluated examples

Registry `twoChildren` from F7: root 1, children 2 and 3, every window `[0, 1)`. -/

def cfg0 : Config := ⟨none, none⟩

/-- A clean session over `[1]` with 1 tracked completes valid. -/
def cleanTrace : List TEv :=
  [⟨0, .track 1⟩, ⟨0, .begin 7 0 [1]⟩, ⟨0, .observe 7 0⟩, ⟨0, .complete 7⟩]

example : ((run twoChildren cfg0 St.init cleanTrace).sess 7).map (·.outcome) =
    some (.ok .valid) := by decide

/-- An observation before `Begin` is not forgotten: the same session completes malformed. -/
example : ((run twoChildren cfg0 St.init
    [⟨0, .track 1⟩, ⟨0, .observe 7 0⟩, ⟨0, .begin 7 0 [1]⟩, ⟨0, .observe 7 0⟩,
     ⟨0, .complete 7⟩]).sess 7).map (·.outcome) = some .malformed := by decide

/-- A completion before `Begin` leaves a completed malformed session, and a later `Begin`
does not reopen it. -/
example : ((run twoChildren cfg0 St.init
    [⟨0, .track 1⟩, ⟨0, .complete 7⟩, ⟨0, .begin 7 0 [1]⟩, ⟨0, .observe 7 0⟩,
     ⟨0, .complete 7⟩]).sess 7).map (·.outcome) = some .malformed := by decide

/-- Gate refusal reasons, in the SDK's order. No session: unverified. -/
example : (step twoChildren cfg0 (run twoChildren cfg0 St.init cleanTrace)
    ⟨0, .reserve 8 0 10 "usd" 50⟩).1 = .refused .unverified := by decide

/-- A different verifier: context mismatch. -/
example : (step twoChildren cfg0 (run twoChildren cfg0 St.init cleanTrace)
    ⟨0, .reserve 7 1 10 "usd" 50⟩).1 = .refused .contextMismatch := by decide

/-- Outside the window: stale. -/
example : (step twoChildren cfg0 (run twoChildren cfg0 St.init cleanTrace)
    ⟨1, .reserve 7 0 10 "usd" 50⟩).1 = .refused .stale := by decide

/-- The same handle inside the window reserves. -/
example : (step twoChildren cfg0 (run twoChildren cfg0 St.init cleanTrace)
    ⟨0, .reserve 7 0 10 "usd" 50⟩).1 = .ledger (.ledger .reserved) := by decide

/-- A record verifies only for the delegation it names. -/
example : (Store.empty.accept 1 ⟨1, 0, true⟩).status 1 = .revoked := by decide
example : (Store.empty.accept 1 ⟨2, 0, true⟩).status 1 = .unknown := by decide
example : (Store.empty.accept 1 ⟨1, 0, false⟩).status 1 = .unknown := by decide

end APS.Temporal

#print axioms APS.Temporal.store_and_session_events_preserve_accounting

#print axioms APS.Temporal.settlement_independent_of_authority

#print axioms APS.Temporal.ledger_refinement

#print axioms APS.Temporal.temporal_ledger_sound

#print axioms APS.Temporal.run_completed_terminal

#print axioms APS.Temporal.run_store_grows
