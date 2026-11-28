// Copyright (c) 2026 Tymofii Pidlisnyi
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, rmSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { spawnSync } from 'node:child_process'
import { generateKeyPair } from '../../src/crypto/keys.js'
import {
  createAuthorityChainVerifier, verifyAuthorityChainForBudget, consumeVerifiedAuthorityChain,
  verifyAuthorityDelegationChain, InMemoryAuthorityBudgetLedger, issueAuthorityDelegation,
  computeAuthorityDelegationId, signAuthorityDelegation, selectChainForAction, selectWithFallback,
} from '../../src/index.js'
import type {
  AuthorityDelegationBodyV1, AuthorityDelegationV1, AuthorityVerifierConfig,
  VerifiedAuthorityChain, AuthorityChainVerifier,
} from '../../src/index.js'

const START = '2026-07-18T22:00:00.000Z'
const NOW = '2026-07-18T22:10:00.000Z'
const END = '2026-07-18T23:00:00.000Z'
const UNIT = 'iso4217:USD:minor'
const REF = 'a'.repeat(64)

function fixture(overrides: Partial<AuthorityVerifierConfig> = {}) {
  const rootKey = generateKeyPair()
  const childKey = generateKeyPair()
  const body: AuthorityDelegationBodyV1 = {
    record_type: 'aps:authority-delegation:v1', version: '1.0', parent_delegation_id: null,
    issuer: 'did:example:root', subject: 'did:example:agent', verification_method: 'did:example:root#key',
    issued_at: START, nonce: '1'.repeat(32),
    authority: {
      scope: { profile: 'aps-hierarchical-v1', grants: ['commerce:*'] },
      spend: { mode: 'bounded', unit: UNIT, per_action: '100', cumulative: '100' },
      depth: { remaining: 2 }, time: { not_before: START, not_after: END },
      reputation: { profile: 'aps-score-0-100-v1', ceiling: 100 },
      values: { profile: 'aps-values-identifiers-v1', required: [] },
      reversibility: { profile: 'aps-tci-v1', ceiling: 'irreversible' },
    },
  }
  const root = issueAuthorityDelegation(body, rootKey.privateKey)
  const childBody: AuthorityDelegationBodyV1 = {
    ...structuredClone(body), parent_delegation_id: root.delegation_id,
    issuer: root.subject, subject: 'did:example:leaf', verification_method: `${root.subject}#key`, nonce: '2'.repeat(32),
    authority: { ...structuredClone(body.authority), depth: { remaining: 1 } },
  }
  function signedChild(edit: (body: AuthorityDelegationBodyV1) => void = () => {}): AuthorityDelegationV1 {
    const copy = structuredClone(childBody)
    edit(copy)
    const unsigned = { ...copy, delegation_id: computeAuthorityDelegationId(copy) }
    return { ...unsigned, signature: signAuthorityDelegation(unsigned, childKey.privateKey) }
  }
  const config: AuthorityVerifierConfig = {
    policyId: 'test-policy', revocationSourceId: 'test-source', now: () => NOW,
    resolveVerificationKey: (_issuer, method) => method === root.verification_method ? rootKey.publicKey : childKey.publicKey,
    trustRoot: candidate => candidate.delegation_id === root.delegation_id,
    resolveRevocation: () => 'active', ...overrides,
  }
  const verifier = createAuthorityChainVerifier(config)
  const records = [root, signedChild()]
  return { root, records, verifier, config, signedChild }
}

function handle(records: readonly unknown[], verifier: AuthorityChainVerifier): VerifiedAuthorityChain {
  const checked = verifyAuthorityChainForBudget(records, verifier)
  assert.ok(checked.ok, JSON.stringify(checked.result))
  return checked.chain
}
function ledger(verifier: AuthorityChainVerifier, now = () => NOW) {
  return new InMemoryAuthorityBudgetLedger(verifier, { now })
}
function state(store: InMemoryAuthorityBudgetLedger) {
  return structuredClone({ counters: store['counters'], reservations: store['reservations'] })
}
function refused(store: InMemoryAuthorityBudgetLedger, candidate: unknown, code = 'AUTHORITY_UNVERIFIED') {
  const before = state(store)
  assert.deepEqual(store.reserve(candidate as VerifiedAuthorityChain, REF, UNIT, '25'), { ok: false, code })
  assert.deepEqual(state(store), before)
}

test('verified control charges every bounded member and records context', () => {
  const f = fixture()
  const chain = handle(f.records, f.verifier)
  const store = ledger(f.verifier)
  assert.equal(store.reserve(chain, REF, UNIT, '25').code, 'RESERVED')
  for (const record of f.records) assert.deepEqual(store.counter(record.delegation_id), { reserved: '25', committed: '0' })
  assert.deepEqual(chain.context, {
    policyId: 'test-policy', revocationSourceId: 'test-source', evaluatedAt: NOW, verifiedAt: NOW,
    validFrom: START, validUntil: END,
    revocationCheck: { startedAt: NOW, completedAt: NOW, sourceAsOf: null, sourceRevision: null },
  })
})

