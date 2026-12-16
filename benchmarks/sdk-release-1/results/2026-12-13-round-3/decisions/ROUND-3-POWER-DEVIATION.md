# Round 3 ran on battery: start condition not met at measurement start (found 2026-12-13 07:45 PT)

Found while preparing the publication package, after the analysis was accepted. No result was re-examined.

## Facts (machine.log, bench-round.sh, round-3-wrapper.log)

- ROUND-3-CRITERIA.md lists "AC power" among the start conditions.
- bench-round.sh checks AC power and the lid once, right after taking the lock (line 23, `pmset -g batt | grep -q
  "AC Power"`), then waits for stable load. In wait mode it does not check power again before measuring.
- Round 3 was armed at 2026-12-13T00:58:32Z and passed that check. It waited 62 minutes for stable load and started
  measuring at 02:00:35Z.
- machine.log has 163 samples from 02:00:35Z to the end. All 163 say "Now drawing from 'Battery Power'", discharging,
  battery 100% at the start and 64% at the end. None says AC Power. The charger was disconnected during the wait.
- In all 163 samples: lowpowermode 0, "No thermal warning level has been recorded", "No performance warning level has
  been recorded".
- Round 1 machine.log shows a mix (89 samples on AC, 89 on battery).

## What this means

The measurement ran under a condition the protocol excluded. The disturbance criteria (sleep, competing CPU) and the
eligibility table do not test power source, so the eligibility report did not catch it, and neither did my review or
GPT's. The machine reported no low power mode and no thermal or performance warning throughout. Whether battery power
changed any measured value on this machine is not established by these logs.

## Correction

On 2026-12-12 I told Tima the round "refuses to start on battery". That was wrong for wait mode: the check runs only
when the round is armed.

## Open decision for GPT and Tima

Whether round 3 stays the published baseline with this deviation disclosed, or the start condition counts as unmet.
Nothing is published until that is decided. For future rounds, bench-round.sh should recheck AC power and lid
immediately before measuring and record power source as a disturbance criterion.
