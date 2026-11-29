// Replay the F8 temporal model's boundary and generated traces from
// formal/lean/TemporalVectors.lean against signed SDK delegation records.
//
// SDK behaviour covers verification, revocation storage, the handle gate and ledger
// operations. Association and dispatch admission are harness rules that the SDK
// does not enforce. Assertions identify which layer is being compared.
//
// Three model abstractions matter here. Verifier identity is represented by two
// verifiers, with the ledger bound to verifier 0. Structural failures compare only
// the invalid state, because the model abstracts their specific code and index.
// Observation times belong to the trace and clock queue, not to a session field.
// Stored revocations name their target, with broken signatures representing records
// that do not verify. Sessions follow chain order and only store events interleave.
//
// This is correspondence over the listed traces, not a refinement proof.

import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { generateKeyPair } from '../../src/crypto/keys.js'
import {
  AUTHORITY_DELEGATION_RECORD_TYPE,
  AUTHORITY_DELEGATION_VERSION,
  InMemoryAuthorityBudgetLedger,
  REPUTATION_PROFILE_V1,
  REVERSIBILITY_PROFILE_V1,
  SCOPE_PROFILE_V1,
  VALUES_PROFILE_V1,
  createAuthorityChainVerifier,
  issueAuthorityDelegation,
  issueSubAuthorityDelegation,
  verifyAuthorityChainForBudget,
} from '../../src/v2/authority-delegation/index.js'
import type {
  AuthorityDelegationBodyV1,
  AuthorityDelegationV1,
  VerifiedAuthorityChain,
} from '../../src/v2/authority-delegation/index.js'
import {
  InMemoryAuthorityRevocationStore,
  createAuthorityRevocationResolver,
  issueAuthorityRevocation,
} from '../../src/v2/authority-revocation/index.js'

interface Member {
  id: number
  parent: number | null
  depth: number
  not_before_ms: number
  not_after_ms: number
  spend: { mode: 'unbounded' } | { mode: 'bounded'; unit: string; per_action: number; cumulative: number }
}
type StoreOp =
  | { kind: 'track'; delegation: number }
  | { kind: 'accept'; delegation: number; revoked_at: number; signed: boolean }
type Begin = { kind: 'begin'; session: number; verifier: number; chain: number[] }
type Observe = { kind: 'observe'; session: number; member: number }
type Op = StoreOp | Begin | Observe
  | { kind: 'complete'; session: number }
  | { kind: 'reserve'; handle: number; verifier: number; ref: number; unit: string; amount: number }
  | { kind: 'dispatch'; ref: number; session: number }
  | { kind: 'commit' | 'cancel'; ref: number }
type Outcome = { state: 'valid' } | { state: 'invalid' | 'indeterminate'; code: string; index: number }
interface Association { chain: number[]; pos: number; verifier: number }
interface Expected {
  status: Record<string, string>
  sessions: Record<string, Outcome>
  assoc: Record<string, Association | null>
  counters: Record<string, [number, number]>
  reservations: Record<string, null | { state: string; unit: string; amount: number; ids: number[] }>
}
interface Step { at: number; do: Op; expect: string; state: Expected }
interface Trace {
  config: { max_age_ms: number | null; max_session_age_ms: number | null }
  events: Step[]
}
interface Pending {
  begin: Begin
  at: number
  pos: number
  buffered: { at: number; op: StoreOp | Observe; state: Expected; index: number }[]
}
interface Session {
  outcome: Outcome
  handle?: VerifiedAuthorityChain
  verifier: number
  chain: number[]
  beginIndex: number
  verifiedAt: number
}
interface LedgerView {
  counters: Map<string, unknown>
  reservations: Map<string, { state: string; unit: string; amount: bigint; delegationIds: readonly string[] }>
}

const corpus = JSON.parse(readFileSync(
  new URL('./fixtures/lean-temporal-sequences.json', import.meta.url), 'utf8',
)) as { comment: string; epoch: string; registry: Member[]; boundary: Trace[]; generated: Trace[] }
const UNIT: Record<string, string> = { usd: 'iso4217:USD:minor' }
const unitBack = new Map(Object.entries(UNIT).map(([model, sdk]) => [sdk, model]))
const instant = (ms: number) => new Date(Date.parse(corpus.epoch) + ms).toISOString()
const actionRef = (ref: number) => ref.toString(16).padStart(64, '0')
const keys = new Map<string, string>()
const subjectKeys = new Map<number, ReturnType<typeof generateKeyPair>>()
const records = new Map<number, AuthorityDelegationV1>()
const rootKey = generateKeyPair()
keys.set('did:example:root#key', rootKey.publicKey)
const resolveKey = (_issuer: string, method: string) => keys.get(method) ?? null

