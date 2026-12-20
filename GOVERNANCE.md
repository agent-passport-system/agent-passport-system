# Agent Passport System governance

Tymofii Pidlisnyi ([@aeoess](https://github.com/aeoess)) created APS and is its sole core maintainer. He decides which changes to merge, authorizes releases and handles security reports.

## How decisions are made

Anyone can propose a change through a pull request. The maintainer reviews every external pull request before merging it and explains substantive decisions to decline a contribution. Contributors can challenge a decision by presenting evidence about the proposed change.

[CONTRIBUTING.md](CONTRIBUTING.md) describes the review process. [GOVERNANCE_SURFACES.md](GOVERNANCE_SURFACES.md) identifies decisions that require the founder's explicit approval, including changes to the meaning of the protocol and who can represent APS.

### Protocol changes

Open a public discussion issue before implementing a change to the wire format, signature rules or verification behavior. For security reports, use the private process below.

Explain why the change is needed, how it affects existing implementations, which cases must pass or fail and what the change does not establish.

If the implementation and the [APS Internet-Draft](https://datatracker.ietf.org/doc/draft-pidlisnyi-aps/) disagree, identify the affected draft revision and describe the discrepancy. The maintainer explains the resolution in the issue or pull request. A correction may require a code change, a dated revision of the draft or both.

## Releases

Only the maintainer, @aeoess, can start a release. The release workflow refuses a release tag pushed by any other account. A release tag starts the [release workflow](.github/workflows/release.yml), which publishes the TypeScript package to npm through Trusted Publishing and checks the published package and its provenance.

See the [changelog](CHANGELOG.md) for release notes and the [security policy](SECURITY.md) for verification instructions, maintenance releases and known exceptions.

## Security reports

@aeoess is the security lead. Report suspected vulnerabilities privately through [GitHub security advisories](https://github.com/agent-passport-system/agent-passport-system/security/advisories) or email [security@aeoess.com](mailto:security@aeoess.com). Follow [SECURITY.md](SECURITY.md) for reporting instructions and response targets.

## If the maintainer is unavailable

APS has no designated successor or backup maintainer with repository administration and release access.

Contributors can continue to open issues, propose changes and review pull requests. If the maintainer cannot act, merges and official releases may have to wait. Both security reporting channels reach the same maintainer, so private reports may also be delayed.

For a planned handover, the maintainer would first obtain the proposed successor's agreement, document the responsibilities and access being transferred here and confirm that the successor can perform those duties.

If the maintainer becomes unavailable before a handover, there is currently no agreed process for appointing a successor. No contributor, partner project or external organization automatically assumes authority over APS.

## Changes to this document

Open a discussion issue explaining the proposed change and its rationale, then submit a pull request. Governance changes require the founder's explicit approval.
