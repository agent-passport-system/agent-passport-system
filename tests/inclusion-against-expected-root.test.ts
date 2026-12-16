// Copyright (c) 2026 Tymofii Pidlisnyi
// SPDX-License-Identifier: Apache-2.0
// Inclusion checked against an expected root and an expected receipt, both
// supplied by the caller. The proof is untrusted input. verifyInclusion keeps
// its existing behavior and is checked here only for regression.

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  buildMerkleRoot,
  verifyMerkleProof,
  verifyMerkleProofAgainstRoot,
  proveInclusion,
  verifyInclusion,
  verifyInclusionAgainstRoot,
} from '../src/index.js'
import type { ReceiptBatch, ReceiptInclusionProof } from '../src/index.js'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const h = (c: string) => c.repeat(64)
const A = h('a'), B = h('b'), C = h('c'), D = h('d'), X = h('f')

function batchOf(hashes: string[]): ReceiptBatch {
  return {
    batchId: 'test-batch', merkleRoot: buildMerkleRoot(hashes), receiptCount: hashes.length,
    receiptHashes: hashes, epoch: 0, previousBatchId: null, previousMerkleRoot: null,
    committedAt: '2026-12-14T00:00:00Z', committedBy: 'test', signature: '',
  }
}

const batch1 = batchOf([A])
const batch4 = batchOf([A, B, C, D])
const other = batchOf([A, B, C, X]) // separately constructed tree that also contains A

