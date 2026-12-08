#!/usr/bin/env bash
# Controlled negative cases for audit/check.sh. Each case copies formal/lean (without .lake)
# into a fresh temporary directory, applies ONE defect, runs the checker there, and requires
# (a) the expected exit code and (b) the expected FAIL line. The source tree is never modified.
# Usage (from formal/lean): bash audit/negative_tests.sh
set -u
SRC="$(pwd)"
TMP="$(mktemp -d)"
pass=0; fail=0
run_case() { # name expected_exit expected_regex mutation_function
  local name="$1" want_rc="$2" want_re="$3" mut="$4" d="$TMP/$1"
  mkdir -p "$d"; (cd "$SRC" && tar --exclude=.lake --exclude='audit/audit-report.txt' -cf - .) | (cd "$d" && tar -xf -)
  (cd "$d" && "$mut")
  (cd "$d" && bash audit/check.sh "$d/report.txt" > "$d/stdout.txt" 2>&1); local rc=$?
  local line="" ok_all=1 pat one
  while IFS= read -r pat; do   # patterns separated by ' ;; ': every one must match
    one="$(cat "$d/report.txt" "$d/stdout.txt" | grep -E -- "$pat" | head -1 | cut -c1-160)"
    [ -z "$one" ] && ok_all=0; line="$line$one | "
  done < <(printf '%s\n' "$want_re" | sed 's/ ;; /\n/g')
  if [ "$rc" -eq "$want_rc" ] && [ "$ok_all" -eq 1 ]; then pass=$((pass+1)); echo "NEG $name PASS exit=$rc expected=$want_rc line=[$line]"
  else fail=$((fail+1)); echo "NEG $name FAIL exit=$rc expected=$want_rc matched=[$line]"; fi
}
m_sorry()       { printf '\ntheorem neg_sorry : 1 = 2 := sorry\n' >> APSFormal/Spend.lean; }
m_sorry_example(){ printf '\nexample : 1 = 2 := by sorry\n' >> APSFormal/Spend.lean; }
m_axiom()       { printf '\naxiom neg_ax : False\ntheorem neg_use : False := neg_ax\n' >> APSFormal/Spend.lean; }
m_unused_axiom(){ printf '\naxiom neg_unused : True\n' >> APSFormal/Spend.lean; }
m_forbidden_dep(){ printf '\ntheorem neg_native : 2 + 2 = 4 := by native_decide\n' >> APSFormal/Spend.lean; }
m_native_example(){ printf '\nexample : 2 + 2 = 4 := by native_decide\n' >> APSFormal/Spend.lean; }
m_partial()     { printf '\npartial def neg_loop (n : Nat) : Nat := neg_loop (n + 1)\n' >> APSFormal/Spend.lean; }
m_unsafe()      { printf '\nunsafe def neg_unsafe : Nat := 0\n' >> APSFormal/Spend.lean; }
m_orphan()      { printf 'import APSFormal.Spend\ntheorem orphan_sorry : 1 = 2 := sorry\n' > APSFormal/Orphan.lean; }
m_missing_thm() { printf 'theorem APS.Authority.neg_missing\n' >> audit/expected-inventory.txt
                  shasum -a 256 audit/expected-inventory.txt > audit/expected-inventory.sha256; }
