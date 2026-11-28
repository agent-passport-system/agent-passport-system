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
  VerifiedAuthorityChain, AuthorityChainVerifier, AuthorityBudgetLedgerOptions,
  AuthorityChainVerificationOptions, AuthorityValidationResult,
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

test('ledger verifier and clock properties cannot replace its private construction context', () => {
  const f = fixture()
  const other = createAuthorityChainVerifier(f.config)
  const store = ledger(f.verifier)
  const runtime = store as unknown as Record<string, unknown>
  runtime.verifier = other
  refused(store, handle(f.records, other), 'AUTHORITY_CONTEXT_MISMATCH')
  for (const property of ['#verifier', 'clockOptions', '#clockOptions', 'now', 'maxVerificationAgeMs']) {
    runtime[property] = property.includes('verifier') ? other : { now: () => END, maxVerificationAgeMs: -1 }
  }
  refused(store, handle(f.records, other), 'AUTHORITY_CONTEXT_MISMATCH')
  assert.equal(store.reserve(handle(f.records, f.verifier), REF, UNIT, '25').code, 'RESERVED')
})

test('legacy schema rejection does not inspect later members of a long chain', t => {
  const f = fixture()
  const later = Array.from({ length: 255 }, () => structuredClone(f.root))
  const originals = new Set<object>(later)
  const ownNames = Object.getOwnPropertyNames
  let reads = 0
  const spy = t.mock.method(Object, 'getOwnPropertyNames', (value: object) => {
    if (originals.has(value)) reads++
    return ownNames(value)
  })
  let invalid: AuthorityValidationResult
  let control: AuthorityValidationResult
  let skippedReads: number
  try {
    invalid = verifyAuthorityDelegationChain([null, ...later], { ...f.config, now: NOW })
    skippedReads = reads
    // Positive control: the same instrumentation observes member 1 when member 0 passes schema.
    control = verifyAuthorityDelegationChain([f.root, later[0]], { ...f.config, now: NOW })
  } finally { spy.mock.restore() }
  assert.deepEqual(invalid, {
    state: 'invalid', valid: false,
    failures: [{ code: 'SCHEMA_INVALID', message: 'delegation must be an exact closed v1 object', index: 0 }],
  })
  assert.equal(skippedReads, 0)
  assert.ok(reads > 0)
  assert.equal(control.failures[0]?.code, 'CHAIN_DUPLICATE_ID')
})

for (const boundary of ['root-start', 'root-end', 'child-start', 'child-end', 'completion'] as const) {
  for (const fault of ['throws', 'noncanonical', 'rollback'] as const) {
    test(`verification clock ${fault} at ${boundary} refuses without a handle`, () => {
      const f = fixture()
      const failAt = ['root-start', 'root-end', 'child-start', 'child-end', 'completion'].indexOf(boundary) + 1
      let calls = 0
      const verifier = createAuthorityChainVerifier({ ...f.config, now: () => {
        const index = calls++
        if (index === failAt) {
          if (fault === 'throws') throw new Error('clock unavailable')
          if (fault === 'noncanonical') return '2026-07-18T22:10:00Z'
          return START
        }
        return new Date(Date.parse(NOW) + index).toISOString()
      } })
      const checked = verifyAuthorityChainForBudget(f.records, verifier)
      assert.deepEqual(checked, {
        ok: false, result: { state: 'invalid', valid: false, failures: [{
          code: 'NONCANONICAL_VALUE',
          message: 'verification clock must be canonical UTC milliseconds and nondecreasing',
        }] },
      })
      assert.equal('chain' in checked, false)
      assert.equal(calls, 6)
    })
  }
}

test('validity ending during verification cannot authorize a reservation', () => {
  const f = fixture()
  const validUntil = '2026-07-18T22:10:00.003Z'
  const child = f.signedChild(body => { body.authority.time.not_after = validUntil })
  let calls = 0
  const verifier = createAuthorityChainVerifier({ ...f.config, now: () => new Date(Date.parse(NOW) + calls++).toISOString() })
  const checked = verifyAuthorityChainForBudget([f.root, child], verifier)
  assert.equal(calls, 6)
  if (checked.ok) {
    assert.equal(checked.chain.context.validUntil, validUntil)
    assert.ok(checked.chain.context.verifiedAt >= validUntil)
    refused(ledger(verifier, () => checked.chain.context.verifiedAt), checked.chain, 'AUTHORITY_STALE')
  } else {
    assert.equal('chain' in checked, false)
  }
})