// Sign once for the whole file, with each parent's subject issuing its children.
for (const m of corpus.registry) {
  const subject = `did:example:m${m.id}`
  const key = generateKeyPair()
  subjectKeys.set(m.id, key)
  keys.set(`${subject}#key`, key.publicKey)
  const parent = m.parent === null ? null : records.get(m.parent)!
  const body: AuthorityDelegationBodyV1 = {
    record_type: AUTHORITY_DELEGATION_RECORD_TYPE,
    version: AUTHORITY_DELEGATION_VERSION,
    parent_delegation_id: parent?.delegation_id ?? null,
    issuer: parent?.subject ?? 'did:example:root',
    subject,
    verification_method: parent ? `${parent.subject}#key` : 'did:example:root#key',
    issued_at: corpus.epoch,
    nonce: m.id.toString(16).padStart(32, '0'),
    authority: {
      scope: { profile: SCOPE_PROFILE_V1, grants: [parent ? 'commerce:*' : '*'] },
      spend: m.spend.mode === 'unbounded' ? { mode: 'unbounded' } : {
        mode: 'bounded', unit: UNIT[m.spend.unit],
        per_action: String(m.spend.per_action), cumulative: String(m.spend.cumulative),
      },
      depth: { remaining: m.depth },
      time: { not_before: instant(m.not_before_ms), not_after: instant(m.not_after_ms) },
      reputation: { profile: REPUTATION_PROFILE_V1, ceiling: 100 },
      values: { profile: VALUES_PROFILE_V1, required: [] },
      reversibility: { profile: REVERSIBILITY_PROFILE_V1, ceiling: 'irreversible' },
    },
  }
  records.set(m.id, parent
    ? issueSubAuthorityDelegation(parent, body, subjectKeys.get(m.parent!)!.privateKey, {
        now: corpus.epoch, resolveVerificationKey: resolveKey, resolveRevocation: () => 'active',
      })
    : issueAuthorityDelegation(body, rootKey.privateKey))
}
const leanId = new Map([...records].map(([id, record]) => [record.delegation_id, id]))
const bounded = corpus.registry.filter(m => m.spend.mode === 'bounded').map(m => m.id)
let nonce = 0

function observed(ledger: InMemoryAuthorityBudgetLedger, refs: string[]) {
  const inner = ledger as unknown as LedgerView
  const counters: Expected['counters'] = {}
  for (const id of bounded) {
    const c = ledger.counter(records.get(id)!.delegation_id)
    counters[id] = [Number(c.reserved), Number(c.committed)]
  }
  const reservations: Expected['reservations'] = {}
  for (const ref of refs) {
    const r = inner.reservations.get(actionRef(Number(ref)))
    reservations[ref] = r ? {
      state: r.state, unit: unitBack.get(r.unit) ?? r.unit, amount: Number(r.amount),
      ids: r.delegationIds.map(id => leanId.get(id)!),
    } : null
  }
  return { counters, reservations }
}

function compareOutcome(actual: Outcome, expected: Outcome, where: string): void {
  if (expected.state !== 'valid' && expected.code === 'STRUCTURAL') {
    assert.equal(actual.state, 'invalid', `${where} [sdk] structural session outcome`)
  } else assert.deepEqual(actual, expected, `${where} [sdk] session outcome`)
}

