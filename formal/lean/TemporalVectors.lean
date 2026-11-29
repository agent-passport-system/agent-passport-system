/-
F8d executable correspondence corpus, generated from the F8 temporal model.

  lake env lean --run TemporalVectors.lean > ../../tests/v2/fixtures/lean-temporal-sequences.json

One fixed registry, two verifiers and a deterministic set of timed traces. For every
event the corpus records the event and what the model's `step` returns and leaves
behind: the result, the revocation status of every member, the outcome of every
completed session, the reservation association, every bounded counter and every
reservation. The TypeScript replay in this repository and the Python replay in
agent-passport-python (tests/cross_impl) compare after every event they
can observe.

Layers. Verification, the revocation store, the handle gate, reserve, commit and
cancel run on the SDKs' own code. The reservation association and the dispatch
admission rule are not SDK behaviour: the replays implement them in the harness, so a
match there is correspondence with the rule, not evidence that the SDKs enforce it.

Model abstractions the replays must respect:
  - verifier identity: the SDK ledger is built with one verifier, verifier 0. Every
    reserve in this corpus names verifier 0. Sessions run by verifier 1 produce handles
    that verifier 0's ledger must refuse as a context mismatch.
  - structural outcomes: the model reports any inadmissible chain as `structural` at
    index 0. The SDK reports a specific code and member. Replays compare only that the
    outcome is an invalid structural failure, never the code or the index.
  - observation times: the session keeps statuses, the evaluation time and the
    completion time. Observation times exist only in the trace. Replays check the
    order and times of the SDK's revocation queries against the trace, not against any
    session field.
  - revocation records always name the delegation they are stored under. A record that
    does not verify is realized by a broken signature.
  - sessions are well formed: windows and structure decide whether any member is
    observed, observations follow chain order and stop at the first status that is not
    active, and only revocation store events interleave with a session.

This is correspondence testing over the listed traces. It is not a refinement proof.
-/
import Lean.Data.Json
import APSFormal.Temporal

open Lean APS.Ledger APS.ChainLedger APS.Temporal

/-! ### Registry -/

structure Member where
  id : Nat
  parent : Option Nat
  spend : APS.Spend.Spend
  depth : Nat
  notBefore : Nat
  notAfter : Nat

/-- Times are milliseconds after 2026-07-18T00:00:00.000Z, so 36000000 is 10:00.
Member 4 expires exactly at 10:21 (37260000). Member 5 becomes valid at 00:00:01. -/
def members : List Member := [
  ⟨1, none, .unbounded, 4, 0, 100000000⟩,
  ⟨2, some 1, .bounded "usd" 60 100, 3, 0, 90000000⟩,
  ⟨3, some 2, .bounded "usd" 40 70, 2, 0, 80000000⟩,
  ⟨4, some 2, .bounded "usd" 40 50, 2, 0, 37260000⟩,
  ⟨5, some 3, .bounded "usd" 30 40, 1, 1000, 80000000⟩]

def find (d : Nat) : Option Member := members.find? (·.id == d)

def vAuth (m : Member) : APS.Authority.Value :=
  ⟨⟨"p", []⟩, m.spend, ⟨m.depth⟩, ⟨m.notBefore, m.notAfter⟩, ⟨"p", 0⟩, ⟨"p", []⟩,
    ⟨"p", .tentative⟩⟩

def reg : Registry where
  record := fun d => match find d with
    | some m => ⟨vAuth m, 0⟩
    | none => ⟨⟨⟨"p", []⟩, .unbounded, ⟨0⟩, ⟨0, 0⟩, ⟨"p", 0⟩, ⟨"p", []⟩, ⟨"p", .tentative⟩⟩, 0⟩
  parent := fun d => (find d).bind (·.parent)

/-- Admissible chains, then inadmissible ones (no root, a skipped link). -/
def chains : List (List Nat) :=
  [[1, 2, 3], [1, 2, 4], [1, 2, 3, 5], [1, 2], [1], [2, 3], [1, 3]]

def refs : List Nat := [1, 2, 3]
def amounts : List Nat := [10, 20, 30, 40, 41]

