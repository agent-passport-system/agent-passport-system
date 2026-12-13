#!/bin/bash
# Creates a NEW virtual environment and installs agent-passport-system 5.0.1 with its
# dependencies from PyPI under the hash lock in py/requirements.lock.
#
# The environment must not exist yet, and pip installs with --no-index from the wheels
# just downloaded under --require-hashes, so those wheels are the only possible source.
# After installing, the script checks that the installed distributions are exactly the
# locked versions and records the lock digest and every wheel's name and sha256 in the
# environment. py/run.py refuses to run without that record or when it disagrees.
#
# Usage: py/install.sh <new-venv-dir>      (PYTHON selects the interpreter, default python3.12)
set -euo pipefail
cd "$(dirname "$0")/.."
PY=${PYTHON:-python3.12}
VENV=${1:?usage: py/install.sh <new-venv-dir>}
if [ -e "$VENV" ]; then echo "refusing: $VENV already exists; install.sh only builds a fresh environment" >&2; exit 2; fi
"$PY" -m venv "$VENV"
W=$(mktemp -d)
"$VENV/bin/python" -m pip download --quiet --disable-pip-version-check --require-hashes --only-binary :all: -r py/requirements.lock -d "$W"
"$VENV/bin/python" -m pip install --quiet --disable-pip-version-check --no-index --find-links "$W" --require-hashes -r py/requirements.lock
"$VENV/bin/python" - "$W" <<'PYEOF'
import datetime, hashlib, importlib.metadata as md, json, pathlib, re, sys
norm = lambda n: re.sub(r"[-_.]+", "-", n).lower()
w = pathlib.Path(sys.argv[1])
lock = pathlib.Path("py/requirements.lock").read_bytes()
pins = {norm(m.group(1)): m.group(2) for m in re.finditer(r"^([A-Za-z0-9_.-]+)==([^ \\\n]+)", lock.decode(), re.M)}
installed = {norm(d.metadata["Name"]): d.version for d in md.distributions() if norm(d.metadata["Name"]) != "pip"}
if installed != pins:
    sys.exit(f"installed distributions {installed} differ from the lock {pins}")
wheels = [{"file": p.name, "sha256": hashlib.sha256(p.read_bytes()).hexdigest()} for p in sorted(w.iterdir())]
if {norm(x["file"].split("-")[0]) + "==" + x["file"].split("-")[1] for x in wheels} != {f"{k}=={v}" for k, v in pins.items()}:
    sys.exit("downloaded wheels do not match the locked versions")
rec = {"created_utc": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"),
       "fresh_environment": True, "install_source": "pip --no-index from wheels downloaded with --require-hashes",
       "lock_sha256": hashlib.sha256(lock).hexdigest(), "python": sys.version.split()[0],
       "pip": md.version("pip"), "wheels": wheels, "installed": sorted(f"{k}=={v}" for k, v in installed.items())}
(pathlib.Path(sys.prefix) / "aps-bench-installed-wheels.json").write_text(json.dumps(rec, indent=1) + "\n")
print(f"installed and recorded {len(wheels)} wheels")
PYEOF