for (const fault of ['signature', 'trust', 'attenuation', 'expiry', 'revoked', 'unknown', 'profile'] as const) {
  test(`unsuccessful ${fault} verification returns no handle and preserves result-only output`, () => {
    const f = fixture()
    let records = f.records
    const config = { ...f.config }
    if (fault === 'signature') records = [f.root, { ...records[1], signature: '0'.repeat(128) }]
    if (fault === 'trust') config.trustRoot = () => false
    if (fault === 'attenuation') records = [f.root, f.signedChild(body => { body.authority.scope.grants = ['*'] })]
    if (fault === 'expiry') config.now = () => END
    if (fault === 'revoked') config.resolveRevocation = d => d.delegation_id === f.root.delegation_id ? 'revoked' : 'active'
    if (fault === 'unknown') config.resolveRevocation = () => 'unknown'
    if (fault === 'profile') records = [f.root, f.signedChild(body => { (body.authority.scope as { profile: string }).profile = 'other-profile' })]
    const checked = verifyAuthorityChainForBudget(records, createAuthorityChainVerifier(config))
    const expected = { signature: 'SIGNATURE_INVALID', trust: 'ROOT_UNTRUSTED', attenuation: 'SCOPE_WIDENING', expiry: 'EXPIRED', revoked: 'REVOKED', unknown: 'REVOCATION_UNKNOWN', profile: 'UNSUPPORTED_PROFILE' }
    assert.equal(checked.result.failures[0]?.code, expected[fault])
    assert.equal(checked.ok, false)
    assert.equal('chain' in checked, false)
    assert.deepEqual(checked.result, verifyAuthorityDelegationChain(records, { ...config, now: config.now() }))
  })
}

test('runtime membership precedes every candidate property read', () => {
  const f = fixture()
  const store = ledger(f.verifier)
  let reads = 0
  const candidate = Object.defineProperty({}, 'records', { get() { reads++; throw new Error('unexpected read') } })
  refused(store, candidate)
  const proxy = Proxy.revocable({}, { get() { reads++; throw new Error('unexpected read') } })
  proxy.revoke()
  refused(store, proxy.proxy)
  assert.equal(reads, 0)
  for (const value of [null, undefined, false, 1, 'chain', [], () => {}]) refused(store, value)
})

test('runtime membership is required for newly constructed objects', () => {
  const f = fixture()
  const chain = handle(f.records, f.verifier)
  const store = ledger(f.verifier)
  for (const candidate of [
    Object.freeze({ records: chain.records, context: chain.context }), Object.create(chain),
    Object.create(Object.getPrototypeOf(chain)), {} as VerifiedAuthorityChain,
  ]) refused(store, candidate)
})

test('JSON transport requires local verification of the transported records', () => {
  const f = fixture()
  const chain = handle(f.records, f.verifier)
  const decoded = JSON.parse(JSON.stringify(chain)) as VerifiedAuthorityChain
  const store = ledger(f.verifier)
  refused(store, decoded)
  assert.equal(store.reserve(handle(decoded.records, f.verifier), REF, UNIT, '25').code, 'RESERVED')
})

test('copied and wrapped objects require prior verification at runtime', () => {
  const f = fixture()
  const chain = handle(f.records, f.verifier)
  const store = ledger(f.verifier)
  for (const candidate of [structuredClone(chain), { ...chain }, new Proxy(chain, {})]) refused(store, candidate)
})

test('original container edits leave the registered snapshot unchanged', () => {
  for (const edit of [
    (a: AuthorityDelegationV1[]) => { a[0] = a[1] },
    (a: AuthorityDelegationV1[]) => { a.reverse() },
    (a: AuthorityDelegationV1[]) => { a.push(a[0]) },
    (a: AuthorityDelegationV1[]) => { a.pop() },
  ]) {
    const f = fixture()
    const chain = handle(f.records, f.verifier)
    const before = structuredClone(chain.records)
    edit(f.records)
    assert.deepEqual(chain.records, before)
    assert.equal(ledger(f.verifier).reserve(chain, REF, UNIT, '25').code, 'RESERVED')
  }
})

