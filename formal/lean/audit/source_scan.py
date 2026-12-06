#!/usr/bin/env python3
"""Source-token scan for constructs that never reach the Lean environment (so Audit.lean
cannot see them): anything inside an `example` or other anonymous command, in the root file
APSFormal.lean or in any model file, nested directories included.
Comments and string literals are stripped first (nested block comments handled). Prints
SOURCE-FORBIDDEN lines and a SOURCE-SCAN-END summary line; exit 1 if any finding, 2 if a
listed module file is unreadable. Also lists *.lean files under APSFormal that the root
module does not import (they would escape both the build and the audit)."""
import re, sys, os

FORBIDDEN = ["sorry", "axiom", "unsafe", "partial", "opaque", "implemented_by", "extern",
             "native_decide", "ofReduceBool", "trustCompiler", "run_cmd", "run_elab",
             "run_meta", "initialize", "builtin_initialize", "csimp"]
TOK = re.compile(r"(?<![\w.'«])(" + "|".join(FORBIDDEN) + r")(?![\w'»])")

def strip(src):
    out, i, n, depth = [], 0, len(src), 0
    while i < n:
        c = src[i]
        if depth:
            if src.startswith("/-", i): depth += 1; i += 2
            elif src.startswith("-/", i): depth -= 1; i += 2
            else:
                out.append("\n" if c == "\n" else " "); i += 1
        elif src.startswith("/-", i):
            depth = 1; i += 2
        elif src.startswith("--", i):
            while i < n and src[i] != "\n": i += 1
        elif c == '"':
            out.append('"'); i += 1
            while i < n and src[i] != '"':
                if src[i] == "\\": i += 1
                out.append("\n" if i < n and src[i] == "\n" else " "); i += 1
            out.append('"'); i += 1
        else:
            out.append(c); i += 1
    return "".join(out)

def main(root):
    """Scans the root file APSFormal.lean and EVERY .lean file under APSFormal/ (nested
    directories included). Module names come from the path (APSFormal/A/B.lean is APSFormal.A.B).
    A file not imported, directly or through another scanned file, by the root is reported."""
    rc, findings, files = 0, 0, 0
    lib = os.path.join(root, "APSFormal")
    root_path = os.path.join(root, "APSFormal.lean")
    mods = {}  # module name -> path relative to root
    for dp, dn, fn in os.walk(lib):
        dn.sort()
        for f in sorted(fn):
            if f.endswith(".lean"):
                rel = os.path.relpath(os.path.join(dp, f), root)
                mods["APSFormal." + rel[len("APSFormal/"):-5].replace(os.sep, ".")] = rel
    def read(rel):
        try:
            return open(os.path.join(root, rel), encoding="utf-8").read()
        except OSError as e:
            print(f"SOURCE-UNREADABLE {rel}: {e}"); return None
    stripped = {}
    for rel in ["APSFormal.lean"] + [mods[m] for m in sorted(mods)]:
        raw = read(rel)
        if raw is None:
            rc |= 2; continue
        files += 1
        stripped[rel] = strip(raw)
    imp = lambda rel: set(re.findall(r"^\s*import\s+(APSFormal(?:\.\w+)+)", stripped.get(rel, ""), re.M))
    # transitive closure of imports starting at the root file
    seen, todo = set(), list(imp("APSFormal.lean"))
    while todo:
        m = todo.pop()
        if m in seen: continue
        seen.add(m)
        if m in mods: todo.extend(imp(mods[m]))
    for m in sorted(imp("APSFormal.lean") - set(mods)):
        print(f"SOURCE-MISSING-MODULE {m} imported but no file"); rc |= 2
    for m in sorted(set(mods) - seen):
        print(f"SOURCE-UNIMPORTED {mods[m]} is not imported (directly or transitively) by APSFormal.lean"); findings += 1
    for rel, text in stripped.items():
        for ln, line in enumerate(text.split("\n"), 1):
            for m in TOK.finditer(line):
                print(f"SOURCE-FORBIDDEN {rel}:{ln}: {m.group(1)}"); findings += 1
    if findings: rc |= 1
    print(f"SOURCE-SCAN-END files={files} root_scanned={'APSFormal.lean' in stripped} modules={len(mods)} reachable={len(seen & set(mods))} findings={findings} rc={rc}")
    return rc

if __name__ == "__main__":
    sys.exit(main(sys.argv[1]))
