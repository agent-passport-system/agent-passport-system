/-
APS formal model, F8b: authority lifecycle over time.

Builds on F8a (`Temporal.lean`). F8a set up traces, the revocation store, verification
sessions, handles, the reservation association and the dispatch step. This module
proves what revocation and unknown status do to them, and gives witnesses for what they
do not do.

Proved:
  T2   a session that completes valid observed every member of its chain, in order, and
       every observation was active. Each observation is the store's status at that
       event, so a verifying record present at a member's observation, or an unknown
       status there, makes the session not valid
  T2a  the idealized atomic verifier is valid only when every member is active in the
       store at completion
  T3   a reservation in state reserved moves to dispatched only through a completed
       valid session over the chain, verifier and position recorded for it. So a
       session that observed a revoked or unknown member admits no new dispatch
  T7   the same for unknown status, which is never treated as active
  windows: an admitted new dispatch has every member inside its window at the
       evaluation instant and at the dispatch instant

Witnesses, evaluated by the kernel:
  T2-gap   the root observed active, its revocation accepted, the child observed active:
           the sequential session completes valid while the atomic verifier says revoked
  T3-zero  the same gap with dispatch at completion and maximum session age 0: admitted
  T3-gap   a session at 10:01, a revocation at 10:20, dispatch at 10:21: admitted with no
           session age, refused with a session age of 60 s
  T7-handle  after a record that does not verify makes the root unknown, an earlier
           handle still reserves, because the handle gate does not read the store, while a
           fresh session over the chain comes out unknown

Maximum session age bounds verification recency only. T3-zero shows it does not bound
the time since each member was observed, and none of these results says the chain is
still unrevoked at the dispatch instant. That is the open question for F8e.
-/
import APSFormal.Temporal

namespace APS.Temporal

open APS.Ledger APS.ChainLedger

/-! ### Valid outcomes -/

theorem evalOutcome_valid {R : Registry} {ids : List Id} {e : Time}
    {obs : List Revocation.Status} (h : evalOutcome R ids e obs = .valid) :
    structural? R ids = none ∧ Revocation.currentPhase e 0 (windowMembers R ids) = none ∧
      Revocation.revocationPhase 0 (observedMembers R ids obs) = none := by
  unfold evalOutcome at h
  cases hs : structural? R ids with
  | some i => simp [hs] at h
  | none =>
    simp only [hs] at h
    cases hc : Revocation.currentPhase e 0 (windowMembers R ids) with
    | some o =>
        simp only [hc] at h
        exact absurd h (Revocation.currentPhase_not_valid _ _ _ _ hc)
    | none =>
      simp only [hc] at h
      cases hr : Revocation.revocationPhase 0 (observedMembers R ids obs) with
      | some o =>
          simp only [hr] at h
          exact absurd h (Revocation.revocationPhase_not_valid _ _ _ hr)
      | none => exact ⟨rfl, rfl, rfl⟩

theorem obsShape_length : ∀ (ids : List Id) (obs : List Revocation.Status),
    obsShape ids obs = true → obs.length ≤ ids.length
  | [], [], _ => Nat.le_refl _
  | _ :: _, [], _ => Nat.zero_le _
  | [], _ :: _, h => by simp [obsShape] at h
  | _ :: ds, st :: sts, h => by
      simp only [obsShape] at h
      split at h
      · have := obsShape_length ds sts h
        simp only [List.length_cons]; omega
      · cases sts with
        | nil => simp
        | cons _ _ => simp at h

theorem obsShape_active : ∀ (ids : List Id) (obs : List Revocation.Status),
    obsShape ids obs = true → (∀ st ∈ obs, st = .active) → obs.length = ids.length
  | [], [], _, _ => rfl
  | _ :: _, [], h, _ => by simp [obsShape] at h
  | [], _ :: _, h, _ => by simp [obsShape] at h
  | _ :: ds, st :: sts, h, ha => by
      have hst : st = .active := ha st (List.mem_cons_self _ _)
      simp [obsShape, hst] at h
      have := obsShape_active ds sts h (fun x hx => ha x (List.mem_cons_of_mem _ hx))
      simp [this]

