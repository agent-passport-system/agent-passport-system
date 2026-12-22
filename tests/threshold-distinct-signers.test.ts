import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  generateKeyPair, sign, createCharter, signCharter, verifyCharter,
  createAmendment, signAmendment, verifyAmendment, evaluateThreshold,
} from '../src/index.js'
import type { MultiClassThresholdPolicy } from '../src/types/approval.js'

// a may sign for either class, so the policy still expects two signers.
const a = generateKeyPair(), b = generateKeyPair(), c = generateKeyPair(), proposer = generateKeyPair()
const policy = (): MultiClassThresholdPolicy => ({
  policyId: 't', collectionTimeoutSeconds: 3600, onTimeout: 'reject', reevaluateOnRevocation: true,
  requirements: [
    { role: 'board', requiredSignatures: 1, eligibleKeys: [a.publicKey, b.publicKey] },
    { role: 'counsel', requiredSignatures: 1, eligibleKeys: [a.publicKey, c.publicKey] },
  ],
})
const charter = (name: string) => createCharter({
  name, offices: [], amendmentPolicy: policy(), dissolutionPolicy: { requiresThreshold: policy() } as never,
  delegationSurvival: { onOfficeChange: 'revoke', onCharterAmendment: 'revoke' },
  founderPrivateKey: a.privateKey, founderPublicKey: a.publicKey, founderRole: 'board',
})
const founded = () => signCharter(charter('x'), c.privateKey, c.publicKey, 'counsel', a.privateKey)
const proposal = () => createAmendment({
  charter: founded(), proposedCharter: charter('y'), description: 'd',
  proposerPrivateKey: proposer.privateKey, proposerPublicKey: proposer.publicKey,
})

describe('one key counts once across every class of a threshold policy', () => {
  it('charter: refuses one founding signature copied under a second class', () => {
    assert.equal(verifyCharter(founded()).valid, true)
    const one = charter('x')
    const r = verifyCharter({ ...one, foundingSignatures: [...one.foundingSignatures, { ...one.foundingSignatures[0], role: 'counsel' }] })
    assert.equal(r.quorumMet, false); assert.equal(r.valid, false)
  })
  it('amendment: refuses one signature copied under a second class, in either order', () => {
    const base = founded()
    const start = { ...proposal(), charterId: base.charterId }
    const open = { ...start, signatures: [] as typeof start.signatures }
    const both = signAmendment(signAmendment(open, b.privateKey, b.publicKey, 'board'), c.privateKey, c.publicKey, 'counsel')
    assert.equal(verifyAmendment(both, base).thresholdMet, true)
    const one = signAmendment(open, a.privateKey, a.publicKey, 'board')
    const copy = { ...one.signatures[0], role: 'counsel' }
    for (const signatures of [[one.signatures[0], copy], [copy, one.signatures[0]]]) {
      const r = verifyAmendment({ ...one, signatures }, base)
      assert.equal(r.thresholdMet, false); assert.equal(r.valid, false)
    }
  })
  it('evaluateThreshold: an invalid entry does not use up the key, and two genuine signatures still count once', () => {
    const s = (k: typeof a, keyClass: string, signature = sign('m', k.privateKey)) =>
      ({ publicKey: k.publicKey, keyClass, signedAt: '2026-01-01T00:00:00.000Z', signature })
    assert.equal(evaluateThreshold(policy(), [s(a, 'counsel', '00'.repeat(64)), s(a, 'board'), s(c, 'counsel')], 'm').met, true)
    assert.equal(evaluateThreshold(policy(), [s(b, 'board'), s(a, 'counsel')], 'm').met, true)
    const r = evaluateThreshold(policy(), [s(a, 'board'), s(a, 'counsel')], 'm')
    assert.equal(r.met, false); assert.equal(r.totalValidSignatures, 1)
    const relabelledCase = { ...s(a, 'counsel'), publicKey: a.publicKey.toUpperCase() }
    const p = policy(); p.requirements[1].eligibleKeys.push(a.publicKey.toUpperCase())
    assert.equal(evaluateThreshold(p, [s(a, 'board'), relabelledCase], 'm').met, false)
  })
  it('refuses a policy that names a class twice or not at all', () => {
    const s = { publicKey: a.publicKey, keyClass: 'board', signedAt: '2026-01-01T00:00:00.000Z', signature: sign('m', a.privateKey) }
    const board = policy().requirements[0]
    assert.equal(evaluateThreshold({ ...policy(), requirements: [board] }, [s], 'm').met, true)
    assert.equal(evaluateThreshold({ ...policy(), requirements: [board, { ...board }] }, [s], 'm').met, false)
    assert.equal(evaluateThreshold({ ...policy(), requirements: [{ ...board, role: '' }] }, [{ ...s, keyClass: '' }], 'm').met, false)
  })
  it('charter: refuses a second signature or an incompatible office for the same key in upper case', () => {
    const A = a.publicKey.toUpperCase()
    assert.throws(() => signCharter(charter('x'), a.privateKey, A, 'counsel', a.privateKey), /already signed/)
    const office = (officeId: string, publicKey: string, incompatibleOffices: string[] = []) => ({
      officeId, name: officeId, holderMode: 'single' as const, status: 'active' as const, effectiveAt: '2026-01-01T00:00:00.000Z',
      holderSet: [{ publicKey, appointedAt: '2026-01-01T00:00:00.000Z', appointedBy: 'charter_founding', isInterim: false }],
      delegationPolicy: { allowedScopes: [], maxSpendPerAction: 0, maxDelegationDepth: 1 }, successionOrder: [], incompatibleOffices,
    })
    const ch = createCharter({
      name: 'z', offices: [office('treasury', a.publicKey, ['audit']), office('audit', A)], amendmentPolicy: policy(),
      dissolutionPolicy: { requiresThreshold: policy() } as never, delegationSurvival: { onOfficeChange: 'revoke', onCharterAmendment: 'revoke' },
      founderPrivateKey: a.privateKey, founderPublicKey: a.publicKey, founderRole: 'board',
    })
    assert.equal(verifyCharter(ch).incompatibilityClean, false)
  })
  it('an entry under a class that does not name the key does not use up the key', () => {
    const s = (k: typeof a, keyClass: string) =>
      ({ publicKey: k.publicKey, keyClass, signedAt: '2026-01-01T00:00:00.000Z', signature: sign('m', k.privateKey) })
    assert.equal(evaluateThreshold(policy(), [s(b, 'counsel'), s(a, 'other'), s(b, 'board'), s(a, 'counsel')], 'm').met, true)
  })
})
