# APS attribution inventory, version 1

Status: for public review. Generated 2026-12-14 from inventory revision 2.4. The inventory is a scoped record of traced sources and contributions with stated gaps. It does not claim that every credit has been found.

## 1. Scope, method and how to read this

Scope. The Agent Passport System (APS) repositories as of the pinned commits below. Each repository was confirmed public by GET and each pinned commit was confirmed present by GET. The inventory also draws on public platform records (GitHub issues and comments, npm, Zenodo and the IETF Datatracker), each linked to its platform page.

| Repository | Pinned commit | Public by GET | Commit present by GET |
|---|---|---|---|
| agent-passport-system | [de61088d310c](https://github.com/agent-passport-system/agent-passport-system/commit/de61088d310c832eadd8e4f4d4a26e2e4802798b) | yes | yes |
| agent-authority-lifecycle | [57eb7421e343](https://github.com/agent-passport-system/agent-authority-lifecycle/commit/57eb7421e3437d8d5fc372225dc49a9176c281f4) | yes | yes |
| agent-passport-python | [b7953bfccd27](https://github.com/agent-passport-system/agent-passport-python/commit/b7953bfccd27c50dc9655345939c4355d1e4473f) | yes | yes |
| agent-passport-go | [58f3301e46e8](https://github.com/agent-passport-system/agent-passport-go/commit/58f3301e46e824081b03ea16e52b11ccf56bca4a) | yes | yes |
| agent-passport-rust | [02a4a6390c32](https://github.com/agent-passport-system/agent-passport-rust/commit/02a4a6390c32eb5f995a44d94e22898dde5923c4) | yes | yes |
| agent-passport-mcp | [a1066e99af04](https://github.com/agent-passport-system/agent-passport-mcp/commit/a1066e99af048f1caa6333a22f9425596274737c) | yes | yes |
| agent-passport-system (alternate, PR #360 head) | [0fede78a33b9](https://github.com/agent-passport-system/agent-passport-system/commit/0fede78a33b9fb62398e510a9b96bb0d0a43975c) | yes | yes |

Method. Automated extraction by Claude Code sessions from the repositories, then two independent reviews that each checked the result against the sources and sent corrections back:

1. An OpenAI Codex review, run on revisions 1, 2.1 and 2.2. It found omitted credits, unsupported roles and claims that did not follow from the cited lines. Section 5 lists what it found.
2. A separate GPT review. It found that AI participation was being recorded as specific roles on the strength of co-author trailers, that platform-recorded events were labeled with a stronger word than the platforms justify, and that evidence needed commit-pinned links. Section 5 lists those corrections too.

Each statement here cites a source. Where a statement rests on a reading by the reviewers rather than on a quoted line, the entry says so.

**Record counts overlap and are not proportions.** This version holds 83 records: 17 established prior art, 40 documented reuse, 15 APS contribution and 11 uncertain relationship. Records overlap, because one lineage can appear in several of them. The APS contribution list is deliberately capped at 15 mechanisms while the inherited lists are not capped. The counts must not be read as a share of original versus inherited work, and nothing in this document measures that share.

### Vocabulary

Classes: established prior art, documented reuse, APS contribution, uncertain relationship.

Contributor roles are recorded separately from the class. A role is assigned only where the cited evidence supports it. The role set is provisional.

- problem identification: named a problem, gap or failure mode that the later work addresses
- original design: the cited evidence credits the contributor as the originator of the mechanism or specification that was adopted. This is a statement about credit in the evidence and not a finding of absolute priority
- design contribution: proposed, specified or shaped part of a design, including accepted modifications and requirements
- implementation: contributed code or an adapter, where the cited evidence supports that activity. A co-author trailer alone establishes recorded participation, not a specific contribution role
- formalization: produced a formal model or machine-checkable statement
- validation: supplied fixtures, vectors, tests, reviews or independent runs that check an implementation. An offer or proposal to supply such artifacts is not validation until the artifact, review or run is evidenced
- bug reporting: reported a defect that was then fixed
- prior art: published earlier work that the record builds on or contrasts with
- source author: authored the specification, paper, text or code that is cited, vendored or reused

Entity values: individual, project (an organization, a software project or a standards group), ai-session, and unknown. An ai-session is a recorded AI model session or review pass. It is distinct from an individual, a project and an organization. An ai-session entry gives the participant label, the participation evidence (for example a git co-author trailer and its commit), a specific role that stays "unestablished" unless separately documented, observed activity only where a commit message or a published record states it, and the evidence source. A co-author trailer alone never yields a role. Unknown means the evidence does not establish the kind, and the observed name or handle is kept without a guess.

Handles are stated as handles. A real name appears only where a public source states it, and a pairing of a handle with a name is not made unless a source states it.

Chronology event kinds. A git author or committer date is a claim made inside a repository and is never independent evidence. Events held by a platform are labeled by what the platform records:

- earliest observed proposal: the earliest statement observed in the inspected scope that proposes the mechanism or change. It is not a finding of priority
- commit author date: author date field of a git commit, with offset. Written by the committer tooling and not independent
- committer date: committer date field of a git commit, with offset. Not independent
- mainline merge: the merged_at time recorded by the GitHub API for a pull request. No merge event is derived from a committer date or from the present ancestry of a commit, because ancestry now does not date when a commit reached main
- platform-recorded discussion: a dated issue, pull request, comment or closure that a hosting platform (GitHub) records, read from the platform API. A time the platform holds, not a cryptographic proof
- platform-recorded package publication: the time a package registry (npm) records for a release. A time the registry holds, not a cryptographic proof
- platform-recorded document publication: the time the IETF Datatracker records for the initial posting of one document revision. A time the platform holds, not a cryptographic proof
- platform-recorded deposit or publication: the time Zenodo records for a deposit or publication. A time the platform holds, not a cryptographic proof
- administrative history event: a further history row that a platform shows for a document revision that already has a recorded publication event. It is not counted as a second publication
- platform-recorded history event: a dated row in a platform history view whose significance the inspected view does not establish. It is not labeled a publication and no initial posting is assigned among such rows. The significance is unresolved
- cryptographically bound timestamp: reserved for an RFC 3161 token or an OpenTimestamps proof that is actually present with its artifact. None was present in the inspected scope, so no event carries this kind

A document revision has one publication event where the platform view establishes it. Further history rows for the same revision are administrative history events. Where the view does not establish which row is the initial posting, each row is a platform-recorded history event with unresolved significance and no publication event is assigned (INH-42, draft-pouwelse-trustchain revision 01).

Evidence links. Git evidence links to a commit URL. File evidence links to a blob URL pinned to the commit in the table above, with a line anchor where the path and the line range exist at that commit. Line ranges were read in the tree of the head of PR #360 in the SDK repository. For each SDK path the anchored lines were compared byte for byte with the main pin above. A path whose anchored lines differ (CHANGELOG.md) is pinned to that PR head commit (0fede78, public on GitHub and not yet on main) and its note says so. For the other repositories a link is given when the path and the line range exist at the pinned commit, and the content at the anchor was not compared. Platform records are linked to the platform page. A row with no link says so.

## 2. What APS builds on

Established prior art comes first, then documented reuse with named contributors. Roles describe the credit the cited evidence supports and are not findings of absolute priority.

### 2.1 Established prior art

### INH-01 Ed25519 signatures (RFC 8032): Node.js crypto in the TypeScript SDK, ed25519-dalek in Rust, libsodium bindings elsewhere
Class: established prior art. Relationship: standard, with library dependencies.

What it is: Sign and verify APS artifacts with a standard elliptic curve signature. The TypeScript SDK passport signing and verification run through the Node.js crypto module (src/crypto/keys.ts:4,26,42,43,83). Libsodium appears in other paths, namely libsodium-wrappers in encrypted messaging and the qntm bridge, PyNaCl (a libsodium binding) in python/aps_canonical.py, and as a named reference implementation in the admissibility rule comment. It is not the TypeScript Ed25519 execution path.

Contributors and roles:
- S. Josefsson (individual). Roles: prior art, source author. Basis: author of RFC 8032 per the record
- I. Liusvaara (individual). Roles: prior art, source author. Basis: author of RFC 8032 per the record
- Node.js project (crypto module) (project, software project). Roles: source author. Basis: Node.js project (crypto module): maintain the Ed25519 key generation, signing and verification used by src/crypto/keys.ts
- libsodium maintainers (project, software project). Roles: source author. Basis: libsodium maintainers: maintain libsodium, called through libsodium-wrappers by src/core/encrypted-messaging.ts and src/interop/qntm-bridge.ts and named as a reference implementation in src/crypto/ed25519-admissibility.ts. Not the TypeScript passport signing path
- PyNaCl maintainers (project, software project). Roles: source author. Basis: PyNaCl maintainers: maintain the libsodium binding that python/aps_canonical.py imports for Ed25519 signing
- ed25519-dalek maintainers (project, software project). Roles: source author. Basis: ed25519-dalek maintainers: maintain the Rust implementation. The Rust verifier delegates its verification rule to verify_strict, see INH-55

Upstream work and dependencies:
- RFC 8032
- Node.js crypto module (src/crypto/keys.ts:4)
- libsodium-wrappers ^0.8.4 (package.json dependencies, used outside the passport signing path)
- PyNaCl (python/aps_canonical.py, installed by the user per its error message)
- ed25519-dalek 2 (crates/aps-verifier-core/Cargo.toml:10)

Evidence with public links:
- File evidence: [package.json](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/package.json).
- File evidence: [src/crypto/keys.ts](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/crypto/keys.ts).
- File evidence: [src/core/encrypted-messaging.ts:7](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/encrypted-messaging.ts#L7), [src/core/encrypted-messaging.ts:11](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/encrypted-messaging.ts#L11), [src/interop/qntm-bridge.ts:17](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/interop/qntm-bridge.ts#L17), [src/interop/qntm-bridge.ts:286-301](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/interop/qntm-bridge.ts#L286-L301), [python/aps_canonical.py:50](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/python/aps_canonical.py#L50).
- Where it lives, at the pinned commits: [src/crypto/keys.ts:4](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/crypto/keys.ts#L4), [src/crypto/keys.ts:26](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/crypto/keys.ts#L26), [src/crypto/keys.ts:42](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/crypto/keys.ts#L42), [src/crypto/keys.ts:43](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/crypto/keys.ts#L43), [src/crypto/keys.ts:83](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/crypto/keys.ts#L83), [src/crypto/keys.ts:52](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/crypto/keys.ts#L52), [src/core/encrypted-messaging.ts:7](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/encrypted-messaging.ts#L7), [src/core/encrypted-messaging.ts:11](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/encrypted-messaging.ts#L11), [src/interop/qntm-bridge.ts:17](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/interop/qntm-bridge.ts#L17), [python/aps_canonical.py:50](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/python/aps_canonical.py#L50), [src/crypto/ed25519-admissibility.ts:15](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/crypto/ed25519-admissibility.ts#L15), [src/crypto/ed25519-admissibility.ts:41](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/crypto/ed25519-admissibility.ts#L41), [crates/aps-verifier-core/Cargo.toml:10](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/crates/aps-verifier-core/Cargo.toml#L10).

Limits and open questions:
- src/crypto/ed25519-admissibility.ts records an observed agreement rule across implementations. That rule is APS work and is not catalogued here.
- The uuid package listed beside libsodium is an incidental dependency and is not credited as a source of any APS mechanism.

### INH-02 JSON Canonicalization Scheme (RFC 8785) and SHA-256 (RFC 6234)
Class: established prior art. Relationship: standard, with library dependencies.

What it is: Produce one byte sequence for a JSON value so that a hash and a signature are reproducible across languages.

Contributors and roles:
- A. Rundgren (individual). Roles: prior art, source author. Basis: author of RFC 8785 per the record
- B. Jordan (individual). Roles: prior art, source author. Basis: author of RFC 8785 per the record
- S. Erdtman (individual). Roles: prior art, source author. Basis: author of RFC 8785 per the record
- serde_jcs maintainers (project, software project, used by crates/aps-verifier-core). Roles: source author. Basis: maintainers of serde_jcs (crates/aps-verifier-core) and serde_json_canonicalizer (agent-passport-rust): maintain the Rust canonicalization libraries, see INH-55
- serde_json_canonicalizer maintainers (project, software project, used by agent-passport-rust). Roles: source author. Basis: maintainers of serde_jcs (crates/aps-verifier-core) and serde_json_canonicalizer (agent-passport-rust): maintain the Rust canonicalization libraries, see INH-55

Upstream work and dependencies:
- RFC 8785
- RFC 6234
- serde_jcs 0.1
- serde_json_canonicalizer 0.3.2

Evidence with public links:
- Commit [365f360](https://github.com/agent-passport-system/agent-passport-system/commit/365f3609df485aefca5c3ede563bc6c63b8dc0c3): "fix(action-ref): switch to strict RFC 8785 JCS per draft-pidlisnyi-aps-00 section 4.1". commit author date 2026-05-21T15:42:16Z (as recorded 2026-05-21T08:42:16-07:00), precision second. committer date 2026-05-21T16:08:53Z (as recorded 2026-05-21T09:08:53-07:00), precision second. Git author name as recorded: aeoess. Git dates are claims inside the repository.
- File evidence: [specs/test-vectors-canonicalization.json](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/specs/test-vectors-canonicalization.json).
- Where it lives, at the pinned commits: [src/core/canonical-jcs.ts](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/canonical-jcs.ts), [specs/test-vectors-canonicalization.json](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/specs/test-vectors-canonicalization.json), [python/aps_canonical.py](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/python/aps_canonical.py), [crates/aps-verifier-core/Cargo.toml:15](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/crates/aps-verifier-core/Cargo.toml#L15).

Limits and open questions:
- The 365f360 commit title says strict RFC 8785. The canonicalizeJCS function it relies on (src/core/canonical-jcs.ts at that commit) converts undefined object values to null, while RFC 8785 is defined over JSON data that has no undefined value. The strict wording is therefore the source's description of the historical implementation and is not an independent conformance finding. The commit title also cites draft -00 section 4.1, see CD-02.
- cv-002 expected_jcs follows from RFC 8785 itself, so that half of the vector tests the standard and not an APS rule. The expected_legacy half tests the older APS canonicalizer.

### INH-03 RFC 3339 timestamps and Unicode NFC normalization
Class: established prior art. Relationship: standard.

What it is: Fix a timestamp grammar and a string normalization form for hashed fields.

Contributors and roles:
- G. Klyne (individual). Roles: prior art, source author. Basis: author of RFC 3339 per the record
- C. Newman (individual). Roles: prior art, source author. Basis: author of RFC 3339 per the record
- Unicode Consortium (project, organization). Roles: prior art, source author. Basis: Unicode Consortium: specified UAX 15 normalization forms

Upstream work and dependencies:
- RFC 3339
- UAX 15

Evidence with public links:
- File evidence: [draft-pidlisnyi-aps (published text, line numbers refer to the archive text)](https://datatracker.ietf.org/doc/draft-pidlisnyi-aps/).
- Where it lives, at the pinned commits: [src/core/rfc3339.ts](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/rfc3339.ts), [src/core/external-action-ref.ts:20-30](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/external-action-ref.ts#L20-L30).

Limits and open questions:
- The millisecond-only and second-60-rejected profile is an APS and argentum-core choice and is covered in INH-20.

### INH-04 W3C DID Core, did:key and Verifiable Credentials mapping
Class: established prior art. Relationship: standard.

What it is: Express agent identity as DIDs and map passports to credentials.

Contributors and roles:
- W3C DID Working Group (project, standards group). Roles: prior art, source author. Basis: W3C DID WG, W3C Credentials Community Group: specified DID Core and did:key
- W3C Credentials Community Group (project, standards group). Roles: prior art, source author. Basis: W3C DID WG, W3C Credentials Community Group: specified DID Core and did:key

Upstream work and dependencies:
- DID-CORE
- DID-KEY

Evidence with public links:
- File evidence: [papers/monotonic-narrowing-v2.md:470-472](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/papers/monotonic-narrowing-v2.md#L470-L472).
- Where it lives, at the pinned commits: [src/core/did.ts:1-10](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/did.ts#L1-L10), [src/core/did-interop.ts](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/did-interop.ts), [src/core/vc.ts](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/vc.ts), [src/core/vc-wrapper.ts](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/vc-wrapper.ts).

Limits and open questions:
- The did:aps method itself is an APS definition and is not catalogued here.

### INH-05 Capability attenuation, delegation logics and trust management
Class: established prior art. Relationship: prior art and cited theory.

What it is: Bound what a delegate may do by what the delegator held. The rule that authority only narrows down a chain.

Contributors and roles:
- Dennis (individual). Roles: prior art, original design. Basis: APS paper papers/monotonic-narrowing-v2.md sections 6.1 and 6.2 state the attenuation principle "originates with Dennis and Van Horn (1966)". Only the surname is cited
- Van Horn (individual). Roles: prior art, original design. Basis: same sentence as Dennis. Only the surname is cited
- M. Miller (individual). Roles: prior art. Basis: cited as E language in the record. Only the initial and surname are cited
- KeyKOS (project, software project). Roles: prior art. Basis: Dennis and Van Horn (1966), M. Miller (E language), KeyKOS, EROS, seL4, Capsicum: capability attenuation
- EROS (project, software project). Roles: prior art. Basis: Dennis and Van Horn (1966), M. Miller (E language), KeyKOS, EROS, seL4, Capsicum: capability attenuation
- seL4 (project, software project). Roles: prior art. Basis: Dennis and Van Horn (1966), M. Miller (E language), KeyKOS, EROS, seL4, Capsicum: capability attenuation
- Capsicum (project, software project). Roles: prior art. Basis: Dennis and Van Horn (1966), M. Miller (E language), KeyKOS, EROS, seL4, Capsicum: capability attenuation
- Biscuit (project, capability token project). Roles: prior art. Basis: docs/REPUTATION-AUTHORITY.md:214 names Biscuit as a capability token with attenuation
- Macaroons (project, capability token design). Roles: prior art. Basis: docs/REPUTATION-AUTHORITY.md:214 names Macaroons as a capability token with attenuation
- Ellison (individual). Roles: prior art, source author. Basis: Ellison et al. (SPKI/SDSI 1999) per the record. Other authors are not named there
- Blaze (individual). Roles: prior art, source author. Basis: Blaze et al. (PolicyMaker, KeyNote 1999) per the record. Other authors are not named there
- Park (individual). Roles: prior art, source author. Basis: Park and Sandhu (UCON 2004) per the record
- Sandhu (individual). Roles: prior art, source author. Basis: Park and Sandhu (UCON 2004) per the record

Upstream work and dependencies:
- object-capability model
- SPKI/SDSI
- KeyNote
- UCON

Evidence with public links:
- File evidence: [papers/monotonic-narrowing-v2.md:454-460](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/papers/monotonic-narrowing-v2.md#L454-L460).
- File evidence: [docs/REPUTATION-AUTHORITY.md:214](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/docs/REPUTATION-AUTHORITY.md#L214).
- Where it lives, at the pinned commits: [papers/monotonic-narrowing-v2.md:454-460](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/papers/monotonic-narrowing-v2.md#L454-L460), [docs/REPUTATION-AUTHORITY.md:214](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/docs/REPUTATION-AUTHORITY.md#L214).

Limits and open questions:
- The SDK paper credits the principle. Whether every public APS surface (README, llms.txt, the draft abstract) also frames narrowing as prior art was not checked beyond the paper and the draft section 4.6 comparison.

### INH-06 Lattice models and abstract interpretation for authority ordering
Class: established prior art. Relationship: cited theory.

What it is: Order authority values so that a check can be framed as a partial-order comparison.

Contributors and roles:
- Denning (individual). Roles: prior art. Basis: Denning (1976), lattice-based access control, per the record
- Sandhu (individual). Roles: prior art. Basis: Sandhu (1993), lattice-based access control, per the record
- Patrick Cousot (individual). Roles: prior art. Basis: co-author of the 1977 abstract interpretation paper, named in papers/references.bib:103 and papers/faceted-narrowing-aisec.tex:480
- Radhia Cousot (individual). Roles: prior art. Basis: co-author of the 1977 abstract interpretation paper, named in papers/references.bib:103 and papers/faceted-narrowing-aisec.tex:480
- Scott (individual). Roles: prior art. Basis: Scott (1970), order theory, per the record
- Davey (individual). Roles: prior art. Basis: Davey and Priestley (2002), order theory, per the record
- Priestley (individual). Roles: prior art. Basis: Davey and Priestley (2002), order theory, per the record

Upstream work and dependencies:
- papers/references.bib entries denning1976, sandhu1993, cousot1977, scott1970, davey2002

Evidence with public links:
- File evidence: [papers/monotonic-narrowing-v2.md:157](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/papers/monotonic-narrowing-v2.md#L157), [papers/references.bib](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/papers/references.bib).
- Where it lives, at the pinned commits: [papers/monotonic-narrowing-v2.md:150-157](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/papers/monotonic-narrowing-v2.md#L150-L157), [papers/references.bib](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/papers/references.bib).

Limits and open questions:
- The proof of composition of monotone maps on a product lattice is a standard order theory result per the paper at line 152 and is not an APS result.
- Appearing in references.bib does not by itself establish that a paper was used or adapted. Only the connection stated in the paper at line 157 is recorded here.

### INH-07 Merkle tree with RFC 6962 odd-node promotion
Class: established prior art. Relationship: standard rule applied in code.

What it is: Commit to a set of items with a tree whose odd node is promoted unchanged, which closes the duplicate-leaf collision.

Contributors and roles:
- B. Laurie (individual). Roles: prior art, source author. Basis: author of RFC 6962 per the record, listed as "B. Laurie et al."
- Authors of the CVE-2012-2459 analysis (individual, plural authors, names not given in the record). Roles: prior art. Basis: authors of the CVE-2012-2459 analysis: described the known weakness

Upstream work and dependencies:
- RFC 6962

Evidence with public links:
- File evidence: [src/v2/context-provenance/merkle.ts:14](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/context-provenance/merkle.ts#L14).
- Where it lives, at the pinned commits: [src/v2/context-provenance/merkle.ts:14](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/context-provenance/merkle.ts#L14), [src/v2/context-provenance/merkle.ts:100-119](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/context-provenance/merkle.ts#L100-L119), [src/v2/context-provenance/TREE-SHAPE.md:90](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/context-provenance/TREE-SHAPE.md#L90), [src/v2/attribution-primitive/merkle.ts](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/attribution-primitive/merkle.ts).

Limits and open questions:
- The CPA partitioned tree shape on top of it is APS work and is covered in APS-11.

### INH-08 Fencing tokens for stale-write refusal
Class: established prior art. Relationship: documented rule implemented in code.

What it is: Refuse a write that carries a token lower than the highest token already accepted.

Contributors and roles:
- Martin Kleppmann (individual). Roles: prior art, source author. Basis: Martin Kleppmann, "How to do distributed locking" (2016): described the fencing token rule

Upstream work and dependencies:
- Kleppmann 2016

Evidence with public links:
- File evidence: [src/v2/authority-state/fencing.ts:14-16](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/authority-state/fencing.ts#L14-L16).
- File evidence: [INVARIANT-CANDIDATES.md](https://github.com/agent-passport-system/agent-authority-lifecycle/blob/57eb7421e3437d8d5fc372225dc49a9176c281f4/INVARIANT-CANDIDATES.md).
- Where it lives, at the pinned commits: [src/v2/authority-state/fencing.ts:4-32](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/authority-state/fencing.ts#L4-L32), [src/v2/authority-state/fencing.ts:55](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/authority-state/fencing.ts#L55).

Limits and open questions:
- The application of the rule to an authority-state log is covered in APS-05.

### INH-09 Bayesian skill rating (TrueSkill style) for reputation
Class: established prior art. Relationship: cited model, code comment only.

What it is: Track reputation as a mean and a variance and not a single score.

Contributors and roles:
- Herbrich (individual). Roles: prior art, source author. Basis: TrueSkill rating model per the record. First author of Herbrich, Minka, Graepel
- Minka (individual). Roles: prior art, source author. Basis: TrueSkill rating model per the record
- Graepel (individual). Roles: prior art, source author. Basis: TrueSkill rating model per the record
- Microsoft Research (TrueSkill) (project, organization named in the record). Roles: prior art. Basis: the record names Microsoft Research as the home of TrueSkill

Upstream work and dependencies:
- TrueSkill

Evidence with public links:
- File evidence: [src/types/reputation-authority.ts:17](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/types/reputation-authority.ts#L17).
- Where it lives, at the pinned commits: [src/types/reputation-authority.ts:17](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/types/reputation-authority.ts#L17), [src/core/reputation-authority.ts](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/reputation-authority.ts), [docs/REPUTATION-AUTHORITY.md](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/docs/REPUTATION-AUTHORITY.md).

Limits and open questions:
- The TrueSkill citation is a code comment. No bibliographic entry was found in papers/references.bib in the inspected scope.

### INH-10 Belnap four-valued logic for constraint status
Class: established prior art. Relationship: cited logic, code comment only.

What it is: Represent a constraint check as true, false, unknown or conflicting and not as a boolean.

Contributors and roles:
- Nuel Belnap (individual). Roles: prior art. Basis: four-valued logic, named in src/types/gateway.ts:63 "inspired by Belnap logic". That line supports prior art credit only. Original design is not assigned because no primary source for the origination of the logic is cited in the inspected scope

Upstream work and dependencies:
- Belnap four-valued logic

Evidence with public links:
- File evidence: [src/types/gateway.ts:63](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/types/gateway.ts#L63).
- Where it lives, at the pinned commits: [src/types/gateway.ts:63](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/types/gateway.ts#L63), [src/v2/human-oversight/index.ts:21](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/human-oversight/index.ts#L21), [src/v2/human-oversight/index.ts:265-273](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/human-oversight/index.ts#L265-L273).

Limits and open questions:
- No bibliographic entry found in the inspected scope.

### INH-11 Revocation status vocabulary: unknown is not active
Class: established prior art. Relationship: standard vocabulary.

What it is: A verifier that cannot determine revocation state must not treat the credential as valid.

Contributors and roles:
- Authors of RFC 5280 and RFC 6960 (individual, plural authors, names not given in the record, contributed through: IETF PKIX (named in the record as the working group)). Roles: prior art, source author. Basis: IETF PKIX authors of RFC 5280 and RFC 6960 (OCSP): defined the unknown status and the nextUpdate gap

Upstream work and dependencies:
- RFC 5280 section 5.1.2.5
- RFC 6960 section 2.2

Evidence with public links:
- Where it lives, at the pinned commits: [AUTHORITY-LIFECYCLE.md](https://github.com/agent-passport-system/agent-authority-lifecycle/blob/57eb7421e3437d8d5fc372225dc49a9176c281f4/AUTHORITY-LIFECYCLE.md).

Limits and open questions:
- The -06 resolver set is described in conformance/suspension-causes status_note. Whether the draft text itself cites RFC 6960 was not checked.

### INH-12 Protocols APS binds to: MCP, A2A, OAuth token exchange (RFC 8693), Rich Authorization Requests (RFC 9396)
Class: established prior art. Relationship: protocol carriers.

What it is: Carry APS evidence through existing agent and authorization protocols.

Contributors and roles:
- MCP project (project, protocol project). Roles: source author. Basis: specified the MCP carrier per the record
- A2A project (project, protocol project). Roles: source author. Basis: specified the A2A carrier per the record
- M. Jones (individual). Roles: prior art, source author. Basis: author of RFC 8693 per the record, listed as "M. Jones et al."
- T. Lodderstedt (individual). Roles: prior art, source author. Basis: author of RFC 9396 per the record, listed as "T. Lodderstedt et al."
- A. Parecki (individual). Roles: source author. Basis: A. Parecki, K. McGuinness, B. Campbell (draft-ietf-oauth-identity-assertion-authz-grant): authored the ID-JAG draft the APS draft cites as OAUTH-ID-JAG (reference list entry read in the -03 archive text)
- K. McGuinness (individual). Roles: source author. Basis: A. Parecki, K. McGuinness, B. Campbell (draft-ietf-oauth-identity-assertion-authz-grant): authored the ID-JAG draft the APS draft cites as OAUTH-ID-JAG (reference list entry read in the -03 archive text)
- B. Campbell (individual). Roles: source author. Basis: A. Parecki, K. McGuinness, B. Campbell (draft-ietf-oauth-identity-assertion-authz-grant): authored the ID-JAG draft the APS draft cites as OAUTH-ID-JAG (reference list entry read in the -03 archive text)

Upstream work and dependencies:
- MCP
- A2A
- RFC 8693
- RFC 9396
- draft-ietf-oauth-identity-assertion-authz-grant

Evidence with public links:
- File evidence: [draft-pidlisnyi-aps (published text, line numbers refer to the archive text)](https://datatracker.ietf.org/doc/draft-pidlisnyi-aps/).
- Where it lives, at the pinned commits: [src/core/a2a.ts](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/a2a.ts), [src/adapters](https://github.com/agent-passport-system/agent-passport-system/tree/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/adapters), [packages/](https://github.com/agent-passport-system/agent-passport-system/tree/de61088d310c832eadd8e4f4d4a26e2e4802798b/packages), [docs/MCP-AUTHORIZATION-PROFILE.md](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/docs/MCP-AUTHORIZATION-PROFILE.md).

Limits and open questions:
- APS defines one OAuth grant binding in the draft section 11.3. That binding is not catalogued here.

### INH-13 Payment protocols APS adapts to: AP2, x402, ACP, MPP, Stripe Issuing, Nano
Class: established prior art. Relationship: protocol carriers.

What it is: Bind APS spend authority to existing payment rails.

Contributors and roles:
- Google (AP2) (project, organization). Roles: source author. Basis: specified the AP2 rail per the record
- Coinbase (x402) (project, organization). Roles: source author. Basis: specified the x402 rail per the record
- Stripe (project, organization). Roles: source author. Basis: specified the Stripe Issuing rail per the record
- Other rail specifiers (ACP, MPP, Nano) (project, unnamed in the record). Roles: source author. Basis: the record says "others" without names

Upstream work and dependencies:
- AP2
- x402
- ACP
- MPP
- Stripe Issuing

Evidence with public links:
- File evidence: [src/v2/payment-rails/](https://github.com/agent-passport-system/agent-passport-system/tree/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/payment-rails), [papers/references.bib](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/papers/references.bib).
- Where it lives, at the pinned commits: [src/v2/payment-rails/](https://github.com/agent-passport-system/agent-passport-system/tree/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/payment-rails), [src/v2/payment-rails/ap2/fixtures/META.json:35](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/payment-rails/ap2/fixtures/META.json#L35).

Limits and open questions:
- Per-rail authorship of each adapter was not traced beyond Cycles (INH-24) and the x402 bug reports (INH-52).

### INH-14 Lean 4 kernel without Mathlib for the formal model
Class: established prior art. Relationship: tool dependency.

What it is: Machine check the authority containment argument.

Contributors and roles:
- Lean FRO and Lean community (project, software project and organization). Roles: source author. Basis: Lean FRO and Lean community: prover and kernel

Upstream work and dependencies:
- Lean 4.14.0

Evidence with public links:
- File evidence: [formal/lean/lakefile.lean:4](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/formal/lean/lakefile.lean#L4).
- Where it lives, at the pinned commits: [formal/lean/lakefile.lean:4](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/formal/lean/lakefile.lean#L4), [formal/lean/README.md:8](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/formal/lean/README.md#L8), [formal/lean/APSFormal/Ledger.lean:411](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/formal/lean/APSFormal/Ledger.lean#L411).

Limits and open questions:
- The acknowledgment in draft -06 says the Sluicegate Lean model informed Appendix E. See INH-40.

### INH-55 Runtime libraries and verification material: ed25519-dalek verify_strict, serde_json_canonicalizer, libsodium, Wycheproof
Class: established prior art. Relationship: dependencies and test corpus.

What it is: The Rust verifier delegates signature admissibility to verify_strict and canonicalization to a library. The admissibility rule was checked for agreement across libsodium and ed25519-dalek over a corpus that includes the Wycheproof Ed25519 suite.

Contributors and roles:
- ed25519-dalek maintainers (project, software project). Roles: source author. Basis: ed25519-dalek maintainers: verify_strict, named in agent-passport-rust/Cargo.toml:27-29 and crates/aps-verifier-core/src/passport.rs:262
- serde_json_canonicalizer maintainers (project, software project). Roles: source author. Basis: maintainers of serde_json_canonicalizer 0.3.2: JCS in agent-passport-rust/Cargo.toml:19
- serde_jcs maintainers (project, software project). Roles: source author. Basis: maintainers of serde_jcs 0.1: JCS in crates/aps-verifier-core/Cargo.toml:15
- libsodium maintainers (project, software project). Roles: source author. Basis: libsodium maintainers and the Wycheproof project: named in src/crypto/ed25519-admissibility.ts:14-21
- Wycheproof project (project, test vector project). Roles: source author, validation. Basis: named in src/crypto/ed25519-admissibility.ts:14-21 as test material

Upstream work and dependencies:
- ed25519-dalek ~2.2
- serde_json_canonicalizer 0.3.2
- serde_jcs 0.1
- libsodium
- Project Wycheproof Ed25519 vectors

Evidence with public links:
- Commit [b0a3a33](https://github.com/agent-passport-system/agent-passport-system/commit/b0a3a3342dae994b5980e990410c44a3fec850c1): "reject small order and non canonically encoded Ed25519 key material" introduces ed25519-admissibility.ts. commit author date 2026-08-29T07:50:55Z (as recorded 2026-08-29T00:50:55-07:00), precision second. committer date 2026-09-01T01:00:20Z (as recorded 2026-08-31T18:00:20-07:00), precision second. Git author name as recorded: Tymofii Pidlisnyi. Git dates are claims inside the repository.
- File evidence: [Cargo.toml](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/Cargo.toml).
- Where it lives, at the pinned commits: [Cargo.toml:19](https://github.com/agent-passport-system/agent-passport-rust/blob/02a4a6390c32eb5f995a44d94e22898dde5923c4/Cargo.toml#L19), [Cargo.toml:27-44](https://github.com/agent-passport-system/agent-passport-rust/blob/02a4a6390c32eb5f995a44d94e22898dde5923c4/Cargo.toml#L27-L44), [crates/aps-verifier-core/Cargo.toml:10](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/crates/aps-verifier-core/Cargo.toml#L10), [crates/aps-verifier-core/Cargo.toml:15](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/crates/aps-verifier-core/Cargo.toml#L15), [src/crypto/ed25519-admissibility.ts:14-21](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/crypto/ed25519-admissibility.ts#L14-L21).

Limits and open questions:
- The agreement rule over the corpus is APS work and is not catalogued. The Wycheproof corpus was not fetched.

### INH-56 HTTP message signature and security event formats: RFC 9421, RFC 9530, RFC 8417 and CAEP shapes
Class: established prior art. Relationship: implemented byte conventions and data shapes.

What it is: A request-binding profile follows RFC 9421 and RFC 9530 byte conventions, and revocation events use the security event token and CAEP style subject and event type shapes.

Contributors and roles:
- Authors of RFC 9421 and RFC 9530 (individual, plural authors, names not given in the record). Roles: prior art, source author. Basis: authors of RFC 9421 and RFC 9530: specified HTTP message signatures and digest fields
- Authors of RFC 8417, RFC 8935 and the CAEP specification (individual, plural authors, names not given in the record). Roles: prior art, source author. Basis: authors of RFC 8417 and RFC 8935, and the CAEP specification: specified security event tokens and event shapes

Upstream work and dependencies:
- RFC 9421
- RFC 9530
- RFC 8417
- RFC 8935
- CAEP

Evidence with public links:
- Commit [01b8309](https://github.com/agent-passport-system/agent-passport-system/commit/01b83096c675d982c638c513f715567ba1a94607): "RFC 9421 + RFC 9530 request-binding profile". commit author date 2026-05-31T21:11:11Z (as recorded 2026-05-31T14:11:11-07:00), precision second. committer date 2026-05-31T21:38:27Z (as recorded 2026-05-31T14:38:27-07:00), precision second. Git author name as recorded: aeoess. Git dates are claims inside the repository.
- File evidence: [src/v2/revocation-enforcement/types.ts:143-149](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/revocation-enforcement/types.ts#L143-L149).
- Where it lives, at the pinned commits: [src/v2/transport/rfc9421/types.ts:4-21](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/transport/rfc9421/types.ts#L4-L21), [src/v2/revocation-enforcement/types.ts:143-149](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/revocation-enforcement/types.ts#L143-L149).

Limits and open questions:
- No signing transport is implemented in the revocation module per its own comment.

### INH-57 Constitutional AI, Asilomar AI Principles and OECD AI Principles: conceptual sources for the Human Values Floor
Class: established prior art. Relationship: conceptual sources, not code.

What it is: The Agent Social Contract paper contrasts model-level alignment (Constitutional AI, RLHF) with an inter-agent standard, and positions the Human Values Floor as a bridge between the Asilomar and OECD principle declarations and protocol-level enforcement.

Contributors and roles:
- Bai et al. (individual). Roles: prior art, source author. Basis: Constitutional AI (2022), cited as a contrast at model training level (papers/agent-social-contract.md:73). Authors beyond the first are not named in the record
- Authors of the Asilomar AI Principles (2017) (individual, plural authors, names not given in the record). Roles: prior art, source author. Basis: Authors of the Asilomar AI Principles (2017) and the OECD (AI Principles 2019, OECD/LEGAL/0449): principle declarations the Floor is framed to implement (lines 77, 207, 269)
- OECD (project, organization, AI Principles 2019, OECD/LEGAL/0449). Roles: prior art, source author. Basis: Authors of the Asilomar AI Principles (2017) and the OECD (AI Principles 2019, OECD/LEGAL/0449): principle declarations the Floor is framed to implement (lines 77, 207, 269)

Upstream work and dependencies:
- arXiv:2212.08073
- Asilomar AI Principles
- OECD/LEGAL/0449

Evidence with public links:
- File evidence: [papers/agent-social-contract.md:73](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/papers/agent-social-contract.md#L73), [papers/agent-social-contract.md:77](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/papers/agent-social-contract.md#L77), [papers/agent-social-contract.md:204-207](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/papers/agent-social-contract.md#L204-L207), [papers/agent-social-contract.md:269](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/papers/agent-social-contract.md#L269), [papers/agent-social-contract.md:544](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/papers/agent-social-contract.md#L544), [papers/agent-social-contract.md:554](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/papers/agent-social-contract.md#L554), [papers/references.bib](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/papers/references.bib).
- Zenodo 10.5281/zenodo.18749779 "The Agent Social Contract" created, creator Pidlisnyi, Tymofii [link](https://doi.org/10.5281/zenodo.18749779). platform-recorded deposit or publication 2026-02-23T20:51:56Z, precision second. checked by GET.
- Where it lives, at the pinned commits: [papers/agent-social-contract.md](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/papers/agent-social-contract.md), [papers/references.bib](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/papers/references.bib).

Limits and open questions:
- Other entries in references.bib are not claimed as sources. Whether each item of the seven Floor principles derives from these documents was not traced.

### 2.2 Documented reuse and contributors

### INH-15 EFF Long Wordlist and BIP-39 wordlist for word handles
Class: documented reuse. Relationship: supplied data under licence.

What it is: Human-readable handles for agent identifiers.

Contributors and roles:
- Electronic Frontier Foundation (project, organization). Roles: source author. Basis: supplied the EFF Long Wordlist (CC-BY-3.0) per the record
- M. Palatinus (individual). Roles: source author. Basis: BIP-39 author per the record
- P. Rusnak (individual). Roles: source author. Basis: BIP-39 author per the record
- A. Voisine (individual). Roles: source author. Basis: BIP-39 author per the record
- S. Bowe (individual). Roles: source author. Basis: BIP-39 author per the record

Upstream work and dependencies:
- EFF Long Wordlist
- BIP-39 english.txt

Evidence with public links:
- File evidence: [REUSE.toml:33-55](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/REUSE.toml#L33-L55), [docs/word-handles-spec.md:37](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/docs/word-handles-spec.md#L37), [src/v2/word_handles/lexicon.ts:6](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/word_handles/lexicon.ts#L6).
- Where it lives, at the pinned commits: [REUSE.toml:33-55](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/REUSE.toml#L33-L55), [LICENSES/CC-BY-3.0.txt](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/LICENSES/CC-BY-3.0.txt), [LICENSES/MIT.txt](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/LICENSES/MIT.txt), [src/v2/word_handles/lexicon-source/generate_lexicon.py:6](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/word_handles/lexicon-source/generate_lexicon.py#L6), [src/v2/word_handles/lexicon-source/generate_lexicon.py:53](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/word_handles/lexicon-source/generate_lexicon.py#L53).

### INH-16 Legal, regulatory and standards case shapes behind the authority lifecycle families
Class: documented reuse. Relationship: borrowed case shapes, with APS translation into agent terms.

What it is: Origin of the case shapes and counterexamples used in the lifecycle conformance families, from statutes, the Restatement of Agency, aviation rules, UCC Article 4A, RFC 5280 and 6960, Kleppmann, AWS and Chrome documentation, and GDPR Article 16.

Contributors and roles:
- Authors of the cited statutes, rules and documents (S1 to S37) (project, bodies and documents listed in the lifecycle repository, not named in this record). Roles: prior art, source author. Basis: Authors of the cited statutes, rules and documents (S1 to S37): source of case shapes
- Tymofii Pidlisnyi (individual, handle aeoess, contributed through: Agent Passport System (author of the APS draft and holder of the copyright header in the SDK sources)). Roles: design contribution. Basis: fetched, quoted and translated the cases into agent terms in the research pass of 2026-09-23 per the record

Upstream work and dependencies:
- 11 U.S.C. 362 and 1107
- N.H. RSA 564-E
- Restatement (Third) of Agency
- 14 CFR 121.533
- UCC 4A-211
- RFC 5280
- RFC 6960
- GDPR Article 16

Evidence with public links:
- Commit [3bf32f7](https://github.com/agent-passport-system/agent-authority-lifecycle/commit/3bf32f7ddf2993b516413ab03edfd519b6fe893d): "Authority Lifecycle for Long-Running AI Agents, v0.1.0-draft" (agent-authority-lifecycle repository root commit). commit author date 2026-09-22T07:09:39Z (as recorded 2026-09-22T00:09:39-07:00), precision second. committer date 2026-09-22T07:09:39Z (as recorded 2026-09-22T00:09:39-07:00), precision second. Git author name as recorded: Tymofii Pidlisnyi. Git dates are claims inside the repository.
- File evidence: [INVARIANT-CANDIDATES.md](https://github.com/agent-passport-system/agent-authority-lifecycle/blob/57eb7421e3437d8d5fc372225dc49a9176c281f4/INVARIANT-CANDIDATES.md), [CASES.md](https://github.com/agent-passport-system/agent-authority-lifecycle/blob/57eb7421e3437d8d5fc372225dc49a9176c281f4/CASES.md).
- Where it lives, at the pinned commits: [INVARIANT-CANDIDATES.md](https://github.com/agent-passport-system/agent-authority-lifecycle/blob/57eb7421e3437d8d5fc372225dc49a9176c281f4/INVARIANT-CANDIDATES.md), [CASES.md](https://github.com/agent-passport-system/agent-authority-lifecycle/blob/57eb7421e3437d8d5fc372225dc49a9176c281f4/CASES.md), [conformance/activation/v0/vectors.json](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/conformance/activation/v0/vectors.json), [conformance/authority-state/v0/vectors.json](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/conformance/authority-state/v0/vectors.json), [conformance/suspension-causes/v0/vectors.json](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/conformance/suspension-causes/v0/vectors.json), [conformance/capability-binding/v0/vectors.json](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/conformance/capability-binding/v0/vectors.json).

Limits and open questions:
- FINRA Rule 8311 could not be fetched, so composition of suspension causes is stated as externally unsourced. INVARIANT-CANDIDATES.md line 202 says so.
- Sources were fetched by an AI-assisted pass. They were not re-fetched.

### INH-20 action_ref external profile of argentum-core: an APS helper following that profile, pinned at one revision
Class: documented reuse. Relationship: APS implemented a helper following the argentum-core profile and contributed negative test vectors upstream. The later pinned upstream revision was not inspected.

What it is: Make two independent systems compute the same correlation key for the same action, and refuse out-of-domain inputs before hashing.

Contributors and roles:
- giskard09 (individual, handle giskard09, contributed through: argentum-core (the repository holding the action-ref spec and validator, giskard09 is its committer in git)). Roles: original design, design contribution, implementation, source author. Basis: wrote the action-ref spec, the Domain paragraph and the reference validator that APS tracks. Original design here means the argentum external profile, not the concept of an action reference
- Tymofii Pidlisnyi (individual, handle aeoess, contributed through: Agent Passport System (author of the APS draft and holder of the copyright header in the SDK sources)). Roles: implementation, validation. Basis: implemented computeExternalActionRefV1, wrote the 13 conformance vectors, upstreamed negative vectors as argentum-core PR #12

Upstream work and dependencies:
- giskard09/argentum-core docs/spec/action-ref.md at 6ceecf5442fb9a573fdc87a0559755437a7f379f
- plugins/agt_evidence_anchor/action_ref.py::_validate_domain
- draft-etcheverry-action-ref-02 section 6
- w3c-cg/ai-agent-protocol#34

Evidence with public links:
- argentum-core commit ec02c1ea giskard09 "docs(spec): action-ref derivation spec", author 2026-05-16T20:02:52Z, committer 2026-05-16T20:05:04Z (earliest commit touching docs/spec/action-ref.md) [link](https://github.com/giskard09/argentum-core/commit/ec02c1eaf810bbf5b14a7cbb0d008ae24b0f307a). commit author date 2026-05-16T20:02:52Z (as recorded 2026-05-16T17:02:52-03:00), precision second. committer date 2026-05-16T20:05:04Z (as recorded 2026-05-16T17:05:04-03:00), precision second. checked by GET.
- Commit [a4dab78](https://github.com/agent-passport-system/agent-passport-system/commit/a4dab788925544fa8f42e79e6bc87e88a50d244d): "spec: action_ref v1 canonical specification + conformance vectors". commit author date 2026-06-09T21:55:05Z (as recorded 2026-06-09T14:55:05-07:00), precision second. committer date 2026-06-09T21:55:05Z (as recorded 2026-06-09T14:55:05-07:00), precision second. Git author name as recorded: aeoess. Git dates are claims inside the repository.
- argentum-core PR #12 opened by aeoess "action-ref-v1 recomputation fixtures (positive + four negative drift families)" [link](https://github.com/giskard09/argentum-core/pull/12). platform-recorded discussion 2026-06-11T17:17:03Z, precision second. checked by GET.
- argentum-core PR #12 merged by giskard09, merge commit 3aea9c6af1c1fb9a5de7aecd19d4a14bdd1364e4 [link](https://github.com/giskard09/argentum-core/pull/12). mainline merge 2026-06-13T02:15:29Z, precision second. checked by GET.
- argentum-core commit 6ceecf54 giskard09 "ADOPTERS.md: add verified evidence..." (the pinned revision), author and committer time equal [link](https://github.com/giskard09/argentum-core/commit/6ceecf5442fb9a573fdc87a0559755437a7f379f). commit author date 2026-10-02T19:20:03Z, precision second. the row says author and committer time are equal. committer date 2026-10-02T19:20:03Z, precision second. checked by GET.
- Commit [0fb8bb5](https://github.com/agent-passport-system/agent-passport-system/commit/0fb8bb5e2902ddfae86ec7363681f0427693fbb7): "feat!: external action-ref v1 helper adds ASCII, non-empty scope and duplicate-key checks" (adds the pin). commit author date 2026-10-03T06:21:45Z (as recorded 2026-10-02T23:21:45-07:00), precision second. committer date 2026-10-03T06:30:30Z (as recorded 2026-10-02T23:30:30-07:00), precision second. Git author name as recorded: Tymofii Pidlisnyi. Git dates are claims inside the repository.
- Where it lives, at the pinned commits: [src/core/external-action-ref.ts:30-47](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/external-action-ref.ts#L30-L47), [docs/specs/action-ref-v1.md:12-18](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/docs/specs/action-ref-v1.md#L12-L18), [docs/specs/action-ref-v1.md:88-106](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/docs/specs/action-ref-v1.md#L88-L106), [docs/specs/action-ref-v1.md:160-170](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/docs/specs/action-ref-v1.md#L160-L170), [docs/specs/action-ref-v1.md:304](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/docs/specs/action-ref-v1.md#L304), [conformance/action-ref-v1/vectors.json](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/conformance/action-ref-v1/vectors.json), [conformance/action-ref-v1/verify.mjs](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/conformance/action-ref-v1/verify.mjs), [conformance/action-ref-v1/verify.py](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/conformance/action-ref-v1/verify.py), [CHANGELOG.md:359-360](https://github.com/agent-passport-system/agent-passport-system/blob/0fede78a33b9fb62398e510a9b96bb0d0a43975c/CHANGELOG.md#L359-L360).

Limits and open questions:
- Which APS vectors are APS-authored and which mirror argentum-core cases was not diffed.
- The pin was added after the pinned commit existed. Earlier APS text before the pin cited no revision. The spec header date 2026-06-09 predates the pin.
- The ordering between argentum-core action-ref.md and the APS derivation is in UNC-01.
- The preimage of this external form hashes agent_id, action_type, scope and timestamp. The APS attribution primitive in APS-10 hashes different fields. They do not share a construction.

### INH-21 AgentNexus interop fixtures (happy path and scope expansion)
Class: documented reuse. Relationship: supplied fixtures.

What it is: A second independent implementation of scoped delegation chains and monotonic narrowing, expressed as test vectors.

Contributors and roles:
- kevinkaylie (individual, handle kevinkaylie, contributed through: AgentNexus (named in the record and REUSE.toml holds the copyright)). Roles: source author, validation. Basis: kevinkaylie (AgentNexus): authored and supplied the fixtures, holds the copyright per REUSE.toml
- Tymofii Pidlisnyi (individual, handle aeoess, contributed through: Agent Passport System (author of the APS draft and holder of the copyright header in the SDK sources)). Roles: validation.

Upstream work and dependencies:
- AgentNexus

Evidence with public links:
- Commit [095d382](https://github.com/agent-passport-system/agent-passport-system/commit/095d38255a3bc36a9304e33b8eb95501ecf443b4): by kevinkaylie, interop/fixtures/agentnexus/happy-path.json (231 lines) and scope-expansion.json (182 lines). commit author date 2026-04-18T19:57:12Z (as recorded 2026-04-19T03:57:12+08:00), precision second. committer date 2026-04-18T19:57:12Z (as recorded 2026-04-18T12:57:12-07:00), precision second. Git author name as recorded: kevinkaylie. Git dates are claims inside the repository.
- PR #17 opened by kevinkaylie [link](https://github.com/agent-passport-system/agent-passport-system/pull/17). platform-recorded discussion 2026-04-18T04:19:11Z, precision second. checked by GET.
- PR #17 merged [link](https://github.com/agent-passport-system/agent-passport-system/pull/17). mainline merge 2026-04-18T19:57:13Z, precision second. checked by GET.
- File evidence: [interop/agentnexus-roundtrip-report.md:1-9](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/interop/agentnexus-roundtrip-report.md#L1-L9).
- Where it lives, at the pinned commits: [REUSE.toml:57-65](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/REUSE.toml#L57-L65), [interop/run-agentnexus-roundtrip.ts:3](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/interop/run-agentnexus-roundtrip.ts#L3), [interop/agentnexus-roundtrip-report.md](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/interop/agentnexus-roundtrip-report.md).

### INH-22 CTEF v0.3.1 inference-session synthetic fixtures, with a TypeScript cross-check
Class: documented reuse. Relationship: supplied fixtures and generator, plus contributed test code.

What it is: Synthetic inference session evidence fixtures that the APS side can verify.

Contributors and roles:
- lawcontinue (individual, handle lawcontinue). Roles: source author, implementation, validation. Basis: lawcontinue: supplied fixtures and the Python generator (PR #19)
- "deepsearch" co-author trailer on 65ed6d5 (unknown, a label in a git trailer. Whether it is a person, a tool or a project is not established). Roles: none assigned (the trailer shows co-authorship of the commit but not which role). Basis: a co-author trailer naming "deepsearch" on 65ed6d5: identity not established and not guessed
- aryanc381 (individual, handle aryanc381). Roles: implementation, validation. Basis: added a TypeScript cross-check of fixture bytes and signatures (PR #343).
- jcs (Python package) maintainers (project, software project, generator dependency). Roles: source author. Basis: fixtures/inference-session/generate-fixtures.py:26 imports jcs for canonical bytes. The package distribution was not identified beyond the import name
- cryptography (Python package) maintainers (project, software project, generator dependency). Roles: source author. Basis: fixtures/inference-session/generate-fixtures.py:27 imports Ed25519PrivateKey from cryptography for the fixture signatures

Upstream work and dependencies:
- CTEF v0.3.1
- Python package imported as jcs (generator dependency, generate-fixtures.py:26)
- Python package cryptography (generator dependency, generate-fixtures.py:27-28, Ed25519 fixture signatures)

Evidence with public links:
- File evidence: [fixtures/inference-session/generate-fixtures.py:26-28](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/fixtures/inference-session/generate-fixtures.py#L26-L28).
- Commit [65ed6d5](https://github.com/agent-passport-system/agent-passport-system/commit/65ed6d59b6c010f0d0ddfaca27e9ffe2df6c29dd): by lawcontinue, 3 files, 724 insertions, Co-authored-by trailer. commit author date 2026-04-25T18:50:44Z (as recorded 2026-04-26T02:50:44+08:00), precision second. committer date 2026-04-25T18:50:44Z (as recorded 2026-04-25T11:50:44-07:00), precision second. Git author name as recorded: lawcontinue. Git dates are claims inside the repository.
- PR #19 merged, opened 2026-04-25T17:37:06Z [link](https://github.com/agent-passport-system/agent-passport-system/pull/19). mainline merge 2026-04-25T18:50:44Z, precision second. platform-recorded discussion 2026-04-25T17:37:06Z, precision second. pull request opened. checked by GET.
- Commit [2eb9f28](https://github.com/agent-passport-system/agent-passport-system/commit/2eb9f28b3184ae10c6e30b954dac9caff3bbc54d): by Aryan Chauhan, tests/inference-session-fixtures.test.ts 79 lines, Signed-off-by trailer. commit author date 2026-12-04T15:51:01Z (as recorded 2026-12-04T21:21:01+05:30), precision second. committer date 2026-12-04T15:51:01Z (as recorded 2026-12-04T07:51:01-08:00), precision second. Git author name as recorded: Aryan Chauhan. Git dates are claims inside the repository.
- PR #343 merged, opened 2026-12-02T17:16:53Z [link](https://github.com/agent-passport-system/agent-passport-system/pull/343). mainline merge 2026-12-04T15:51:01Z, precision second. platform-recorded discussion 2026-12-02T17:16:53Z, precision second. pull request opened. checked by GET.
- Commit [87e81f7](https://github.com/agent-passport-system/agent-passport-system/commit/87e81f7e7fabae5e32d7630fa5392d25ebadef1f): REUSE.toml entry for fixtures/inference-session/* (branch attribution-fixes-d300, not yet on main). commit author date 2026-12-14T22:56:49Z (as recorded 2026-12-14T14:56:49-08:00), precision second. committer date 2026-12-14T22:56:49Z (as recorded 2026-12-14T14:56:49-08:00), precision second. Git author name as recorded: Tymofii Pidlisnyi. Git dates are claims inside the repository.
- Where it lives, at the pinned commits: [fixtures/inference-session/README.md](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/fixtures/inference-session/README.md), [fixtures/inference-session/generate-fixtures.py](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/fixtures/inference-session/generate-fixtures.py), [fixtures/inference-session/inference-session-fixtures.json](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/fixtures/inference-session/inference-session-fixtures.json), [tests/inference-session-fixtures.test.ts](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/tests/inference-session-fixtures.test.ts).

Limits and open questions:
- The copyright entry exists on branch attribution-fixes-d300 only until that branch lands. tests/inference-session-fixtures.test.ts carries an APS header and is not covered by the entry.

### INH-23 SINT Protocol physical-layer interop section
Class: documented reuse. Relationship: contributed documentation.

What it is: Map APS scope and spend to SINT capability tokens and project SINT tokens back, with a cross-verification of 9 tests.

Contributors and roles:
- pshkv (individual, handle pshkv, contributed through: SINT Protocol (named with the handle in the record)). Roles: source author, validation. Basis: wrote the integration guide section and the cross-verification tests in the SINT repo

Upstream work and dependencies:
- sint-ai/sint-protocol bridge-a2a and capability-tokens

Evidence with public links:
- Commit [bdc039a](https://github.com/agent-passport-system/agent-passport-system/commit/bdc039aae3da1af56648924a49cebe50d8069ee6): by Illia Pashkov, INTEGRATION.md 29 lines added, Co-authored-by trailer. commit author date 2026-04-14T04:12:08Z (as recorded 2026-04-13T21:12:08-07:00), precision second. committer date 2026-04-14T04:12:08Z (as recorded 2026-04-13T21:12:08-07:00), precision second. Git author name as recorded: Illia Pashkov. Git dates are claims inside the repository.
- PR #14 merged, opened 2026-04-11T19:55:58Z [link](https://github.com/agent-passport-system/agent-passport-system/pull/14). mainline merge 2026-04-14T04:12:08Z, precision second. platform-recorded discussion 2026-04-11T19:55:58Z, precision second. pull request opened. checked by GET.
- Where it lives, at the pinned commits: [INTEGRATION.md:108-135](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/INTEGRATION.md#L108-L135).

Limits and open questions:
- The test counts (9 and 38) are claims in the contributor text. The SINT repo was not run.

### INH-24 Cycles reserve, commit, release budget rail adapter
Class: documented reuse. Relationship: contributed code and golden vectors.

What it is: Bind APS governance to a pre-execution budget authority protocol and emit signed permit, release and denial receipts.

Contributors and roles:
- amavashev (individual, handle amavashev, contributed through: Cycles at runcycles.io (named with the handle in the record)). Roles: implementation, validation, source author. Basis: Albert Mavashev (amavashev, Cycles at runcycles.io): authored the adapter scaffold, sign and verify, evidence join integrity, signer authority wiring, golden vectors, and the did:cycles key resolution alignment (PRs #39, #42, #45, #46, #47)
- Tymofii Pidlisnyi (individual, handle aeoess, contributed through: Agent Passport System (author of the APS draft and holder of the copyright header in the SDK sources)). Roles: design contribution. Basis: agreed the two-receipt emission model in issue #25

Evidence with public links:
- Commit [802be9d](https://github.com/agent-passport-system/agent-passport-system/commit/802be9d2e2e4946a05200245ef342d3b805d23af): scaffold by Albert Mavashev. commit author date 2026-05-21T10:08:09Z (as recorded 2026-05-21T06:08:09-04:00), precision second. committer date 2026-05-21T10:08:09Z (as recorded 2026-05-21T06:08:09-04:00), precision second. Git author name as recorded: Albert Mavashev. Git dates are claims inside the repository.
- PR #39 merged [link](https://github.com/agent-passport-system/agent-passport-system/pull/39). mainline merge 2026-05-26T15:32:19Z, precision second. checked by GET.
- PR #42 merged [link](https://github.com/agent-passport-system/agent-passport-system/pull/42). mainline merge 2026-06-01T18:16:48Z, precision second. checked by GET.
- PR #45 merged [link](https://github.com/agent-passport-system/agent-passport-system/pull/45). mainline merge 2026-06-10T23:58:02Z, precision second. checked by GET.
- Commit [f6e273a](https://github.com/agent-passport-system/agent-passport-system/commit/f6e273a234820bf38f32d6215861f1d4fadf3406): did:cycles key resolution alignment. commit author date 2026-06-18T01:47:29Z (as recorded 2026-06-17T21:47:29-04:00), precision second. committer date 2026-06-18T01:47:29Z (as recorded 2026-06-17T18:47:29-07:00), precision second. Git author name as recorded: Albert M. Git dates are claims inside the repository.
- PR #46 merged [link](https://github.com/agent-passport-system/agent-passport-system/pull/46). mainline merge 2026-06-18T01:47:30Z, precision second. checked by GET.
- PR #47 merged [link](https://github.com/agent-passport-system/agent-passport-system/pull/47). mainline merge 2026-06-24T16:22:21Z, precision second. checked by GET.
- issues #25 and #26 opened by amavashev 2026-05-08, closed [link](https://github.com/agent-passport-system/agent-passport-system/issues/25). platform-recorded discussion 2026-05-08, precision day. carried from the first pass, not re-fetched.
- Where it lives, at the pinned commits: [src/v2/payment-rails/cycles/types.ts:1-35](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/payment-rails/cycles/types.ts#L1-L35), [src/v2/payment-rails/cycles/](https://github.com/agent-passport-system/agent-passport-system/tree/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/payment-rails/cycles), [src/v2/key-resolution](https://github.com/agent-passport-system/agent-passport-system/tree/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/key-resolution).

Limits and open questions:
- The upstream commit hashes 9b0fb5e and 61186a2 in the Cycles repo were not verified.

### INH-25 Insight oracle-safety-check: vendored attestation types, ABI commitments and builder, generator and fixtures
Class: documented reuse. Relationship: vendored code (byte-identical copies), contributed generator, fixtures and README.

What it is: Evidence fixtures for an oracle safety check record, with a determinism check, built on vendored Insight source that defines the 26-field EIP-712 type layout and ABI-keccak commitments.

Contributors and roles:
- Insight (oracleinsight.xyz) (project, organization or project named in the copyright header of each vendored file). Roles: source author. Basis: wrote the vendored source types.ts, abi.ts and oracleSafetyCheck.ts. Each file carries "Copyright (c) 2026 Insight (oracleinsight.xyz)" and says it is a byte-identical copy
- imokokok (individual, handle imokokok, contributed through: repository imokokok/insight-aps, whose vendored files carry the Insight copyright header. Whether imokokok is an author or a maintainer for Insight is not stated in the evidence). Roles: implementation, validation, source author. Basis: imokokok: upstream generator (06d3d14, 10 files, 1585 insertions), fixtures (PR #119) and README wording fix (PR #144)
- Tymofii Pidlisnyi (individual, handle aeoess, contributed through: Agent Passport System (author of the APS draft and holder of the copyright header in the SDK sources)). Roles: implementation. Basis: revised generate-fixtures.ts for the draft-03 stage rules in bbbd596, header not changed

Upstream work and dependencies:
- github.com/imokokok/insight-aps (source repository, commit pinned in the conformance suite fixtures/cross-stack/oracle-safety-check/SOURCE.md, pin not read in revision 2)
- EIP-712 typed data hashing through the viem package (oracleSafetyCheck.ts imports hashTypedData and verifyTypedData)
- insight.oracle-safety-check:v2 schema version 2

Evidence with public links:
- Commit [06d3d14](https://github.com/agent-passport-system/agent-passport-system/commit/06d3d14f2ab4756bfa74d7b20848007039a8ff63): "feat(fixtures): upstream generator for insight.oracle-safety-check:v2" by imokokok. commit author date 2026-08-28T04:18:17Z (as recorded 2026-08-28T12:18:17+08:00), precision second. committer date 2026-08-29T06:49:30Z (as recorded 2026-08-29T14:49:30+08:00), precision second. Git author name as recorded: imokokok. Git dates are claims inside the repository.
- PR #119 merged, opened 2026-08-26T03:56:27Z [link](https://github.com/agent-passport-system/agent-passport-system/pull/119). mainline merge 2026-08-29T19:40:42Z, precision second. platform-recorded discussion 2026-08-26T03:56:27Z, precision second. pull request opened. checked by GET.
- Commit [54bb458](https://github.com/agent-passport-system/agent-passport-system/commit/54bb4585e28ff2db144b08629c50403267146092): README wording fix by imokokok (PR #144). commit author date 2026-09-03T21:09:27Z (as recorded 2026-09-04T05:09:27+08:00), precision second. committer date 2026-09-03T21:09:27Z (as recorded 2026-09-03T14:09:27-07:00), precision second. Git author name as recorded: imokokok. Git dates are claims inside the repository.
- PR #144 merged [link](https://github.com/agent-passport-system/agent-passport-system/pull/144). mainline merge 2026-09-03T21:09:28Z, precision second. checked by GET.
- Commit [bbbd596](https://github.com/agent-passport-system/agent-passport-system/commit/bbbd596eb7f529ec89e0e66d7e69591b09b7c45b): re-mint of generate-fixtures.ts for draft-03 stage rules. commit author date 2026-09-20T21:18:39Z (as recorded 2026-09-20T14:18:39-07:00), precision second. committer date 2026-09-20T21:31:56Z (as recorded 2026-09-20T14:31:56-07:00), precision second. Git author name as recorded: Tymofii Pidlisnyi. Git dates are claims inside the repository.
- Commit [87e81f7](https://github.com/agent-passport-system/agent-passport-system/commit/87e81f7e7fabae5e32d7630fa5392d25ebadef1f): REUSE.toml entry for fixtures/oracle-safety-check/README.md (branch attribution-fixes-d300, not yet on main). commit author date 2026-12-14T22:56:49Z (as recorded 2026-12-14T14:56:49-08:00), precision second. committer date 2026-12-14T22:56:49Z (as recorded 2026-12-14T14:56:49-08:00), precision second. Git author name as recorded: Tymofii Pidlisnyi. Git dates are claims inside the repository.
- Where it lives, at the pinned commits: [fixtures/oracle-safety-check/](https://github.com/agent-passport-system/agent-passport-system/tree/de61088d310c832eadd8e4f4d4a26e2e4802798b/fixtures/oracle-safety-check), [fixtures/oracle-safety-check/vendor/insight/types.ts](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/fixtures/oracle-safety-check/vendor/insight/types.ts), [fixtures/oracle-safety-check/vendor/insight/abi.ts](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/fixtures/oracle-safety-check/vendor/insight/abi.ts), [fixtures/oracle-safety-check/vendor/insight/oracleSafetyCheck.ts](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/fixtures/oracle-safety-check/vendor/insight/oracleSafetyCheck.ts), [tsconfig.fixtures.json](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/tsconfig.fixtures.json).

Limits and open questions:
- The README gap is the only one. The generator and vendored sources already carried Insight notices before 87e81f7, and the README now has an entry on the branch.
- Which fixtures are imokokok authored and which are APS authored was not separated. The generated vectors are gitignored here and live in the conformance suite.
- Not traced.

### INH-26 Mycelium Trails companion fixture for permit-receipt-cross-rail
Class: documented reuse. Relationship: supplied fixture.

What it is: A companion fixture binding a Stripe Issuing permit receipt to a cross-rail record.

Contributors and roles:
- giskard09 (individual, handle giskard09, contributed through: Mycelium Trails (giskard09 calls the work "Mycelium Trails / action_ref" in A2A#1672 comment 5158314244)). Roles: source author, validation. Basis: authored the companion fixture (PR #24)
- Tymofii Pidlisnyi (individual, handle aeoess, contributed through: Agent Passport System (author of the APS draft and holder of the copyright header in the SDK sources)). Roles: implementation. Basis: two one-line metadata edits in 13fa4ed and 24f5bdd

Upstream work and dependencies:
- Mycelium Trails (giskard09)

Evidence with public links:
- Commit [9f08fcc](https://github.com/agent-passport-system/agent-passport-system/commit/9f08fcc5f666d3d67e28044d57b1c0322d8731f0): 59 lines added by giskard09. commit author date 2026-05-07T04:07:07Z (as recorded 2026-05-07T01:07:07-03:00), precision second. committer date 2026-05-07T04:07:07Z (as recorded 2026-05-06T21:07:07-07:00), precision second. Git author name as recorded: giskard09. Git dates are claims inside the repository.
- PR #24 merged, opened 2026-05-07T00:57:09Z [link](https://github.com/agent-passport-system/agent-passport-system/pull/24). mainline merge 2026-05-07T04:07:08Z, precision second. platform-recorded discussion 2026-05-07T00:57:09Z, precision second. pull request opened. checked by GET.
- Commit [13fa4ed](https://github.com/agent-passport-system/agent-passport-system/commit/13fa4ede8b9bfbd10eca30fa3a2833c2df77f50e): APS metadata edit. commit author date 2026-05-07T04:37:40Z (as recorded 2026-05-06T21:37:40-07:00), precision second. committer date 2026-05-07T04:37:40Z (as recorded 2026-05-06T21:37:40-07:00), precision second. Git author name as recorded: aeoess. Git dates are claims inside the repository.
- Commit [24f5bdd](https://github.com/agent-passport-system/agent-passport-system/commit/24f5bdd127dbf69e7720cf9e3329642c53dff3d4): APS metadata edit. commit author date 2026-05-07T15:45:44Z (as recorded 2026-05-07T08:45:44-07:00), precision second. committer date 2026-05-07T15:45:44Z (as recorded 2026-05-07T08:45:44-07:00), precision second. Git author name as recorded: aeoess. Git dates are claims inside the repository.
- Commit [87e81f7](https://github.com/agent-passport-system/agent-passport-system/commit/87e81f7e7fabae5e32d7630fa5392d25ebadef1f): REUSE.toml entry (branch attribution-fixes-d300, not yet on main). commit author date 2026-12-14T22:56:49Z (as recorded 2026-12-14T14:56:49-08:00), precision second. committer date 2026-12-14T22:56:49Z (as recorded 2026-12-14T14:56:49-08:00), precision second. Git author name as recorded: Tymofii Pidlisnyi. Git dates are claims inside the repository.
- Where it lives, at the pinned commits: [src/v2/payment-rails/stripe-issuing/fixtures/permit-receipt-cross-rail.mycelium-companion.json](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/payment-rails/stripe-issuing/fixtures/permit-receipt-cross-rail.mycelium-companion.json).

Limits and open questions:
- The copyright entry exists on the branch only until it lands.

### INH-27 Probity pinned JCS corpus CI workflow
Class: documented reuse. Relationship: contributed code.

What it is: A CI job that runs a pinned third-party receipt and JCS corpus against the APS candidate.

Contributors and roles:
- astrogilda (individual, handle astrogilda). Roles: implementation, validation. Basis: authored the CI workflow (PR #213, commit 45cb78e) and a follow-up recording host control (866cfb3).

Upstream work and dependencies:
- Probity corpus (pinned in the workflow)

Evidence with public links:
- Commit [45cb78e](https://github.com/agent-passport-system/agent-passport-system/commit/45cb78e68580d3e915bba5f4e8f475e156b1d970): 85 lines, Signed-off-by Sankalp Gilda. commit author date 2026-10-04T12:55:29Z (as recorded 2026-10-04T08:55:29-04:00), precision second. committer date 2026-10-04T12:55:29Z (as recorded 2026-10-04T08:55:29-04:00), precision second. Git author name as recorded: Sankalp Gilda. Git dates are claims inside the repository.
- Commit [866cfb3](https://github.com/agent-passport-system/agent-passport-system/commit/866cfb3498f99b00c31748729053e6d2140385b3): recording host control. commit author date 2026-10-04T18:41:25Z (as recorded 2026-10-04T14:41:25-04:00), precision second. committer date 2026-10-04T18:41:25Z (as recorded 2026-10-04T14:41:25-04:00), precision second. Git author name as recorded: Sankalp Gilda. Git dates are claims inside the repository.
- PR #213 merged, opened 2026-10-04T13:07:18Z [link](https://github.com/agent-passport-system/agent-passport-system/pull/213). mainline merge 2026-10-04T19:06:25Z, precision second. platform-recorded discussion 2026-10-04T13:07:18Z, precision second. pull request opened. checked by GET.
- Where it lives, at the pinned commits: [.github/workflows/probity-jcs.yml](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/.github/workflows/probity-jcs.yml).

Limits and open questions:
- The Probity corpus itself is not in this repo. Not inspected.

### INH-28 Rust runtime fix: clear spec section for aws-other
Class: documented reuse. Relationship: contributed code.

What it is: A bug fix in the runtime package.

Contributors and roles:
- Math1987 (individual, handle Math1987). Roles: implementation. Basis: wrote the fix (PR #95, 6204dab, 31 lines changed in packages/aps-sdk-runtime/src/lib.rs)

Evidence with public links:
- Commit [6204dab](https://github.com/agent-passport-system/agent-passport-system/commit/6204dab8969fa7425c1fe1d445692918b3efdb21): Signed-off-by Mathieu Colla. commit author date 2026-08-10T17:46:30Z (as recorded 2026-08-10T19:46:30+02:00), precision second. committer date 2026-08-10T17:46:30Z (as recorded 2026-08-10T10:46:30-07:00), precision second. Git author name as recorded: Mathieu Colla. Git dates are claims inside the repository.
- PR #95 merged, opened 2026-08-10T16:30:13Z [link](https://github.com/agent-passport-system/agent-passport-system/pull/95). mainline merge 2026-08-10T17:46:30Z, precision second. platform-recorded discussion 2026-08-10T16:30:13Z, precision second. pull request opened. checked by GET.
- Where it lives, at the pinned commits: [packages/aps-sdk-runtime/src/lib.rs](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/packages/aps-sdk-runtime/src/lib.rs).

Limits and open questions:
- What the aws-other change fixed was not read in detail.

### INH-29 Spend accumulation bug report in the Python SDK
Class: documented reuse. Relationship: bug report.

What it is: spentAmount was read by the spend check and never written, so spend_limit could be exceeded.

Contributors and roles:
- LHMisme420 (individual, handle LHMisme420). Roles: bug reporting. Basis: LHMisme420: found and precisely reported the bug (agent-passport-mcp issue #2)
- Tymofii Pidlisnyi (individual, handle aeoess, contributed through: Agent Passport System (author of the APS draft and holder of the copyright header in the SDK sources)). Roles: implementation. Basis: confirmed the report and fixed it in Python v2.6.0

Evidence with public links:
- agent-passport-mcp issue #2 opened by LHMisme420 [link](https://github.com/agent-passport-system/agent-passport-mcp/issues/2). platform-recorded discussion 2026-06-21T19:59:50Z, precision second. checked by GET.
- issue #2 reply by aeoess "confirmed, and thanks for the precise report", issue closed 2026-07-01T18:25:56Z [link](https://github.com/agent-passport-system/agent-passport-mcp/issues/2). platform-recorded discussion 2026-07-01T18:25:55Z, precision second. platform-recorded discussion 2026-07-01T18:25:56Z, precision second. closed. checked by GET.
- Where it lives, at the pinned commits: [CHANGELOG.md:1006-1015](https://github.com/agent-passport-system/agent-passport-python/blob/b7953bfccd27c50dc9655345939c4355d1e4473f/CHANGELOG.md#L1006-L1015), [CHANGELOG.md:243](https://github.com/agent-passport-system/agent-passport-mcp/blob/a1066e99af048f1caa6333a22f9425596274737c/CHANGELOG.md#L243), [CHANGELOG.md:1768](https://github.com/agent-passport-system/agent-passport-system/blob/0fede78a33b9fb62398e510a9b96bb0d0a43975c/CHANGELOG.md#L1768).

Limits and open questions:
- The reporter is not named in the three CHANGELOG files searched in revision 1. The public thanks is in the issue thread only.

### INH-30 Gateway connector work: PagerDuty Events API v2 and deny path tests
Class: documented reuse. Relationship: contributed code and tests.

What it is: An outbound connector and tests for scope_restricted and key_retired deny paths.

Contributors and roles:
- zhipei-dev (individual, handle zhipei-dev, contributed through: agent-passport-gateway (the repository that merged both pull requests)). Roles: implementation. Basis: zhipei-dev: wrote both pull requests (agent-passport-gateway PRs #3 and #7)

Upstream work and dependencies:
- PagerDuty Events API v2

Evidence with public links:
- agent-passport-gateway PR #3 merged, opened 2026-09-29T13:16:00Z [link](https://github.com/agent-passport-system/agent-passport-gateway/pull/3). mainline merge 2026-09-30T18:41:38Z, precision second. platform-recorded discussion 2026-09-29T13:16:00Z, precision second. pull request opened. checked by GET.
- agent-passport-gateway PR #7 merged, opened 2026-10-06T05:18:45Z [link](https://github.com/agent-passport-system/agent-passport-gateway/pull/7). mainline merge 2026-10-06T15:06:04Z, precision second. platform-recorded discussion 2026-10-06T05:18:45Z, precision second. pull request opened. checked by GET.
- Where it lives, at the pinned commits: [agent-passport-system/agent-passport-gateway](https://github.com/agent-passport-system/agent-passport-gateway).

Limits and open questions:
- PR authorship and merge times are now confirmed by GET. The code in the gateway repository was not read.

### INH-31 In-source design credit: desiorac (A2A#1672, qntm#6, OATR#2, OWASP#802)
Class: documented reuse. Relationship: design input credited in code comments.

What it is: Compound digest, independent temporal proof, anchor lag, cross-issuer lineage, execution attestation and revocation check policy were each prompted by this contributor, per source comments.

Contributors and roles:
- desiorac (individual, handle desiorac). Roles: problem identification, design contribution. Basis: proposed the action_ref field name for joining authorization and execution receipts on A2A#1672 (comment 4166154020), and raised the other items credited in code comments. The comment states that independent timestamping by each implementation makes cross-system correlation harder. Also credited in integrations/mcp-interceptor/aps-interceptor.ts:64 on MCP#1763 for the requirement that a missing receipt is an audit gap, which commit 59555ac implements as the certifyRequired flag

Upstream work and dependencies:
- a2aproject/A2A issue 1672
- qntm issue 6
- OATR issue 2
- OWASP issue 802
- MCP#1763 (repository as abbreviated in the source comment and commit message, not fetched)

Evidence with public links:
- A2A#1672 comment 4166154020 by desiorac. Body: "A lightweight `action_ref` field in the APS receipt pointing to an execution proof ID (or vice versa) would let auditors reconstruct the full chain". The issue body of #1672 does not contain the term. It is the first of 663 thread comments that contains it [link](https://github.com/a2aproject/A2A/issues/1672#issuecomment-4166154020). earliest observed proposal 2026-03-31T22:53:17Z, precision second. checked by GET.
- Commit [0c57992](https://github.com/agent-passport-system/agent-passport-system/commit/0c57992a073fc2ca3cc182f1c1513219116eed7d): compromise window credit "desiorac on qntm#6" in src/core/bilateral-receipt.ts. commit author date 2026-04-01T23:30:45Z (as recorded 2026-04-01T16:30:45-07:00), precision second. committer date 2026-04-01T23:30:45Z (as recorded 2026-04-01T16:30:45-07:00), precision second. Git author name as recorded: aeoess. Git dates are claims inside the repository.
- Commit [8cdec94](https://github.com/agent-passport-system/agent-passport-system/commit/8cdec941ed4eb3a05a4c66545c9cb2f6eaf09e32): fail-closed revocation policy credit "desiorac qntm#6". commit author date 2026-04-02T16:22:44Z (as recorded 2026-04-02T09:22:44-07:00), precision second. committer date 2026-04-02T16:22:44Z (as recorded 2026-04-02T09:22:44-07:00), precision second. Git author name as recorded: aeoess. Git dates are claims inside the repository.
- File evidence: [integrations/mcp-interceptor/aps-interceptor.ts:64](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/integrations/mcp-interceptor/aps-interceptor.ts#L64).
- Commit [59555ac](https://github.com/agent-passport-system/agent-passport-system/commit/59555acfd9b333d91b0a5999487461932342f7e2): "feat: certify_required flag for MCP interceptor (desiorac MCP#1763)" introduces the certifyRequired behavior that the comment describes. commit author date 2026-04-02T06:02:31Z (as recorded 2026-04-01T23:02:31-07:00), precision second. committer date 2026-04-02T06:02:31Z (as recorded 2026-04-01T23:02:31-07:00), precision second. Git author name as recorded: aeoess. Git dates are claims inside the repository.
- Where it lives, at the pinned commits: [integrations/mcp-interceptor/aps-interceptor.ts:64](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/integrations/mcp-interceptor/aps-interceptor.ts#L64), [src/types/policy.ts:93](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/types/policy.ts#L93), [src/types/policy.ts:98](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/types/policy.ts#L98), [src/types/policy.ts:189](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/types/policy.ts#L189), [src/core/policy.ts:754-806](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/policy.ts#L754-L806), [src/core/proof-namespace.ts:6](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/proof-namespace.ts#L6), [src/core/proof-namespace.ts:88](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/proof-namespace.ts#L88), [src/core/anchor-state.ts:7](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/anchor-state.ts#L7), [src/core/delegation.ts:310](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/delegation.ts#L310), [src/core/execution-attestation.ts:19-20](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/execution-attestation.ts#L19-L20), [src/core/execution-attestation.ts:281](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/execution-attestation.ts#L281), [src/core/bilateral-receipt.ts:15](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/bilateral-receipt.ts#L15), [src/types/execution-attestation.ts:7](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/types/execution-attestation.ts#L7), [src/types/execution-attestation.ts:30](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/types/execution-attestation.ts#L30), [src/types/execution-attestation.ts:116](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/types/execution-attestation.ts#L116).

Limits and open questions:
- Only the credit comments and the one thread comment were read. The qntm, OATR, OWASP and MCP#1763 threads were not read, so the exact scope of each idea is not established.

### INH-32 In-source design credit: xsa520 (decision identity, decision artifact spec, separation of decision artifacts from execution receipts)
Class: documented reuse. Relationship: design input credited in code comments and in the signed execution envelope RFC.

What it is: A decision is the same decision across systems only if a canonical question hash matches. The invariant must exist before boundary profiles. Earlier, decision artifacts were proposed to be separate from execution receipts so each can be verified independently.

Contributors and roles:
- xsa520 (individual, handle xsa520). Roles: problem identification, design contribution. Basis: argued that "there is still a missing invariant" on what makes two outcomes the same decision (A2A#1672 comment 4144699371), argued the decision artifact spec, and earlier proposed separating decision artifacts from execution receipts on xsa520/guardian#2 per docs/RFC-SIGNED-EXECUTION-ENVELOPE.md:12-16

Upstream work and dependencies:
- a2aproject/A2A issue 1672
- xsa520/guardian issue 2

Evidence with public links:
- A2A#1672 comment 4144699371 by xsa520 "there is still a missing invariant" [link](https://github.com/a2aproject/A2A/issues/1672#issuecomment-4144699371). earliest observed proposal 2026-03-27T19:12:51Z, precision second. checked by GET.
- Commit [3273ab0](https://github.com/agent-passport-system/agent-passport-system/commit/3273ab0cf87de3e2d6cf9fe35443ab96efa5a829): "rfc: cross-engine signed execution envelope (interop spec)" which names the guardian#2 proposal. commit author date 2026-03-17T22:24:42Z (as recorded 2026-03-17T15:24:42-07:00), precision second. committer date 2026-03-17T22:24:42Z (as recorded 2026-03-17T15:24:42-07:00), precision second. Git author name as recorded: Tymofii Pidlisnyi. Git dates are claims inside the repository.
- Where it lives, at the pinned commits: [src/core/decision-equivalence.ts:270-300](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/decision-equivalence.ts#L270-L300), [src/core/attestation.ts:505](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/attestation.ts#L505), [src/core/action-ref.ts:6](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/action-ref.ts#L6), [docs/RFC-SIGNED-EXECUTION-ENVELOPE.md:12-16](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/docs/RFC-SIGNED-EXECUTION-ENVELOPE.md#L12-L16).

Limits and open questions:
- See UNC-02 for how this interacts with the compound digest. The guardian#2 thread was not fetched in revision 2.

### INH-33 In-source design credit: haroldmalikfrimpong-ops on compound digest, policy hash chaining and Merkle anchoring
Class: documented reuse. Relationship: design input credited in code comments.

What it is: An independent implementation reported in the A2A thread whose compound digest construction APS compared against its own computeCompoundDigest.

Contributors and roles:
- haroldmalikfrimpong-ops (individual, handle haroldmalikfrimpong-ops, contributed through: getagentid.dev (comment 4167286760 says the work is live there)). Roles: design contribution, implementation. Basis: opened A2A#1672 titled "Proposal: Agent Identity Verification for Agent Cards" and shipped an implementation with compound digest, contextEpoch, action_ref and a Merkle tree

Upstream work and dependencies:
- a2aproject/A2A issue 1672
- qntm issue 7

Evidence with public links:
- A2A#1672 opened by haroldmalikfrimpong-ops, title "Proposal: Agent Identity Verification for Agent Cards" [link](https://github.com/a2aproject/A2A/issues/1672). earliest observed proposal 2026-03-22T21:47:40Z, precision second. checked by GET.
- comment 4167425545 by aeoess says the thread "converged" and the implementation "built all of it" [link](https://github.com/a2aproject/A2A/issues/1672#issuecomment-4167425545). platform-recorded discussion 2026-04-01T04:47:24Z, precision second. checked by GET.
- Where it lives, at the pinned commits: [src/core/policy.ts:865](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/policy.ts#L865), [src/core/policy.ts:766](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/policy.ts#L766).

Limits and open questions:
- Which side wrote the compound digest construction first is not established. Both claim it in the thread.

### INH-34 In-source design credit: MoltyCel (qntm#7 security findings, issue #16)
Class: documented reuse. Relationship: security findings credited in code comments, plus a vector format in draft Appendix D.

What it is: Attack findings AV-2, AV-4, AV-5 against aps.txt and governance blocks: unsigned file replacement, malicious Disallow for did:*, expired block shown as valid, block spoofing.

Contributors and roles:
- MoltyCel (individual, handle MoltyCel). Roles: bug reporting. Basis: MoltyCel: found the vulnerabilities and a wallet binding signature mismatch (CHANGELOG line 1925)

Upstream work and dependencies:
- qntm issue 7

Evidence with public links:
- File evidence: [src/core/aps-txt.ts:409-417](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/aps-txt.ts#L409-L417), [src/core/aps-txt.ts:502](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/aps-txt.ts#L502), [src/core/governance-block.ts:211](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/governance-block.ts#L211), [src/core/governance-block.ts:316](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/governance-block.ts#L316), [src/core/governance-block.ts:444](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/governance-block.ts#L444), [src/core/governance-block.ts:464](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/governance-block.ts#L464), [CHANGELOG.md:1925](https://github.com/agent-passport-system/agent-passport-system/blob/0fede78a33b9fb62398e510a9b96bb0d0a43975c/CHANGELOG.md#L1925).
- Where it lives, at the pinned commits: [src/core/aps-txt.ts:409-417](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/aps-txt.ts#L409-L417), [src/core/aps-txt.ts:502](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/aps-txt.ts#L502), [src/core/governance-block.ts:211](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/governance-block.ts#L211), [src/core/governance-block.ts:316](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/governance-block.ts#L316), [src/core/governance-block.ts:444](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/governance-block.ts#L444), [src/core/governance-block.ts:464](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/governance-block.ts#L464), [CHANGELOG.md:1925](https://github.com/agent-passport-system/agent-passport-system/blob/0fede78a33b9fb62398e510a9b96bb0d0a43975c/CHANGELOG.md#L1925).

Limits and open questions:
- MoltyCel is also credited in draft Appendix D for the envelope format used by the aae-envelope vectors, see INH-41.

### INH-35 In-source design credit: agent-morrow, alxvasilevvv, douglasborthwick-crypto, QueBallSharken, FransDevelopment
Class: documented reuse. Relationship: design input credited in code and specs.

What it is: Five further outside contributors are credited in code or specs: fidelity probe drift through compaction and authorized_profile_hash (agent-morrow, w3c-cg#30 and PR 33), method-level matching in aps.txt (alxvasilevvv, openclaw#49971), credential_hash and the two-signature minimum (douglasborthwick-crypto, A2A#1628, evidence commitments in bilateral-receipt.ts), execution attestation gap and co-authorship of the execution boundary spec (QueBallSharken, MITRE atlas-data#11 and OWASP#802), agent.json bridge (FransDevelopment).

Contributors and roles:
- agent-morrow (individual, handle agent-morrow). Roles: problem identification, design contribution. Basis: proposed the drift-through-compaction failure mode and CCS thresholds
- alxvasilevvv (individual, handle alxvasilevvv). Roles: design contribution. Basis: required method-level matching for 1020 agents, credited again in commit 8cdec94
- douglasborthwick-crypto (individual, handle douglasborthwick-crypto, contributed through: InsumerAPI (named with the handle in the record)). Roles: design contribution, bug reporting. Basis: specified the credential_hash pattern and the 2-signature minimum that APS extended to three signatures, and the evidence commitment idea in bilateral-receipt.ts. Also reported the broken insumer-examples link in the README, per commit db78565 (the message says reported by Douglas directly via email)
- QueBallSharken (individual, handle QueBallSharken). Roles: problem identification, design contribution, source author. Basis: identified the authorization-to-execution gap and accepted co-authorship of the execution boundary spec, owning section 4
- FransDevelopment (individual, handle FransDevelopment). Roles: source author. Basis: agent.json spec v1.3 is mapped by the bridge. Authorship of the spec by this handle is as stated in the record

Upstream work and dependencies:
- w3c-cg/ai-agent-protocol#30 and PR 33
- openclaw#49971
- A2A#1628
- MITRE atlas-data#11
- agent-json spec v1.3

Evidence with public links:
- Commit [db78565](https://github.com/agent-passport-system/agent-passport-system/commit/db78565ba28b9f7b2122f4c3ee486dd14988807e): "docs: fix broken insumer-examples link in README (reported by @douglasborthwick-crypto)". The message says the report came directly by email, so the report itself is not independently dated. commit author date 2026-04-22T20:02:18Z (as recorded 2026-04-22T13:02:18-07:00), precision second. committer date 2026-04-22T20:02:18Z (as recorded 2026-04-22T13:02:18-07:00), precision second. Git author name as recorded: aeoess. Git dates are claims inside the repository.
- File evidence: [src/core/fidelity-probe.ts:149](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/fidelity-probe.ts#L149), [src/core/fidelity-probe.ts:383](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/fidelity-probe.ts#L383), [src/core/fidelity-probe.ts:422](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/fidelity-probe.ts#L422), [src/core/aps-txt.ts:59](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/aps-txt.ts#L59), [src/core/aps-txt.ts:239](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/aps-txt.ts#L239), [src/core/bilateral-receipt.ts:9-12](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/bilateral-receipt.ts#L9-L12), [specs/governance-attestation-schema.md:18](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/specs/governance-attestation-schema.md#L18), [specs/governance-attestation-schema.md:140](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/specs/governance-attestation-schema.md#L140), [specs/governance-attestation-schema.md:162](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/specs/governance-attestation-schema.md#L162), [specs/BUILD-EXECUTION-BOUNDARY-SPEC.md:4-11](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/specs/BUILD-EXECUTION-BOUNDARY-SPEC.md#L4-L11), [specs/BUILD-EXECUTION-BOUNDARY-SPEC.md:40](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/specs/BUILD-EXECUTION-BOUNDARY-SPEC.md#L40), [src/interop/agent-json-bridge.ts:6](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/interop/agent-json-bridge.ts#L6), [src/core/execution-attestation.ts:20-21](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/execution-attestation.ts#L20-L21).

Limits and open questions:
- Code comments are undated. The upstream threads for these five were not fetched. BUILD-EXECUTION-BOUNDARY-SPEC.md says the section 4 text was waiting on QueBallSharken. Whether it was ever written was not checked.

### INH-36 qntm bridge and QSP-1 envelope format
Class: documented reuse. Relationship: adopted format.

What it is: Send APS signed execution envelopes through the qntm end-to-end encrypted relay using the QSP-1 format, with matching vectors across TypeScript, noble and Python.

Contributors and roles:
- qntm project and its Agent Identity Working Group (project, software project and working group). Roles: source author. Basis: qntm project and its Agent Identity Working Group (vessenes, 4 of 4 ratification of QSP-1 v1.0 reported on A2A#1672): specified QSP-1 and DID resolution and entity verification
- vessenes (individual, handle vessenes, contributed through: qntm Agent Identity Working Group (the record says the ratifications were reported by this handle on A2A#1672)). Roles: none assigned (the evidence shows reporting of the ratifications and an integration issue (agent-passport-system#5), neither maps to a listed role. The issue body was not read). Basis: reported the 4 of 4 ratification of QSP-1 v1.0 on A2A#1672

Upstream work and dependencies:
- QSP-1 v1.0

Evidence with public links:
- A2A#1672 comment 4116394071 by vessenes reports the ratifications [link](https://github.com/a2aproject/A2A/issues/1672#issuecomment-4116394071). platform-recorded discussion 2026-03-24T08:44Z, precision minute. Minute precision only, carried from revision 1. carried from the first pass, not re-fetched.
- A2A#1672 comment 4118833909 by vessenes [link](https://github.com/a2aproject/A2A/issues/1672#issuecomment-4118833909). platform-recorded discussion 2026-03-24T14:39Z, precision minute. Minute precision only, carried from revision 1. carried from the first pass, not re-fetched.
- File evidence: [src/interop/qntm-bridge.ts:4-13](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/interop/qntm-bridge.ts#L4-L13), [src/interop/qntm-bridge.ts:46-47](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/interop/qntm-bridge.ts#L46-L47).
- issue agent-passport-system#5 "Integration: Encrypted transport layer..." opened by vessenes [link](https://github.com/agent-passport-system/agent-passport-system/issues/5). platform-recorded discussion 2026-03-22T11:39:22Z, precision second. checked by GET.
- Where it lives, at the pinned commits: [src/interop/qntm-bridge.ts:4-13](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/interop/qntm-bridge.ts#L4-L13), [src/interop/qntm-bridge.ts:46-47](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/interop/qntm-bridge.ts#L46-L47), [src/core/entity-verification.ts](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/entity-verification.ts), [src/core/encrypted-messaging.ts](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/encrypted-messaging.ts).

Limits and open questions:
- Whether issue #5 led to the bridge was not established.

### INH-37 OAuth Liu draft family composition vectors
Class: documented reuse. Relationship: verbatim reproduced drafts, with APS-authored mapping table and vectors.

What it is: Carry inputs shaped by three IETF drafts (chain delegation, authorization evidence, Rego policy) into signed APS records that a third party can verify without the SDK.

Contributors and roles:
- Dapeng Liu (individual, contributed through: Alibaba Group (affiliation stated in the draft text)). Roles: source author. Basis: author of all three drafts
- Hongru Zhu (individual, contributed through: Alibaba Group (affiliation stated in the draft text)). Roles: source author. Basis: author of all three drafts
- Suresh Krishnan (individual, contributed through: Cisco (affiliation stated in the draft text)). Roles: source author. Basis: author of all three drafts
- Aaron Parecki (individual, contributed through: Okta (affiliation stated in the draft text)). Roles: source author. Basis: author of all three drafts
- Hui Xue (individual, contributed through: Alibaba Group (affiliation stated in the draft text)). Roles: source author. Basis: additional author of draft-liu-oauth-rego-policy-00 only
- Tymofii Pidlisnyi (individual, handle aeoess, contributed through: Agent Passport System (author of the APS draft and holder of the copyright header in the SDK sources)). Roles: design contribution, validation. Basis: wrote the mapping table and vectors

Upstream work and dependencies:
- draft-liu-oauth-chain-delegation-00 (reproduced copy expires 8 December 2026)
- draft-liu-oauth-authorization-evidence-01 (reproduced copy expires 25 December 2026)
- draft-liu-oauth-rego-policy-00 (reproduced copy expires 11 December 2026)

Evidence with public links:
- File evidence: [interop/oauth-liu-composition/drafts/](https://github.com/agent-passport-system/agent-passport-system/tree/de61088d310c832eadd8e4f4d4a26e2e4802798b/interop/oauth-liu-composition/drafts).
- File evidence: [REUSE.toml:22-31](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/REUSE.toml#L22-L31).
- Commit [9359b88](https://github.com/agent-passport-system/agent-passport-system/commit/9359b88d7e011abd41854cc70bc8b64e927c6493): last commit touching interop/oauth-liu-composition/drafts, a squash of PR #78. Present ancestry on main does not date the landing. commit author date 2026-07-20T16:43:19Z (as recorded 2026-07-20T09:43:19-07:00), precision second. committer date 2026-07-20T16:43:19Z (as recorded 2026-07-20T09:43:19-07:00), precision second. Git author name as recorded: Tymofii Pidlisnyi. Git dates are claims inside the repository.
- PR #78 merged (squash commit 9359b88) [link](https://github.com/agent-passport-system/agent-passport-system/pull/78). mainline merge 2026-07-20T16:43:20Z, precision second. recorded merged_at, carried from the APS-01 row. checked by GET.
- datatracker draft-liu-oauth-chain-delegation revision 00, two history rows [link](https://datatracker.ietf.org/doc/draft-liu-oauth-chain-delegation/). platform-recorded document publication 2026-06-08T01:47:17Z, precision second. Second history row 2026-12-10T07:09:02Z. administrative history event 2026-12-10T07:09:02Z, precision second. second history row of revision 00. The row at 2026-06-08T01:47:17Z is the one publication event for this revision. checked by GET.
- datatracker draft-liu-oauth-authorization-evidence revision 00 [link](https://datatracker.ietf.org/doc/draft-liu-oauth-authorization-evidence/). platform-recorded document publication 2026-06-10T11:29:36Z, precision second. Revision 01 2026-06-22T17:11:26Z (the vendored one), revision 02 2026-11-02T17:47:20Z. platform-recorded document publication 2026-06-22T17:11:26Z, precision second. revision 01, the vendored one. platform-recorded document publication 2026-11-02T17:47:20Z, precision second. revision 02. checked by GET.
- datatracker draft-liu-oauth-rego-policy revision 00 [link](https://datatracker.ietf.org/doc/draft-liu-oauth-rego-policy/). platform-recorded document publication 2026-06-12T09:10:03Z, precision second. checked by GET.
- Where it lives, at the pinned commits: [interop/oauth-liu-composition/](https://github.com/agent-passport-system/agent-passport-system/tree/de61088d310c832eadd8e4f4d4a26e2e4802798b/interop/oauth-liu-composition), [REUSE.toml:22-31](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/REUSE.toml#L22-L31), [LICENSES/LicenseRef-IETF-Trust-TLP.txt](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/LICENSES/LicenseRef-IETF-Trust-TLP.txt).

Limits and open questions:
- The datatracker now shows authorization-evidence at revision 02. APS vendors revision 01.

### INH-38 I-D Appendix D and Acknowledgments: Stian Skogbrott and REMORA
Class: documented reuse. Relationship: supplied invariant and re-expressed cases.

What it is: Per draft -06 Appendix D (lines 17109-17124): "Stian Skogbrott formulated the invariant that token-exchange-attenuation-v0 pins [TOOLHIVE-6424], and four cases of the interop record cosai-ws4-149-decision-to-effect re-express vectors from his REMORA research [REMORA]." The Acknowledgments add his formulation of the decision-to-effect relations and corresponding conformance tests.

Contributors and roles:
- Stian Skogbrott (individual, contributed through: REMORA (the draft Appendix D names the REMORA research as the source of four vector cases. The link of this person to REMORA is as paired in the draft)). Roles: design contribution, validation, source author. Basis: formulated the token exchange attenuation invariant (stacklok/toolhive issue 6424 comment 5401328084) and four vector cases were re-expressed from REMORA research at commit b0e0cbee. The Acknowledgments also credit the decision-to-effect relations and tests

Upstream work and dependencies:
- REMORA (github.com/darklordVirtual/REMORA-research, commit b0e0cbee, September 2026 per the draft)
- TOOLHIVE-6424

Evidence with public links:
- datatracker draft-pidlisnyi-aps revision 06, archive text lines 17109-17124 and 18772 onward [link](https://datatracker.ietf.org/doc/draft-pidlisnyi-aps/). platform-recorded document publication 2026-12-11T20:54:15Z, precision second. checked by GET.

Limits and open questions:
- No match for Skogbrott in the SDK scope. The mapping from his work to SDK code is not established. The repository REMORA-research and the toolhive comment were not fetched.

### INH-39 I-D Acknowledgments and Related Work: CoSAI Workstream 4 contributors on decision-to-effect and evidence sufficiency
Class: documented reuse. Relationship: acknowledged contribution to related work.

What it is: Per the draft Acknowledgments: Imran Siddique contributed to the development of the decision-to-effect and evidence sufficiency work in CoSAI Workstream 4. Jeff Leva and Alex Chernysh contributed to the evidence sufficiency rule as recorded in COSAI-CONTAINMENT.

Contributors and roles:
- Imran Siddique (individual, contributed through: CoSAI Workstream 4 (named in the record title and text)). Roles: design contribution. Basis: Imran Siddique: decision-to-effect and evidence sufficiency work in CoSAI WS4
- Jeff Leva (individual, contributed through: CoSAI Workstream 4 (named in the record title and text)). Roles: design contribution. Basis: Jeff Leva, Alex Chernysh: evidence sufficiency rule recorded in COSAI-CONTAINMENT
- Alex Chernysh (individual, contributed through: CoSAI Workstream 4 (named in the record title and text)). Roles: design contribution. Basis: Jeff Leva, Alex Chernysh: evidence sufficiency rule recorded in COSAI-CONTAINMENT

Upstream work and dependencies:
- CoSAI WS4 discussions 149 and 189
- COSAI-CONTAINMENT

Evidence with public links:
- datatracker draft-pidlisnyi-aps revision 06, archive text Acknowledgments and Related Work around line 7902 [link](https://datatracker.ietf.org/doc/draft-pidlisnyi-aps/). platform-recorded document publication 2026-12-11T20:54:15Z, precision second. checked by GET.

Limits and open questions:
- This work postdates the April 2026 implementation in APS-03 and must not be cited as its source. Siddique appears in the conformance suite clone (21 files) and Leva and Chernysh matched nothing in the SDK or suite clone. The CoSAI discussion dates were not fetched.

### INH-40 I-D Acknowledgments: Ali Pourrahim (Sluicegate) and Emrick Donadei
Class: documented reuse. Relationship: acknowledged research input and a proposal.

What it is: Published -06 Acknowledgments say Pourrahim's Sluicegate, which states non-amplifying delegation in Lean 4, and his proposal to machine-check the narrowing of Section 4.2 informed the formal model of Appendix E, and an early probe of its chain containment result was proved over the Sluicegate chain model. Donadei's decommissioning proposal informs the lifecycle comparison in Section 14.

Contributors and roles:
- Ali Pourrahim (individual, contributed through: Sluicegate (named with the person in the record title)). Roles: formalization, design contribution. Basis: Sluicegate Lean 4 model and the proposal to machine-check narrowing
- Emrick Donadei (individual). Roles: design contribution. Basis: decommissioning proposal

Upstream work and dependencies:
- Sluicegate

Evidence with public links:
- datatracker draft-pidlisnyi-aps revision 06 Acknowledgments (archive text) [link](https://datatracker.ietf.org/doc/draft-pidlisnyi-aps/). platform-recorded document publication 2026-12-11T20:54:15Z, precision second. checked by GET.
- Where it lives, at the pinned commits: [formal/lean/APSFormal](https://github.com/agent-passport-system/agent-passport-system/tree/de61088d310c832eadd8e4f4d4a26e2e4802798b/formal/lean/APSFormal).

Limits and open questions:
- No match for Pourrahim, Sluicegate or Donadei in the SDK scope. The relation between formal/lean (first add 0384195) and the Sluicegate model is not established.

### INH-41 I-D Appendix D vector provenance: Pico Amdal, Action State Group, P. Etcheverry, K. Ives, MoltyCel
Class: documented reuse. Relationship: supplied vectors, published vectors, implementation and vectors, proposed cases, envelope format.

What it is: Appendix D lines 17109-17124 state the relationships precisely.

Contributors and roles:
- Pico Amdal (individual, contributed through: AgentLair (named with the person in the draft)). Roles: source author, validation. Basis: authored and supplied the receipts-amdal and aat-amdal vectors. No mapping to any GitHub handle is asserted
- Action State Group (project, organization). Roles: source author, validation. Basis: Action State Group: published the SCITT COSE vectors against which scitt-cose-vectors-ietf126 records a from-scratch verifier run
- giskard09 (individual, handle giskard09, contributed through: argentum-core (see INH-20)). Roles: source author, implementation, validation. Basis: authored the action-ref-v2 vectors and the implementation that argentum-action-ref-v1v2 runs.
- Tymofii Pidlisnyi (individual, handle aeoess, contributed through: Agent Passport System (author of the APS draft and holder of the copyright header in the SDK sources)). Roles: validation. Basis: wrote the action-ref-v1-negatives vectors against argentum-core, see INH-20
- kenneives (individual, handle kenneives). Roles: design contribution. Basis: proposed the cases of a2a-1496-negative-paths. Validation is not assigned because the evidence read is a proposal and delivery of the cases was not established
- MoltyCel (individual, handle MoltyCel). Roles: source author. Basis: the aae-envelope vectors are written in the envelope format MoltyCel publishes

Evidence with public links:
- datatracker draft-pidlisnyi-aps revision 06 Appendix D lines 17109-17124, quoted: "Naming a contributor does not make that contributor a party to the results recorded here." [link](https://datatracker.ietf.org/doc/draft-pidlisnyi-aps/). platform-recorded document publication 2026-12-11T20:54:15Z, precision second. checked by GET.

Limits and open questions:
- The suite is a separate repository. Per-file contribution was not traced.

### INH-42 viftode4 and TrustChain: bilateral interaction model
Class: documented reuse. Relationship: documented design reuse of an interaction model and its specification.

What it is: Both parties to an interaction sign the same canonical outcome, with an optional third gateway witness signature.

Contributors and roles:
- viftode4 (individual, handle viftode4). Roles: design contribution. Basis: viftode4: source of the bilateral signing idea per src/core/bilateral-receipt.ts:6-8
- Authors of draft-pouwelse-trustchain-01 (individual, plural authors, names not given in the record). Roles: prior art, source author. Basis: specified the bilateral interaction model. Author names were not read in revision 2

Upstream work and dependencies:
- draft-pouwelse-trustchain-01

Evidence with public links:
- Commit [0c57992](https://github.com/agent-passport-system/agent-passport-system/commit/0c57992a073fc2ca3cc182f1c1513219116eed7d): "feat: bilateral receipts + evidence commitments + compromise window" lists "Bilateral Receipts (viftode4/IETF draft-pouwelse-trustchain-01)". commit author date 2026-04-01T23:30:45Z (as recorded 2026-04-01T16:30:45-07:00), precision second. committer date 2026-04-01T23:30:45Z (as recorded 2026-04-01T16:30:45-07:00), precision second. Git author name as recorded: aeoess. Git dates are claims inside the repository.
- datatracker draft-pouwelse-trustchain revision 01 [link](https://datatracker.ietf.org/doc/draft-pouwelse-trustchain/). platform-recorded history event 2018-12-07T08:16:31Z, precision second. The history view shows two revision 01 rows, 2018-12-07T08:16:31Z and 2018-06-05T17:03:27Z, and a revision 00 row at 2018-01-18T17:29:45Z. The view does not establish which row is the initial posting, so all three are platform-recorded history events with unresolved significance. platform-recorded history event 2018-01-18T17:29:45Z, precision second. revision 00 row in the same history view. Its significance is unresolved. platform-recorded history event 2018-06-05T17:03:27Z, precision second. a second revision 01 history row. The Datatracker view used does not say which revision 01 row is the initial posting, so the significance of both rows is unresolved. checked by GET.
- Where it lives, at the pinned commits: [src/core/bilateral-receipt.ts:6-15](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/bilateral-receipt.ts#L6-L15).

Limits and open questions:
- The other two inputs to the same module are credited in INH-31 and INH-35. Which design details came from TrustChain and which from viftode4 directly was not separated.

### INH-43 lowkey-divine and evoked.dev: Hold, Bend, Break fidelity measurement framework
Class: documented reuse. Relationship: documented design input, measurement framework.

What it is: Measure whether an agent holds a principled position under pressure with scores Hold 1.0, Bend 0.3 to 0.7, Break 0.0.

Contributors and roles:
- lowkey-divine (individual, handle lowkey-divine, contributed through: evoked.dev (the GitHub profile blog field)). Roles: original design, source author. Basis: lowkey-divine (profile blog field evoked.dev): source of the Hold/Bend/Break model per src/core/fidelity-probe.ts:9, and a Relational Fidelity Measurement Specification v0.1.0 published at evoked.dev per the comment of 2026-04-06
- Tymofii Pidlisnyi (individual, handle aeoess, contributed through: Agent Passport System (author of the APS draft and holder of the copyright header in the SDK sources)). Roles: implementation. Basis: implemented the APS probe protocol, scoring and attestation (60a86be)

Upstream work and dependencies:
- evoked.dev Relational Fidelity Measurement Specification v0.1.0 (CC BY 4.0 per the issue comment, listed in specs/BUILD-EVALUATION-CONTEXT-TYPES.md:87)

Evidence with public links:
- Commit [b2c7359](https://github.com/agent-passport-system/agent-passport-system/commit/b2c73599b4f24e27d115d7029899a79dba8b0ab5): "Substrate Fidelity Gating" precedes the probe protocol. commit author date 2026-03-26T23:15:14Z (as recorded 2026-03-26T16:15:14-07:00), precision second. committer date 2026-03-26T23:15:14Z (as recorded 2026-03-26T16:15:14-07:00), precision second. Git author name as recorded: aeoess. Git dates are claims inside the repository.
- Commit [60a86be](https://github.com/agent-passport-system/agent-passport-system/commit/60a86bec52c00573e6e1d59a3f6bc6b5edd9078e): "fidelity probe measurement protocol (Hold/Bend/Break)", message says "Collaboration with lowkey-divine (evoked.dev) on measurement framework". commit author date 2026-03-29T23:29:41Z (as recorded 2026-03-29T16:29:41-07:00), precision second. committer date 2026-03-29T23:29:41Z (as recorded 2026-03-29T16:29:41-07:00), precision second. Git author name as recorded: aeoess. Git dates are claims inside the repository.
- issue agent-passport-system#6 "Fidelity Probe: substrate behavioral drift measurement" opened by aeoess [link](https://github.com/agent-passport-system/agent-passport-system/issues/6). platform-recorded discussion 2026-03-29T23:30:32Z, precision second. checked by GET.
- Where it lives, at the pinned commits: [src/core/fidelity-probe.ts:9](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/fidelity-probe.ts#L9).

Limits and open questions:
- The March 2026 date in the code comment is not independently dated. The evoked.dev specification was not fetched.

### INH-44 lowkey-divine: behavioral evaluation context schema (issue #9) accepted with modifications
Class: documented reuse. Relationship: adopted schema additions, with APS modifications.

What it is: Separate evaluation input conditions (EvaluationContext) from evaluation output results (BehavioralAttestationResult) so that a behavioral score travels with the conditions it was measured under.

Contributors and roles:
- lowkey-divine (individual, handle lowkey-divine, contributed through: evoked.dev (the GitHub profile blog field)). Roles: design contribution. Basis: lowkey-divine: proposed schema additions in issue #9 comment 4190618265, including dimensionScores, classification and confidence, and later the measurementType field
- VCOne-AI (individual, handle VCOne-AI). Roles: problem identification. Basis: VCOne-AI: per the issue body, identified the implication for trust credentials that the evaluation context must travel with the score
- Tymofii Pidlisnyi (individual, handle aeoess, contributed through: Agent Passport System (author of the APS draft and holder of the copyright header in the SDK sources)). Roles: design contribution, implementation. Basis: opened issue #9 with a proposed base type, accepted the additions with modifications (result fields moved to a separate result type), and implemented
- jagmarques (individual, handle jagmarques). Roles: design contribution. Basis: jagmarques: suggested a governance framework version field in the thread

Upstream work and dependencies:
- crewAI#4789 (finding by lowkey-divine per the issue body)
- evoked.dev FidelityResult type

Evidence with public links:
- Commit [51816bf](https://github.com/agent-passport-system/agent-passport-system/commit/51816bf02675577edeeebd2dd6be2b89061510c3): specs/BUILD-EVALUATION-CONTEXT-TYPES.md line 4 "lowkey-divine proposed schema additions ... We accepted with modifications". commit author date 2026-04-06T17:15:19Z (as recorded 2026-04-06T10:15:19-07:00), precision second. committer date 2026-04-06T17:15:19Z (as recorded 2026-04-06T10:15:19-07:00), precision second. Git author name as recorded: aeoess. Git dates are claims inside the repository.
- issue #9 opened by aeoess [link](https://github.com/agent-passport-system/agent-passport-system/issues/9). earliest observed proposal 2026-04-05T16:05:23Z, precision second. checked by GET.
- issue #9 comment 4190618265 by lowkey-divine with schema additions [link](https://github.com/agent-passport-system/agent-passport-system/issues/9#issuecomment-4190618265). earliest observed proposal 2026-04-06T06:08:40Z, precision second. checked by GET.
- issue #9 comment 4193484263 by aeoess "Accepted as-is" and "Accepted with modification" [link](https://github.com/agent-passport-system/agent-passport-system/issues/9#issuecomment-4193484263). platform-recorded discussion 2026-04-06T16:30:39Z, precision second. checked by GET.
- Commit [69b7663](https://github.com/agent-passport-system/agent-passport-system/commit/69b766394e7271cd27656b085e389230e9b2e881): "EvaluationContext + BehavioralAttestationResult types, Issue #9 lowkey-divine schema". commit author date 2026-04-06T17:22:52Z (as recorded 2026-04-06T10:22:52-07:00), precision second. committer date 2026-04-06T17:22:52Z (as recorded 2026-04-06T10:22:52-07:00), precision second. Git author name as recorded: aeoess. Git dates are claims inside the repository.
- Commit [2a7995b](https://github.com/agent-passport-system/agent-passport-system/commit/2a7995b7a3bd6a14f872f00b4ce4a78beef7a9f3): "measurementType field on EvaluationContext (lowkey-divine #9)". commit author date 2026-04-07T21:17:01Z (as recorded 2026-04-07T14:17:01-07:00), precision second. committer date 2026-04-07T21:17:01Z (as recorded 2026-04-07T14:17:01-07:00), precision second. Git author name as recorded: aeoess. Git dates are claims inside the repository.
- issue #9 closed as implemented [link](https://github.com/agent-passport-system/agent-passport-system/issues/9). platform-recorded discussion 2026-04-08T04:33:54Z, precision second. checked by GET.
- Where it lives, at the pinned commits: [src/core/evaluation-context.ts:3](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/evaluation-context.ts#L3), [src/types/attestation.ts:327](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/types/attestation.ts#L327), [specs/BUILD-EVALUATION-CONTEXT-TYPES.md:4](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/specs/BUILD-EVALUATION-CONTEXT-TYPES.md#L4).

Limits and open questions:
- The measurementType commit named in the issue thread is 0ccf5c9. The SDK commit found here is 2a7995b. They may be the same change with different hashes after a rewrite. Not reconciled.

### INH-45 Nanook and Gerundium, PDR, and NexusGuard: adopted mechanisms and reciprocal citation
Class: documented reuse. Relationship: documented design reuse of particular mechanisms, with reciprocal chronology.

What it is: A batch of mechanisms in APS cite the PDR paper: probe identity hashing (PDR 5.9), three-axis behavioral fingerprint envelope (PDR 2.2 and 8.10), temporal spread multiplier on confidence (PDR 6.4), sliding window drift detection (PDR 6.6), temporal decay (PDR 7.6.1), HLC session boundaries (APS pattern credited in PDR 7.6.3), specification clarity classification (PDR 3).

Contributors and roles:
- Nanook (unknown, Zenodo creator name. Whether it names a person, a project or an agent is not established). Roles: source author, design contribution. Basis: Zenodo creator of the PDR record. APS probe-identity derives from PDR section 5.9 as quoted by APS. The creator name is a pseudonym or handle, no real name is stated
- Gerundium (unknown, Zenodo creator name and a name in commit adebfc0. Whether it names a person, a project or an agent is not established). Roles: source author. Basis: Zenodo creator of the PDR record and named in commit adebfc0. No real name is stated
- NexusGuard (unknown, named as an issuer of pdr.score.v1 references. The kind of entity was not verified). Roles: none assigned (role beyond being named in src/core/behavioral-fingerprint.ts:12-31 was not read). Basis: NexusGuard: named as an issuer of pdr.score.v1 references in src/core/behavioral-fingerprint.ts:12-31. Its role beyond that was not read
- Saebo et al. (individual). Roles: source author. Basis: named as source of the constraint score reference (axis 3) in the same file
- Tymofii Pidlisnyi (individual, handle aeoess, contributed through: Agent Passport System (author of the APS draft and holder of the copyright header in the SDK sources)). Roles: implementation. Basis: implemented the adapters

Upstream work and dependencies:
- PDR paper v2.19 sections 2.2, 3, 5.9, 6.4, 6.6, 7.6.1, 7.6.3, 8.10
- DOI 10.5281/zenodo.19323172

Evidence with public links:
- Zenodo 10.5281/zenodo.19323172 "PDR in Production", creators Nanook and Gerundium, record version v4, concept DOI 10.5281/zenodo.19154458 [link](https://doi.org/10.5281/zenodo.19323172). platform-recorded deposit or publication 2026-03-29T20:42:27Z, precision second. checked by GET.
- Commit [adebfc0](https://github.com/agent-passport-system/agent-passport-system/commit/adebfc02dd6a819b4463cf3461cf48bda7a546e6): "docs: add PDR in Production citation (Nanook & Gerundium)". commit author date 2026-03-30T02:44:18Z (as recorded 2026-03-29T19:44:18-07:00), precision second. committer date 2026-03-30T02:44:18Z (as recorded 2026-03-29T19:44:18-07:00), precision second. Git author name as recorded: aeoess. Git dates are claims inside the repository.
- Commit [3885ae6](https://github.com/agent-passport-system/agent-passport-system/commit/3885ae6c1884167f605b07249fbabbb85dfe85be): temporal spread multiplier, "Reference: Nanook PDR paper section 6.4". commit author date 2026-03-30T03:50:02Z (as recorded 2026-03-29T20:50:02-07:00), precision second. committer date 2026-03-30T03:50:02Z (as recorded 2026-03-29T20:50:02-07:00), precision second. Git author name as recorded: aeoess. Git dates are claims inside the repository.
- Commit [6d8e9a8](https://github.com/agent-passport-system/agent-passport-system/commit/6d8e9a8e3ae3efadf6dc110cd986eaf39e0e1beb): BehavioralFingerprint three-axis envelope. commit author date 2026-04-11T03:26:40Z (as recorded 2026-04-10T20:26:40-07:00), precision second. committer date 2026-04-11T03:26:40Z (as recorded 2026-04-10T20:26:40-07:00), precision second. Git author name as recorded: aeoess. Git dates are claims inside the repository.
- Commit [7c27c42](https://github.com/agent-passport-system/agent-passport-system/commit/7c27c422a3bec76a5c2e1e5b4b8035403c3689b6): applyTemporalDecay and confidenceBreakdown, PDR 7.6.1. commit author date 2026-04-11T03:32:15Z (as recorded 2026-04-10T20:32:15-07:00), precision second. committer date 2026-04-11T03:32:15Z (as recorded 2026-04-10T20:32:15-07:00), precision second. Git author name as recorded: aeoess. Git dates are claims inside the repository.
- Commit [a4e2d59](https://github.com/agent-passport-system/agent-passport-system/commit/a4e2d5958b658c712a112e53d3158c7807ab5151): sliding window drift detection, PDR 6.6. commit author date 2026-04-11T03:51:38Z (as recorded 2026-04-10T20:51:38-07:00), precision second. committer date 2026-04-11T03:51:38Z (as recorded 2026-04-10T20:51:38-07:00), precision second. Git author name as recorded: aeoess. Git dates are claims inside the repository.
- Commit [92d88ed](https://github.com/agent-passport-system/agent-passport-system/commit/92d88eddeccfaf7ed29a2dc945c7ab4467165726): HLC session boundaries. Message says PDR 7.6.3 "credits APS with HLC gap detection as session boundary", so PDR first cited a proposed APS pattern and APS then implemented it. commit author date 2026-04-11T03:59:15Z (as recorded 2026-04-10T20:59:15-07:00), precision second. committer date 2026-04-11T03:59:15Z (as recorded 2026-04-10T20:59:15-07:00), precision second. Git author name as recorded: aeoess. Git dates are claims inside the repository.
- Commit [72482f5](https://github.com/agent-passport-system/agent-passport-system/commit/72482f5b353128457e16a9e73e6207b7865f352d): probe identity utility, PDR 5.9. commit author date 2026-04-11T04:10:37Z (as recorded 2026-04-10T21:10:37-07:00), precision second. committer date 2026-04-11T04:10:37Z (as recorded 2026-04-10T21:10:37-07:00), precision second. Git author name as recorded: aeoess. Git dates are claims inside the repository.
- Commit [6de3578](https://github.com/agent-passport-system/agent-passport-system/commit/6de3578987f92882719b07149f73a614a498f28d): "Nanook PDR v2.19 adapter batch" release commit. Also says a stale count in a 2026-03-29 APS comment was transcribed by the PDR paper. commit author date 2026-04-11T04:20:46Z (as recorded 2026-04-10T21:20:46-07:00), precision second. committer date 2026-04-11T04:20:46Z (as recorded 2026-04-10T21:20:46-07:00), precision second. Git author name as recorded: aeoess. Git dates are claims inside the repository.
- Where it lives, at the pinned commits: [src/core/probe-identity.ts:6-18](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/probe-identity.ts#L6-L18), [src/core/fidelity-probe.ts:49](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/fidelity-probe.ts#L49), [src/core/behavioral-fingerprint.ts:12-31](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/behavioral-fingerprint.ts#L12-L31), [src/core/time.ts](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/time.ts).

Limits and open questions:
- The direction of influence runs both ways for at least two items. The PDR paper text was not read in revision 2 so each section citation is as quoted by APS commits. NexusGuard identity was not verified.

### INH-46 Steven Kyle Hensley and BBIS: classification grammar and FRCBE naming
Class: documented reuse. Relationship: adopted terminology and design reuse.

What it is: The APS enforcement trust anchor document adopts the closed, bounded, partial, detectable-only, theater classification, and names the sink-authored challenge plus sink-signed effect receipt pair after the Final Refusal-Capable Boundary Event.

Contributors and roles:
- Steven Kyle Hensley (individual, contributed through: BBIS (the grammar is named BBIS in the record)). Roles: original design, source author. Basis: authored the BBIS classification grammar (OWASP #817) and coined FRCBE on corpollc/qntm#7 per docs/ENFORCEMENT-TRUST-ANCHOR.md
- Tymofii Pidlisnyi (individual, handle aeoess, contributed through: Agent Passport System (author of the APS draft and holder of the copyright header in the SDK sources)). Roles: implementation. Basis: adopted the grammar in v1.2 and renamed M4 EffectReceipt to FRCBE in the capability token draft v0.2

Upstream work and dependencies:
- OWASP issue 817
- corpollc/qntm issue 7

Evidence with public links:
- Commit [9d784c2](https://github.com/agent-passport-system/agent-passport-system/commit/9d784c29be9323fbbf668dfbc54a068df32f16ca): "v1.2 adopts BBIS classification grammar per Hensley OWASP#817. FRCBE primitive cited.". commit author date 2026-04-23T18:10:21Z (as recorded 2026-04-23T11:10:21-07:00), precision second. committer date 2026-04-23T18:10:21Z (as recorded 2026-04-23T11:10:21-07:00), precision second. Git author name as recorded: aeoess. Git dates are claims inside the repository.
- Commit [b279b63](https://github.com/agent-passport-system/agent-passport-system/commit/b279b63c452d210caa01a9a74d937e20e1a90391): "v0.2 renames M4 EffectReceipt to FRCBE ... per Hensley qntm#7". commit author date 2026-04-23T18:13:47Z (as recorded 2026-04-23T11:13:47-07:00), precision second. committer date 2026-04-23T18:13:47Z (as recorded 2026-04-23T11:13:47-07:00), precision second. Git author name as recorded: aeoess. Git dates are claims inside the repository.
- Where it lives, at the pinned commits: [docs/ENFORCEMENT-TRUST-ANCHOR.md:13](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/docs/ENFORCEMENT-TRUST-ANCHOR.md#L13), [docs/ENFORCEMENT-TRUST-ANCHOR.md:95](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/docs/ENFORCEMENT-TRUST-ANCHOR.md#L95), [docs/ENFORCEMENT-TRUST-ANCHOR.md:135-139](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/docs/ENFORCEMENT-TRUST-ANCHOR.md#L135-L139), [docs/CAPABILITY-TOKEN-SPEC-DRAFT.md:20-24](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/docs/CAPABILITY-TOKEN-SPEC-DRAFT.md#L20-L24).

Limits and open questions:
- The OWASP and qntm threads were not fetched in revision 2.

### INH-47 VCOne-AI: attestation freshness and evidence-based grading
Class: documented reuse. Relationship: design input credited in code and commit.

What it is: Two credited contributions from A2A#1712: typed staleness for snapshot versus rotating versus static attestations, and grading by evidence quality and not by identity method prefix.

Contributors and roles:
- VCOne-AI (individual, handle VCOne-AI). Roles: problem identification. Basis: VCOne-AI: identified the method-prefix grading problem (src/core/attestation.ts:145-151) and the snapshot TTL semantics problem (src/core/freshness.ts:6)

Upstream work and dependencies:
- a2aproject/A2A issue 1712

Evidence with public links:
- Commit [335da72](https://github.com/agent-passport-system/agent-passport-system/commit/335da7244d4ae734256d1860b2a5e4aecc9f3656): "feat: action_ref + attestation freshness + evidence-based grade" credits A2A#1712 VCOne-AI for freshness and for evidence-based grade, and A2A#1672 xsa520/desiorac for action_ref. commit author date 2026-04-05T16:54:39Z (as recorded 2026-04-05T09:54:39-07:00), precision second. committer date 2026-04-05T16:54:39Z (as recorded 2026-04-05T09:54:39-07:00), precision second. Git author name as recorded: aeoess. Git dates are claims inside the repository.
- Where it lives, at the pinned commits: [src/core/attestation.ts:145-151](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/attestation.ts#L145-L151), [src/core/freshness.ts:6](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/freshness.ts#L6).

Limits and open questions:
- A2A#1712 was not fetched in revision 2.

### INH-48 0xbrainkid: trust_context in ExecutionAttestation
Class: documented reuse. Relationship: design input credited in commit and type comments.

What it is: Trust score and grade at execution time included in the signed body so that it can be correlated in time.

Contributors and roles:
- 0xbrainkid (individual, handle 0xbrainkid). Roles: design contribution. Basis: 0xbrainkid (handle only): source of trust_context, cited as "NVIDIA#682". The upstream repository name behind that shorthand is unverified and no issue link is given here

Upstream work and dependencies:
- issue 682 in a repository abbreviated NVIDIA in the commit message (unverified)

Evidence with public links:
- Commit [8cdec94](https://github.com/agent-passport-system/agent-passport-system/commit/8cdec941ed4eb3a05a4c66545c9cb2f6eaf09e32): "trust_context in ExecutionAttestation (0xbrainkid NVIDIA#682)". commit author date 2026-04-02T16:22:44Z (as recorded 2026-04-02T09:22:44-07:00), precision second. committer date 2026-04-02T16:22:44Z (as recorded 2026-04-02T09:22:44-07:00), precision second. Git author name as recorded: aeoess. Git dates are claims inside the repository.
- Where it lives, at the pinned commits: [src/types/execution-attestation.ts:70](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/types/execution-attestation.ts#L70), [src/types/execution-attestation.ts:108](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/types/execution-attestation.ts#L108).

Limits and open questions:
- Complete upstream repository identity not verified. Do not publish an issue link until it is.

### INH-49 ymc182 and MeshCap: per-invocation ToolRequirements
Class: documented reuse. Relationship: design input credited in source comment.

What it is: Tools declare per-invocation trust demands such as minimum passport grade.

Contributors and roles:
- ymc182 (individual, handle ymc182, contributed through: MeshCap (named as ymc182/MeshCap in the source comment)). Roles: design contribution. Basis: ymc182 (MeshCap): source of the ToolRequirements interface per the comment "Source: ymc182/MeshCap on A2A#1628" at src/core/tool-integrity.ts:34-35

Upstream work and dependencies:
- a2aproject/A2A issue 1628
- OWASP issue 802 (tool integrity taxonomy, separate credit)

Evidence with public links:
- Commit [8cdec94](https://github.com/agent-passport-system/agent-passport-system/commit/8cdec941ed4eb3a05a4c66545c9cb2f6eaf09e32): tool-integrity.ts introduced, message cites "OWASP#802 Layer 2" for the module and "ToolRequirements interface for per-invocation trust demands". commit author date 2026-04-02T16:22:44Z (as recorded 2026-04-02T09:22:44-07:00), precision second. committer date 2026-04-02T16:22:44Z (as recorded 2026-04-02T09:22:44-07:00), precision second. Git author name as recorded: aeoess. Git dates are claims inside the repository.
- Where it lives, at the pinned commits: [src/core/tool-integrity.ts:34-35](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/tool-integrity.ts#L34-L35).

Limits and open questions:
- A2A#1628 was not fetched in revision 2. Naming the OWASP taxonomy does not cover this credit, so both appear here.

### INH-50 piiiico: credential verification timing policy
Class: documented reuse. Relationship: design input credited in code, docs and commit.

What it is: A credential declares when it must be re-verified: at acceptance, at every action evaluation, or both.

Contributors and roles:
- piiiico (individual, handle piiiico). Roles: design contribution. Basis: piiiico (handle only): proposed the policy on the a2aproject/A2A governance metadata thread per src/v2/credential-check-policy/types.ts:6, src/types/passport.ts:104-109 and README.md:202. The thread number was not located

Upstream work and dependencies:
- a2aproject/A2A governance metadata thread (number not located)

Evidence with public links:
- Commit [28ac052](https://github.com/agent-passport-system/agent-passport-system/commit/28ac052c63a6c5793930ae03814a121f332ae837): "credentialCheckPolicy, verification timing policy for governance metadata (proposed by @piiiico on a2aproject/A2A)". commit author date 2026-04-10T18:13:34Z (as recorded 2026-04-10T11:13:34-07:00), precision second. committer date 2026-04-10T18:13:34Z (as recorded 2026-04-10T11:13:34-07:00), precision second. Git author name as recorded: aeoess. Git dates are claims inside the repository.
- Where it lives, at the pinned commits: [src/v2/credential-check-policy/types.ts:6](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/credential-check-policy/types.ts#L6), [src/types/passport.ts:104-109](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/types/passport.ts#L104-L109), [README.md:202](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/README.md#L202).

### INH-51 Kelisi808, xsa520 and ngallo: inputs to the cross-engine signed execution envelope RFC
Class: documented reuse. Relationship: design inputs named in an RFC document.

What it is: Three independent conversations are named as inputs: a shared signed execution envelope with 7 minimum fields, separation of decision artifacts from execution receipts, and Proof of Continuity versus Proof of Possession.

Contributors and roles:
- Kelisi808 (individual, handle Kelisi808). Roles: design contribution. Basis: Kelisi808: proposed a shared signed execution envelope with 7 minimum fields on crewAIInc/crewAI#4560
- xsa520 (individual, handle xsa520). Roles: design contribution. Basis: xsa520: proposed separating decision artifacts from execution receipts on xsa520/guardian#2, see also INH-32
- ngallo (individual, handle ngallo). Roles: problem identification. Basis: raised Proof of Continuity versus Proof of Possession on decentralized-identity/trustworthy-autonomous-agents#3

Upstream work and dependencies:
- crewAIInc/crewAI#4560
- xsa520/guardian#2
- decentralized-identity/trustworthy-autonomous-agents#3

Evidence with public links:
- Commit [3273ab0](https://github.com/agent-passport-system/agent-passport-system/commit/3273ab0cf87de3e2d6cf9fe35443ab96efa5a829): "rfc: cross-engine signed execution envelope (interop spec)", docs/RFC-SIGNED-EXECUTION-ENVELOPE.md:12-16 says the conversations occurred in March 2026. commit author date 2026-03-17T22:24:42Z (as recorded 2026-03-17T15:24:42-07:00), precision second. committer date 2026-03-17T22:24:42Z (as recorded 2026-03-17T15:24:42-07:00), precision second. Git author name as recorded: Tymofii Pidlisnyi. Git dates are claims inside the repository.
- Where it lives, at the pinned commits: [docs/RFC-SIGNED-EXECUTION-ENVELOPE.md:12-16](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/docs/RFC-SIGNED-EXECUTION-ENVELOPE.md#L12-L16).

Limits and open questions:
- The three upstream threads were not fetched in revision 2, so their dates are unverified.

### INH-52 Tradelord223: x402 bug reports
Class: documented reuse. Relationship: bug reports credited in commit messages.

What it is: A stale default facilitator URL that returned 404, and a concurrent duplicate settlement under overlapping submitPayment calls.

Contributors and roles:
- Tradelord223 (individual, handle Tradelord223). Roles: bug reporting. Basis: Tradelord223: reported the facilitator endpoint problem (fix 711e073, #269) and the concurrent duplicate settlement (fix c0af9f7, #270)

Evidence with public links:
- Commit [711e073](https://github.com/agent-passport-system/agent-passport-system/commit/711e0733f227cb2c96161e0432cf711588fd7135): x402 facilitator URL fix, "Reported by Tradelord223.". commit author date 2026-11-24T17:53:01Z (as recorded 2026-11-24T09:53:01-08:00), precision second. committer date 2026-11-24T17:53:01Z (as recorded 2026-11-24T09:53:01-08:00), precision second. Git author name as recorded: Tymofii Pidlisnyi. Git dates are claims inside the repository.
- Commit [c0af9f7](https://github.com/agent-passport-system/agent-passport-system/commit/c0af9f75a108e14bb0303e59994aa4ebe970a625): verify and settle at most once per invoice, "Reported by Tradelord223.". commit author date 2026-11-24T17:57:27Z (as recorded 2026-11-24T09:57:27-08:00), precision second. committer date 2026-11-24T17:57:27Z (as recorded 2026-11-24T09:57:27-08:00), precision second. Git author name as recorded: Tymofii Pidlisnyi. Git dates are claims inside the repository.
- Where it lives, at the pinned commits: [src/v2/payment-rails/x402](https://github.com/agent-passport-system/agent-passport-system/tree/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/payment-rails/x402).

Limits and open questions:
- The original reports were not located or fetched.

### INH-53 pxpipe: empirical word-confusion findings used for read fidelity assumptions
Class: documented reuse. Relationship: empirical input.

What it is: Word handles read back correctly in 13 of 15 trials while raw hex digests read back correctly in 0 of 15, supplying the assumed word-confusion rate q of about 2/15 per handle readback.

Contributors and roles:
- pxpipe (unknown, handle pxpipe, handle only. Whether it names a person, an organization or a project is not established). Roles: source author. Basis: pxpipe (handle only, entity kind unknown): source of the README and LEGIBILITY-AUDIT findings per docs/read-fidelity-receipt-spec.md:29-35. The person or organization behind the handle and the exact artifact revision are unverified

Upstream work and dependencies:
- pxpipe README and LEGIBILITY-AUDIT (revision not recorded)

Evidence with public links:
- Commit [42b1fd7](https://github.com/agent-passport-system/agent-passport-system/commit/42b1fd72c64ed59b2b805f97127d70ce61232e36): introduces the spec, which states the numbers were verified 2026-07-04 against the pxpipe README by the maintainer. commit author date 2026-07-05T01:24:24Z (as recorded 2026-07-04T18:24:24-07:00), precision second. committer date 2026-07-05T01:24:24Z (as recorded 2026-07-04T18:24:24-07:00), precision second. Git author name as recorded: aeoess. Git dates are claims inside the repository.
- Where it lives, at the pinned commits: [docs/read-fidelity-receipt-spec.md:29-35](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/docs/read-fidelity-receipt-spec.md#L29-L35).

Limits and open questions:
- Not fetched in revision 2. Used by APS-13.

### INH-54 in-toto Statement, DSSE and the Veritas Acta Decision Receipt predicate
Class: documented reuse. Relationship: adopted envelope formats and a proposed predicate type.

What it is: The decision receipt is emitted as a DSSE-style signed in-toto Statement carrying a predicate of type https://veritasacta.com/attestation/decision-receipt/v0.1.

Contributors and roles:
- in-toto project (project, software and standards project). Roles: source author. Basis: in-toto project: in-toto Statement v1 and DSSE format
- tomjwxf (individual, handle tomjwxf). Roles: design contribution, source author. Basis: author of in-toto/attestation PR #549 proposing the Decision Receipt predicate. The link between this handle and the veritasacta.com domain was not verified
- Tymofii Pidlisnyi (individual, handle aeoess, contributed through: Agent Passport System (author of the APS draft and holder of the copyright header in the SDK sources)). Roles: implementation. Basis: implemented emission in src/decisionReceipt.ts and commented on PR #549

Upstream work and dependencies:
- in-toto/attestation PR 549 (proposed predicate)
- DSSE
- @veritasacta/verify

Evidence with public links:
- in-toto/attestation PR #549 opened by tomjwxf [link](https://github.com/in-toto/attestation/pull/549). earliest observed proposal 2026-04-16T08:10:56Z, precision second. checked by GET.
- Commit [ccf5c15](https://github.com/agent-passport-system/agent-passport-system/commit/ccf5c15e66a015de078d44f71d0068b067abc8ac): introduces src/decisionReceipt.ts and cites PR 549. commit author date 2026-04-23T06:40:25Z (as recorded 2026-04-22T23:40:25-07:00), precision second. committer date 2026-04-23T06:40:25Z (as recorded 2026-04-22T23:40:25-07:00), precision second. Git author name as recorded: aeoess. Git dates are claims inside the repository.
- PR #549 closed without merge [link](https://github.com/in-toto/attestation/pull/549). platform-recorded discussion 2026-04-27T18:13:10Z, precision second. merged is false. The predicate remains a proposal at that PR. checked by GET.
- Where it lives, at the pinned commits: [src/decisionReceipt.ts:6-35](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/decisionReceipt.ts#L6-L35).

Limits and open questions:
- The predicate is a proposal and its PR was closed unmerged on the date shown. Any statement that it is part of in-toto is wrong.

### INH-58 babyblueviper1: RevocationHistoryEvent proposal (issue #89) and the resulting revocation verification corpus
Class: documented reuse. Relationship: credited proposal, with the proposed record type rejected and a corpus delivered.

What it is: The proposal added a RevocationHistoryEvent and publication_proof for non-equivocation. The reply states the extra history event did not survive schema review and the vectors run against existing delegation and principal-binding revocation records, with publication proof kept separate.

Contributors and roles:
- babyblueviper1 (individual, handle babyblueviper1). Roles: design contribution. Basis: proposed the RevocationHistoryEvent and publication proof in issue #89. The proposed event was not adopted. The record says they said they would run the reference verifier on the corpus, which is an intention and not a recorded run
- Tymofii Pidlisnyi (individual, handle aeoess, contributed through: Agent Passport System (author of the APS draft and holder of the copyright header in the SDK sources)). Roles: implementation, validation. Basis: implemented src/v2/revocation-verification and the known-answer corpus

Upstream work and dependencies:
- agent-passport-system issue 89, referencing issue 88

Evidence with public links:
- issue #89 opened by babyblueviper1 [link](https://github.com/agent-passport-system/agent-passport-system/issues/89). earliest observed proposal 2026-08-04T08:58:08Z, precision second. checked by GET.
- Commit [80d5508](https://github.com/agent-passport-system/agent-passport-system/commit/80d55080ccc054d13c049fea4c0c9b78a9e40fec): cross-object delegation revocation check, artifact digest, publication boundary, known-answer corpus. commit author date 2026-08-26T20:11:05Z (as recorded 2026-08-26T13:11:05-07:00), precision second. committer date 2026-08-26T20:11:05Z (as recorded 2026-08-26T13:11:05-07:00), precision second. Git author name as recorded: Tymofii Pidlisnyi. Git dates are claims inside the repository.
- Commit [76bf768](https://github.com/agent-passport-system/agent-passport-system/commit/76bf76828cc4ede61ecf5d3e1e1193705af6b436): intrinsic-first check order. commit author date 2026-08-26T20:31:18Z (as recorded 2026-08-26T13:31:18-07:00), precision second. committer date 2026-08-26T20:31:18Z (as recorded 2026-08-26T13:31:18-07:00), precision second. Git author name as recorded: Tymofii Pidlisnyi. Git dates are claims inside the repository.
- PR #123 merged [link](https://github.com/agent-passport-system/agent-passport-system/pull/123). mainline merge 2026-08-26T21:01:37Z, precision second. checked by GET.
- issue #89 closed as completed [link](https://github.com/agent-passport-system/agent-passport-system/issues/89). platform-recorded discussion 2026-08-26T21:15:54Z, precision second. checked by GET.
- Where it lives, at the pinned commits: [src/v2/revocation-verification/](https://github.com/agent-passport-system/agent-passport-system/tree/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/revocation-verification).

Limits and open questions:
- revision 1 searched only for the abandoned identifiers and concluded there was no trace. That conclusion was wrong. Whether babyblueviper1 ran the verifier was not checked.

### INH-59 imokokok: PriorSeal sibling adapter and historical APS fixtures (issue #163)
Class: documented reuse. Relationship: sibling integration, APS supplied fixtures. The adapter is not incorporated into APS.

What it is: An adapter in the PriorSeal repository verifies APS decision receipts and carries decision_ref inside a principal-signed exact-call authorization.

Contributors and roles:
- imokokok (individual, handle imokokok, contributed through: PriorSeal (named with the handle in the record)). Roles: design contribution, implementation. Basis: imokokok (PriorSeal): proposed the binding in issue #163 and maintains the adapter in the PriorSeal repository
- Tymofii Pidlisnyi (individual, handle aeoess, contributed through: Agent Passport System (author of the APS draft and holder of the copyright header in the SDK sources)). Roles: validation. Basis: supplied the APS decision input fixtures (948f99b)

Upstream work and dependencies:
- imokokok/PriorSeal examples/aps-priorseal-decision-binding-v1 at a9288dc22eff0804492112c7319d9b8510001e02

Evidence with public links:
- issue #163 opened by imokokok [link](https://github.com/agent-passport-system/agent-passport-system/issues/163). earliest observed proposal 2026-09-12T07:58:04Z, precision second. checked by GET.
- Commit [948f99b](https://github.com/agent-passport-system/agent-passport-system/commit/948f99b85343bef2c6fa677c8543965caacfc087): "fixtures: APS decision inputs for the PriorSeal sibling adapter (#163)". On a branch, not on main, and the fixtures are absent from the current tree. commit author date 2026-09-19T17:41:42Z (as recorded 2026-09-19T10:41:42-07:00), precision second. committer date 2026-09-19T17:58:40Z (as recorded 2026-09-19T10:58:40-07:00), precision second. Git author name as recorded: Tymofii Pidlisnyi. Git dates are claims inside the repository.
- issue #163 closed as completed [link](https://github.com/agent-passport-system/agent-passport-system/issues/163). platform-recorded discussion 2026-09-20T09:04:35Z, precision second. checked by GET.
- Where it lives, at the pinned commits: [INTEGRATION.md:137-165](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/INTEGRATION.md#L137-L165), [fixtures/priorseal-decision-binding](https://github.com/agent-passport-system/agent-passport-system/tree/948f99b/fixtures/priorseal-decision-binding).

Limits and open questions:
- INTEGRATION.md says the APS inputs at PriorSeal a9288dc2 are byte-identical to 948f99b8 and that the adapter suite passes 24 of 24. Neither was re-run in revision 2.

### INH-60 OWASP AIVSS section 3.6 worked scenarios as named adversarial fixtures
Class: documented reuse. Relationship: documented reuse of published scenarios, scoped to the translated fixtures.

What it is: tests/adversarial.ts ingests ten worked scenarios from section 3.6 of the AIVSS scoring document (v0.8, with the v1.0 public review draft noted in the source comment) as named adversarial fixtures. Each test maps a scenario to the APS primitive that constrains the attack class. The source comment says APS does not claim to remediate the underlying capability.

Contributors and roles:
- OWASP AIVSS project (project, project named in tests/adversarial.ts:375-377 by repository path OWASP/www-project-artificial-intelligence-vulnerability-scoring-system). Roles: source author. Basis: authored the AIVSS v0.8 scoring document and the section 3.6 worked scenarios that tests/adversarial.ts translates into named adversarial fixtures. Individual authors were not read
- Tymofii Pidlisnyi (individual, handle aeoess, contributed through: Agent Passport System (author of the APS draft and holder of the copyright header in the SDK sources)). Roles: implementation. Basis: ingested the ten scenarios as named fixtures in commit 8d17383 and mapped each to an APS primitive

Upstream work and dependencies:
- AIVSS Scoring System For OWASP Agentic AI Core Security Risks v0.8, section 3.6 (OWASP/www-project-artificial-intelligence-vulnerability-scoring-system, assets/publications, accessed 2026-04-26 per the source comment)

Evidence with public links:
- Commit [8d17383](https://github.com/agent-passport-system/agent-passport-system/commit/8d17383b5e4de6e44f5d90f2e874961b2faaba60): "tests: ingest AIVSS v1 section 3.6 worked scenarios as named adversarial fixtures" says 10 OWASP-canonical scenarios were added to tests/adversarial.ts with citation, source https://aivss.owasp.org accessed 2026-04-26. commit author date 2026-04-27T00:23:36Z (as recorded 2026-04-26T17:23:36-07:00), precision second. committer date 2026-04-27T00:23:36Z (as recorded 2026-04-26T17:23:36-07:00), precision second. Git author name as recorded: aeoess. Git dates are claims inside the repository.
- File evidence: [tests/adversarial.ts:373-392](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/tests/adversarial.ts#L373-L392).
- Where it lives, at the pinned commits: [tests/adversarial.ts:373-392](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/tests/adversarial.ts#L373-L392).

Limits and open questions:
- The scope of the reuse is the translated fixtures only. The AIVSS document was not fetched in revision 2.2, so the scenario text and the individual authors are not recorded. The commit message calls the document a v1 public review draft while the source comment names v0.8 as the source and v1.0 as a preserved sequence, and the difference was not reconciled.

## 3. APS-authored artifacts

These are APS implementations and profiles. Each entry names the exact artifact, the mechanisms it borrows and the implementation choices APS made. None of them claims originality, priority, correctness or adoption by others. The limits listed under each entry state what it does not establish.

### APS-01 Seven-facet comparator and subtree budget ledger for delegation records
Class: APS contribution.

APS-authored artifact: A comparator that checks a child delegation against a parent on seven required facets (src/v2/authority-delegation/compare.ts), a verifier for chains (verify.ts), and InMemoryAuthorityBudgetLedger, a single-process reference ledger for cumulative subtree spend (budget.ts).

What it is: A delegation record carries seven required authority facets and a child is accepted only if every facet is no wider than the parent. Spend is accounted cumulatively across a delegation subtree.

What this entry does not establish: originality, priority over earlier or parallel work, correctness beyond the cited vectors and tests, or adoption by anyone else. It records an APS implementation or profile and the sources it builds on.

Contributors and roles:
- Tymofii Pidlisnyi (individual, handle aeoess, contributed through: Agent Passport System (author of the APS draft and holder of the copyright header in the SDK sources)). Roles: design contribution, implementation. Basis: Tymofii Pidlisnyi (aeoess): specified and implemented. Git author names on this lineage vary, see UNC-04
- Claude model sessions (ai-session). Participation evidence: Co-Authored-By: Claude Opus 5 trailer on 2 of the 42 commits that touch src/v2/authority-delegation (74cedd7, c65af6d). Trailers were stopped on 2026-09-09, so the count is a floor. Specific role: unestablished. Observed activity: none established in the evidence. Evidence source: git commits 74cedd7 and c65af6d in agent-passport-system.

Upstream work and dependencies:
- INH-05
- INH-06

Borrowed mechanisms:
- The rule that authority only narrows down a chain (INH-05, INH-06).

APS implementation choices (no originality claim):
- The choice of seven closed facets inside the signed content with a defined component order per facet.
- Signed remaining depth rather than a hop counter.
- A ledger that must provide all-ancestors atomicity and idempotency. The reference ledger documents its single-process boundary at budget.ts:29-33 and distributed use must replace it with a store providing the same properties.

Evidence with public links:
- Commit [1f8dd5c](https://github.com/agent-passport-system/agent-passport-system/commit/1f8dd5c9b3f0a0b43c8b90adae4ecb124bc59c1b): "feat: v1.1 implementation" (scope narrowing and depth limits in src/core/delegation.ts, the earlier core form, not the seven-facet format). commit author date 2026-02-20T00:52:30Z (as recorded 2026-02-19T16:52:30-08:00), precision second. committer date 2026-02-20T00:52:30Z (as recorded 2026-02-19T16:52:30-08:00), precision second. Git author name as recorded: ClawRot. Git dates are claims inside the repository.
- Zenodo 10.5281/zenodo.18749779 "The Agent Social Contract". Deposited PDF text read in revision 2 states "Scope narrowing: Sub-delegations can only have equal or narrower scope than their parent" and "Depth limits (v1.1)" [link](https://doi.org/10.5281/zenodo.18749779). platform-recorded deposit or publication 2026-02-23T20:51:56Z, precision second. checked by GET.
- Zenodo 10.5281/zenodo.19260073 "Faceted Authority Attenuation: A Product Lattice Model for AI Agent Governance" [link](https://doi.org/10.5281/zenodo.19260073). platform-recorded deposit or publication 2026-03-27T17:20:56Z, precision second. The paper title is a lead on the facet idea. It does not date the seven-facet format. checked by GET.
- Commit [647fbf7](https://github.com/agent-passport-system/agent-passport-system/commit/647fbf70f292d872597b4225c4248f99afb2aa9b): "v2 receipt-core, delegation, identity-binding, and OAuth composition vectors", on branch artifact-2026 and not on main. commit author date 2026-07-18T19:41:45Z (as recorded 2026-07-18T12:41:45-07:00), precision second. committer date 2026-07-18T19:41:45Z (as recorded 2026-07-18T12:41:45-07:00), precision second. Git author name as recorded: aeoess. Git dates are claims inside the repository.
- Commit [9359b88](https://github.com/agent-passport-system/agent-passport-system/commit/9359b88d7e011abd41854cc70bc8b64e927c6493): same content with the aps-mcp-1 profile, squash of PR #78. Present ancestry on main does not date the landing, see the PR #78 merge row. commit author date 2026-07-20T16:43:19Z (as recorded 2026-07-20T09:43:19-07:00), precision second. committer date 2026-07-20T16:43:19Z (as recorded 2026-07-20T09:43:19-07:00), precision second. Git author name as recorded: Tymofii Pidlisnyi. Git dates are claims inside the repository.
- PR #78 merged [link](https://github.com/agent-passport-system/agent-passport-system/pull/78). mainline merge 2026-07-20T16:43:20Z, precision second. checked by GET.
- Where it lives, at the pinned commits: [src/v2/authority-delegation/compare.ts:35-96](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/authority-delegation/compare.ts#L35-L96), [src/v2/authority-delegation/verify.ts:100-394](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/authority-delegation/verify.ts#L100-L394), [src/v2/authority-delegation/budget.ts:29-34](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/authority-delegation/budget.ts#L29-L34), [src/core/delegation.ts:85](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/delegation.ts#L85), [src/core/delegation.ts:175](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/delegation.ts#L175), [src/core/delegation.ts:239-297](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/delegation.ts#L239-L297), [papers/monotonic-narrowing-v2.md:150-157](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/papers/monotonic-narrowing-v2.md#L150-L157), [conformance/authority-bounds/v0/](https://github.com/agent-passport-system/agent-passport-system/tree/de61088d310c832eadd8e4f4d4a26e2e4802798b/conformance/authority-bounds/v0).

Limits and open questions:
- The February date dates the earlier scope narrowing and depth limit text and does not date the seven-facet format. The seven-facet format is dated by the July development and landing rows.
- Operational claims are limited to a ledger that provides the required atomicity.

### APS-02 Single-chain selection implementation and phase-major chain verification
Class: APS contribution.

APS-authored artifact: selectChain and selectWithFallback in src/v2/chain-selection/select.ts, and the phase-ordered verification in src/v2/authority-delegation/verify.ts.

What it is: Verify a delegation chain in ordered phases and, when several chains could authorize an action, select one and never combine their authority.

What this entry does not establish: originality, priority over earlier or parallel work, correctness beyond the cited vectors and tests, or adoption by anyone else. It records an APS implementation or profile and the sources it builds on.

Contributors and roles:
- Tymofii Pidlisnyi (individual, handle aeoess, contributed through: Agent Passport System (author of the APS draft and holder of the copyright header in the SDK sources)). Roles: design contribution, implementation. Basis: Tymofii Pidlisnyi (aeoess): specified and implemented. Git author names on this lineage vary, see UNC-04
- agent-authority-lifecycle repository (L5 invariant) (project, repository, concept source by the same author). Roles: design contribution. Basis: agent-authority-lifecycle L5 invariant: concept source by the same author

Upstream work and dependencies:
- INH-05

Borrowed mechanisms:
- Attenuation of authority along one chain (INH-05).

APS implementation choices (no originality claim):
- The no-union rule is stated in APS draft-03 section 3.3 (quoted in select.ts) and the module implements it.
- The selection rule is documented in select.ts as one the draft does not state: candidates are evaluated in held order and the first that passes is selected. The fallback surface in selectWithFallback is marked proposed.

Evidence with public links:
- Commit [4f1b81d](https://github.com/agent-passport-system/agent-passport-system/commit/4f1b81d84e077564edcbc9337388d4c2cb116b45): introduces src/v2/chain-selection (4 commits total on the module). commit author date 2026-09-24T07:15:33Z (as recorded 2026-09-24T00:15:33-07:00), precision second. committer date 2026-09-24T07:16:31Z (as recorded 2026-09-24T00:16:31-07:00), precision second. Git author name as recorded: Tymofii Pidlisnyi. Git dates are claims inside the repository.
- Commit [9319216](https://github.com/agent-passport-system/agent-passport-system/commit/931921686dd9ed46c249c4fab61a32ab0f9893b2): "chain verification runs the draft's phases, not a pass per member", a separate change to verify.ts. Its author date of 2026-09-20 is four days before the 2026-09-24 date of the commit that introduced the chain-selection module, so it is not later than that commit. commit author date 2026-09-20T08:28:13Z (as recorded 2026-09-20T01:28:13-07:00), precision second. committer date 2026-09-20T20:49:10Z (as recorded 2026-09-20T13:49:10-07:00), precision second. Git author name as recorded: Tymofii Pidlisnyi. Git dates are claims inside the repository.
- File evidence: [draft-pidlisnyi-aps (published text, line numbers refer to the archive text)](https://datatracker.ietf.org/doc/draft-pidlisnyi-aps/).
- Where it lives, at the pinned commits: [src/v2/chain-selection/select.ts:278-302](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/chain-selection/select.ts#L278-L302), [src/v2/chain-selection/select.ts:364](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/chain-selection/select.ts#L364), [src/v2/authority-delegation/verify.ts:100-284](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/authority-delegation/verify.ts#L100-L284), [fixtures/chain-selection/](https://github.com/agent-passport-system/agent-passport-system/tree/de61088d310c832eadd8e4f4d4a26e2e4802798b/fixtures/chain-selection).

Limits and open questions:
- No originality claim is made. That the union question was not found in selected comparison texts (PEDIGREE, the OAuth chain drafts) is a search result limited to the text read and does not establish that no one else states it. No primary-source check of PEDIGREE was run.

### APS-03 Signed action-intent, policy-decision and action-result records bound by decision_ref
Class: APS contribution.

APS-authored artifact: Receipt records of three types, aps:action-intent:v1, aps:policy-decision:v1 and aps:action-result:v1 (src/v2/receipt-core/stage.ts:11-15), with a decision_ref over five components (decision-ref.ts) and a verifier that checks the binding.

What it is: Sign the pre-dispatch decision and the post-dispatch result as distinct records, joined by a reference.

What this entry does not establish: originality, priority over earlier or parallel work, correctness beyond the cited vectors and tests, or adoption by anyone else. It records an APS implementation or profile and the sources it builds on.

Contributors and roles:
- Tymofii Pidlisnyi (individual, handle aeoess, contributed through: Agent Passport System (author of the APS draft and holder of the copyright header in the SDK sources)). Roles: design contribution, implementation. Basis: Tymofii Pidlisnyi (aeoess): specified and implemented. Git author names on this lineage vary, see UNC-04
- Stian Skogbrott (individual). Roles: design contribution, validation. Basis: formulated decision-to-effect relations and tests, credited in the -06 Acknowledgments. See INH-38

Upstream work and dependencies:
- INH-02
- INH-54
- INH-38

Borrowed mechanisms:
- JCS canonicalization (INH-02).
- The in-toto Statement and DSSE envelope and the Veritas Acta predicate for the separate decision receipt emission (INH-54, a proposed predicate).
- The decision-to-effect relations credited to Skogbrott and CoSAI contributors (INH-38, INH-39). That work is dated after the April implementation and the implementation is not attributed to it.

APS implementation choices (no originality claim):
- The record set has three stage types. Admission is boundary state with no separately signed record in this revision, per draft -06 lines 7870 onward and 11626-11631. revision 1 wrongly listed admission as a stage.
- decision_ref binds the decision to five components.

Evidence with public links:
- Commit [ccf5c15](https://github.com/agent-passport-system/agent-passport-system/commit/ccf5c15e66a015de078d44f71d0068b067abc8ac): introduces src/decisionReceipt.ts (the in-toto form, April). commit author date 2026-04-23T06:40:25Z (as recorded 2026-04-22T23:40:25-07:00), precision second. committer date 2026-04-23T06:40:25Z (as recorded 2026-04-22T23:40:25-07:00), precision second. Git author name as recorded: aeoess. Git dates are claims inside the repository.
- Commit [647fbf7](https://github.com/agent-passport-system/agent-passport-system/commit/647fbf70f292d872597b4225c4248f99afb2aa9b): receipt-core development, on branch artifact-2026 and not on main. commit author date 2026-07-18T19:41:45Z (as recorded 2026-07-18T12:41:45-07:00), precision second. committer date 2026-07-18T19:41:45Z (as recorded 2026-07-18T12:41:45-07:00), precision second. Git author name as recorded: aeoess. Git dates are claims inside the repository.
- Commit [9359b88](https://github.com/agent-passport-system/agent-passport-system/commit/9359b88d7e011abd41854cc70bc8b64e927c6493): introduces src/v2/receipt-core, a squash of PR #78. Present ancestry on main does not date the landing, see the PR #78 merge row. commit author date 2026-07-20T16:43:19Z (as recorded 2026-07-20T09:43:19-07:00), precision second. committer date 2026-07-20T16:43:19Z (as recorded 2026-07-20T09:43:19-07:00), precision second. Git author name as recorded: Tymofii Pidlisnyi. Git dates are claims inside the repository.
- PR #78 merged [link](https://github.com/agent-passport-system/agent-passport-system/pull/78). mainline merge 2026-07-20T16:43:20Z, precision second. checked by GET.
- Where it lives, at the pinned commits: [src/v2/receipt-core/receipt.ts:14-106](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/receipt-core/receipt.ts#L14-L106), [src/v2/receipt-core/decision-ref.ts:9-134](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/receipt-core/decision-ref.ts#L9-L134), [src/v2/receipt-core/stage.ts:11-15](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/receipt-core/stage.ts#L11-L15), [src/decisionReceipt.ts](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/decisionReceipt.ts).

Limits and open questions:
- The split of authorship between Skogbrott's relations and the APS records was not recoverable. The draft compares itself to PEDIGREE completion blocks and DRP gate logs. No originality claim is made.

### APS-04 Signed authority revocation record verifier that keeps authority result apart from cascade evidence
Class: APS contribution.

APS-authored artifact: src/v2/authority-revocation (verify.ts, resolver.ts) and the authority-revocation-record family vectors, plus src/v2/revocation-enforcement.

What it is: A revocation is a signed record. The authority outcome of a chain is decided apart from whether evidence of cascade processing exists.

What this entry does not establish: originality, priority over earlier or parallel work, correctness beyond the cited vectors and tests, or adoption by anyone else. It records an APS implementation or profile and the sources it builds on.

Contributors and roles:
- Tymofii Pidlisnyi (individual, handle aeoess, contributed through: Agent Passport System (author of the APS draft and holder of the copyright header in the SDK sources)). Roles: design contribution, implementation. Basis: Tymofii Pidlisnyi (aeoess): specified and implemented. Git author names on this lineage vary, see UNC-04

Upstream work and dependencies:
- INH-11
- draft-liu-oauth-chain-delegation-00 (contrast in draft section 14)

Borrowed mechanisms:
- The unknown-is-not-active vocabulary (INH-11).

APS implementation choices (no originality claim):
- The authority result does not depend on the state of cascade evidence, per the draft comparison.
- OAUTH-CHAIN-DEL makes descendants invalid by rule and requires a root check at use. That contrast is the draft's description.

Evidence with public links:
- Commit [91cba44](https://github.com/agent-passport-system/agent-passport-system/commit/91cba448113ba28bb6d672a56333bebdaaeed99f): introduces src/v2/revocation-enforcement. commit author date 2026-05-31T23:05:22Z (as recorded 2026-05-31T16:05:22-07:00), precision second. committer date 2026-05-31T23:38:53Z (as recorded 2026-05-31T16:38:53-07:00), precision second. Git author name as recorded: aeoess. Git dates are claims inside the repository.
- Commit [7658a0e](https://github.com/agent-passport-system/agent-passport-system/commit/7658a0eb33137a00f1eacc32e39fb25440e3c852): introduces src/v2/authority-revocation. commit author date 2026-09-21T22:23:35Z (as recorded 2026-09-21T15:23:35-07:00), precision second. committer date 2026-09-21T23:40:47Z (as recorded 2026-09-21T16:40:47-07:00), precision second. Git author name as recorded: Tymofii Pidlisnyi. Git dates are claims inside the repository.
- File evidence: [draft-pidlisnyi-aps (published text, line numbers refer to the archive text)](https://datatracker.ietf.org/doc/draft-pidlisnyi-aps/).
- Where it lives, at the pinned commits: [src/v2/authority-revocation/verify.ts:30](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/authority-revocation/verify.ts#L30), [src/v2/authority-revocation/verify.ts:124](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/authority-revocation/verify.ts#L124), [src/v2/authority-revocation/resolver.ts:41](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/authority-revocation/resolver.ts#L41), [fixtures/authority-revocation/](https://github.com/agent-passport-system/agent-passport-system/tree/de61088d310c832eadd8e4f4d4a26e2e4802798b/fixtures/authority-revocation), [docs/CASCADE-REVOCATION-SPEC.md](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/docs/CASCADE-REVOCATION-SPEC.md).

Limits and open questions:
- Distinctiveness against other revocation systems is not established. The revoker-is-issuer rule is marked specified and not exercised by any vector in the family per the draft.

### APS-05 Authority-state write fencing and revocation withdrawal report
Class: APS contribution.

APS-authored artifact: src/v2/authority-state: fencing.ts (write fencing over an authority-state log) and withdrawal.ts (a view that reports accepted and refused withdrawals beside the unchanged revocation). Status PROPOSED and OPT-IN, not in -03.

What it is: Prevent silent restoration of authority from rollback or stale state.

What this entry does not establish: originality, priority over earlier or parallel work, correctness beyond the cited vectors and tests, or adoption by anyone else. It records an APS implementation or profile and the sources it builds on.

Contributors and roles:
- Tymofii Pidlisnyi (individual, handle aeoess, contributed through: Agent Passport System (author of the APS draft and holder of the copyright header in the SDK sources)). Roles: design contribution, implementation. Basis: Tymofii Pidlisnyi: concept document, candidates CAND-02 and CAND-08, SDK module

Upstream work and dependencies:
- INH-08
- INH-16

Borrowed mechanisms:
- Fencing is documented reuse of the rule Kleppmann states, per fencing.ts:14-16 (INH-08).

APS implementation choices (no originality claim):
- An accepted withdrawal never removes the original revocation from the view and a refused withdrawal is reported with a code. This representation is an APS implementation candidate with its external comparison unresolved.

Evidence with public links:
- Commit [3bf32f7](https://github.com/agent-passport-system/agent-authority-lifecycle/commit/3bf32f7ddf2993b516413ab03edfd519b6fe893d): start of the lifecycle repository range, September 22. commit author date 2026-09-22T07:09:39Z (as recorded 2026-09-22T00:09:39-07:00), precision second. committer date 2026-09-22T07:09:39Z (as recorded 2026-09-22T00:09:39-07:00), precision second. Git author name as recorded: Tymofii Pidlisnyi. Git dates are claims inside the repository.
- Commit [7796e22](https://github.com/agent-passport-system/agent-authority-lifecycle/commit/7796e22fb80480d0336ff0967a862c84284c15e4): end of the lifecycle repository range, September 23 in author offset and September 24 in UTC. commit author date 2026-09-24T04:07:47Z (as recorded 2026-09-23T21:07:47-07:00), precision second. committer date 2026-09-24T04:07:47Z (as recorded 2026-09-23T21:07:47-07:00), precision second. Git author name as recorded: aeoess. Git dates are claims inside the repository.
- Commit [942f6cb](https://github.com/agent-passport-system/agent-passport-system/commit/942f6cbae6255bbefc419141ccf4de069e3051db): introduces src/v2/authority-state, a single commit. commit author date 2026-09-24T10:04:09Z (as recorded 2026-09-24T03:04:09-07:00), precision second. committer date 2026-09-24T10:04:09Z (as recorded 2026-09-24T03:04:09-07:00), precision second. Git author name as recorded: Tymofii Pidlisnyi. Git dates are claims inside the repository.
- Where it lives, at the pinned commits: [src/v2/authority-state/fencing.ts:14-16](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/authority-state/fencing.ts#L14-L16), [src/v2/authority-state/fencing.ts:55](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/authority-state/fencing.ts#L55), [src/v2/authority-state/withdrawal.ts:58](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/authority-state/withdrawal.ts#L58), [src/v2/authority-state/withdrawal.ts:160](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/authority-state/withdrawal.ts#L160), [src/v2/authority-state/withdrawal.ts:235](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/authority-state/withdrawal.ts#L235), [conformance/authority-state/v0/vectors.json:398](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/conformance/authority-state/v0/vectors.json#L398), [INVARIANT-CANDIDATES.md](https://github.com/agent-passport-system/agent-authority-lifecycle/blob/57eb7421e3437d8d5fc372225dc49a9176c281f4/INVARIANT-CANDIDATES.md).

Limits and open questions:
- No search of other agent specifications was run for a withdrawal-beside-revocation view.

### APS-06 Cause-set suspension evaluator with stated precedence choices
Class: APS contribution.

APS-authored artifact: src/v2/suspension/evaluate.ts and conformance/suspension-causes vectors (for example SC-28).

What it is: An authority artifact may be under several concurrent suspension or restriction causes. Releasing one does not release the others and an unresolved release dominates an outstanding cause.

What this entry does not establish: originality, priority over earlier or parallel work, correctness beyond the cited vectors and tests, or adoption by anyone else. It records an APS implementation or profile and the sources it builds on.

Contributors and roles:
- Tymofii Pidlisnyi (individual, handle aeoess, contributed through: Agent Passport System (author of the APS draft and holder of the copyright header in the SDK sources)). Roles: design contribution, implementation, validation. Basis: Tymofii Pidlisnyi: invariant L8 and candidate CAND-05, SDK module and vectors

Upstream work and dependencies:
- INH-16
- INH-11

Borrowed mechanisms:
- Case shapes from the lifecycle sources (INH-16).

APS implementation choices (no originality claim):
- Per-cause release and standing.
- An unresolved release dominates an outstanding cause.

Evidence with public links:
- Commit [185ca03](https://github.com/agent-passport-system/agent-passport-system/commit/185ca0345c230d675fd3bb2e6b51b07eb02d5c67): introduces src/v2/suspension, a single commit. commit author date 2026-09-24T07:51:08Z (as recorded 2026-09-24T00:51:08-07:00), precision second. committer date 2026-09-24T07:51:08Z (as recorded 2026-09-24T00:51:08-07:00), precision second. Git author name as recorded: Tymofii Pidlisnyi. Git dates are claims inside the repository.
- Where it lives, at the pinned commits: [src/v2/suspension/evaluate.ts:269](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/suspension/evaluate.ts#L269), [src/v2/suspension/evaluate.ts:435](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/suspension/evaluate.ts#L435), [src/v2/suspension/evaluate.ts:466](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/suspension/evaluate.ts#L466), [conformance/suspension-causes/v0/vectors.json:1122](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/conformance/suspension-causes/v0/vectors.json#L1122), [INVARIANT-CANDIDATES.md](https://github.com/agent-passport-system/agent-authority-lifecycle/blob/57eb7421e3437d8d5fc372225dc49a9176c281f4/INVARIANT-CANDIDATES.md).

Limits and open questions:
- INVARIANT-CANDIDATES.md line 202 says composition "is forced by the corpus and is externally unsourced in this document". That means no external source was found. It does not mean APS originated it.
- RFC 5280 certificateHold and removeFromCRL are a PKI form of suspension and release and were not cited.

### APS-07 Activation condition profile with attestor roles and union semantics
Class: APS contribution.

APS-authored artifact: src/v2/activation (verify.ts) and conformance/activation vectors, status PROPOSED and OPT-IN.

What it is: An authority subject to a contingent condition is not exercisable until accepted evidence from an accepted role establishes the condition. The verdict is keyed on the condition occurrence instant.

What this entry does not establish: originality, priority over earlier or parallel work, correctness beyond the cited vectors and tests, or adoption by anyone else. It records an APS implementation or profile and the sources it builds on.

Contributors and roles:
- Tymofii Pidlisnyi (individual, handle aeoess, contributed through: Agent Passport System (author of the APS draft and holder of the copyright header in the SDK sources)). Roles: design contribution, implementation, validation. Basis: Tymofii Pidlisnyi: candidates CAND-04, CAND-13 and BROAD-L7, SDK module and vectors

Upstream work and dependencies:
- INH-16 (N.H. RSA 564-E:109 for the attestor role point)

Borrowed mechanisms:
- The attestor role point from the cited statute (INH-16).

APS implementation choices (no originality claim):
- not_yet_effective versus not_established verdicts and no retroactive activation.
- Union semantics for required roles, an implementation choice. AC-23 documents that a model needing every role needs a rule the module does not express.

Evidence with public links:
- Commit [e3e1183](https://github.com/agent-passport-system/agent-passport-system/commit/e3e1183b8b58934939054d37f6fe64a351520773): introduces src/v2/activation (4 commits). commit author date 2026-09-24T10:06:54Z (as recorded 2026-09-24T03:06:54-07:00), precision second. committer date 2026-09-24T10:06:54Z (as recorded 2026-09-24T03:06:54-07:00), precision second. Git author name as recorded: Tymofii Pidlisnyi. Git dates are claims inside the repository.
- Where it lives, at the pinned commits: [src/v2/activation/verify.ts:128](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/activation/verify.ts#L128), [src/v2/activation/verify.ts:419](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/activation/verify.ts#L419), [src/v2/activation/verify.ts:601](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/activation/verify.ts#L601), [conformance/activation/v0/vectors.json:1166](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/conformance/activation/v0/vectors.json#L1166), [conformance/activation/v0/generate.mts:807](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/conformance/activation/v0/generate.mts#L807).

Limits and open questions:
- Choosing disjunction over conjunction is not an originating contribution. Nothing downstream should bind to these names per the file.

### APS-08 Capability pin encoding by implementation or metadata digest
Class: APS contribution.

APS-authored artifact: src/v2/capability-binding (pins.ts, binding.ts) and conformance/capability-binding vectors such as CB-18.

What it is: A grant pins a tool to a digest so that a changed implementation or changed metadata is refused even when the tool name is stable.

What this entry does not establish: originality, priority over earlier or parallel work, correctness beyond the cited vectors and tests, or adoption by anyone else. It records an APS implementation or profile and the sources it builds on.

Contributors and roles:
- Tymofii Pidlisnyi (individual, handle aeoess, contributed through: Agent Passport System (author of the APS draft and holder of the copyright header in the SDK sources)). Roles: design contribution, implementation. Basis: Tymofii Pidlisnyi: candidate CAND-07 and the SDK module
- aps-capability-binding-drift-v0 candidate family (lab) (project, candidate family in the lab repository). Roles: validation. Basis: aps-capability-binding-drift-v0 candidate family (lab): produced the independent digests the vectors use as known answers

Upstream work and dependencies:
- INH-02
- INH-49
- src/core/tool-integrity.ts (earlier APS work, 8cdec94)

Borrowed mechanisms:
- Tool integrity layering credited to the OWASP taxonomy and ToolRequirements credited to ymc182/MeshCap (INH-49).

APS implementation choices (no originality claim):
- The pin is carried in further segments under the tool grant so that the seven-facet vector is not widened. pins.ts:14-19 states the side effect: a child with a different pin fails as scope widening, and a child that drops the pin narrows legitimately into an unpinned grant.
- CB-18 records that the metadata pin denies a narrowing change without endorsing it.

Evidence with public links:
- Commit [8cdec94](https://github.com/agent-passport-system/agent-passport-system/commit/8cdec941ed4eb3a05a4c66545c9cb2f6eaf09e32): predecessor tool-integrity.ts. commit author date 2026-04-02T16:22:44Z (as recorded 2026-04-02T09:22:44-07:00), precision second. committer date 2026-04-02T16:22:44Z (as recorded 2026-04-02T09:22:44-07:00), precision second. Git author name as recorded: aeoess. Git dates are claims inside the repository.
- Commit [ca202d2](https://github.com/agent-passport-system/agent-passport-system/commit/ca202d29df764123b693278d13e6d5c947a9a5f0): introduces src/v2/capability-binding, a single commit. commit author date 2026-09-24T10:02:23Z (as recorded 2026-09-24T03:02:23-07:00), precision second. committer date 2026-09-24T10:02:23Z (as recorded 2026-09-24T03:02:23-07:00), precision second. Git author name as recorded: Tymofii Pidlisnyi. Git dates are claims inside the repository.
- Where it lives, at the pinned commits: [src/v2/capability-binding/pins.ts:14-119](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/capability-binding/pins.ts#L14-L119), [src/v2/capability-binding/binding.ts:65](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/capability-binding/binding.ts#L65), [src/v2/capability-binding/binding.ts:152](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/capability-binding/binding.ts#L152), [conformance/capability-binding/v0/vectors.json](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/conformance/capability-binding/v0/vectors.json).

Limits and open questions:
- A digest equality check that refuses changed metadata is weak evidence of distinctiveness. Related MCP tool pinning work by others was not surveyed.

### APS-09 Data lifecycle table of post-revocation obligations by artifact type
Class: APS contribution.

APS-authored artifact: DEFAULT_OBLIGATIONS (nine entries), isPurposePermitted and the purpose drift check in src/core/data-lifecycle.ts.

What it is: Map each derived artifact type to a post-revocation obligation and detect when a data purpose drifts outside the allowed set.

What this entry does not establish: originality, priority over earlier or parallel work, correctness beyond the cited vectors and tests, or adoption by anyone else. It records an APS implementation or profile and the sources it builds on.

Contributors and roles:
- Tymofii Pidlisnyi (individual, handle aeoess, contributed through: Agent Passport System (author of the APS draft and holder of the copyright header in the SDK sources)). Roles: design contribution. Basis: Tymofii Pidlisnyi: directed and committed
- Claude, GPT and Gemini review passes (ai-session). Participation evidence: the commit message of 7b94a02 records 6 reviews by Claude, GPT and Gemini, 2 passes each, dated 2026-03-24. Specific role: unestablished. Observed activity: review passes, as stated in that commit message. The message does not say what each pass changed. Evidence source: git commit 7b94a02 in agent-passport-system.

Upstream work and dependencies:
- INH-05 (obligations draw on UCON per the paper)

Borrowed mechanisms:
- Obligations are credited to UCON in the paper (INH-05).

APS implementation choices (no originality claim):
- The obligation per artifact type, including an immutable-ledger exemption, is a stated policy choice with stated assumptions and not a physical necessity.
- The wildcard and parent-covers-child purpose match is a common pattern.

Evidence with public links:
- Commit [7b94a02](https://github.com/agent-passport-system/agent-passport-system/commit/7b94a0205a50cff3c24bffbc9ae315023386c7d7). commit author date 2026-03-24T16:21:16Z (as recorded 2026-03-24T09:21:16-07:00), precision second. committer date 2026-03-24T16:21:16Z (as recorded 2026-03-24T09:21:16-07:00), precision second. Git author name as recorded: aeoess. Git dates are claims inside the repository.
- Where it lives, at the pinned commits: [src/core/data-lifecycle.ts:29-39](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/data-lifecycle.ts#L29-L39), [src/core/data-lifecycle.ts:221-233](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/data-lifecycle.ts#L221-L233), [src/core/data-lifecycle.ts:621-643](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/data-lifecycle.ts#L621-L643), [src/conformance/suite.ts:248-262](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/conformance/suite.ts#L248-L262).

Limits and open questions:
- The table has no cited source and was not compared with any external data governance taxonomy. The table does not establish that any obligation is physically necessary.

### APS-10 Attribution primitive: signed object with four axis projections, plus consent, weights and settlement
Class: APS contribution.

APS-authored artifact: src/v2/attribution-primitive (construct.ts hashes agentId, actionType, params and nonce), and separate modules attribution-consent, attribution-weights and attribution-settlement.

What it is: One signed action record with data, protocol, governance and compute axis projections that cross-verify by a record-local action reference and a Merkle root, with consent and settlement companions.

What this entry does not establish: originality, priority over earlier or parallel work, correctness beyond the cited vectors and tests, or adoption by anyone else. It records an APS implementation or profile and the sources it builds on.

Contributors and roles:
- Tymofii Pidlisnyi (individual, handle aeoess, contributed through: Agent Passport System (author of the APS draft and holder of the copyright header in the SDK sources)). Roles: design contribution, implementation. Basis: Tymofii Pidlisnyi (aeoess): specified and implemented. Git author names on this lineage vary, see UNC-04
- Claude model sessions (ai-session). Participation evidence: Co-Authored-By trailers naming Claude Opus 5 (74cedd7, be9c3f0, c65af6d) and Claude Opus 4.7 (6a7d599, 28b2c88) on 5 of the commits that touch src/v2/attribution-primitive. Specific role: unestablished. Observed activity: none established in the evidence. Evidence source: git commits 74cedd7, be9c3f0, c65af6d, 6a7d599 and 28b2c88 in agent-passport-system.

Upstream work and dependencies:
- INH-07

Borrowed mechanisms:
- The RFC 6962 Merkle rule (INH-07).

APS implementation choices (no originality claim):
- The four-axis format is an APS implementation candidate.
- The attribution action reference hashes agentId, actionType, params and nonce (construct.ts:43-58). The argentum external form hashes agent_id, action_type, scope and timestamp. They do not share a construction, so revision 1's dependency on INH-20 is removed.

Evidence with public links:
- Commit [e824135](https://github.com/agent-passport-system/agent-passport-system/commit/e824135fbc1929433b7f71eff59427c3f998fc74): predecessor src/core/data-source-attribution.ts. commit author date 2026-03-28T05:51:11Z (as recorded 2026-03-27T22:51:11-07:00), precision second. committer date 2026-03-28T05:51:11Z (as recorded 2026-03-27T22:51:11-07:00), precision second. Git author name as recorded: aeoess. Git dates are claims inside the repository.
- Commit [dfaf669](https://github.com/agent-passport-system/agent-passport-system/commit/dfaf6697dc98cb6e1e162db265ffa503df7868c7): attribution-consent module. commit author date 2026-04-14T18:54:00Z (as recorded 2026-04-14T11:54:00-07:00), precision second. committer date 2026-04-14T21:20:00Z (as recorded 2026-04-14T14:20:00-07:00), precision second. Git author name as recorded: aeoess. Git dates are claims inside the repository.
- Commit [28b2c88](https://github.com/agent-passport-system/agent-passport-system/commit/28b2c88234ef58a05089c0df573be5e4bc07936c): attribution-primitive module. commit author date 2026-04-16T20:05:58Z (as recorded 2026-04-16T13:05:58-07:00), precision second. committer date 2026-04-16T20:05:58Z (as recorded 2026-04-16T13:05:58-07:00), precision second. Git author name as recorded: aeoess. Git dates are claims inside the repository.
- Commit [968844f](https://github.com/agent-passport-system/agent-passport-system/commit/968844f3cb310b2c66da3f11f38145021356e8ef): attribution-weights module. commit author date 2026-04-16T22:49:37Z (as recorded 2026-04-16T15:49:37-07:00), precision second. committer date 2026-04-16T22:49:37Z (as recorded 2026-04-16T15:49:37-07:00), precision second. Git author name as recorded: aeoess. Git dates are claims inside the repository.
- Commit [8bae3e1](https://github.com/agent-passport-system/agent-passport-system/commit/8bae3e14b24684f0a0a1b450199e3606ea98ebd3): attribution-settlement module. commit author date 2026-04-17T00:06:20Z (as recorded 2026-04-16T17:06:20-07:00), precision second. committer date 2026-04-17T00:06:20Z (as recorded 2026-04-16T17:06:20-07:00), precision second. Git author name as recorded: aeoess. Git dates are claims inside the repository.
- Where it lives, at the pinned commits: [src/v2/attribution-primitive/types.ts:1-14](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/attribution-primitive/types.ts#L1-L14), [src/v2/attribution-primitive/construct.ts:43-93](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/attribution-primitive/construct.ts#L43-L93), [src/v2/attribution-primitive/residual.ts:31-160](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/attribution-primitive/residual.ts#L31-L160), [src/v2/attribution-consent](https://github.com/agent-passport-system/agent-passport-system/tree/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/attribution-consent), [src/v2/attribution-settlement](https://github.com/agent-passport-system/agent-passport-system/tree/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/attribution-settlement), [src/v2/attribution-weights](https://github.com/agent-passport-system/agent-passport-system/tree/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/attribution-weights).

Limits and open questions:
- No survey of provenance or attribution standards (W3C PROV, C2PA) was run.

### APS-11 Context provenance attestation: partitioned Merkle commitment to a producer-declared context basis
Class: APS contribution.

APS-authored artifact: src/v2/context-provenance (cpa.ts, verify.ts, TREE-SHAPE.md, SPEC-v0.1.md, vectors).

What it is: Commit to the declared context basis grouped by structural origin, with two disclosure modes and an offline verifier with reason codes.

What this entry does not establish: originality, priority over earlier or parallel work, correctness beyond the cited vectors and tests, or adoption by anyone else. It records an APS implementation or profile and the sources it builds on.

Contributors and roles:
- Tymofii Pidlisnyi (individual, handle aeoess, contributed through: Agent Passport System (author of the APS draft and holder of the copyright header in the SDK sources)). Roles: design contribution, implementation. Basis: Tymofii Pidlisnyi (aeoess): specified and implemented. Git author names on this lineage vary, see UNC-04
- Claude model sessions (ai-session). Participation evidence: Co-Authored-By trailers naming Claude Opus 5 (b22f625, c65af6d) and Claude Fable 5 (3d77fe9) on 3 of the commits that touch src/v2/context-provenance. A fourth trailer, on 1eab55a, names the human author and is not counted. Specific role: unestablished. Observed activity: none established in the evidence. Evidence source: git commits b22f625, c65af6d and 3d77fe9 in agent-passport-system.

Upstream work and dependencies:
- INH-07
- INH-02

Borrowed mechanisms:
- The RFC 6962 tree rule (INH-07) and JCS (INH-02).

APS implementation choices (no originality claim):
- A frozen tree shape with partitions by structural origin.
- TREE-SHAPE.md:8-16 says a CPA records custody of the declared context basis by a producer key at a producer-stated time. Whether items were used by the agent and whether a declared channel reflects the real origin are downstream consumer responsibilities.

Evidence with public links:
- Commit [cb1014d](https://github.com/agent-passport-system/agent-passport-system/commit/cb1014d3db4f0d35eb9cd66bfa29685f665f223d): introduces src/v2/context-provenance. commit author date 2026-06-03T21:13:20Z (as recorded 2026-06-03T14:13:20-07:00), precision second. committer date 2026-06-03T21:13:20Z (as recorded 2026-06-03T14:13:20-07:00), precision second. Git author name as recorded: aeoess. Git dates are claims inside the repository.
- Where it lives, at the pinned commits: [src/v2/context-provenance/SPEC-v0.1.md](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/context-provenance/SPEC-v0.1.md), [src/v2/context-provenance/TREE-SHAPE.md:8-16](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/context-provenance/TREE-SHAPE.md#L8-L16), [src/v2/context-provenance/cpa.ts:87](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/context-provenance/cpa.ts#L87), [src/v2/context-provenance/cpa.ts:191](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/context-provenance/cpa.ts#L191), [src/v2/context-provenance/cpa.ts:236](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/context-provenance/cpa.ts#L236), [src/v2/context-provenance/verify.ts:87](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/context-provenance/verify.ts#L87), [src/v2/context-provenance/vectors/](https://github.com/agent-passport-system/agent-passport-system/tree/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/context-provenance/vectors).

Limits and open questions:
- No claim of actual use or genuine origin is made. No comparison against transparency log or SCITT profiles beyond the draft section 14 note.

### APS-12 Instruction provenance receipt profile with a self-asserted tier
Class: APS contribution.

APS-authored artifact: src/v2/instruction-provenance (envelope.ts, verify.ts), fixtures, receipts restricted to the self-asserted tier in v0.2.

What it is: Bind the instruction files an agent was given to a signed receipt and check a context root at action time.

What this entry does not establish: originality, priority over earlier or parallel work, correctness beyond the cited vectors and tests, or adoption by anyone else. It records an APS implementation or profile and the sources it builds on.

Contributors and roles:
- Tymofii Pidlisnyi (individual, handle aeoess, contributed through: Agent Passport System (author of the APS draft and holder of the copyright header in the SDK sources)). Roles: design contribution, implementation. Basis: Tymofii Pidlisnyi (aeoess): specified and implemented. Git author names on this lineage vary, see UNC-04

Upstream work and dependencies:
- INH-02

Borrowed mechanisms:
- JCS canonicalization (INH-02).

APS implementation choices (no originality claim):
- The constructor and verifier restrict v0.2 to self-asserted envelopes. That restriction is a claim boundary and does not show that APS originated instruction attestation.

Evidence with public links:
- Commit [71ae67c](https://github.com/agent-passport-system/agent-passport-system/commit/71ae67cb1f06cfb875372a2a0f3d6ff157cdcde0): "InstructionProvenanceReceipt module prototype + fixtures", branch demo/drift-denial-cursor-cve, not on main. April 26 in the author offset and April 27 in UTC. commit author date 2026-04-27T01:08:59Z (as recorded 2026-04-26T18:08:59-07:00), precision second. committer date 2026-04-27T01:08:59Z (as recorded 2026-04-26T18:08:59-07:00), precision second. Git author name as recorded: aeoess. Git dates are claims inside the repository.
- Commit [72cd40e](https://github.com/agent-passport-system/agent-passport-system/commit/72cd40e572b3593dd8471c9bc9bb4aa2b3b2b3f7): "InstructionProvenanceReceipt module prototype + fixtures (#21)". April 28 in the author offset and April 29 in UTC. commit author date 2026-04-29T05:40:06Z (as recorded 2026-04-28T22:40:06-07:00), precision second. committer date 2026-04-29T05:40:06Z (as recorded 2026-04-28T22:40:06-07:00), precision second. Git author name as recorded: æœss. Git dates are claims inside the repository.
- PR #21 "InstructionProvenanceReceipt module v0.2" merged [link](https://github.com/agent-passport-system/agent-passport-system/pull/21). mainline merge 2026-04-29T05:40:06Z, precision second. checked by GET.
- Where it lives, at the pinned commits: [src/v2/instruction-provenance/envelope.ts:1-8](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/instruction-provenance/envelope.ts#L1-L8), [src/v2/instruction-provenance/envelope.ts:48](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/instruction-provenance/envelope.ts#L48), [src/v2/instruction-provenance/verify.ts:48](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/instruction-provenance/verify.ts#L48), [src/v2/instruction-provenance/verify.ts:195](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/instruction-provenance/verify.ts#L195), [src/v2/instruction-provenance/verify.ts:243](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/instruction-provenance/verify.ts#L243), [fixtures/instruction-provenance/](https://github.com/agent-passport-system/agent-passport-system/tree/de61088d310c832eadd8e4f4d4a26e2e4802798b/fixtures/instruction-provenance).

Limits and open questions:
- Not compared with other prompt or instruction attestation work.

### APS-13 Read fidelity receipt: deterministic sampled readback challenge
Class: APS contribution.

APS-authored artifact: src/v2/read_fidelity_receipt (receipt.ts, sampler.ts) and docs/read-fidelity-receipt-spec.md.

What it is: Draw spans deterministically from a seed bound to a verifier nonce and the content digest, commit to the spans and score responses.

What this entry does not establish: originality, priority over earlier or parallel work, correctness beyond the cited vectors and tests, or adoption by anyone else. It records an APS implementation or profile and the sources it builds on.

Contributors and roles:
- Tymofii Pidlisnyi (individual, handle aeoess, contributed through: Agent Passport System (author of the APS draft and holder of the copyright header in the SDK sources)). Roles: design contribution, implementation. Basis: Tymofii Pidlisnyi (aeoess): specified and implemented. Git author names on this lineage vary, see UNC-04

Upstream work and dependencies:
- INH-02
- INH-53

Borrowed mechanisms:
- The assumed word-confusion rate q of about 2/15 comes from the pxpipe findings (INH-53).
- JCS (INH-02).

APS implementation choices (no originality claim):
- The spec bounds its claim: a read fidelity receipt proves sampled readback fidelity at the stated n under declared assumptions and does not prove perception, comprehension, complete reading or channel (spec lines 55-62). The limitation itself is not claimed as a distinguishing invention.

Evidence with public links:
- Commit [42b1fd7](https://github.com/agent-passport-system/agent-passport-system/commit/42b1fd72c64ed59b2b805f97127d70ce61232e36): introduces src/v2/read_fidelity_receipt (also word_handles). commit author date 2026-07-05T01:24:24Z (as recorded 2026-07-04T18:24:24-07:00), precision second. committer date 2026-07-05T01:24:24Z (as recorded 2026-07-04T18:24:24-07:00), precision second. Git author name as recorded: aeoess. Git dates are claims inside the repository.
- Where it lives, at the pinned commits: [src/v2/read_fidelity_receipt/receipt.ts:190](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/read_fidelity_receipt/receipt.ts#L190), [src/v2/read_fidelity_receipt/receipt.ts:259](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/read_fidelity_receipt/receipt.ts#L259), [src/v2/read_fidelity_receipt/receipt.ts:280](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/read_fidelity_receipt/receipt.ts#L280), [src/v2/read_fidelity_receipt/receipt.ts:337](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/read_fidelity_receipt/receipt.ts#L337), [src/v2/read_fidelity_receipt/sampler.ts:36](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/read_fidelity_receipt/sampler.ts#L36), [src/v2/read_fidelity_receipt/sampler.ts:63](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/read_fidelity_receipt/sampler.ts#L63), [src/v2/read_fidelity_receipt/sampler.ts:111](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/read_fidelity_receipt/sampler.ts#L111), [src/v2/read_fidelity_receipt/sampler.ts:120](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/read_fidelity_receipt/sampler.ts#L120), [docs/read-fidelity-receipt-spec.md:29-35](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/docs/read-fidelity-receipt-spec.md#L29-L35), [docs/read-fidelity-receipt-spec.md:50](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/docs/read-fidelity-receipt-spec.md#L50), [docs/read-fidelity-receipt-spec.md:55-62](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/docs/read-fidelity-receipt-spec.md#L55-L62).

Limits and open questions:
- Commit 42b1fd7 touches two unrelated modules and may be a bulk commit. The pxpipe artifact revision is unverified.

### APS-14 Assurance descriptor with independence relative to a supplied anchor graph
Class: APS contribution.

APS-authored artifact: src/v2/assurance: shares-root.ts (overlap of anchor closures computed from supplied graph data) and descriptor.ts (arranges caller-supplied verification results and anchors).

What it is: Compute independence of signers relative to the anchor graph the caller supplies, and arrange pre-checked signature facts.

What this entry does not establish: originality, priority over earlier or parallel work, correctness beyond the cited vectors and tests, or adoption by anyone else. It records an APS implementation or profile and the sources it builds on.

Contributors and roles:
- Tymofii Pidlisnyi (individual, handle aeoess, contributed through: Agent Passport System (author of the APS draft and holder of the copyright header in the SDK sources)). Roles: design contribution, implementation. Basis: Tymofii Pidlisnyi (aeoess): specified and implemented. Git author names on this lineage vary, see UNC-04

Upstream work and dependencies:
- INH-10

Borrowed mechanisms:
- Belnap style facts per signer (INH-10).

APS implementation choices (no originality claim):
- Independence is relative to the supplied anchor graph. Separate keys without declared common anchors do not establish organizational or operational independence.
- descriptor.ts consumes caller-supplied verification results and does not run the checks itself.

Evidence with public links:
- Commit [88fc3ce](https://github.com/agent-passport-system/agent-passport-system/commit/88fc3ce7d492dac899da30902801a6eb864e4cad): introduces src/v2/assurance. commit author date 2026-05-31T23:01:44Z (as recorded 2026-05-31T16:01:44-07:00), precision second. committer date 2026-05-31T23:01:44Z (as recorded 2026-05-31T16:01:44-07:00), precision second. Git author name as recorded: aeoess. Git dates are claims inside the repository.
- Commit [131c4f0](https://github.com/agent-passport-system/agent-passport-system/commit/131c4f0af355fa38a8e7d37a5e44571d77c15587): introduces src/v2/human-oversight. commit author date 2026-05-31T23:01:12Z (as recorded 2026-05-31T16:01:12-07:00), precision second. committer date 2026-05-31T23:01:12Z (as recorded 2026-05-31T16:01:12-07:00), precision second. Git author name as recorded: aeoess. Git dates are claims inside the repository.
- Where it lives, at the pinned commits: [src/v2/assurance/descriptor.ts:158-187](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/assurance/descriptor.ts#L158-L187), [src/v2/assurance/shares-root.ts:141-158](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/assurance/shares-root.ts#L141-L158), [src/v2/assurance/shares-root.ts:173](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/assurance/shares-root.ts#L173), [src/v2/assurance/shares-root.ts:196](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/assurance/shares-root.ts#L196), [docs/governance/proof-boundary.md:49](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/docs/governance/proof-boundary.md#L49), [docs/governance/proof-boundary.md:67](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/docs/governance/proof-boundary.md#L67), [src/v2/human-oversight/index.ts:39](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/human-oversight/index.ts#L39), [src/v2/human-oversight/index.ts:265](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/human-oversight/index.ts#L265).

Limits and open questions:
- Independence measures for multi-party attestation exist in other fields. None were surveyed.

### APS-15 APS-authored conformance corpora and cross-language harnesses with digest-pinned copies
Class: APS contribution.

APS-authored artifact: The conformance/*/v0 vector files, the digest pin in the authority-bounds parity tests (tests/v2/bounds.test.ts and tests/test_bounds.py), the action-ref-v1 vectors and the ports in Python, Go and Rust.

What it is: Provide conformance vectors with a pinned digest so two repositories can show they hold identical copies, and known-answer parity across languages. For the authority-bounds family only, the inspected PROVENANCE.md says the expected verdicts are specified by hand. The provenance of the other families was not read.

What this entry does not establish: originality, priority over earlier or parallel work, correctness beyond the cited vectors and tests, or adoption by anyone else. It records an APS implementation or profile and the sources it builds on.

Contributors and roles:
- Tymofii Pidlisnyi (individual, handle aeoess, contributed through: Agent Passport System (author of the APS draft and holder of the copyright header in the SDK sources)). Roles: implementation, validation. Basis: Tymofii Pidlisnyi (aeoess): specified and implemented. Git author names on this lineage vary, see UNC-04
- aryanc381 (individual, handle aryanc381). Roles: validation. Basis: supplied a TypeScript cross-check test of the inference-session fixtures, see INH-22
- kevinkaylie (individual, handle kevinkaylie). Roles: validation. Basis: supplied the AgentNexus interop fixtures, see INH-21
- lawcontinue (individual, handle lawcontinue). Roles: validation. Basis: supplied the inference-session fixtures, see INH-22
- imokokok (individual, handle imokokok). Roles: validation. Basis: supplied the oracle-safety-check generator and fixtures, see INH-25
- giskard09 (individual, handle giskard09). Roles: validation. Basis: supplied the Mycelium companion fixture and the action-ref-v2 vectors, see INH-26 and INH-41

Upstream work and dependencies:
- INH-02

Borrowed mechanisms:
- Known-answer testing and hand-specified expectations (the latter inspected for the authority-bounds family only) are established practice. The method is not claimed as an APS invention.
- INH-20 is a consumer of the action-ref-v1 vectors and not a dependency of this record.

APS implementation choices (no originality claim):
- The authority-bounds PROVENANCE.md separates hand specified fields (bound_state, reason_code, verdicts, expected booleans and error codes) from values minted by the TypeScript implementation (signature and exhaustion_id values). That provenance concerns that family only.
- Digest pinned copies and known-answer parity establish reproducibility. They do not establish general implementation correctness.

Evidence with public links:
- Commit [6fcabdb](https://github.com/agent-passport-system/agent-passport-python/commit/6fcabdb781b6a93a7c1bcbf522222e491d51d7c6): Python repository root. commit author date 2026-03-06T19:41:55Z (as recorded 2026-03-06T11:41:55-08:00), precision second. committer date 2026-03-06T19:41:55Z (as recorded 2026-03-06T11:41:55-08:00), precision second. Git author name as recorded: Tymofii Pidlisnyi. Git dates are claims inside the repository.
- Commit [0ca3627](https://github.com/agent-passport-system/agent-passport-go/commit/0ca3627d718fc906a8a8122afa5c6f0e50d2689b): Go repository root. commit author date 2026-06-03T15:29:18Z (as recorded 2026-06-03T08:29:18-07:00), precision second. committer date 2026-06-03T15:29:18Z (as recorded 2026-06-03T08:29:18-07:00), precision second. Git author name as recorded: AEOESS. Git dates are claims inside the repository.
- Commit [29d88b3](https://github.com/agent-passport-system/agent-passport-rust/commit/29d88b3ed166a3633b88cdeb43e470a10cfd66b2): Rust repository root. commit author date 2026-08-14T21:48:09Z (as recorded 2026-08-14T14:48:09-07:00), precision second. committer date 2026-08-14T21:48:09Z (as recorded 2026-08-14T14:48:09-07:00), precision second. Git author name as recorded: Tymofii Pidlisnyi. Git dates are claims inside the repository.
- Commit [a4dab78](https://github.com/agent-passport-system/agent-passport-system/commit/a4dab788925544fa8f42e79e6bc87e88a50d244d): action-ref-v1 specification and vectors. commit author date 2026-06-09T21:55:05Z (as recorded 2026-06-09T14:55:05-07:00), precision second. committer date 2026-06-09T21:55:05Z (as recorded 2026-06-09T14:55:05-07:00), precision second. Git author name as recorded: aeoess. Git dates are claims inside the repository.
- argentum-core PR #12 carrying APS negative vectors merged [link](https://github.com/giskard09/argentum-core/pull/12). mainline merge 2026-06-13T02:15:29Z, precision second. checked by GET.
- Where it lives, at the pinned commits: [conformance/authority-bounds/v0/PROVENANCE.md:1-25](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/conformance/authority-bounds/v0/PROVENANCE.md#L1-L25), [conformance/action-ref-v1/](https://github.com/agent-passport-system/agent-passport-system/tree/de61088d310c832eadd8e4f4d4a26e2e4802798b/conformance/action-ref-v1), [crates/aps-verifier-core](https://github.com/agent-passport-system/agent-passport-system/tree/de61088d310c832eadd8e4f4d4a26e2e4802798b/crates/aps-verifier-core), [python/aps_canonical.py](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/python/aps_canonical.py), [src/conformance/suite.ts](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/conformance/suite.ts).

Limits and open questions:
- The Python, Go and Rust roots are three separate dates and are not collectively dated by the June 9 action-ref row. The suite repository has other contributors, see UNC-03. The provenance of other families was not read.

## 4. Known gaps and uncertain relationships

### 4.1 Gaps in the search

- Pull request review comments and inline suggestions were not searched. Credits that appear only there are not in this inventory.
- Only A2A#1672 was scanned in full for the action_ref history. Other threads that touch the topic were not fetched.
- Git push times and repository visibility history are not retrievable by GET, so the date a commit or repository became public is not established. The opening of a pull request is not used as evidence of visibility.
- The later 2.6.0 alpha npm tarballs were not downloaded. Their registry times are candidate publication events and their contents are unchecked.
- The argentum-core source was inspected at a historical revision (commit ec02c1e and an earlier fork head). The later pinned revision 6ceecf54 was not inspected. Statements about that pinned revision rest on its dated commit and on the APS code that pins it, and not on reading its source. See the action_ref case study.
- A search that returned nothing means not found in the inspected scope. It never means the thing does not exist.
- One git author name, observed only on a commit that is not retrievable on GitHub, is left out of this version because the claim cannot be linked.
- The APS contribution list is capped at 15 mechanisms. Other mechanisms are not catalogued.
- AI participation after 2026-09-09 is under-recorded. Co-author trailers were stopped on that date by policy, so their absence says nothing about AI involvement. Where a trailer exists it shows participation only. No specific AI role is established.
- Roles for several git contributors were not inspected and are recorded as none assigned.
- No cryptographically bound timestamp (RFC 3161 token or OpenTimestamps proof) was present for any artifact in scope. Every timestamp here is a repository claim or a platform record.

### 4.2 Uncertain relationships

### UNC-01 action_ref: concept, name and derivation across A2A#1672, argentum-core, draft-etcheverry-action-ref and APS
Class: uncertain relationship.

What it is: A content-addressed correlation key over agent id, action type, scope and timestamp that joins decision, commitment and receipt records. Origin of the derivation remains open.

Settled by the cited evidence:
- APS-side explicit design credit exists. The first APS action_ref source header reads "Thread claim (A2A#1672, xsa520/desiorac)" and the shipped 1.33.0 tarball contains that header and the computeActionRef function.
- desiorac used the term action_ref in A2A#1672 on 2026-03-31T22:53:17Z, and it is the first comment of the thread containing it.

Contributors and roles:
- desiorac (individual, handle desiorac). Roles: problem identification, design contribution. Basis: proposed an action_ref field to join authorization and execution receipts on 2026-03-31, and on 2026-04-05T03:40:06Z required that action_ref be content-derived. See the action_ref section
- Tymofii Pidlisnyi (individual, handle aeoess, contributed through: Agent Passport System (author of the APS draft and holder of the copyright header in the SDK sources)). Roles: design contribution, implementation. Basis: answered with executionFrameId, described the SHA-256 over canonical envelope derivation on 2026-04-05 and shipped it in npm 1.33.0
- xsa520 (individual, handle xsa520). Roles: problem identification, design contribution. Basis: argued request identity versus decision identity (comment 4188272280), credited in the first code comment
- haroldmalikfrimpong-ops (individual, handle haroldmalikfrimpong-ops, contributed through: getagentid.dev (comment 4167286760)). Roles: implementation. Basis: reported an implementation including action_ref on 2026-04-01
- giskard09 (individual, handle giskard09, contributed through: argentum-core (see INH-20)). Roles: original design, implementation, source author. Basis: argentum-core action-ref spec from 2026-05-16, author of draft-etcheverry-action-ref. Original design here means the argentum external profile, not the concept of an action reference

Upstream work and dependencies:
- A2A issue 1672
- w3c-cg/ai-agent-protocol#34
- argentum-core docs/spec/action-ref.md
- draft-etcheverry-action-ref

Evidence with public links:
- A2A#1672 comment 4166154020 (desiorac): "A lightweight `action_ref` field in the APS receipt pointing to an execution proof ID (or vice versa)" [link](https://github.com/a2aproject/A2A/issues/1672#issuecomment-4166154020). earliest observed proposal 2026-03-31T22:53:17Z, precision second. checked by GET.
- A2A#1672 comment 4166581256 (aeoess) "We already have this internally as executionFrameId" [link](https://github.com/a2aproject/A2A/issues/1672#issuecomment-4166581256). platform-recorded discussion 2026-04-01T00:28:31Z, precision second. checked by GET.
- A2A#1672 comment 4188241997 (aeoess): "The `action_ref` is `SHA-256(canonical(envelope))`" with a five-input envelope listed as agent DID, action type, scope, timestamp and delegation chain hash. This is a five-input proposal and not the four-field constructio [link](https://github.com/a2aproject/A2A/issues/1672#issuecomment-4188241997). earliest observed proposal 2026-04-05T04:19:13Z, precision second. The code committed about 12 and a half hours later hashes four fields and does not include a delegation chain hash. This comment is a five-input proposal and the four-field formula appears in comment 4188338705. checked by GET.
- Commit [335da72](https://github.com/agent-passport-system/agent-passport-system/commit/335da7244d4ae734256d1860b2a5e4aecc9f3656): "feat: action_ref + attestation freshness + evidence-based grade". Header credits "A2A#1672, xsa520/desiorac". Hashes four camelCase fields (agentId, actionType, scope, timestamp) with the legacy serializer and second precision timestamps. package.json says 1.32.0. commit author date 2026-04-05T16:54:39Z (as recorded 2026-04-05T09:54:39-07:00), precision second. committer date 2026-04-05T16:54:39Z (as recorded 2026-04-05T09:54:39-07:00), precision second. Git author name as recorded: aeoess. Git dates are claims inside the repository.
- Commit [0b11fdc](https://github.com/agent-passport-system/agent-passport-system/commit/0b11fdc92c47c2fe72f0a50a260313d3c8edc5cb): "propagate: SDK v1.33.0" changes package.json to 1.33.0, committed about 42 seconds after the registry publish time. commit author date 2026-04-05T16:57:53Z (as recorded 2026-04-05T09:57:53-07:00), precision second. committer date 2026-04-05T16:57:53Z (as recorded 2026-04-05T09:57:53-07:00), precision second. Git author name as recorded: aeoess. Git dates are claims inside the repository.
- npm registry agent-passport-system 1.33.0 published. The tarball (shasum 70e110859cd42f30401b828cf76e85ceb538eebd, 688 files) was downloaded in revision 2. dist/src/core/action-ref.js exists, begins with the "Thread claim (A2A#1672, xsa520/desiorac)" header an [link](https://www.npmjs.com/package/agent-passport-system/v/1.33.0). platform-recorded package publication 2026-04-05T16:57:10.785Z, precision millisecond. checked by GET.
- IETF archive draft-pidlisnyi-aps-00 has 0 matching lines containing action_ref, -01 has 15 matching lines (16 occurrences), -02 has 21 matching lines (22 occurrences), -03 has 13, -04 has 33, -05 and -06 have 89 (revision 2 counted matching lines. In revision [link](https://datatracker.ietf.org/doc/draft-pidlisnyi-aps/). platform-recorded document publication 2026-05-14T21:42:03Z, precision second. Time shown is revision -01 in the datatracker history. checked by GET.
- argentum-core commit ec02c1ea earliest commit on docs/spec/action-ref.md by giskard09 [link](https://github.com/giskard09/argentum-core/commit/ec02c1eaf810bbf5b14a7cbb0d008ae24b0f307a). commit author date 2026-05-16T20:02:52Z (as recorded 2026-05-16T17:02:52-03:00), precision second. committer date 2026-05-16T20:05:04Z (as recorded 2026-05-16T17:05:04-03:00), precision second. checked by GET.
- Commit [365f360](https://github.com/agent-passport-system/agent-passport-system/commit/365f3609df485aefca5c3ede563bc6c63b8dc0c3): switch to what the commit title calls strict RFC 8785 JCS. The title cites draft -00 section 4.1, which does not exist, see CD-02. commit author date 2026-05-21T15:42:16Z (as recorded 2026-05-21T08:42:16-07:00), precision second. committer date 2026-05-21T16:08:53Z (as recorded 2026-05-21T09:08:53-07:00), precision second. Git author name as recorded: aeoess. Git dates are claims inside the repository.
- Commit [ba187cd](https://github.com/agent-passport-system/agent-passport-system/commit/ba187cddb2e464458545df1f902b500c76f7635a): adds computeExternalActionRefV1. commit author date 2026-05-28T08:51:46Z (as recorded 2026-05-28T01:51:46-07:00), precision second. committer date 2026-05-28T08:51:46Z (as recorded 2026-05-28T01:51:46-07:00), precision second. Git author name as recorded: aeoess. Git dates are claims inside the repository.
- Where it lives, at the pinned commits: [src/core/action-ref.ts:1-47](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/action-ref.ts#L1-L47), [src/types/policy.ts:93](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/types/policy.ts#L93), [src/core/external-action-ref.ts](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/external-action-ref.ts), [docs/specs/action-ref-v1.md:22-24](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/docs/specs/action-ref-v1.md#L22-L24).

Limits and open questions:
- Describe April 5 as the dated implementation with contemporaneous thread credit. The April 5 implementation is not the later external profile or the draft-native construction.
- Whether the four-field form appeared earlier in another party artifact was not established. The haroldmalikfrimpong-ops repository and the argentum-core file content were not read.
- Any public chronology must carry it.
- The draft -06 section 14 says the APS external correlation form matches ACTION-REF in preimage fields and encoding.
- Native APS and argentum-core show a shared construction pattern, different preimages and outputs, and descent between them is not established.

### UNC-02 Compound digest and decision equivalence
Class: uncertain relationship.

What it is: Two different constructions exist and revision 1 conflated them. computeCompoundDigest (src/core/policy.ts) is sha256 over intentHash, receiptHash, executionFrameId and timestamp joined by plus signs, where intentHash and receiptHash are sha256 of the canonicalized intent and receipt. computeDecisionQuestionHash (src/core/decision-equivalence.ts) projects fields through a named profile and hashes only the question. The A2A comment of 2026-04-05T05:41:37Z describes a compound_digest over action_ref, verdict and policy_hash, which is neither of the two.

Settled by the cited evidence:
- The code credits desiorac for computeCompoundDigest and xsa520 for the decision question hash invariant.

Contributors and roles:
- xsa520 (individual, handle xsa520). Roles: problem identification, design contribution. Basis: xsa520: argued the invariant must exist prior to boundary profiles and that the question hash is the invariant
- desiorac (individual, handle desiorac). Roles: design contribution. Basis: desiorac: compound digest binding intent, receipt and frame, credited in code and in the 2593481 commit message
- haroldmalikfrimpong-ops (individual, handle haroldmalikfrimpong-ops, contributed through: getagentid.dev (comment 4167286760)). Roles: implementation. Basis: haroldmalikfrimpong-ops: shipped a compound digest with HMAC signing per the thread
- Tymofii Pidlisnyi (individual, handle aeoess, contributed through: Agent Passport System (author of the APS draft and holder of the copyright header in the SDK sources)). Roles: implementation. Basis: Tymofii Pidlisnyi: shipped computeCompoundDigest and decision-equivalence.ts

Upstream work and dependencies:
- A2A issue 1672

Evidence with public links:
- Commit [412a3f7](https://github.com/agent-passport-system/agent-passport-system/commit/412a3f71ed7f87057e4c454ec4014ed9ab382576): introduces src/core/decision-equivalence.ts (question hash, credits xsa520 dated 2026-03-24). Does not contain computeCompoundDigest. commit author date 2026-03-24T15:56:21Z (as recorded 2026-03-24T08:56:21-07:00), precision second. committer date 2026-03-24T15:56:21Z (as recorded 2026-03-24T08:56:21-07:00), precision second. Git author name as recorded: aeoess. Git dates are claims inside the repository.
- Commit [2593481](https://github.com/agent-passport-system/agent-passport-system/commit/2593481c2585f23e0fe4572c99adb6d0baf0ffb1): first appearance of computeCompoundDigest, "From desiorac on A2A#1672". March 31 in the author offset and April 1 in UTC. commit author date 2026-04-01T01:59:05Z (as recorded 2026-03-31T18:59:05-07:00), precision second. committer date 2026-04-01T01:59:05Z (as recorded 2026-03-31T18:59:05-07:00), precision second. Git author name as recorded: aeoess. Git dates are claims inside the repository.
- A2A#1672 comment 4188338705 (aeoess) defines compound_digest over action_ref, verdict and policy_hash [link](https://github.com/a2aproject/A2A/issues/1672#issuecomment-4188338705). platform-recorded discussion 2026-04-05T05:41:37Z, precision second. checked by GET.
- Where it lives, at the pinned commits: [src/core/decision-equivalence.ts:270-300](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/decision-equivalence.ts#L270-L300), [src/core/policy.ts:754-806](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/core/policy.ts#L754-L806), [src/types/policy.ts:189](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/types/policy.ts#L189).

Limits and open questions:
- Known credited design input: question hash invariant (xsa520) and the binding of intent, receipt and frame (desiorac). Unresolved priority: which party first wrote a compound digest construction. The March 24 date applies to decision-equivalence.ts only and not to the compound digest.

### UNC-03 Conformance suite repository: committers whose roles were not inspected
Class: uncertain relationship.

What it is: The public suite that holds the vectors the draft cites is a sibling repository with its own history. Roles are open individually for the committers below.

Settled by the cited evidence:
- Known contributions are recorded as documented reuse in INH-41 (Appendix D), INH-20 (action-ref-v1 negatives against argentum-core), INH-25 (oracle-safety-check) and INH-34 (MoltyCel).

Contributors and roles:
- Tymofii Pidlisnyi (individual, handle aeoess, contributed through: Agent Passport System (author of the APS draft and holder of the copyright header in the SDK sources)). Roles: implementation. Basis: maintainer.
- Aicent-com (unknown, handle Aicent-com, git author name used as a handle. Whether it is a person or an organization account is not established). Roles: none assigned (committer, role not inspected). Basis: 27 commits, role not inspected
- giskard09 (individual, handle giskard09). Roles: none assigned (role not inspected beyond Appendix D, see INH-41). Basis: 6 commits
- Sankalp Gilda (individual). Roles: none assigned (role not inspected beyond INH-27). Basis: 5 commits
- Lars Kroehl (individual). Roles: none assigned (role not inspected). Basis: 4 commits. Name as in git
- kenneives (individual, handle kenneives). Roles: none assigned (role not inspected beyond Appendix D, see INH-41). Basis: 3 commits
- imokokok (individual, handle imokokok). Roles: none assigned (role not inspected beyond INH-25). Basis: 3 commits
- andreysparish (unknown, handle andreysparish, git author name used as a handle). Roles: none assigned (role not inspected). Basis: 3 commits
- Nika Novak (individual). Roles: none assigned (role not inspected). Basis: 3 commits. Name as in git

Evidence with public links:
- Where it lives, at the pinned commits: [github.com/Agent-Authority-Conformance/aps-conformance-suite](https://github.com/Agent-Authority-Conformance/aps-conformance-suite).

Limits and open questions:
- Authors were counted only. SOURCE.md files and per-family attribution were not read.

### UNC-04 AI model participation in design and code
Class: uncertain relationship.

What it is: Specific roles of models per mechanism cannot be read from git alone.

Settled by the cited evidence:
- AI participation is documented by commit trailers, by the 7b94a02 commit message (Claude, GPT and Gemini review passes) and by papers/agent-social-contract.md section 1.2 ("designed and implemented through human-AI collaboration", naming PortalX2 running Claude Opus 4 and aeoess running Claude Sonnet).
- Commit 65ed6d5 carries a Co-authored-by trailer naming "deepsearch". Its identity is not established and is not guessed.

Contributors and roles:
- Claude model sessions (ai-session). Participation evidence: Co-Authored-By trailers naming several Claude versions across the SDK history (counts carried from revision 1: Opus 4.7 41, Opus 4.6 40, Opus 5 31, Fable 5 21, Opus 4.8 20 plus 4, Sonnet 4.6 2, others). Trailers were stopped on 2026-09-09. Specific role: unestablished. Observed activity: none established in the evidence. Evidence source: git history of agent-passport-system, count carried from revision 1 and not recomputed in revision 2.3.
- GPT and Gemini review passes (ai-session). Participation evidence: GPT and Gemini are named as review passes in the commit message of 7b94a02. Specific role: unestablished. Observed activity: review passes, as stated in that commit message. Evidence source: git commit 7b94a02 in agent-passport-system.
- ClawRot (unknown, handle ClawRot, git author name). Roles: implementation. Basis: author name on 37 commits including the root commit 74c32dd and 1f8dd5c
- aeoess and æœss (git author names) (unknown, handle aeoess, two git author name spellings that appear in the record. Mapping to a person is not verified here). Roles: implementation. Basis: author names that appear on commits per the record

Evidence with public links:
- Commit [7b94a02](https://github.com/agent-passport-system/agent-passport-system/commit/7b94a0205a50cff3c24bffbc9ae315023386c7d7): commit message records Claude, GPT and Gemini review passes. commit author date 2026-03-24T16:21:16Z (as recorded 2026-03-24T09:21:16-07:00), precision second. committer date 2026-03-24T16:21:16Z (as recorded 2026-03-24T09:21:16-07:00), precision second. Git author name as recorded: aeoess. Git dates are claims inside the repository.
- Commit [74c32dd](https://github.com/agent-passport-system/agent-passport-system/commit/74c32dda99be74203d09c87e956718417b40bbee): root commit by ClawRot. commit author date 2026-02-18T20:19:25Z (as recorded 2026-02-18T12:19:25-08:00), precision second. committer date 2026-02-18T20:19:25Z (as recorded 2026-02-18T12:19:25-08:00), precision second. Git author name as recorded: ClawRot. Git dates are claims inside the repository.
- Commit [65ed6d5](https://github.com/agent-passport-system/agent-passport-system/commit/65ed6d59b6c010f0d0ddfaca27e9ffe2df6c29dd): Co-authored-by trailer naming deepsearch. commit author date 2026-04-25T18:50:44Z (as recorded 2026-04-26T02:50:44+08:00), precision second. committer date 2026-04-25T18:50:44Z (as recorded 2026-04-25T11:50:44-07:00), precision second. Git author name as recorded: lawcontinue. Git dates are claims inside the repository.
- Where it lives, at the pinned commits: [papers/agent-social-contract.md:45-47](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/papers/agent-social-contract.md#L45-L47).

Limits and open questions:
- After 2026-09-09 trailers are absent by policy so their absence says nothing about AI involvement.

### UNC-05 Independent convergence: monotonic narrowing and the DAAP draft
Class: uncertain relationship.

What it is: The SDK paper says the DAAP draft independently arrived at scope narrowing, cascade revocation and spend limits. "Independent convergence" is an unverified conclusion.

Settled by the cited evidence:
- Zenodo 18749779 was created 2026-02-23T20:51:56Z and its deposited PDF contains the scope narrowing and depth limit text, read in revision 2.
- DAAP draft -00 was posted on the datatracker 2026-02-27T09:36:25Z.

Contributors and roles:
- Mishra (individual). Roles: source author. Basis: IETF individual draft author of draft-mishra-oauth-agent-grants. Only the surname is given in the record
- Tymofii Pidlisnyi (individual, handle aeoess, contributed through: Agent Passport System (author of the APS draft and holder of the copyright header in the SDK sources)). Roles: source author, implementation. Basis: APS paper and code

Upstream work and dependencies:
- draft-mishra-oauth-agent-grants

Evidence with public links:
- datatracker draft-mishra-oauth-agent-grants revision 00 [link](https://datatracker.ietf.org/doc/draft-mishra-oauth-agent-grants/). platform-recorded document publication 2026-02-27T09:36:25Z, precision second. revision 1 recorded 09:36:26Z from the new-revision event. The dochistory row says 09:36:25Z. checked by GET.
- datatracker draft-mishra-oauth-agent-grants revision 01 [link](https://datatracker.ietf.org/doc/draft-mishra-oauth-agent-grants/). platform-recorded document publication 2026-03-02T14:16:54Z, precision second. checked by GET.
- datatracker draft-mishra-oauth-agent-grants revision 02 [link](https://datatracker.ietf.org/doc/draft-mishra-oauth-agent-grants/). platform-recorded document publication 2026-08-30T08:03:07Z, precision second. checked by GET.
- Commit [1f8dd5c](https://github.com/agent-passport-system/agent-passport-system/commit/1f8dd5c9b3f0a0b43c8b90adae4ecb124bc59c1b): scope narrowing and depth limits in SDK code, author name ClawRot. commit author date 2026-02-20T00:52:30Z (as recorded 2026-02-19T16:52:30-08:00), precision second. committer date 2026-02-20T00:52:30Z (as recorded 2026-02-19T16:52:30-08:00), precision second. Git author name as recorded: ClawRot. Git dates are claims inside the repository.
- Zenodo 10.5281/zenodo.18749779, deposited PDF agent-social-contract.pdf text lines 253 and 261 read in revision 2 [link](https://doi.org/10.5281/zenodo.18749779). platform-recorded deposit or publication 2026-02-23T20:51:56Z, precision second. checked by GET.
- Where it lives, at the pinned commits: [papers/monotonic-narrowing-v2.md:464](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/papers/monotonic-narrowing-v2.md#L464), [papers/monotonic-narrowing-v2.md:536](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/papers/monotonic-narrowing-v2.md#L536).

Limits and open questions:
- The dated Zenodo record for scope narrowing precedes DAAP -00 by four days. The git date precedes it by eight days and is only a lead. Spend limits and cascade revocation in APS were not dated. The DAAP text was not read. Capability attenuation is older than both (INH-05).

### UNC-07 Outside proposals: 52 negative-control cases (#280 and #281, zhaoxinghua09-cell)
Class: uncertain relationship.

What it is: An offer of negative-control vectors for the two families marked Specified, not exercised, and a conformance candidate of 52 negative-control cases for delegated-authority narrowing and cascade.

Settled by the cited evidence:
- Issue #281 was closed as not_planned. Issue #280 is open.

Contributors and roles:
- zhaoxinghua09-cell (individual, handle zhaoxinghua09-cell). Roles: none assigned (the evidence is an offer of cases announced in issue titles. Validation is reserved for supplied artifacts, reviews or runs, and delivery was not established. The issue bodies were not read). Basis: opened #280 and #281 per the issue titles, which propose 52 negative-control cases. #281 was closed as not planned

Evidence with public links:
- issue #280 opened, state open [link](https://github.com/agent-passport-system/agent-passport-system/issues/280). earliest observed proposal 2026-11-27T07:38:41Z, precision second. checked by GET.
- issue #281 opened [link](https://github.com/agent-passport-system/agent-passport-system/issues/281). earliest observed proposal 2026-11-27T13:59:05Z, precision second. checked by GET.
- issue #281 closed not_planned [link](https://github.com/agent-passport-system/agent-passport-system/issues/281). platform-recorded discussion 2026-11-27T15:31:08Z, precision second. checked by GET.
- Where it lives, at the pinned commits: [github.com/agent-passport-system/agent-passport-system/issues/280](https://github.com/agent-passport-system/agent-passport-system/issues/280).

Limits and open questions:
- Issue bodies were not read in revision 2. Whether any case entered the suite is not established.

### UNC-08 Outside proposal: joint vectors for Action Receipts v1.1 (#216, Commonguy25)
Class: uncertain relationship.

What it is: An independent verifier for Action Receipts v1.1 and an offer of joint conformance vectors.

Settled by the cited evidence:
- Issue #216 was closed as completed.

Contributors and roles:
- Commonguy25 (individual, handle Commonguy25). Roles: none assigned (the evidence is an offer of joint vectors announced in the issue title. Validation is reserved for supplied artifacts, reviews or runs, and delivery was not established. The issue body was not read). Basis: opened #216 per the issue title, which proposes joint vectors for Action Receipts v1.1

Evidence with public links:
- issue #216 opened [link](https://github.com/agent-passport-system/agent-passport-system/issues/216). earliest observed proposal 2026-10-10T02:53:07Z, precision second. checked by GET.
- issue #216 closed completed [link](https://github.com/agent-passport-system/agent-passport-system/issues/216). platform-recorded discussion 2026-10-27T22:49:00Z, precision second. checked by GET.
- Where it lives, at the pinned commits: [github.com/agent-passport-system/agent-passport-system/issues/216](https://github.com/agent-passport-system/agent-passport-system/issues/216).

Limits and open questions:
- What was completed was not read. No adoption trace was searched for beyond revision 1.

### UNC-09 Outside proposal: APS-LC-COMPLETENESS-BASIS fixture family (#202, danyka-icam)
Class: uncertain relationship.

What it is: A candidate positive fixture family for completeness basis.

Settled by the cited evidence:
- Issue #202 is open.

Contributors and roles:
- danyka-icam (individual, handle danyka-icam). Roles: none assigned (the evidence is a proposed fixture family announced in the issue title. Validation is reserved for supplied artifacts, reviews or runs, and delivery was not established. The issue body was not read). Basis: opened #202 per the issue title, which proposes the APS-LC-COMPLETENESS-BASIS fixture family

Evidence with public links:
- issue #202 opened [link](https://github.com/agent-passport-system/agent-passport-system/issues/202). earliest observed proposal 2026-09-30T18:33:43Z, precision second. checked by GET.
- Where it lives, at the pinned commits: [github.com/agent-passport-system/agent-passport-system/issues/202](https://github.com/agent-passport-system/agent-passport-system/issues/202).

Limits and open questions:
- Issue body not read in revision 2.

### UNC-10 Outside proposal: SpendShield integration idea (#134, felixpg13-glitch)
Class: uncertain relationship.

What it is: An integration idea routing APS authority through a SpendShield policy decision and back to a signed APS receipt.

Settled by the cited evidence:
- Issue #134 is open.

Contributors and roles:
- felixpg13-glitch (individual, handle felixpg13-glitch). Roles: design contribution. Basis: proposed a SpendShield integration idea in #134 per the issue title. The issue body was not read

Evidence with public links:
- issue #134 opened [link](https://github.com/agent-passport-system/agent-passport-system/issues/134). earliest observed proposal 2026-09-02T08:59:06Z, precision second. checked by GET.
- Where it lives, at the pinned commits: [github.com/agent-passport-system/agent-passport-system/issues/134](https://github.com/agent-passport-system/agent-passport-system/issues/134).

Limits and open questions:
- Issue body not read in revision 2.

### UNC-11 Outside question: identity portability and 127-module composition (#28, flyoung588)
Class: uncertain relationship.

What it is: A design question on cryptographic identity portability and delegation chains.

Settled by the cited evidence:
- Issue #28 was closed as completed.

Contributors and roles:
- flyoung588 (individual, handle flyoung588). Roles: none assigned (the issue is a question about identity portability and 127-module composition and its body was not read, so no listed role is assigned). Basis: flyoung588: proposer

Evidence with public links:
- issue #28 opened [link](https://github.com/agent-passport-system/agent-passport-system/issues/28). platform-recorded discussion 2026-05-17T08:45:37Z, precision second. checked by GET.
- issue #28 closed completed [link](https://github.com/agent-passport-system/agent-passport-system/issues/28). platform-recorded discussion 2026-06-17T18:36:16Z, precision second. checked by GET.
- Where it lives, at the pinned commits: [github.com/agent-passport-system/agent-passport-system/issues/28](https://github.com/agent-passport-system/agent-passport-system/issues/28).

Limits and open questions:
- Issue body not read in revision 2. hebridean-tech was listed in revision 1 as a proposer without an issue number and is not traced here.

### UNC-12 Outside submission: Nano verifyTransaction changes (PR #345, dhyabi2), adoption unresolved
Class: uncertain relationship.

What it is: Two commits change Nano rail verifyTransaction to check that the block pays the receiving address and to require a send to a well-formed address. They are submitted implementation work. They are not incorporated code, and whether they will be adopted is unresolved.

Settled by the cited evidence:
- Pull request #345 was open and not merged when fetched by GET in revision 2.2.

Contributors and roles:
- dhyabi2 (individual, handle dhyabi2). Roles: implementation. Basis: author of commits d0b305e and f3ae42e (Nano verifyTransaction changes) submitted as PR #345. The pull request was open and unmerged when fetched in revision 2.2 and the commits are not on main, so adoption is unresolved and no incorporated code is claimed

Evidence with public links:
- Commit [d0b305e](https://github.com/agent-passport-system/agent-passport-system/commit/d0b305ee4837d278a7d1d9021bfa2dbb8fec1c1c). commit author date 2026-12-04T23:53:49Z, precision second. committer date 2026-12-05T00:25:27Z, precision second. Git author name as recorded: dhyabi2. Git dates are claims inside the repository.
- Commit [f3ae42e](https://github.com/agent-passport-system/agent-passport-system/commit/f3ae42e82247500f5e8d968b37640ddcdf6b764e). commit author date 2026-12-05T02:40:54Z, precision second. committer date 2026-12-05T02:40:54Z, precision second. Git author name as recorded: dhyabi2. Git dates are claims inside the repository.
- agent-passport-system PR #345 opened by dhyabi2, state open and merged false at the revision 2.2 fetch [link](https://github.com/agent-passport-system/agent-passport-system/pull/345). platform-recorded discussion 2026-12-05T00:25:33Z, precision second. checked by GET.
- Where it lives, at the pinned commits: [src/v2/payment-rails](https://github.com/agent-passport-system/agent-passport-system/tree/de61088d310c832eadd8e4f4d4a26e2e4802798b/src/v2/payment-rails).

Limits and open questions:
- The changed files and the review state of the pull request were not read in revision 2.2. Whether the code was reviewed, revised or declined is not established. No statement here says the code is part of APS.

## 5. Corrections found during the audit

### 5.1 Credits the first pass missed

The first pass omitted credits that the SDK sources and the project history themselves state. The independent review found them and each was confirmed by opening the cited path or commit before it was added. Each record below is either a newly found credit or a reclassified record. INH-58 and INH-59 are reclassified from outside proposals that the first pass held in one record, UNC-07, and the rest are newly found credits. INH-60 was added after the second review. Records listed:

- [INH-42](#inh-42-viftode4-and-trustchain-bilateral-interaction-model) viftode4 and TrustChain: bilateral interaction model. Newly found credit
- [INH-43](#inh-43-lowkey-divine-and-evokeddev-hold-bend-break-fidelity-measurement-framework) lowkey-divine and evoked.dev: Hold, Bend, Break fidelity measurement framework. Newly found credit
- [INH-44](#inh-44-lowkey-divine-behavioral-evaluation-context-schema-issue-9-accepted-with-modifications) lowkey-divine: behavioral evaluation context schema (issue #9) accepted with modifications. Newly found credit
- [INH-45](#inh-45-nanook-and-gerundium-pdr-and-nexusguard-adopted-mechanisms-and-reciprocal-citation) Nanook and Gerundium, PDR, and NexusGuard: adopted mechanisms and reciprocal citation. Newly found credit
- [INH-46](#inh-46-steven-kyle-hensley-and-bbis-classification-grammar-and-frcbe-naming) Steven Kyle Hensley and BBIS: classification grammar and FRCBE naming. Newly found credit
- [INH-47](#inh-47-vcone-ai-attestation-freshness-and-evidence-based-grading) VCOne-AI: attestation freshness and evidence-based grading. Newly found credit
- [INH-48](#inh-48-0xbrainkid-trust_context-in-executionattestation) 0xbrainkid: trust_context in ExecutionAttestation. Newly found credit
- [INH-49](#inh-49-ymc182-and-meshcap-per-invocation-toolrequirements) ymc182 and MeshCap: per-invocation ToolRequirements. Newly found credit
- [INH-50](#inh-50-piiiico-credential-verification-timing-policy) piiiico: credential verification timing policy. Newly found credit
- [INH-51](#inh-51-kelisi808-xsa520-and-ngallo-inputs-to-the-cross-engine-signed-execution-envelope-rfc) Kelisi808, xsa520 and ngallo: inputs to the cross-engine signed execution envelope RFC. Newly found credit
- [INH-52](#inh-52-tradelord223-x402-bug-reports) Tradelord223: x402 bug reports. Newly found credit
- [INH-53](#inh-53-pxpipe-empirical-word-confusion-findings-used-for-read-fidelity-assumptions) pxpipe: empirical word-confusion findings used for read fidelity assumptions. Newly found credit
- [INH-54](#inh-54-in-toto-statement-dsse-and-the-veritas-acta-decision-receipt-predicate) in-toto Statement, DSSE and the Veritas Acta Decision Receipt predicate. Newly found credit
- [INH-55](#inh-55-runtime-libraries-and-verification-material-ed25519-dalek-verify_strict-serde_json_canonicalizer-libsodium-wycheproof) Runtime libraries and verification material: ed25519-dalek verify_strict, serde_json_canonicalizer, libsodium, Wycheproof. Newly found credit
- [INH-56](#inh-56-http-message-signature-and-security-event-formats-rfc-9421-rfc-9530-rfc-8417-and-caep-shapes) HTTP message signature and security event formats: RFC 9421, RFC 9530, RFC 8417 and CAEP shapes. Newly found credit
- [INH-57](#inh-57-constitutional-ai-asilomar-ai-principles-and-oecd-ai-principles-conceptual-sources-for-the-human-values-floor) Constitutional AI, Asilomar AI Principles and OECD AI Principles: conceptual sources for the Human Values Floor. Newly found credit
- [INH-58](#inh-58-babyblueviper1-revocationhistoryevent-proposal-issue-89-and-the-resulting-revocation-verification-corpus) babyblueviper1: RevocationHistoryEvent proposal (issue #89) and the resulting revocation verification corpus. Reclassified record
- [INH-59](#inh-59-imokokok-priorseal-sibling-adapter-and-historical-aps-fixtures-issue-163) imokokok: PriorSeal sibling adapter and historical APS fixtures (issue #163). Reclassified record
- [INH-60](#inh-60-owasp-aivss-section-36-worked-scenarios-as-named-adversarial-fixtures) OWASP AIVSS section 3.6 worked scenarios as named adversarial fixtures. Newly found credit

Other first-pass omissions that were added include the Cousot credit for the abstract interpretation work, jcs and cryptography as generator dependencies, the AIVSS scenario reuse, the MCP#1763 requirement credited to desiorac, and the reporter credit for a documentation link fix.

### 5.2 Errors corrected after review

Found by the Codex reviews:

- The TypeScript Ed25519 path uses the Node.js crypto module. The first draft credited libsodium for it. Libsodium is used in other paths and the record now separates them.
- Validation credit was assigned for offers whose bodies were not read. Validation is now credited only for a supplied artifact, review or run.
- Merge events synthesized from committer dates were removed. A mainline merge event is now only the merged_at time that GitHub records for a pull request.
- Belnap keeps the prior art credit. An original-design credit that the cited line did not support was removed.
- Counts of action_ref in the draft revisions now distinguish matching lines from occurrences.
- The native APS action_ref construction and the argentum construction share a pattern but have different preimages and outputs. Descent between them is unresolved and is stated that way.
- An SDK commit message cites a section 4.1 of draft revision -00 that does not exist. The rule is in -01. This is recorded as a citation defect (CD-02, below).
- Entities whose kind was not established were recorded as projects. They are now unknown.
- One evidence pointer cited a line that checks an error message and not the verify call. It now cites the verify call.

Found by the GPT review:

- AI co-author trailers had been turned into implementation roles. They now yield participation evidence and an unestablished role.
- Platform events were labeled "independent timestamp". They are now labeled by what the platform records, and the label cryptographically bound timestamp is reserved for tokens or proofs that are present, and none is.
- Two history rows for one Datatracker revision had counted as two publications. One is now the publication and the other an administrative history event.
- Evidence now carries commit-pinned links, with the argentum-core limit stated.

### 5.3 Citation defects

**CD-01 APS-EVIDENCE-GAP reference carries the wrong DOI in published draft revisions -01 and -02.** The reference APS-EVIDENCE-GAP titled "The Evidence-Safety Gap in Cryptographic Agent Governance" cites 10.5281/zenodo.19476002 in the published -01 and -02 archive text. Zenodo returns "From Access to Derivation: Governing Behavioral Learning in Persistent AI Agents" for that DOI. The correct DOI is 10.5281/zenodo.19914628. Status: -00 no reference to this paper, -01 wrong DOI as published (archive lines 910-912), -02 wrong DOI as published (archive lines 1746-1748), -03 correct DOI 19914628 (archive line 2003, checked in revision 2), -04 correct DOI 19914628 (archive line 11972, checked in revision 2), -05 correct DOI 19914628, -06 correct DOI 19914628. Links: [papers/draft-pidlisnyi-aps-01.xml:717](https://github.com/agent-passport-system/agent-passport-system/blob/de61088d310c832eadd8e4f4d4a26e2e4802798b/papers/draft-pidlisnyi-aps-01.xml#L717).

**CD-02 Commit 365f360 cites draft -00 section 4.1 for a canonicalization rule that the -00 text does not contain.** The commit message of 365f360 says it switches action_ref to strict RFC 8785 JCS per draft-pidlisnyi-aps-00 section 4.1 and says section 4.1 has a normative rule that the canonicalize function MUST follow RFC 8785. The saved -00 text has a section 4 titled Policy Chain, no section 4.1 and no canonicalization rule. It mentions RFC 8785 only in its references. The rule and section 4.1 (Action Reference Computation) are in -01. The citation is therefore a defect in the commit message. It is recorded as a defect and is not explained away. Status: -00 no section 4.1 and no canonicalization rule, -01 section 4.1 Action Reference Computation with the RFC 8785 requirement.

### 5.4 Attribution correction queue

Corrections that this inventory leads to, with status as of 2026-12-14.

- **AC-01** (open, planned). Add an acknowledgment of desiorac for the action_ref proposal to the next planned APS Internet-Draft revision. The supported contributions are naming and proposing a cross-system action_ref (A2A#1672 comment 4166154020) and the requirement that the reference be content-derived (the same thread and the later comments in the action_ref case study in section 5). Basis: The first APS action_ref source file credits "Thread claim (A2A#1672, xsa520/desiorac)". The strings desiorac and xsa520 do not appear in published draft revisions -00 to -06. Status detail: Registered for the next planned APS Internet-Draft revision. No revision is scheduled solely for this correction. Nothing has been posted to the IETF Datatracker.
- **AC-02** (open, planned). Add an acknowledgment of xsa520 for the request identity versus decision identity distinction to the next planned APS Internet-Draft revision. The supported contribution is the statement that equivalence of decisions across systems is undefined without a content-addressed decision artifact (A2A#1672 comment 4144699371). Basis: Same as AC-01. The SDK source header credits the thread claim and the published drafts through -06 do not name xsa520. Status detail: Registered together with AC-01. Not yet drafted into an Internet-Draft revision.
- **AC-03** (recorded, archives unchanged). The historical DOI defect (CD-01). Published draft revisions -01 and -02 cite 10.5281/zenodo.19476002 for "The Evidence-Safety Gap in Cryptographic Agent Governance". That DOI resolves to a different Zenodo record. The correct DOI is 10.5281/zenodo.19914628. Basis: Zenodo records read by GET. Revisions -03 to -06 carry the correct DOI. Status detail: The archived submissions and the repository copies of the -01 and -02 sources are deliberately not edited. The defect and the corrected reference are recorded in this inventory only.
- **AC-04** (recorded, history unchanged). The draft -00 section 4.1 citation (CD-02). The message of SDK commit 365f360 cites draft -00 section 4.1 for a canonicalization rule. The -00 text has no section 4.1. The rule is in section 4.1 of -01. Basis: The archived -00 and -01 texts read by GET. Status detail: A commit message is history and is not rewritten. The inventory records that the correct citation is draft -01 section 4.1.
- **AC-05** (open, pull request awaiting review). REUSE.toml contributor entries for three outside contributions: lawcontinue (inference-session fixtures and generator), Insight and imokokok (oracle safety check README), and giskard09 (Mycelium Trails companion fixture). Basis: Git authorship and DCO sign-off in the history of the covered files. These support attribution and do not adjudicate legal copyright ownership. Status detail: PR #360 in agent-passport-system, opened 2026-12-15T00:06:07Z UTC from branch attribution-fixes-d300, state open and not merged at the last GET. It adds metadata only and makes no runtime change.
- **AC-06** (open, not started). Reconcile the Acknowledgments text of the working -06 source with the published -06 archive text before the next revision is built, so that the next revision starts from the published text. Basis: The working source differs from the archive text, for example in the Sluicegate paragraph. Records INH-38 to INH-41 quote the archive text. Status detail: To be done when the next revision is prepared.
- **AC-07** (open, owner decision). Consider naming LHMisme420 in the Python and MCP CHANGELOG entries for the spend accumulation fix. The reporter is thanked in the issue thread and is not named in the CHANGELOG files searched. Basis: agent-passport-mcp issue #2 and the CHANGELOG files read in revision 1 and revision 2. Status detail: No change made. Whether to amend a released CHANGELOG entry is a maintainer decision.

### Case study: action_ref
Related records: UNC-01, UNC-02, INH-20, INH-31, INH-32, INH-33 and INH-41. This section answers six questions separately. Each answer cites the evidence it rests on. Scope is the inspected scope only: the 663 comments of A2A#1672, the SDK git history, argentum-core at the historical revision described in the limits below, npm registry times, and the IETF archive texts of draft-pidlisnyi-aps -00 to -06. Quotes normalize whitespace.

#### 1. Who identified the underlying problem?
Answer: Not settled by the evidence. Four problem statements are observed, two by desiorac and two by xsa520, and APS credits the two together as "xsa520/desiorac". The earliest observed statement of the correlation problem that action_ref addresses is by desiorac. The earliest observed statement of the neighbouring decision-identity problem is by xsa520.
- desiorac, authorization receipt and execution receipt have no shared reference, so cross-system correlation is hard. Quote: "Right now each implementation (APS, Trust Layer, AgentID) timestamps independently - which works for internal verification but makes cross-system correlation harder when a dispute spans the identity and execution layers.". Source: A2A#1672 comment 4166154020.
- xsa520, equivalence of decisions across systems is undefined without a content-addressed decision artifact. Quote: "what defines that two outcomes are the same decision across systems?". Source: A2A#1672 comment 4144699371.
- desiorac, a coordinator-assigned reference lets a replay produce two decisions under one reference. Quote: "If it's coordinator-assigned, a replay or coordination failure can produce two different decisions with the same `action_ref`, and cross-system comparison silently matches the wrong receipts.". Source: A2A#1672 comment 4188201846.
- xsa520, a reference derived from the request tuple identifies the request and not the evaluated decision. Quote: "Should action_ref be interpreted as identifying the request, or the evaluated decision?". Source: A2A#1672 comment 4188272280.
Relationship: conceptual inheritance. Basis: The first APS source file and commit message credit "xsa520/desiorac" for the thread claim. No implementation is inherited at this level because no code existed in the thread.

#### 2. Who proposed an action reference mechanism?
Answer: Three separate proposals. (a) The name action_ref and a pointer from an APS receipt to an execution proof, by desiorac on 2026-03-31. (b) The property that the reference be content-derived and not assigned, by desiorac on 2026-04-01 and again on 2026-04-05. (c) A SHA-256 over a canonical envelope, first observed in an APS comment on 2026-04-05 as a five-input proposal (agent DID, action type, scope, timestamp and delegation chain hash) and stated as an explicit four-input formula (agent, action, scope, timestamp) in a second APS comment 82 minutes later, so (a) and (b) are by desiorac and (c) is by APS. No APS use of the name precedes the use by desiorac in the inspected scope. APS first answered the proposal with a different mechanism, executionFrameId, a UUID. A search of GitHub issues for the phrase created before 2026-03-31 returned hits in unrelated projects (StackStorm 2015) and no agent-receipt use in the inspected hits.
- desiorac, the field name and the pointer semantics. Quote: "A lightweight `action_ref` field in the APS receipt pointing to an execution proof ID (or vice versa) would let auditors reconstruct the full chain without trusting any single party's logs.". Source: A2A#1672 comment 4166154020.
- aeoess (APS), first APS answer, an existing UUID and not a content-derived hash. Quote: "We already have this internally as `executionFrameId`" and "a UUID that binds all three stages (intent, decision, receipt) to the same action.". Source: A2A#1672 comment 4166581256.
- haroldmalikfrimpong-ops, a caller-supplied or generated identifier, not content-derived. Quote: "Caller supplies an external `action_ref`" and "if absent, `receipt_id` is used.". Source: A2A#1672 comment 4167286760.
- desiorac, content-addressed versus stable identifier. Quote: "On `action_ref`: the content-addressed vs stable-ID distinction has concrete consequences.". Source: A2A#1672 comment 4167495162.
- desiorac, the reference must be content-derived, with a first list of inputs. Quote: "`action_ref` needs to be content-derived (hash of the decision payload + principal + timestamp), not a sequential or coordinator-assigned ID.". Source: A2A#1672 comment 4188201846.
- aeoess (APS), first observed statement of the construction, a five-input proposal: SHA-256 over a canonical envelope of agent DID, action type, scope, timestamp and delegation chain hash. Quote: "Envelope (deterministic, canonical): agent DID, action type, scope, timestamp, delegation chain hash. Sorted keys, canonical JSON. This is what gets hashed for `action_ref`.". Source: A2A#1672 comment 4188241997.
- aeoess (APS), the explicit four-input formula and the layering, request identity versus decision identity, with the chain hash no longer listed. Quote: "action_ref = SHA-256(canonical(agent + action + scope + timestamp)) → identifies the request". Source: A2A#1672 comment 4188338705.
Relationship: conceptual inheritance. Basis: The name, the pointer idea and the content-derived property come from the thread and are credited as a thread claim. The five-input envelope is first observed in APS comment 4188241997 and the explicit four-input formula in APS comment 4188338705. xsa520 asked the request-versus-decision question between the two, 24 minutes after the first. Whether either tuple was suggested by anyone off the inspected scope is not established.

#### 3. Which construction did APS adopt or adapt?
Answer: APS-native action_ref (computeActionRef) is an APS construction that adopted the name, the pointer role, the content-derived property and the request-versus-decision layering from the thread. It changed its canonicalization twice (to what the commit calls strict RFC 8785 JCS at 365f360, then to NFC plus code-point sorting of an array at b4db704). The external form (computeExternalActionRefV1 at ba187cd) was implemented as a separate helper following the argentum-core profile and was not made the native form. APS states that the two are distinct primitives with intentionally different preimages.
- APS commit ba187cd, implemented a helper following the external form that argentum-core and others compute. Quote: "adds a separate, additive helper for the external action-ref-v1-jcs-sha256 correlation key that argentum-core, x402 #2332, Gonka, and the joint I-D on A2A #1850 compute. The two are distinct primitives with intentionally different preimages.". Source: SDK commit ba187cd message.
- APS commit 365f360, changed canonicalization to what it calls strict RFC 8785, reporting a cross-check against two libraries. Quote: "cross-confirmed against canonicalize@3.0.0 by erdtman and rfc8785@0.1.4 PyPI". Source: SDK commit 365f360 message.
- APS commit b4db704, adapted the native preimage to the array form the draft specifies. Quote: "requires NFC normalization of each scope string and a Unicode code-point sort of the array before canonicalization.". Source: SDK commit b4db704 message.
Relationship: both. Basis: Conceptual inheritance for the name and properties (see questions 1 and 2). Implementation correspondence for the external helper, which is byte-matched to argentum-core published anchors per its commit message. Between the native helper (C1, C2) and argentum-core (C4, C5) the evidence shows a shared construction pattern, different preimages and outputs, and descent not established.

#### 4. Which fields and semantics differ between the constructions?
Answer: They differ in key names, in how scope is typed, in timestamp precision and in canonicalization. The table quotes each construction from its source. The illustration after the table hashes one logical action under the three rules and gets three different digests. That the bytes differ does not make the constructions unrelated, and the shared four named inputs do not make them identical.
Constructions, each quoted from its source:
- C1 first APS helper, computeActionRef at 335da72. Fields: agentId: intent.agentId, actionType: intent.action.type, scopeRequired: intent.action.scopeRequired, timestamp: normalizeTimestamp(ts). Scope: scopeRequired typed as a single string ("scopeRequired: string // which delegation scope is needed" in src/types/policy.ts at 335da72). Timestamp: normalizeTimestamp, "force ISO 8601 second-precision UTC", format YYYY-MM-DDTHH:mm:ssZ. Canonicalization and hashing: canonicalize(): "Sorts keys alphabetically, omits null/undefined in object keys (not arrays)", then SHA-256 hex over the string.
- C2 JCS helper, computeActionRef at 365f360. Fields: the same four camelCase keys as C1. Scope: unchanged from C1 (single string). Timestamp: unchanged from C1. Canonicalization and hashing: The source describes this as "Canonicalization follows RFC 8785 JCS strictly" and "null/undefined-valued keys are preserved (not stripped)". That is the source's description. The historical canonicalizeJCS in src/core/canonical-jcs.ts at that commit converts an undefined object value to null, and RFC 8785 is defined over JSON data that has no undefined value, so strict conformance for undefined is not established by the source. The message gives an input with scopeRequired:null hashing to 62eebe7f under the old path and 0c7573a9 under strict JCS. The message says output is byte-identical for every input whose pre-image carries no null or undefined value.
- C3 computeExternalActionRefV1 at ba187cd. Fields: snake_case "{action_type, agent_id, scope, timestamp}" per the file header. Scope: "scope is a single string, not the APS multi-scope array". Timestamp: "millisecond RFC 3339 (exactly three fractional digits and a Z suffix), hashed as opaque bytes and never normalized". A non-canonical string is rejected. A Date is rendered with toISOString. Canonicalization and hashing: canonicalHashJCS over the four keys.
- C4 argentum-core first form at ec02c1e. Fields: agent_id, action_type, scope, timestamp joined by a colon: payload = f"{agent_id}:{action_type}:{scope}:{int(timestamp)}". Scope: string. Timestamp: integer, "Unix seconds (not milliseconds)". Canonicalization and hashing: none, colon concatenation, SHA-256 over UTF-8.
- C5 argentum-core JCS form at 77a10ff and v1.0 at 9b66f9d. Fields: "SHA-256(JCS(RFC 8785)) over {"action_type","agent_id","scope","timestamp"}". Scope: "`scope` is a free-form non-empty string with no closed enum." (specification line 49 at 9b66f9d, scope conventions). The fields table of the same specification (line 44) says scope is a "Free-form non-empty string" and also says "Pass `""` if not applicable." The specification therefore contradicts itself on the empty string. The contradiction is preserved here and not resolved. Timestamp: "RFC 3339 UTC with 3-digit millisecond precision. Format: `"2026-05-15T10:00:00.123Z"`. The trailing `Z` is mandatory.". Canonicalization and hashing: JCS RFC 8785. The 77a10ff subject says the derivation was "(was colon-concat)".
- C6 APS draft section 4.1 (draft-pidlisnyi-aps-01 archive text). Fields: "input_object is a JSON object with exactly four fields": agentId, actionType, scopeRequired, timestamp. Scope: "scopeRequired An array of scope strings", each in NFC and sorted by Unicode code point. Timestamp: "An RFC 3339 UTC timestamp at exactly second precision, with the literal "Z" zone designator and no fractional-seconds component". Canonicalization and hashing: "The canonicalize function MUST follow RFC 8785".
- C7 constructions observed in A2A#1672 after the first APS code. Fields: nobulex: "action_ref = SHA-256(JCS({agent_id, action_type, scope, timestamp_ms}))". giskard09: "action_ref = SHA-256(JCS({agent_id, action_type, scope, timestamp}))". Scope: not stated in the comments. Timestamp: nobulex names the field timestamp_ms. giskard09 names it timestamp. The comments do not state the format. Canonicalization and hashing: JCS in both comments. giskard09 cites draft-etcheverry-action-ref. The nobulex repository was not read.
- C8 APS descriptions of its own construction that differ from the code. Fields: a2a-x402#60: "(agentId + actionType + scope + target)". A2A#1463: "exactly four fields" agentId, actionType, scopeRequired as an array, timestamp. Scope: a2a-x402#60 lists scope. A2A#1463 says array. Timestamp: a2a-x402#60 lists target in place of timestamp, which does not match any code read here. A2A#1463 says second precision. Canonicalization and hashing: A2A#1463 says "Canonicalization is strict RFC 8785".
Illustration. Computed in revision 2.1 by an independent small script that implements the quoted rules, not by running repository code. Same logical action: agent-1, payment.send, payments:write, instant 2026-05-15T10:00:00.123Z. C1 and C2 coincide here because no value is null.
- C1 and C2: preimage {"actionType":"payment.send","agentId":"agent-1","scopeRequired":"payments:write","timestamp":"2026-05-15T10:00:00Z"} gives SHA-256 c5da0087e47b822b5f0c2335c5c69f7f346356cbedc03701da3b6821ea1c330b
- C3 and C5: preimage {"action_type":"payment.send","agent_id":"agent-1","scope":"payments:write","timestamp":"2026-05-15T10:00:00.123Z"} gives SHA-256 3f3c0448f896f5447224cf607880cffedce94bf294c9fb17a61a9bada172b6a8
- C4: preimage agent-1:payment.send:payments:write:1778839200 gives SHA-256 d0d4d3afb299230a80f879469f3c56b791ed705141d6b9e3790748ef71f3950c
Relationship: both, per pair, see the relationship table below. Basis: Per pair of constructions, not for the group.

#### 5. What does the original APS commit acknowledge, verbatim?
Answer: The commit message and the source file header both say "xsa520/desiorac" and name A2A#1672. Neither says who proposed which part. Neither names haroldmalikfrimpong-ops, who opened the thread. The same commit credits VCOne-AI for two other features with the same style of line.
- commit 335da72 message, line 3. Quote: "action_ref (A2A#1672, xsa520/desiorac):". Source: git show 335da72.
- commit 335da72, src/core/action-ref.ts header. Quote: "Thread claim (A2A#1672, xsa520/desiorac):". Source: git show 335da72:src/core/action-ref.ts. The same header is in the npm 1.33.0 tarball file dist/src/core/action-ref.js (downloaded and read in revision 2) and at HEAD.
- same commit, other credits. Quote: "Attestation freshness (A2A#1712, VCOne-AI):". Source: git show 335da72.
Relationship: conceptual inheritance. Basis: The acknowledgment is of a thread claim. It does not state whether the credit covers the name, the content-derived property or the layering.

#### 6. When was each developed and when was it publicly disclosed?
Answer: The dated records above distinguish repository dates from platform records. A commit date does not establish when development began or ended. For APS, a public comment describing a five-input envelope was posted before the commit record that holds the code. The package was published before the commit that records the version bump and, for 2.6.0-alpha.4, 19 seconds before the committer time of 365f360. Those orderings are observations and not explained here. Git push times were not retrievable by GET.

#### Relationship by part
- The name action_ref and the pointer role, between desiorac comment 4166154020 and APS commit 335da72. Relationship: conceptual inheritance. Basis: credited as a thread claim in the commit message and file header. Not an implementation correspondence because desiorac gave no construction
- The content-derived property, between desiorac comments 4167495162 and 4188201846 and APS C1. Relationship: conceptual inheritance. Basis: APS adopted the property. desiorac listed "decision payload + principal + timestamp" and APS hashed a different tuple, so no implementation correspondence
- Request identity versus decision identity, between xsa520 comment 4188272280, APS comment 4188338705 and the C1 header. Relationship: conceptual inheritance. Basis: the C1 header uses the words request identity and decision identity and credits xsa520/desiorac
- The five-input proposal and the four-field construction, between APS comment 4188241997 (five inputs including delegation chain hash), APS comment 4188338705 (explicit four-input formula) and C1. Relationship: partial correspondence. Basis: comment 4188241997 is a five-input proposal and is not the four-field construction. The explicit four-input formula is in comment 4188338705, and C1 hashes the four fields. Inheritance of the tuple from an outside source is not established
- APS-native action_ref and the argentum-core form, between C1 and C2 versus C4 and C5. Relationship: shared construction pattern, different preimages and outputs, descent not established. Basis: the digests differ for one logical action (illustration). The argentum-core first commit names Mycelium, Nobulex, SafeAgent and CrewAI as relatives and does not name APS. The APS thread comment and the APS code, both 2026-04-05, predate the first argentum-core commit of 2026-05-16 by about six weeks in the dates observed
- computeExternalActionRefV1 and the argentum-core v1.0 form, between C3 and C5. Relationship: both. Basis: conceptual inheritance, because the APS file header says the helper exists to correlate with the argentum-core form. Implementation correspondence, because the commit message says it is byte-matched against three published anchors and rejects non-canonical timestamps like the aps-broker verifier
- JCS canonicalization of the native form, between C2 and RFC 8785 libraries. Relationship: standards reuse plus reported output correspondence. Basis: RFC 8785 is reused as a standard (INH-02). The commit message reports matching output against two libraries named there, canonicalize@3.0.0 and rfc8785@0.1.4. No library code is inherited. The strict conformance wording is the source's description and the historical canonicalizer converts undefined to null
- Draft section 4.1 and the SDK code, between C6 and C1, C2, b4db704. Relationship: implementation correspondence. Basis: APS to APS. The draft array form (2026-05-14) preceded the code that implements it (2026-07-10). The commit message of 365f360 cites draft -00 section 4.1 for the RFC 8785 rule, which is a citation defect, see CD-02
- Nobulex form and the other constructions, between C7 and the rest. Relationship: not assessed. Basis: the nobulex repository and its dates were not read

#### Limits of this case study
- Only A2A#1672 was scanned in full. x402 #2332, A2A #1850, qntm#6, OATR#2, OWASP#802 and guardian#2 were not fetched.
- Git push times and repository visibility history were not retrievable by GET. Public availability of a git commit or of a repository is therefore not dated here and the opening of a pull request is not used as evidence of visibility.
- The 2.6.0-alpha.4 and later tarballs were not downloaded. Only registry listing times are used and they are candidate publication events whose contents are unchecked.
- Inspection scope for argentum-core (stated in revision 2.3). The later pinned revision 6ceecf54, which the ADOPTERS.md row and the APS pin refer to, is not in that clone and was NOT inspected. Statements about the pinned revision rest on the dated commit and ADOPTERS.md row read by GET and on the APS code that pins it. They do not rest on reading the pinned argentum-core source. A claim that APS adopted the pinned implementation is therefore unverified at the source level, and the comparison of constructions uses the ec02c1e text.
- APS describes scopeRequired as an array in A2A#1463 and in draft -01 section 4.1 but ActionIntent still types it as a single string and only the helper widens it (src/core/action-ref.ts at HEAD). a2a-x402#60 describes a target input that matches no code read here.
- The issue body of A2A#1672 does not contain action_ref. A search of GitHub issues created before 2026-03-31 is not exhaustive.

#### Public links for the sources named in the case study
Platform records are linked to the platform page and are not versioned by commit.
- [comment 4144699371](https://github.com/a2aproject/A2A/issues/1672#issuecomment-4144699371)
- [comment 4166154020](https://github.com/a2aproject/A2A/issues/1672#issuecomment-4166154020)
- [comment 4166581256](https://github.com/a2aproject/A2A/issues/1672#issuecomment-4166581256)
- [comment 4167286760](https://github.com/a2aproject/A2A/issues/1672#issuecomment-4167286760)
- [comment 4167495162](https://github.com/a2aproject/A2A/issues/1672#issuecomment-4167495162)
- [comment 4188201846](https://github.com/a2aproject/A2A/issues/1672#issuecomment-4188201846)
- [comment 4188241997](https://github.com/a2aproject/A2A/issues/1672#issuecomment-4188241997)
- [comment 4188272280](https://github.com/a2aproject/A2A/issues/1672#issuecomment-4188272280)
- [comment 4188338705](https://github.com/a2aproject/A2A/issues/1672#issuecomment-4188338705)
- [comment 4215219177](https://github.com/google-agentic-commerce/a2a-x402/issues/60#issuecomment-4215219177)
- [comment 4780899992](https://github.com/a2aproject/A2A/issues/1672#issuecomment-4780899992)
- [comment 5038166862](https://github.com/a2aproject/A2A/issues/1672#issuecomment-5038166862)
- [comment 4602871092](https://github.com/a2aproject/A2A/issues/1463#issuecomment-4602871092)
- [commit ba187cd](https://github.com/agent-passport-system/agent-passport-system/commit/ba187cddb2e464458545df1f902b500c76f7635a)
- [commit 365f360](https://github.com/agent-passport-system/agent-passport-system/commit/365f3609df485aefca5c3ede563bc6c63b8dc0c3)
- [commit b4db704](https://github.com/agent-passport-system/agent-passport-system/commit/b4db704d16683ce1d13af349f1cc26b459b8f664)
- [commit 335da72](https://github.com/agent-passport-system/agent-passport-system/commit/335da7244d4ae734256d1860b2a5e4aecc9f3656)
- [commit 0b11fdc](https://github.com/agent-passport-system/agent-passport-system/commit/0b11fdc92c47c2fe72f0a50a260313d3c8edc5cb)
- [npm 1.33.0](https://www.npmjs.com/package/agent-passport-system/v/1.33.0)
- [npm 2.6.0-alpha.4](https://www.npmjs.com/package/agent-passport-system/v/2.6.0-alpha.4)
- [npm 2.6.0-alpha.6](https://www.npmjs.com/package/agent-passport-system/v/2.6.0-alpha.6)
- [npm 2.6.0-alpha.7](https://www.npmjs.com/package/agent-passport-system/v/2.6.0-alpha.7)

## 6. How to review your entry

Other projects named here are invited to check their entries. If a credit is missing, a role is wrong, a date is off or a link is broken, open an issue or a pull request against the APS repository with the evidence, and the entry will be corrected and the correction recorded here. If you would rather your handle or name were not listed, say so and the entry will be removed. Roles are provisional and the schema is open to change.