theorem observed_status (R : Registry) : ∀ (ids : List Id) (obs : List Revocation.Status),
    obs.length ≤ ids.length → (observedMembers R ids obs).map (·.status) = obs
  | _, [], _ => by simp [observedMembers]
  | [], _ :: _, h => by simp at h
  | d :: ds, st :: sts, h => by
      have ih := observed_status R ds sts (by simp at h; omega)
      simp only [observedMembers, List.zip_cons_cons, List.map_cons, List.map_map] at ih ⊢
      exact congrArg (st :: ·) ih

/-- The fields `finish` reads. -/
theorem finish_valid (R : Registry) (ses : Session) (h : finish R ses = .ok .valid) :
    ses.bad = false ∧ structural? R ses.ids = none ∧
      Revocation.currentPhase ses.e 0 (windowMembers R ses.ids) = none ∧
      (∀ st ∈ ses.obs, st = .active) ∧ ses.obs.length = ses.ids.length := by
  unfold finish at h
  cases hb : ses.bad
  · simp only [hb, Bool.false_eq_true, ↓reduceIte] at h
    cases hx : expectsObs R ses.ids ses.e
    · simp only [hx, Bool.false_eq_true, ↓reduceIte] at h
      cases ho : ses.obs.isEmpty
      · simp [ho] at h
      · simp only [ho, ↓reduceIte, SOut.ok.injEq] at h
        obtain ⟨hs, hc, _⟩ := evalOutcome_valid h
        simp [expectsObs, hs, hc] at hx
    · simp only [hx, ↓reduceIte] at h
      cases hsh : obsShape ses.ids ses.obs
      · simp [hsh] at h
      · simp only [hsh, ↓reduceIte, SOut.ok.injEq] at h
        obtain ⟨hs, hc, hr⟩ := evalOutcome_valid h
        have hall : ∀ st ∈ ses.obs, st = .active := by
          intro st hst
          have hm : (observedMembers R ses.ids ses.obs).map (·.status) = ses.obs :=
            observed_status R ses.ids ses.obs (obsShape_length _ _ hsh)
          rw [← hm] at hst
          obtain ⟨m, hm', rfl⟩ := List.mem_map.mp hst
          exact (Revocation.revocationPhase_none 0 _).mp hr m hm'
        exact ⟨rfl, hs, hc, hall, obsShape_active _ _ hsh hall⟩
  · simp [hb] at h

/-- `finish` reads only `bad`, `ids`, `e` and `obs`. -/
theorem finish_congr (R : Registry) (a b : Session) (h1 : a.bad = b.bad) (h2 : a.ids = b.ids)
    (h3 : a.e = b.e) (h4 : a.obs = b.obs) : finish R a = finish R b := by
  simp [finish, h1, h2, h3, h4]

/-! ### Every completed session in a reachable state carries `finish` of itself -/

def OutcomeInv (R : Registry) (σ : St) : Prop :=
  ∀ s ses, σ.sess s = some ses → ses.phase = .completed → ses.outcome = finish R ses

theorem outcomeInv_init (R : Registry) : OutcomeInv R St.init := by
  intro s ses h; simp [St.init] at h

