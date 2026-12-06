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
  local line; line="$(cat "$d/report.txt" "$d/stdout.txt" | grep -E "$want_re" | head -1 | cut -c1-200)"
  if [ "$rc" -eq "$want_rc" ] && [ -n "$line" ]; then pass=$((pass+1)); echo "NEG $name PASS exit=$rc expected=$want_rc line=[$line]"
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

run_case sorry_theorem        1 'FAIL build: unfinished proof'        m_sorry
run_case sorry_in_example     1 'FAIL build: unfinished proof'        m_sorry_example
run_case declared_axiom       1 'FORBIDDEN-CONSTRUCT axiom'           m_axiom
run_case unused_axiom         1 'FORBIDDEN-CONSTRUCT axiom'           m_unused_axiom
run_case forbidden_dependency 1 'FORBIDDEN-DEPENDENCY .*neg_native'   m_forbidden_dep
run_case native_decide_example 1 'SOURCE-FORBIDDEN .*native_decide'   m_native_example
run_case partial_def          1 'FORBIDDEN-CONSTRUCT (opaque|partial|implemented_by)' m_partial
run_case unsafe_def           1 'FORBIDDEN-CONSTRUCT unsafe .*neg_unsafe' m_unsafe
run_case unimported_module    1 'SOURCE-UNIMPORTED Orphan.lean'       m_orphan
run_case missing_theorem      2 'THEOREM APS.Authority.neg_missing UNCHECKED' m_missing_thm
run_case dropped_inventory    2 'FAIL inventory: sha256'              m_drop_inventory
run_case omitted_output       2 'FAIL env: 26 theorems expected, 25'  m_omit_output
run_case audit_crash          2 'FAIL env: no AUDIT-END'              m_crash_audit
run_case witness_removed      2 'WITNESS W1-.* UNCHECKED 0 blocks'    m_witness_gone
run_case witness_false        2 'FAIL build: lake build exited'       m_witness_false
echo "NEG-SUMMARY pass=$pass fail=$fail"
rm -rf "$TMP"
[ "$fail" -eq 0 ]
