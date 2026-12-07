# Verification record: admission-2026-12-15

Bundle: `bundles/admission-2026-12-15/` (6 files listed in its `MANIFEST.json`). Built with the producer in this directory, unchanged from `d9348d1`, on agent-passport-system v8.0.1. This record sits outside the bundle so that the manifest covers only the bundle.

## Our verifier (`verify.ts` in this directory)

- `run-cases.sh` at `2026-12-15T14:00:00.000Z` with after-expiry `2026-12-18T00:00:00.000Z`: baseline passes, the eight tampered cases are refused on their expected checks.
- Passes at `2026-12-07T23:00:00.000Z`, `2026-12-16T22:00:00.000Z` and `2026-12-17T23:59:59.999Z`. Refuses at `2026-12-07T22:59:59.999Z` and `2026-12-18T00:00:00.000Z` (`time_and_revocation_at_instant`).
- Regenerating the bundle with the producer command in `MANIFEST.json` gives byte-identical files.

## Independent verifier (Kuang Mi)

- Source: `verifier.py` from https://github.com/probityai/agent-evidence-vectors/issues/352#issuecomment-7180802372 (posted 2026-11-26), extracted from the comment's listing.
- SHA-256: `ac106b43e7b45ccd8df83e67dc3bafcc65ea25373542eb09613c45bfb29dacd5`, matching the digest stated in that comment. 451 lines. Imports the standard library and `cryptography` (49.0.0 here). Run with `python3 -I verifier.py <case-dir> --consumed-at <instant> --json`.
- The verifier needs PIC-side files. The case directory used placeholder `pic-proposal.json`, `pic-verification.json`, `handoff-issuance.json`, `handoff-evaluation.json` and `pic-keys.json`, marked as placeholders, naming this bundle's `approval_ref` and `decision_id`. The result therefore covers the APS side only.
- ESTABLISHED at `2026-12-07T23:00:00.000Z`, `2026-12-15T14:00:00.000Z`, `2026-12-16T22:00:00.000Z` and `2026-12-17T23:59:59.999Z`. `REFUSED:APPROVAL_AFTER_CONSUMPTION` at `2026-12-07T22:59:59.999Z`. `REFUSED:DECISION_EXPIRED_AT_CONSUMPTION` at `2026-12-18T00:00:00.000Z`. These are agreements at the tested instants, not over every instant of the window.

## Trust packet isolation

The previous bundle (`admission-2026-12-01` at `d9348d1`) and this one use the same key ID labels with different public keys. Each bundle was checked with the other bundle's `trust/aps-consumption.json`:

- Our verifier refuses both swaps with `signature_invalid` on the approval and the intent (besides the manifest hash mismatch), including at `2026-12-08T12:00:00.000Z`, when both key sets are inside their validity times.
- Kuang Mi's verifier, which does not read the manifest, refuses both swaps with `REFUSED:INTENT_NOT_VALID` (intent receipt check against the trust keys), at `2026-12-02T12:00:00.000Z`, `2026-12-08T12:00:00.000Z` and `2026-12-15T14:00:00.000Z`.

Times in the bundle are fixture times chosen on the producer command line, not independently established real-world issuance times.
