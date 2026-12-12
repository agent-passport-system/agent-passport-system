#!/bin/bash
# Runs one round: a diagnostic process per language and boundary, then N timing
# repetitions, alternating language and boundary inside each repetition. Each timing
# process is one repetition.
#
# - The output directory must not exist yet, so no earlier evidence is overwritten or
#   mixed in.
# - Every fixture file is checked against its manifest digest before anything runs.
# - Every process is recorded in processes.jsonl with its exit status. Outputs of failed
#   processes are kept.
# - If any diagnostic fails, no timing process starts. If a timing process fails, the
#   round stops there. Either way the script exits 1.
# - Machine state is recorded before and after every process, and a background sampler
#   records power, thermal and load state every 30 seconds in machine.log.
#
# Usage: ./run-round.sh <new-out-dir> <repetitions> <ts-warm.json> <ts-parse.json> <py-warm.json> <py-parse.json>
# For a host calibration, pass the calibration configuration four times.
set -u
cd "$(dirname "$0")"
OUT=$1; REPS=$2
C1=$3; C2=$4; C3=$5; C4=$6
cfgfor() { case $1 in ts-warm) echo "$C1";; ts-parse) echo "$C2";; py-warm) echo "$C3";; py-parse) echo "$C4";; esac; }
PY=${PY:-.venv/bin/python}
sha() { (sha256sum "$1" 2>/dev/null || shasum -a 256 "$1") | cut -d' ' -f1; }
now() { date -u +%Y-%m-%dT%H:%M:%SZ; }
if [ -e "$OUT" ]; then echo "refusing: $OUT already exists" >&2; exit 2; fi
mkdir -p "$OUT"

machine() {
  echo "--- $1 $(now)"
  if [ "$(uname)" = Darwin ]; then
    pmset -g batt 2>/dev/null | sed -n '1,2p'
    pmset -g 2>/dev/null | grep -E 'lowpowermode|powermode' || true
    pmset -g therm 2>/dev/null
  else
    cat /sys/devices/system/cpu/cpu0/cpufreq/scaling_governor 2>/dev/null || echo "governor: unavailable"
    grep -h MHz /proc/cpuinfo | sort | uniq -c | sort -rn | head -3
    for z in /sys/class/thermal/thermal_zone*/temp; do [ -r "$z" ] && echo "$z $(cat "$z")"; done 2>/dev/null
  fi
  uptime
}

# Fixture check against the manifest.
node -e '
const fs = require("fs"), crypto = require("crypto")
const m = JSON.parse(fs.readFileSync("fixtures/manifest.json", "utf8"))
let bad = 0
for (const p of m.points) {
  const h = crypto.createHash("sha256").update(fs.readFileSync(`fixtures/${p.id}/instances.jsonl`)).digest("hex")
  if (h !== p.file_sha256) { console.error(`fixture ${p.id} does not match its manifest digest`); bad++ }
}
console.log(`fixtures checked: ${m.points.length}, mismatches: ${bad}`)
process.exit(bad ? 1 : 0)' > "$OUT/fixtures-check.log" 2>&1
if [ $? -ne 0 ]; then cat "$OUT/fixtures-check.log" >&2; echo "round not started: fixtures do not match the manifest" >&2; exit 1; fi

{
  printf '{"started":"%s","hostname":"%s","repetitions":%s,"runner_commit":"%s","runner_dirty":%s,"manifest_sha256":"%s","configs":{' \
    "$(now)" "$(hostname)" "$REPS" "$(git rev-parse HEAD)" "$([ -n "$(git status --porcelain -- .)" ] && echo true || echo false)" "$(sha fixtures/manifest.json)"
  first=1
  for k in ts-warm ts-parse py-warm py-parse; do
    f=$(cfgfor $k); [ $first = 1 ] || printf ','; first=0
    printf '"%s":{"path":"%s","sha256":"%s"}' "$k" "$f" "$(sha "$f")"
  done
  printf '}}\n'
} > "$OUT/round.json"

( while true; do machine "sample"; sleep 30; done ) >> "$OUT/machine.log" 2>&1 &
SAMPLER=$!
trap 'kill $SAMPLER 2>/dev/null' EXIT

record() { # phase lang boundary rep file exit started
  printf '{"phase":"%s","lang":"%s","boundary":"%s","rep":%s,"file":"%s","exit":%s,"started":"%s","ended":"%s"}\n' "$1" "$2" "$3" "$4" "$5" "$6" "$7" "$(now)" >> "$OUT/processes.jsonl"
}
runone() { # phase lang boundary rep
  local cfg file started code mode
  cfg=$(cfgfor "$2-$3")
  if [ "$1" = diagnostic ]; then mode=diagnostic; file="$2-diag-$3.json"; else mode=timing; file="$2-timing-$3-$4.json"; fi
  started=$(now)
  machine "before $1 $2 $3 $4"
  if [ "$2" = ts ]; then node ts/run.mjs "$cfg" "$mode" "$3" "$OUT/$file"; else "$PY" py/run.py "$cfg" "$mode" "$3" "$OUT/$file"; fi
  code=$?
  echo "run $1 $2 $3 $4 exit $code"
  machine "after $1 $2 $3 $4"
  record "$1" "$2" "$3" "$4" "$file" "$code" "$started"
  return $code
}

{
  echo "round start $(now) on $(hostname), $REPS repetitions"
  uname -a; [ "$(uname)" = Darwin ] && sw_vers; [ -r /etc/os-release ] && grep PRETTY_NAME /etc/os-release
  echo "top processes by CPU at start:"; ps -Ao pcpu,comm -r 2>/dev/null | head -8 || ps -eo pcpu,comm --sort=-pcpu | head -8
  diagfail=0
  for lang in ts py; do for b in warm parse; do
    runone diagnostic $lang $b 0 || diagfail=1
  done; done
  if [ $diagfail = 1 ]; then
    echo "round stopped: a diagnostic process failed, no timing process was started"
    exit 1
  fi
  for rep in $(seq 1 "$REPS"); do
    for lang in ts py; do for b in warm parse; do
      if ! runone timing $lang $b "$rep"; then echo "round stopped: timing process $lang $b $rep failed"; exit 1; fi
    done; done
  done
  echo "top processes by CPU at end:"; ps -Ao pcpu,comm -r 2>/dev/null | head -8 || ps -eo pcpu,comm --sort=-pcpu | head -8
  echo "round end $(now)"
} >> "$OUT/runs.log" 2>&1
STATUS=$?
echo "round exit $STATUS" >> "$OUT/runs.log"
exit $STATUS