theorem outcomeInv_step (R : Registry) (cfg : Config) (σ : St) (x : TEv)
    (h : OutcomeInv R σ) : OutcomeInv R (step R cfg σ x).2 := by
  intro s ses hs hc
  rcases x with ⟨t, ev⟩
  simp only [step] at hs
  cases ev with
  | begin s' w ids =>
      simp only [newSess] at hs
      cases hx : σ.sess s' with
      | none =>
          simp only [hx] at hs
          by_cases e : s = s'
          · subst e; simp [upd] at hs; subst hs; simp at hc
          · simp [upd, e] at hs; exact h s ses hs hc
      | some q =>
          simp only [hx] at hs
          split at hs
          · by_cases e : s = s'
            · subst e; simp [upd] at hs; subst hs; rename_i hq; simp_all
            · simp [upd, e] at hs; exact h s ses hs hc
          · exact h s ses hs hc
  | observe s' i =>
      simp only [newSess] at hs
      cases hx : σ.sess s' with
      | none =>
          simp only [hx] at hs
          by_cases e : s = s'
          · subst e; simp [upd] at hs; subst hs; simp [orphan] at hc
          · simp [upd, e] at hs; exact h s ses hs hc
      | some q =>
          simp only [hx] at hs
          split at hs
          · rename_i hq
            split at hs
            · by_cases e : s = s'
              · subst e; simp [upd] at hs; subst hs; simp_all
              · simp [upd, e] at hs; exact h s ses hs hc
            · by_cases e : s = s'
              · subst e; simp [upd] at hs; subst hs; simp_all
              · simp [upd, e] at hs; exact h s ses hs hc
          · exact h s ses hs hc
  | complete s' =>
      simp only [newSess] at hs
      cases hx : σ.sess s' with
      | none =>
          simp only [hx] at hs
          by_cases e : s = s'
          · subst e; simp [upd] at hs; subst hs; simp [finish, orphan]
          · simp [upd, e] at hs; exact h s ses hs hc
      | some q =>
          simp only [hx] at hs
          split at hs
          · by_cases e : s = s'
            · subst e; simp [upd] at hs; subst hs
              exact finish_congr R _ _ rfl rfl rfl rfl
            · simp [upd, e] at hs; exact h s ses hs hc
          · exact h s ses hs hc
  | _ => exact h s ses (by simpa [newSess] using hs) hc

theorem outcomeInv_run (R : Registry) (cfg : Config) :
    ∀ (σ : St) (xs : List TEv), OutcomeInv R σ → OutcomeInv R (run R cfg σ xs)
  | _, [], h => h
  | σ, x :: xs, h => outcomeInv_run R cfg _ xs (outcomeInv_step R cfg σ x h)

theorem outcomeInv_reachable (R : Registry) (cfg : Config) (xs : List TEv) :
    OutcomeInv R (run R cfg St.init xs) :=
  outcomeInv_run R cfg St.init xs (outcomeInv_init R)

/-! ### T2: what a valid session observed -/

/-- An observation records the store's status for the member at that event. -/
theorem observe_records_status (R : Registry) (cfg : Config) (σ : St) (t : Time) (s : Sid)
    (i : Nat) (ses : Session) (hs : σ.sess s = some ses) (hp : ses.phase = .observing)
    (hi : i = ses.obs.length) (hl : i < ses.ids.length) :
    (step R cfg σ ⟨t, .observe s i⟩).2.sess s =
      some { ses with obs := ses.obs ++ [σ.store.status (ses.ids.getD i 0)] } := by
  subst hi
  simp [step, newSess, hs, hp, hl, upd]

/-- T2. In any reachable state, a completed session whose outcome is valid observed
every member of its chain, and every observation was active. A member observed revoked,
that is with a verifying record in the store at its observation, makes the session not
valid. -/
theorem observed_revocation_blocks_verify (R : Registry) (cfg : Config) (xs : List TEv)
    (s : Sid) (ses : Session) (hs : (run R cfg St.init xs).sess s = some ses)
    (hc : ses.phase = .completed) (hv : ses.outcome = .ok .valid) :
    (∀ st ∈ ses.obs, st = .active) ∧ ses.obs.length = ses.ids.length := by
  have hf := outcomeInv_reachable R cfg xs s ses hs hc
  rw [hv] at hf
  obtain ⟨_, _, _, ha, hl⟩ := finish_valid R ses hf.symm
  exact ⟨ha, hl⟩