describe('verifyInclusionAgainstRoot', () => {
  it('accepts a valid one-receipt proof against the expected root', () => {
    const p = proveInclusion(batch1, A)
    assert.equal(verifyInclusionAgainstRoot(p, { expectedRoot: batch1.merkleRoot, expectedReceiptHash: A }), true)
  })

  it('accepts every valid multi-receipt proof against the expected root', () => {
    for (const leaf of [A, B, C, D]) {
      const p = proveInclusion(batch4, leaf)
      assert.equal(verifyInclusionAgainstRoot(p, { expectedRoot: batch4.merkleRoot, expectedReceiptHash: leaf }), true)
    }
  })

  it('rejects a valid proof from a separately constructed tree', () => {
    const p = proveInclusion(other, A)
    assert.equal(verifyInclusion(p), true, 'the proof is internally consistent')
    assert.equal(verifyInclusionAgainstRoot(p, { expectedRoot: batch4.merkleRoot, expectedReceiptHash: A }), false)
  })

  it('rejects a correct path whose claimed root was substituted', () => {
    const p = proveInclusion(batch4, A)
    const substituted = { ...p, merkleRoot: other.merkleRoot }
    assert.equal(verifyInclusionAgainstRoot(substituted, { expectedRoot: batch4.merkleRoot, expectedReceiptHash: A }), false)
    assert.equal(verifyInclusionAgainstRoot(substituted, { expectedRoot: other.merkleRoot, expectedReceiptHash: A }), false)
  })

  it('rejects a correct proof checked against an incorrect expected root', () => {
    const p = proveInclusion(batch4, A)
    assert.equal(verifyInclusionAgainstRoot(p, { expectedRoot: other.merkleRoot, expectedReceiptHash: A }), false)
  })

  it('rejects missing or malformed expectations', () => {
    const p = proveInclusion(batch4, A)
    const bad: unknown[] = [
      undefined, null, {},
      { expectedReceiptHash: A },
      { expectedRoot: '', expectedReceiptHash: A },
      { expectedRoot: 'z'.repeat(64), expectedReceiptHash: A },
      { expectedRoot: batch4.merkleRoot.toUpperCase(), expectedReceiptHash: A },
      { expectedRoot: batch4.merkleRoot + '00', expectedReceiptHash: A },
      { expectedRoot: 42, expectedReceiptHash: A },
      { expectedRoot: batch4.merkleRoot },
      { expectedRoot: batch4.merkleRoot, expectedReceiptHash: '' },
    ]
    for (const e of bad) {
      assert.doesNotThrow(() => verifyInclusionAgainstRoot(p, e as never))
      assert.equal(verifyInclusionAgainstRoot(p, e as never), false, JSON.stringify(e))
    }
  })

  it('does not read the supplied verified flag', () => {
    const p = proveInclusion(batch4, A)
    const e = { expectedRoot: batch4.merkleRoot, expectedReceiptHash: A }
    assert.equal(verifyInclusionAgainstRoot({ ...p, verified: false }, e), true)
    const broken = { ...p, proof: p.proof.map((n, i) => (i === 0 ? { ...n, hash: X } : n)), verified: true }
    assert.equal(verifyInclusionAgainstRoot(broken, e), false)
  })

  it('a valid proof for another receipt does not establish the intended receipt', () => {
    const proofForB = proveInclusion(batch4, B)
    // B really is in the batch, and the root is the authentic one.
    assert.equal(verifyInclusionAgainstRoot(proofForB, { expectedRoot: batch4.merkleRoot, expectedReceiptHash: B }), true)
    // The caller asked about A. The proof for B must not answer that question.
    assert.equal(verifyInclusionAgainstRoot(proofForB, { expectedRoot: batch4.merkleRoot, expectedReceiptHash: A }), false)
    // Relabelling the proof as A does not help: the path no longer recomputes the root.
    assert.equal(verifyInclusionAgainstRoot({ ...proofForB, receiptHash: A }, { expectedRoot: batch4.merkleRoot, expectedReceiptHash: A }), false)
  })

  it('refuses a proof whose own fields contradict the expectations', () => {
    const proofForA = proveInclusion(batch4, A)
    const e = { expectedRoot: batch4.merkleRoot, expectedReceiptHash: A }
    // The path is valid for A, but the proof claims to be about B.
    assert.equal(verifyInclusionAgainstRoot({ ...proofForA, receiptHash: B }, e), false)
    // A valid path labelled with the -1 absent sentinel is refused.
    assert.equal(verifyInclusionAgainstRoot({ ...proofForA, leafIndex: -1 }, e), false)
  })

  it('keeps the ledger rules: -1 sentinel and leafIndex 0 for an empty path', () => {
    const e = { expectedRoot: batch1.merkleRoot, expectedReceiptHash: A }
    const p = proveInclusion(batch1, A)
    for (const leafIndex of [-1, 1, Number.NaN, undefined as unknown as number]) {
      assert.equal(verifyInclusionAgainstRoot({ ...p, leafIndex }, e), false, String(leafIndex))
    }
    const absent = proveInclusion(batch4, X)
    assert.equal(verifyInclusionAgainstRoot(absent, { expectedRoot: batch4.merkleRoot, expectedReceiptHash: X }), false)
  })

  it('an empty path cannot claim membership in a multi-receipt batch', () => {
    for (const leaf of [A, B, C, D]) {
      const forged: ReceiptInclusionProof = { batchId: 'x', merkleRoot: batch4.merkleRoot, receiptHash: leaf, proof: [], leafIndex: 0, verified: true }
      assert.equal(verifyInclusionAgainstRoot(forged, { expectedRoot: batch4.merkleRoot, expectedReceiptHash: leaf }), false)
    }
  })

  it('does not authenticate batchId or a non-empty leafIndex (documented limit)', () => {
    const p = proveInclusion(batch4, B)
    const e = { expectedRoot: batch4.merkleRoot, expectedReceiptHash: B }
    assert.equal(verifyInclusionAgainstRoot({ ...p, batchId: 'some-other-batch' }, e), true)
    assert.equal(verifyInclusionAgainstRoot({ ...p, leafIndex: p.leafIndex + 7 }, e), true)
  })

  it('returns false for malformed proofs without throwing', () => {
    const e = { expectedRoot: batch4.merkleRoot, expectedReceiptHash: A }
    const p = proveInclusion(batch4, A)
    for (const bad of [null, { ...p, proof: undefined }, { ...p, proof: 'x' }, { ...p, proof: [null] }]) {
      assert.doesNotThrow(() => verifyInclusionAgainstRoot(bad as never, e))
      assert.equal(verifyInclusionAgainstRoot(bad as never, e), false)
    }
  })
})

