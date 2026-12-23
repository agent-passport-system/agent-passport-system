import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import {
  generateKeyPair, sign, createCharter, createApprovalRequest, addApprovalSignature,
  evaluateApprovalRequest, approvalSignContent, approvalActionDigest, approvalPolicyDigest,
  officeHoldersFromCharter, canonicalizeJCS,
} from '../src/index.js'
import type { ApprovalAction, ApprovalContext, ApprovalPolicy, ApprovalRequest, ApprovalSignature } from '../src/types/approval.js'
import type { Office } from '../src/types/charter.js'

const treasury = generateKeyPair(), ops = generateKeyPair(), stranger = generateKeyPair(), third = generateKeyPair()
const base = { policyId: 'p', revision: '1', timeoutAction: 'deny' as const, timeoutSeconds: 3600 }
const threshold = (n: number, keys = [ops.publicKey, treasury.publicKey]) => ({
  policyId: 't', requirements: [{ role: 'board', eligibleKeys: keys, requiredSignatures: n }],
  collectionTimeoutSeconds: 3600, onTimeout: 'reject' as const, reevaluateOnRevocation: true,
})
const holders = { ops: [ops.publicKey], treasury: [treasury.publicKey] }
const policies: Record<string, ApprovalPolicy> = {
  role_required: { ...base, type: 'role_required', requiredRoles: ['ops', 'treasury'], officeHolders: holders },
  sequential: { ...base, type: 'sequential', sequentialOrder: ['ops', 'treasury'], officeHolders: holders },
  unanimous: { ...base, type: 'unanimous', eligibleKeys: [ops.publicKey, treasury.publicKey] },
  threshold: { ...base, type: 'threshold', threshold: threshold(2) },
}
const action: ApprovalAction = { subject: 'escrow_1', subjectType: 'escrow_release', content: { amount: '100', currency: 'USD', to: 'acct_1' } }
const ctx = (policy: ApprovalPolicy, a: ApprovalAction = action): ApprovalContext => ({ policy, action: a })
type K = { privateKey: string; publicKey: string }
const fresh = (c: ApprovalContext) => createApprovalRequest(c, ops.publicKey)
const by = (r: ApprovalRequest, c: ApprovalContext, k: K, office: string) => addApprovalSignature(r, c, k.privateKey, k.publicKey, 'board', office)
const good = (c: ApprovalContext) => by(by(fresh(c), c, ops, 'ops'), c, treasury, 'treasury')
/** A signer that skips addApprovalSignature, as a hostile or custom client would. */
const raw = (r: ApprovalRequest, k: K, officeId: string, extra: Partial<ApprovalSignature> = {}): ApprovalSignature => {
  const s = { publicKey: k.publicKey, keyClass: 'board', officeId, signedAt: new Date().toISOString(), ...extra }
  return { ...s, signature: sign(approvalSignContent(r, s), k.privateKey) }
}
/** The sequential link, recomputed here from its description. */
const link = (r: ApprovalRequest, s: ApprovalSignature) => createHash('sha256').update(canonicalizeJCS({
  domain: 'aps:approval-link:v2', content: approvalSignContent(r, s), signature: s.signature,
})).digest('hex')
/** Both signers, without the checks addApprovalSignature makes. */
const rawPair = (r: ApprovalRequest, p: ApprovalPolicy, signedAt = r.requestedAt): ApprovalRequest => {
  const first = raw(r, ops, 'ops', { signedAt })
  const second = raw(r, treasury, 'treasury', { signedAt, ...(p.type === 'sequential' ? { previousSignature: link(r, first) } : {}) })
  return { ...r, signatures: [first, second] }
}
const at = <T>(ms: number, f: () => T): T => {
  const clock = Date.now
  try { Date.now = () => ms; return f() } finally { Date.now = clock }
}
const refuse = (r: ApprovalRequest, c: ApprovalContext, label: string) => {
  const x = evaluateApprovalRequest(r, c)
  assert.equal(x.evaluation.met, false, label)
  assert.notEqual(x.request.status, 'approved', label)
  return x.evaluation.errors.join(' | ')
}
const later = (iso: string, s: number) => new Date(Date.parse(iso) + s * 1000).toISOString()