theorem revoked_observation_not_valid (R : Registry) (cfg : Config) (xs : List TEv)
    (s : Sid) (ses : Session) (hs : (run R cfg St.init xs).sess s = some ses)
    (hc : ses.phase = .completed) (hr : Revocation.Status.revoked ∈ ses.obs) :
    ses.outcome ≠ .ok .valid := by
  intro hv
  have := (observed_revocation_blocks_verify R cfg xs s ses hs hc hv).1 _ hr
  cases this

/-- T7. The same for unknown: it is never treated as active. -/
theorem unknown_observation_not_valid (R : Registry) (cfg : Config) (xs : List TEv)
    (s : Sid) (ses : Session) (hs : (run R cfg St.init xs).sess s = some ses)
    (hc : ses.phase = .completed) (hu : Revocation.Status.unknown ∈ ses.obs) :
    ses.outcome ≠ .ok .valid := by
  intro hv
  have := (observed_revocation_blocks_verify R cfg xs s ses hs hc hv).1 _ hu
  cases this

/-- T2a. The atomic verifier is valid only when every member is active in the one store
state it reads. -/
theorem atomic_valid_all_active (R : Registry) (S : Store) (ids : List Id) (e : Time)
    (h : atomicOutcome R S ids e = .valid) : ∀ d ∈ ids, S.status d = .active := by
  obtain ⟨_, _, hr⟩ := evalOutcome_valid h
  have hm : (observedMembers R ids (ids.map S.status)).map (·.status) = ids.map S.status :=
    observed_status R ids _ (by simp)
  intro d hd
  have hmem : S.status d ∈ ids.map S.status := List.mem_map_of_mem _ hd
  rw [← hm] at hmem
  obtain ⟨m, hm', heq⟩ := List.mem_map.mp hmem
  rw [← heq]
  exact (Revocation.revocationPhase_none 0 _).mp hr m hm'

/-! ### T3 and T7 for dispatch -/

/-- A reserved reservation moves on only through the authority gate: a new dispatch
transition needs a completed valid session over the recorded chain, verifier and
position, used inside its window and session age. -/
theorem new_dispatch_gate (R : Registry) (cfg : Config) (σ : St) (t : Time) (r : Ref)
    (s : Sid) (p : Reservation) (hp : σ.L.res r = some p) (hst : p.state = .reserved)
    (he : emitted R cfg σ ⟨t, .dispatch r s⟩ = some (.dispatch r)) :
    ∃ a ses, σ.assoc r = some a ∧ σ.sess s = some ses ∧ ses.phase = .completed ∧
      ses.outcome = .ok .valid ∧ ses.ids = a.chain ∧ ses.verifier = a.verifier ∧
      a.pos < ses.beganAt ∧ ses.v ≤ t ∧ validFrom R ses.ids ≤ t ∧ t < validUntil R ses.ids ∧
      ageOk cfg.maxSessionAge t ses.v = true := by
  simp only [emitted, hp, hst, if_true] at he
  cases ha : σ.assoc r with
  | none => simp [ha] at he
  | some a =>
    cases hs : σ.sess s with
    | none => simp [ha, hs] at he
    | some ses =>
      simp only [ha, hs] at he
      split at he
      · rename_i hok
        simp only [dispatchOk, admits, handleCheck, Bool.and_eq_true, decide_eq_true_eq,
          Option.isNone_iff_eq_none] at hok
        obtain ⟨⟨hchk, hid⟩, hpos⟩ := hok
        split at hchk
        · simp at hchk
        · rename_i hn
          split at hchk
          · simp at hchk
          · rename_i hw
            split at hchk
            · rename_i htime
              simp only [not_or, Decidable.not_not] at hn
              obtain ⟨h1, h2, h3, h4⟩ := htime
              exact ⟨a, ses, rfl, rfl, hn.1, hn.2, hid, Decidable.not_not.mp hw, hpos, h1, h2, h3, h4⟩
            · simp at hchk
      · simp at he

