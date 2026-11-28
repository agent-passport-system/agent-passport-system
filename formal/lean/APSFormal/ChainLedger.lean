/-
APS formal model, F7d: the spend ledger driven by validated delegation chains.

F7a to F7c prove the ledger safe for whatever ids `reserve` is given. They cannot see
an ancestor that is left out of those ids: if a root with cumulative 100 is omitted,
two children can each reserve 80 and every ledger invariant still holds. F7d removes
that gap by deriving the ids from the chain itself.

Model.
- A `Registry` (`record`, `parent`) maps a delegation id to its record (F3
  `Authority.Record`) and its parent id. It stands for an already authenticated,
  resolved and immutable mapping: the model does not establish that an id is the hash
  of a signed record, does not check signatures, and has no unknown id or failed lookup
  (both functions are total). Every result below is relative to that mapping. Records
  never change, so revocation, rotation and changed authority are outside F7d.
- The caller supplies the selected chain, a list of ids, root first. It does not supply
  a separate list of ids to charge. A chain is admissible when it is rooted (the first
  id has no parent), linked (each id's parent is the id before it) and its records
  form an F3 valid chain.
- The ledger derives the ids to charge itself: `derivedIds` keeps the members with
  bounded spend. The limits the ledger uses,
  `limOf`, are read from the same registry, so they are the records' own limits.
- `cstep` refuses a reserve on an inadmissible chain and changes nothing. Otherwise it
  runs the F7 `step` on the derived ids. Dispatch, commit and cancel are F7 unchanged.

Proved:
  1. an admissible chain ending at `x` contains exactly the ancestors of `x`, itself
     included (`chain_eq_ancestors`), so nothing can be left out
  2. the derived ids are exactly the bounded ancestors of the leaf
     (`derived_iff_bounded_ancestor`), listed once each (`derived_nodup`)
  3. the limits charged for each derived id are that delegation's own limits
  4. in a valid chain unbounded members only occur above every bounded one
  5. a successful chain reserve adds the amount to every bounded ancestor of the leaf
     and to no other counter, and a refused one changes nothing
  6. two successful reservations under leaves that share a bounded ancestor fit
     together inside that ancestor's cumulative limit
  7. every reachable chain-driven ledger satisfies `ledger_sound` under the registry's
     limits, and every recorded reservation's ids are the bounded ancestors of some
     admissible chain's leaf
  8. concrete runs: the root 100 with two children case refuses the second 80, an
     unbounded root is skipped, an all-unbounded chain charges nothing, and an
     inadmissible chain with its root removed is refused

Correspondence, read from the TypeScript and not proved. budget.ts reserve itself
refuses a chain whose first record has a parent, whose links do not match, whose ids
repeat, or whose id does not hash its record, and charges exactly the bounded members.
That is `Rooted` plus the registry abstraction. The F3 `ValidChain` part (attenuation)
is checked by verifyAuthorityDelegationChain, which the SDK's chain selection runs on
the same chain before reserving. `cstep` models the two together.

Not proved: refinement from budget.ts or the verifier to `cstep`, signature checking,
and anything that changes authority after issuance.
-/
import APSFormal.Authority
import APSFormal.Ledger

namespace APS.ChainLedger

open APS.Ledger

structure Registry where
  record : Id → Authority.Record
  parent : Id → Option Id

/-! ### Ancestry -/

/-- `Anc par a x`: `a` is `x` or an ancestor of `x` through parent links. -/
inductive Anc (par : Id → Option Id) : Id → Id → Prop where
  | self (x : Id) : Anc par x x
  | up {a x p : Id} : par x = some p → Anc par a p → Anc par a x

theorem anc_trans {par : Id → Option Id} {a b : Id} (hab : Anc par a b) :
    ∀ {c}, Anc par b c → Anc par a c := by
  intro c hbc
  induction hbc with
  | self => exact hab
  | up hp _ ih => exact Anc.up hp ih

/-- Each id after `prev` names the id before it as its parent. -/
def LinkedFrom (par : Id → Option Id) : Id → List Id → Prop
  | _, [] => True
  | prev, c :: rest => par c = some prev ∧ LinkedFrom par c rest

/-- Root first, the root has no parent, every later id is linked to the one before. -/
def Rooted (par : Id → Option Id) : List Id → Prop
  | [] => False
  | r :: rest => par r = none ∧ LinkedFrom par r rest

theorem linked_parent_mem {par : Id → Option Id} : ∀ {prev : Id} {rest : List Id},
    LinkedFrom par prev rest → ∀ {y p : Id}, y ∈ rest → par y = some p → p ∈ prev :: rest
  | _, [], _, _, _, hy, _ => by simp at hy
  | prev, c :: rest, h, y, p, hy, hp => by
      rcases List.mem_cons.mp hy with e | e
      · subst e
        rw [h.1] at hp
        cases hp
        simp
      · have := linked_parent_mem h.2 e hp
        exact List.mem_cons_of_mem _ this

/-- In a rooted chain the parent of every member is also a member. -/
theorem rooted_parent_mem {par : Id → Option Id} {ids : List Id} (h : Rooted par ids)
    {y p : Id} (hy : y ∈ ids) (hp : par y = some p) : p ∈ ids := by
  cases ids with
  | nil => exact False.elim h
  | cons r rest =>
    rcases List.mem_cons.mp hy with e | e
    · subst e; rw [h.1] at hp; cases hp
    · exact linked_parent_mem h.2 e hp

theorem linked_members_anc {par : Id → Option Id} : ∀ {prev : Id} {rest : List Id} {x : Id},
    LinkedFrom par prev rest → (prev :: rest).getLast? = some x →
      ∀ a ∈ prev :: rest, Anc par a x
  | prev, [], x, _, hl, a, ha => by
      simp at hl ha; subst hl; subst ha; exact Anc.self _
  | prev, c :: rest, x, h, hl, a, ha => by
      have hl' : (c :: rest).getLast? = some x := by
        simpa [List.getLast?_cons_cons] using hl
      have ih := linked_members_anc h.2 hl'
      rcases List.mem_cons.mp ha with e | e
      · subst e
        have hpc : Anc par a c := Anc.up h.1 (Anc.self a)
        exact anc_trans hpc (ih c (List.mem_cons_self _ _))
      · exact ih a e

theorem getLast?_mem {x : Id} : ∀ {l : List Id}, l.getLast? = some x → x ∈ l
  | [], h => by simp at h
  | [a], h => by simp at h; simp [h]
  | a :: b :: rest, h => by
      have : (b :: rest).getLast? = some x := by simpa [List.getLast?_cons_cons] using h
      exact List.mem_cons_of_mem _ (getLast?_mem this)

/-- An admissible chain holds exactly the ancestors of its leaf, the leaf included. -/
theorem chain_eq_ancestors {par : Id → Option Id} {ids : List Id} {x : Id}
    (h : Rooted par ids) (hl : ids.getLast? = some x) (a : Id) :
    a ∈ ids ↔ Anc par a x := by
  constructor
  · intro ha
    cases ids with
    | nil => exact False.elim h
    | cons r rest => exact linked_members_anc h.2 hl a ha
  · intro hax
    have hx : x ∈ ids := getLast?_mem hl
    clear hl
    induction hax with
    | self => exact hx
    | up hp _ ih => exact ih (rooted_parent_mem h hx hp)

/-! ### Admissible chains and derived ids -/

def Admissible (R : Registry) (ids : List Id) : Prop :=
  Rooted R.parent ids ∧ Authority.ValidChain (ids.map R.record)

def isBounded : Spend.Spend → Bool
  | .bounded _ _ _ => true
  | .unbounded => false

def Bounded (R : Registry) (d : Id) : Prop := isBounded (R.record d).authority.spend = true

/-- The bounded members of the chain, in chain order. -/
def derivedIds (R : Registry) (ids : List Id) : List Id :=
  ids.filter fun d => isBounded (R.record d).authority.spend

/-- The ledger limits of a delegation are read from its own record. An unbounded id
is never charged, so its placeholder limit is never used. -/
def limOf (R : Registry) (d : Id) : Limit :=
  match (R.record d).authority.spend with
  | .bounded u p c => ⟨u, p, c⟩
  | .unbounded => ⟨"", 0, 0⟩

theorem mem_derived (R : Registry) (ids : List Id) (d : Id) :
    d ∈ derivedIds R ids ↔ d ∈ ids ∧ Bounded R d := by
  simp [derivedIds, Bounded, List.mem_filter]

/-- The central F7d relationship: for an admissible chain ending at `x`, the charged
ids are exactly the bounded ancestors of `x`, `x` included. -/
theorem derived_iff_bounded_ancestor {R : Registry} {ids : List Id} {x : Id}
    (h : Admissible R ids) (hl : ids.getLast? = some x) (d : Id) :
    d ∈ derivedIds R ids ↔ Anc R.parent d x ∧ Bounded R d := by
  rw [mem_derived, chain_eq_ancestors h.1 hl]

/-- Limit fidelity: each charged id is charged against its own record's limits. -/
theorem limOf_bounded (R : Registry) (d : Id) (u : String) (p c : Nat)
    (h : (R.record d).authority.spend = .bounded u p c) : limOf R d = ⟨u, p, c⟩ := by
  simp [limOf, h]

/-- Depth falls strictly from a record to every later record of a valid chain. -/
theorem chain_depth_lt : ∀ (p : Authority.Record) (rest : List Authority.Record),
    Authority.ValidChain (p :: rest) →
      ∀ y ∈ rest, y.authority.depth.remaining + 1 ≤ p.authority.depth.remaining
  | _, [], _, y, hy => by simp at hy
  | p, c :: rest, h, y, hy => by
      have hs := Authority.validStep_depth h.1
      rcases List.mem_cons.mp hy with e | e
      · subst e; exact hs
      · have := chain_depth_lt c rest h.2 y e
        omega

theorem validChain_tail {a : Authority.Record} {rest : List Authority.Record}
    (h : Authority.ValidChain (a :: rest)) : Authority.ValidChain rest := by
  cases rest with
  | nil => trivial
  | cons c rest => exact h.2

/-- A valid chain names each delegation once: one id is one record, and depth falls
strictly along the chain, so a repeated id is impossible. -/
theorem chain_nodup (R : Registry) : ∀ (ids : List Id),
    Authority.ValidChain (ids.map R.record) → ids.Nodup
  | [], _ => List.nodup_nil
  | i :: is, h => by
      refine List.nodup_cons.mpr ⟨?_, chain_nodup R is (validChain_tail h)⟩
      intro hi
      have := chain_depth_lt (R.record i) (is.map R.record) h (R.record i) (List.mem_map_of_mem _ hi)
      omega

theorem filter_nodup {p : Id → Bool} : ∀ {l : List Id}, l.Nodup → (l.filter p).Nodup
  | [], _ => List.nodup_nil
  | x :: xs, h => by
      have hx := List.nodup_cons.mp h
      simp only [List.filter]
      split
      · exact List.nodup_cons.mpr ⟨fun hm => hx.1 (List.mem_filter.mp hm).1, filter_nodup hx.2⟩
      · exact filter_nodup hx.2

theorem derived_nodup {R : Registry} {ids : List Id} (h : Admissible R ids) :
    (derivedIds R ids).Nodup :=
  filter_nodup (chain_nodup R ids h.2)

/-- Spend containment keeps a bounded parent's children bounded. -/
theorem bounded_child {a b : Authority.Record} (h : Authority.ValidStep a b)
    (ha : isBounded a.authority.spend = true) : isBounded b.authority.spend = true := by
  have hle := h.1.2.2.1
  revert hle ha
  cases a.authority.spend <;> cases b.authority.spend <;> simp [isBounded, Spend.Le]

/-- In a valid chain, every record after a bounded one is bounded, so unbounded
members can only stand above all bounded members. -/
theorem bounded_downward : ∀ (a : Authority.Record) (rest : List Authority.Record),
    Authority.ValidChain (a :: rest) → isBounded a.authority.spend = true →
      ∀ y ∈ rest, isBounded y.authority.spend = true
  | _, [], _, _, y, hy => by simp at hy
  | a, c :: rest, h, ha, y, hy => by
      have hc := bounded_child h.1 ha
      rcases List.mem_cons.mp hy with e | e
      · subst e; exact hc
      · exact bounded_downward c rest h.2 hc y e

/-! ### The chain-driven ledger -/

inductive COp where
  | reserve (r : Ref) (unit : String) (amount : Nat) (chain : List Id)
  | dispatch (r : Ref)
  | commit (r : Ref)
  | cancel (r : Ref)

inductive CCode where
  | refused
  | ledger (c : Code)
  deriving DecidableEq, Repr

/-- The F7 operation a chain operation runs, with ids derived from the chain. -/
def toOp (R : Registry) : COp → Op
  | .reserve r u a chain => .reserve r u a (derivedIds R chain)
  | .dispatch r => .dispatch r
  | .commit r => .commit r
  | .cancel r => .cancel r

def admissible? (R : Registry) (o : COp) : Prop :=
  match o with
  | .reserve _ _ _ chain => Admissible R chain
  | _ => True

/-- A decision procedure for admissibility, so `cstep` runs. -/
def rooted? (par : Id → Option Id) : List Id → Bool
  | [] => false
  | r :: rest => (par r).isNone && linked? par r rest
where
  linked? (par : Id → Option Id) : Id → List Id → Bool
    | _, [] => true
    | prev, c :: rest => par c == some prev && linked? par c rest

def validChain? : List Authority.Record → Bool
  | [] => true
  | [_] => true
  | p :: c :: rest => Authority.validStep? p c && validChain? (c :: rest)

theorem linked?_iff (par : Id → Option Id) : ∀ (prev : Id) (rest : List Id),
    rooted?.linked? par prev rest = true ↔ LinkedFrom par prev rest
  | _, [] => by simp [rooted?.linked?, LinkedFrom]
  | prev, c :: rest => by
      simp [rooted?.linked?, LinkedFrom, linked?_iff par c rest]

theorem rooted?_iff (par : Id → Option Id) (ids : List Id) :
    rooted? par ids = true ↔ Rooted par ids := by
  cases ids with
  | nil => simp [rooted?, Rooted]
  | cons r rest => simp [rooted?, Rooted, linked?_iff, Option.isNone_iff_eq_none]

theorem validChain?_iff : ∀ (c : List Authority.Record),
    validChain? c = true ↔ Authority.ValidChain c
  | [] => by simp [validChain?, Authority.ValidChain]
  | [_] => by simp [validChain?, Authority.ValidChain]
  | p :: c :: rest => by
      simp [validChain?, Authority.ValidChain, Authority.validStep?_iff, validChain?_iff (c :: rest)]

instance (R : Registry) (o : COp) : Decidable (admissible? R o) := by
  cases o with
  | reserve r u a chain =>
    exact decidable_of_iff (rooted? R.parent chain && validChain? (chain.map R.record) = true)
      (by simp [admissible?, Admissible, rooted?_iff, validChain?_iff])
  | dispatch r => exact isTrue trivial
  | commit r => exact isTrue trivial
  | cancel r => exact isTrue trivial

/-- Refuse a reserve on an inadmissible chain, otherwise run the F7 step. -/
def cstep (R : Registry) (L : Ledger) (o : COp) :
    CCode × Ledger :=
  if admissible? R o then
    let res := step (limOf R) L (toOp R o)
    (.ledger res.1, res.2)
  else (.refused, L)

def crun (R : Registry) : Ledger → List COp → Ledger
  | L, [] => L
  | L, o :: os => crun R (cstep R L o).2 os

/-! ### Chain-level results -/

/-- A refused chain reserve changes nothing. -/
theorem cstep_refused (R : Registry) (L : Ledger) (o : COp)
    (h : (cstep R L o).1 = .refused) : (cstep R L o).2 = L := by
  unfold cstep at *
  split at h
  · simp at h
  · simp [*]

/-- A successful chain reserve at leaf `x` adds the amount to the counter of every
bounded ancestor of `x`, `x` included, and leaves every other counter unchanged. -/
theorem chain_reserve_charges (R : Registry) (L : Ledger) (r : Ref) (u : String)
    (a : Nat) (chain : List Id) (x : Id) (hl : chain.getLast? = some x)
    (h : (cstep R L (.reserve r u a chain)).1 = .ledger .reserved) :
    (∀ d, Anc R.parent d x ∧ Bounded R d →
      (cstep R L (.reserve r u a chain)).2.counters d =
        ⟨(L.counters d).reserved + a, (L.counters d).committed⟩) ∧
    (∀ d, ¬ (Anc R.parent d x ∧ Bounded R d) →
      (cstep R L (.reserve r u a chain)).2.counters d = L.counters d) := by
  unfold cstep at h ⊢
  split at h
  · rename_i hadm
    simp only [CCode.ledger.injEq] at h
    simp only [hadm, if_true]
    have hc := reserve_all_or_none (limOf R) L r u a (derivedIds R chain) h
    simp only [step, toOp] at hc ⊢
    rw [hc]
    constructor
    · intro d hd
      simp [addReserved, (derived_iff_bounded_ancestor hadm hl d).mpr hd]
    · intro d hd
      have : d ∉ derivedIds R chain := fun hm => hd ((derived_iff_bounded_ancestor hadm hl d).mp hm)
      simp [addReserved, this]
  · simp at h

/-- Two successful chain reservations whose leaves share bounded ancestor `y` fit
together inside `y`'s cumulative limit. This is the two children under one root case:
the root is charged by both, whether or not the caller lists it. -/
theorem chain_shared_ancestor (R : Registry) (L : Ledger) (hI : Inv (limOf R) L)
    (r1 r2 : Ref) (u1 u2 : String) (a1 a2 : Nat) (c1 c2 : List Id) (x1 x2 y : Id)
    (hl1 : c1.getLast? = some x1) (hl2 : c2.getLast? = some x2)
    (h1 : (cstep R L (.reserve r1 u1 a1 c1)).1 = .ledger .reserved)
    (h2 : (cstep R (cstep R L (.reserve r1 u1 a1 c1)).2 (.reserve r2 u2 a2 c2)).1 =
      .ledger .reserved)
    (hy1 : Anc R.parent y x1) (hy2 : Anc R.parent y x2) (hb : Bounded R y) :
    a1 + a2 ≤ (limOf R y).cumulative := by
  unfold cstep at h1 h2
  split at h1
  · rename_i hadm1
    simp only [CCode.ledger.injEq] at h1
    simp only [hadm1, if_true] at h2
    split at h2
    · rename_i hadm2
      simp only [CCode.ledger.injEq] at h2
      simp only [step, toOp] at h1 h2
      exact siblings_share (limOf R) L hI r1 r2 u1 u2 a1 a2 _ _ y h1 h2
        ((derived_iff_bounded_ancestor hadm1 hl1 y).mpr ⟨hy1, hb⟩)
        ((derived_iff_bounded_ancestor hadm2 hl2 y).mpr ⟨hy2, hb⟩)
    · simp at h2
  · simp at h1

/-- Every chain-driven run is an F7 run under the registry's limits. -/
theorem crun_is_run (R : Registry) : ∀ (L : Ledger) (ops : List COp),
    ∃ ops' : List Op, crun R L ops = run (limOf R) L ops'
  | L, [] => ⟨[], rfl⟩
  | L, o :: os => by
      by_cases hadm : admissible? R o
      · obtain ⟨ops', h⟩ := crun_is_run R (step (limOf R) L (toOp R o)).2 os
        refine ⟨toOp R o :: ops', ?_⟩
        simp only [crun, cstep, hadm, if_true, run]
        exact h
      · obtain ⟨ops', h⟩ := crun_is_run R L os
        refine ⟨ops', ?_⟩
        simp only [crun, cstep, hadm, if_false]
        exact h

/-- Every recorded reservation was written from an admissible chain: its ids are that
chain's derived ids. -/
def ChainInv (R : Registry) (L : Ledger) : Prop :=
  ∀ r p, L.res r = some p → ∃ chain, Admissible R chain ∧ p.ids = derivedIds R chain

theorem chainInv_write {R : Registry} {L : Ledger} (h : ChainInv R L) (r : Ref)
    (v : Reservation) (hv : ∃ chain, Admissible R chain ∧ v.ids = derivedIds R chain)
    (c : Id → Counter) (refs : List Ref) : ChainInv R ⟨c, setRes L.res r v, refs⟩ := by
  intro x q hq
  by_cases he : x = r
  · subst he
    simp only [setRes, if_true, Option.some.injEq] at hq
    subst hq; exact hv
  · simp only [setRes, he, if_false] at hq
    exact h x q hq

theorem cstep_chainInv (R : Registry) (L : Ledger) (o : COp) (h : ChainInv R L) :
    ChainInv R (cstep R L o).2 := by
  unfold cstep
  split
  · rename_i hadm
    cases o with
    | reserve r u a chain =>
      simp only [step, toOp, reserve, fresh]
      repeat' split
      all_goals first
        | exact h
        | (dsimp only; apply chainInv_write h r; exact ⟨chain, hadm, rfl⟩)
    | dispatch r =>
      simp only [step, toOp, dispatch]
      split; · exact h
      rename_i p hp
      repeat' split
      all_goals first | exact h | (dsimp only; apply chainInv_write h r; exact h r p hp)
    | commit r =>
      simp only [step, toOp, commit]
      split; · exact h
      rename_i p hp
      repeat' split
      all_goals first | exact h | (dsimp only; apply chainInv_write h r; exact h r p hp)
    | cancel r =>
      simp only [step, toOp, cancel]
      split; · exact h
      rename_i p hp
      repeat' split
      all_goals first | exact h | (dsimp only; apply chainInv_write h r; exact h r p hp)
  · exact h

theorem crun_chainInv (R : Registry) : ∀ (L : Ledger) (ops : List COp),
    ChainInv R L → ChainInv R (crun R L ops)
  | _, [], h => h
  | L, o :: os, h => crun_chainInv R _ os (cstep_chainInv R L o h)

/-- F7d combined result. Every ledger reachable by chain-driven operations from empty
satisfies `ledger_sound` under the registry's own limits, and every recorded
reservation charges exactly the bounded ancestors of an admissible chain's leaf. So
the cumulative ceiling of every bounded delegation covers every reservation made
under any of its descendants. -/
theorem chain_ledger_sound (R : Registry) (ops : List COp) :
    let L := crun R empty ops
    (Accounting L ∧
      (∀ d, (L.counters d).reserved + (L.counters d).committed ≤ (limOf R d).cumulative) ∧
      (∀ d, total L.refs L.res (reservedWeight d) + total L.refs L.res (committedWeight d)
        ≤ (limOf R d).cumulative) ∧
      LimInv (limOf R) L) ∧
    ∀ r p, L.res r = some p → ∃ chain x, Admissible R chain ∧ chain.getLast? = some x ∧
      ∀ d, d ∈ p.ids ↔ Anc R.parent d x ∧ Bounded R d := by
  intro L
  obtain ⟨ops', hrun⟩ := crun_is_run R empty ops
  refine ⟨?_, ?_⟩
  · have := ledger_sound (limOf R) ops'
    simp only [L, hrun]
    exact this
  · intro r p hp
    obtain ⟨chain, hadm, hids⟩ :=
      crun_chainInv R empty ops (by intro r p hp; simp [empty] at hp) r p hp
    have hne : chain ≠ [] := by
      intro he; subst he; exact hadm.1
    obtain ⟨x, hx⟩ : ∃ x, chain.getLast? = some x := by
      cases hc : chain.getLast? with
      | none => exact absurd (List.getLast?_eq_none_iff.mp hc) hne
      | some x => exact ⟨x, rfl⟩
    refine ⟨chain, x, hadm, hx, fun d => ?_⟩
    rw [hids]
    exact derived_iff_bounded_ancestor hadm hx d

/-! ### Concrete runs

Small registries, evaluated by the kernel. They show the theorems above are not
vacuous: admissible chains are accepted, the root is charged because the ledger derives
the charged ids from the whole chain the caller selected, and a chain with its root
cut off is refused.
-/

def wAuth (s : Spend.Spend) (depth : Nat) : Authority.Value :=
  ⟨⟨"p", []⟩, s, ⟨depth⟩, ⟨0, 1⟩, ⟨"p", 0⟩, ⟨"p", []⟩, ⟨"p", .tentative⟩⟩

def wRec (s : Spend.Spend) (depth : Nat) : Authority.Record := ⟨wAuth s depth, 0⟩

/-- Root 1 with cumulative 100, children 2 and 3 with cumulative 100 each. -/
def twoChildren : Registry where
  record := fun d =>
    if d = 1 then wRec (.bounded "usd" 100 100) 2
    else if d = 2 ∨ d = 3 then wRec (.bounded "usd" 100 100) 1
    else wRec .unbounded 0
  parent := fun d => if d = 2 ∨ d = 3 then some 1 else none

/-- The first child's 80 is accepted. -/
example : (cstep twoChildren empty (.reserve 10 "usd" 80 [1, 2])).1 = .ledger .reserved := by
  decide

/-- The second child's 80 is refused, because the shared root is charged by both. -/
example : (cstep twoChildren (cstep twoChildren empty (.reserve 10 "usd" 80 [1, 2])).2
    (.reserve 11 "usd" 80 [1, 3])).1 = .ledger .cumulativeExceeded := by
  decide

/-- The second child's 20 still fits. -/
example : (cstep twoChildren (cstep twoChildren empty (.reserve 10 "usd" 80 [1, 2])).2
    (.reserve 11 "usd" 20 [1, 3])).1 = .ledger .reserved := by
  decide

/-- Cutting the root off the chain does not help: the chain is not rooted. -/
example : (cstep twoChildren empty (.reserve 10 "usd" 80 [2])).1 = .refused := by
  decide

/-- Skipping a link is refused too: 3's parent is 1, not 2. -/
example : (cstep twoChildren empty (.reserve 10 "usd" 80 [1, 2, 3])).1 = .refused := by
  decide

/-- Unbounded root 1, bounded 2 below it, bounded 3 below 2 with a smaller limit. -/
def mixed : Registry where
  record := fun d =>
    if d = 1 then wRec .unbounded 3
    else if d = 2 then wRec (.bounded "usd" 100 100) 2
    else if d = 3 then wRec (.bounded "usd" 50 50) 1
    else wRec .unbounded 0
  parent := fun d => if d = 2 then some 1 else if d = 3 then some 2 else none

/-- The unbounded root is skipped, and the bounded middle and leaf are both charged. -/
example : derivedIds mixed [1, 2, 3] = [2, 3] := by decide

/-- The leaf's own lower limit binds before its parent's. -/
example : (cstep mixed empty (.reserve 1 "usd" 60 [1, 2, 3])).1 =
    .ledger .perActionExceeded := by
  decide

/-- An all-unbounded chain charges no counter, and the reserve is accepted. -/
example : derivedIds mixed [1] = [] := by decide

example : (cstep mixed empty (.reserve 1 "usd" 60 [1])).1 = .ledger .reserved := by
  decide

/-- Retry after cancel under the same ref and chain is accepted again. -/
example :
    let L1 := (cstep twoChildren empty (.reserve 10 "usd" 80 [1, 2])).2
    let L2 := (cstep twoChildren L1 (.cancel 10)).2
    (cstep twoChildren L2 (.reserve 10 "usd" 80 [1, 2])).1 = .ledger .reserved := by
  decide

/-- A retry under the same ref whose chain has a different bounded ancestor set
conflicts. The footprint is the bounded ancestor set, not the chain. -/
example :
    let L1 := (cstep twoChildren empty (.reserve 10 "usd" 80 [1, 2])).2
    (cstep twoChildren L1 (.reserve 10 "usd" 80 [1, 3])).1 = .ledger .conflict := by
  decide

/-- Two different admissible chains with the same bounded ancestor set have the same
footprint. Unbounded root 1 with unbounded children 4 and 5 (so both chains are
all-unbounded and charge nothing). -/
def twoLeaves : Registry where
  record := fun d =>
    if d = 1 then wRec .unbounded 2
    else if d = 4 ∨ d = 5 then wRec .unbounded 1
    else wRec .unbounded 0
  parent := fun d => if d = 4 ∨ d = 5 then some 1 else none

example : derivedIds twoLeaves [1, 4] = derivedIds twoLeaves [1, 5] := by decide

/-- A retry under the same ref through a different chain with the same (empty) bounded
ancestor set is an idempotent retry, not a conflict. -/
example :
    let L1 := (cstep twoLeaves empty (.reserve 10 "usd" 5 [1, 4])).2
    (cstep twoLeaves L1 (.reserve 10 "usd" 5 [1, 5])).1 = .ledger .idempotent := by
  decide

end APS.ChainLedger

#print axioms APS.ChainLedger.chain_eq_ancestors

#print axioms APS.ChainLedger.derived_iff_bounded_ancestor

#print axioms APS.ChainLedger.derived_nodup

#print axioms APS.ChainLedger.chain_nodup

#print axioms APS.ChainLedger.limOf_bounded

#print axioms APS.ChainLedger.bounded_downward

#print axioms APS.ChainLedger.cstep_refused

#print axioms APS.ChainLedger.chain_reserve_charges

#print axioms APS.ChainLedger.chain_shared_ancestor

#print axioms APS.ChainLedger.crun_is_run

#print axioms APS.ChainLedger.crun_chainInv

#print axioms APS.ChainLedger.chain_ledger_sound
