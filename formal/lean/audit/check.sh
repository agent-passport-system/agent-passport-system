#!/usr/bin/env bash
# Formal evidence check for the APS Lean model. Run from formal/lean (CI does).
#   bash audit/check.sh [report-file]
# Stages (all run, none short-circuits the others):
#   1 build    fresh `lake build`; nonzero exit, `declaration uses 'sorry'`, or `sorryAx` in the log fails
#   2 source   audit/source_scan.py: forbidden tokens outside comments in the root file and every model file
#              (nested directories included), modules not reachable from the root
#   3 env      audit/Audit.lean: every declaration listed from the compiled environment, axiom
#              inspection for ALL of them, explicit result for each expected theorem
#   4 witness  audit/witnesses.py: each expected `example` evaluated apart from the axiom audit
#   5 validate audit/validate_output.py: exactly one success per expected id; no missing, duplicate, unexpected
# Exit code: 0 only if every stage printed its end marker and reported success.
# 1 = at least one stage CHECKED something forbidden. 2 = at least one expected item could not
# be checked, or a stage produced no end marker. 3 = both. The report separates the two.
# Every stage reports its status twice, as its exit code and as rc= on its end marker (the
# validate stage as problems=). An exit code outside 0 to 3, a missing rc field, or the two
# disagreeing counts as "could not be checked", so the check cannot pass on a status it did
# not see stated both ways.
set -u
set -o pipefail
REPORT="${1:-audit/audit-report.txt}"
INV=audit/expected-inventory.txt
WORK="$(mktemp -d)"
: > "$REPORT"
say() { printf '%s\n' "$*" | tee -a "$REPORT"; }
# agree STAGE EXIT_CODE OUTPUT_FILE END_MARKER: returns 0 only if the exit code is a recognized
# bitmask (0 to 3) and equals the rc= field of the stage's end marker. Otherwise it reports why
# and marks the run as not checked.
agree() {
  local st="$1" code="$2" f="$3" mk="$4" mrc
  case "$code" in
    0|1|2|3) ;;
    *) say "FAIL $st: unrecognized exit code $code"; hit_unchecked=1; return 1 ;;
  esac
  mrc="$(grep "^$mk " "$f" | tail -1 | grep -oE '(^| )rc=[0-9]+' | tail -1 | cut -d= -f2)"
  if [ -z "$mrc" ]; then say "FAIL $st: $mk has no rc field"; hit_unchecked=1; return 1; fi
  if [ "$mrc" != "$code" ]; then say "FAIL $st: exit $code disagrees with $mk rc=$mrc"; hit_unchecked=1; return 1; fi
  return 0
}
hit_forbidden=0
hit_unchecked=0

say "CHECKER-REVISION $(git rev-parse HEAD 2>/dev/null || echo unknown)"
say "MODEL-TREE formal/lean=$(git rev-parse HEAD:formal/lean 2>/dev/null || echo unknown)"
say "TOOLCHAIN file=$(cat lean-toolchain) lean=$(lake env lean --version 2>&1 | head -1)"
inv_sha="$(shasum -a 256 "$INV" | cut -d' ' -f1)"
say "INVENTORY-SHA256 $inv_sha"
# The inventory is pinned: changing it (adding, dropping or editing an item) fails this check
# until audit/expected-inventory.sha256 is edited in the same change, so the edit is explicit.
pin="$(cut -d' ' -f1 audit/expected-inventory.sha256 2>/dev/null || true)"
if [ "$pin" != "$inv_sha" ]; then say "FAIL inventory: sha256 $inv_sha does not match pin '${pin:-missing}'"; hit_unchecked=1; fi

# 1 build -----------------------------------------------------------------------------
rm -rf .lake/build
lake build > "$WORK/build.log" 2>&1
build_rc=$?
cat "$WORK/build.log" | grep -vE 'depends on axioms|does not depend on any axioms' | tail -20 | sed 's/^/  build: /' >> "$REPORT"
say "STAGE build lake_exit=$build_rc"
if [ "$build_rc" -ne 0 ]; then say "FAIL build: lake build exited $build_rc"; hit_unchecked=1; fi
if grep -nE "sorryAx|declaration uses 'sorry'" "$WORK/build.log" > "$WORK/sorry.txt"; then
  say "FAIL build: unfinished proof reported in the build log"; sed 's/^/  /' "$WORK/sorry.txt" | head -10 | tee -a "$REPORT"
  hit_forbidden=1
fi
if grep -nE "^error|: error:" "$WORK/build.log" | head -3 | grep -q .; then
  say "FAIL build: error lines present"; hit_unchecked=1