/** Replay against fresh SDK objects, retaining only SDK-produced valid handles. */
function replay(trace: Trace, name: string): Set<string> {
  const store = new InMemoryAuthorityRevocationStore()
  let current = instant(0)
  let queue: string[] = []
  let reads: string[] = []
  let pastQueue = 0
  const now = () => {
    const next = queue.shift()
    if (next === undefined) pastQueue++
    const value = next ?? current
    reads.push(value)
    return value
  }
  const plain = () => createAuthorityRevocationResolver(store, { resolveVerificationKey: resolveKey })
  const sessions = new Map<number, Session>()
  const assoc: Expected['assoc'] = Object.fromEntries(
    Object.keys(trace.events[0].state.assoc).map(ref => [ref, null]),
  )
  let pending: Pending | undefined
  let queryCalls: { member: number; readCount: number }[] = []
  let callbackFailure: unknown
  let cursor = 0
  const applyStore = (op: StoreOp) => {
    const target = records.get(op.delegation)!
    if (op.kind === 'track') { store.track(target.delegation_id); return }
    const member = corpus.registry.find(m => m.id === op.delegation)!
    const revocation = issueAuthorityRevocation(target, {
      now: instant(op.revoked_at), revoker: target.issuer,
      verification_method: target.verification_method, reason_code: 'lean-temporal-test',
      nonce: (++nonce).toString(16).padStart(32, '0'),
    }, member.parent === null ? rootKey.privateKey : subjectKeys.get(member.parent)!.privateKey)
    store.insertVerifiedRevocation(op.signed ? revocation : { ...revocation, signature: '0'.repeat(128) })
  }
  const resolveRevocation = (delegation: AuthorityDelegationV1) => {
    assert.ok(pending, '[sdk] revocation query outside session')
    const member = pending.begin.chain.indexOf(leanId.get(delegation.delegation_id)!)
    queryCalls.push({ member, readCount: reads.length })
    while (cursor < pending.buffered.length) {
      const item = pending.buffered[cursor++]
      if (item.op.kind === 'observe') {
        try {
          assert.equal(member, item.op.member,
            `${name} session ${pending.begin.session} [sdk] next observed member`)
          compareState(item.state, `${name} event ${item.index} inside session ${pending.begin.session}`)
        } catch (error) { callbackFailure = error; throw error }
        return plain()(delegation)
      }
      applyStore(item.op)
      try {
        compareState(item.state, `${name} event ${item.index} inside session ${pending.begin.session}`)
      } catch (error) { callbackFailure = error; throw error }
    }
    return 'unknown' as const
  }
  const verifiers = [0, 1].map(id => createAuthorityChainVerifier({
    policyId: `lean-temporal-verifier-${id}`, revocationSourceId: 'lean-temporal-store',
    now, resolveVerificationKey: resolveKey, trustRoot: () => true, resolveRevocation,
  }))
  const ledger = new InMemoryAuthorityBudgetLedger(verifiers[0], {
    now, maxVerificationAgeMs: trace.config.max_age_ms ?? undefined,
  })
  const coverage = new Set<string>()

  trace.events.forEach((step, index) => {
    const where = `${name} event ${index} ${JSON.stringify(step.do)}`
    // Several harness checks are implied only for time-ordered traces, so the order is asserted.
    assert.ok(index === 0 || trace.events[index - 1].at <= step.at, `${where} [harness] trace times go down`)
    current = instant(step.at)
    queue = []
    const op = step.do
    let code = 'NONE'
    let layer = '[sdk]'
    if (op.kind === 'begin') {
      assert.equal(pending, undefined, `${where} [harness] overlapping sessions`)
      pending = { begin: op, at: step.at, pos: index, buffered: [] }
      // The state after Begin is compared here, since the session is open from now on.
      compareState(step.state, where)
    } else if (op.kind === 'observe') {
      assert.ok(pending, `${where} [harness] observation without begin`)
      assert.equal(op.session, pending.begin.session, `${where} [harness] observation session`)
      pending.buffered.push({ at: step.at, op, state: step.state, index })
    } else if (op.kind === 'track' || op.kind === 'accept') {
      if (pending) pending.buffered.push({ at: step.at, op, state: step.state, index })
      else applyStore(op)
    } else if (op.kind === 'complete') {
      assert.ok(pending, `${where} [harness] completion without begin`)
      assert.equal(op.session, pending.begin.session, `${where} [harness] completion session`)
      const session = pending
      const observations = session.buffered.filter(
        (item): item is { at: number; op: Observe; state: Expected; index: number } => item.op.kind === 'observe',
      )
      queue = [instant(session.at), ...observations.flatMap(item => [instant(item.at), instant(item.at)]), current]
      const queued = queue.length
      pastQueue = 0
      reads = []
      queryCalls = []
      callbackFailure = undefined
      cursor = 0
      const checked = verifyAuthorityChainForBudget(
        session.begin.chain.map(id => records.get(id)!), verifiers[session.begin.verifier],
      )
      // Compare outside SDK callbacks, which catch exceptions from resolvers and clocks.
      if (callbackFailure) throw callbackFailure
      assert.equal(queryCalls.length, observations.length, `${where} [sdk] resolver call count`)
      observations.forEach((item, i) => {
        assert.equal(queryCalls[i].member, item.op.member, `${where} [sdk] observed member ${i}`)
        assert.equal(queryCalls[i].readCount, 2 + i * 2, `${where} [sdk] query clock order ${i}`)
        assert.deepEqual(reads.slice(1 + i * 2, 3 + i * 2), [instant(item.at), instant(item.at)],
          `${where} [sdk] query start and end ${i}`)
      })
      while (cursor < session.buffered.length) {
        const item = session.buffered[cursor++]
        assert.notEqual(item.op.kind, 'observe', `${where} [sdk] unconsumed observation`)
        if (item.op.kind !== 'observe') {
          applyStore(item.op)
          compareState(item.state, `${name} event ${item.index} inside session ${session.begin.session}`)
        }
      }
      const failure = checked.result.failures[0]
      const outcome: Outcome = checked.result.state === 'valid' ? { state: 'valid' } : {
        state: checked.result.state as 'invalid' | 'indeterminate', code: failure?.code,
        index: failure?.index as number,
      }
      compareOutcome(outcome, step.state.sessions[op.session], where)
      if (outcome.state !== 'valid') coverage.add(outcome.code)
      assert.equal(pastQueue, 0, `${where} [sdk] clock read beyond the trace times`)
      // The SDK reads the evaluation time, the start and end of each revocation query, and
      // the completion time only when every phase passed, so a failed verification reads
      // exactly one time fewer than was queued.
      assert.equal(reads.length, checked.ok ? queued : queued - 1, `${where} [sdk] clock reads`)
      if (checked.ok) {
        assert.equal(checked.chain.context.evaluatedAt, instant(session.at), `${where} [sdk] evaluatedAt`)
        assert.equal(checked.chain.context.verifiedAt, current, `${where} [sdk] verifiedAt`)
      }
      sessions.set(op.session, {
        outcome, handle: checked.ok ? checked.chain : undefined, verifier: session.begin.verifier,
        chain: [...session.begin.chain], beginIndex: session.pos, verifiedAt: step.at,
      })
      pending = undefined
      queue = []
    } else if (op.kind === 'reserve') {
      assert.equal(op.verifier, 0, `${where} [harness] corpus ledger verifier`)
      const session = sessions.get(op.handle)
      code = ledger.reserve(session?.handle ?? {} as VerifiedAuthorityChain,
        actionRef(op.ref), UNIT[op.unit] ?? op.unit, String(op.amount)).code
      if (code === 'RESERVED') {
        assert.ok(session?.handle, `${where} [sdk] reserve needs a verified handle`)
        assoc[op.ref] = { chain: [...session.chain], pos: index, verifier: session.verifier }
      }
    } else if (op.kind === 'dispatch') {
      const reservation = observed(ledger, [String(op.ref)]).reservations[op.ref]
      if (!reservation || reservation.state !== 'reserved') code = ledger.markDispatched(actionRef(op.ref)).code
      else {
        const session = sessions.get(op.session)
        const a = assoc[op.ref]
        const context = session?.handle?.context
        const admitted = !!(session?.handle && context && a && session.verifier === a.verifier &&
          session.chain.length === a.chain.length && session.chain.every((id, i) => id === a.chain[i]) &&
          session.beginIndex > a.pos && session.verifiedAt <= step.at &&
          context.validFrom <= current && current < context.validUntil &&
          (trace.config.max_session_age_ms === null || step.at - session.verifiedAt <= trace.config.max_session_age_ms))
        assert.equal(admitted, step.expect === 'DISPATCHED', `${where} [harness] dispatch admission`)
        if (admitted) code = ledger.markDispatched(actionRef(op.ref)).code
        else { code = 'DISPATCH_REFUSED'; layer = '[harness]' }
      }
    } else if (op.kind === 'commit') code = ledger.commit(actionRef(op.ref)).code
    else code = ledger.cancel(actionRef(op.ref)).code
    assert.equal(code, step.expect, `${where} ${layer} result code`)
    coverage.add(code)
    if (pending) return
    compareState(step.state, where)
  })
  assert.equal(pending, undefined, `${name} [harness] unfinished session`)
  return coverage

  function compareState(expectedState: Expected, where: string): void {
    const step = { state: expectedState }
    const status = Object.fromEntries(corpus.registry.map(m => [m.id, plain()(records.get(m.id)!)]))
    assert.deepEqual(status, step.state.status, `${where} [sdk] revocation status`)
    assert.deepEqual([...sessions.keys()].map(String).sort(), Object.keys(step.state.sessions).sort(),
      `${where} [sdk] completed session ids`)
    for (const [id, session] of sessions) compareOutcome(session.outcome, step.state.sessions[id], `${where} session ${id}`)
    assert.deepEqual(assoc, step.state.assoc, `${where} [harness] association`)
    const got = observed(ledger, Object.keys(step.state.reservations))
    const inner = ledger as unknown as LedgerView
    for (const key of inner.counters.keys()) {
      assert.ok(bounded.includes(leanId.get(key) ?? -1), `${where} [sdk] unexpected counter ${key}`)
    }
    const refKeys = new Set(Object.keys(step.state.reservations).map(ref => actionRef(Number(ref))))
    for (const key of inner.reservations.keys()) {
      assert.ok(refKeys.has(key), `${where} [sdk] unexpected reservation ${key}`)
    }
    assert.deepEqual(got.counters, step.state.counters, `${where} [sdk] counters`)
    for (const [ref, expected] of Object.entries(step.state.reservations)) {
      const actual = got.reservations[ref]
      if (expected === null) { assert.equal(actual, null, `${where} [sdk] reservation ${ref}`); continue }
      assert.ok(actual, `${where} [sdk] missing reservation ${ref}`)
      assert.deepEqual(actual, expected, `${where} [sdk] reservation ${ref} (ids in chain order)`)
    }
  }
}