test('nested input edits leave registered authority and counters unchanged', () => {
  const f = fixture()
  const chain = handle(f.records, f.verifier)
  const before = structuredClone(chain.records)
  f.root.authority.spend = { mode: 'bounded', unit: UNIT, per_action: '0', cumulative: '0' }
  f.records[1].authority.scope.grants.push('other:*')
  f.root.delegation_id = 'changed'
  f.root.authority.time.not_after = START
  assert.deepEqual(chain.records, before)
  const store = ledger(f.verifier)
  assert.equal(store.reserve(chain, REF, UNIT, '25').code, 'RESERVED')
  assert.deepEqual(store.counter(before[0].delegation_id), { reserved: '25', committed: '0' })
})

test('all exposed verification data is deeply frozen', () => {
  const f = fixture()
  const checked = verifyAuthorityChainForBudget(f.records, f.verifier)
  assert.ok(checked.ok)
  const pending: unknown[] = [checked]
  while (pending.length) {
    const item = pending.pop()
    if (item && typeof item === 'object') {
      assert.ok(Object.isFrozen(item))
      pending.push(...Object.values(item))
    }
  }
})

test('callback writes stay isolated from captured records', () => {
  const f = fixture()
  const before = structuredClone(f.records)
  const verifier = createAuthorityChainVerifier({
    ...f.config,
    trustRoot: copy => { copy.authority.scope.grants.length = 0; f.root.authority.spend = { mode: 'unbounded' }; return true },
    resolveRevocation: copy => { copy.delegation_id = 'changed'; f.records.length = 0; return 'active' },
  })
  const chain = handle(f.records, verifier)
  assert.deepEqual(chain.records, before)
  assert.equal(ledger(verifier).reserve(chain, REF, UNIT, '25').code, 'RESERVED')
})

test('verifier identity governs context matching even with equal metadata', () => {
  const f = fixture()
  const chain = handle(f.records, f.verifier)
  refused(ledger(createAuthorityChainVerifier(f.config)), chain, 'AUTHORITY_CONTEXT_MISMATCH')
})

test('separate module evaluations require local verification', async () => {
  const base = fileURLToPath(new URL('../../src/v2/', import.meta.url))
  const target = mkdtempSync(base + '.verified-chain-')
  try {
    cpSync(new URL('../../src/v2/authority-delegation/', import.meta.url), target, { recursive: true })
    const other = await import(pathToFileURL(target + '/index.ts').href) as typeof import('../../src/v2/authority-delegation/index.js')
    const f = fixture()
    const chain = handle(f.records, f.verifier)
    const otherVerifier = other.createAuthorityChainVerifier(f.config)
    const otherLedger = new other.InMemoryAuthorityBudgetLedger(otherVerifier, { now: () => NOW })
    refused(otherLedger, chain)
    const local = other.verifyAuthorityChainForBudget(chain.records, otherVerifier)
    assert.ok(local.ok)
    assert.equal(otherLedger.reserve(local.chain, REF, UNIT, '25').code, 'RESERVED')
  } finally { rmSync(target, { recursive: true, force: true }) }
})

test('validity intersection and clock boundaries precede idempotency', () => {
  const f = fixture({ now: () => START })
  const child = f.signedChild(body => { body.authority.time.not_after = '2026-07-18T22:50:00.000Z' })
  const chain = handle([f.root, child], f.verifier)
  let at = START
  const store = ledger(f.verifier, () => at)
  assert.equal(chain.context.validFrom, START)
  assert.equal(chain.context.validUntil, child.authority.time.not_after)
  assert.equal(store.reserve(chain, REF, UNIT, '25').code, 'RESERVED')
  for (const time of [child.authority.time.not_after, END, 'bad-clock', '2026-07-18T21:59:59.999Z']) {
    at = time
    refused(store, chain, 'AUTHORITY_STALE')
  }
  refused(ledger(f.verifier, () => { throw new Error('clock unavailable') }), chain, 'AUTHORITY_STALE')
  const later = fixture()
  refused(ledger(later.verifier, () => START), handle(later.records, later.verifier), 'AUTHORITY_STALE')
})

test('configured verification age is enforced without claiming source freshness', () => {
  const f = fixture()
  const chain = handle(f.records, f.verifier)
  let at = '2026-07-18T22:10:01.000Z'
  const store = new InMemoryAuthorityBudgetLedger(f.verifier, { now: () => at, maxVerificationAgeMs: 1000 })
  assert.equal(store.reserve(chain, REF, UNIT, '25').code, 'RESERVED')
  at = '2026-07-18T22:10:01.001Z'
  refused(store, chain, 'AUTHORITY_STALE')
})

test('prior verification checks precede an existing reservation footprint', () => {
  const f = fixture()
  const chain = handle(f.records, f.verifier)
  const store = ledger(f.verifier)
  assert.equal(store.reserve(chain, REF, UNIT, '25').code, 'RESERVED')
  refused(store, { ...chain })
  refused(store, f.records)
  assert.equal(store.reserve(chain, REF, UNIT, '25').code, 'IDEMPOTENT')
})

