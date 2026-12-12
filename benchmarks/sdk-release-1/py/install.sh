#!/bin/bash
# Creates a virtual environment and installs agent-passport-system 5.0.1 with its
# dependencies from PyPI under the hash lock in py/requirements.lock, then records the
# file name and sha256 of every wheel it installed. py/run.py copies that record into
# each run's environment.
#
# Usage: py/install.sh [venv-dir]      (PYTHON selects the interpreter, default python3.12)
set -euo pipefail
cd "$(dirname "$0")/.."
PY=${PYTHON:-python3.12}
VENV=${1:-.venv}
"$PY" -m venv "$VENV"
W=$(mktemp -d)
"$VENV/bin/python" -m pip download --quiet --disable-pip-version-check --require-hashes --only-binary :all: -r py/requirements.lock -d "$W"
"$VENV/bin/python" -m pip install --quiet --disable-pip-version-check --no-index --find-links "$W" --require-hashes -r py/requirements.lock
"$VENV/bin/python" - "$W" <<'PYEOF'
import hashlib, json, pathlib, sys
w = pathlib.Path(sys.argv[1])
rec = [{"file": p.name, "sha256": hashlib.sha256(p.read_bytes()).hexdigest()} for p in sorted(w.iterdir())]
(pathlib.Path(sys.prefix) / "aps-bench-installed-wheels.json").write_text(json.dumps(rec, indent=1) + "\n")
print(f"installed and recorded {len(rec)} wheels")
PYEOF
