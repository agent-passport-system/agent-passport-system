import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  generateKeyPair, createApprovalRequest, addApprovalSignature, evaluateApprovalRequest,
} from '../src/index.js'
import type { ApprovalPolicy, ApprovalRequest } from '../src/types/approval.js'

const treasury = generateKeyPair(), ops = generateKeyPair(), stranger = generateKeyPair()
const base = { policyId: 'p', timeoutAction: 'deny' as const, timeoutSeconds: 3600 }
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
const fresh = () => createApprovalRequest('p', 'escrow_1', 'escrow_release', ops.publicKey, 3600)
type K = { privateKey: string; publicKey: string }
const by = (r: ApprovalRequest, k: K, office: string) => addApprovalSignature(r, k.privateKey, k.publicKey, 'board', office)
const good = () => by(by(fresh(), ops, 'ops'), treasury, 'treasury')
const refuse = (r: ApprovalRequest, p: ApprovalPolicy, label: string) => {
  const x = evaluateApprovalRequest(r, p)
  assert.equal(x.evaluation.met, false, label)
  assert.notEqual(x.request.status, 'approved', label)
}

describe('approval evaluation counts only verified, authorized signers', () => {
  for (const [name, policy] of Object.entries(policies)) {
    it(`${name}: approves genuine signatures from the named signers`, () => {
      const x = evaluateApprovalRequest(good(), policy)
      assert.equal(x.request.status, 'approved')
      assert.equal(x.evaluation.met, true)
    })
    it(`${name}: refuses forged, altered, moved and unrelated signatures`, () => {
      const r = good()
      refuse({ ...r, signatures: r.signatures.map(s => ({ ...s, signature: '00'.repeat(64) })) }, policy, 'zero signature')
      refuse({ ...r, signatures: r.signatures.map(s => ({ ...s, signature: '' })) }, policy, 'empty signature')
      refuse({ ...r, subject: 'escrow_2' }, policy, 'subject changed')
      refuse({ ...fresh(), signatures: r.signatures }, policy, 'signatures from another request')
      refuse(by(by(fresh(), stranger, 'ops'), treasury, 'treasury'), policy, 'unrelated key claims an office')
      refuse({ ...r, signatures: [r.signatures[0], { ...r.signatures[0], officeId: 'treasury' }] }, policy, 'one signer twice')
      refuse(by(fresh(), ops, 'ops'), policy, 'one of two')
    })
    it(`${name}: refuses an expired, rejected or mismatched request`, () => {
      const old = evaluateApprovalRequest({ ...good(), expiresAt: '2020-01-01T00:00:00.000Z' }, policy)
      assert.equal(old.request.status, 'expired'); assert.equal(old.evaluation.met, false)
      const no = evaluateApprovalRequest({ ...good(), status: 'rejected' }, policy)
      assert.equal(no.request.status, 'rejected'); assert.equal(no.evaluation.met, false)
      refuse({ ...good(), policyId: 'other' }, policy, 'other policy')
    })
  }
  it('refuses incomplete, empty and unknown policies', () => {
    const cases: unknown[] = [
      { ...base, type: 'role_required' }, { ...base, type: 'role_required', requiredRoles: [], officeHolders: holders },
      { ...base, type: 'role_required', requiredRoles: ['ops'] },
      { ...base, type: 'role_required', requiredRoles: ['constructor'], officeHolders: {} },
      { ...base, type: 'sequential' }, { ...base, type: 'sequential', sequentialOrder: [], officeHolders: holders },
      { ...base, type: 'unanimous' }, { ...base, type: 'unanimous', eligibleKeys: [] },
      { ...base, type: 'threshold' }, { ...base, type: 'threshold', threshold: { ...threshold(1), requirements: [] } },
      { ...base, type: 'threshold', threshold: threshold(0) }, { ...base, type: 'threshold', threshold: threshold(-1) },
      { ...base, type: 'threshold', threshold: threshold(NaN) }, { ...base, type: 'threshold', threshold: threshold(0.5) },
      { ...base, type: 'typo' },
    ]
    for (const p of cases) for (const r of [fresh(), good()]) refuse(r, p as ApprovalPolicy, JSON.stringify(p))
  })
  it('sequential refuses the wrong order', () => {
    refuse(by(by(fresh(), treasury, 'treasury'), ops, 'ops'), policies.sequential, 'order')
  })
})