for (const fallback of [false, true]) {
  test(`selection without spend does not authorize a chain that expired during verification (fallback ${fallback})`, () => {
    const f = fixture()
    const child = f.signedChild(body => { body.authority.time.not_after = '2026-07-18T22:10:00.003Z' })
    let calls = 0
    const verifier = createAuthorityChainVerifier({ ...f.config, now: () => new Date(Date.parse(NOW) + calls++).toISOString() })
    const input = { held: [{ chain_id: 'one', chain: [f.root, child] }], requiredGrants: ['commerce:checkout'], verifier }
    const result = fallback ? selectWithFallback({ ...input, preferred_chain_id: 'one', fallback: null }) : selectChainForAction(input)
    assert.equal(result.selected, false)
    assert.equal(result.code, 'selection_undecided')
    assert.deepEqual(result.evaluations.map(e => [e.outcome, e.code]), [['undecided', 'AUTHORITY_STALE']])
  })

  test(`selection without spend authorizes a chain valid at verification completion (fallback ${fallback})`, () => {
    const f = fixture()
    const verifier = createAuthorityChainVerifier(f.config)
    const input = { held: [{ chain_id: 'one', chain: f.records }], requiredGrants: ['commerce:checkout'], verifier }
    const result = fallback ? selectWithFallback({ ...input, preferred_chain_id: 'one', fallback: null }) : selectChainForAction(input)
    assert.equal(result.selected, true)
    assert.deepEqual(result.evaluations.map(e => e.code), ['scope_covered'])
  })
}

for (const maxVerificationAgeMs of [-1, NaN, Infinity]) {
  test(`invalid maximum verification age ${maxVerificationAgeMs} refuses without mutation`, () => {
    const f = fixture()
    const store = new InMemoryAuthorityBudgetLedger(f.verifier, { now: () => NOW, maxVerificationAgeMs })
    refused(store, handle(f.records, f.verifier), 'AUTHORITY_STALE')
  })
}

test('all caller configuration and ledger option fields are captured at construction', () => {
  const f = fixture()
  const calls = { now: 0, keys: 0, trust: 0, revocation: 0, ledger: 0, replacements: 0 }
  const config = {
    policyId: f.config.policyId, revocationSourceId: f.config.revocationSourceId,
    now: () => { calls.now++; return NOW },
    resolveVerificationKey: (...args) => { calls.keys++; return f.config.resolveVerificationKey(...args) },
    trustRoot: root => { calls.trust++; return f.config.trustRoot(root) },
    resolveRevocation: record => { calls.revocation++; return f.config.resolveRevocation(record) },
  } satisfies AuthorityVerifierConfig
  const options = {
    now: () => { calls.ledger++; return NOW }, maxVerificationAgeMs: 0,
  } satisfies AuthorityBudgetLedgerOptions
  const verifier = createAuthorityChainVerifier(config)
  const store = new InMemoryAuthorityBudgetLedger(verifier, options)
  config.policyId = 'changed-policy'
  config.revocationSourceId = 'changed-source'
  config.now = () => { calls.replacements++; return END }
  config.resolveVerificationKey = () => { calls.replacements++; return null }
  config.trustRoot = () => { calls.replacements++; return false }
  config.resolveRevocation = () => { calls.replacements++; return 'revoked' }
  options.now = () => { calls.replacements++; return END }
  options.maxVerificationAgeMs = -1
  const chain = handle(f.records, verifier)
  assert.equal(chain.context.policyId, 'test-policy')
  assert.equal(chain.context.revocationSourceId, 'test-source')
  assert.equal(store.reserve(chain, REF, UNIT, '25').code, 'RESERVED')
  assert.deepEqual(calls, { now: 6, keys: 2, trust: 1, revocation: 2, ledger: 1, replacements: 0 })
})

