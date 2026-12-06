#!/usr/bin/env python3
"""Witness evaluation, kept apart from axiom inspection.

A witness is an anonymous `example ... := by decide` in the model sources. Lean keeps no
declaration for an example, so the environment audit cannot list it. For every `witness`
line of the inventory this script (1) finds exactly one example block in the named file that
contains every anchor, (2) copies its text VERBATIM into a named theorem in a scratch file
that imports the compiled library, (3) evaluates that file with `lake env lean` and records
the exit code. Anchor not found, anchor ambiguous, or Lean output other than silence is a
failure. Usage: witnesses.py <lean-dir> <inventory> <scratch-dir>"""
import hashlib, os, re, subprocess, sys

NS = {"TemporalLifecycle.lean": "open APS.Temporal",
      "TemporalAdmission.lean": "open APS.TemporalAdmission APS.Temporal"}

def norm(s): return re.sub(r"\s+", " ", s).strip()

def blocks(text):
    lines, out, i = text.split("\n"), [], 0
    while i < len(lines):
        if lines[i].startswith("example"):
            j = i
            while j < len(lines) and lines[j].strip() != "":
                j += 1
            out.append((i + 1, "\n".join(lines[i:j]))); i = j
        else:
            i += 1
    return out

def main(lean_dir, inv, scratch):
    os.makedirs(scratch, exist_ok=True)
    wits = []
    for l in open(inv, encoding="utf-8").read().split("\n"):
        if l.startswith("witness "):
            _, wid, fname, rest = l.split(" ", 3)
            wits.append((wid, fname, [norm(a) for a in rest.split(" @@ ")]))
    ok = failed = unchecked = 0
    for wid, fname, anchors in wits:
        path = os.path.join(lean_dir, "APSFormal", fname)
        try:
            src = open(path, encoding="utf-8").read()
        except OSError as e:
            print(f"WITNESS {wid} UNCHECKED cannot read {fname}: {e}"); unchecked += 1; continue
        hits = [(ln, b) for ln, b in blocks(src) if all(a in norm(b) for a in anchors)]
        if len(hits) != 1:
            print(f"WITNESS {wid} UNCHECKED {len(hits)} blocks in {fname} match the anchors (need exactly 1)")
            unchecked += 1; continue
        ln, b = hits[0]
        if not b.rstrip().endswith("by decide"):
            print(f"WITNESS {wid} UNCHECKED block at {fname}:{ln} does not end in 'by decide'"); unchecked += 1; continue
        thm = "theorem audit_witness_" + re.sub(r"\W", "_", wid) + b[len("example"):]
        f = os.path.join(scratch, f"W_{re.sub(r'[^A-Za-z0-9]', '_', wid)}.lean")
        open(f, "w", encoding="utf-8").write(f"import APSFormal\n{NS[fname]}\n\n{thm}\n")
        p = subprocess.run(["lake", "env", "lean", os.path.abspath(f)], cwd=lean_dir,
                           capture_output=True, text=True)
        out = (p.stdout + p.stderr).strip()
        h = hashlib.sha256(b.encode()).hexdigest()[:16]
        if p.returncode != 0 and "object file" in out and "does not exist" in out:
            print(f"WITNESS {wid} UNCHECKED compiled library missing (build failed): {out[:160]!r}"); unchecked += 1; continue
        if p.returncode == 0 and out == "":
            print(f"WITNESS {wid} OK source={fname}:{ln} block_sha256_16={h} lean_exit=0 output=none"); ok += 1
        else:
            print(f"WITNESS {wid} FAILED source={fname}:{ln} lean_exit={p.returncode} output={out[:300]!r}"); failed += 1
    rc = (1 if failed else 0) | (2 if unchecked or not wits else 0)
    print(f"WITNESS-END expected={len(wits)} ok={ok} failed={failed} unchecked={unchecked} rc={rc}")
    return rc

if __name__ == "__main__":
    sys.exit(main(*sys.argv[1:4]))
