# Round 3 eligibility (2026-12-13, before any performance number was opened)

Built by round3_eligibility.py (published as decisions/round3_eligibility.py) from processes.jsonl, the power-window log and competing-cpu.log
only. No timing or diagnostic result file was opened. Criteria: ROUND-3-CRITERIA.md (0d86f03e...) and
ROUND-3-CRITERIA-AMENDMENT-1.md (e598d7ad...), both unchanged.

## Result under the written criteria

Diagnostics valid: 4 of 4
py parse: 5 of 5 timing repetitions valid, reps [1, 2, 3, 4, 5]
py warm: 5 of 5 timing repetitions valid, reps [1, 2, 3, 4, 5]
ts parse: 5 of 5 timing repetitions valid, reps [1, 2, 3, 4, 5]
ts warm: 5 of 5 timing repetitions valid, reps [1, 2, 3, 4, 5]
Repetitions valid in all four groups (complete pairs): [1, 2, 3, 4, 5]
Power events named by the criteria anywhere in the log: 0
Eligible as primary baseline: YES

The power log covers the whole round (18:00:35 to 19:21:50 local, 10627 entries, all Assertions). It holds no
"Entering Sleep", "DarkWake" or "Wake" entry. The CPU sampler has no gap over 45 s in any process interval.
No process exceeds twice the median wall time of its group.

## Observation the criteria do not catch

From about 03:05Z fileproviderd (the macOS file provider, which syncs iCloud Drive files) ran in bursts once a
minute. From 03:12:20Z to the end of the round each burst took about one full core. The sampler runs every 30 s and
the bursts landed on every other sample (03:12:20, 03:13:20, ... at 100 to 102%, the samples between at 5 to 15%).
The rule "two consecutive samples at or above 100" therefore never fired, although one core was taken roughly half of
every minute for about nine minutes. Amendment 1 names this limit for short disturbances. Here the activity was
periodic and aligned with the sampler, which the rule cannot see by construction.

Processes overlapping it: ts parse rep 5 (two burst samples), py warm rep 5 and py parse rep 5 (four or more each).
ts warm rep 5 has one unrelated single sample at 246% (03:09:19Z, runningboardd and fileproviderd). The Codex app
appears in one sample at 03:03:18Z. Single samples at or above 100 occur in 8 of the 24 processes in total.

## Sensitivity

Excluding the whole of repetition 5 from every group, decided from this environmental evidence alone, leaves 4 of 5
valid repetitions in each group and four complete pairs (reps 1 to 4), so the round is eligible under the acceptance
rule either way. Whether the primary analysis uses reps 1 to 5 as the written rule says, or reps 1 to 4 with rep 5
reported beside it, is a decision for GPT and Tima before any performance number is opened.

## Per-process table

| Phase | Lang | Boundary | Rep | Exit | Started | Wall s | CPU samples | Peak competing CPU | Longest run >=100 | Power events | Power log covers | Sampler | Status |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| diagnostic | ts | warm | 0 | 0 | 2026-12-13T02:00:35Z | 144 | 5 | 65.4 | 0 | 0 | yes | no gap | valid |
| diagnostic | ts | parse | 0 | 0 | 2026-12-13T02:02:59Z | 134 | 5 | 50.8 | 0 | 0 | yes | no gap | valid |
| diagnostic | py | warm | 0 | 0 | 2026-12-13T02:05:13Z | 232 | 7 | 59.7 | 0 | 0 | yes | no gap | valid |
| diagnostic | py | parse | 0 | 0 | 2026-12-13T02:09:05Z | 195 | 7 | 221.4 | 1 | 0 | yes | no gap | valid |
| timing | ts | warm | 1 | 0 | 2026-12-13T02:12:20Z | 187 | 6 | 68.6 | 0 | 0 | yes | no gap | valid |
| timing | ts | parse | 1 | 0 | 2026-12-13T02:15:27Z | 172 | 6 | 47.8 | 0 | 0 | yes | no gap | valid |
| timing | py | warm | 1 | 0 | 2026-12-13T02:18:19Z | 257 | 8 | 33.3 | 0 | 0 | yes | no gap | valid |
| timing | py | parse | 1 | 0 | 2026-12-13T02:22:36Z | 218 | 8 | 88.2 | 0 | 0 | yes | no gap | valid |
| timing | ts | warm | 2 | 0 | 2026-12-13T02:26:14Z | 187 | 6 | 89.6 | 0 | 0 | yes | no gap | valid |
| timing | ts | parse | 2 | 0 | 2026-12-13T02:29:21Z | 172 | 6 | 274.9 | 1 | 0 | yes | no gap | valid |
| timing | py | warm | 2 | 0 | 2026-12-13T02:32:13Z | 257 | 8 | 39.0 | 0 | 0 | yes | no gap | valid |
| timing | py | parse | 2 | 0 | 2026-12-13T02:36:30Z | 217 | 7 | 44.0 | 0 | 0 | yes | no gap | valid |
| timing | ts | warm | 3 | 0 | 2026-12-13T02:40:07Z | 187 | 7 | 42.9 | 0 | 0 | yes | no gap | valid |
| timing | ts | parse | 3 | 0 | 2026-12-13T02:43:14Z | 173 | 6 | 38.8 | 0 | 0 | yes | no gap | valid |
| timing | py | warm | 3 | 0 | 2026-12-13T02:46:07Z | 256 | 9 | 37.2 | 0 | 0 | yes | no gap | valid |
| timing | py | parse | 3 | 0 | 2026-12-13T02:50:23Z | 218 | 7 | 43.8 | 0 | 0 | yes | no gap | valid |
| timing | ts | warm | 4 | 0 | 2026-12-13T02:54:01Z | 186 | 6 | 39.7 | 0 | 0 | yes | no gap | valid |
| timing | ts | parse | 4 | 0 | 2026-12-13T02:57:07Z | 174 | 6 | 42.3 | 0 | 0 | yes | no gap | valid |
| timing | py | warm | 4 | 0 | 2026-12-13T03:00:01Z | 257 | 9 | 126.7 | 1 | 0 | yes | no gap | valid |
| timing | py | parse | 4 | 0 | 2026-12-13T03:04:18Z | 219 | 8 | 81.2 | 0 | 0 | yes | no gap | valid |
| timing | ts | warm | 5 | 0 | 2026-12-13T03:07:57Z | 187 | 6 | 246.4 | 1 | 0 | yes | no gap | valid |
| timing | ts | parse | 5 | 0 | 2026-12-13T03:11:04Z | 174 | 6 | 140.4 | 1 | 0 | yes | no gap | valid |
| timing | py | warm | 5 | 0 | 2026-12-13T03:13:58Z | 254 | 8 | 141.8 | 1 | 0 | yes | no gap | valid |
| timing | py | parse | 5 | 0 | 2026-12-13T03:18:12Z | 218 | 7 | 148.8 | 1 | 0 | yes | no gap | valid |
