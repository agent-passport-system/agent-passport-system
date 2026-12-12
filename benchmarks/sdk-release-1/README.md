# SDK benchmark, release 1

Measures verification in the released agent-passport-system packages: 9.0.5 on npm and 5.0.1 on PyPI. The method is in METHOD.md. All keys and fixtures here are test material derived from a published label and authorize nothing.

Setup:

    npm ci                                   # installs agent-passport-system 9.0.5 from npm
    python3.12 -m venv .venv && .venv/bin/pip install -r py/requirements.txt
    node gen/generate.mjs pilot.json         # regenerates fixtures/, same bytes every time

Runs (one process is one repetition):

    node ts/run.mjs pilot.json diagnostic warm out/ts-diag-warm.json
    node ts/run.mjs pilot.json timing warm out/ts-timing-warm-1.json
    .venv/bin/python py/run.py pilot.json diagnostic warm out/py-diag-warm.json
    .venv/bin/python py/run.py pilot.json timing warm out/py-timing-warm-1.json

Use `parse` in place of `warm` for the boundary that includes JSON parsing. A runner exits with status 1 if any point's results did not match its expectation in cases.json.

Pilot timing runs, three repetitions of both languages and both boundaries:

    ./run-pilot.sh pilot-2                   # writes out/pilot-2/, with machine state in runs.log
    node summarize.mjs out/pilot-2 full-round-1.json

summarize.mjs writes summary.json (per repetition statistics, repetition medians and their range, nothing pooled) and budget.json (estimated measurement time for the proposed full round in full-round-1.json, from the pilot on the machine that ran it).
