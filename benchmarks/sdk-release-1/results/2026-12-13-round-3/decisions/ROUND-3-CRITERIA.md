# Round 3 disturbance criteria (written 2026-12-13 before round 3 was armed)

Round 3 repeats round 1's configuration exactly (runner d9988eb, manifest b9d38957, the four calibration-r2 configs,
5 repetitions). It runs only through scripts/bench-round.sh with exclusive admission (kernel flock shared with every
guarded workload), caffeinate -dims, and wait mode.

## Start conditions (unchanged from round 2)
- Exclusive admission held. AC power, lid open, no listed heavy job running.
- Three consecutive 1-minute load readings under 2.0, 60 s apart, taken before the benchmark starts.

## A timing or diagnostic process is disturbed if, within its [started, ended] interval from processes.jsonl:
1. Sleep. The round's power-window log shows "Entering Sleep", "DarkWake" or "Wake" at any time in the interval.
2. Competing CPU. competing-cpu.log (summed %CPU of every process outside the round's own process tree, sampled every
   30 s) shows competing_cpu >= 100 (one full core) in two or more consecutive samples in the interval.
Disturbance is decided from timestamps and these logs only, never from the process's timings.

## Recorded, not criteria
- Total system load in machine.log: it includes the benchmark's own process, so it is reported beside the results
  and not used to mark disturbance.
- A process whose wall time exceeds twice the median of its language and boundary in this round is flagged for a
  look at the power log. It is not marked disturbed on duration alone.
- Known limit: a BENCH_GUARD_OVERRIDE use prints only to that script's own stderr, so it is not logged centrally.

## Proposed round validity rule (for GPT review before the analysis, not applied yet)
Usable as the primary baseline if no diagnostic process is disturbed and each language and boundary keeps at least
4 of 5 undisturbed timing repetitions. Otherwise rerun. Disturbed processes are kept and reported, never deleted.
