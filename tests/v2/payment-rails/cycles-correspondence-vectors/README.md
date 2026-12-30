# Cycles correspondence vectors

Language-neutral cases for the receipt to envelope correspondence rule that `agent-passport-system` applies to Cycles permit and release receipts.

The rule: when an envelope is supplied, a permit receipt must cite a reserve envelope and a release receipt must cite a release envelope, and the envelope must name the receipt's own `reservation_id`. A permit has two more conditions: the reserve must not be a dry run, because a dry run reserves nothing, and its decision must be the one the permit states. Amount, unit, action and server identity are not compared. Denial receipts get no correspondence check. The hash binding and the envelope's own signature are checked first, so a tampered envelope reports `EVIDENCE_REF_HASH_MISMATCH`, not a correspondence result.

## Format

`vectors.json` holds `cases`. Each case has:

- `id` and `description`
- `verifier`: `permit`, `release` or `denial`
- `receipt`: the signed APS receipt
- `envelope`: the full Cycles evidence envelope, passed to the verifier as the supplied evidence
- `expected`: `{ "valid": true, "evidence_authenticity": "signature_valid" }`, or `{ "valid": false, "reason": "...", "detail_prefix": "..." }` where `detail_prefix` is how the failure detail starts (the field that failed)

The reasons are `EVIDENCE_CORRESPONDENCE_MISMATCH`, `EVIDENCE_CORRESPONDENCE_FIELD_MISSING` and `EVIDENCE_REF_HASH_MISMATCH`.

The unaltered envelopes come from `../cycles-fixtures/02-reserve-allow.json`, `../cycles-evidence-vectors/04-reserve-allow-with-caps.json`, `../cycles-evidence-vectors/05-commit-success.json` and `../cycles-evidence-vectors/06-release-success.json`, signed by the Cycles server. Cases that alter an envelope re-sign it with a test-only key, so the hash and signature checks pass and the failure reaches the correspondence check. Both keys are derived from fixed seeds in `generate.ts`, are published, and protect nothing.

## Use

`../cycles-correspondence-vectors.test.ts` runs every case against this SDK. Another implementation can load `vectors.json` and compare its own verdicts. Each receipt carries the `issued_at` it was signed at, so verify at a fixed time shortly after it, as the test does with one minute. A verifier with a receipt age limit will otherwise refuse every case once the vectors are older than that limit. Regenerate with `npx tsx tests/v2/payment-rails/cycles-correspondence-vectors/generate.ts` only when the rule changes. Existing cases are kept byte for byte and new ones are added. `--all` makes every case again with new `receipt_id` and `issued_at` values.

Version 1 adds the dry run and decision cases, and the two conditions behind them. They are not in 10.0.4 or earlier, where `sdk_rule_since` refers to the rule for stage and reservation. The first 13 cases are those of version 0.
