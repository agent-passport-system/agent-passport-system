/-
APS formal model, F8c: composition. Which authority chain is responsible for each charge.

Builds on F8a (`Temporal.lean`) and F8b (`TemporalLifecycle.lean`). F7 establishes what
was charged. This module establishes which chain charged it, from the trace itself.

Proved, for every trace from the initial state:
  association completeness  the ledger holds a reservation exactly when the association
       holds an entry for it, and then the reservation's ids are the derived ids of the
       recorded chain and that chain is admissible (`assoc_complete`)
  provenance  every association entry was written by an actual event of the trace: the
       event at its recorded position is a reserve of that ref by the recorded verifier,
       with a handle whose chain is the recorded chain, F7 answered reserved, and no
       later event charged the same ref again (`assoc_provenance`)
  T9 dispatch authority validity  a new transition from reserved to dispatched means
       the session's chain and verifier are those of the charging reserve, which is an
       event of the trace, the chain is admissible, every member was observed active and
       is inside its window at the evaluation and dispatch instants, and the charged ids
       are exactly the bounded ancestors of the chain's leaf (`dispatch_authority_validity`)

Witnesses, evaluated by the kernel: T1, T6, and the association cases (fresh reserve,
same-footprint retry, a different all-unbounded chain with the same footprint, cancel then
reserve, refused reserve, commit after revocation, refused dispatch, successful dispatch).

T9 is authority as observed during the dispatch session. It does not say that no
revocation was accepted after an observation, or that the remote effect happened.
-/
import APSFormal.TemporalLifecycle

namespace APS.Temporal

open APS.Ledger APS.ChainLedger

/-! ### F7 step shapes -/

/-- A chain reserve either newly reserves, writing exactly one entry with the chain's
derived ids, or changes nothing. -/
theorem cstep_reserve_shape (R : Registry) (L : Ledger) (r : Ref) (u : String) (am : Nat)
    (chain : List Id) :
    ((cstep R L (.reserve r u am chain)).1 = .ledger .reserved ∧ Admissible R chain ∧
      (cstep R L (.reserve r u am chain)).2.res =
        setRes L.res r ⟨u, am, derivedIds R chain, .reserved⟩) ∨
    ((cstep R L (.reserve r u am chain)).1 ≠ .ledger .reserved ∧
      (cstep R L (.reserve r u am chain)).2 = L) := by
  unfold cstep
  by_cases hadm : admissible? R (.reserve r u am chain)
  · have hA : Admissible R chain := hadm
    simp only [hadm, ↓reduceIte, Ledger.step, toOp]
    unfold Ledger.reserve
    split
    · right; exact ⟨by simp, rfl⟩
    · split
      · split
        · right; exact ⟨by simp, rfl⟩
        · split
          · unfold fresh
            split
            · rename_i e he
              right
              exact ⟨fun h => by injection h with h'; exact limitCheck_not_reserved he h', rfl⟩
            · left; exact ⟨rfl, hA, rfl⟩
          · right; exact ⟨by simp, rfl⟩
      · unfold fresh
        split
        · rename_i e he
          right
          exact ⟨fun h => by injection h with h'; exact limitCheck_not_reserved he h', rfl⟩
        · left; exact ⟨rfl, hA, rfl⟩
  · right; simp [hadm]

/-- Dispatch, commit and cancel change only the state of an existing reservation: every
ref keeps whether it is present and its ids. -/
theorem cstep_settle_ids (R : Registry) (L : Ledger) (o : COp)
    (ho : ∀ r u am c, o ≠ .reserve r u am c) (x : Ref) :
    ((cstep R L o).2.res x).map (·.ids) = (L.res x).map (·.ids) := by
  cases o with
  | reserve r u am c => exact absurd rfl (ho r u am c)
  | dispatch r =>
      have hadm : admissible? R (.dispatch r) := trivial
      simp only [cstep, hadm, ↓reduceIte, Ledger.step, toOp, Ledger.dispatch]
      split
      · rfl
      · rename_i p hp
        split
        · rfl
        · split
          · rfl
          · simp only [setRes]; split <;> simp_all
  | commit r =>
      have hadm : admissible? R (.commit r) := trivial
      simp only [cstep, hadm, ↓reduceIte, Ledger.step, toOp, Ledger.commit]
      split
      · rfl
      · rename_i p hp
        split
        · rfl
        · split
          · rfl
          · split
            · rfl
            · simp only [setRes]; split <;> simp_all
  | cancel r =>
      have hadm : admissible? R (.cancel r) := trivial
      simp only [cstep, hadm, ↓reduceIte, Ledger.step, toOp, Ledger.cancel]
      split
      · rfl
      · rename_i p hp
        split
        · rfl
        · split
          · rfl
          · split
            · rfl
            · simp only [setRes]; split <;> simp_all

