# Verification boundary

Verification APIs fall into two categories: authority-aware verification, where caller-supplied trust or expected context is part of the decision, and integrity verification, where an artifact is checked against information carried by that artifact. An integrity result does not authenticate the signer as authorized for a relying party. Applications making authorization decisions should use APIs that accept the required trust anchors or expected context.

## Authority-aware surfaces in this SDK

- **Passport verification.** `verifyPassport` establishes issuer authority only with a trusted-issuer input: `trustedIssuers`. The self-signed opt-in `allowSelfSigned` marks the result integrity-only and is not a substitute for issuer trust in an authorization gate. `checkPassportGate` and `assignRole` take the same input and pass it through.
- **Credential and presentation verification.** `verifyVC`, `verifyVerifiableCredential`, `verifyPresentation`, `verifyVerifiablePresentation` and `verifyCredentialResponse` bind the proof key to the identity the document claims. Presentations require a challenge at creation and the expected challenge at verification (`expectedChallenge`); the domain is signed, and a caller that relies on domain separation supplies `expectedDomain` to have it compared. The verifiers resolve `did:key` and the multibase `did:aps` form without an external resolver; other issuer or holder identifier methods are unresolved by this release and fail closed.
- **Policy receipt chain verification.** `verifyPolicyReceipt` takes the chain it verifies, `PolicyReceiptChainInputs`. `verifyPolicyReceiptEnvelope` is the envelope-only integrity check and must be named to get that answer.
- **Execution envelope verification.** `verifyExecutionEnvelope` takes `VerifyEnvelopeOptions`: `trustedSignerPublicKeys`, `originalDecision`, `evaluatorPublicKey`, the `expected` context, and optionally `maxDecisionAgeMs`.
- **Decision artifact verification.** `verifyDecisionArtifact` takes the three anchors and the original intent and decision.
- **Attribution consent verification.** `verifyAttributionConsent` and `checkArtifactCitations` require each party to be named by a self-certifying identifier that commits to the key beside it.
- **Governance changes.** `authorizeGovernanceTransition` takes the state in force, the policy and the time from the caller, and counts an approval only for the exact change it was signed for. It answers for that moment. Committing the change once, and following the committed rules while a process runs, belong to the application. See [Governance transitions](https://github.com/agent-passport-system/agent-passport-system/blob/main/docs/governance/transitions.md).
- **Cross-principal permits.** `checkDataFlow` takes `resolvePrincipalKey` when principal ids are names. An id that is itself a public key is its own binding.
- **Principal endorsements.** `verifyAgentIdentitySync` and `verifyAgentIdentity` report `principal_endorsed` only under `trustedPrincipals`.
- **Witness consensus.** `evaluateWitnessConsensus` counts only witnesses in the pool's `trustedWitnesses`, for the pool's own question. It does not establish that an answer is recent or still true.

## Results that need a second look

- **Governance artifacts.** `valid` from `loadGovernanceArtifact` means that the artifact passed the caller's policy. It does not mean that a change was authorized, and approvals passed to it are never counted. It does not read `effectiveFrom`, and it reads `createdAt` only when it compares two artifacts. `verifyApproval` and `checkHistoricalGovernanceApprovals` show who signed an artifact ID and a content hash, and nothing about the change. `checkGovernanceInForce` answers for the moment of the call.
- **Receipt context.** `verifyReceiptContext` reports `valid` when no check that ran failed. `coverage` is `complete` only when every check ran and passed, and `unresolved` names the ones that did not run. Neither verifies the delegation chain behind the receipt.
- **Task units.** `validateTaskUnit` checks signatures and the links between records under the operator the brief names. The caller compares that operator with its own record. It is not a full schema check. `getTaskStatus` only reads what the records say and verifies nothing, so call `validateTaskUnit` first.

Artifact timestamps at a verification boundary must be readable RFC 3339 instants with an explicit offset or `Z`.
