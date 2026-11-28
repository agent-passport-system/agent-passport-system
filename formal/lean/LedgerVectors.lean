/-
F7 executable correspondence corpus, generated from the Lean model.

  lake env lean --run LedgerVectors.lean > ../../tests/v2/fixtures/lean-ledger-sequences.json

One fixed registry and a deterministic set of operation sequences. For every step the
corpus records the operation and what the model's `cstep` returns and leaves behind:
the result code, the reserved and committed counters of every delegation, and every
reservation's state, unit, amount and charged ids. A TypeScript test replays each
sequence against the SDK ledger and compares after every step.

This is correspondence testing over the sequences listed here. It is not a refinement
proof. `refused` is the model's answer for an inadmissible chain (no root, a skipped
link, a repeated id). The SDK reports those as CONFLICT, and the test maps them.
-/
import Lean.Data.Json
import APSFormal.ChainLedger

open Lean APS.Ledger APS.ChainLedger

def vAuth (s : APS.Spend.Spend) (depth : Nat) : APS.Authority.Value :=
  ⟨⟨"p", []⟩, s, ⟨depth⟩, ⟨0, 1⟩, ⟨"p", 0⟩, ⟨"p", []⟩, ⟨"p", .tentative⟩⟩

structure Member where
  id : Nat
  parent : Option Nat
  spend : APS.Spend.Spend
  depth : Nat

/-- Unbounded root 1. Bounded 2 below it. Bounded 3 and 4 below 2. Bounded 5 below 3.
Bounded 6 in another unit below 1. -/
def members : List Member := [
  ⟨1, none, .unbounded, 4⟩,
  ⟨2, some 1, .bounded "usd" 60 100, 3⟩,
  ⟨3, some 2, .bounded "usd" 40 70, 2⟩,
  ⟨4, some 2, .bounded "usd" 40 50, 2⟩,
  ⟨5, some 3, .bounded "usd" 30 40, 1⟩,
  ⟨6, some 1, .bounded "eur" 10 10, 3⟩]

def find (d : Nat) : Option Member := members.find? (·.id == d)

def reg : Registry where
  record := fun d => match find d with
    | some m => ⟨vAuth m.spend m.depth, 0⟩
    | none => ⟨vAuth .unbounded 0, 0⟩
  parent := fun d => (find d).bind (·.parent)

/-- Admissible chains, then inadmissible ones (no root, skipped link, repeated id). -/
def chains : List (List Nat) :=
  [[1, 2, 3], [1, 2, 4], [1, 2, 3, 5], [1, 2], [1, 2, 3, 5], [1, 2, 4], [1, 2, 3],
   [1], [1, 6], [2, 3], [1, 3], [1, 2, 2]]

-- Every per_action limit and the amount one above it, so each boundary is exercised.
def amounts : List Nat := [10, 11, 20, 30, 31, 40, 41, 45, 60, 61, 70]
def units : List String := ["usd", "usd", "usd", "usd", "usd", "usd", "usd", "eur"]
def refs : List Nat := [1, 2, 3, 4, 5]

/-- A small linear congruential generator, so the corpus is the same on every run. -/
def lcg (s : Nat) : Nat := (s * 1103515245 + 12345) % 2147483648

def pick {α} (xs : List α) (s : Nat) (d : α) : α := xs.getD (s % xs.length) d

def genOp (s : Nat) : COp × Nat :=
  let s1 := lcg s
  let k := (s1 / 7) % 10
  let s2 := lcg s1
  let r := pick refs (s2 / 11) 1
  if k < 6 then
    let s3 := lcg s2
    let s4 := lcg s3
    let s5 := lcg s4
    (.reserve r (pick units (s3 / 13) "usd") (pick amounts (s4 / 17) 10)
      (pick chains (s5 / 19) [1]), s5)
  else if k < 7 then (.dispatch r, s2)
  else if k < 9 then (.commit r, s2)
  else (.cancel r, s2)

