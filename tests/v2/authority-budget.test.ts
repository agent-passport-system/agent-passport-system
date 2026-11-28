// Copyright (c) 2026 Tymofii Pidlisnyi
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test'
import assert from 'node:assert/strict'
import { generateKeyPair } from '../../src/crypto/keys.js'
import {
  AUTHORITY_DELEGATION_RECORD_TYPE,
  AUTHORITY_DELEGATION_VERSION,
  InMemoryAuthorityBudgetLedger,
  createAuthorityChainVerifier,
  verifyAuthorityChainForBudget,
  REPUTATION_PROFILE_V1,
  REVERSIBILITY_PROFILE_V1,
  SCOPE_PROFILE_V1,
  VALUES_PROFILE_V1,
  issueAuthorityDelegation,
  issueSubAuthorityDelegation,
} from '../../src/v2/authority-delegation/index.js'
import type { VerifiedAuthorityChain, AuthorityDelegationBodyV1, AuthorityDelegationV1 } from '../../src/v2/authority-delegation/index.js'

const keys = new Map<string, string>()
const now = () => '2026-07-18T22:10:00.000Z'
const verifier = createAuthorityChainVerifier({
  policyId: 'budget-tests', revocationSourceId: 'test-active', now,
  resolveVerificationKey: (_issuer, method) => keys.get(method) ?? null,
  trustRoot: () => true, resolveRevocation: () => 'active',
})
function verified(records: readonly AuthorityDelegationV1[]): VerifiedAuthorityChain {
  const checked = verifyAuthorityChainForBudget(records, verifier)
  assert.ok(checked.ok, JSON.stringify(checked.result))
  return checked.chain
}

function ledgerSnapshot(ledger: InMemoryAuthorityBudgetLedger) {
  // counter() cannot enumerate IDs or read reservations. Deep-copy both internal
  // maps so every counter and every reservation record participates in equality.
  return structuredClone({ counters: ledger['counters'], reservations: ledger['reservations'] })
}

function root(): {
  delegation: AuthorityDelegationV1
  subjectKey: ReturnType<typeof generateKeyPair>
  resolveRootKey: (issuer: string, method: string) => string | null
} {
  const rootKey = generateKeyPair()
  const subjectKey = generateKeyPair()
  keys.set('did:example:root#key', rootKey.publicKey)
  keys.set('did:example:a#key', subjectKey.publicKey)
  const body: AuthorityDelegationBodyV1 = {
    record_type: AUTHORITY_DELEGATION_RECORD_TYPE,
    version: AUTHORITY_DELEGATION_VERSION,
    parent_delegation_id: null,
    issuer: 'did:example:root', subject: 'did:example:a',
    verification_method: 'did:example:root#key',
    issued_at: '2026-07-18T22:00:00.000Z', nonce: '11111111111111111111111111111111',
    authority: {
      scope: { profile: SCOPE_PROFILE_V1, grants: ['commerce:*'] },
      spend: { mode: 'bounded', unit: 'iso4217:USD:minor', per_action: '100', cumulative: '100' },
      depth: { remaining: 2 },
      time: { not_before: '2026-07-18T22:00:00.000Z', not_after: '2026-07-18T23:00:00.000Z' },
      reputation: { profile: REPUTATION_PROFILE_V1, ceiling: 100 },
      values: { profile: VALUES_PROFILE_V1, required: [] },
      reversibility: { profile: REVERSIBILITY_PROFILE_V1, ceiling: 'irreversible' },
    },
  }
  return {
    delegation: issueAuthorityDelegation(body, rootKey.privateKey),
    subjectKey,
    resolveRootKey: (_issuer, method) => (method === body.verification_method ? rootKey.publicKey : null),
  }
}

function unboundedRoot(): AuthorityDelegationV1 {
  const rootKey = generateKeyPair()
  keys.set('did:example:root#key', rootKey.publicKey)
  const body: AuthorityDelegationBodyV1 = {
    record_type: AUTHORITY_DELEGATION_RECORD_TYPE,
    version: AUTHORITY_DELEGATION_VERSION,
    parent_delegation_id: null,
    issuer: 'did:example:root', subject: 'did:example:a',
    verification_method: 'did:example:root#key',
    issued_at: '2026-07-18T22:00:00.000Z', nonce: '66666666666666666666666666666666',
    authority: {
      scope: { profile: SCOPE_PROFILE_V1, grants: ['*'] },
      spend: { mode: 'unbounded' },
      depth: { remaining: 2 },
      time: { not_before: '2026-07-18T22:00:00.000Z', not_after: '2026-07-18T23:00:00.000Z' },
      reputation: { profile: REPUTATION_PROFILE_V1, ceiling: 100 },
      values: { profile: VALUES_PROFILE_V1, required: [] },
      reversibility: { profile: REVERSIBILITY_PROFILE_V1, ceiling: 'irreversible' },
    },
  }
  return issueAuthorityDelegation(body, rootKey.privateKey)
}