for (const [name, policy] of Object.entries(policies)) {
  const c = ctx(policy)
  describe(`approval: ${name}`, () => {
    it('approves genuine signatures from the named signers, also after storage', () => {
      for (const r of [good(c), JSON.parse(JSON.stringify(good(c))) as ApprovalRequest]) {
        const x = evaluateApprovalRequest(r, c)
        assert.equal(x.request.status, 'approved', x.evaluation.errors.join(' | '))
        assert.equal(x.evaluation.met, true)
        assert.equal(x.evaluation.totalValidSignatures, 2)
      }
    })
    it('refuses forged, moved and unrelated signatures', () => {
      const r = good(c)
      refuse({ ...r, signatures: r.signatures.map(s => ({ ...s, signature: '00'.repeat(64) })) }, c, 'zero signature')
      refuse({ ...r, signatures: r.signatures.map(s => ({ ...s, signature: '' })) }, c, 'empty signature')
      refuse({ ...fresh(c), signatures: r.signatures }, c, 'signatures from another request')
      refuse(by(by(fresh(c), c, stranger, 'ops'), c, treasury, 'treasury'), c, 'unrelated key claims an office')
      refuse({ ...r, signatures: [r.signatures[0], { ...r.signatures[0], officeId: 'treasury' }] }, c, 'one signer twice')
      refuse(by(fresh(c), c, ops, 'ops'), c, 'one of two')
    })
    it('refuses a signature after any signed field changes', () => {
      const r = good(c)
      const edits: Partial<ApprovalRequest>[] = [
        { requestId: 'approval_other' }, { policyId: 'other' }, { policyDigest: '0'.repeat(64) },
        { subject: 'escrow_2' }, { subjectType: 'dissolution' }, { actionDigest: '0'.repeat(64) },
        { requestedBy: stranger.publicKey }, { requestedAt: later(r.requestedAt, -1) },
        { expiresAt: later(r.expiresAt, -1) }, { expiresAt: later(r.expiresAt, 1) },
      ]
      for (const e of edits) refuse({ ...r, ...e }, c, JSON.stringify(e))
      const signerEdits: Partial<ApprovalSignature>[] = [
        { keyClass: 'counsel' }, { officeId: 'other' }, { signedAt: later(r.requestedAt, 1) },
        { previousSignature: '0'.repeat(64) }, { publicKey: stranger.publicKey },
      ]
      for (const e of signerEdits) {
        refuse({ ...r, signatures: [r.signatures[0], { ...r.signatures[1], ...e }] }, c, JSON.stringify(e))
      }
    })
    it('refuses another action, even with the same subject', () => {
      const r = good(c)
      for (const a of [
        { ...action, content: { ...(action.content as object), amount: '1000' } },
        { ...action, content: { ...(action.content as object), note: null } },
        { ...action, subject: 'escrow_2' }, { ...action, subjectType: 'delegation' as const },
      ]) {
        const other = ctx(policy, a)
        refuse(r, other, 'action changed')
        refuse({ ...r, subject: a.subject, subjectType: a.subjectType, actionDigest: approvalActionDigest(a) }, other, 'digest rewritten')
        assert.throws(() => by(fresh(c), other, ops, 'ops'), /different action/)
      }
    })
    it('refuses a changed policy or a changed signer set', () => {
      const r = good(c)
      const swap = (s: string) => s.split(treasury.publicKey).join(third.publicKey)
      const changed: ApprovalPolicy[] = [
        { ...policy, timeoutSeconds: 7200 }, { ...policy, timeoutAction: 'escalate' },
        JSON.parse(swap(JSON.stringify(policy))), { ...policy, revision: '2' },
      ]
      for (const p of changed) {
        refuse(r, ctx(p), 'policy changed')
        refuse({ ...r, policyDigest: approvalPolicyDigest(p) }, ctx(p), 'digest rewritten')
        assert.throws(() => by(fresh(c), ctx(p), ops, 'ops'), /different policy/)
      }
      const p = changed[2]
      const again = by(by(fresh(ctx(p)), ctx(p), ops, 'ops'), ctx(p), third, 'treasury')
      assert.equal(evaluateApprovalRequest(again, ctx(p)).request.status, 'approved')
      refuse(by(by(fresh(ctx(p)), ctx(p), ops, 'ops'), ctx(p), treasury, 'treasury'), ctx(p), 'removed signer')
    })
    it('opens and closes the window at the same instants for signing and evaluating', () => {
      const r = fresh(c), from = Date.parse(r.requestedAt), until = Date.parse(r.expiresAt)
      const sign1 = (ms: number) => at(ms, () => by(r, c, ops, 'ops'))
      const evalAt = (x: ApprovalRequest, ms: number) => at(ms, () => evaluateApprovalRequest(x, c))
      sign1(from); sign1(until - 1)
      assert.throws(() => sign1(from - 1), /not open yet/)
      assert.throws(() => sign1(until), /expired/)
      const whole = rawPair(r, policy, r.requestedAt)
      assert.equal(evalAt(whole, from).request.status, 'approved')
      assert.equal(evalAt(whole, until - 1).request.status, 'approved')
      assert.equal(evalAt(whole, from - 1).request.status, 'pending')
      assert.equal(evalAt(whole, until).request.status, 'expired')
      assert.equal(evalAt(whole, until).evaluation.met, false)
    })
    it('refuses signatures dated outside the window or in the future', () => {
      const r = fresh(c), from = Date.parse(r.requestedAt), until = Date.parse(r.expiresAt)
      const dated = (ms: number, now: number) =>
        at(now, () => evaluateApprovalRequest(rawPair(r, policy, new Date(ms).toISOString()), c).evaluation.met)
      assert.equal(dated(from, until - 1), true)
      assert.equal(dated(until - 1, until - 1), true)
      assert.equal(dated(from - 1, until - 1), false, 'before the window')
      assert.equal(dated(until, until - 1), false, 'at the close')
      assert.equal(dated(from + 1000, from + 999), false, 'ahead of the evaluator')
      refuse(rawPair(r, policy, 'yesterday'), c, 'unreadable date')
      const pair = rawPair(r, policy)
      const redated = { ...pair, signatures: pair.signatures.map(s => ({ ...s, signedAt: later(s.signedAt, 1) })) }
      at(until - 1, () => { assert.equal(evaluateApprovalRequest(pair, c).evaluation.met, true); refuse(redated, c, 'date changed after signing') })
    })
    it('refuses rejected, overlong and unreadable requests', () => {
      const no = evaluateApprovalRequest({ ...good(c), status: 'rejected' }, c)
      assert.equal(no.request.status, 'rejected'); assert.equal(no.evaluation.met, false)
      const now = new Date().toISOString()
      const window = (requestedAt: string, expiresAt: string) => ({ ...fresh(c), requestedAt, expiresAt })
      const short = window(later(now, -60), later(now, 60))
      assert.equal(evaluateApprovalRequest(rawPair(short, policy), c).evaluation.met, true)
      refuse({ ...rawPair(short, policy), requestedAt: later(short.requestedAt, -1) }, c, 'request date moved inside the allowed window')
      for (const r of [window(later(now, -60), later(now, 3541)), window('soon', later(now, 60)), window(now, 'later')]) {
        refuse(rawPair(r, policy, now), c, 'signers agreed to a window the policy does not allow')
        assert.throws(() => by(r, c, ops, 'ops'), /longer than its policy|unreadable/)
      }
    })
    it('never counts a signature in the earlier format and says to collect it again', () => {
      const r = fresh(c)
      const old = (k: K, officeId: string) => ({
        publicKey: k.publicKey, keyClass: 'board', officeId, signedAt: new Date().toISOString(),
        signature: sign(r.requestId + ':' + r.subject, k.privateKey),
      })
      const signatures = [old(ops, 'ops'), old(treasury, 'treasury')]
      assert.match(refuse({ ...r, signatures }, c, 'earlier format'), /must be collected again/)
      const { policyDigest, actionDigest, ...stored } = r
      const errors = refuse({ ...stored, signatures } as unknown as ApprovalRequest, c, 'stored by an earlier release')
      assert.match(errors, /must be collected again/)
    })
  })
}