def genSeq : Nat → Nat → List COp × Nat
  | 0, s => ([], s)
  | n + 1, s =>
    let (o, s') := genOp s
    let (os, s'') := genSeq n s'
    (o :: os, s'')

def codeName : Code → String
  | .reserved => "RESERVED" | .idempotent => "IDEMPOTENT" | .conflict => "CONFLICT"
  | .unitMismatch => "UNIT_MISMATCH" | .perActionExceeded => "PER_ACTION_EXCEEDED"
  | .cumulativeExceeded => "CUMULATIVE_EXCEEDED" | .notFound => "NOT_FOUND"
  | .invalidState => "INVALID_STATE" | .dispatched => "DISPATCHED"
  | .committed => "COMMITTED" | .cancelled => "CANCELLED"

def ccodeName : CCode → String
  | .refused => "REFUSED"
  | .ledger c => codeName c

def stateName : APS.Ledger.State → String
  | .reserved => "reserved" | .dispatched => "dispatched"
  | .committed => "committed" | .cancelled => "cancelled"

def opJson : COp → Json
  | .reserve r u a c => Json.mkObj [("op", "reserve"), ("ref", toJson r), ("unit", toJson u),
      ("amount", toJson a), ("chain", toJson c)]
  | .dispatch r => Json.mkObj [("op", "dispatch"), ("ref", toJson r)]
  | .commit r => Json.mkObj [("op", "commit"), ("ref", toJson r)]
  | .cancel r => Json.mkObj [("op", "cancel"), ("ref", toJson r)]

def stateJson (L : Ledger) : Json :=
  Json.mkObj [
    ("counters", Json.mkObj (members.filter (fun m => isBounded m.spend) |>.map fun m =>
      (toString m.id, toJson [(L.counters m.id).reserved, (L.counters m.id).committed]))),
    ("reservations", Json.mkObj (refs.map fun r => (toString r, match L.res r with
      | none => Json.null
      | some p => Json.mkObj [("state", toJson (stateName p.state)), ("unit", toJson p.unit),
          ("amount", toJson p.amount), ("ids", toJson p.ids)])))]

def runSeq (ops : List COp) : Json :=
  let rec go : Ledger → List COp → List Json
    | _, [] => []
    | L, o :: os =>
      let (c, L') := cstep reg L o
      Json.mkObj [("do", opJson o), ("expect", toJson (ccodeName c)), ("state", stateJson L')]
        :: go L' os
  Json.arr (go empty ops).toArray

def memberJson (m : Member) : Json :=
  Json.mkObj [("id", toJson m.id), ("parent", toJson m.parent), ("depth", toJson m.depth),
    ("spend", match m.spend with
      | .unbounded => Json.mkObj [("mode", "unbounded")]
      | .bounded u p c => Json.mkObj [("mode", "bounded"), ("unit", toJson u),
          ("per_action", toJson p), ("cumulative", toJson c)])]

/-- The root-first chain to a member, through its parents. -/
def chainTo : Nat → Nat → List Nat
  | 0, _ => []
  | fuel + 1, d => match (find d).bind (·.parent) with
    | none => [d]
    | some p => chainTo fuel p ++ [d]

/-- Explicit boundary sequences for every bounded member, along the chain to it, so each
check is reached rather than left to chance: exactly per_action, per_action plus one,
filling to exactly the cumulative limit, one more, then a cancel that frees capacity
and a reserve of one that now fits. -/
def boundarySeqs : List (List COp) :=
  members.filterMap fun m => match m.spend with
    | .unbounded => none
    | .bounded u p c =>
      let ch := chainTo 8 m.id
      let fill := c - p
      some [
        .reserve 1 u p ch,
        .reserve 2 u (p + 1) ch,
        .reserve 3 u fill ch,
        .reserve 4 u 1 ch,
        .cancel 3,
        .reserve 5 u 1 ch,
        .dispatch 1, .commit 1, .reserve 4 u 1 ch]

def sequences : List (List COp) :=
  let rec build : Nat → Nat → List (List COp)
    | 0, _ => []
    | n + 1, s => let (ops, s') := genSeq 12 s; ops :: build n s'
  boundarySeqs ++ build 300 20261128

def main : IO Unit := do
  let out := Json.mkObj [
    ("comment", "Generated by formal/lean/LedgerVectors.lean from the F7 model. Do not edit."),
    ("registry", Json.arr (members.map memberJson).toArray),
    ("sequences", Json.arr (sequences.map runSeq).toArray)]
  IO.println out.compress
