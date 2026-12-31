// Copyright (c) 2026 Tymofii Pidlisnyi
// SPDX-License-Identifier: Apache-2.0
//
// Every per-record check in the chain verifier, with one fault placed at each position of a
// five-record chain. A chain of two records cannot tell a verifier that checks every record
// from one that stops after the first step, looks only at the last one, or compares every
// grant with the root. Position 2 and 3 are the ones only a longer chain can reach.
// Prompted by cosai-oasis/ws4-secure-design-agentic-systems#410.

import test from 'node:test'
import assert from 'node:assert/strict'
import { publicKeyFromPrivate } from '../../src/crypto/keys.js'
import {
  AUTHORITY_DELEGATION_RECORD_TYPE,
  AUTHORITY_DELEGATION_VERSION,
  REPUTATION_PROFILE_V1,
  REVERSIBILITY_PROFILE_V1,
  SCOPE_PROFILE_V1,
  VALUES_PROFILE_V1,
  computeAuthorityDelegationId,
  signAuthorityDelegation,
  verifyAuthorityDelegationChain,
} from '../../src/v2/authority-delegation/index.js'
import type {
  AuthorityDelegationBodyV1,
  AuthorityDelegationV1,
  AuthorityVectorV1,
} from '../../src/v2/authority-delegation/index.js'

const LENGTH = 5
const POSITIONS = [1, 2, 3, 4]
const KEYS = [1, 2, 3, 4, 5].map(n => `${n}${n}`.repeat(32))
const party = (i: number) => `did:example:party-${i}`
const method = (i: number) => `${party(i)}#key-1`
const at = (hour: number) => `2026-07-18T${String(hour).padStart(2, '0')}:00:00.000Z`
const NOW = at(12)
const publicKeys = new Map(KEYS.map((key, i) => [method(i), publicKeyFromPrivate(key)]))

type Facets = Partial<AuthorityVectorV1>
type Edit = (body: AuthorityDelegationBodyV1, index: number) => AuthorityDelegationBodyV1

const WIDE: AuthorityVectorV1 = {
  scope: { profile: SCOPE_PROFILE_V1, grants: ['payment:create', 'payment:read'] },
  spend: { mode: 'bounded', unit: 'USD', per_action: '100', cumulative: '1000' },
  depth: { remaining: 20 },
  time: { not_before: at(1), not_after: at(23) },
  reputation: { profile: REPUTATION_PROFILE_V1, ceiling: 100 },
  values: { profile: VALUES_PROFILE_V1, required: [] },
  reversibility: { profile: REVERSIBILITY_PROFILE_V1, ceiling: 'irreversible' },
}

function build(facets: (i: number) => Facets = () => ({}), edit: Edit = body => body): AuthorityDelegationV1[] {
  const chain: AuthorityDelegationV1[] = []
  for (let i = 0; i < LENGTH; i++) {
    const body = edit({
      record_type: AUTHORITY_DELEGATION_RECORD_TYPE,
      version: AUTHORITY_DELEGATION_VERSION,
      parent_delegation_id: i === 0 ? null : chain[i - 1].delegation_id,
      issuer: party(i),
      subject: party(i + 1),
      verification_method: method(i),
      issued_at: at(1),
      nonce: String(i).repeat(32),
      authority: { ...WIDE, depth: { remaining: 20 - i }, ...facets(i) },
    }, i)
    const delegation_id = computeAuthorityDelegationId(body)
    chain.push({ ...body, delegation_id, signature: signAuthorityDelegation({ ...body, delegation_id }, KEYS[i]) })
  }
  return chain
}

function verify(chain: AuthorityDelegationV1[], revocation: (i: number) => string = () => 'active') {
  return verifyAuthorityDelegationChain(chain, {
    now: NOW,
    resolveVerificationKey: (_issuer, name) => publicKeys.get(name) ?? null,
    trustRoot: root => root.delegation_id === chain[0].delegation_id,
    resolveRevocation: record =>
      revocation(chain.findIndex(item => item.delegation_id === record.delegation_id)) as 'active',
  })
}

function assertFault(outcome: ReturnType<typeof verify>, state: string, code: string, index: number) {
  assert.equal(outcome.state, state)
  assert.deepEqual(outcome.failures.map(item => [item.code, item.index]), [[code, index]])
}

/** Narrow from the record after the root up to the fault, then wide again for the rest. */
const regained = (position: number, narrow: Facets) => (i: number): Facets =>
  position === 1 ? (i === 0 ? narrow : {}) : i > 0 && i < position ? narrow : {}

test('control: a five-record chain with nothing wrong is valid', () => {
  assert.deepEqual(verify(build()), { state: 'valid', valid: true, failures: [] })
})

