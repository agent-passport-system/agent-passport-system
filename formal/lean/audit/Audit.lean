/-
  Environment audit for the APS Lean model. Run as

      lake env lean --run audit/Audit.lean audit/expected-inventory.txt

  after `lake build`. It imports the compiled `APSFormal` library, lists every declaration
  of every `APSFormal.*` module from the environment (not from source text and not from
  hand-kept `#print axioms` commands), and reports:

    * every declared axiom, opaque constant, unsafe or partial definition, and every
      `implemented_by` or `extern` attribute, in any APSFormal module;
    * for EVERY theorem and definition, the axioms it depends on (Lean.collectAxioms),
      flagging `sorryAx`, `Lean.ofReduceBool` and anything outside the whitelist;
    * for every theorem named in the expected inventory, an explicit result line.

  Output is line oriented, one record per line, ending with an AUDIT-END line. The
  exit code is a bitmask: 1 = something was checked and carries a forbidden construct or
  dependency, 2 = something could not be checked (missing declaration, unreadable
  inventory), 0 = clean. A run that dies before AUDIT-END is a failure for the caller.
  Witness evaluation is a separate step (audit/witnesses.py). This file never evaluates one.
-/
import Lean
import APSFormal
open Lean

def whitelist : List Name := [`propext, `Quot.sound, `Classical.choice]

def kindOf : ConstantInfo → String
  | .axiomInfo _ => "axiom"
  | .defnInfo _ => "def"
  | .thmInfo _ => "theorem"
  | .opaqueInfo _ => "opaque"
  | .quotInfo _ => "quot"
  | .inductInfo _ => "inductive"
  | .ctorInfo _ => "constructor"
  | .recInfo _ => "recursor"

/-- Compiler-generated auxiliary declarations (`f._cstage1`, `f._unsafe_rec`, `f._closed_3`,
`List.elem._at.g._spec_1`, ...) are `unsafe` or `partial` by construction, and some are unsafe
axiom stubs. A declaration is treated as one only if its name has such a component AND the
declaration itself is unsafe or partial. A safe axiom or opaque constant is never exempt,
whatever its name. A user-written `unsafe` or `axiom` is also caught by the source-token
scan (audit/source_scan.py), which does not use this rule. -/
def isAuxComp (s : String) : Bool :=
  ["_cstage1", "_cstage2", "_unsafe_rec", "_boxed", "_rarg", "_redArg"].contains s ||
  ["_closed_", "_lambda_", "_spec_", "_elambda_"].any (s.startsWith ·)

def hasAuxComp : Name → Bool
  | .anonymous => false
  | .num p _ => hasAuxComp p
  | .str p s => isAuxComp s || hasAuxComp p

def isCompilerAux (n : Name) (ci : ConstantInfo) : Bool :=
  (ci.isUnsafe || ci.isPartial) && hasAuxComp n

def axiomsOf (env : Environment) (n : Name) : IO (Except String (Array Name)) := do
  try
    let (r, _) ← (Lean.collectAxioms n : CoreM (Array Name)).toIO
      { fileName := "<audit>", fileMap := default } { env := env }
    return .ok r
  catch e => return .error (toString e)

def fmt (xs : Array Name) : String :=
  "[" ++ ", ".intercalate ((xs.map toString).qsort (· < ·)).toList ++ "]"

def main (args : List String) : IO UInt32 := do
  let mut rc : UInt32 := 0
  let some invPath := args.head? | do
    IO.println "AUDIT-ERROR no inventory path given"
    IO.println "AUDIT-END theorems_expected=0 theorems_ok=0 forbidden=0 unchecked=1"
    return 2
  initSearchPath (← findSysroot)
  let env ← importModules #[{module := `APSFormal}] {} 0
  -- Expected theorems from the inventory file.
  let invText ← match ← (IO.FS.readFile invPath).toBaseIO with
    | .ok t => pure t
    | .error e =>
      IO.println s!"AUDIT-ERROR cannot read inventory {invPath}: {e}"
      IO.println "AUDIT-END theorems_expected=0 theorems_ok=0 forbidden=0 unchecked=1"
      return (2 : UInt32)
  let expected : List Name := invText.splitOn "\n" |>.filterMap fun l =>
    match l.trim.splitOn " " with
    | ["theorem", n] => some n.toName
    | _ => none
  IO.println s!"INVENTORY file={invPath} theorems={expected.length}"
  -- Listing mechanism: per-module constNames of every APSFormal module.
  let mut decls : Array (Name × Name) := #[]  -- (declaration, module)
  let mut mods : Array Name := #[]
  for i in [0:env.header.moduleNames.size] do
    let m := env.header.moduleNames[i]!
    if m.getRoot == `APSFormal then
      mods := mods.push m
      for n in env.header.moduleData[i]!.constNames do
        decls := decls.push (n, m)
  IO.println s!"MODULES count={mods.size} {fmt mods}"
  IO.println s!"DECLARATIONS count={decls.size}"
  let mut auxSkipped := 0
  let mut forbidden := 0
  let mut dependent := 0
  let mut unchecked := 0
  -- Forbidden constructs and forbidden dependencies over EVERY declaration.
  for (n, m) in decls do
    let some ci := env.find? n | continue
    let k := kindOf ci
    if isCompilerAux n ci then
      auxSkipped := auxSkipped + 1
      continue
    if k == "axiom" || k == "opaque" then
      IO.println s!"FORBIDDEN-CONSTRUCT {k} {n} in {m}"; forbidden := forbidden + 1
    if ci.isUnsafe then
      IO.println s!"FORBIDDEN-CONSTRUCT unsafe {n} in {m}"; forbidden := forbidden + 1
    if ci.isPartial then
      IO.println s!"FORBIDDEN-CONSTRUCT partial {n} in {m}"; forbidden := forbidden + 1
    if (Lean.Compiler.getImplementedBy? env n).isSome then
      IO.println s!"FORBIDDEN-CONSTRUCT implemented_by {n} in {m}"; forbidden := forbidden + 1
    if Lean.isExtern env n then
      IO.println s!"FORBIDDEN-CONSTRUCT extern {n} in {m}"; forbidden := forbidden + 1
    if k == "theorem" || k == "def" || k == "axiom" || k == "opaque" then
      match ← axiomsOf env n with
      | .ok ax =>
        let bad := ax.filter (fun a => !whitelist.contains a)
        if bad.size > 0 then
          IO.println s!"FORBIDDEN-DEPENDENCY {n} in {m} axioms={fmt ax} bad={fmt bad}"
          dependent := dependent + 1
      | .error e =>
        IO.println s!"UNCHECKED {n} in {m} reason=collectAxioms failed: {e}"; unchecked := unchecked + 1
  IO.println s!"COMPILER-AUX-SKIPPED count={auxSkipped} (unsafe or partial decls with a compiler-aux name component; skipped from construct and dependency checks)"
  -- Per-expected-theorem results.
  let mut ok := 0
  for n in expected do
    match env.find? n with
    | none =>
      IO.println s!"THEOREM {n} UNCHECKED not found in environment"; unchecked := unchecked + 1
    | some ci =>
      match env.getModuleIdxFor? n with
      | none => IO.println s!"THEOREM {n} UNCHECKED not from an imported module"; unchecked := unchecked + 1
      | some idx =>
        let m := env.header.moduleNames[idx.toNat]!
        if m.getRoot != `APSFormal then
          IO.println s!"THEOREM {n} UNCHECKED declared outside APSFormal ({m})"; unchecked := unchecked + 1
        else if kindOf ci != "theorem" then
          IO.println s!"THEOREM {n} UNCHECKED declared as {kindOf ci}, not a theorem"; unchecked := unchecked + 1
        else
          match ← axiomsOf env n with
          | .error e => IO.println s!"THEOREM {n} UNCHECKED collectAxioms failed: {e}"; unchecked := unchecked + 1
          | .ok ax =>
            let bad := ax.filter (fun a => !whitelist.contains a)
            if bad.size > 0 then
              IO.println s!"THEOREM {n} FORBIDDEN module={m} axioms={fmt ax} bad={fmt bad}"
              forbidden := forbidden + 1
            else
              IO.println s!"THEOREM {n} OK module={m} axioms={fmt ax}"; ok := ok + 1
  if forbidden + dependent > 0 then rc := rc ||| 1
  if unchecked > 0 then rc := rc ||| 2
  IO.println s!"AUDIT-END theorems_expected={expected.length} theorems_ok={ok} forbidden_constructs_or_theorems={forbidden} forbidden_dependency_decls={dependent} unchecked={unchecked} rc={rc}"
  return rc
