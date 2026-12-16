#!/usr/bin/env bash
# DCO check for pull requests. Usage: BASE=<base sha> HEAD=<head sha> .github/scripts/dco-check.sh
#
# Every commit in BASE..HEAD other than merges passes when it carries a Signed-off-by trailer. A commit without one
# also passes when a later commit in the same range (one that has it as an ancestor), by the same author email and
# itself signed off by that author, carries this exact line, on a line of its own, naming it by full hash:
#   I, Name <email>, hereby add my Signed-off-by to this commit: <full sha>
# This is the individual remediation form of the DCO bot. Each commit needs its own line.
# A remediation commit records a contributor's DCO attestation for an earlier commit. It does not modify that
# commit or retroactively add a cryptographic signature to it.
set -euo pipefail
: "${BASE:?BASE is required}" "${HEAD:?HEAD is required}"
commits=$(git rev-list --no-merges "$BASE..$HEAD")
bad=""
for c in $commits; do
  if [ -n "$(git log -1 --format='%(trailers:key=Signed-off-by,valueonly)' "$c")" ]; then continue; fi
  email=$(git log -1 --format='%ae' "$c")
  ident="$(git log -1 --format='%an <%ae>' "$c")"
  ok=""
  for r in $commits; do
    [ "$r" = "$c" ] && continue
    git merge-base --is-ancestor "$c" "$r" || continue
    [ "$(git log -1 --format='%ae' "$r")" = "$email" ] || continue
    git log -1 --format='%(trailers:key=Signed-off-by,valueonly)' "$r" | grep -Fqx -- "$ident" || continue
    if git log -1 --format='%B' "$r" | grep -Fqx -- "I, $ident, hereby add my Signed-off-by to this commit: $c"; then
      echo "$c signed off by remediation in $r"; ok=1; break
    fi
  done
  [ -n "$ok" ] || bad="$bad $c"
done
if [ -n "$bad" ]; then
  echo "Commits missing Signed-off-by:"; for c in $bad; do echo "$c"; done
  echo "Fix: git rebase --signoff and push again, or add a DCO remediation commit."
  exit 1
fi
echo "All commits signed off."