describe('approval: sequential order comes from the signatures', () => {
  const c = ctx(policies.sequential)
  it('refuses the wrong order and a relabelled list', () => {
    const wrong = by(by(fresh(c), c, treasury, 'treasury'), c, ops, 'ops')
    refuse(wrong, c, 'wrong order')
    refuse({ ...wrong, signatures: [...wrong.signatures].reverse() }, c, 'wrong order, list reversed')
  })
  it('refuses signatures that do not name the one before', () => {
    const r = fresh(c)
    refuse({ ...r, signatures: [raw(r, ops, 'ops'), raw(r, treasury, 'treasury')] }, c, 'independent signatures')
  })
  it('ignores the stored order and unrelated entries', () => {
    const r = good(c)
    const noise = raw(r, stranger, 'ops')
    for (const signatures of [[...r.signatures].reverse(), [noise, ...r.signatures], [r.signatures[0], noise, r.signatures[1]]]) {
      assert.equal(evaluateApprovalRequest({ ...r, signatures }, c).request.status, 'approved')
    }
  })
  it('follows the right branch when two holders of one office signed', () => {
    const p: ApprovalPolicy = { ...policies.sequential, officeHolders: { ops: [third.publicKey, ops.publicKey], treasury: [treasury.publicKey] } }
    const b = ctx(p), r = fresh(b)
    const full = by(by(r, b, ops, 'ops'), b, treasury, 'treasury')
    const signatures = [raw(r, third, 'ops'), ...full.signatures]
    assert.equal(evaluateApprovalRequest({ ...r, signatures }, b).request.status, 'approved')
  })
  it('does no more than proportional work for copies of a signature', () => {
    const offices = ['o0', 'o1', 'o2', 'o3', 'o4', 'o5']
    const keys = offices.map(() => generateKeyPair())
    const context: ApprovalContext = {
      policy: {
        policyId: 'copies', revision: '1', type: 'sequential', sequentialOrder: offices,
        officeHolders: Object.fromEntries(offices.map((o, i) => [o, [keys[i].publicKey]])),
        timeoutAction: 'deny', timeoutSeconds: 3600,
      },
      action: { subject: 'escrow_1', subjectType: 'escrow_release', content: { amount: '100' } },
    }
    let request = createApprovalRequest(context, keys[0].publicKey)
    const signNext = (i: number) => {
      request = addApprovalSignature(request, context, keys[i].privateKey, keys[i].publicKey, 'board', offices[i])
    }
    // Counts how often the evaluation looks at an entry, so the test does not depend on time.
    const evaluate = (copies: number) => {
      let reads = 0
      const signatures = request.signatures.flatMap(s => Array.from({ length: copies }, () =>
        Object.defineProperty({ ...s }, 'officeId', { enumerable: true, get: () => { reads++; return s.officeId } })))
      const { request: r, evaluation } = evaluateApprovalRequest({ ...request, signatures }, context)
      return { reads, status: r.status, count: evaluation.totalValidSignatures }
    }
    for (let i = 0; i < 5; i++) signNext(i)
    const once = evaluate(1)
    const copied = evaluate(6)
    assert.deepEqual([copied.status, copied.count], ['pending', 5])
    assert.ok(copied.reads <= once.reads * 6, `${copied.reads} reads for 6 copies, ${once.reads} for one`)
    signNext(5)
    assert.deepEqual([evaluate(6).status, evaluate(6).count], ['approved', 6])
  })
  it('does not let one key fill two positions', () => {
    const p: ApprovalPolicy = { ...policies.sequential, officeHolders: { ops: [ops.publicKey], treasury: [ops.publicKey] } }
    const b = ctx(p), one = by(fresh(b), b, ops, 'ops')
    refuse({ ...one, signatures: [...one.signatures, raw(one, ops, 'treasury', { previousSignature: link(one, one.signatures[0]) })] }, b, 'one key twice')
  })
})

