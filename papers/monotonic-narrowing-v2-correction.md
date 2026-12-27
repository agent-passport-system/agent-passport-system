# Correction to "Monotonic Narrowing for Agent Authority: Four Attenuation Invariants for Autonomous AI Governance"

Tymofii Pidlisnyi, December 26, 2026

This correction applies to version 2, `monotonic-narrowing-v2.md` and `monotonic-narrowing-v2.pdf` in this directory. It concerns INV-2, governance attenuation: Section 3.3, the UPDATE_GOVERNANCE transition in Section 3.1.1 and test vector 5 in Appendix C. The text of the paper is unchanged. Version 1, on Zenodo as 10.5281/zenodo.18932404, does not state this rule.

## What the paper says

A change that weakens governance needs at least one approval, and a change that removes a principle needs at least two. The paper writes the condition as a count, `|approvals| ≥ threshold`. It describes `updateGovernance()` as comparing the current and new artifacts to decide which threshold applies, and as refusing an issuer that the load policy does not list.

## The intended rule

The count was meant to be of authorized principals, not of signatures:

- A weakening needs an approval from one authorized principal.
- A removal needs approvals from two different authorized principals. The same principal approving twice, or with two keys, counts once.
- The relying party decides who is authorized, from its own records. A valid signature shows that a key signed. It does not show that the key belongs to an approver.
- Whether a change is a weakening or a removal follows from comparing the current and new artifacts, not from what the issuer says about the change.

Read INV-2 with these conditions. The paper's limitations paragraph says that authorization was a count of approvals and not proof of organizational hierarchy. It does not say that repeated approvals and approvals from unknown keys were counted.

## What the original implementation enforced

**Approvals.** `loadGovernanceArtifact()`, which `updateGovernance()` calls, counted every approval whose signature verified. One approval listed twice met the threshold of two. So did two approvals from keys that nobody had authorized. This affected npm `agent-passport-system` from 1.15.0 to 10.0.0, including 1.16.1, the version the paper describes. Versions 6.0.3, 7.2.3, 8.2.7, 9.0.8 and 10.0.1 count one approval per principal, and only for keys that the policy lists in `approverPrincipals`. See GHSA-9r33-2qqv-7q95.

**Kind of change.** The function did not compare the artifacts. It read the kind of change from the `changeType` and `removals` fields that the issuer signs. If the issuer left the change unlabeled, a removal loaded without any approval. This affected 1.15.0 to 10.0.1. See GHSA-9f42-33h3-4wgq.

**Scope of an approval.** An approval covered the artifact identifier and the content hash. It did not cover the preceding artifact, the artifact type, the credential lifecycle, the dates, the issuer or the system it was meant for. Approvals given for one change could therefore be used for another change with the same identifier and content. This affected 1.15.0 to 10.0.1. See GHSA-h84c-8qgv-3wh7.

**Issuers.** The default load policy accepts any issuer. The refusal of unknown issuers applies only when the application names its issuers in `allowedIssuers`.

## What the corrected implementation establishes

Versions 6.0.4, 7.2.4, 8.2.8, 9.0.9 and 10.0.2 add `authorizeGovernanceTransition()`. An approval there covers one exact change: the governed system, the state in force, the new artifact, the policy and a time window. `loadGovernanceArtifact()` no longer counts approvals.

INV-2 becomes a property of changes, together with the assumptions it needs:

> **INV-2, restated.** Under assumptions 1 to 5, for every committed change from state s to state s', the number of distinct principals who are authorized by the policy in force at s, and who approved exactly the change (s, s'), is at least the threshold that the relying party assigns to the difference between s and s'.
>
> 1. The state supplied to the check is the committed state, and the issuer cannot write it.
> 2. Every commit is a compare and set on that state, made only after an `authorized` answer that is still valid, and it stores exactly the artifact that was authorized.
> 3. The policy supplied is the one in force at s, and its keys belong to the principals it names.
> 4. The comparison method reports every weakening and every removal. Without a method, the removal threshold applies and this assumption is not needed.
> 5. Signatures and the hash function are secure, and approvers keep their keys.

The software library checks the approval count for one change. Assumptions 1 to 4 are duties of the application, and the library cannot verify them. States that a system adopted from the earlier format are outside the property. A database transaction can also finish after an approval has expired, and the library does not prevent that.

The implementation was tested on the five versions named above. The tests include approvals reused for other changes, changes that the issuer mislabeled, damaged input, and several processes that commit at the same time. They are tests and not a proof, and no formal model of the restated property has been made yet.

## What this changes in the paper

The 14 tests cited as evidence for INV-2 covered the number of approvals, an unlisted issuer, and changes whose issuer had labeled them correctly. They did not cover repeated approvals, approvals from unknown keys, an unlabeled removal, or approvals reused for another change, so they do not support the claim that the implementation enforced INV-2 against an issuer or submitter acting in bad faith. Test vector 5 gives the stated result only when the change is labeled as a removal.

The parallel drawn in Section 3.6.3 between governance weakening and bounded escalation describes the intended rule. The paper's statements about delegation, disclosure and escalation were not reviewed for this correction.
