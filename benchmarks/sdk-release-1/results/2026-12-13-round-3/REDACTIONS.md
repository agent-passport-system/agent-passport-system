# Redactions

Applied to every published file that contained them, before computing SHA256SUMS:

- The machine hostname is replaced by `redacted-host`.
- The home directory path `/Users/<user>/` is replaced by `/Users/redacted/`.
- In both eligibility reports, the author's private working path of `round3_eligibility.py` is replaced by its
  published location, `decisions/round3_eligibility.py`. The script itself is unchanged.

The macOS power log of the round (`power-window-20261212T192150.log`, 10627 entries) is withheld because it lists the
personal applications that were active. Its sleep and wake findings are in `decisions/ROUND-3-ELIGIBILITY-r2.md`, and
its digest is in `SHA256-original.txt`. Nothing else is removed or changed. The original files are kept by the author.