/-! ### Building traces by stepping the model -/

/-- A trace under construction: the events so far and the model state after them. -/
structure Build where
  cfg : Config
  σ : St
  evs : Array TEv
  t : Time
  nextSid : Nat

/-- F7's counters are functions that call the previous counters twice, so evaluating a
long trace directly takes exponential time. After every step the generator replaces the
counter function with a table over the registry's members, which is extensionally equal:
only member ids are ever charged, and every other id keeps its initial zero counter. -/
@[noinline] def tableFn {α : Type} (tbl : List (Nat × α)) (dflt : α) : Nat → α :=
  fun d => (tbl.lookup d).getD dflt

/-- F7's counters, and the closures the model builds for sessions, reservations and the
store, call earlier layers more than once, so evaluating a long trace directly takes
exponential time. After every step the generator replaces each of them with a table over
the ids this corpus can use: members, refs and session ids below 400. The result is
extensionally equal on those ids, and no event in the corpus names any other id. Each
table is passed as an argument, so it is evaluated once rather than inside the closure. -/
def sids : List Nat := List.range 400

def norm (σ : St) : St :=
  let ms := members.map (·.id)
  { σ with
    store := ⟨tableFn (ms.map fun d => (d, σ.store.tracked d)) false,
              tableFn (ms.map fun d => (d, σ.store.record d)) none⟩
    sess := tableFn (sids.map fun s => (s, σ.sess s)) none
    L := { σ.L with
      counters := tableFn (ms.map fun d => (d, σ.L.counters d)) ⟨0, 0⟩
      res := tableFn (refs.map fun r => (r, σ.L.res r)) none }
    assoc := tableFn (refs.map fun r => (r, σ.assoc r)) none }