describe('approval: threshold classes', () => {
  it('does not count one key in two classes', () => {
    const p: ApprovalPolicy = { ...base, type: 'threshold', threshold: { ...threshold(1), requirements: [
      { role: 'board', eligibleKeys: [ops.publicKey], requiredSignatures: 1 },
      { role: 'counsel', eligibleKeys: [ops.publicKey], requiredSignatures: 1 },
    ] } }
    const c = ctx(p), r = fresh(c)
    refuse({ ...r, signatures: [raw(r, ops, 'ops'), raw(r, ops, 'ops', { keyClass: 'counsel' })] }, c, 'one key, two classes')
  })
  it('applies the shorter of the two timeouts', () => {
    const p: ApprovalPolicy = { ...base, type: 'threshold', threshold: { ...threshold(1), collectionTimeoutSeconds: 60 } }
    const r = fresh(ctx(p))
    assert.equal(Date.parse(r.expiresAt) - Date.parse(r.requestedAt), 60_000)
  })
})

describe('approval: unusable input is never an approval', () => {
  it('refuses incomplete, empty and unknown policies', () => {
    const cases: unknown[] = [
      { ...base, type: 'role_required' }, { ...base, type: 'role_required', requiredRoles: [], officeHolders: holders },
      { ...base, type: 'role_required', requiredRoles: ['ops'] },
      { ...base, type: 'role_required', requiredRoles: ['constructor'], officeHolders: {} },
      { ...base, type: 'sequential' }, { ...base, type: 'sequential', sequentialOrder: [], officeHolders: holders },
      { ...base, type: 'unanimous' }, { ...base, type: 'unanimous', eligibleKeys: [] },
      { ...base, type: 'threshold' }, { ...base, type: 'threshold', threshold: { ...threshold(1), requirements: [] } },
      { ...base, type: 'threshold', threshold: { ...threshold(1), requirements: undefined } },
      { ...base, type: 'threshold', threshold: { ...threshold(1), requirements: [{ role: 'board', requiredSignatures: 0 }] } },
      { ...base, type: 'threshold', threshold: threshold(0) }, { ...base, type: 'threshold', threshold: threshold(-1) },
      { ...base, type: 'threshold', threshold: threshold(NaN) }, { ...base, type: 'threshold', threshold: threshold(0.5) },
      { ...base, type: 'typo' }, { ...policies.unanimous, timeoutSeconds: 0 }, { ...policies.unanimous, timeoutSeconds: undefined },
      { ...policies.unanimous, revision: undefined }, { ...policies.unanimous, revision: '' }, { ...policies.unanimous, revision: 1 },
      { ...policies.unanimous, timeoutSeconds: 0.0001 }, null,
    ]
    for (const p of cases) {
      const c = ctx(p as ApprovalPolicy)
      // Signed for this very policy where one can be made, so the policy alone is what refuses.
      let r: ApprovalRequest
      try { r = good(c) } catch { r = good(ctx(policies.unanimous)) }
      refuse(r, c, JSON.stringify(p)); refuse({ ...r, signatures: [] }, c, JSON.stringify(p))
    }
  })
  it('refuses the earlier call shape instead of approving', () => {
    const f = createApprovalRequest as unknown as (...a: unknown[]) => unknown
    assert.throws(() => f('p', 'escrow_1', 'escrow_release', ops.publicKey, 3600), /policy and an action/)
    refuse(good(ctx(policies.unanimous)), policies.unanimous as unknown as ApprovalContext, 'policy passed as context')
  })
  it('refuses action content that does not identify the action', () => {
    for (const content of [undefined, null, new Map([['amount', 1]]), new Date(), { amount: new Set([1]) },
      { get amount() { return 1 } }, { amount: undefined }, { amount: NaN }, { amount: 2 ** 60 }]) {
      assert.throws(() => approvalActionDigest({ ...action, content }))
    }
  })
})