test('authorized fallback reserves the exact retained handles without re-verification', () => {
  const f = fixture()
  const limited = f.signedChild(body => { body.authority.spend = { mode: 'bounded', unit: UNIT, per_action: '10', cumulative: '100' } })
  const calls = { keys: 0, trust: 0, revocation: 0, clock: 0, ledger: 0 }
  const verifier = createAuthorityChainVerifier({
    ...f.config,
    now: () => { calls.clock++; return NOW },
    resolveVerificationKey: (...args) => { calls.keys++; return f.config.resolveVerificationKey(...args) },
    trustRoot: root => { calls.trust++; return f.config.trustRoot(root) },
    resolveRevocation: record => { calls.revocation++; return f.config.resolveRevocation(record) },
  })
  const retained: VerifiedAuthorityChain[] = []
  const reserved: VerifiedAuthorityChain[] = []
  class RecordingLedger extends InMemoryAuthorityBudgetLedger {
    override reserve(chain: VerifiedAuthorityChain, ref: string, unit: string, amount: string) {
      reserved.push(chain)
      assert.equal(chain, retained[retained.length - 1])
      return super.reserve(chain, ref, unit, amount)
    }
  }
  const store = new RecordingLedger(verifier, { now: () => { calls.ledger++; return NOW } })
  const result = selectWithFallback({
    held: [{ chain_id: 'preferred', chain: [f.root, limited] }, { chain_id: 'fallback', chain: f.records }],
    preferred_chain_id: 'preferred', fallback: { authorization_ref: 'caller-approved-switch' },
    requiredGrants: ['commerce:checkout'], verifier,
    requiredSpend: { unit: UNIT, amount: '25', action_ref: REF },
    reserveBudget: { reserve(chain, ref, unit, amount) {
      retained.push(chain)
      return store.reserve(chain, ref, unit, amount)
    } },
  })
  assert.ok(result.selected)
  assert.equal(result.chain_id, 'fallback')
  assert.equal(result.switched_from, 'preferred')
  assert.equal(result.fallback_ref, 'caller-approved-switch')
  assert.equal(result.fallback_considered, true)
  assert.deepEqual(result.evaluations.map(item => item.code), ['PER_ACTION_EXCEEDED', 'RESERVED'])
  assert.equal(retained.length, 2)
  assert.equal(reserved[0], retained[0])
  assert.equal(reserved[1], retained[1])
  assert.notEqual(retained[0], retained[1])
  assert.deepEqual(retained[1].records, f.records)
  assert.deepEqual(store.counter(limited.delegation_id), { reserved: '0', committed: '0' })
  for (const record of f.records) assert.deepEqual(store.counter(record.delegation_id), { reserved: '25', committed: '0' })
  assert.deepEqual(calls, { keys: 4, trust: 2, revocation: 4, clock: 12, ledger: 2 })
})