/-- T3 and T7. In any reachable state, a session that observed a revoked or unknown
member admits no new transition from reserved to dispatched. A retry on a reservation
that is already dispatched may still answer idempotent, which admits nothing. -/
theorem revoke_blocks_new_dispatch (R : Registry) (cfg : Config) (xs : List TEv) (t : Time)
    (r : Ref) (s : Sid) (p : Reservation) (ses : Session)
    (hp : (run R cfg St.init xs).L.res r = some p) (hst : p.state = .reserved)
    (hs : (run R cfg St.init xs).sess s = some ses)
    (hbad : Revocation.Status.revoked ∈ ses.obs ∨ Revocation.Status.unknown ∈ ses.obs) :
    emitted R cfg (run R cfg St.init xs) ⟨t, .dispatch r s⟩ = none := by
  cases he : emitted R cfg (run R cfg St.init xs) ⟨t, .dispatch r s⟩ with
  | none => rfl
  | some o =>
    have ho : o = .dispatch r := by
      simp only [emitted, hp, hst, if_true] at he
      split at he <;> (try split at he) <;> simp_all
    subst ho
    obtain ⟨a, ses', _, hs', hc, hv, _⟩ := new_dispatch_gate R cfg _ t r s p hp hst he
    rw [hs] at hs'; cases hs'
    rcases hbad with hr | hu
    · exact absurd hv (revoked_observation_not_valid R cfg xs s ses hs hc hr)
    · exact absurd hv (unknown_observation_not_valid R cfg xs s ses hs hc hu)

/-! ### Windows at the evaluation and dispatch instants -/

theorem foldl_max_ge (f : Id → Nat) : ∀ (l : List Id) (a : Nat),
    a ≤ l.foldl (fun a d => max a (f d)) a ∧ ∀ d ∈ l, f d ≤ l.foldl (fun a d => max a (f d)) a
  | [], a => ⟨Nat.le_refl _, by simp⟩
  | d :: ds, a => by
      obtain ⟨h1, h2⟩ := foldl_max_ge f ds (max a (f d))
      refine ⟨Nat.le_trans (Nat.le_max_left _ _) h1, ?_⟩
      intro x hx
      simp only [List.foldl_cons]
      rcases List.mem_cons.mp hx with rfl | hx
      · exact Nat.le_trans (Nat.le_max_right _ _) h1
      · exact h2 x hx

theorem foldl_min_le (g : Id → Nat) : ∀ (l : List Id) (a : Nat),
    l.foldl (fun a x => min a (g x)) a ≤ a ∧ ∀ x ∈ l, l.foldl (fun a x => min a (g x)) a ≤ g x
  | [], a => ⟨Nat.le_refl _, by simp⟩
  | d :: ds, a => by
      obtain ⟨h1, h2⟩ := foldl_min_le g ds (min a (g d))
      refine ⟨Nat.le_trans h1 (Nat.min_le_left _ _), ?_⟩
      intro x hx
      simp only [List.foldl_cons]
      rcases List.mem_cons.mp hx with rfl | hx
      · exact Nat.le_trans h1 (Nat.min_le_right _ _)
      · exact h2 x hx

/-- Inside the handle's window means inside every member's window. -/
theorem window_members (R : Registry) (ids : List Id) (t : Time)
    (h1 : validFrom R ids ≤ t) (h2 : t < validUntil R ids) :
    ∀ d ∈ ids, (R.record d).authority.time.not_before ≤ t ∧
      t < (R.record d).authority.time.not_after := by
  intro d hd
  constructor
  · exact Nat.le_trans
      ((foldl_max_ge (fun d => (R.record d).authority.time.not_before) ids 0).2 d hd) h1
  · cases ids with
    | nil => simp at hd
    | cons d0 ds =>
      simp only [validUntil] at h2
      have := foldl_min_le (fun x => (R.record x).authority.time.not_after) ds
        (R.record d0).authority.time.not_after
      rcases List.mem_cons.mp hd with rfl | hd
      · exact Nat.lt_of_lt_of_le h2 this.1
      · exact Nat.lt_of_lt_of_le h2 (this.2 d hd)