describe('one key is one signer, however it is written', () => {
  const OPS = { privateKey: ops.privateKey, publicKey: ops.publicKey.toUpperCase() }
  const twice: Record<string, ApprovalPolicy> = {
    role_required: { ...policies.role_required, officeHolders: { ops: [ops.publicKey], treasury: [OPS.publicKey] } },
    sequential: { ...policies.sequential, officeHolders: { ops: [ops.publicKey], treasury: [OPS.publicKey] } },
    unanimous: { ...policies.unanimous, eligibleKeys: [ops.publicKey, OPS.publicKey] },
    threshold: { ...policies.threshold, threshold: threshold(2, [ops.publicKey, OPS.publicKey]) },
  }
  for (const [name, policy] of Object.entries(twice)) {
    it(`${name}: refuses one signer written in two cases`, () => {
      const r = by(fresh(), ops, 'ops')
      refuse({ ...r, signatures: [...r.signatures, { ...r.signatures[0], publicKey: OPS.publicKey, officeId: 'treasury' }] }, policy, 'two cases')
      assert.throws(() => by(r, OPS, 'treasury'), /already signed/)
    })
  }
  it('accepts a signer whose key the policy writes in the other case', () => {
    const p = JSON.parse(JSON.stringify(policies).split(ops.publicKey).join(OPS.publicKey)) as typeof policies
    for (const policy of Object.values(p)) assert.equal(evaluateApprovalRequest(good(), policy).request.status, 'approved')
  })
  it('refuses a required office or a unanimous key named twice', () => {
    refuse(by(fresh(), ops, 'ops'), { ...policies.role_required, requiredRoles: ['ops', 'ops'] }, 'office twice')
    refuse(by(fresh(), ops, 'ops'), { ...policies.unanimous, eligibleKeys: [ops.publicKey, ops.publicKey] }, 'key twice')
  })
  it('an entry for an office the key does not hold does not use up the key', () => {
    for (const name of ['role_required', 'sequential', 'threshold']) {
      const r = good()
      const stray = { ...r.signatures[0], officeId: 'other', keyClass: 'other' }
      assert.equal(evaluateApprovalRequest({ ...r, signatures: [stray, ...r.signatures] }, policies[name]).request.status, 'approved', name)
    }
  })
  it('an entry for an office the key holds but the policy does not require does not use up the key', () => {
    for (const name of ['role_required', 'sequential']) {
      const p = { ...policies[name], officeHolders: { ...holders, other: [ops.publicKey] } }, r = good()
      assert.equal(evaluateApprovalRequest({ ...r, signatures: [{ ...r.signatures[0], officeId: 'other' }, ...r.signatures] }, p).request.status, 'approved', name)
    }
  })
  it('sequential: an office may sign twice, by two different holders', () => {
    const third = generateKeyPair()
    const p: ApprovalPolicy = { ...policies.sequential, sequentialOrder: ['ops', 'treasury', 'ops'], officeHolders: { ops: [ops.publicKey, third.publicKey], treasury: [treasury.publicKey] } }
    const two = good()
    assert.equal(evaluateApprovalRequest(by(two, third, 'ops'), p).request.status, 'approved')
    refuse({ ...two, signatures: [...two.signatures, two.signatures[0]] }, p, 'same holder twice')
  })
  it('refuses a threshold policy with missing parts without throwing', () => {
    refuse(good(), { ...policies.threshold, threshold: { ...threshold(1), requirements: undefined } } as never, 'no requirements')
    refuse(good(), { ...policies.threshold, threshold: { ...threshold(1), requirements: [{ role: 'board', requiredSignatures: 1 }] } } as never, 'no keys')
  })
})
