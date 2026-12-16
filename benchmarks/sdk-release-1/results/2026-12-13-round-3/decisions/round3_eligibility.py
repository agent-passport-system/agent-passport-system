"""Round 3 eligibility from environment and execution evidence only.
Reads processes.jsonl, the power-window log and competing-cpu.log. Never opens a timing or diagnostic result file.
Criteria: out/ROUND-3-CRITERIA.md (0d86f03e...) and out/ROUND-3-CRITERIA-AMENDMENT-1.md (e598d7ad...)."""
import json, re, sys, glob, statistics
from datetime import datetime, timezone, timedelta
R = sys.argv[1]
def z(s): return datetime.strptime(s, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc)
procs = [json.loads(l) for l in open(f"{R}/processes.jsonl") if l.strip()]
plog = glob.glob(f"{R}/power-window-*.log"); assert len(plog) == 1
lines = open(plog[0]).read().splitlines()
m = re.match(r"# pmset -g log window (\S+ \S+) to (\S+ \S+) \(local time\)", lines[0]); assert m
tz = timedelta(hours=-8)
def loc(s): return (datetime.strptime(s, "%Y-%m-%d %H:%M:%S") - tz).replace(tzinfo=timezone.utc)
pw_from, pw_to = loc(m.group(1)), loc(m.group(2))
events = []  # (time, kind, literal) for power events named by the criteria
lit = 0
for l in lines[1:]:
    mm = re.match(r"(\d{4}-\d\d-\d\d \d\d:\d\d:\d\d) ([+-]\d{4}) (\S+)\s+(.*)", l)
    if not mm: continue
    t = datetime.strptime(mm.group(1) + " " + mm.group(2), "%Y-%m-%d %H:%M:%S %z").astimezone(timezone.utc)
    cat, rest = mm.group(3), mm.group(4)
    hits = [w for w in ("Entering Sleep", "DarkWake", "Wake") if w in l]
    if cat in ("Sleep", "Wake", "DarkWake") or hits:
        events.append((t, cat, hits, rest[:120]))
cpu = []
for l in open(f"{R}/competing-cpu.log"):
    mm = re.match(r"(\S+Z) competing_cpu=([\d.]+)", l)
    if mm: cpu.append((z(mm.group(1)), float(mm.group(2))))
cpu.sort()
GAP = timedelta(seconds=45)
def verify_cpu(a, b):
    before = [t for t, _ in cpu if t <= a]; after = [t for t, _ in cpu if t >= b]
    if not before or not after: return False, "no sample at or before start, or at or after end"
    span = [t for t, _ in cpu if before[-1] <= t <= after[0]]
    gaps = [(y - x).total_seconds() for x, y in zip(span, span[1:]) if y - x > GAP]
    return (not gaps), ("" if not gaps else f"sampler gap {max(gaps):.0f}s")
def sustained(a, b):
    s = [(t, v) for t, v in cpu if a <= t <= b]
    run = best = 0; peak = max([v for _, v in s], default=0.0)
    for _, v in s:
        run = run + 1 if v >= 100 else 0; best = max(best, run)
    return best >= 2, len(s), peak, best
rows = []
for p in procs:
    a, b = z(p["started"]), z(p["ended"])
    ev = [e for e in events if a <= e[0] <= b]
    pw_ok = pw_from <= a and b <= pw_to
    cpu_ok, cpu_note = verify_cpu(a, b)
    dist_cpu, n, peak, run = sustained(a, b)
    disturbed = bool(ev) or dist_cpu
    verified = pw_ok and cpu_ok
    status = "disturbed" if disturbed else ("unverified" if not verified else ("failed" if p["exit"] != 0 else "valid"))
    rows.append(dict(p, wall=(b - a).total_seconds(), samples=n, peak_cpu=peak, max_run_ge100=run,
                     power_events=len(ev), power_covered=pw_ok, cpu_note=cpu_note, status=status))
for g in {(r["lang"], r["boundary"]) for r in rows}:
    w = [r["wall"] for r in rows if (r["lang"], r["boundary"]) == g and r["phase"] == "timing"]
    med = statistics.median(w)
    for r in rows:
        if (r["lang"], r["boundary"]) == g and r["phase"] == "timing": r["flag_2x_median"] = r["wall"] > 2 * med
out = ["| Phase | Lang | Boundary | Rep | Exit | Started | Wall s | CPU samples | Peak competing CPU | Longest run >=100 | Power events | Power log covers | Sampler | Status |",
       "|---|---|---|---|---|---|---|---|---|---|---|---|---|---|"]
for r in rows:
    out.append(f"| {r['phase']} | {r['lang']} | {r['boundary']} | {r['rep']} | {r['exit']} | {r['started']} | {r['wall']:.0f}{' (>2x median)' if r.get('flag_2x_median') else ''} | {r['samples']} | {r['peak_cpu']:.1f} | {r['max_run_ge100']} | {r['power_events']} | {'yes' if r['power_covered'] else 'NO'} | {r['cpu_note'] or 'no gap'} | {r['status']} |")
diag = [r for r in rows if r["phase"] == "diagnostic"]
groups = {}
for r in rows:
    if r["phase"] == "timing": groups.setdefault((r["lang"], r["boundary"]), []).append(r)
eligible = all(r["status"] == "valid" for r in diag) and all(sum(r["status"] == "valid" for r in v) >= 4 for v in groups.values())
summ = [f"Diagnostics valid: {sum(r['status']=='valid' for r in diag)} of {len(diag)}"]
for g, v in sorted(groups.items()):
    summ.append(f"{g[0]} {g[1]}: {sum(r['status']=='valid' for r in v)} of {len(v)} timing repetitions valid, reps {[r['rep'] for r in v if r['status']=='valid']}")
pairs = sorted({r["rep"] for r in rows if r["phase"] == "timing"})
full = [k for k in pairs if all(any(r["rep"] == k and r["status"] == "valid" for r in v) for v in groups.values())]
summ.append(f"Repetitions valid in all four groups (complete pairs): {full}")
summ.append(f"Power events named by the criteria anywhere in the log: {len(events)}")
summ.append(f"Eligible as primary baseline: {'YES' if eligible else 'NO'}")
print("\n".join(summ)); print(); print("\n".join(out))
json.dump(rows, open(f"{R}/../ROUND-3-ELIGIBILITY.json", "w"), indent=1, default=str)