// Literal outputs captured from origin/main at df780cec7bb0efa6de1b07640194a83b2910b04a.
// The baseline verifier was executed from a temporary git archive, without network access.
// Keep these expectations independent of both current verification entry points.
function legacyCorpus(f: ReturnType<typeof fixture>) {
  const cases: {
    name: string
    records: readonly unknown[]
    options?: Partial<AuthorityChainVerificationOptions>
    expected: AuthorityValidationResult
  }[] = [
    {
      name: 'success',
      records: f.records,
      expected: {
        "state": "valid",
        "valid": true,
        "failures": []
      },
    },
    {
      name: 'empty-container',
      records: [],
      expected: {
        "state": "invalid",
        "valid": false,
        "failures": [
          {
            "code": "SCHEMA_INVALID",
            "message": "chain must be a container of at least one record"
          }
        ]
      },
    },
    {
      name: 'chain-ceiling',
      records: Array(257).fill(f.root),
      expected: {
        "state": "indeterminate",
        "valid": false,
        "failures": [
          {
            "code": "RESOURCE_LIMIT",
            "message": "chain exceeds this implementation's 256-record ceiling"
          }
        ]
      },
    },
    {
      name: 'noncanonical-clock',
      records: f.records,
      options: { now: '2026-07-18T22:10:00Z' },
      expected: {
        "state": "invalid",
        "valid": false,
        "failures": [
          {
            "code": "NONCANONICAL_VALUE",
            "message": "verification clock must be canonical UTC milliseconds"
          }
        ]
      },
    },
    {
      name: 'phase1-schema',
      records: [null],
      expected: {
        "state": "invalid",
        "valid": false,
        "failures": [
          {
            "code": "SCHEMA_INVALID",
            "message": "delegation must be an exact closed v1 object",
            "index": 0
          }
        ]
      },
    },
    {
      name: 'phase1-version',
      records: [{ ...f.root, version: '2.0' }],
      expected: {
        "state": "unsupported",
        "valid": false,
        "failures": [
          {
            "code": "UNSUPPORTED_VERSION",
            "message": "unsupported authority-delegation version",
            "index": 0
          }
        ]
      },
    },
    {
      name: 'phase1-profile',
      records: [f.root, f.signedChild(body => { (body.authority.scope as { profile: string }).profile = 'unknown' })],
      expected: {
        "state": "unsupported",
        "valid": false,
        "failures": [
          {
            "code": "UNSUPPORTED_PROFILE",
            "message": "unsupported scope profile",
            "index": 1
          }
        ]
      },
    },
    {
      name: 'phase2-id',
      records: [{ ...f.root, nonce: '3'.repeat(32) }, f.records[1]],
      expected: {
        "state": "invalid",
        "valid": false,
        "failures": [
          {
            "code": "ID_MISMATCH",
            "index": 0,
            "message": "delegation content address does not match body"
          }
        ]
      },
    },
    {
      name: 'phase3-key',
      records: f.records,
      options: { resolveVerificationKey: () => null },
      expected: {
        "state": "indeterminate",
        "valid": false,
        "failures": [
          {
            "code": "KEY_RESOLUTION_FAILED",
            "index": 0,
            "message": "issuer verification key could not be resolved"
          }
        ]
      },
    },
    {
      name: 'phase3-key-scheme',
      records: f.records,
      options: { resolveVerificationKey: () => ({ outcome: 'unsupported_scheme' }) },
      expected: {
        "state": "unsupported",
        "valid": false,
        "failures": [
          {
            "code": "KEY_SCHEME_UNSUPPORTED",
            "index": 0,
            "message": "identifier scheme is not supported by the resolver"
          }
        ]
      },
    },
    {
      name: 'phase3-signature',
      records: [f.root, { ...f.records[1], signature: '0'.repeat(128) }],
      expected: {
        "state": "invalid",
        "valid": false,
        "failures": [
          {
            "code": "SIGNATURE_INVALID",
            "index": 1,
            "message": "Ed25519 signature is invalid"
          }
        ]
      },
    },
    {
      name: 'phase4-duplicate',
      records: [f.root, f.root],
      expected: {
        "state": "invalid",
        "valid": false,
        "failures": [
          {
            "code": "CHAIN_DUPLICATE_ID",
            "index": 1,
            "message": "delegation ID repeats in chain"
          }
        ]
      },
    },
    {
      name: 'phase5-trust',
      records: f.records,
      options: { trustRoot: () => false },
      expected: {
        "state": "invalid",
        "valid": false,
        "failures": [
          {
            "code": "ROOT_UNTRUSTED",
            "index": 0,
            "message": "root is not accepted by verifier trust policy"
          }
        ]
      },
    },
    {
      name: 'phase5-trust-unavailable',
      records: f.records,
      options: { trustRoot: () => { throw new Error('unavailable') } },
      expected: {
        "state": "indeterminate",
        "valid": false,
        "failures": [
          {
            "code": "ROOT_UNTRUSTED",
            "index": 0,
            "message": "root trust policy could not decide"
          }
        ]
      },
    },
    {
      name: 'phase6-parent',
      records: [f.root, f.signedChild(body => { body.parent_delegation_id = 'sha256:' + '0'.repeat(64) })],
      expected: {
        "state": "invalid",
        "valid": false,
        "failures": [
          {
            "code": "PARENT_MISMATCH",
            "index": 1,
            "message": "child does not name immediate parent content address"
          }
        ]
      },
    },
    {
      name: 'phase7-continuity',
      records: [f.root, f.signedChild(body => { body.issuer = 'did:example:other' })],
      expected: {
        "state": "invalid",
        "valid": false,
        "failures": [
          {
            "code": "CHAIN_CONTINUITY",
            "index": 1,
            "message": "child issuer is not parent subject"
          }
        ]
      },
    },
    {
      name: 'phase8-issuance',
      records: [f.root, f.signedChild(body => { body.issued_at = END })],
      expected: {
        "state": "invalid",
        "valid": false,
        "failures": [
          {
            "code": "ISSUED_AT_OUTSIDE_PARENT",
            "index": 1,
            "message": "child was issued outside parent validity window"
          }
        ]
      },
    },
    {
      name: 'phase9-attenuation',
      records: [f.root, f.signedChild(body => { body.authority.scope.grants = ['*'] })],
      expected: {
        "state": "invalid",
        "valid": false,
        "failures": [
          {
            "code": "SCOPE_WIDENING",
            "facet": "scope",
            "message": "child scope is not covered by parent scope",
            "index": 1
          }
        ]
      },
    },
    {
      name: 'phase10-not-yet-valid',
      records: f.records,
      options: { now: '2026-07-18T21:59:59.999Z' },
      expected: {
        "state": "invalid",
        "valid": false,
        "failures": [
          {
            "code": "NOT_YET_VALID",
            "index": 0,
            "message": "delegation is not yet valid"
          }
        ]
      },
    },
    {
      name: 'phase10-expired',
      records: f.records,
      options: { now: END },
      expected: {
        "state": "invalid",
        "valid": false,
        "failures": [
          {
            "code": "EXPIRED",
            "index": 0,
            "message": "delegation has expired"
          }
        ]
      },
    },
    {
      name: 'phase11-revoked',
      records: f.records,
      options: { resolveRevocation: () => 'revoked' },
      expected: {
        "state": "invalid",
        "valid": false,
        "failures": [
          {
            "code": "REVOKED",
            "index": 0,
            "message": "delegation is revoked"
          }
        ]
      },
    },
    {
      name: 'phase11-unknown',
      records: f.records,
      options: { resolveRevocation: () => 'unknown' },
      expected: {
        "state": "indeterminate",
        "valid": false,
        "failures": [
          {
            "code": "REVOCATION_UNKNOWN",
            "index": 0,
            "message": "revocation status is unknown"
          }
        ]
      },
    },
    {
      name: 'phase2-before-phase3',
      records: [{ ...f.root, nonce: '3'.repeat(32) }, { ...f.records[1], signature: '0'.repeat(128) }],
      expected: {
        "state": "invalid",
        "valid": false,
        "failures": [
          {
            "code": "ID_MISMATCH",
            "index": 0,
            "message": "delegation content address does not match body"
          }
        ]
      },
    },
  ]
  return cases
}
const legacyFixture = fixture()
for (const entry of legacyCorpus(legacyFixture)) {
  test(`pinned origin/main legacy output: ${entry.name}`, () => {
    assert.deepEqual(verifyAuthorityDelegationChain(entry.records, { ...legacyFixture.config, now: NOW, ...entry.options }), entry.expected)
  })
}

for (const property of ['code', 'ok'] as const) {
  test(`a custom reserver result whose ${property} getter throws leaves selection undecided`, () => {
    const f = fixture()
    const verifier = createAuthorityChainVerifier(f.config)
    const reads: string[] = []
    const value = {
      get code(): string { reads.push('code'); if (property === 'code') throw new Error('code read'); return 'RESERVED' },
      get ok(): boolean { reads.push('ok'); if (property === 'ok') throw new Error('ok read'); return true },
    }
    const result = selectChainForAction({
      held: [{ chain_id: 'one', chain: f.records }], requiredGrants: ['commerce:checkout'], verifier,
      requiredSpend: { unit: UNIT, amount: '25', action_ref: REF },
      reserveBudget: { reserve: () => value as never },
    })
    // The getter that throws was reached, so the guard around it is what is tested.
    assert.ok(reads.includes(property))
    // Unavailable, not a refusal: the reserver may have changed its own state first.
    assert.equal(result.selected, false)
    assert.equal(result.code, 'selection_undecided')
    assert.deepEqual(result.evaluations.map(e => [e.outcome, e.code]), [['undecided', 'spend_ledger_unavailable']])
  })
}