/-- An admitted new dispatch in a reachable state: the session observed every member of
the recorded chain active, the chain is admissible, and every member is inside its window
at the evaluation instant and at the dispatch instant. This is authority as observed
during the session. It does not say no revocation was accepted after an observation. -/
theorem new_dispatch_observed_authority (R : Registry) (cfg : Config) (xs : List TEv)
    (t : Time) (r : Ref) (s : Sid) (p : Reservation)
    (hp : (run R cfg St.init xs).L.res r = some p) (hst : p.state = .reserved)
    (he : emitted R cfg (run R cfg St.init xs) ⟨t, .dispatch r s⟩ = some (.dispatch r)) :
    ∃ a ses, (run R cfg St.init xs).assoc r = some a ∧
      (run R cfg St.init xs).sess s = some ses ∧ ses.ids = a.chain ∧
      ses.verifier = a.verifier ∧ a.pos < ses.beganAt ∧
      structural? R ses.ids = none ∧
      Revocation.currentPhase ses.e 0 (windowMembers R ses.ids) = none ∧
      (∀ st ∈ ses.obs, st = .active) ∧ ses.obs.length = ses.ids.length ∧
      (∀ d ∈ ses.ids, (R.record d).authority.time.not_before ≤ t ∧
        t < (R.record d).authority.time.not_after) := by
  obtain ⟨a, ses, ha, hs, hc, hv, hid, hw, hpos, _, h1, h2, _⟩ :=
    new_dispatch_gate R cfg _ t r s p hp hst he
  have hf := outcomeInv_reachable R cfg xs s ses hs hc
  rw [hv] at hf
  obtain ⟨_, hstr, hcur, hall, hlen⟩ := finish_valid R ses hf.symm
  exact ⟨a, ses, ha, hs, hid, hw, hpos, hstr, hcur, hall, hlen, window_members R ses.ids t h1 h2⟩

/-! ### Witnesses -/

/-- `twoChildren` with every window `[0, 100000000)` milliseconds, so traces can run
from 10:00 (36000000) past 10:21. -/
def wideAuth (s : Spend.Spend) (depth : Nat) : Authority.Value :=
  { wAuth s depth with time := ⟨0, 100000000⟩ }

def wide : Registry where
  record := fun d =>
    if d = 1 then ⟨wideAuth (.bounded "usd" 100 100) 2, 0⟩
    else if d = 2 ∨ d = 3 then ⟨wideAuth (.bounded "usd" 100 100) 1, 0⟩
    else ⟨wideAuth .unbounded 0, 0⟩
  parent := fun d => if d = 2 ∨ d = 3 then some 1 else none

def noLimits : Config := ⟨none, none⟩
def sessionAge0 : Config := ⟨none, some 0⟩
def sessionAge60s : Config := ⟨none, some 60000⟩

/-- A complete session `s` over `[1, 2]` at time `t`. -/
def sessionAt (s : Sid) (t : Time) : List TEv :=
  [⟨t, .begin s 0 [1, 2]⟩, ⟨t, .observe s 0⟩, ⟨t, .observe s 1⟩, ⟨t, .complete s⟩]

/-- Track both members, verify at 10:00, reserve 50 on ref 10 with that handle. -/
def reservedAt10 : List TEv :=
  [⟨36000000, .track 1⟩, ⟨36000000, .track 2⟩] ++ sessionAt 1 36000000 ++
  [⟨36000000, .reserve 1 0 10 "usd" 50⟩]

def revokeRoot (t : Time) : TEv := ⟨t, .accept 1 ⟨1, t, true⟩⟩

/-- The gap inside one session: root observed active at .001, its revocation accepted at
.002, child observed at .002, completion at .003. -/
def gapSession (s : Sid) : List TEv :=
  [⟨36060000, .begin s 0 [1, 2]⟩, ⟨36060001, .observe s 0⟩, revokeRoot 36060002,
   ⟨36060002, .observe s 1⟩, ⟨36060003, .complete s⟩]

