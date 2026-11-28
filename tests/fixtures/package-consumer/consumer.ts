// Copyright (c) 2026 Tymofii Pidlisnyi
// SPDX-License-Identifier: Apache-2.0
//
// Outside consumer of the packed SDK, following MIGRATION.md for the verified-chain API.
// scripts/verify-packed-root-exports.mjs installs the packed tarball next to this file,
// type checks it with strict settings (the @ts-expect-error below must stay an error) and
// runs it. It imports only from the package root, as a real consumer would.
import assert from 'node:assert/strict'
import {
  AUTHORITY_DELEGATION_RECORD_TYPE, AUTHORITY_DELEGATION_VERSION, InMemoryAuthorityBudgetLedger,
  REPUTATION_PROFILE_V1, REVERSIBILITY_PROFILE_V1, SCOPE_PROFILE_V1, VALUES_PROFILE_V1,
  authorityDelegationIdInputForWrite, computeAuthorityDelegationIdForWrite,
  createAuthorityChainVerifier, generateKeyPair, issueAuthorityDelegation, verifyAuthorityChainForBudget,
} from 'agent-passport-system'
import type { AuthorityDelegationBodyV1, VerifiedAuthorityChain } from 'agent-passport-system'

const key = generateKeyPair()
const body: AuthorityDelegationBodyV1 = {
  record_type: AUTHORITY_DELEGATION_RECORD_TYPE, version: AUTHORITY_DELEGATION_VERSION,
  parent_delegation_id: null, issuer: 'did:example:root', subject: 'did:example:a',
  verification_method: 'did:example:root#key', issued_at: '2026-07-18T22:00:00.000Z',
  nonce: '11111111111111111111111111111111',
  authority: {
    scope: { profile: SCOPE_PROFILE_V1, grants: ['commerce:*'] },
    spend: { mode: 'bounded', unit: 'iso4217:USD:minor', per_action: '100', cumulative: '100' },
    depth: { remaining: 1 },
    time: { not_before: '2026-07-18T22:00:00.000Z', not_after: '2026-07-18T23:00:00.000Z' },
    reputation: { profile: REPUTATION_PROFILE_V1, ceiling: 100 },
    values: { profile: VALUES_PROFILE_V1, required: [] },
    reversibility: { profile: REVERSIBILITY_PROFILE_V1, ceiling: 'irreversible' },
  },
}
const root = issueAuthorityDelegation(body, key.privateKey)
// The write-boundary id helpers agree with the issued record.
const writeId: string = computeAuthorityDelegationIdForWrite(body)
assert.equal(writeId, root.delegation_id)
assert.equal(typeof authorityDelegationIdInputForWrite(body), 'string')
const now = () => '2026-07-18T22:10:00.000Z'
const verifier = createAuthorityChainVerifier({
  policyId: 'consumer', revocationSourceId: 'local', now,
  resolveVerificationKey: (_i, m) => (m === 'did:example:root#key' ? key.publicKey : null),
  trustRoot: () => true, resolveRevocation: () => 'active',
})
const ledger = new InMemoryAuthorityBudgetLedger(verifier, { now })

const checked = verifyAuthorityChainForBudget([root], verifier)
assert.ok(checked.ok)
const handle: VerifiedAuthorityChain = checked.chain
assert.equal(ledger.reserve(handle, 'a'.repeat(64), 'iso4217:USD:minor', '60').code, 'RESERVED')
assert.equal(ledger.reserve(handle, 'b'.repeat(64), 'iso4217:USD:minor', '60').code, 'CUMULATIVE_EXCEEDED')

// @ts-expect-error a raw array is not a verified chain
const raw = ledger.reserve([root], 'c'.repeat(64), 'iso4217:USD:minor', '1')
assert.equal(raw.code, 'AUTHORITY_UNVERIFIED')
assert.equal(ledger.reserve(JSON.parse(JSON.stringify(handle)), 'd'.repeat(64), 'iso4217:USD:minor', '1').code, 'AUTHORITY_UNVERIFIED')

const other = createAuthorityChainVerifier({
  policyId: 'consumer', revocationSourceId: 'local', now,
  resolveVerificationKey: () => null, trustRoot: () => true, resolveRevocation: () => 'active',
})
assert.equal(new InMemoryAuthorityBudgetLedger(other, { now }).reserve(handle, 'e'.repeat(64), 'iso4217:USD:minor', '1').code, 'AUTHORITY_CONTEXT_MISMATCH')
console.log('consumer ok')