m_drop_inventory(){ grep -v 'APS.Authority.validStep_depth$' audit/expected-inventory.txt > audit/inv.tmp && mv audit/inv.tmp audit/expected-inventory.txt; }
m_omit_output() { python3 -I -c "
p='audit/Audit.lean'; s=open(p,encoding='utf-8').read()
assert 'for n in expected do' in s
open(p,'w',encoding='utf-8').write(s.replace('for n in expected do','for n in expected.drop 1 do'))"; }
m_crash_audit() { printf 'this is not lean\n' >> audit/Audit.lean; }
m_witness_gone(){ python3 -I -c "
p='APSFormal/TemporalLifecycle.lean'; L=open(p,encoding='utf-8').read().split('\\n')
i=[k for k,l in enumerate(L) if l.startswith('example : (step wide sessionAge0 (run wide sessionAge0 St.init (reservedAt10 ++ gapSession 2))')]
assert len(i)==1
j=i[0]
while L[j].strip()!='': j+=1
k=i[0]-1
while not L[k].startswith('/--'): k-=1
open(p,'w',encoding='utf-8').write('\\n'.join(L[:k]+L[j:]))"; }
m_witness_false(){ python3 -I -c "
p='APSFormal/TemporalAdmission.lean'; s=open(p,encoding='utf-8').read()
old='(.admit 36060003 10)).1 = .refused .authority := by decide'
assert old in s
open(p,'w',encoding='utf-8').write(s.replace(old,'(.admit 36060003 10)).1 = .ledger (.ledger .dispatched) := by decide',1))"; }
m_root_native() { printf '\nexample : 2 + 2 = 4 := by native_decide\n' >> APSFormal.lean; }
m_root_axiom()  { printf '\naxiom neg_root_ax : True\n' >> APSFormal.lean; }
m_nested_sorry(){ mkdir -p APSFormal/Sub; printf 'import APSFormal.Spend\nexample : 1 = 2 := by sorry\n' > APSFormal/Sub/Nested.lean
                  printf 'import APSFormal.Sub.Nested\n' >> APSFormal.lean; }
m_nested_orphan(){ mkdir -p APSFormal/Sub; printf 'import APSFormal.Spend\ntheorem neg_nested_orphan : 1 = 1 := rfl\n' > APSFormal/Sub/Orphan.lean; }
# Omission combined with duplication: validStep_depth gets no record, validStep_le gets two, so
# the number of success lines still equals the expected count (26).
m_omit_dup()    { python3 -I -c "
p='audit/Audit.lean'; s=open(p,encoding='utf-8').read()
old='for n in expected do'
assert s.count(old)==1
new='for n in (expected.filter (fun x => x != \`APS.Authority.validStep_depth)) ++ [\`APS.Authority.validStep_le] do'
open(p,'w',encoding='utf-8').write(s.replace(old,new))"; }
# A real theorem that is not in the inventory is reported as well: unexpected identifier.
m_unexpected()  { python3 -I -c "
p='audit/Audit.lean'; s=open(p,encoding='utf-8').read()
old='for n in expected do'
new='for n in expected ++ [\`APS.Authority.chain_depth] do'
assert s.count(old)==1
open(p,'w',encoding='utf-8').write(s.replace(old,new))"; }
m_bad_summary() { python3 -I -c "
p='audit/Audit.lean'; s=open(p,encoding='utf-8').read()
old='theorems_ok={ok} '
assert s.count(old)==1
open(p,'w',encoding='utf-8').write(s.replace(old,'theorems_ok={ok+1} '))"; }
m_wit_omit_dup(){ python3 -I -c "
p='audit/witnesses.py'; s=open(p,encoding='utf-8').read()
old='    ok = failed = unchecked = 0\n'
assert s.count(old)==1
open(p,'w',encoding='utf-8').write(s.replace(old,'    wits = wits[1:] + wits[1:2]\n'+old))"; }
# Failure handling: a stage status must be a recognized value and must be stated the same way
# by the exit code and the end marker, and a summary must agree with its own diagnostics.
m_env_rc_claims2(){ python3 -I -c "
p='audit/Audit.lean'; s=open(p,encoding='utf-8').read()
old='unchecked={unchecked} rc={rc}\"'
assert s.count(old)==1
open(p,'w',encoding='utf-8').write(s.replace(old,'unchecked={unchecked} rc=2\"'))"; }
m_wit_rc_claims2(){ python3 -I -c "
p='audit/witnesses.py'; s=open(p,encoding='utf-8').read()
old='unchecked={unchecked} rc={rc}\")'
assert s.count(old)==1
open(p,'w',encoding='utf-8').write(s.replace(old,'unchecked={unchecked} rc=2\")'))"; }
m_wit_no_rc()    { python3 -I -c "
p='audit/witnesses.py'; s=open(p,encoding='utf-8').read()
old=' rc={rc}\")'
assert s.count(old)==1
open(p,'w',encoding='utf-8').write(s.replace(old,'\")'))"; }
m_forbidden_rc0(){ python3 -I -c "
p='audit/Audit.lean'; s=open(p,encoding='utf-8').read()
old='  if forbidden + dependent > 0 then rc := rc ||| 1\n'
assert s.count(old)==1
new='  IO.println \"FORBIDDEN-CONSTRUCT axiom injected_neg in APSFormal.Spend\"\n  forbidden := forbidden + 1\n'
open(p,'w',encoding='utf-8').write(s.replace(old,new))"; }
m_ok_and_flagged(){ python3 -I -c "
p='audit/Audit.lean'; s=open(p,encoding='utf-8').read()
old='  IO.println s!\"COMPILER-AUX-SKIPPED'
assert s.count(old)==1
new='  IO.println \"FORBIDDEN-DEPENDENCY APS.Ledger.ceiling in APSFormal.Ledger axioms=[sorryAx] bad=[sorryAx]\"\n  dependent := dependent + 1\n'+old
open(p,'w',encoding='utf-8').write(s.replace(old,new))"; }
m_wit_exit4()    { python3 -I -c "
p='audit/witnesses.py'; s=open(p,encoding='utf-8').read()
old='    sys.exit(main(*sys.argv[1:4]))'
assert s.count(old)==1
open(p,'w',encoding='utf-8').write(s.replace(old,'    main(*sys.argv[1:4]); sys.exit(4)'))"; }
m_src_rc_claims1(){ python3 -I -c "
p='audit/source_scan.py'; s=open(p,encoding='utf-8').read()
old='findings={findings} rc={rc}\")'
assert s.count(old)==1
open(p,'w',encoding='utf-8').write(s.replace(old,'findings={findings} rc=1\")'))"; }
m_val_exit5()    { python3 -I -c "
p='audit/validate_output.py'; s=open(p,encoding='utf-8').read()
old='    sys.exit(main(*sys.argv[1:4]))'
assert s.count(old)==1
open(p,'w',encoding='utf-8').write(s.replace(old,'    main(*sys.argv[1:4]); sys.exit(5)'))"; }

run_case sorry_theorem        1 'FAIL build: unfinished proof'        m_sorry
run_case sorry_in_example     1 'FAIL build: unfinished proof'        m_sorry_example
run_case declared_axiom       1 'FORBIDDEN-CONSTRUCT axiom'           m_axiom
run_case unused_axiom         1 'FORBIDDEN-CONSTRUCT axiom'           m_unused_axiom
run_case forbidden_dependency 1 'FORBIDDEN-DEPENDENCY .*neg_native'   m_forbidden_dep
run_case native_decide_example 1 'SOURCE-FORBIDDEN .*native_decide'   m_native_example
run_case partial_def          1 'FORBIDDEN-CONSTRUCT (opaque|partial|implemented_by)' m_partial
run_case unsafe_def           1 'FORBIDDEN-CONSTRUCT unsafe .*neg_unsafe' m_unsafe
run_case unimported_module    1 'SOURCE-UNIMPORTED APSFormal/Orphan.lean'       m_orphan
run_case missing_theorem      2 'THEOREM APS.Authority.neg_missing UNCHECKED' m_missing_thm
run_case dropped_inventory    2 'FAIL inventory: sha256'              m_drop_inventory
run_case omitted_output       2 'VALIDATE-FAIL env: no result for expected theorem APS.Authority.validStep_le'  m_omit_output
run_case audit_crash          2 'FAIL env: no AUDIT-END'              m_crash_audit
run_case witness_removed      2 'WITNESS W1-.* UNCHECKED 0 blocks'    m_witness_gone
run_case witness_false        2 'FAIL build: lake build exited'       m_witness_false
run_case root_native_example  1 'SOURCE-FORBIDDEN APSFormal.lean:[0-9]+: native_decide' m_root_native
run_case root_axiom           1 'SOURCE-FORBIDDEN APSFormal.lean:[0-9]+: axiom' m_root_axiom
run_case nested_module_sorry  1 'SOURCE-FORBIDDEN APSFormal/Sub/Nested.lean:[0-9]+: sorry' m_nested_sorry
run_case nested_unimported    1 'SOURCE-UNIMPORTED APSFormal/Sub/Orphan.lean' m_nested_orphan
run_case omit_and_duplicate   2 'VALIDATE-FAIL env: duplicate results for APS.Authority.validStep_le ;; VALIDATE-FAIL env: no result for expected theorem APS.Authority.validStep_depth' m_omit_dup
run_case unexpected_result    2 'VALIDATE-FAIL env: unexpected theorem result for APS.Authority.chain_depth' m_unexpected
run_case malformed_summary    2 'VALIDATE-FAIL env: AUDIT-END theorems_ok=' m_bad_summary
run_case witness_omit_and_duplicate 2 'VALIDATE-FAIL witness: duplicate results for W2-T3-zero-admit-refused ;; VALIDATE-FAIL witness: no result for expected witness W1-T3-zero-legacy-dispatch' m_wit_omit_dup
run_case env_summary_claims_rc2   2 'FAIL env: exit 0 disagrees with AUDIT-END rc=2 ;; VALIDATE-FAIL env: AUDIT-END rc=2 but its diagnostics give rc=0' m_env_rc_claims2
run_case witness_summary_claims_rc2 2 'FAIL witness: exit 0 disagrees with WITNESS-END rc=2 ;; VALIDATE-FAIL witness: WITNESS-END rc=2 but its records give rc=0' m_wit_rc_claims2
run_case witness_summary_without_rc 2 'FAIL witness: WITNESS-END has no rc field ;; VALIDATE-FAIL witness: WITNESS-END lacks field rc' m_wit_no_rc
run_case forbidden_count_with_rc0 2 'VALIDATE-FAIL env: AUDIT-END rc=0 but its diagnostics give rc=1' m_forbidden_rc0
run_case ok_theorem_also_flagged  3 'VALIDATE-FAIL env: APS.Ledger.ceiling is reported OK and also named' m_ok_and_flagged
run_case witness_exit_out_of_range 2 'FAIL witness: unrecognized exit code 4' m_wit_exit4
run_case source_summary_claims_rc1 2 'FAIL source: exit 0 disagrees with SOURCE-SCAN-END rc=1' m_src_rc_claims1
run_case validate_exit_out_of_range 2 'FAIL validate: unrecognized exit code 5' m_val_exit5
echo "NEG-SUMMARY pass=$pass fail=$fail"
rm -rf "$TMP"
[ "$fail" -eq 0 ]
