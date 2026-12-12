# Copyright (c) 2026 Tymofii Pidlisnyi
# SPDX-License-Identifier: Apache-2.0
#
# Python runner for the SDK benchmark. Measures agent-passport-system as installed
# from PyPI (see requirements.txt). One process = one repetition. Same fixtures,
# same expectations and same modes as ts/run.mjs.
#
# Usage: python py/run.py <config.json> <diagnostic|timing> <warm|parse> <out.json>

import gc
import hashlib
import importlib.metadata as md
import json
import math
import os
import platform
import subprocess
import sys
import time
from pathlib import Path

import nacl
import nacl.bindings
from nacl.signing import VerifyKey
from agent_passport.receipt_core.receipt import verify_receipt_v1
from agent_passport.receipt_core.composite import verify_receipt_with_decision_v1
from agent_passport.v2.authority_delegation.verify import verify_authority_delegation_chain
from agent_passport.v2.authority_revocation import (
    InMemoryAuthorityRevocationStore, create_authority_revocation_resolver,
    record_authority_revocation, verify_authority_revocation,
)

ROOT = Path(__file__).resolve().parent.parent
config_path, mode, boundary, out_path = sys.argv[1:5]
assert mode in ("diagnostic", "timing") and boundary in ("warm", "parse"), __doc__
config = json.loads(Path(config_path).read_text())
manifest = json.loads((ROOT / "fixtures/manifest.json").read_text())
NOW = manifest["evaluation_time"]
KEYS = {f"{k['id']}|{k['verification_method']}": k["public_key"] for k in manifest["keys"]}
DIAG = mode == "diagnostic"
counts = {"key": 0, "revocation": 0}


def resolve_key(issuer, vm, issued_at=None):
    if DIAG:
        counts["key"] += 1
    return KEYS.get(f"{issuer}|{vm}", {"outcome": "not_found"})


def resolve_receipt_key(signer, key_id, issued_at=None):
    if DIAG:
        counts["key"] += 1
    return KEYS.get(f"{signer}|{key_id}")


def filler_id(i):
    return "sha256:" + hashlib.sha256(f"filler:{i}".encode()).hexdigest()


