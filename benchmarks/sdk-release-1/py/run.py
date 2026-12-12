# Copyright (c) 2026 Tymofii Pidlisnyi
# SPDX-License-Identifier: Apache-2.0
#
# Python runner for the SDK benchmark. Measures agent-passport-system as installed
# from PyPI with py/install.sh (hash-locked). One process = one repetition. Same
# fixtures, expectations, modes, boundaries and batch rule as ts/run.mjs.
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

import re
import socket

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
if mode not in ("diagnostic", "timing") or boundary not in ("warm", "parse"):
    sys.exit("usage: python py/run.py <config.json> <diagnostic|timing> <warm|parse> <out.json>")
config = json.loads(Path(config_path).read_text())
manifest = json.loads((ROOT / "fixtures/manifest.json").read_text())
NOW = manifest["evaluation_time"]
KEYS = {f"{k['id']}|{k['verification_method']}": k["public_key"] for k in manifest["keys"]}
DIAG = mode == "diagnostic"
counts = {"key": 0, "revocation": 0}

def refuse(msg):
    print(f"refusing to run: {msg}", file=sys.stderr)
    sys.exit(2)


def git(*args):
    try:
        return subprocess.check_output(["git", *args], cwd=ROOT, text=True).strip()
    except Exception:
        return None


def cpu_model():
    try:
        if platform.system() == "Darwin":
            return subprocess.check_output(["sysctl", "-n", "machdep.cpu.brand_string"], text=True).strip()
        for line in Path("/proc/cpuinfo").read_text().splitlines():
            if line.startswith("model name"):
                return line.split(":", 1)[1].strip()
    except Exception:
        pass
    return None


GIT_HEAD = git("rev-parse", "HEAD")
GIT_DIRTY = bool(git("status", "--porcelain", "--", "."))
# Host identity, built the same way in both runners so configurations can be bound to it.
HOST = {"hostname": socket.gethostname(), "cpu_model": cpu_model(), "os": platform.system(), "arch": platform.machine()}
if "language" in config and config["language"] != "py":
    refuse(f"configuration is for language {config['language']}")
if "boundary" in config and config["boundary"] != boundary:
    refuse(f"configuration is for boundary {config['boundary']}, not {boundary}")
if "runner_commit" in config and (config["runner_commit"] != GIT_HEAD or GIT_DIRTY):
    refuse(f"configuration is bound to runner commit {config['runner_commit']}, tree is at {GIT_HEAD}{' with uncommitted changes' if GIT_DIRTY else ''}")
if "host" in config and any(config["host"].get(k) != HOST[k] for k in HOST):
    refuse(f"configuration is bound to host {config['host']}, this is {HOST}")


def norm(name):
    return re.sub(r"[-_.]+", "-", name).lower()


# Installation provenance: py/install.sh must have built this environment fresh from the
# hash lock, and the installed distributions must be exactly the locked versions.
LOCK_BYTES = (ROOT / "py/requirements.lock").read_bytes()
LOCK_SHA = hashlib.sha256(LOCK_BYTES).hexdigest()
PINS = {norm(m.group(1)): m.group(2) for m in re.finditer(r"^([A-Za-z0-9_.-]+)==([^ \\\n]+)", LOCK_BYTES.decode(), re.M)}
_rec_path = Path(sys.prefix) / "aps-bench-installed-wheels.json"
INSTALLED_RECORD = json.loads(_rec_path.read_text()) if _rec_path.exists() else None
INSTALLED = {norm(d.metadata["Name"]): d.version for d in md.distributions() if norm(d.metadata["Name"]) != "pip"}
if not isinstance(INSTALLED_RECORD, dict) or not INSTALLED_RECORD.get("fresh_environment"):
    refuse("no current installation record in this environment; create a new one with py/install.sh")
if INSTALLED_RECORD.get("lock_sha256") != LOCK_SHA:
    refuse("installation record was made from a different requirements.lock")
if INSTALLED != PINS:
    refuse(f"installed distributions {INSTALLED} differ from the lock {PINS}")
_wheel_keys = {norm(w["file"].split("-")[0]) + "==" + w["file"].split("-")[1] for w in INSTALLED_RECORD.get("wheels", [])}
if _wheel_keys != {f"{k}=={v}" for k, v in PINS.items()}:
    refuse("recorded wheels do not match the locked versions")

for cp in config["points"]:
    n = cp.get("samples", config.get("samples"))
    if not isinstance(n, int) or n < 1:
        sys.exit(f"point {cp['id']}: no concrete sample count in {config_path}")
    if "batch" in cp and (not isinstance(cp["batch"], int) or cp["batch"] < 2):
        sys.exit(f"point {cp['id']}: batch must be an integer of at least 2")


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


# json.loads on bytes decodes UTF-8 itself, so decoding is inside the timed call.
decode = json.loads