describe('officeHoldersFromCharter', () => {
  const past = '2026-01-01T00:00:00.000Z', future = '2099-01-01T00:00:00.000Z'
  const office = (officeId: string, k: K, extra: Partial<Office> = {}, term: object = {}): Office => ({
    officeId, name: officeId, holderMode: 'single',
    holderSet: [{ publicKey: k.publicKey, appointedAt: past, appointedBy: 'charter_founding', isInterim: false, ...term }],
    delegationPolicy: { allowedScopes: [], maxSpendPerAction: 0, maxDelegationDepth: 1 },
    successionOrder: [], status: 'active', effectiveAt: past, ...extra,
  })
  const charterOf = (offices: Office[], founder: K = ops) => createCharter({
    name: 'Org', offices, amendmentPolicy: threshold(1, [founder.publicKey]),
    dissolutionPolicy: { requiresThreshold: threshold(1, [founder.publicKey]) } as never,
    delegationSurvival: { onOfficeChange: 'revoke', onCharterAmendment: 'revoke' },
    founderPrivateKey: founder.privateKey, founderPublicKey: founder.publicKey, founderRole: 'board',
  })
  it('supplies holders that approve, and a new holder needs fresh signatures', () => {
    const ch = charterOf([office('ops', ops), office('treasury', treasury)])
    const p = { ...policies.role_required, officeHolders: officeHoldersFromCharter(ch, { expectedContentHash: ch.contentHash }) }
    const r = good(ctx(p))
    assert.equal(evaluateApprovalRequest(r, ctx(p)).request.status, 'approved')
    const next = charterOf([office('ops', ops), office('treasury', third)])
    refuse(r, ctx({ ...p, officeHolders: officeHoldersFromCharter(next, { expectedContentHash: next.contentHash }) }), 'holder replaced')
  })
  it('refuses a charter the caller does not trust, an edited one and an inactive one', () => {
    const ch = charterOf([office('ops', ops)]), fake = charterOf([office('ops', stranger)], stranger)
    assert.throws(() => officeHoldersFromCharter(fake, { expectedContentHash: ch.contentHash }), /trusts/)
    assert.throws(() => officeHoldersFromCharter(ch, {} as never), /trusts/)
    assert.throws(() => officeHoldersFromCharter({ ...fake, contentHash: ch.contentHash }, { expectedContentHash: ch.contentHash }), /verify/)
    for (const status of ['suspended', 'dissolved'] as const) {
      assert.throws(() => officeHoldersFromCharter({ ...ch, status }, { expectedContentHash: ch.contentHash }))
    }
  })
  it('leaves out offices where one signature is not enough or nobody can sign', () => {
    const two = [...office('x', ops).holderSet, ...office('x', treasury).holderSet]
    const ch = charterOf([
      office('ok', ops), office('interim', ops, { holderMode: 'interim' }),
      office('joint', ops, { holderMode: 'co_holders', holderSet: two }), office('mofn', ops, { holderMode: 'threshold', holderSet: two }),
      office('two', ops, { holderSet: two }), office('held', ops, { holderMode: 'suspended' }), office('gone', ops, { status: 'abolished' }),
      office('later', ops, { effectiveAt: future }), office('ended', ops, {}, { expiresAt: past }),
      office('unread', ops, {}, { expiresAt: 'soon' }), office('notyet', ops, {}, { appointedAt: future }), office('term', ops, {}, { expiresAt: future }),
    ])
    assert.deepEqual(Object.keys(officeHoldersFromCharter(ch, { expectedContentHash: ch.contentHash })), ['ok', 'interim', 'term'])
  })
})