fi
say "INFO print-axioms lines in log: depends=$(grep -c 'depends on axioms' "$WORK/build.log") none=$(grep -c 'does not depend on any axioms' "$WORK/build.log") (informational only, not the inventory)"

# 2 source ----------------------------------------------------------------------------
python3 -I audit/source_scan.py . > "$WORK/source.out" 2>&1; src_rc=$?
tee -a "$REPORT" < "$WORK/source.out" | tail -20 >/dev/null
say "STAGE source exit=$src_rc"
if ! grep -q '^SOURCE-SCAN-END ' "$WORK/source.out"; then say "FAIL source: no end marker"; hit_unchecked=1
elif agree source "$src_rc" "$WORK/source.out" SOURCE-SCAN-END; then
  [ $((src_rc & 1)) -ne 0 ] && { say "FAIL source: forbidden construct in source"; hit_forbidden=1; }
  [ $((src_rc & 2)) -ne 0 ] && { say "FAIL source: could not read a module"; hit_unchecked=1; }
fi

# 3 env -------------------------------------------------------------------------------
lake env lean --run audit/Audit.lean "$INV" > "$WORK/env.out" 2>&1; env_rc=$?
tee -a "$REPORT" < "$WORK/env.out" >/dev/null
say "STAGE env exit=$env_rc"
if ! grep -q '^AUDIT-END ' "$WORK/env.out"; then say "FAIL env: no AUDIT-END marker (crash or unrecognized output)"; hit_unchecked=1
elif agree env "$env_rc" "$WORK/env.out" AUDIT-END; then
  [ $((env_rc & 1)) -ne 0 ] && { say "FAIL env: forbidden construct or dependency"; hit_forbidden=1; }
  [ $((env_rc & 2)) -ne 0 ] && { say "FAIL env: expected theorem could not be checked"; hit_unchecked=1; }
fi

# 4 witnesses -------------------------------------------------------------------------
python3 -I audit/witnesses.py . "$INV" "$WORK/w" > "$WORK/wit.out" 2>&1; wit_rc=$?
tee -a "$REPORT" < "$WORK/wit.out" >/dev/null
say "STAGE witness exit=$wit_rc"
if ! grep -q '^WITNESS-END ' "$WORK/wit.out"; then say "FAIL witness: no end marker"; hit_unchecked=1
elif agree witness "$wit_rc" "$WORK/wit.out" WITNESS-END; then
  [ $((wit_rc & 1)) -ne 0 ] && { say "FAIL witness: an expected witness failed"; hit_forbidden=1; }
  [ $((wit_rc & 2)) -ne 0 ] && { say "FAIL witness: an expected witness could not be checked"; hit_unchecked=1; }
fi

# 5 strict validation of the env and witness output against the inventory ------------------
# Exactly one success record per expected theorem and witness; missing, duplicated and
# unexpected identifiers, unrecognized lines and summary fields that disagree with the counted
# records all fail (exit bit 2: could not be checked).
python3 -I audit/validate_output.py "$INV" "$WORK/env.out" "$WORK/wit.out" > "$WORK/val.out" 2>&1; val_rc=$?
tee -a "$REPORT" < "$WORK/val.out" >/dev/null
say "STAGE validate exit=$val_rc"
val_problems="$(grep '^VALIDATE-END ' "$WORK/val.out" | tail -1 | grep -oE 'problems=[0-9]+' | cut -d= -f2)"
if ! grep -q '^VALIDATE-END ' "$WORK/val.out"; then say "FAIL validate: no end marker"; hit_unchecked=1
elif [ "$val_rc" != 0 ] && [ "$val_rc" != 2 ]; then say "FAIL validate: unrecognized exit code $val_rc"; hit_unchecked=1
elif [ "$val_rc" = 0 ] && [ "${val_problems:-missing}" != 0 ]; then say "FAIL validate: exit 0 disagrees with VALIDATE-END problems=${val_problems:-missing}"; hit_unchecked=1
elif [ "$val_rc" != 0 ]; then say "FAIL validate: $(grep -c '^VALIDATE-FAIL ' "$WORK/val.out") problem(s) in env or witness output"; hit_unchecked=1; fi

rc=$(( hit_forbidden | (hit_unchecked << 1) ))
if [ "$rc" -eq 0 ]; then say "CHECK-RESULT PASS exit=0"; else
  say "CHECK-RESULT FAIL exit=$rc (1 = checked and forbidden, 2 = could not be checked, 3 = both)"; fi
rm -rf "$WORK"
exit "$rc"