def setup(point, raw, inst):
    p, op = point["params"], point["op"]
    if op == "O1a":
        prep = [(VerifyKey(bytes.fromhex(i["public_key"])), i["message"].encode(), bytes.fromhex(i["signature"])) for i in inst]

        def run(x):
            try:
                x[0].verify(x[1], x[2])
                return True
            except Exception:
                return False

        def parse(k):
            i = json.loads(raw[k])
            return run((VerifyKey(bytes.fromhex(i["public_key"])), i["message"].encode(), bytes.fromhex(i["signature"])))
        return {"warm": lambda k: run(prep[k]), "parse": parse, "check": lambda r, k: {"verified": r}}
    if op == "O1b":
        def run(i):
            kw = {"boundary_identity": i["boundary_identity"]} if i["receipt"]["issuer"] == i["boundary_identity"] else {}
            return verify_receipt_v1(i["receipt"], resolve_receipt_key, **kw)
        return {"warm": lambda k: run(inst[k]), "parse": lambda k: run(json.loads(raw[k])), "check": lambda r, k: {"status": r["status"]}}
    if op == "O4":
        def run(i):
            kw = {"boundary_identity": i["boundary_identity"]}
            if "predecessor" in i:
                kw["predecessor"] = i["predecessor"]
            return verify_receipt_with_decision_v1(i["receipt"], i["evidence"], resolve_receipt_key, **kw)

        def check(r, k):
            return {
                "status": r.get("status"),
                "boundary_identity": (r.get("stage") or {}).get("boundary_identity"),
                "signer_authority": (r.get("receipt") or {}).get("signer_authority"),
                "decision_ref_bound": r.get("decision_ref_bound"),
                "decision_output_bound": r.get("decision_output_bound"),
                "temporal_relation_valid": r.get("temporal_relation_valid"),
                "predecessor_bound": r.get("predecessor_bound"),
                "receipt_status": (r.get("receipt") or {}).get("status"),
                "errors": r.get("errors") or [],
            }
        return {"warm": lambda k: run(inst[k]), "parse": lambda k: run(json.loads(raw[k])), "check": check}
    if op == "O2":
        store = InMemoryAuthorityRevocationStore()
        for i in inst:
            for d in i["tracked"]:
                store.track(d)
            for rv in i["revoked"]:
                record_authority_revocation(store, i["chain"][rv["delegation_index"]], rv["revocation"], resolve_verification_key=resolve_key)
        inner = create_authority_revocation_resolver(store, resolve_verification_key=resolve_key)

        def resolve_revocation(d):
            if DIAG:
                counts["revocation"] += 1
            return inner(d)
        issuer = inst[0]["trust_root_issuer"]

        def run(i):
            return verify_authority_delegation_chain(i["chain"], now=NOW, resolve_verification_key=resolve_key,
                                                     trust_root=lambda d: d["issuer"] == issuer, resolve_revocation=resolve_revocation)

        def check(r, k):
            f = r.failures[0] if r.failures else None
            idx = None
            if f is not None:
                idx = "leaf" if f.index == len(inst[k]["chain"]) - 1 else f.index
            return {"state": r.state, "first_failure": {"code": f.code, "index": idx} if f else None}
        return {"warm": lambda k: run(inst[k]), "parse": lambda k: run(json.loads(raw[k])), "check": check}
    if op.startswith("O3"):
        store = InMemoryAuthorityRevocationStore()
        working = sum(1 for i in inst if i["tracked"])
        for f in range(max(0, point["store_size"] - working)):
            store.track(filler_id(f))
        for i in inst:
            if i["tracked"]:
                store.track(i["delegation"]["delegation_id"])
            if i["revocation"]:
                record_authority_revocation(store, i["delegation"], i["revocation"], resolve_verification_key=resolve_key)
        if op == "O3a":
            run = lambda i: (store.tracks(i["delegation"]["delegation_id"]), store.get(i["delegation"]["delegation_id"]))
            return {"warm": lambda k: run(inst[k]), "parse": lambda k: run(json.loads(raw[k])),
                    "check": lambda r, k: {"tracks": r[0], "has_record": r[1] is not None}}
        if op == "O3b":
            run = lambda i: verify_authority_revocation(i["revocation"], i["delegation"], resolve_verification_key=resolve_key)
            return {"warm": lambda k: run(inst[k]), "parse": lambda k: run(json.loads(raw[k])), "check": lambda r, k: {"state": r.state}}
        resolver = create_authority_revocation_resolver(store, resolve_verification_key=resolve_key)
        return {"warm": lambda k: resolver(inst[k]["delegation"]), "parse": lambda k: resolver(json.loads(raw[k])["delegation"]),
                "check": lambda r, k: {"resolution": r}}
    raise ValueError(op)


def mismatch(expected, observed):
    out = []
    for k, v in expected.items():
        if k == "errors_include":
            if v not in (observed.get("errors") or []):
                out.append(f"errors lacks {v}")
            continue
        if json.dumps(observed.get(k)) != json.dumps(v):
            out.append(f"{k}: expected {json.dumps(v)}, got {json.dumps(observed.get(k))}")
    return out


def nearest_rank(s, q):
    return s[min(len(s) - 1, math.ceil(q * len(s)) - 1)]


def stats(samples):
    s = sorted(samples)
    if not s:
        return None
    return {"n": len(s), "median": nearest_rank(s, 0.5), "p95": nearest_rank(s, 0.95),
            "p99": nearest_rank(s, 0.99) if len(s) >= 1000 else None, "min": s[0], "max": s[-1]}


gc_events = [0]
gc.callbacks.append(lambda phase, info: gc_events.__setitem__(0, gc_events[0] + (phase == "start")))
pc = time.perf_counter_ns
overhead = []
for _ in range(10000):
    a = pc(); b = pc(); overhead.append(b - a)


# Empty operation: the same timed loop around a call that does nothing.
def noop(k):
    return k


for _i in range(20000):
    noop(_i)
empty = []
for _i in range(10000):
    a = pc(); noop(_i & 63); b = pc(); empty.append(b - a)

# Operations for which parsing JSON bytes is not a meaningful boundary.
PARSE_NOT_APPLICABLE = {
    "O1a": "a bare signature check takes key, message and signature bytes, not a JSON record",
    "O3a": "store access takes an identifier already held by the caller, not a JSON record",
}


