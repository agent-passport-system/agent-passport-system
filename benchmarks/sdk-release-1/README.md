# SDK benchmark, release 1

Measures verification in the released agent-passport-system packages: 9.0.5 on npm and 5.0.1 on PyPI. The method is in METHOD.md. All keys and fixtures here are test material derived from a published label and authorize nothing.

Setup on the measuring host:

    npm ci                                   # agent-passport-system 9.0.5 from npm, integrity pinned in package-lock.json
    py/install.sh .venv                      # new environment only; 5.0.1 and dependencies from PyPI under the hash lock py/requirements.lock
    node gen/generate.mjs full-round-1.json  # fixtures/, the same bytes every time

Host calibration, then executable configurations:

    node gen/make-configs.mjs calibration full-round-1.json calibration.json
    ./run-round.sh out/calibration 2 calibration.json calibration.json calibration.json calibration.json
    node summarize.mjs out/calibration
    node gen/make-configs.mjs run full-round-1.json calibration.json out/calibration/summary.json out/calibration/configs

The last step writes run-ts-warm.json, run-ts-parse.json, run-py-warm.json and run-py-parse.json, each with a concrete sample count and batch setting for every point, and budget.json. The full round then runs as:

    C=out/calibration/configs
    ./run-round.sh out/round-1 5 $C/run-ts-warm.json $C/run-ts-parse.json $C/run-py-warm.json $C/run-py-parse.json
    node summarize.mjs out/round-1 --require-bound

run-round.sh runs one diagnostic process per configuration first, then the timing repetitions, and records machine state before and after every process. A runner exits with status 1 if any result did not match its expectation in cases.json, and with status 2 if its configuration lacks a concrete sample count for any point.

The pilot (pilot.json, run-pilot.sh) ran at commit 159acc1 against that commit's fixtures. It is kept as a record and does not run against the current fixtures.