test('custom reservers can consume frozen registered records without issuing handles', () => {
  const f = fixture()
  const chain = handle(f.records, f.verifier)
  const read = consumeVerifiedAuthorityChain(chain, f.verifier, { now: () => NOW })
  assert.ok(read.ok)
  assert.equal(read.records, chain.records)
  assert.ok(Object.isFrozen(read))
  refused(ledger(f.verifier), read)
})

for (const fallback of [false, true]) {
  test(`selection carries one verified handle into reservation (fallback ${fallback})`, () => {
    const f = fixture()
    let calls = 0
    const verifier = createAuthorityChainVerifier({ ...f.config, resolveRevocation: () => { calls++; return 'active' } })
    const store = ledger(verifier)
    let received: VerifiedAuthorityChain | undefined
    const input = {
      held: [{ chain_id: 'one', chain: f.records }], requiredGrants: ['commerce:checkout'], verifier,
      requiredSpend: { unit: UNIT, amount: '25', action_ref: REF },
      reserveBudget: { reserve(chain: VerifiedAuthorityChain, ref: string, unit: string, amount: string) {
        received = chain
        assert.deepEqual(chain.records, f.records)
        return store.reserve(chain, ref, unit, amount)
      } },
    }
    const result = fallback ? selectWithFallback({ ...input, preferred_chain_id: 'one', fallback: null }) : selectChainForAction(input)
    assert.equal(result.selected, true)
    assert.equal(calls, 2)
    assert.ok(received)
  })
}

test('TypeScript enforces handle and nested readonly boundaries', () => {
  const tsc = fileURLToPath(new URL('../../node_modules/typescript/bin/tsc', import.meta.url))
  const input = fileURLToPath(new URL('../fixtures/tsconfig.verified-chain.json', import.meta.url))
  const run = spawnSync(process.execPath, [tsc, '-p', input], { encoding: 'utf8' })
  assert.equal(run.status, 0, run.stdout + run.stderr)
})

test('configuration is captured once and clocks are read only after identity checks', () => {
  const f = fixture()
  let calls = 0
  const config = { ...f.config }
  const verifier = createAuthorityChainVerifier(config)
  config.trustRoot = () => false
  config.policyId = 'changed'
  const chain = handle(f.records, verifier)
  assert.equal(chain.context.policyId, f.config.policyId)
  const store = ledger(verifier, () => { calls++; return NOW })
  refused(store, {})
  const other = createAuthorityChainVerifier(f.config)
  refused(store, handle(f.records, other), 'AUTHORITY_CONTEXT_MISMATCH')
  assert.equal(calls, 0)
  assert.equal(store.reserve(chain, REF, UNIT, '25').code, 'RESERVED')
  assert.equal(calls, 1)
})

test('verification query timestamps record observed intervals only', () => {
  let tick = 0
  const f = fixture({ now: () => new Date(Date.parse(NOW) + tick++).toISOString() })
  const chain = handle(f.records, f.verifier)
  assert.equal(chain.context.evaluatedAt, NOW)
  assert.equal(chain.context.revocationCheck.startedAt, '2026-07-18T22:10:00.001Z')
  assert.equal(chain.context.revocationCheck.completedAt, '2026-07-18T22:10:00.004Z')
  assert.equal(chain.context.verifiedAt, '2026-07-18T22:10:00.005Z')
  assert.equal(chain.context.revocationCheck.sourceAsOf, null)
  assert.equal(chain.context.revocationCheck.sourceRevision, null)
})

test('invalid verification clocks and unknown verifier identities return no handle', () => {
  const f = fixture()
  for (const verifier of [
    {} as AuthorityChainVerifier,
    createAuthorityChainVerifier({ ...f.config, now: () => 'invalid' }),
    createAuthorityChainVerifier({ ...f.config, now: () => { throw new Error('clock unavailable') } }),
  ]) {
    const checked = verifyAuthorityChainForBudget(f.records, verifier)
    assert.equal(checked.ok, false)
    assert.equal('chain' in checked, false)
  }
})

test('selection context refusal is undecided and retains the selected chain', () => {
  const f = fixture()
  const other = createAuthorityChainVerifier(f.config)
  const result = selectChainForAction({
    held: [{ chain_id: 'first', chain: f.records }, { chain_id: 'second', chain: f.records }],
    requiredGrants: ['commerce:checkout'], verifier: f.verifier,
    requiredSpend: { unit: UNIT, amount: '25', action_ref: REF }, reserveBudget: ledger(other),
  })
  assert.equal(result.selected, false)
  assert.equal(!result.selected && result.code, 'selection_undecided')
  assert.equal(result.evaluations.length, 1)
  assert.equal(result.evaluations[0].code, 'AUTHORITY_CONTEXT_MISMATCH')
})