def git(*args):
    try:
        return subprocess.check_output(["git", *args], cwd=ROOT, text=True).strip()
    except Exception:
        return None


out = {
    "runner": "py/run.py", "mode": mode, "boundary": boundary, "config": config["name"],
    "environment": {
        "python": sys.version, "implementation": platform.python_implementation(),
        "platform": platform.platform(), "machine": platform.machine(), "processor": platform.processor(),
        "cpus": os.cpu_count(), "loadavg_start": os.getloadavg(),
        "package": {"name": "agent-passport-system", "version": md.version("agent-passport-system")},
        "pynacl": md.version("pynacl"), "libsodium": nacl.bindings.sodium_version_string().decode() if hasattr(nacl.bindings, "sodium_version_string") else "unavailable: not exposed by this PyNaCl binding",
        "runner_commit": git("rev-parse", "HEAD"), "runner_dirty": bool(git("status", "--porcelain", "--", ".")),
        "manifest_sha256": hashlib.sha256((ROOT / "fixtures/manifest.json").read_bytes()).hexdigest(),
        "command": " ".join(sys.argv),
    },
    "clock_overhead_ns": stats(overhead),
    "empty_operation_ns": stats(empty),
    "points": [],
}

for cp in config["points"]:
    point = next(p for p in manifest["points"] if p["id"] == cp["id"])
    if boundary == "parse" and point["op"] in PARSE_NOT_APPLICABLE:
        out["points"].append({"id": point["id"], "op": point["op"], "params": point["params"],
                              "boundary_not_applicable": PARSE_NOT_APPLICABLE[point["op"]]})
        continue
    inst = json.loads((ROOT / "fixtures" / point["id"] / "instances.json").read_text())
    raw = [json.dumps(i, separators=(",", ":")) for i in inst]
    ctx = setup(point, raw, inst)
    call = ctx["warm"] if boundary == "warm" else ctx["parse"]
    W, M = point["warmup_instances"], point["measured_instances"]
    expected = point["expected"]
    tw = pc(); w = 0
    while w < cp.get("warmup_calls_py", config["warmup_calls_py"]) or (pc() - tw) < config["warmup_ms"] * 1_000_000:
        call(w % W); w += 1
    n = cp.get("samples", config["samples"])
    samples = [0] * n; results = [None] * n; which = [0] * n
    kc = [0] * n if DIAG else None; rc = [0] * n if DIAG else None
    g0 = gc_events[0]; t_start = pc()
    for s in range(n):
        k = W + (s % M)
        if DIAG:
            counts["key"] = 0; counts["revocation"] = 0
        t0 = pc(); r = call(k); t1 = pc()
        samples[s] = t1 - t0; results[s] = r; which[s] = k
        if DIAG:
            kc[s] = counts["key"]; rc[s] = counts["revocation"]
    wall = pc() - t_start
    bad = 0; examples = []
    for s in range(n):
        m = mismatch(expected, ctx["check"](results[s], which[s]))
        if m:
            bad += 1
            if len(examples) < 3:
                examples.append({"sample": s, "instance": which[s], "issues": m})
    entry = {
        "id": point["id"], "op": point["op"], "params": point["params"], "expected": expected,
        "expected_source": point["expected_source"], "instance_bytes": point["instance_bytes"],
        "warmup_calls": w, "wall_ns": wall, "gc_events": gc_events[0] - g0,
        "correctness": {"checked": n, "mismatches": bad, "examples": examples, "valid_run": bad == 0},
        "first_use": stats(samples[:min(M, n)]), "repeated": stats(samples[min(M, n):]), "all": stats(samples),
    }
    if DIAG:
        def dist(a):
            d = {}
            for v in a:
                d[str(v)] = d.get(str(v), 0) + 1
            return d
        entry["resolver_calls"] = {"key": dist(kc), "revocation": dist(rc)}
    if config.get("keep_raw"):
        entry["raw_samples_ns"] = samples
    out["points"].append(entry)

out["environment"]["loadavg_end"] = os.getloadavg()
Path(out_path).write_text(json.dumps(out, indent=1) + "\n")
bad = [p["id"] for p in out["points"] if "correctness" in p and not p["correctness"]["valid_run"]]
print(f"{mode}/{boundary}: {len(out['points'])} points, invalid runs: {', '.join(bad) if bad else 'none'}")
sys.exit(1 if bad else 0)
