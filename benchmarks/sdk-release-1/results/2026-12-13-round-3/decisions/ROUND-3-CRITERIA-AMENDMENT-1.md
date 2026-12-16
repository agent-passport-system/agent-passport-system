# Round 3 criteria, amendment 1 (written 2026-12-13 before any round 3 result exists)

Amends ROUND-3-CRITERIA.md (sha256 0d86f03ea428d36f6b531e16c7a007e5c12a238428e7e4410f6257e7e7e51cc7), which stays unchanged.
Source: GPT final review of Day 298, approved by Tima. Round 3 had not started measuring when this was written.

## Additions to the disturbance criteria
- Two consecutive competing-CPU samples identify sustained competing activity. They cannot exclude shorter disturbances
  between samples, and results are reported with that limit.
- A process is unverified if the competing-CPU sampler failed or left a gap during its interval, or if the power-window
  log does not cover the interval. Unverified is not clean.

## Acceptance rule (replaces the proposed validity rule in the original file)
A round is eligible for the primary baseline if every required diagnostic process is undisturbed and verified, and every
language and measurement boundary retains at least four of its five scheduled timing repetitions that satisfy the
predefined validity criteria.

Disturbed and unverified repetitions are excluded from the primary calculation but preserved and reported. Exclusion
decisions are made from environmental and execution evidence without considering the measured performance.

If any required diagnostic process is disturbed or unverified, or any measurement group retains fewer than four valid
repetitions, the round is not eligible as the primary baseline.

## Analysis constraints
- Where repetitions are paired across configurations or languages, comparative analysis preserves the pairing. Four valid
  observations in each of two groups are not necessarily four valid pairs.
- No selective rerun because a result is unexpectedly slow or fast.