function child(
  parent: AuthorityDelegationV1,
  resolveRootKey: (issuer: string, method: string) => string | null,
  subjectKey: ReturnType<typeof generateKeyPair>,
  subject: string,
  nonce: string,
): AuthorityDelegationV1 {
  const body: AuthorityDelegationBodyV1 = {
    record_type: AUTHORITY_DELEGATION_RECORD_TYPE,
    version: AUTHORITY_DELEGATION_VERSION,
    parent_delegation_id: parent.delegation_id,
    issuer: parent.subject, subject,
    verification_method: `${parent.subject}#key`,
    issued_at: '2026-07-18T22:00:01.000Z', nonce,
    authority: {
      ...structuredClone(parent.authority),
      depth: { remaining: 1 },
      time: { not_before: '2026-07-18T22:00:01.000Z', not_after: '2026-07-18T22:59:00.000Z' },
    },
  }
  return issueSubAuthorityDelegation(parent, body, subjectKey.privateKey, {
    now: '2026-07-18T22:00:01.000Z',
    resolveVerificationKey: resolveRootKey,
    resolveRevocation: () => 'active',
  })
}

test('sibling actions debit their shared ancestor atomically', () => {
  const { delegation: parent, subjectKey, resolveRootKey } = root()
  const left = child(parent, resolveRootKey, subjectKey, 'did:example:left', '22222222222222222222222222222222')
  const right = child(parent, resolveRootKey, subjectKey, 'did:example:right', '33333333333333333333333333333333')
  const ledger = new InMemoryAuthorityBudgetLedger(verifier, { now })

  const first = ledger.reserve(verified([parent, left]), 'a'.repeat(64), 'iso4217:USD:minor', '60')
  const second = ledger.reserve(verified([parent, right]), 'b'.repeat(64), 'iso4217:USD:minor', '60')
  assert.equal(first.ok, true)
  assert.deepEqual(second, { ok: false, code: 'CUMULATIVE_EXCEEDED' })
  assert.deepEqual(ledger.counter(parent.delegation_id), { reserved: '60', committed: '0' })

  assert.equal(ledger.commit('a'.repeat(64)).ok, true)
  assert.deepEqual(ledger.counter(parent.delegation_id), { reserved: '0', committed: '60' })
  assert.equal(ledger.commit('a'.repeat(64)).code, 'IDEMPOTENT')
})

test('action_ref retries are idempotent, conflicts fail, and dispatched reservations cannot cancel', () => {
  const { delegation: parent, subjectKey, resolveRootKey } = root()
  const leaf = child(parent, resolveRootKey, subjectKey, 'did:example:leaf', '44444444444444444444444444444444')
  const ledger = new InMemoryAuthorityBudgetLedger(verifier, { now })
  const actionRef = 'c'.repeat(64)

  assert.equal(ledger.reserve(verified([parent, leaf]), actionRef, 'iso4217:USD:minor', '25').code, 'RESERVED')
  assert.equal(ledger.reserve(verified([parent, leaf]), actionRef, 'iso4217:USD:minor', '25').code, 'IDEMPOTENT')
  assert.equal(ledger.reserve(verified([parent, leaf]), actionRef, 'iso4217:USD:minor', '26').code, 'CONFLICT')
  assert.equal(ledger.markDispatched(actionRef).ok, true)
  assert.deepEqual(ledger.cancel(actionRef), { ok: false, code: 'INVALID_STATE', state: 'dispatched' })
  assert.equal(ledger.commit(actionRef).ok, true)
})

