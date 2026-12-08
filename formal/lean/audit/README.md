# Formal evidence check

`bash audit/check.sh [report]`, run from `formal/lean`. Five stages, none skips another:

1. **build**: `rm -rf .lake/build; lake build`. A nonzero exit, `declaration uses 'sorry'`, or `sorryAx` in the log fails.
2. **source** (`source_scan.py`): forbidden tokens outside comments and strings in the root file `APSFormal.lean` and in every `.lean` file under `APSFormal/` (nested directories included), and `.lean` files not reachable from the root through imports.
3. **env** (`Audit.lean`): imports the compiled library, lists every declaration of every `APSFormal.*` module through `ModuleData.constNames` (Lean 4.14.0), and for every theorem and definition collects its axioms with `Lean.collectAxioms`. Declared axioms, opaque constants, `unsafe`, `partial`, `implemented_by`, `extern`, and any dependency outside `propext`, `Quot.sound`, `Classical.choice` fail. Each theorem in `expected-inventory.txt` gets its own result line.
4. **witness** (`witnesses.py`): each `witness` entry of the inventory (an anonymous `example ... := by decide`, which has no environment entry) is found by anchors, copied verbatim into a named theorem and evaluated apart from the axiom audit.
5. **validate** (`validate_output.py`): exactly one success record per expected theorem and per expected witness. A missing, duplicated or unexpected identifier, an unrecognized line, or an `AUDIT-END`/`WITNESS-END` summary whose fields differ from the counted records fails (a count of success lines alone is not enough).

Exit code: bit 1 = something was checked and is forbidden, bit 2 = something could not be checked (missing or unrecognized output counts here), 3 = both.

Each stage states its status twice, as its exit code and as `rc=` on its end marker (the validate stage as `problems=`). An exit code outside 0 to 3, a missing `rc` field, or the two disagreeing fails the check as not checked. The validator also requires each summary's `rc` to equal the status its own diagnostics give, and rejects an expected theorem reported OK while a forbidden or unchecked diagnostic names it.

`expected-inventory.txt` is pinned by `expected-inventory.sha256`; changing one without the other fails.
`negative_tests.sh` runs 31 controlled defects in isolated copies and requires the right exit code and message for each.

Not checked: that a theorem's statement says what the draft claims (the inventory lists names, not meaning); a malicious `elab`/`macro` or option that changes elaboration without using the forbidden tokens; name-disguised compiler-auxiliary declarations (an `unsafe` declaration named `x._spec_1` is exempt from the environment stage, but the source scan still catches the `unsafe` token); Lean kernel soundness.
