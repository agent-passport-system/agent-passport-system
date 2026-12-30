// Copyright (c) 2026 Tymofii Pidlisnyi
// SPDX-License-Identifier: Apache-2.0
//
// Runs the language-neutral Cycles correspondence vectors against this SDK.
// The vectors are data: a receipt, the envelope it cites, and the verdict any
// implementation should reach. See cycles-correspondence-vectors/README.md.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import {
  verifyCyclesDenial,
  verifyCyclesPermitReceipt,
  verifyCyclesPermitReceiptWithDID,
  verifyCyclesPermitReceiptWithEvidence,
  verifyCyclesReleaseReceipt,
  verifyCyclesReleaseReceiptWithDID,
  verifyCyclesReleaseReceiptWithEvidence,
} from '../../../src/v2/payment-rails/cycles/index.js'
import { canonicalizeJCS } from '../../../src/core/canonical-jcs.js'
import { sign } from '../../../src/crypto/keys.js'
import { docKey1Active, makeResolver, makeRotationFixture } from './fixtures/did-rotation-fixture.js'

const FILE = join(dirname(fileURLToPath(import.meta.url)), 'cycles-correspondence-vectors', 'vectors.json')
const vectors = JSON.parse(readFileSync(FILE, 'utf-8')) as {
  cases: Array<{
    id: string
    verifier: 'permit' | 'release' | 'denial'
    receipt: any
    envelope: any
    expected: { valid: boolean; evidence_authenticity?: string; reason?: string; detail_prefix?: string }
  }>
}

const verifiers = {
  permit: verifyCyclesPermitReceipt,
  release: verifyCyclesReleaseReceipt,
  denial: verifyCyclesDenial,
} as const

test('cycles correspondence vectors: the file carries the expected cases', () => {
  assert.equal(vectors.cases.length, 23)
  assert.equal(new Set(vectors.cases.map(c => c.id)).size, vectors.cases.length)
})

for (const c of vectors.cases) {
  test(`cycles correspondence vector: ${c.id}`, () => {
    // The receipts were issued when the vectors were generated. Verify one minute after
    // issue, or the default 24 hour age limit expires every receipt a day later.
    const now = new Date(Date.parse(c.receipt.issued_at) + 60_000)
    const result = verifiers[c.verifier](c.receipt, { evidence: c.envelope, now }) as any
    if (c.expected.valid) {
      assert.deepEqual(result, { valid: true, evidence_authenticity: c.expected.evidence_authenticity })
      return
    }
    assert.equal(result.valid, false)
    assert.equal(result.reason, c.expected.reason)
    if (c.expected.detail_prefix !== undefined) {
      assert.ok(
        typeof result.detail === 'string' && result.detail.startsWith(c.expected.detail_prefix),
        `detail ${String(result.detail)} does not start with ${c.expected.detail_prefix}`,
      )
    }
  })
}

const asyncVerifiers = {
  permit: [verifyCyclesPermitReceiptWithDID, verifyCyclesPermitReceiptWithEvidence],
  release: [verifyCyclesReleaseReceiptWithDID, verifyCyclesReleaseReceiptWithEvidence],
} as const

for (const c of vectors.cases) {
  if (c.verifier === 'denial') continue
  const [withDID, withEvidence] = asyncVerifiers[c.verifier]
  test(`cycles correspondence vector, other entry points: ${c.id}`, async () => {
    const now = new Date(Date.parse(c.receipt.issued_at) + 60_000)
    const sync = verifiers[c.verifier](c.receipt, { evidence: c.envelope, now }) as any
    assert.deepEqual(await withDID(c.receipt, { evidence: c.envelope, now }), sync)
    assert.deepEqual((await withEvidence(c.receipt, { evidence: c.envelope, now })).verify, sync)

    // A fetched envelope is reported apart from the receipt's own verification.
    const fetched = await withEvidence(c.receipt, {
      now,
      resolveEvidence: { canResolve: () => true, resolve: async () => ({ ok: true, envelope: c.envelope }) },
    })
    assert.equal(fetched.verify.valid, true)
    const status = c.expected.valid
      ? 'matched'
      : ({
          EVIDENCE_CORRESPONDENCE_MISMATCH: 'mismatch',
          EVIDENCE_CORRESPONDENCE_FIELD_MISSING: 'field_missing',
          EVIDENCE_REF_HASH_MISMATCH: 'not_applicable',
        } as Record<string, string>)[c.expected.reason!]
    assert.equal(fetched.correspondence.status, status)
    if (c.expected.detail_prefix !== undefined) {
      assert.equal((fetched.correspondence as { field: string }).field, c.expected.detail_prefix)
    }
  })
}

// The corpus receipts carry a raw key. The same receipts, signed under a DID, must
// reach the same verdict once the key is resolved.
const did = makeRotationFixture()
for (const c of vectors.cases) {
  if (c.verifier === 'denial') continue
  const [withDID, withEvidence] = asyncVerifiers[c.verifier]
  test(`cycles correspondence vector, DID signer: ${c.id}`, async () => {
    const now = new Date(Date.parse(c.receipt.issued_at) + 60_000)
    const { signature: _signature, ...rest } = c.receipt
    const unsigned = { ...rest, signer: did.key1.didUri }
    const receipt = { ...unsigned, signature: sign(canonicalizeJCS(unsigned), did.key1.privateKey) }
    const resolver = makeResolver({ [did.agentId]: docKey1Active(did, c.receipt.issued_at) })
    let resolved = 0
    const resolveDidDocument = async (agentId: string) => { resolved++; return resolver(agentId) }
    const raw = verifiers[c.verifier](c.receipt, { evidence: c.envelope, now })

    assert.deepEqual(await withDID(receipt, { evidence: c.envelope, now, resolveDidDocument }), raw)
    if (c.expected.valid) assert.equal(resolved, 1)

    resolved = 0
    const fetched = await withEvidence(receipt, {
      now,
      resolveDidDocument,
      resolveEvidence: { canResolve: () => true, resolve: async () => ({ ok: true, envelope: c.envelope }) },
    })
    assert.equal(fetched.verify.valid, true)
    assert.ok(resolved > 0)
    assert.equal(fetched.correspondence.status === 'matched', c.expected.valid)

    // Without a resolver a receipt that would match is not accepted.
    if (c.expected.valid) {
      assert.equal(((await withDID(receipt, { evidence: c.envelope, now })) as any).reason, 'DID_RESOLVER_MISSING')
    }
  })
}