test('a reserve retried after its cancellation books a fresh reservation, and the ceiling still holds', () => {
  const { delegation: parent, subjectKey, resolveRootKey } = root()
  const leaf = child(parent, resolveRootKey, subjectKey, 'did:example:leaf', '66666666666666666666666666666666')
  const ledger = new InMemoryAuthorityBudgetLedger(verifier, { now })
  const first = 'e'.repeat(64)
  const second = 'f'.repeat(64)

  assert.equal(ledger.reserve(verified([parent, leaf]), first, 'iso4217:USD:minor', '60').code, 'RESERVED')
  assert.deepEqual(ledger.counter(parent.delegation_id), { reserved: '60', committed: '0' })
  assert.equal(ledger.cancel(first).code, 'CANCELLED')
  assert.deepEqual(ledger.counter(parent.delegation_id), { reserved: '0', committed: '0' })
  assert.deepEqual(ledger.counter(leaf.delegation_id), { reserved: '0', committed: '0' })

  // The cancelled reservation holds nothing, so this call is a new reservation, not an
  // idempotent repeat of one: what it reports is what the counters hold.
  const retry = ledger.reserve(verified([parent, leaf]), first, 'iso4217:USD:minor', '60')
  assert.equal(retry.ok, true)
  assert.equal(retry.code, 'RESERVED')
  assert.deepEqual(ledger.counter(parent.delegation_id), { reserved: '60', committed: '0' })
  assert.deepEqual(ledger.counter(leaf.delegation_id), { reserved: '60', committed: '0' })

  // A second action_ref cannot now take the rest of a ceiling the retry holds.
  const before = ledgerSnapshot(ledger)
  assert.deepEqual(
    ledger.reserve(verified([parent, leaf]), second, 'iso4217:USD:minor', '60'),
    { ok: false, code: 'CUMULATIVE_EXCEEDED' },
  )
  assert.deepEqual(ledgerSnapshot(ledger), before)
  assert.equal(ledger.commit(first).ok, true)
  assert.deepEqual(ledger.counter(parent.delegation_id), { reserved: '0', committed: '60' })
})

test('budget ledger rejects truncated, malformed, and duplicate chains', () => {
  const { delegation: parent, subjectKey, resolveRootKey } = root()
  const leaf = child(parent, resolveRootKey, subjectKey, 'did:example:leaf', '55555555555555555555555555555555')
  const ledger = new InMemoryAuthorityBudgetLedger(verifier, { now })
  assert.equal(ledger.reserve([] as unknown as VerifiedAuthorityChain, 'd'.repeat(64), 'iso4217:USD:minor', '1').code, 'AUTHORITY_UNVERIFIED')
  assert.equal(ledger.reserve([leaf] as unknown as VerifiedAuthorityChain, 'e'.repeat(64), 'iso4217:USD:minor', '1').code, 'AUTHORITY_UNVERIFIED')
  assert.equal(ledger.reserve([parent, parent] as unknown as VerifiedAuthorityChain, 'f'.repeat(64), 'iso4217:USD:minor', '1').code, 'AUTHORITY_UNVERIFIED')
})

test('reserve refuses a non-string unit before any state change, and a later string-unit retry is unaffected', () => {
  const delegation = unboundedRoot()
  const ledger = new InMemoryAuthorityBudgetLedger(verifier, { now })
  const actionRef = '1'.repeat(64)
  for (const unit of [['x'], { u: 1 }, true, 1] as const) {
    assert.deepEqual(
      ledger.reserve(verified([delegation]), actionRef, unit as unknown as string, '1'),
      { ok: false, code: 'CONFLICT' },
    )
  }
  const retry = ledger.reserve(verified([delegation]), actionRef, 'iso4217:USD:minor', '1')
  assert.equal(retry.ok, true)
  assert.equal(retry.code, 'RESERVED')
})

test('a string unit on an unbounded chain reserves, repeats idempotently, and conflicts on a different amount', () => {
  const delegation = unboundedRoot()
  const ledger = new InMemoryAuthorityBudgetLedger(verifier, { now })
  const actionRef = '2'.repeat(64)
  assert.equal(ledger.reserve(verified([delegation]), actionRef, 'iso4217:USD:minor', '1').code, 'RESERVED')
  assert.equal(ledger.reserve(verified([delegation]), actionRef, 'iso4217:USD:minor', '1').code, 'IDEMPOTENT')
  assert.equal(ledger.reserve(verified([delegation]), actionRef, 'iso4217:USD:minor', '2').code, 'CONFLICT')
})