const FACETS: Array<[string, string, Facets]> = [
  ['scope', 'SCOPE_WIDENING', { scope: { profile: SCOPE_PROFILE_V1, grants: ['payment:read'] } }],
  ['spend', 'SPEND_WIDENING', { spend: { mode: 'bounded', unit: 'USD', per_action: '10', cumulative: '100' } }],
  ['time', 'TIME_WIDENING', { time: { not_before: at(1), not_after: at(20) } }],
  ['reputation', 'REPUTATION_WIDENING', { reputation: { profile: REPUTATION_PROFILE_V1, ceiling: 50 } }],
  ['values', 'VALUES_WEAKENING', { values: { profile: VALUES_PROFILE_V1, required: ['F-001'] } }],
  ['reversibility', 'REVERSIBILITY_WIDENING', { reversibility: { profile: REVERSIBILITY_PROFILE_V1, ceiling: 'compensable' } }],
]

for (const [facet, code, narrow] of FACETS) {
  test(`control: ${facet} narrowed after the root and kept narrow is valid`, () => {
    assert.equal(verify(build(i => (i === 0 ? {} : narrow))).state, 'valid')
  })
  for (const position of POSITIONS) {
    test(`${facet} above the record before it at position ${position}`, () => {
      assertFault(verify(build(regained(position, narrow))), 'invalid', code, position)
    })
  }
}

for (const position of POSITIONS) {
  test(`depth not reduced at position ${position}`, () => {
    // At the first position, the depth equals the root's. At later positions, it remains
    // below the root's but equals the preceding grant's.
    const chain = build(i => ({ depth: { remaining: i < position ? 20 - 2 * i : 21 - 2 * position + (position - i) + 1 } }))
    assertFault(verify(chain), 'invalid', 'DEPTH_WIDENING', position)
  })

  test(`unknown field at position ${position}`, () => {
    const chain = build()
    chain[position] = { ...chain[position], extra: true } as AuthorityDelegationV1
    assertFault(verify(chain), 'invalid', 'SCHEMA_INVALID', position)
  })

  test(`identifier that does not match the body at position ${position}`, () => {
    const chain = build()
    const id = chain[position].delegation_id
    chain[position] = { ...chain[position], delegation_id: id.slice(0, -1) + (id.endsWith('0') ? '1' : '0') }
    assertFault(verify(chain), 'invalid', 'ID_MISMATCH', position)
  })

  test(`signature by another key at position ${position}`, () => {
    const chain = build()
    const { signature: _signature, ...unsigned } = chain[position]
    chain[position] = { ...unsigned, signature: signAuthorityDelegation(unsigned, KEYS[position - 1]) }
    assertFault(verify(chain), 'invalid', 'SIGNATURE_INVALID', position)
  })

  test(`repeated record at position ${position}`, () => {
    const chain = build()
    chain[position] = chain[position - 1]
    assertFault(verify(chain), 'invalid', 'CHAIN_DUPLICATE_ID', position)
  })

  test(`wrong parent link at position ${position}`, () => {
    const other = `sha256:${'ab'.repeat(32)}`
    const chain = build(undefined, (body, i) => (i === position ? { ...body, parent_delegation_id: other } : body))
    assertFault(verify(chain), 'invalid', 'PARENT_MISMATCH', position)
  })

  test(`issuer who did not receive the grant at position ${position}`, () => {
    const chain = build(undefined, (body, i) => (i === position ? { ...body, issuer: 'did:example:stranger' } : body))
    assertFault(verify(chain), 'invalid', 'CHAIN_CONTINUITY', position)
  })

  test(`issued before the parent's window at position ${position}`, () => {
    const chain = build(undefined, (body, i) => (i === position ? { ...body, issued_at: at(0) } : body))
    assertFault(verify(chain), 'invalid', 'ISSUED_AT_OUTSIDE_PARENT', position)
  })

  test(`expired from position ${position}`, () => {
    const chain = build(i => (i < position ? {} : { time: { not_before: at(1), not_after: at(12) } }))
    assertFault(verify(chain), 'invalid', 'EXPIRED', position)
  })

  test(`not yet valid from position ${position}`, () => {
    const later = { time: { not_before: at(13), not_after: at(23) } }
    const chain = build(i => (i < position ? {} : later), (body, i) => (i > position ? { ...body, issued_at: at(13) } : body))
    assertFault(verify(chain), 'invalid', 'NOT_YET_VALID', position)
  })

  test(`revoked at position ${position}`, () => {
    assertFault(verify(build(), i => (i === position ? 'revoked' : 'active')), 'invalid', 'REVOKED', position)
  })

  test(`revocation status unknown at position ${position}`, () => {
    assertFault(verify(build(), i => (i === position ? 'unknown' : 'active')), 'indeterminate', 'REVOCATION_UNKNOWN', position)
  })
}