describe('sibling position must be left or right', () => {
  // [A, B]: the proof for A has one sibling, B's leaf node, on the right.
  const pair = batchOf([A, B])
  const p = proveInclusion(pair, A)
  const e = { expectedRoot: pair.merkleRoot, expectedReceiptHash: A }
  const withPosition = (position: unknown, drop = false) => {
    const node: Record<string, unknown> = { ...p.proof[0], position }
    if (drop) delete node.position
    return { ...p, proof: [node as never] }
  }

  it('fixture: the valid proof has one right sibling', () => {
    assert.equal(p.proof.length, 1)
    assert.equal(p.proof[0].position, 'right')
  })

  const cases: Array<[string, unknown, boolean, boolean]> = [
    ['right', 'right', false, true],
    ['left', 'left', false, false],
    ['invalid', 'invalid', false, false],
    ['empty string', '', false, false],
    ['null', null, false, false],
    ['missing field', undefined, true, false],
  ]
  for (const [name, position, drop, want] of cases) {
    it(`position ${name}: ${want ? 'accepted' : 'rejected'}`, () => {
      const q = withPosition(position, drop)
      assert.equal(verifyInclusionAgainstRoot(q, e), want, 'ledger level')
      assert.equal(
        verifyMerkleProofAgainstRoot({ receiptHash: A, root: pair.merkleRoot, proof: q.proof, index: q.leafIndex }, pair.merkleRoot),
        want,
        'Merkle level',
      )
    })
  }

  it('characterization: the existing verifyInclusion still reads any non-left position as right (unchanged)', () => {
    assert.equal(verifyInclusion(withPosition('invalid')), true)
  })
})

describe('verifyMerkleProofAgainstRoot (parity with Python and Go)', () => {
  const vectors = JSON.parse(readFileSync(join(ROOT, 'tests', 'fixtures', 'receipt-ledger-inclusion', 'vectors.json'), 'utf8')).vectors

  it('gives each shared vector its expected result against the vector root', () => {
    for (const v of vectors) {
      const proof = { receiptHash: v.receiptHash, root: v.root, proof: v.proof, index: v.index }
      assert.equal(verifyMerkleProofAgainstRoot(proof, v.root), v.expected, v.name)
    }
  })

  it('ignores the proof root field: an expected-true vector fails against another root', () => {
    const wrong = createHash('sha256').update('another root').digest('hex')
    for (const v of vectors.filter((x: { expected: boolean }) => x.expected)) {
      const proof = { receiptHash: v.receiptHash, root: v.root, proof: v.proof, index: v.index }
      assert.equal(verifyMerkleProofAgainstRoot(proof, wrong), false, v.name)
      assert.equal(verifyMerkleProofAgainstRoot({ ...proof, root: wrong }, v.root), true, `${v.name} with a wrong embedded root`)
    }
  })

  it('rejects a missing or empty expected root', () => {
    const v = vectors[0]
    const proof = { receiptHash: v.receiptHash, root: v.root, proof: v.proof, index: v.index }
    assert.equal(verifyMerkleProofAgainstRoot(proof, undefined as never), false)
    assert.equal(verifyMerkleProofAgainstRoot(proof, ''), false)
  })
})

describe('existing API unchanged', () => {
  it('verifyInclusion and verifyMerkleProof keep their results', () => {
    const p = proveInclusion(batch4, C)
    assert.equal(verifyInclusion(p), true)
    assert.equal(verifyInclusion({ ...proveInclusion(other, A) }), true)
    assert.equal(verifyMerkleProof({ receiptHash: C, root: batch4.merkleRoot, proof: p.proof, index: p.leafIndex }), true)
  })
})