def stepN (cfg : Config) (σ : St) (x : TEv) : Res × St :=
  let (r, σ') := step reg cfg σ x
  (r, norm σ')

def Build.push (b : Build) (ev : Ev) : Build :=
  let x : TEv := ⟨b.t, ev⟩
  { b with σ := (stepN b.cfg b.σ x).2, evs := b.evs.push x }

def Build.at (b : Build) (t : Time) : Build := { b with t := max b.t t }

def recordFor (d : Nat) (signed : Bool) (t : Time) : RevRecord := ⟨d, t, signed⟩

/-- A well formed session over `ids` by verifier `w`. `inject` lists store events to place
just before the observation of member `i`, at the same time or one millisecond later. -/
def session (b : Build) (w : Vid) (ids : List Id) (inject : List (Nat × Ev))
    (gap : Nat) : Build × Sid :=
  let s := b.nextSid
  let b := { b with nextSid := s + 1 }.push (.begin s w ids)
  let e := b.t
  if expectsObs reg ids e then
    let rec obs (b : Build) : Nat → List Id → Build
      | _, [] => b
      | i, d :: ds =>
        let b := (inject.filter (·.1 == i)).foldl (fun b p => (b.at (b.t + gap)).push p.2) b
        let st := b.σ.store.status d
        let b := (b.at (b.t + gap)).push (.observe s i)
        if st = .active then obs b (i + 1) ds else b
    let b := obs b 0 ids
    ((b.at (b.t + gap)).push (.complete s), s)
  else (b.push (.complete s), s)

def start (cfg : Config) (t : Time) : Build := ⟨cfg, St.init, #[], t, 1⟩

def trackAll (b : Build) : Build := members.foldl (fun b m => b.push (.track m.id)) b

/-! ### Boundary traces -/

def noLim : Config := ⟨none, none⟩
def t10 : Time := 36000000

/-- Each boundary trace, built by stepping the model. -/
def boundary : List Build :=
  let base := fun cfg => trackAll (start cfg t10)
  [
    -- Zero session age: revocation accepted between the root's and the child's
    -- observation, dispatch at completion with maximum session age 0.
    (let b := base ⟨none, some 0⟩
     let (b, h) := session b 0 [1, 2, 3] [] 0
     let b := b.push (.reserve h 0 1 "usd" 20)
     let b := b.at (t10 + 60000)
     let (b, s) := session b 0 [1, 2, 3] [(1, .accept 1 (recordFor 1 true (t10 + 60001)))] 1
     b.push (.dispatch 1 s)),
    -- The 10:01 / 10:20 / 10:21 gap, with no session age and with 60 s.
    (let b := base noLim
     let (b, h) := session b 0 [1, 2, 3] [] 0
     let b := b.push (.reserve h 0 1 "usd" 20)
     let (b, s) := session (b.at (t10 + 60000)) 0 [1, 2, 3] [] 0
     let b := (b.at 37200000).push (.accept 1 (recordFor 1 true 37200000))
     (b.at 37260000).push (.dispatch 1 s)),
    (let b := base ⟨none, some 60000⟩
     let (b, h) := session b 0 [1, 2, 3] [] 0
     let b := b.push (.reserve h 0 1 "usd" 20)
     let (b, s) := session (b.at (t10 + 60000)) 0 [1, 2, 3] [] 0
     let b := (b.at 37200000).push (.accept 1 (recordFor 1 true 37200000))
     (b.at 37260000).push (.dispatch 1 s)),
    -- Equal timestamps, two orders: the revocation accepted at the same instant just
    -- before, or just after, the observation of the root.
    (let b := base noLim
     let (b, _) := session b 0 [1, 2] [(0, .accept 1 (recordFor 1 true t10))] 0
     b),
    (let b := base noLim
     let (b, _) := session b 0 [1, 2] [(1, .accept 1 (recordFor 1 true t10))] 0
     b),
    -- Exact expiry of member 4 at 37260000: a session one millisecond before is valid,
    -- reserve one millisecond before expiry passes, reserve at exactly the expiry is
    -- stale, a session at expiry fails EXPIRED.
    (let b := base noLim
     let (b, h) := session (b.at 37259999) 0 [1, 2, 4] [] 0
     let b := b.push (.reserve h 0 2 "usd" 10)
     let b := (b.at 37260000).push (.reserve h 0 1 "usd" 10)
     let (b, _) := session b 0 [1, 2, 4] [] 0
     b),
    -- Exact maximum age: 60000 ms after completion passes, 60001 is stale.
    (let b := base ⟨some 60000, none⟩
     let (b, h) := session b 0 [1, 2, 3] [] 0
     let b := (b.at (t10 + 60000)).push (.reserve h 0 1 "usd" 10)
     (b.at (t10 + 60001)).push (.reserve h 0 2 "usd" 10)),
    -- Zero maximum age: the same instant passes, one millisecond later is stale.
    (let b := base ⟨some 0, none⟩
     let (b, h) := session b 0 [1, 2, 3] [] 0
     let b := b.push (.reserve h 0 1 "usd" 10)
     (b.at (t10 + 1)).push (.reserve h 0 2 "usd" 10)),
    -- Cancel then reserve through another chain with the same footprint is not possible
    -- with bounded members, so the same chain is used: the association moves to the
    -- latest charging reserve.
    (let b := base noLim
     let (b, h) := session b 0 [1, 2, 3] [] 0
     let b := b.push (.reserve h 0 1 "usd" 20)
     let b := b.push (.cancel 1)
     let (b, h2) := session (b.at (t10 + 1000)) 0 [1, 2, 3] [] 0
     let b := b.push (.reserve h2 0 1 "usd" 20)
     -- h2 began before the reserve that now charges ref 1: refused. A fresh session
     -- after it is admitted.
     let b := b.push (.dispatch 1 h2)
     let (b, s3) := session b 0 [1, 2, 3] [] 0
     b.push (.dispatch 1 s3)),
    -- Each dispatch check alone. A valid session by verifier 1 over the same chain is
    -- refused on the verifier only. A valid session by verifier 0 over another chain is
    -- refused on the chain only. A session that completes at 37259999 over a chain whose
    -- window ends at 37260000 is refused at 37260000 on the window end only. The window
    -- start check is implied by the others: a valid session was evaluated at or after
    -- every member's start, and dispatch is no earlier than its completion.
    (let b := base noLim
     let (b, h) := session b 0 [1, 2, 3] [] 0
     let b := b.push (.reserve h 0 1 "usd" 20)
     let (b, s1) := session b 1 [1, 2, 3] [] 0
     let b := b.push (.dispatch 1 s1)
     let (b, s2) := session b 0 [1, 2] [] 0
     let b := b.push (.dispatch 1 s2)
     let (b, s3) := session b 0 [1, 2, 3] [] 0
     b.push (.dispatch 1 s3)),
    (let b := base noLim
     let (b, h) := session (b.at 37259999) 0 [1, 2, 4] [] 0
     let b := b.push (.reserve h 0 1 "usd" 10)
     let (b, s) := session b 0 [1, 2, 4] [] 0
     (b.at 37260000).push (.dispatch 1 s)),
    -- Idempotent dispatch after revocation, then commit after revocation.
    (let b := base noLim
     let (b, h) := session b 0 [1, 2, 3] [] 0
     let b := b.push (.reserve h 0 1 "usd" 20)
     let (b, s) := session b 0 [1, 2, 3] [] 0
     let b := b.push (.dispatch 1 s)
     let b := (b.at 37200000).push (.accept 1 (recordFor 1 true 37200000))
     let b := (b.at 37260000).push (.dispatch 1 s)
     b.push (.commit 1)),
    -- A handle from verifier 1 is refused by verifier 0's ledger, and an unknown root:
    -- a record that does not verify, an earlier handle that still reserves, and a fresh
    -- session that stops with REVOCATION_UNKNOWN.
    (let b := base noLim
     let (b, h1) := session b 1 [1, 2, 3] [] 0
     let b := b.push (.reserve h1 0 1 "usd" 10)
     let (b, h) := session b 0 [1, 2, 3] [] 0
     let b := (b.at 37200000).push (.accept 1 (recordFor 1 false 37200000))
     let b := (b.at 37260000).push (.reserve h 0 2 "usd" 10)
     let (b, _) := session b 0 [1, 2, 3] [] 0
     b),
    -- Windows: member 5 is not yet valid before 00:00:01, an untracked member is
    -- unknown, and inadmissible chains fail structurally.
    (let b := (start noLim 500).push (.track 1) |>.push (.track 2) |>.push (.track 3)
     let (b, _) := session b 0 [1, 2, 3, 5] [] 0
     let (b, _) := session (b.at 2000) 0 [1, 2, 3, 5] [] 0
     let (b, _) := session b 0 [2, 3] [] 0
     let (b, _) := session b 0 [1, 3] [] 0
     b)
  ]

/-! ### Generated traces -/

def lcg (s : Nat) : Nat := (s * 1103515245 + 12345) % 2147483648
def pick {α} (xs : List α) (s : Nat) (d : α) : α := xs.getD (s % xs.length) d
def gaps : List Nat := [0, 0, 0, 1, 1000, 30000, 60000, 600000]
def cfgs : List Config := [⟨none, none⟩, ⟨some 60000, none⟩, ⟨none, some 60000⟩, ⟨some 0, some 0⟩]

/-- One random action appended to a trace. `good` holds sessions that completed valid,
`bad` the others. Returns the new build, both lists and the next seed. -/
def genAction (b : Build) (good bad : List Sid) (s : Nat) : Build × List Sid × List Sid × Nat :=
  let s1 := lcg s
  let k := (s1 / 7) % 12
  let s2 := lcg s1
  let b := b.at (b.t + pick gaps (s2 / 11) 0)
  let s3 := lcg s2
  let s4 := lcg s3
  let r := pick refs (s3 / 13) 1
  let h := if (s4 / 61) % 5 == 0 then pick (0 :: bad) (s4 / 17) 0 else pick good (s4 / 17) 0
  if k < 4 then
    let ch := pick (chains ++ [[1, 2, 3], [1, 2, 3, 5], [1, 2, 4]]) (s3 / 19) [1]
    let w := if (s4 / 23) % 6 == 0 then 1 else 0
    let target := pick [1, 2, 3, 4] (s4 / 37) 1
    let inj := if (s4 / 29) % 4 == 0
      then [((s4 / 31) % 3, Ev.accept target (recordFor target ((s4 / 41) % 4 != 0) b.t))]
      else []
    let (b, sid) := session b w ch inj ((s4 / 43) % 2)
    let ok : Bool := match b.σ.sess sid with
      | some ses => decide (ses.outcome = SOut.ok .valid) && decide (ses.verifier = 0)
      | none => false
    if ok = true then (b, sid :: good, bad, s4) else (b, good, sid :: bad, s4)
  else if k < 7 then
    (b.push (.reserve h 0 r "usd" (pick amounts (s4 / 47) 10)), good, bad, s4)
  else if k < 9 then
    -- Mostly a fresh session over the chain recorded for the ref, by its verifier, so
    -- generated traces also reach admitted dispatches.
    match b.σ.assoc r with
    | some a =>
      if (s4 / 67) % 4 != 0 then
        let (b, sid) := session b a.verifier a.chain [] 0
        (b.push (.dispatch r sid), good, bad, s4)
      else (b.push (.dispatch r h), good, bad, s4)
    | none => (b.push (.dispatch r h), good, bad, s4)
  else if k < 10 then (b.push (.commit r), good, bad, s4)
  else if k < 11 then (b.push (.cancel r), good, bad, s4)
  else
    let d := pick [1, 2, 3, 4, 5] (s4 / 53) 1
    (b.push (.accept d (recordFor d ((s4 / 59) % 4 != 0) b.t)), good, bad, s4)

def genTrace (s : Nat) : Build × Nat :=
  let cfg := pick cfgs (s / 3) noLim
  let b := trackAll (start cfg t10)
  let rec go : Nat → Build → List Sid → List Sid → Nat → Build × Nat
    | 0, b, _, _, s => (b, s)
    | n + 1, b, g, bd, s => let (b, g, bd, s) := genAction b g bd s; go n b g bd s
  go 16 b [] [] (lcg s)

def generated : List Build :=
  let rec build : Nat → Nat → List Build
    | 0, _ => []
    | n + 1, s => let (b, s') := genTrace s; b :: build n s'
  build 120 20261129

/-! ### JSON -/

def statusName : APS.Revocation.Status → String
  | .active => "active" | .revoked => "revoked" | .unknown => "unknown"

def rcodeName : APS.Revocation.Code → String
  | .structural => "STRUCTURAL" | .notYetValid => "NOT_YET_VALID" | .expired => "EXPIRED"
  | .revoked => "REVOKED" | .revocationUnknown => "REVOCATION_UNKNOWN"

def outcomeJson : SOut → Json
  | .malformed => Json.mkObj [("state", "malformed")]
  | .ok .valid => Json.mkObj [("state", "valid")]
  | .ok (.invalid c i) => Json.mkObj [("state", "invalid"), ("code", toJson (rcodeName c)), ("index", toJson i)]
  | .ok (.indeterminate c i) => Json.mkObj [("state", "indeterminate"), ("code", toJson (rcodeName c)), ("index", toJson i)]

def codeName : Code → String
  | .reserved => "RESERVED" | .idempotent => "IDEMPOTENT" | .conflict => "CONFLICT"
  | .unitMismatch => "UNIT_MISMATCH" | .perActionExceeded => "PER_ACTION_EXCEEDED"
  | .cumulativeExceeded => "CUMULATIVE_EXCEEDED" | .notFound => "NOT_FOUND"
  | .invalidState => "INVALID_STATE" | .dispatched => "DISPATCHED"
  | .committed => "COMMITTED" | .cancelled => "CANCELLED"

def resName : Res → String
  | .none => "NONE"
  | .refused .unverified => "AUTHORITY_UNVERIFIED"
  | .refused .contextMismatch => "AUTHORITY_CONTEXT_MISMATCH"
  | .refused .stale => "AUTHORITY_STALE"
  | .refused .authority => "DISPATCH_REFUSED"
  | .ledger .refused => "REFUSED"
  | .ledger (.ledger c) => codeName c

def stateName : APS.Ledger.State → String
  | .reserved => "reserved" | .dispatched => "dispatched"
  | .committed => "committed" | .cancelled => "cancelled"

def evJson : Ev → Json
  | .track d => Json.mkObj [("kind", "track"), ("delegation", toJson d)]
  | .accept d rc => Json.mkObj [("kind", "accept"), ("delegation", toJson d),
      ("revoked_at", toJson rc.revokedAt), ("signed", toJson rc.signed)]
  | .begin s w ids => Json.mkObj [("kind", "begin"), ("session", toJson s), ("verifier", toJson w),
      ("chain", toJson ids)]
  | .observe s i => Json.mkObj [("kind", "observe"), ("session", toJson s), ("member", toJson i)]
  | .complete s => Json.mkObj [("kind", "complete"), ("session", toJson s)]
  | .reserve h w r u a => Json.mkObj [("kind", "reserve"), ("handle", toJson h), ("verifier", toJson w),
      ("ref", toJson r), ("unit", toJson u), ("amount", toJson a)]
  | .dispatch r s => Json.mkObj [("kind", "dispatch"), ("ref", toJson r), ("session", toJson s)]
  | .commit r => Json.mkObj [("kind", "commit"), ("ref", toJson r)]
  | .cancel r => Json.mkObj [("kind", "cancel"), ("ref", toJson r)]

def stateJson (σ : St) (sids : List Sid) : Json :=
  Json.mkObj [
    ("status", Json.mkObj (members.map fun m => (toString m.id, toJson (statusName (σ.store.status m.id))))),
    ("sessions", Json.mkObj (sids.filterMap fun s => match σ.sess s with
      | some ses => if ses.phase = .completed then some (toString s, outcomeJson ses.outcome) else none
      | none => none)),
    ("assoc", Json.mkObj (refs.map fun r => (toString r, match σ.assoc r with
      | none => Json.null
      | some a => Json.mkObj [("chain", toJson a.chain), ("pos", toJson a.pos), ("verifier", toJson a.verifier)]))),
    ("counters", Json.mkObj (members.filter (fun m => isBounded m.spend) |>.map fun m =>
      (toString m.id, toJson [(σ.L.counters m.id).reserved, (σ.L.counters m.id).committed]))),
    ("reservations", Json.mkObj (refs.map fun r => (toString r, match σ.L.res r with
      | none => Json.null
      | some p => Json.mkObj [("state", toJson (stateName p.state)), ("unit", toJson p.unit),
          ("amount", toJson p.amount), ("ids", toJson p.ids)])))]

def cfgJson (c : Config) : Json :=
  Json.mkObj [("max_age_ms", toJson c.maxAge), ("max_session_age_ms", toJson c.maxSessionAge)]

def traceJson (b : Build) : Json :=
  let sids := (List.range b.nextSid)
  let rec go : St → List TEv → List Json
    | _, [] => []
    | σ, x :: xs =>
      let (res, σ') := stepN b.cfg σ x
      Json.mkObj [("at", toJson x.time), ("do", evJson x.ev), ("expect", toJson (resName res)),
        ("state", stateJson σ' sids)] :: go σ' xs
  Json.mkObj [("config", cfgJson b.cfg), ("events", Json.arr (go St.init b.evs.toList).toArray)]

def memberJson (m : Member) : Json :=
  Json.mkObj [("id", toJson m.id), ("parent", toJson m.parent), ("depth", toJson m.depth),
    ("not_before_ms", toJson m.notBefore), ("not_after_ms", toJson m.notAfter),
    ("spend", match m.spend with
      | .unbounded => Json.mkObj [("mode", "unbounded")]
      | .bounded u p c => Json.mkObj [("mode", "bounded"), ("unit", toJson u),
          ("per_action", toJson p), ("cumulative", toJson c)])]

def main : IO Unit := do
  let out := Json.mkObj [
    ("comment", "Generated by formal/lean/TemporalVectors.lean from the F8 model. Do not edit."),
    ("epoch", "2026-07-18T00:00:00.000Z"),
    ("registry", Json.arr (members.map memberJson).toArray),
    ("boundary", Json.arr (boundary.map traceJson).toArray),
    ("generated", Json.arr (generated.map traceJson).toArray)]
  IO.println out.compress
