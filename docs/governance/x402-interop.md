# x402 v1 interop

This module binds APS V2 governance to x402 — Coinbase's HTTP-native payments protocol that turns the long-dormant `402 Payment Required` status into a working machine-payments rail. The pin lives in `X402_VERSION = 1` (see `src/v2/payment-rails/x402/types.ts`). Bump it when the wire shapes change.

Reference: [github.com/coinbase/x402](https://github.com/coinbase/x402), `specs/x402-specification-v1.md`.

## What x402 is

x402 is a 402-challenge / EIP-3009-authorization / on-chain-settlement round-trip carried over HTTP. A resource server returns `402 Payment Required` with a body that lists one or more `PaymentRequirements` (scheme, network, asset, amount, payTo). The client signs an EIP-3009 `transferWithAuthorization` off-chain and resends the request with an `X-PAYMENT` header. A facilitator service `/verify`s the signature and `/settle`s the on-chain transfer; the resource server records the resulting transaction hash.

The deployed surface is narrow today: scheme `'exact'`, networks `base`/`base-sepolia` (plus a few additions per the open `X402Network` union), asset USDC. The protocol is forward-compatible with new schemes and assets via the open string union — new networks bolt on without an SDK upgrade.

## x402 vs other rails

x402 sits below the AP2/ACP/MPP layer. Where AP2 carries a mandate, ACP runs a checkout session, and MPP is method-agnostic at the HTTP-auth layer, x402 commits to a specific settlement substrate (EIP-3009 stablecoin transfer through a facilitator). It is the chain-rooted leaf in the rails stack — useful when the resource server wants the strongest possible audit trail (an actual on-chain tx) at the cost of locking in to EVM + facilitator trust.

APS treats x402 like any other binding rail: gate the requirements against a delegation, sign the receipt over the settled transaction. The crosswalk is narrower than MPP's because x402's wire shape exposes fewer governance hooks.

## Boundary

This adapter binds APS V2 governance at the rail surface:

- **Invoice creation** (`createInvoice`): build an `X402PaymentRequirements` valid as a 402 response body. Caches it under an invoice id so the resource server can reassemble the wire body.
- **Verify-then-settle** (`submitPayment`): drive the facilitator `/verify` and `/settle` calls in sequence; flip the cached invoice to `confirmed`, `failed` or `settlement_unknown`; return an `X402SubmitOutcome` for caller-side receipt or denial minting. Switch on `outcome.settlement` (`settled`, `refused`, `unknown`, `not_attempted`). `unknown` means the settle call threw, or its answer left the result open, and the payment may have settled: mint no denial, release no budget reservation and issue no replacement invoice until `resolveSettlement` or the configured `settlementResolver` gives a definite result. The facilitator adapter must throw when it does not know the result and return `success: false` only for a definite refusal. A `success: false` answer that names a transaction, or whose reason is `settlement_pending`, leaves the invoice in `settlement_unknown` with the reported transaction in `metadata.reported_tx_hash`. This includes a transaction the facilitator reports as reverted, which `resolveSettlement` then closes as not settled. The reported transaction is a statement by the facilitator, and the rail does not check it. The rail cannot detect a lost result that arrives as `success: false` with an empty transaction and another reason, so the adapter must throw for it. A success answer whose transaction is missing, is not a 32-byte hex hash, or is already attributed to another invoice also leaves the invoice in `settlement_unknown`. This is local attribution: hashes are compared in lowercase, and the rail does not check the chain. Invoice state is in memory. Without an `attemptStore`, an attempt in progress is lost on restart. With one, `recoverOpenAttempts` loads each open attempt as `settlement_unknown`, without any transaction the facilitator had reported. Loading an attempt does not resolve it: that needs a `settlementResolver` or a `resolveSettlement` call that has the definite result.
- **Wallet revocation** (`revokeWallet`): tracks revoked wallet ids in-memory.

The adapter does NOT run the facilitator, sign EIP-3009 authorizations, submit on-chain transactions, implement the X-PAYMENT header transport, or persist invoice state. Those are caller and facilitator responsibilities.

## Surface

```ts
createX402Rail(config)                                 // → X402PaymentRail
rail.createInvoice(opts)                               // → PaymentInvoice
rail.checkStatus(invoiceId)                            // → PaymentInvoice
rail.submitPayment(invoiceId, payload)                 // → X402SubmitOutcome
rail.verifyTransaction(txHash, expectedAmount?)        // → VerifyTransactionResult
rail.resolveSettlement(invoiceId, resolution)          // → PaymentInvoice (only from settlement_unknown)
rail.recoverOpenAttempts()                             // → string[] (invoice ids loaded from config.attemptStore)
rail.revokeWallet(walletId)                            // → boolean
rail.getRequirements(invoiceId)                        // → X402PaymentRequirements | undefined
```

Constants exposed for grounding: `DEFAULT_FACILITATOR_URL` (Coinbase CDP facilitator base URL, requires CDP API keys), `USDC_BASE_MAINNET`, `USDC_BASE_SEPOLIA`.

## V2Delegation → x402 crosswalk

x402 has no native authorization envelope analogous to AP2 mandates or MPP allowed-methods — `PaymentRequirements` is a server-issued amount-and-recipient quote. The crosswalk is therefore minimal: the rail maps a delegation's spend cap into the per-invoice `maxAmountRequired`, and the caller is responsible for clamping `createInvoice({ amount_base_units })` to whatever cap `resolveSpendLimitCents(delegation)` reports.

| APS `V2Delegation` field | x402 surface | Notes |
|---|---|---|
| `scope.action_categories` | gate input — caller checks for `'commerce'` / `'commerce.payment'` before invoice mint | not enforced inside the rail; gating is caller responsibility |
| `scope.resource_limits.spend_limit_cents` (number) | invoice `amount_base_units` cap | tier-1: canonical numeric (resolver default) |
| `scope.resource_limits['commerce.spend_limit']` (number) | invoice `amount_base_units` cap | tier-2: AP2-mandate alias, honored via `resolveSpendLimitCents` |
| `scope.constraints.spend_limit_cents` (string) | invoice `amount_base_units` cap | tier-3: string fallback, parsed via `Number()` |
| `scope.constraints.allowed_currencies` (CSV) | rail-level check against `config.currency` | currency pinning lives in the rail config, not per-invoice |
| `policy_context.valid_until` (ISO 8601) | caller compares against invoice `expires_at` and `requirements.maxTimeoutSeconds` | rail does not auto-derive expiry from delegation |

`resolveSpendLimitCents` is the single source of truth — see `src/v2/payment-rails/scope-resolution.ts`. The same three-tier resolver chain is used by AP2, ACP, MPP, and Stripe-Issuing, so a delegation that satisfies one rail's cap satisfies x402's cap.

## Denial vocabulary

x402 inherits the foundation Tier-1 denial taxonomy (see `docs/governance/payment-rails-denial-vocabulary.md`): `delegation_expired`, `spend_limit_exceeded`, `currency_mismatch`, `wallet_revoked`, `rail_error`. There is no Tier-2 x402 extension yet — verify/settle failures surface as the foundation `rail_error` reason with the facilitator's `invalidReason` or `errorReason` echoed in `reason_detail`. If x402 grows its own first-class failure semantics (e.g. distinct `nonce_already_used` vs `insufficient_funds` taxonomies on the APS side), a Tier-2 extension lands here.

## Signing

Ed25519 over RFC 8785 JCS canonical bytes, identical to AP2 / ACP / MPP / Stripe-Issuing conventions. The rail itself does not sign APS receipts — `submitPayment` returns an `X402SubmitOutcome` and the caller mints the signed `PaymentReceipt` (with `tx_proof` set to `outcome.transaction`) or `PaymentDenial` (with `denial_reason: 'rail_error'`) so the issuer key never leaves the caller's process.

The wire-level x402 signature is the EIP-712 / EIP-3009 signature over the transfer authorization; that's a secp256k1 signature owned by the payer's wallet, orthogonal to the APS Ed25519 audit signature.

## Recovery of unresolved settlement attempts

The rail keeps invoices in memory. A process that stops while a settle request is in progress loses the invoice, the payload and the fact that the request was sent.

`config.attemptStore` lets a restarted process find those attempts. It is an interface the caller implements over its own storage. It does not make payment processing durable and it does not give exactly-once settlement. It recovers attempts whose result is not known.

- `recordAttempt` runs after verify and before the settle request. If it rejects, the rail throws, makes no settle call and leaves the invoice pending.
- `closeAttempt` runs when the invoice reaches `confirmed` or `failed`. An attempt whose result is unknown stays open.
- `listOpenAttempts` returns the attempts that were recorded and not closed.

### Startup

With a store configured, `submitPayment` throws until `recoverOpenAttempts()` has completed on that instance. Call it before serving requests. The check is for the first successful recovery on the instance. A later call that fails does not close `submitPayment` again.

```ts
const rail = createX402Rail({ ...config, attemptStore, settlementResolver })
const recovered = await rail.recoverOpenAttempts()  // throws: do not serve payments
// each id in `recovered` is now in settlement_unknown
```

Recovery loads each open attempt and puts its invoice in `settlement_unknown`. It makes no settle call, and `submitPayment` refuses an invoice in that status, so a recovered attempt cannot lead to a second settle request through the rail. `checkStatus` with a `settlementResolver`, or `resolveSettlement`, then gives each one its definite result and closes the attempt.

If recovery throws, nothing was loaded and `submitPayment` stays refused. Recovery checks each record before loading any: the invoice id must match the invoice inside the record, the authorization fields and the payment requirements must be present, the start time must be a timestamp, and two open records for one invoice must be identical.

### What a store must guarantee

- One open record per invoice id. `recordAttempt` for an invoice that already has an open record replaces that record as a whole. A write can be stored and still reject, for example when the acknowledgement is lost. The rail then leaves the invoice pending, and a retry writes again for the same invoice, possibly with a different payload.
- Once `recordAttempt` resolves, `listOpenAttempts` returns exactly the record that was passed in, until it is closed.
- Records are plain JSON data. Recovery compares two records for one invoice as JSON text, so the same content with a different key order counts as a conflict and recovery refuses it.

A record can exist for an attempt whose settle request was never sent, when the write was stored and then rejected and nobody retried. Recovery loads it as `settlement_unknown`, and the resolver or the operator closes it as not settled.

### Stored authorizations

The record holds the signed payment authorization. A facilitator can still execute it until `validBefore`. Treat the store like a credential store: restrict who can read it, keep records out of application logs, and delete closed records when your retention rules allow. An unresolved attempt stays in the store past the life of the process that wrote it.

### What this does not cover

- An invoice that was created and never reached the settle step is not stored. After a restart it is unknown to the rail, and no settle request was made for it.
- Closed invoices and transaction attribution stay in memory. A restarted instance does not know which transactions earlier instances attributed, so the rule of one invoice per transaction holds within one process only.
- The store does not coordinate two instances that run at the same time. Two instances must not accept `submitPayment` for the same invoice.
- The store is trusted for content. Recovery checks that a record is whole and refers to one invoice. It does not detect a store that returns a different, well formed authorization.
- If `closeAttempt` fails, the invoice keeps its result, the attempt stays open, and the next recovery asks the resolver again. The error text is kept in `metadata.settlement_attempt_close_error`.

## Limitations

| Limitation | Why | Workaround |
|---|---|---|
| Settlement is asynchronous and facilitator-trusted | The rail returns success after `/settle` reports `success=true`, but on-chain finality lags. | Caller waits for chain finality before downstream actions that depend on irreversibility. |
| Single facilitator per rail instance | `config.facilitatorVerify` / `config.facilitatorSettle` are pinned at construction; no automatic failover. | Caller wraps multiple facilitators with their own routing/fallback inside the closures. |
| In-memory invoice cache | Invoice → requirements lookup is `Map`-based and process-local. | `config.attemptStore` lets a restarted process recover unresolved settlement attempts (see above). Other invoice state, including transaction attribution, stays process-local. |
| `sendPayment` is unsupported | x402 is a pull protocol from the resource server's perspective. | Outbound payments use a different rail (nano, MPP, etc.); calling `sendPayment` throws. |
| No native multi-network policy | The rail is pinned to a single `network` per instance. | Construct one rail per network and route at the gateway layer. |
| EIP-3009 signature shape is fixed | Only the `'exact'` scheme is wired. | New schemes (`upto`, etc., when standardized) require an `X402_VERSION` bump and a scheme dispatch in `submitPayment`. |

## Pinned version

```ts
export const X402_VERSION = 1 as const
```

Defined in `src/v2/payment-rails/x402/types.ts`. Carried into every `X402VerifyRequest` / `X402SettleRequest` and into the fixture `META.json` (`x402_version: 1`). Bump when the wire shapes change incompatibly.

## Out of scope

These all live in the private gateway integration layer or in community tooling.

- Facilitator implementation (`/verify` and `/settle` HTTP endpoints).
- On-chain settlement primitive (the rail talks to a facilitator; it does not broadcast transactions itself).
- Smart-wallet flows (ERC-4337 paymasters, session keys, batched settlement).
- X-PAYMENT header HTTP transport (base64 framing, encoding, decoding).
- EIP-3009 authorization signing (the payer's wallet does that off-chain).
- Multi-rail routing and cost optimization.
- Dispute, refund, and chargeback orchestration.