PARSE_NOT_APPLICABLE = {
    "O1a": "a bare signature check takes key, message and signature bytes, not a JSON record",
    "O3a": "store access takes an identifier already held by the caller, not a JSON record",
}


def setup(point, raw, inst):
    op = point["op"]
    if op == "O1a":
        prep = [(VerifyKey(bytes.fromhex(i["public_key"])), i["message"].encode(), bytes.fromhex(i["signature"])) for i in inst]

        def run(x):
            try:
                x[0].verify(x[1], x[2])
                return True
            except Exception:
                return False
        return {"warm": lambda k: run(prep[k]), "parse": None, "check": lambda r, k: {"verified": r}}
    if op == "O1b":
        def run(i):
            kw = {"boundary_identity": i["boundary_identity"]} if i["receipt"]["issuer"] == i["boundary_identity"] else {}
            return verify_receipt_v1(i["receipt"], resolve_receipt_key, **kw)
        return {"warm": lambda k: run(inst[k]), "parse": lambda k: run(decode(raw[k])), "check": lambda r, k: {"status": r["status"]}}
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
        return {"warm": lambda k: run(inst[k]), "parse": lambda k: run(decode(raw[k])), "check": check}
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
        return {"warm": lambda k: run(inst[k]), "parse": lambda k: run(decode(raw[k])), "check": check}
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
            ids = [i["delegation"]["delegation_id"] for i in inst]
            return {"warm": lambda k: (store.tracks(ids[k]), store.get(ids[k])), "parse": None,
                    "check": lambda r, k: {"tracks": r[0], "has_record": r[1] is not None}}
        if op == "O3b":
            run = lambda i: verify_authority_revocation(i["revocation"], i["delegation"], resolve_verification_key=resolve_key)
            return {"warm": lambda k: run(inst[k]), "parse": lambda k: run(decode(raw[k])), "check": lambda r, k: {"state": r.state}}
        resolver = create_authority_revocation_resolver(store, resolve_verification_key=resolve_key)
        return {"warm": lambda k: resolver(inst[k]["delegation"]), "parse": lambda k: resolver(decode(raw[k])["delegation"]),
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


# GC events are counted synchronously by a gc callback, inside the measured loop.
gc_events = [0]
gc.callbacks.append(lambda phase, info: gc_events.__setitem__(0, gc_events[0] + (phase == "start")))
pc = time.perf_counter_ns
overhead = []
for _ in range(10000):
    a = pc(); b = pc(); overhead.append(b - a)
timer_step = min(v for v in overhead if v > 0)


def noop(k):
    return k


for _i in range(20000):
    noop(_i)
empty = []
for _i in range(10000):
    a = pc(); noop(_i & 63); b = pc(); empty.append(b - a)


out = {
    "runner": "py/run.py", "mode": mode, "boundary": boundary, "config": config["name"],
    "environment": {
        "python": sys.version, "implementation": platform.python_implementation(),
        "platform": platform.platform(), "machine": platform.machine(), "processor": platform.processor(),
        "cpus": os.cpu_count(), "loadavg_start": os.getloadavg(),
        "package": {"name": "agent-passport-system", "version": md.version("agent-passport-system")},
        "host": HOST,
        "distributions": sorted(f"{k}=={v}" for k, v in INSTALLED.items()),
        "installation_record": INSTALLED_RECORD,
        "requirements_lock_sha256": LOCK_SHA,
        "pynacl": md.version("pynacl"),
        "libsodium": nacl.bindings.sodium_version_string().decode() if hasattr(nacl.bindings, "sodium_version_string") else "unavailable: not exposed by this PyNaCl binding",
        "runner_commit": GIT_HEAD, "runner_dirty": GIT_DIRTY,
        "manifest_sha256": hashlib.sha256((ROOT / "fixtures/manifest.json").read_bytes()).hexdigest(),
        "config_sha256": hashlib.sha256(Path(config_path).read_bytes()).hexdigest(),
        "command": " ".join(sys.argv),
    },
    "clock_overhead_ns": stats(overhead),
    "timer_step_min_ns": timer_step,
    "empty_operation_ns": stats(empty),
    "gc_observation": "gc.callbacks start events during the measured loop",
    "config_bound": all(k in config for k in ("language", "boundary", "runner_commit", "host")),
    "points": [],
}

for cp in config["points"]:
    point = next((p for p in manifest["points"] if p["id"] == cp["id"]), None)
    if point is None:
        sys.exit(f"point {cp['id']} is not in the fixture manifest")
    if boundary == "parse" and point["op"] in PARSE_NOT_APPLICABLE:
        out["points"].append({"id": point["id"], "op": point["op"], "params": point["params"],
                              "boundary_not_applicable": PARSE_NOT_APPLICABLE[point["op"]]})
        continue
    file_bytes = (ROOT / "fixtures" / point["id"] / "instances.jsonl").read_bytes()
    if hashlib.sha256(file_bytes).hexdigest() != point["file_sha256"]:
        refuse(f"fixture {point['id']} does not match its manifest digest")
    raw = [line for line in file_bytes.split(b"\n") if line]
    inst = [json.loads(b) for b in raw]
    ctx = setup(point, raw, inst)
    call = ctx["warm"] if boundary == "warm" else ctx["parse"]
    W, M = point["warmup_instances"], point["measured_instances"]
    B = cp.get("batch", 1)
    expected = point["expected"]
    tw = pc(); w = 0
    while w < cp.get("warmup_calls_py", config["warmup_calls_py"]) or (pc() - tw) < config["warmup_ms"] * 1_000_000:
        call(w % W); w += 1
    n = cp.get("samples", config.get("samples"))
    if DIAG and config.get("diagnostic_max_samples"):
        n = min(n, config["diagnostic_max_samples"])
    calls = n * B
    samples = [0] * n; results = [None] * calls; which = [0] * calls
    kc = [0] * calls if DIAG else None; rc = [0] * calls if DIAG else None
    g0 = gc_events[0]; t_start = pc()
    if B == 1:
        for s in range(n):
            k = W + (s % M)
            if DIAG:
                counts["key"] = 0; counts["revocation"] = 0
            t0 = pc(); r = call(k); t1 = pc()
            samples[s] = t1 - t0; results[s] = r; which[s] = k
            if DIAG:
                kc[s] = counts["key"]; rc[s] = counts["revocation"]
    else:
        for s in range(n):
            base = s * B
            if DIAG:
                for j in range(B):
                    counts["key"] = 0; counts["revocation"] = 0
                    k = W + ((base + j) % M); results[base + j] = call(k); which[base + j] = k
                    kc[base + j] = counts["key"]; rc[base + j] = counts["revocation"]
                continue
            t0 = pc()
            for j in range(B):
                results[base + j] = call(W + ((base + j) % M))
            t1 = pc()
            samples[s] = (t1 - t0) / B
            for j in range(B):
                which[base + j] = W + ((base + j) % M)
    wall = pc() - t_start
    gcn = gc_events[0] - g0
    bad = 0; examples = []
    for c in range(calls):
        m = mismatch(expected, ctx["check"](results[c], which[c]))
        if m:
            bad += 1
            if len(examples) < 3:
                examples.append({"call": c, "instance": which[c], "issues": m})
    entry = {
        "id": point["id"], "op": point["op"], "params": point["params"], "expected": expected,
        "expected_source": point["expected_source"], "instance_bytes": point["instance_bytes"],
        "warmup_calls": w, "wall_ns": wall, "gc_events": gcn,
        "correctness": {"checked": calls, "mismatches": bad, "examples": examples, "valid_run": bad == 0},
    }
    if B == 1:
        entry["sample_unit"] = "one call"
        entry["first_use"] = stats(samples[:min(M, n)])
        entry["repeated"] = stats(samples[min(M, n):])
        entry["all"] = stats(samples)
    else:
        entry["sample_unit"] = f"batch mean per call over {B} consecutive calls"
        entry["batch"] = B
        entry["first_use"] = None
        entry["first_use_note"] = "not separable in batch mode: the first batch contains the first use of every measured instance"
        entry["all"] = None if DIAG else stats(samples)
        if not DIAG:
            # Empty batch reference for this point: the same loop, the same index computation
            # and the same result store, around a call that does nothing. Never subtracted.
            sink = [None] * calls; es = [0] * n
            for s in range(n):
                base = s * B
                t0 = pc()
                for j in range(B):
                    sink[base + j] = noop(W + ((base + j) % M))
                t1 = pc()
                es[s] = (t1 - t0) / B
            entry["empty_batch_reference"] = {"sample_unit": entry["sample_unit"], "per_call_ns": stats(es), "checksum": len(sink)}
            del sink
    if DIAG:
        def dist(a):
            d = {}
            for v in a:
                d[str(v)] = d.get(str(v), 0) + 1
            return d
        entry["resolver_calls"] = {"key": dist(kc), "revocation": dist(rc)}
    if config.get("keep_raw") and not DIAG:
        entry["raw_samples_ns"] = samples
    out["points"].append(entry)
    del results, which

out["environment"]["loadavg_end"] = os.getloadavg()
Path(out_path).write_text(json.dumps(out, indent=1) + "\n")
bad = [p["id"] for p in out["points"] if "correctness" in p and not p["correctness"]["valid_run"]]
print(f"{mode}/{boundary}: {len(out['points'])} points, invalid runs: {', '.join(bad) if bad else 'none'}")
sys.exit(1 if bad else 0)
