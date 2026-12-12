#!/bin/bash
# Runs one diagnostic process per language and boundary, then N timing repetitions,
# alternating language and boundary inside each repetition. Each process is one
# repetition. Records machine state before and after every process. Every run is kept,
# including a failed one, with its exit status in runs.log.
#
# Usage: ./run-round.sh <out-dir> <repetitions> <ts-warm.json> <ts-parse.json> <py-warm.json> <py-parse.json>
# For a host calibration, pass the calibration configuration four times.
set -u
cd "$(dirname "$0")"
OUT=$1; REPS=$2
cfgfor() { case $1 in ts-warm) echo "$C1";; ts-parse) echo "$C2";; py-warm) echo "$C3";; py-parse) echo "$C4";; esac; }
C1=$3; C2=$4; C3=$5; C4=$6
PY=${PY:-.venv/bin/python}
mkdir -p "$OUT"
machine() {
  echo "--- $1 $(date -u +%Y-%m-%dT%H:%M:%SZ)"
  if [ "$(uname)" = Darwin ]; then
    sysctl -n hw.model machdep.cpu.brand_string 2>/dev/null
    pmset -g batt 2>/dev/null | sed -n '1,2p'
    pmset -g 2>/dev/null | grep -E 'lowpowermode|powermode' || true
    pmset -g therm 2>/dev/null
  else
    grep -m1 'model name' /proc/cpuinfo
    cat /sys/devices/system/cpu/cpu0/cpufreq/scaling_governor 2>/dev/null || echo "governor: unavailable"
    grep -h MHz /proc/cpuinfo | sort | uniq -c | sort -rn | head -3
    for z in /sys/class/thermal/thermal_zone*/temp; do [ -r "$z" ] && echo "$z $(cat "$z")"; done 2>/dev/null
  fi
  uptime
}
run() { # lang mode boundary file
  local cfg; cfg=$(cfgfor "$1-$3")
  if [ "$1" = ts ]; then node ts/run.mjs "$cfg" "$2" "$3" "$4"; else "$PY" py/run.py "$cfg" "$2" "$3" "$4"; fi
}
{
  echo "round start $(date -u +%Y-%m-%dT%H:%M:%SZ) on $(hostname), $REPS repetitions"
  uname -a; [ "$(uname)" = Darwin ] && sw_vers; [ -r /etc/os-release ] && grep PRETTY_NAME /etc/os-release
  for k in ts-warm ts-parse py-warm py-parse; do f=$(cfgfor $k); echo "config $k $f sha256 $( (sha256sum "$f" 2>/dev/null || shasum -a 256 "$f") | cut -d' ' -f1)"; done
  for lang in ts py; do for b in warm parse; do
    machine "before diagnostic $lang $b"
    run $lang diagnostic $b "$OUT/$lang-diag-$b.json"; echo "run diagnostic $lang $b exit $?"
  done; done
  for rep in $(seq 1 "$REPS"); do
    for lang in ts py; do for b in warm parse; do
      machine "before $lang $b $rep"
      run $lang timing $b "$OUT/$lang-timing-$b-$rep.json"; echo "run $lang $b $rep exit $?"
      machine "after $lang $b $rep"
    done; done
  done
  echo "round end $(date -u +%Y-%m-%dT%H:%M:%SZ)"
} >> "$OUT/runs.log" 2>&1