/-- T2-gap: the sequential session completes valid, the atomic verifier says revoked. -/
example : ((run wide noLimits St.init
    ([⟨36000000, .track 1⟩, ⟨36000000, .track 2⟩] ++ gapSession 2)).sess 2).map
      (fun x => (x.outcome, x.atomic)) =
    some (.ok .valid, .ok (.invalid .revoked 0)) := by decide

/-- T3-zero: dispatch at completion with maximum session age 0 is admitted although the
root was revoked before completion. -/
example : (step wide sessionAge0 (run wide sessionAge0 St.init (reservedAt10 ++ gapSession 2))
    ⟨36060003, .dispatch 10 2⟩).1 = .ledger (.ledger .dispatched) := by decide

/-- T3-gap: a session at 10:01, the root revoked at 10:20, dispatch at 10:21. Admitted with
no session age. -/
example : (step wide noLimits
    (run wide noLimits St.init (reservedAt10 ++ sessionAt 2 36060000 ++ [revokeRoot 37200000]))
    ⟨37260000, .dispatch 10 2⟩).1 = .ledger (.ledger .dispatched) := by decide

/-- T3-gap: the same with a session age of 60 s is refused. -/
example : (step wide sessionAge60s
    (run wide sessionAge60s St.init (reservedAt10 ++ sessionAt 2 36060000 ++ [revokeRoot 37200000]))
    ⟨37260000, .dispatch 10 2⟩).1 = .refused .authority := by decide

/-- T3: a fresh session after the revocation observes the root revoked and stops there,
as the verifier does. It completes with REVOKED at index 0, and the dispatch is refused. -/
def stopsAtRoot : List TEv :=
  [⟨37260000, .begin 2 0 [1, 2]⟩, ⟨37260000, .observe 2 0⟩, ⟨37260000, .complete 2⟩]

example : ((run wide noLimits St.init (reservedAt10 ++ [revokeRoot 37200000] ++ stopsAtRoot)).sess
    2).map (·.outcome) = some (.ok (.invalid .revoked 0)) := by decide

example : (step wide noLimits
    (run wide noLimits St.init (reservedAt10 ++ [revokeRoot 37200000] ++ stopsAtRoot))
    ⟨37260000, .dispatch 10 2⟩).1 = .refused .authority := by decide

/-- A retry on an already dispatched reservation answers idempotent through F7, with no
authority check, even after revocation. It admits nothing new. -/
example : (step wide noLimits
    (run wide noLimits St.init (reservedAt10 ++ sessionAt 2 36060000 ++
      [⟨36060000, .dispatch 10 2⟩, revokeRoot 37200000]))
    ⟨37260000, .dispatch 10 2⟩).1 = .ledger (.ledger .idempotent) := by decide

/-- T7-handle: a record for the root that does not verify makes it unknown. The handle
from 10:00 still reserves at 10:21, and a fresh session comes out unknown at index 0. -/
def unknownRoot : TEv := ⟨37200000, .accept 1 ⟨1, 37200000, false⟩⟩

example : (step wide noLimits
    (run wide noLimits St.init (reservedAt10 ++ [unknownRoot]))
    ⟨37260000, .reserve 1 0 11 "usd" 20⟩).1 = .ledger (.ledger .reserved) := by decide

example : ((run wide noLimits St.init
    (reservedAt10 ++ [unknownRoot] ++
      [⟨37260000, .begin 3 0 [1, 2]⟩, ⟨37260000, .observe 3 0⟩, ⟨37260000, .complete 3⟩])).sess 3).map
      (·.outcome) = some (.ok (.indeterminate .revocationUnknown 0)) := by decide

end APS.Temporal

#print axioms APS.Temporal.observed_revocation_blocks_verify

#print axioms APS.Temporal.unknown_observation_not_valid

#print axioms APS.Temporal.atomic_valid_all_active

#print axioms APS.Temporal.revoke_blocks_new_dispatch

#print axioms APS.Temporal.new_dispatch_observed_authority
