// Copyright (c) 2026 Tymofii Pidlisnyi
// SPDX-License-Identifier: Apache-2.0
// verifyInclusion for a one-receipt batch, plus the negative controls around it.
//
// A one-receipt batch has an empty inclusion path: its root is the
// domain-separated leaf hash. verifyInclusion used to reject every empty path,
// so a valid proof from proveInclusion (verified: true) failed verification.
// These tests pin the corrected behavior and the cases that must still fail.

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  buildMerkleRoot,
  generateMerkleProof,
  verifyMerkleProof,
  proveInclusion,
  verifyInclusion,
} from '../src/index.js'
import type { ReceiptBatch, ReceiptInclusionProof } from '../src/index.js'
import { generateKeyPair } from '../src/crypto/keys.js'
import { createEvidenceBundle, verifyEvidenceBundle } from '../src/core/evidence-bundle.js'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const h = (c: string) => c.repeat(64)
const A = h('a'), B = h('b'), C = h('c'), D = h('d'), E = h('e')

function batchOf(hashes: string[]): ReceiptBatch {
  return {
    batchId: 'test-batch',
    merkleRoot: buildMerkleRoot(hashes),
    receiptCount: hashes.length,
    receiptHashes: hashes,
    epoch: 0,
    previousBatchId: null,
    previousMerkleRoot: null,
    committedAt: '2026-12-14T00:00:00Z',
    committedBy: 'test',
    signature: '',
  }
}

describe('verifyInclusion: one-receipt batch', () => {
  it('accepts the proof proveInclusion builds for a single receipt', () => {
    const p = proveInclusion(batchOf([A]), A)
    assert.equal(p.proof.length, 0)
    assert.equal(p.leafIndex, 0)
    assert.equal(p.verified, true)
    assert.equal(verifyInclusion(p), true)
  })

  it('rejects a modified receipt against the original root', () => {
    const p = proveInclusion(batchOf([A]), A)
    assert.equal(verifyInclusion({ ...p, receiptHash: B }), false)
  })

  it('rejects the original receipt against a modified root', () => {
    const p = proveInclusion(batchOf([A]), A)
    assert.equal(verifyInclusion({ ...p, merkleRoot: buildMerkleRoot([B]) }), false)
  })

  it('rejects the raw receipt hash presented as its own root', () => {
    const p = proveInclusion(batchOf([A]), A)
    assert.equal(verifyInclusion({ ...p, merkleRoot: A }), false)
  })

  it('rejects an empty path whose leafIndex is not 0', () => {
    const p = proveInclusion(batchOf([A]), A)
    for (const leafIndex of [-1, 1, 2, Number.NaN, undefined as unknown as number]) {
      assert.equal(verifyInclusion({ ...p, leafIndex }), false, `leafIndex ${String(leafIndex)}`)
    }
  })

  it('rejects an empty path against the empty-ledger root', () => {
    const p = proveInclusion(batchOf([A]), A)
    const emptyRoot = createHash('sha256').update('empty').digest('hex')
    assert.equal(verifyInclusion({ ...p, merkleRoot: emptyRoot }), false)
  })

  it('reports an absent receipt as not included', () => {
    const p = proveInclusion(batchOf([A]), B)
    assert.equal(p.leafIndex, -1)
    assert.equal(verifyInclusion(p), false)
  })
})

describe('verifyInclusion: malformed fields on the one-receipt branch', () => {
  const good = proveInclusion(batchOf([A]), A)

  it('the valid one-receipt proof verifies (baseline)', () => {
    assert.equal(verifyInclusion(good), true)
  })

  const badHashes: Array<[string, unknown]> = [
    ['missing receiptHash', undefined],
    ['empty receiptHash', ''],
    ['non-hex receiptHash', 'z'.repeat(64)],
    ['valid digest followed by extra characters', A + 'zz'],
    ['uppercase variant of the digest', A.toUpperCase()],
    ['digest with a leading 0x', '0x' + A],
  ]
  for (const [name, receiptHash] of badHashes) {
    it(`rejects ${name} against the valid one-receipt root`, () => {
      assert.equal(verifyInclusion({ ...good, receiptHash: receiptHash as string }), false)
    })
  }

  const badRoots: Array<[string, unknown]> = [
    ['missing merkleRoot', undefined],
    ['empty merkleRoot', ''],
    ['non-hex merkleRoot', 'z'.repeat(64)],
    ['root followed by extra characters', good.merkleRoot + '00'],
    ['uppercase root', good.merkleRoot.toUpperCase()],
  ]
  for (const [name, merkleRoot] of badRoots) {
    it(`rejects ${name}`, () => {
      assert.equal(verifyInclusion({ ...good, merkleRoot: merkleRoot as string }), false)
    })
  }

  it('ignores the supplied verified flag in both directions', () => {
    assert.equal(verifyInclusion({ ...good, verified: false }), true)
    assert.equal(verifyInclusion({ ...good, merkleRoot: buildMerkleRoot([B]), verified: true }), false)
  })

  it('characterization: receipt hashes are hashed as given, with no hex decoding, on both branches', () => {
    // A string that is not a digest verifies only against a root built from that same string.
    // This is the same on the existing multi-receipt branch, so the one-receipt branch adds no new acceptance.
    const odd = 'not-a-digest'
    assert.equal(verifyInclusion(proveInclusion(batchOf([odd]), odd)), true)
    assert.equal(verifyInclusion(proveInclusion(batchOf([odd, B]), odd)), true)
    assert.equal(verifyInclusion({ ...proveInclusion(batchOf([odd]), odd), receiptHash: A }), false)
  })
})