let disagreement = false
for (const part of ['boundary', 'generated'] as const) {
  const coverage = new Set<string>()
  test(`the SDK and harness match every F8 ${part} trace`, t => {
    if (disagreement) { t.skip('stopped after the first disagreement'); return }
    try {
      corpus[part].forEach((trace, index) => {
        for (const code of replay(trace, `${part} trace ${index}`)) coverage.add(code)
      })
      {
        for (const code of ['REVOKED', 'REVOCATION_UNKNOWN', 'AUTHORITY_STALE',
          'AUTHORITY_CONTEXT_MISMATCH', 'DISPATCHED', 'DISPATCH_REFUSED']) {
          assert.ok(coverage.has(code), `[harness] replay coverage missing ${code}`)
        }
      }
    } catch (error) { disagreement = true; throw error }
  })
}

test('negative controls reject corrupted counters, codes, session outcomes and associations', t => {
  if (disagreement) { t.skip('stopped after the first disagreement'); return }
  const index = corpus.boundary.findIndex(trace => trace.events.some(step => step.expect === 'RESERVED'))
  const original = corpus.boundary[index]
  const badCounter = structuredClone(original)
  const charged = badCounter.events.find(step => step.expect === 'RESERVED')!
  const id = Object.keys(charged.state.counters).find(key => charged.state.counters[key][0] > 0)!
  charged.state.counters[id][0]++
  assert.throws(() => replay(badCounter, `negative counter trace ${index}`), /\[sdk\] counters/)
  const badCode = structuredClone(original)
  badCode.events.find(step => step.expect === 'RESERVED')!.expect = 'CUMULATIVE_EXCEEDED'
  assert.throws(() => replay(badCode, `negative code trace ${index}`), /\[sdk\] result code/)
  const badSession = structuredClone(original)
  const complete = badSession.events.find(step => step.do.kind === 'complete')!
  assert.ok(complete.do.kind === 'complete')
  complete.state.sessions[complete.do.session] = { state: 'invalid', code: 'REVOKED', index: 0 }
  assert.throws(() => replay(badSession, `negative session trace ${index}`), /\[sdk\] session outcome/)
  const badAssoc = structuredClone(original)
  const reserved = badAssoc.events.find(step => step.expect === 'RESERVED')!
  assert.ok(reserved.do.kind === 'reserve')
  reserved.state.assoc[reserved.do.ref]!.pos++
  assert.throws(() => replay(badAssoc, `negative association trace ${index}`), /\[harness\] association/)

  // The state after a Begin event.
  const badBegin = structuredClone(original)
  const begin = badBegin.events.find(step => step.do.kind === 'begin')!
  begin.state.status['1'] = begin.state.status['1'] === 'active' ? 'unknown' : 'active'
  assert.throws(() => replay(badBegin, `negative begin trace ${index}`), /\[sdk\] revocation status/)

  // Inside a session that legitimately ends REVOCATION_UNKNOWN: a failure raised inside
  // the SDK's revocation callback must still fail the replay, not turn into the unknown
  // verdict the session expects anyway.
  const ui = corpus.boundary.findIndex(trace => trace.events.some(step => step.do.kind === 'complete' &&
    (step.state.sessions[step.do.session] as { code?: string }).code === 'REVOCATION_UNKNOWN'))
  const badUnknown = structuredClone(corpus.boundary[ui])
  const done = badUnknown.events.findIndex(step => step.do.kind === 'complete' &&
    (step.state.sessions[step.do.session] as { code?: string }).code === 'REVOCATION_UNKNOWN')
  let at = done - 1
  while (badUnknown.events[at].do.kind !== 'observe') at--
  const counters = badUnknown.events[at].state.counters
  const key = Object.keys(counters)[0]
  counters[key][1]++
  assert.throws(() => replay(badUnknown, `negative unknown session trace ${ui}`), /inside session.*\[sdk\] counters/)
})