for (const state of ['reserved', 'dispatched', 'committed', 'cancelled'] as const) {
  test(`a ${state} reservation rejects changes to its unit, amount or bounded ancestor set`, () => {
    const { delegation: parent, subjectKey, resolveRootKey } = root()
    const left = child(parent, resolveRootKey, subjectKey, 'did:example:left', '2'.repeat(32))
    const right = child(parent, resolveRootKey, subjectKey, 'did:example:right', '3'.repeat(32))
    const ledger = new InMemoryAuthorityBudgetLedger(verifier, { now })
    const actionRef = 'a'.repeat(64)
    const unit = 'iso4217:USD:minor'
    assert.equal(ledger.reserve(verified([parent, left]), actionRef, unit, '25').code, 'RESERVED')
    if (state === 'dispatched') assert.equal(ledger.markDispatched(actionRef).code, 'DISPATCHED')
    if (state === 'committed') assert.equal(ledger.commit(actionRef).code, 'COMMITTED')
    if (state === 'cancelled') assert.equal(ledger.cancel(actionRef).code, 'CANCELLED')
    for (const [chain, changedUnit, amount] of [
      [[parent, left], unit, '26'],
      [[parent, left], 'iso4217:EUR:minor', '25'],
      [[parent, right], unit, '25'],
      [[parent], unit, '25'],
    ] as const) {
      const before = ledgerSnapshot(ledger)
      assert.deepEqual(ledger.reserve(verified(chain), actionRef, changedUnit, amount), { ok: false, code: 'CONFLICT', state })
      assert.deepEqual(ledgerSnapshot(ledger), before)
    }
    assert.deepEqual(ledger.reserve(verified([parent, left]), actionRef, unit, '25'), {
      ok: true, code: state === 'cancelled' ? 'RESERVED' : 'IDEMPOTENT',
      state: state === 'cancelled' ? 'reserved' : state,
    })
    assert.deepEqual(ledger.counter(parent.delegation_id), {
      reserved: state === 'committed' ? '0' : '25', committed: state === 'committed' ? '25' : '0',
    })
    assert.deepEqual(ledger.counter(left.delegation_id), ledger.counter(parent.delegation_id))
  })
}

test('a cancelled reservation refuses reordered records before comparing the ancestor set', () => {
  const { delegation: parent, subjectKey, resolveRootKey } = root()
  const leaf = child(parent, resolveRootKey, subjectKey, 'did:example:leaf', '4'.repeat(32))
  const ledger = new InMemoryAuthorityBudgetLedger(verifier, { now })
  const actionRef = 'a'.repeat(64)
  const unit = 'iso4217:USD:minor'
  assert.equal(ledger.reserve(verified([parent, leaf]), actionRef, unit, '25').code, 'RESERVED')
  assert.equal(ledger.cancel(actionRef).code, 'CANCELLED')

  // A reordered list of the same records is not a valid root-to-leaf chain.
  // Prior verification is required before the footprint check.
  const before = ledgerSnapshot(ledger)
  assert.deepEqual(ledger.reserve([leaf, parent] as unknown as VerifiedAuthorityChain, actionRef, unit, '25'), { ok: false, code: 'AUTHORITY_UNVERIFIED' })
  assert.deepEqual(ledgerSnapshot(ledger), before)
})

for (const competingState of ['reserved', 'committed'] as const) {
  test(`a cancelled reservation rechecks limits against ${competingState} spend before reserving again`, () => {
    const { delegation: parent, subjectKey, resolveRootKey } = root()
    const leaf = child(parent, resolveRootKey, subjectKey, 'did:example:leaf', '4'.repeat(32))
    const ledger = new InMemoryAuthorityBudgetLedger(verifier, { now })
    const actionRef = 'a'.repeat(64)
    const other = 'b'.repeat(64)
    const unit = 'iso4217:USD:minor'
    assert.equal(ledger.reserve(verified([parent, leaf]), actionRef, unit, '60').code, 'RESERVED')
    assert.equal(ledger.cancel(actionRef).code, 'CANCELLED')
    assert.equal(ledger.reserve(verified([parent]), other, unit, '50').code, 'RESERVED')
    if (competingState === 'committed') assert.equal(ledger.commit(other).code, 'COMMITTED')
    const before = ledgerSnapshot(ledger)
    assert.deepEqual(ledger.reserve(verified([parent, leaf]), actionRef, unit, '60'), { ok: false, code: 'CUMULATIVE_EXCEEDED' })
    assert.deepEqual(ledgerSnapshot(ledger), before)
    assert.equal(ledgerSnapshot(ledger).reservations.get(actionRef)?.state, 'cancelled')
    assert.deepEqual(ledger.counter(leaf.delegation_id), { reserved: '0', committed: '0' })
    // A failed retry keeps the original cancelled footprint bound to the action_ref.
    const beforeConflict = ledgerSnapshot(ledger)
    assert.deepEqual(ledger.reserve(verified([parent, leaf]), actionRef, unit, '40'), { ok: false, code: 'CONFLICT', state: 'cancelled' })
    assert.deepEqual(ledgerSnapshot(ledger), beforeConflict)
    if (competingState === 'reserved') {
      assert.equal(ledger.cancel(other).code, 'CANCELLED')
      assert.deepEqual(ledger.reserve(verified([parent, leaf]), actionRef, unit, '60'), { ok: true, code: 'RESERVED', state: 'reserved' })
      assert.deepEqual(ledger.counter(parent.delegation_id), { reserved: '60', committed: '0' })
      assert.deepEqual(ledger.counter(leaf.delegation_id), { reserved: '60', committed: '0' })
    }
  })
}
