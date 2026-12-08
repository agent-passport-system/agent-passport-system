#!/usr/bin/env python3
"""Strict validation of the env-stage and witness-stage output against the inventory.
Usage: validate_output.py <inventory> <env-output> <witness-output>
Requires, for the inventory's theorems and witnesses: exactly one record per expected
identifier, that record a success, no duplicate, no unexpected identifier, no unrecognized
line, summary lines whose fields equal what was counted, an rc field on each summary that
equals the status its own diagnostics give, and no expected theorem reported OK while a
forbidden or unchecked diagnostic names it. Prints VALIDATE-FAIL lines and a
VALIDATE-END line; exit 0 clean, 2 on any problem (a missing or malformed result is a result
that could not be checked)."""
import re, sys, collections

def lines(p):
    return [l for l in open(p, encoding="utf-8").read().split("\n") if l.strip() != ""]

def kv(s):
    return dict(re.findall(r"(\w+)=(\S+)", s))

def main(inv, envp, witp):
    bad = []
    def fail(m): bad.append(m); print("VALIDATE-FAIL " + m)
    thms, wits = [], []
    for l in open(inv, encoding="utf-8").read().split("\n"):
        t = l.strip().split(" ")
        if t[0] == "theorem" and len(t) == 2: thms.append(t[1])
        elif t[0] == "witness" and len(t) >= 3: wits.append(t[1])
    for what, xs in (("theorem", thms), ("witness", wits)):
        for x, n in collections.Counter(xs).items():
            if n > 1: fail(f"inventory lists {what} {x} {n} times")
    # ---- env output ----
    E = lines(envp)
    known = ("INVENTORY", "MODULES", "DECLARATIONS", "COMPILER-AUX-SKIPPED", "FORBIDDEN-CONSTRUCT",
             "FORBIDDEN-DEPENDENCY", "UNCHECKED", "THEOREM", "AUDIT-END", "AUDIT-ERROR")
    for l in E:
        if l.split(" ", 1)[0] not in known: fail(f"env: unrecognized line {l[:80]!r}")
    for key in ("INVENTORY", "MODULES", "DECLARATIONS", "AUDIT-END"):
        n = sum(1 for l in E if l.split(" ", 1)[0] == key)
        if n != 1: fail(f"env: expected exactly one {key} record, found {n}")
    if E and E[-1].split(" ", 1)[0] != "AUDIT-END": fail("env: AUDIT-END is not the last record")
    rec = collections.defaultdict(list)
    for l in E:
        p = l.split(" ")
        if p[0] == "THEOREM" and len(p) >= 3: rec[p[1]].append(p[2])
        elif p[0] == "THEOREM": fail(f"env: malformed THEOREM record {l[:80]!r}")
    for t in thms:
        r = rec.get(t, [])
        if len(r) == 0: fail(f"env: no result for expected theorem {t}")
        elif len(r) > 1: fail(f"env: duplicate results for {t}: {r}")
        elif r[0] != "OK": fail(f"env: {t} result is {r[0]}")
    for t in rec:
        if t not in thms: fail(f"env: unexpected theorem result for {t}")
    end = [kv(l) for l in E if l.startswith("AUDIT-END ")]
    if end:
        e = end[0]; ok_n = sum(1 for t in rec for s in rec[t] if s == "OK")
        unch = sum(1 for l in E if l.startswith("UNCHECKED ")) + sum(1 for l in E if l.startswith("THEOREM ") and l.split(" ")[2:3] == ["UNCHECKED"])
        forb = sum(1 for l in E if l.startswith("FORBIDDEN-CONSTRUCT ")) + sum(1 for l in E if l.startswith("THEOREM ") and l.split(" ")[2:3] == ["FORBIDDEN"])
        dep = sum(1 for l in E if l.startswith("FORBIDDEN-DEPENDENCY "))
        for k, v in (("theorems_expected", len(thms)), ("theorems_ok", ok_n),
                     ("forbidden_constructs_or_theorems", forb), ("forbidden_dependency_decls", dep), ("unchecked", unch)):
            if k not in e: fail(f"env: AUDIT-END lacks field {k}")
            elif e[k] != str(v): fail(f"env: AUDIT-END {k}={e[k]} but {v} counted/expected")
        want = (1 if forb + dep else 0) | (2 if unch else 0)
        if "rc" not in e: fail("env: AUDIT-END lacks field rc")
        elif e["rc"] != str(want): fail(f"env: AUDIT-END rc={e['rc']} but its diagnostics give rc={want}")
    # A theorem reported OK must not also be named by a forbidden or unchecked diagnostic.
    flagged = set()
    for l in E:
        p = l.split(" ")
        if p[0] in ("FORBIDDEN-DEPENDENCY", "UNCHECKED") and len(p) >= 2: flagged.add(p[1])
        elif p[0] == "FORBIDDEN-CONSTRUCT" and len(p) >= 3: flagged.add(p[2])
    for t in thms:
        if rec.get(t) == ["OK"] and t in flagged:
            fail(f"env: {t} is reported OK and also named by a forbidden or unchecked diagnostic")
    inv_rec = [kv(l) for l in E if l.startswith("INVENTORY ")]
    if inv_rec and inv_rec[0].get("theorems") != str(len(thms)): fail(f"env: INVENTORY theorems={inv_rec[0].get('theorems')} but inventory has {len(thms)}")
    # ---- witness output ----
    W = lines(witp)
    for l in W:
        if l.split(" ", 1)[0] not in ("WITNESS", "WITNESS-END"): fail(f"witness: unrecognized line {l[:80]!r}")
    if sum(1 for l in W if l.startswith("WITNESS-END ")) != 1: fail("witness: expected exactly one WITNESS-END")
    if W and not W[-1].startswith("WITNESS-END "): fail("witness: WITNESS-END is not the last record")
    wr = collections.defaultdict(list)
    for l in W:
        p = l.split(" ")
        if p[0] == "WITNESS" and len(p) >= 3: wr[p[1]].append(p[2])
    for w in wits:
        r = wr.get(w, [])
        if len(r) == 0: fail(f"witness: no result for expected witness {w}")
        elif len(r) > 1: fail(f"witness: duplicate results for {w}: {r}")
        elif r[0] != "OK": fail(f"witness: {w} result is {r[0]}")
    for w in wr:
        if w not in wits: fail(f"witness: unexpected witness result for {w}")
    wend = [kv(l) for l in W if l.startswith("WITNESS-END ")]
    if wend:
        e = wend[0]
        cnt = {s: sum(1 for w in wr for x in wr[w] if x == s.upper()) for s in ("ok", "failed", "unchecked")}
        for k, v in (("expected", len(wits)), ("ok", cnt["ok"]), ("failed", cnt["failed"]), ("unchecked", cnt["unchecked"])):
            if k not in e: fail(f"witness: WITNESS-END lacks field {k}")
            elif e[k] != str(v): fail(f"witness: WITNESS-END {k}={e[k]} but {v} counted/expected")
        want = (1 if cnt["failed"] else 0) | (2 if cnt["unchecked"] or not wits else 0)
        if "rc" not in e: fail("witness: WITNESS-END lacks field rc")
        elif e["rc"] != str(want): fail(f"witness: WITNESS-END rc={e['rc']} but its records give rc={want}")
    print(f"VALIDATE-END theorems_expected={len(thms)} witnesses_expected={len(wits)} problems={len(bad)}")
    return 2 if bad else 0

if __name__ == "__main__":
    sys.exit(main(*sys.argv[1:4]))
