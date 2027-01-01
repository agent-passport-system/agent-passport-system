# Files for the admission run of 12 to 13 January 2027

These are the APS inputs and the two handoff trust files for the run in vocabulary #193. The run covers admission only. No refund is executed and no handoff is signed.

## APS inputs, `admission-2027-01-12/`

Built with `producer.ts`, unchanged from `d9348d1`, on agent-passport-system v8.0.1. The six files and their digests are in `MANIFEST.json`.

| Value | Setting |
|---|---|
| `approval_ref` | `eb572c68330eacb963f80a413299839d13005496bfa793642eac25851692e104` |
| `decision_id` | `mdec_J01_20270112` |
| Approval valid | from 2027-01-01T19:00:00.000Z, until 2027-01-16T00:00:00.000Z |
| Test keys valid | from 2027-01-01T19:00:00.000Z, until 2027-01-19T00:00:00.000Z |

## Handoff trust files, `admission-2027-01-12-handoff/`

`trust/handoff-issuance.json` and `trust/handoff-evaluation.json` replace the two files that came from Probity for the December run. They keep the same fields and use a new test key. APS wrote them with `handoff-trust.ts`.

| File | SHA-256 |
|---|---|
| `trust/handoff-issuance.json` | `e2e42c93c08c9f1a8e53d392d840fb6c9c9cddc452b452efdf304ed75de0dd03` |
| `trust/handoff-evaluation.json` | `11cf9e554aeb501dea5916a17693c6be99f42c5301e5046a007202a9dd6cbe6f` |

The key is valid from 2027-01-01T19:00:00Z until 2027-01-19T00:00:00Z. The evaluation file accepts only the issuance file above, by its digest.

Command:

    node_modules/.bin/tsx examples/interop/refund-j01/handoff-trust.ts --out <dir> --seed j01-193-admission-20270112-PUBLIC-TEST-ONLY --evaluation-id eval-admission-2027-01-12 --selected-at 2027-01-01T19:00:00Z --not-before 2027-01-01T19:00:00Z --not-after 2027-01-19T00:00:00Z

## Checks

- `verify.ts` passes at the start and end of the run window, 2027-01-12T14:00:00.000Z and 2027-01-13T22:00:00.000Z. It also passes at the first and last millisecond of the approval. It refuses one millisecond before the approval was issued and at the moment it ends.
- `run-cases.sh` passes the untouched bundle and refuses its eight altered cases, each on the expected check.
- With the trust file from the December 15 bundle, `verify.ts` refuses the new inputs.
- Both commands give byte-identical files when run again.

APS ran these checks. Horizon's admission check has not run on these files, and the three PIC files don't exist yet.

Every key comes from the public seed above, so anyone can sign with it. The times are set on the command line and aren't independent evidence of when anything was issued.
