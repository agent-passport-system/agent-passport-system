#!/usr/bin/env python3
"""Source-token scan for constructs that never reach the Lean environment (so Audit.lean
cannot see them): anything inside an `example`, and any text the build log would miss.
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
    rc, findings, files = 0, 0, 0
    lib = os.path.join(root, "APSFormal")
    names = sorted(f for f in os.listdir(lib) if f.endswith(".lean"))
    root_src = strip(open(os.path.join(root, "APSFormal.lean"), encoding="utf-8").read())
    imported = set(re.findall(r"^\s*import\s+APSFormal\.(\w+)", root_src, re.M))
    for f in names:
        if f[:-5] not in imported:
            print(f"SOURCE-UNIMPORTED {f} is not imported by APSFormal.lean"); findings += 1
    for m in sorted(imported):
        if m + ".lean" not in names:
            print(f"SOURCE-MISSING-MODULE {m} imported but no file"); rc |= 2
    for f in names:
        try:
            raw = open(os.path.join(lib, f), encoding="utf-8").read()
        except OSError as e:
            print(f"SOURCE-UNREADABLE {f}: {e}"); rc |= 2; continue
        files += 1
        for ln, line in enumerate(strip(raw).split("\n"), 1):
            for m in TOK.finditer(line):
                print(f"SOURCE-FORBIDDEN {f}:{ln}: {m.group(1)}"); findings += 1
    if findings: rc |= 1
    print(f"SOURCE-SCAN-END files={files} imported_modules={len(imported)} findings={findings} rc={rc}")
    return rc

if __name__ == "__main__":
    sys.exit(main(sys.argv[1]))
