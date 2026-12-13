# Verification benchmark: agent-passport-system 9.0.5 (npm) and 5.0.1 (PyPI), round 3

Measured on 2026-12-13 on a MacBook Air M3 (Mac15,12, fanless, 8 cores, 16 GB), running on battery power. Method:
`../../METHOD.md` (r5). Runner commit `d9988ebc87f286b5e8e024002e364939c13e4b12`, clean tree. Fixture manifest
`b9d38957779d6736a58891b4a497dfc4dab86aa9906e48957041058c8b6e4a7d`.

These are single-threaded measurements of SDK verification calls on the stated inputs. They are not gateway latency,
production latency or throughput under concurrency, and they say nothing about other hardware or about any security
property.

## Deviation from the protocol

The experimental protocol specified AC power at measurement start. Due to a defect in the wait-mode preflight check,
measurement began on battery power. All 163 recorded machine samples indicate battery operation, with low power mode
disabled and no reported thermal or performance warnings. The effect of battery operation on the measured latencies was
not evaluated.

These results are therefore an observed baseline on battery power, not a baseline obtained under the originally
specified conditions. Details: `decisions/ROUND-3-POWER-DEVIATION.md`. In wait mode the preflight checked power only when the round was
armed, 62 minutes before measuring began. A recheck immediately before measuring is recorded for benchmark
maintenance and is not part of this round.

## Software

| | TypeScript | Python |
|---|---|---|
| Package | agent-passport-system 9.0.5 from npm, integrity sha512-NHiiB2ND8Ub91GN4DswUPBtUbPlfVuBzyK9DC6SRQ7K+T4KhTNtWTFuQNGaftFLmp3MXhAO4loJ4Tm6C9ulpbA==, matching package-lock.json | agent-passport-system 5.0.1 from PyPI, installed with pip --no-index from wheels downloaded with --require-hashes, lock sha256 e9d0346e294309411297ef136c2934f890b90d4a67d84e0f86bf9c2c2d3f2635 |
| Runtime | Node v24.11.1, V8 13.6.233.10-node.28, OpenSSL 3.5.4 | CPython 3.12.13, PyNaCl 1.6.2, base58 2.1.1, cffi 2.1.1 |
| OS | Darwin 27.2.0 arm64 | macOS 27.2.1 arm64 |

TypeScript and Python use different Ed25519 backends and runtimes. As METHOD.md requires, they are reported in
separate tables and are not compared with each other.

## Execution and eligibility

One diagnostic process per language and boundary, then five timing repetitions, alternating language and boundary
within each repetition: 24 processes from 02:00:35Z to 03:21:50Z, all exit 0. Correctness: every result was checked
against its expected outcome after the timed loop, 86,168,845 checked calls with 0 mismatches.

The disturbance criteria were written before the round (`decisions/ROUND-3-CRITERIA.md`, amended before measurement in
`decisions/ROUND-3-CRITERIA-AMENDMENT-1.md`): a process is disturbed by any sleep or wake event in its interval, or by
competing CPU of at least one full core in two consecutive 30 s samples, and unverified if the power log or the CPU
sampler does not cover it. Under these criteria all 4 diagnostics and all 20 timing processes are valid
(`decisions/ROUND-3-ELIGIBILITY-r2.md`, built by `decisions/round3_eligibility.py`). Revision 1 of that report is kept
unchanged beside it.

Repetition 5 overlapped a periodic competing workload: every other 30 s sample shows the macOS file provider process at
100 to 102% CPU, the samples between at 5 to 15%. This establishes a periodic workload, not its duration or duty
cycle, and it did not meet the two-consecutive-samples rule. The eligibility and sensitivity decisions were made before
any measured performance outcome was examined. Process wall times were available during that review.

## Analyses

Both analyses use the predefined scripts at the runner commit, unchanged: `summarize.mjs --require-bound`, then
`analyze.mjs`. Per METHOD.md section 7, every number is a per repetition statistic or a range over repetition medians.
Nothing is pooled across repetitions.

| Analysis | Repetitions | Timing processes | Results |
|---|---|---|---|
| Primary, predefined criteria | 1 to 5 | 20 | `RESULTS-primary-reps1-5.md` |
| Sensitivity, periodic workload in rep 5 | 1 to 4 | 16 | `RESULTS-sensitivity-reps1-4.md` |

