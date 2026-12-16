#!/bin/bash
# Runs the pilot timing repetitions: 3 repetitions x 2 languages x 2 boundaries,
# alternating language and boundary inside each repetition. Each process is one
# repetition. Records machine power and thermal state before and after every process.
# Every run is kept, including a failed one, with its exit status in runs.log.
set -u
cd "$(dirname "$0")"
OUT=out/${1:-pilot-2}
PY=${PY:-/tmp/bench-py/bin/python}
mkdir -p "$OUT"
machine() {
  echo "--- $1 $(date -u +%Y-%m-%dT%H:%M:%SZ)"
  sysctl -n hw.model machdep.cpu.brand_string 2>/dev/null
  pmset -g batt 2>/dev/null | sed -n '1,2p'
  pmset -g 2>/dev/null | grep -E 'lowpowermode|powermode|sleep ' || true
  pmset -g therm 2>/dev/null
  uptime
}
{
  echo "pilot start $(date -u +%Y-%m-%dT%H:%M:%SZ) on $(hostname)"
  sw_vers 2>/dev/null
  for rep in 1 2 3; do
    for lang in ts py; do
      for b in warm parse; do
        f="$OUT/$lang-timing-$b-$rep.json"
        machine "before $lang $b $rep"
        if [ "$lang" = ts ]; then node ts/run.mjs pilot.json timing "$b" "$f"; else "$PY" py/run.py pilot.json timing "$b" "$f"; fi
        echo "run $lang $b $rep exit $?"
        machine "after $lang $b $rep"
      done
    done
  done
  echo "pilot end $(date -u +%Y-%m-%dT%H:%M:%SZ)"
} >> "$OUT/runs.log" 2>&1
