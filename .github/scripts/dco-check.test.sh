#!/usr/bin/env bash
# Regression tests for dco-check.sh, run in a throwaway repository with constructed commits. No network.
set -uo pipefail
CHECK="$(cd "$(dirname "$0")" && pwd)/dco-check.sh"
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1   # ignore the machine's own git settings, hooks and signing
cd "$T" && git init -q -b main repo && cd repo
git config user.name ci && git config user.email ci@example.invalid && git config commit.gpgsign false
export GIT_COMMITTER_NAME=ci GIT_COMMITTER_EMAIL=ci@example.invalid
A="Ann Example"; AE="ann@example.invalid"; ID="$A <$AE>"
commit() { # commit <author name> <author email> <message>
  GIT_AUTHOR_NAME="$1" GIT_AUTHOR_EMAIL="$2" git commit -q --allow-empty -m "$3"; git rev-parse HEAD; }
decl() { printf 'I, %s, hereby add my Signed-off-by to this commit: %s' "$1" "$2"; }
B=$(commit "$A" "$AE" "base")
pass=0; fail=0
expect() { # expect <name> <exit code> <head> [text the output must contain]
  out=$(BASE="$B" HEAD="$3" bash "$CHECK" 2>&1); rc=$?
  if [ "$rc" = "$2" ] && { [ -z "${4:-}" ] || grep -Fq -- "$4" <<<"$out"; }; then pass=$((pass+1)); echo "ok   $1"
  else fail=$((fail+1)); echo "FAIL $1 (exit $rc, expected $2)"; echo "$out" | sed 's/^/     /'; fi; }
from() { git checkout -q --detach "$1"; }

from $B; S=$(commit "$A" "$AE" "$(printf 'signed\n\nSigned-off-by: %s' "$ID")")
expect "signed commit" 0 $S
from $B; U=$(commit "$A" "$AE" "unsigned")
expect "unsigned commit, no remediation" 1 $U "$U"
from $U; R=$(commit "$A" "$AE" "$(printf 'follow-up\n\nDCO Remediation Commit for %s\n\n%s\n\nSigned-off-by: %s' "$ID" "$(decl "$ID" $U)" "$ID")")
expect "valid remediation" 0 $R "signed off by remediation"
expect "unsigned commit alone, remediation outside the range" 1 $U "$U"
from $U; X=$(commit "Mal Lory" "mal@example.invalid" "$(printf 'x\n\n%s\n\nSigned-off-by: Mal Lory <mal@example.invalid>' "$(decl "Mal Lory <mal@example.invalid>" $U)")")
expect "remediation by another author" 1 $X "$U"
from $U; X=$(commit "$A" "$AE" "$(printf 'x\n\n%s\n\nSigned-off-by: %s' "$(decl "$ID" 1111111111111111111111111111111111111111)" "$ID")")
expect "remediation naming another hash" 1 $X "$U"
from $U; X=$(commit "$A" "$AE" "$(printf 'x\n\n%s\n\nSigned-off-by: %s' "$(decl "$ID" "${U:0:7}")" "$ID")")
expect "remediation with a short hash" 1 $X "$U"
from $U; X=$(commit "$A" "$AE" "$(printf 'x\n\n%s' "$(decl "$ID" $U)")")
expect "remediation commit not itself signed off" 1 $X "$U"
from $U; X=$(commit "$A" "$AE" "$(printf 'x\n\n> %s\n\nSigned-off-by: %s' "$(decl "$ID" $U)" "$ID")")
expect "declaration only inside quoted text" 1 $X "$U"
from $B; Rs=$(commit "$A" "$AE" "$(printf 'x\n\n%s\n\nSigned-off-by: %s' "$(decl "$ID" $U)" "$ID")")
from $U; M=$(git merge -q --no-ff -m "$(printf 'merge\n\nSigned-off-by: %s' "$ID")" $Rs >/dev/null 2>&1; git rev-parse HEAD)
[ "$(git rev-list --parents -n1 $M | wc -w | tr -d " ")" = 3 ] || { echo "FAIL setup: merge commit not created"; exit 1; }
expect "remediation not later than the commit it names" 1 $M "$U"
from $B; U1=$(commit "$A" "$AE" "unsigned one"); U2=$(commit "$A" "$AE" "unsigned two")
X=$(commit "$A" "$AE" "$(printf 'x\n\n%s\n\nSigned-off-by: %s' "$(decl "$ID" $U1)" "$ID")")
expect "two unsigned commits, one covered" 1 $X "$U2"
from $U2; X=$(commit "$A" "$AE" "$(printf 'x\n\n%s\n%s\n\nSigned-off-by: %s' "$(decl "$ID" $U1)" "$(decl "$ID" $U2)" "$ID")")
expect "two unsigned commits, both covered" 0 $X

echo "$pass passed, $fail failed"
[ "$fail" = 0 ]