Excluding repetition 5 does not reverse any reported finding. Rep 5's median falls outside the range of reps 1 to 4 in
57 of 122 points, by at most 3.61%, in both directions. This does not establish that the competing activity had no
effect. The median of repetition medians moves by more than 1% in 3 points, all TypeScript batch points of a few
nanoseconds. The largest, o3a-untracked-s10 at 18.13%, already ranges from 14.4 to 29.8 ns across reps 1 to 4 and is
reported as a point of limited measurement stability, not a precise estimate. `decisions/ROUND-3-SENSITIVITY.txt` also
lists ratios between the two languages, computed only to check that adding rep 5 kept the matched repetition structure
intact (largest endpoint movement 0.364 absolute, 3.25% relative). They are not a comparison of the languages.

Drift check (exploratory): repetition medians in execution order. One of 122 points is monotonic over five repetitions
in the primary analysis, and 9 of 122 over four in the sensitivity analysis. Under exchangeable observations without
ties about 2 and 10 would be expected. This is a screen for systematic drift, not proof of environmental stability.

## Selected results, prepared objects (warm boundary)

Ranges over the five repetition medians. Full tables, p95, p99, first use, GC events and the parsing boundary are in
the results files.

TypeScript, agent-passport-system 9.0.5:

| Point | What is verified | Repetition medians |
|---|---|---|
| o1a | one Ed25519 signature, crypto baseline, not an SDK number | 67.29 to 67.88 µs |
| o2-d1-valid | delegation chain, depth 1 | 327.04 to 330.46 µs |
| o2-d16-valid | delegation chain, depth 16 | 5.21 ms |
| ceiling-o2-d256 | delegation chain, depth 256 | 83.46 to 84.04 ms |
| o4-decision | receipt with policy decision | 339.25 to 340.33 µs |
| o3c-active-s10 | revocation lookup, active delegation, store of 10 | 6.54 to 6.63 µs |

Python, agent-passport-system 5.0.1:

| Point | What is verified | Repetition medians |
|---|---|---|
| o1a | one Ed25519 signature, crypto baseline, not an SDK number | 479.33 to 483.96 µs |
| o2-d1-valid | delegation chain, depth 1 | 797.46 to 824.17 µs |
| o2-d16-valid | delegation chain, depth 16 | 12.77 to 13.15 ms |
| ceiling-o2-d256 | delegation chain, depth 256 | 207.29 to 210.56 ms |
| o4-decision | receipt with policy decision | 1.26 to 1.29 ms |
| o3c-active-s10 | revocation lookup, active delegation, store of 10 | 59.88 to 60.83 µs |

Delegation chain verification grows about linearly with depth in both packages across the tested depths 1, 2, 4, 8,
16 and 256. The median of the repetition medians in TypeScript goes from 0.328 ms at depth 1 to 5.21 ms at depth 16
and 83.60 ms at depth 256, and in Python from 0.823 ms to 13.12 ms and 210.27 ms. A chain of depth d has d records and
d signatures.

Batch points (o3a, store access only) report the mean latency per call over batches of 1,000 calls, in nanoseconds,
next to an empty batch reference that is never subtracted. They are not individual call latencies.

## Evidence

- `round-3-raw-redacted.tar.gz`: every result and record file of the round except the macOS power log, with the
  hostname redacted (`REDACTIONS.md`). Running `summarize.mjs --require-bound` and `analyze.mjs` on its contents
  reproduces `RESULTS-primary-reps1-5.md` exactly apart from the title line.
- `derived/`: summary.json and analysis.json for both analyses. `configs/`: the four run configurations, redacted.
- `decisions/`: criteria, amendment, both eligibility revisions, the power deviation report, the sensitivity comparison
  and the scripts that produced them.
- `SHA256-original.txt`: digests of the unredacted files as recorded. `SHA256SUMS`: digests of every file published here.

Earlier rounds are kept unpublished: round 1 was disturbed by a concurrent session and lid sleep, round 2 was
cancelled. Neither contributes any number here.

## Reproduce

From `benchmarks/sdk-release-1` at the runner commit:

    npm ci
    py/install.sh .venv
    node gen/generate.mjs full-round-1.json
    node gen/make-configs.mjs calibration full-round-1.json calibration.json
    ./run-round.sh out/calibration 2 calibration.json calibration.json calibration.json calibration.json
    node summarize.mjs out/calibration
    node gen/make-configs.mjs run full-round-1.json calibration.json out/calibration/summary.json out/calibration/configs
    C=out/calibration/configs
    ./run-round.sh out/round 5 $C/run-ts-warm.json $C/run-ts-parse.json $C/run-py-warm.json $C/run-py-parse.json
    node summarize.mjs out/round --require-bound
    node analyze.mjs out/round

Configurations are bound to the host, so a run on another machine needs its own calibration. To recheck these results
without running anything, extract the archive and run the last two commands on the extracted directory.

Author-run on one machine. Not independently reproduced.