describe('verifyInclusion: empty path against generated multi-receipt roots', () => {
  for (const set of [[A, B], [A, B, C], [A, B, C, D], [A, B, C, D, E]]) {
    it(`rejects an empty path for every member of a ${set.length}-receipt batch`, () => {
      const batch = batchOf(set)
      for (const leaf of set) {
        const forged: ReceiptInclusionProof = {
          batchId: batch.batchId, merkleRoot: batch.merkleRoot, receiptHash: leaf, proof: [], leafIndex: 0, verified: false,
        }
        assert.equal(verifyInclusion(forged), false, `member ${leaf[0]}`)
      }
    })
  }
})

describe('verifyInclusion: existing multi-receipt behavior is preserved', () => {
  for (const n of [2, 3, 4, 5, 8, 9]) {
    it(`accepts every valid proof in a ${n}-receipt batch`, () => {
      const set = Array.from({ length: n }, (_, i) => createHash('sha256').update(`r${i}`).digest('hex'))
      const batch = batchOf(set)
      for (const leaf of set) assert.equal(verifyInclusion(proveInclusion(batch, leaf)), true)
    })
  }

  it('keeps the -1 absent sentinel: a valid path labelled -1 is not accepted', () => {
    const p = proveInclusion(batchOf([A, B, C]), B)
    assert.equal(verifyInclusion({ ...p, leafIndex: -1 }), false)
  })

  it('characterization: a modified leafIndex on a non-empty path does not change the result (index is informational)', () => {
    const batch = batchOf([A, B, C])
    const p = proveInclusion(batch, B)
    assert.equal(verifyInclusion({ ...p, leafIndex: p.leafIndex + 7 }), true)
  })
})

describe('verifyInclusion: malformed proofs return false without throwing', () => {
  const p = proveInclusion(batchOf([A, B]), A)
  const cases: Array<[string, unknown]> = [
    ['null proof', null],
    ['missing path', { ...p, proof: undefined }],
    ['path is not an array', { ...p, proof: 'x' }],
    ['null node', { ...p, proof: [null] }],
    ['node without hash', { ...p, proof: [{ position: 'left' }] }],
  ]
  for (const [name, value] of cases) {
    it(name, () => {
      assert.doesNotThrow(() => verifyInclusion(value as ReceiptInclusionProof))
      assert.equal(verifyInclusion(value as ReceiptInclusionProof), false)
    })
  }
})

describe('evidence bundle with one member', () => {
  const signer = generateKeyPair()
  const make = () => createEvidenceBundle({
    members: [{ member_id: 'only', member_type: 'other', payload: { x: 1 } }],
    signerPrivateKey: signer.privateKey,
    signerPublicKey: signer.publicKey,
    createdAt: '2026-12-14T00:00:00Z',
  })

  it('verifies, and the sole member binds to the signed root', () => {
    const v = verifyEvidenceBundle(make())
    assert.equal(v.valid, true, v.errors.join('; '))
    assert.equal(v.memberResults[0].inclusionValid, true)
  })

  it('fails when the root does not match the member digest', () => {
    const b = make()
    const v = verifyEvidenceBundle({ ...b, manifest: { ...b.manifest, merkle_root: buildMerkleRoot([B]) } })
    assert.equal(v.valid, false)
    assert.equal(v.rootValid, false)
    assert.equal(v.memberResults[0].inclusionValid, false)
  })

  it('fails when the carried payload no longer matches its digest', () => {
    const b = make()
    const v = verifyEvidenceBundle({ ...b, members: [{ ...b.members[0], payload: { x: 2 } }] })
    assert.equal(v.valid, false)
    assert.equal(v.memberResults[0].digestValid, false)
  })
})

describe('shared Merkle inclusion vectors', () => {
  const file = JSON.parse(readFileSync(join(ROOT, 'tests', 'fixtures', 'receipt-ledger-inclusion', 'vectors.json'), 'utf8'))
  it('every vector gives its expected Merkle-level result', () => {
    for (const vec of file.vectors) {
      const got = verifyMerkleProof({ receiptHash: vec.receiptHash, root: vec.root, proof: vec.proof, index: vec.index })
      assert.equal(got, vec.expected, vec.name)
    }
  })
  it('vectors are reproducible from the generator primitives', () => {
    for (const vec of file.vectors.filter((x: { name: string }) => x.name.startsWith('valid-') && !x.name.endsWith('-index-modified'))) {
      const set = [A, B, C, D, E].slice(0, Number(vec.name.split('-')[1]))
      const p = generateMerkleProof(set, vec.receiptHash)!
      assert.deepEqual(p.proof, vec.proof, vec.name)
      assert.equal(buildMerkleRoot(set), vec.root, vec.name)
    }
  })
})