theorem emitted_dispatch_op (R : Registry) (cfg : Config) (σ : St) (t : Time) (r : Ref)
    (s : Sid) (o : COp) (he : emitted R cfg σ ⟨t, .dispatch r s⟩ = some o) : o = .dispatch r := by
  simp only [emitted] at he
  split at he <;> (try split at he) <;> (try split at he) <;> (try split at he) <;> simp_all

theorem admits_verifier {R : Registry} {ses : Session} {w : Vid} {t : Time} {lim : Option Nat}
    (h : admits R ses w t lim = true) : ses.verifier = w := by
  unfold admits handleCheck at h
  by_cases hne : ses.verifier = w
  · exact hne
  · exfalso
    split at h
    · simp at h
    · simp [hne] at h

/-! ### Association completeness -/

def AssocInv (R : Registry) (σ : St) : Prop :=
  (∀ r, (σ.L.res r).isSome = (σ.assoc r).isSome) ∧
  ∀ r p a, σ.L.res r = some p → σ.assoc r = some a →
    p.ids = derivedIds R a.chain ∧ Admissible R a.chain

theorem assocInv_init (R : Registry) : AssocInv R St.init :=
  ⟨fun _ => rfl, fun _ _ _ h _ => by simp [St.init, empty] at h⟩

theorem assocInv_of_settle {R : Registry} {σ σ' : St} (h : AssocInv R σ)
    (hA : σ'.assoc = σ.assoc) (hL : ∀ x, (σ'.L.res x).map (·.ids) = (σ.L.res x).map (·.ids)) :
    AssocInv R σ' := by
  refine ⟨fun r => ?_, fun r p a hp ha => ?_⟩
  · have e := hL r
    rw [hA, ← h.1 r]
    cases h1 : σ'.L.res r <;> cases h2 : σ.L.res r <;> simp_all
  · rw [hA] at ha
    have e := hL r
    rw [hp] at e
    cases h2 : σ.L.res r with
    | none => simp [h2] at e
    | some q =>
      simp only [h2, Option.map_some', Option.some.injEq] at e
      rw [e]
      exact h.2 r q a h2 ha

theorem assocInv_step (R : Registry) (cfg : Config) (σ : St) (x : TEv) (h : AssocInv R σ) :
    AssocInv R (step R cfg σ x).2 := by
  rcases x with ⟨t, ev⟩
  cases ev with
  | reserve hh w r u am =>
    cases hs : σ.sess hh with
    | none =>
      have he : emitted R cfg σ ⟨t, .reserve hh w r u am⟩ = none := by simp [emitted, hs]
      apply assocInv_of_settle h
      · simp [step, he, newAssoc, hs]
      · intro x; simp [step, he]
    | some ses =>
      by_cases hadm : admits R ses w t cfg.maxAge = true
      · have he : emitted R cfg σ ⟨t, .reserve hh w r u am⟩ = some (.reserve r u am ses.ids) := by
          simp [emitted, hs, hadm]
        rcases cstep_reserve_shape R σ.L r u am ses.ids with ⟨hc, hA, hres⟩ | ⟨hc, hL⟩
        · have hassoc : (step R cfg σ ⟨t, .reserve hh w r u am⟩).2.assoc =
              upd σ.assoc r (some ⟨ses.ids, σ.pos, ses.verifier⟩) := by
            simp [step, he, newAssoc, hs, hc]
          have hL' : (step R cfg σ ⟨t, .reserve hh w r u am⟩).2.L.res =
              setRes σ.L.res r ⟨u, am, derivedIds R ses.ids, .reserved⟩ := by
            simp [step, he, hres]
          refine ⟨fun x => ?_, fun x p a hp ha => ?_⟩
          · rw [hassoc, hL']
            by_cases e : x = r
            · subst e; simp [setRes, upd]
            · simp [setRes, upd, e, h.1 x]
          · rw [hassoc] at ha
            rw [hL'] at hp
            by_cases e : x = r
            · subst e
              simp only [setRes, upd, ↓reduceIte, Option.some.injEq] at hp ha
              subst hp; subst ha
              exact ⟨rfl, hA⟩
            · simp only [setRes, upd, e, ↓reduceIte] at hp ha
              exact h.2 x p a hp ha
        · apply assocInv_of_settle h
          · simp [step, he, newAssoc, hs, hc]
          · intro x; simp [step, he, hL]
      · have he : emitted R cfg σ ⟨t, .reserve hh w r u am⟩ = none := by
          simp [emitted, hs, hadm]
        apply assocInv_of_settle h
        · simp [step, he, newAssoc, hs]
        · intro x; simp [step, he]
  | dispatch r s =>
    cases he : emitted R cfg σ ⟨t, .dispatch r s⟩ with
    | none =>
      apply assocInv_of_settle h
      · simp [step, newAssoc]
      · intro x; simp [step, he]
    | some o =>
      have ho := emitted_dispatch_op R cfg σ t r s o he
      subst ho
      apply assocInv_of_settle h
      · simp [step, newAssoc]
      · intro x; simp only [step, he]
        exact cstep_settle_ids R σ.L (.dispatch r) (by intros; simp) x
  | commit r =>
    have he : emitted R cfg σ ⟨t, .commit r⟩ = some (.commit r) := rfl
    apply assocInv_of_settle h
    · simp [step, newAssoc]
    · intro x; simp only [step, he]
      exact cstep_settle_ids R σ.L (.commit r) (by intros; simp) x
  | cancel r =>
    have he : emitted R cfg σ ⟨t, .cancel r⟩ = some (.cancel r) := rfl
    apply assocInv_of_settle h
    · simp [step, newAssoc]
    · intro x; simp only [step, he]
      exact cstep_settle_ids R σ.L (.cancel r) (by intros; simp) x
  | track d =>
    have := store_and_session_events_preserve_accounting R cfg σ ⟨t, .track d⟩ rfl
    exact assocInv_of_settle h this.2.2 (fun x => by rw [this.2.1])
  | accept d rc =>
    have := store_and_session_events_preserve_accounting R cfg σ ⟨t, .accept d rc⟩ rfl
    exact assocInv_of_settle h this.2.2 (fun x => by rw [this.2.1])
  | begin s w ids =>
    have := store_and_session_events_preserve_accounting R cfg σ ⟨t, .begin s w ids⟩ rfl
    exact assocInv_of_settle h this.2.2 (fun x => by rw [this.2.1])
  | observe s i =>
    have := store_and_session_events_preserve_accounting R cfg σ ⟨t, .observe s i⟩ rfl
    exact assocInv_of_settle h this.2.2 (fun x => by rw [this.2.1])
  | complete s =>
    have := store_and_session_events_preserve_accounting R cfg σ ⟨t, .complete s⟩ rfl
    exact assocInv_of_settle h this.2.2 (fun x => by rw [this.2.1])

theorem assocInv_run (R : Registry) (cfg : Config) :
    ∀ (σ : St) (xs : List TEv), AssocInv R σ → AssocInv R (run R cfg σ xs)
  | _, [], h => h
  | σ, x :: xs, h => assocInv_run R cfg _ xs (assocInv_step R cfg σ x h)

/-- Association completeness. In every state reachable from the initial state, the
ledger holds a reservation exactly when the association holds an entry for it, and then
the reservation charges the derived ids of the recorded chain, which is admissible. -/
theorem assoc_complete (R : Registry) (cfg : Config) (xs : List TEv) :
    AssocInv R (run R cfg St.init xs) :=
  assocInv_run R cfg St.init xs (assocInv_init R)

/-! ### Provenance from the trace -/

/-- Event `x` charges ref `r` from state `σ`: it is a reserve of `r` and F7 answered
reserved. -/
def Charges (R : Registry) (cfg : Config) (σ : St) (x : TEv) (r : Ref) : Prop :=
  ∃ hh w u am, x.ev = .reserve hh w r u am ∧ (step R cfg σ x).1 = .ledger (.ledger .reserved)

theorem charges_spec (R : Registry) (cfg : Config) (σ : St) (x : TEv) (r : Ref)
    (hc : Charges R cfg σ x r) :
    ∃ hh u am ses, x.ev = .reserve hh ses.verifier r u am ∧ σ.sess hh = some ses ∧
      (step R cfg σ x).2.assoc r = some ⟨ses.ids, σ.pos, ses.verifier⟩ := by
  obtain ⟨hh, w, u, am, hx, hres⟩ := hc
  rcases x with ⟨t, ev⟩
  simp only at hx
  subst hx
  cases hs : σ.sess hh with
  | none => simp [step, emitted, hs, isLedgerEv] at hres
  | some ses =>
    by_cases hadm : admits R ses w t cfg.maxAge = true
    · have hw := admits_verifier hadm
      have he : emitted R cfg σ ⟨t, .reserve hh w r u am⟩ = some (.reserve r u am ses.ids) := by
        simp [emitted, hs, hadm]
      have hc' : (cstep R σ.L (.reserve r u am ses.ids)).1 = .ledger .reserved := by
        simpa [step, he] using hres
      refine ⟨hh, u, am, ses, by rw [hw], hs, ?_⟩
      simp [step, he, newAssoc, hs, hc', upd]
    · simp [step, emitted, hs, hadm, isLedgerEv] at hres

theorem assoc_unchanged (R : Registry) (cfg : Config) (σ : St) (x : TEv) (r : Ref)
    (hn : ¬ Charges R cfg σ x r) : (step R cfg σ x).2.assoc r = σ.assoc r := by
  rcases x with ⟨t, ev⟩
  cases ev with
  | reserve hh w r' u am =>
    by_cases e : r' = r
    · subst e
      cases he : emitted R cfg σ ⟨t, .reserve hh w r' u am⟩ with
      | none =>
        cases hs : σ.sess hh <;> simp [step, he, newAssoc, hs]
      | some o =>
        by_cases hc : (cstep R σ.L o).1 = .ledger .reserved
        · exact absurd ⟨hh, w, u, am, rfl, by simp [step, he, hc]⟩ hn
        · cases hs : σ.sess hh <;> simp [step, he, newAssoc, hs, hc]
    · have e' : r ≠ r' := fun h => e h.symm
      cases hs : σ.sess hh <;> simp only [step, newAssoc, hs] <;> (try split) <;> simp [upd, e']
  | _ => simp [step, newAssoc]

theorem assoc_provenance_gen (R : Registry) (cfg : Config) (r : Ref) (a : Assoc) :
    ∀ (xs : List TEv) (σ : St), (run R cfg σ xs).assoc r = some a →
      (σ.assoc r = some a ∧
        ∀ k y, xs[k]? = some y → ¬ Charges R cfg (run R cfg σ (xs.take k)) y r) ∨
      (∃ k x hh u am ses, xs[k]? = some x ∧ a.pos = σ.pos + k ∧
        x.ev = .reserve hh a.verifier r u am ∧
        (run R cfg σ (xs.take k)).sess hh = some ses ∧ ses.ids = a.chain ∧
        ses.verifier = a.verifier ∧ Charges R cfg (run R cfg σ (xs.take k)) x r ∧
        ∀ j y, k < j → xs[j]? = some y → ¬ Charges R cfg (run R cfg σ (xs.take j)) y r)
  | [], σ, h => Or.inl ⟨h, fun k y hy => by simp at hy⟩
  | x :: xs, σ, h => by
      have ih := assoc_provenance_gen R cfg r a xs (step R cfg σ x).2 h
      rcases ih with ⟨h1, hlater⟩ | ⟨k, y, hh, u, am, ses, hy, hpos, hev, hses, hids, hver, hch, hl⟩
      · by_cases hc : Charges R cfg σ x r
        · obtain ⟨hh, u, am, ses, hx, hs, hA⟩ := charges_spec R cfg σ x r hc
          rw [hA, Option.some.injEq] at h1
          subst h1
          refine Or.inr ⟨0, x, hh, u, am, ses, by simp, by simp, hx, hs, rfl, rfl, hc, ?_⟩
          intro j z hj hz
          cases j with
          | zero => omega
          | succ j' => exact hlater j' z (by simpa using hz)
        · refine Or.inl ⟨by rw [← assoc_unchanged R cfg σ x r hc]; exact h1, ?_⟩
          intro k z hz
          cases k with
          | zero =>
            simp only [List.getElem?_cons_zero, Option.some.injEq] at hz
            subst hz; exact hc
          | succ k' => exact hlater k' z (by simpa using hz)
      · refine Or.inr ⟨k + 1, y, hh, u, am, ses, by simpa using hy, ?_, hev, hses, hids, hver,
          hch, ?_⟩
        · rw [hpos]; simp only [step]; omega
        · intro j z hj hz
          cases j with
          | zero => omega
          | succ j' => exact hl j' z (by omega) (by simpa using hz)

/-- Provenance. Every association entry in a state reached from the initial state was
written by an event of the trace: the event at the recorded position is a reserve of the
same ref by the recorded verifier, its handle's chain is the recorded chain, F7 answered
reserved, and no later event charged the same ref. -/
theorem assoc_provenance (R : Registry) (cfg : Config) (xs : List TEv) (r : Ref) (a : Assoc)
    (h : (run R cfg St.init xs).assoc r = some a) :
    ∃ x hh u am ses, xs[a.pos]? = some x ∧ x.ev = .reserve hh a.verifier r u am ∧
      (run R cfg St.init (xs.take a.pos)).sess hh = some ses ∧ ses.ids = a.chain ∧
      ses.verifier = a.verifier ∧ Charges R cfg (run R cfg St.init (xs.take a.pos)) x r ∧
      ∀ j y, a.pos < j → xs[j]? = some y →
        ¬ Charges R cfg (run R cfg St.init (xs.take j)) y r := by
  rcases assoc_provenance_gen R cfg r a xs St.init h with
    ⟨h1, _⟩ | ⟨k, x, hh, u, am, ses, hx, hpos, hev, hs, hid, hv, hc, hl⟩
  · simp [St.init] at h1
  · have hk : a.pos = k := by simpa [St.init] using hpos
    rw [hk]
    exact ⟨x, hh, u, am, ses, hx, hev, hs, hid, hv, hc, hl⟩

/-! ### T9: dispatch authority validity -/

/-- T9. A new transition of `r` from reserved to dispatched, in a state reached from the
initial state, means: the dispatch session's chain and verifier are those of the reserve
that charged `r`, and that reserve is an event of the trace whose handle had the same
chain. The chain is admissible, every member was observed active in the session and is
inside its window at the evaluation instant and at the dispatch instant, and the charged
ids are exactly the bounded ancestors of the chain's leaf. This is authority as observed
during the session, not authority at the dispatch instant. -/
theorem dispatch_authority_validity (R : Registry) (cfg : Config) (xs : List TEv) (t : Time)
    (r : Ref) (s : Sid) (p : Reservation)
    (hp : (run R cfg St.init xs).L.res r = some p) (hst : p.state = .reserved)
    (he : emitted R cfg (run R cfg St.init xs) ⟨t, .dispatch r s⟩ = some (.dispatch r)) :
    ∃ a ses, (run R cfg St.init xs).assoc r = some a ∧
      (run R cfg St.init xs).sess s = some ses ∧ ses.ids = a.chain ∧
      ses.verifier = a.verifier ∧ a.pos < ses.beganAt ∧
      (∃ x hh u am hses, xs[a.pos]? = some x ∧ x.ev = .reserve hh a.verifier r u am ∧
        (run R cfg St.init (xs.take a.pos)).sess hh = some hses ∧ hses.ids = a.chain) ∧
      Admissible R ses.ids ∧ p.ids = derivedIds R ses.ids ∧
      (∀ st ∈ ses.obs, st = .active) ∧ ses.obs.length = ses.ids.length ∧
      Revocation.currentPhase ses.e 0 (windowMembers R ses.ids) = none ∧
      (∀ d ∈ ses.ids, (R.record d).authority.time.not_before ≤ t ∧
        t < (R.record d).authority.time.not_after) ∧
      ∀ leaf, ses.ids.getLast? = some leaf →
        ∀ d, d ∈ p.ids ↔ Anc R.parent d leaf ∧ Bounded R d := by
  obtain ⟨a, ses, ha, hs, hid, hw, hpos, _, hcur, hall, hlen, hwin⟩ :=
    new_dispatch_observed_authority R cfg xs t r s p hp hst he
  obtain ⟨hids, hadm⟩ := (assoc_complete R cfg xs).2 r p a hp ha
  obtain ⟨x, hh, u, am, hses, hx, hev, hs0, hc0, _, _, _⟩ := assoc_provenance R cfg xs r a ha
  rw [← hid] at hids hadm
  refine ⟨a, ses, ha, hs, hid, hw, hpos, ⟨x, hh, u, am, hses, hx, hev, hs0, hc0⟩, hadm, hids,
    hall, hlen, hcur, hwin, ?_⟩
  intro leaf hl d
  rw [hids]
  exact derived_iff_bounded_ancestor hadm hl d

/-! ### Witnesses -/

/-- T1. A handle verified at 10:00 still reserves at 10:21 after the root was revoked at
10:20, with no maximum age. -/
example : (step wide noLimits (run wide noLimits St.init (reservedAt10 ++ [revokeRoot 37200000]))
    ⟨37260000, .reserve 1 0 11 "usd" 20⟩).1 = .ledger (.ledger .reserved) := by decide

def maxAge60s : Config := ⟨some 60000, none⟩

/-- T1. With a maximum age of 60 s the same reserve is refused as stale. -/
example : (step wide maxAge60s (run wide maxAge60s St.init (reservedAt10 ++ [revokeRoot 37200000]))
    ⟨37260000, .reserve 1 0 11 "usd" 20⟩).1 = .refused .stale := by decide

/-- T1 control. Under the same maximum age, the same handle reserves at 10:00:30. -/
example : (step wide maxAge60s (run wide maxAge60s St.init reservedAt10)
    ⟨36030000, .reserve 1 0 11 "usd" 20⟩).1 = .ledger (.ledger .reserved) := by decide

/-- T6. A reservation exists and a fresh session after the revocation does not admit its
dispatch. The ledger keeps the reservation in state reserved. -/
example :
    let σ := run wide noLimits St.init (reservedAt10 ++ [revokeRoot 37200000] ++ stopsAtRoot)
    (step wide noLimits σ ⟨37260000, .dispatch 10 2⟩).1 = .refused .authority ∧
      ((step wide noLimits σ ⟨37260000, .dispatch 10 2⟩).2.L.res 10).map (·.state) =
        some .reserved := by decide

/-- T6 control. With no revocation, a fresh session admits the dispatch. -/
example : (step wide noLimits (run wide noLimits St.init (reservedAt10 ++ sessionAt 2 37260000))
    ⟨37260000, .dispatch 10 2⟩).1 = .ledger (.ledger .dispatched) := by decide

/-- Fresh reserve: the full chain, the charging position (the seventh event) and the
verifier are recorded. -/
example : (run wide noLimits St.init reservedAt10).assoc 10 = some ⟨[1, 2], 6, 0⟩ := by decide

/-- Same-footprint idempotent retry with another handle over the same chain: F7 answers
idempotent and the original entry stays. -/
example :
    let σ := run wide noLimits St.init (reservedAt10 ++ sessionAt 2 36060000)
    (step wide noLimits σ ⟨36060000, .reserve 2 0 10 "usd" 50⟩).1 = .ledger (.ledger .idempotent) ∧
      (step wide noLimits σ ⟨36060000, .reserve 2 0 10 "usd" 50⟩).2.assoc 10 =
        some ⟨[1, 2], 6, 0⟩ := by decide

/-- F7's `twoLeaves`: chains `[1, 4]` and `[1, 5]` are all unbounded, so both have the
empty footprint. Every window is `[0, 1)`, so this trace runs at time 0. -/
def leafSession (s : Sid) (leaf : Id) : List TEv :=
  [⟨0, .begin s 0 [1, leaf]⟩, ⟨0, .observe s 0⟩, ⟨0, .observe s 1⟩, ⟨0, .complete s⟩]

def leavesReserved : List TEv :=
  [⟨0, .track 1⟩, ⟨0, .track 4⟩, ⟨0, .track 5⟩] ++ leafSession 1 4 ++
  [⟨0, .reserve 1 0 10 "usd" 5⟩] ++ leafSession 2 5

/-- A different all-unbounded chain with the same footprint: idempotent, and the entry
still names `[1, 4]`, the chain that charged. -/
example :
    let σ := run twoLeaves noLimits St.init leavesReserved
    (step twoLeaves noLimits σ ⟨0, .reserve 2 0 10 "usd" 5⟩).1 = .ledger (.ledger .idempotent) ∧
      (step twoLeaves noLimits σ ⟨0, .reserve 2 0 10 "usd" 5⟩).2.assoc 10 =
        some ⟨[1, 4], 7, 0⟩ := by decide

/-- Cancel, then reserve again through `[1, 5]`: the entry now names `[1, 5]` and the
position of the latest charging reserve. -/
example : (run twoLeaves noLimits St.init
    (leavesReserved ++ [⟨0, .cancel 10⟩, ⟨0, .reserve 2 0 10 "usd" 5⟩])).assoc 10 =
      some ⟨[1, 5], 13, 0⟩ := by decide

/-- A refused reserve leaves the entry unchanged: a missing handle, and an F7 conflict
from a different amount on the same ref. -/
example :
    let σ := run wide noLimits St.init reservedAt10
    (step wide noLimits σ ⟨36000000, .reserve 9 0 10 "usd" 50⟩).2.assoc 10 = some ⟨[1, 2], 6, 0⟩ ∧
      (step wide noLimits σ ⟨36000000, .reserve 1 0 10 "usd" 70⟩).1 = .ledger (.ledger .conflict) ∧
      (step wide noLimits σ ⟨36000000, .reserve 1 0 10 "usd" 70⟩).2.assoc 10 =
        some ⟨[1, 2], 6, 0⟩ := by decide

/-- Commit after revocation follows F7: committed, and the root's counter moves from
reserved to committed. -/
example :
    let σ := run wide noLimits St.init (reservedAt10 ++ [revokeRoot 37200000])
    (step wide noLimits σ ⟨37260000, .commit 10⟩).1 = .ledger (.ledger .committed) ∧
      (step wide noLimits σ ⟨37260000, .commit 10⟩).2.L.counters 1 = ⟨0, 50⟩ := by decide

/-- A refused dispatch leaves the accounting unchanged: same reservation state, same
counters. -/
example :
    let σ := run wide noLimits St.init (reservedAt10 ++ [revokeRoot 37200000] ++ stopsAtRoot)
    ((step wide noLimits σ ⟨37260000, .dispatch 10 2⟩).2.L.res 10).map (·.state) =
        some .reserved ∧
      (step wide noLimits σ ⟨37260000, .dispatch 10 2⟩).2.L.counters 1 = ⟨50, 0⟩ := by decide

/-- A successful dispatch: the session's chain and verifier are the recorded ones. -/
example :
    let σ := run wide noLimits St.init (reservedAt10 ++ sessionAt 2 37260000)
    (step wide noLimits σ ⟨37260000, .dispatch 10 2⟩).1 = .ledger (.ledger .dispatched) ∧
      (σ.sess 2).map (fun x => (x.ids, x.verifier)) =
        (σ.assoc 10).map (fun a => (a.chain, a.verifier)) := by decide

end APS.Temporal

#print axioms APS.Temporal.assoc_complete

#print axioms APS.Temporal.assoc_provenance

#print axioms APS.Temporal.dispatch_authority_validity