describe('approval: one key is one signer, however it is written', () => {
  const OPS = { privateKey: ops.privateKey, publicKey: ops.publicKey.toUpperCase() }
  const twice: Record<string, ApprovalPolicy> = {
    role_required: { ...policies.role_required, officeHolders: { ops: [ops.publicKey], treasury: [OPS.publicKey] } },
    sequential: { ...policies.sequential, officeHolders: { ops: [ops.publicKey], treasury: [OPS.publicKey] } },
    unanimous: { ...policies.unanimous, eligibleKeys: [ops.publicKey, OPS.publicKey] },
    threshold: { ...policies.threshold, threshold: threshold(2, [ops.publicKey, OPS.publicKey]) },
  }
  for (const [name, policy] of Object.entries(twice)) {
    it(`${name}: refuses one signer written in two cases`, () => {
      const c = ctx(policy), r = fresh(c), first = raw(r, ops, 'ops')
      const second = raw(r, OPS, 'treasury', name === 'sequential' ? { previousSignature: link(r, first) } : {})
      refuse({ ...r, signatures: [first, second] }, c, 'two cases')
      assert.throws(() => by(by(r, c, ops, 'ops'), c, OPS, 'treasury'), /already signed/)
    })
  }
  it('accepts a signer whose key the policy writes in the other case', () => {
    const p = JSON.parse(JSON.stringify(policies).split(ops.publicKey).join(OPS.publicKey)) as typeof policies
    for (const policy of Object.values(p)) assert.equal(evaluateApprovalRequest(good(ctx(policy)), ctx(policy)).request.status, 'approved')
  })
  it('refuses a required office or a unanimous key named twice', () => {
    for (const p of [{ ...policies.role_required, requiredRoles: ['ops', 'ops'] },
      { ...policies.unanimous, eligibleKeys: [ops.publicKey, ops.publicKey] }]) refuse(by(fresh(ctx(p)), ctx(p), ops, 'ops'), ctx(p), 'named twice')
  })
  it('an entry for an office the key does not hold does not use up the key', () => {
    for (const name of ['role_required', 'sequential', 'threshold']) {
      const c = ctx(policies[name]), r = good(c)
      const stray = raw(r, ops, 'other', { keyClass: 'other' })
      assert.equal(evaluateApprovalRequest({ ...r, signatures: [stray, ...r.signatures] }, c).request.status, 'approved', name)
    }
  })
  it('an entry for an office the key holds but the policy does not require does not use up the key', () => {
    for (const name of ['role_required', 'sequential']) {
      const c = ctx({ ...policies[name], officeHolders: { ...holders, other: [ops.publicKey] } }), r = good(c)
      assert.equal(evaluateApprovalRequest({ ...r, signatures: [raw(r, ops, 'other'), ...r.signatures] }, c).request.status, 'approved', name)
    }
  })
  it('sequential: an office may sign twice, by two different holders', () => {
    const p: ApprovalPolicy = { ...policies.sequential, sequentialOrder: ['ops', 'treasury', 'ops'], officeHolders: { ops: [ops.publicKey, third.publicKey], treasury: [treasury.publicKey] } }
    const c = ctx(p), two = good(c)
    assert.equal(evaluateApprovalRequest(by(two, c, third, 'ops'), c).request.status, 'approved')
    refuse({ ...two, signatures: [...two.signatures, raw(two, ops, 'ops', { previousSignature: link(two, two.signatures[1]) })] }, c, 'same holder twice')
  })
  it('refuses arrays that carry more than their elements', () => {
    const extra = Object.assign([1], { note: 'hidden' }), far = Object.assign([1], { 4294967295: 'hidden' }); class Sub extends Array {}
    for (const list of [extra, far, Sub.from([1]), new Array(2)]) assert.throws(() => approvalActionDigest({ ...action, content: { list } }))
    assert.notEqual(approvalActionDigest({ ...action, content: { list: [1] } }), approvalActionDigest({ ...action, content: { list: [2] } }))
  })
})
