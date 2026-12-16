// Copyright (c) 2026 Tymofii Pidlisnyi
// SPDX-License-Identifier: Apache-2.0
// Receipt Ledger — Merkle-Committed Audit Primitives (Module 23)
// ══════════════════════════════════════════════════════════════════════
// SDK retains: types, ledger factory + addReceipt mutation, Merkle
// inclusion proof primitives, signed batch verification primitives.
// MOVED to @aeoess/gateway src/sdk-migrated/core/receipt-ledger-impl.ts:
//   commitBatch — the workflow that signs a batch from the pending queue,
//   chains epochs, and mutates ledger state.
// Reuses Merkle infrastructure from attribution.ts (Layer 3).

import { verify } from '../crypto/keys.js'
import { canonicalize } from './canonical.js'
import {
  buildMerkleRoot, generateMerkleProof, verifyMerkleProof, verifyMerkleProofAgainstRoot,
} from './attribution.js'
import type { MerkleProof, MerkleProofNode } from '../types/passport.js'

// ══════════════════════════════════════
// TYPES
// ══════════════════════════════════════

export interface ReceiptBatch {
  batchId: string
  merkleRoot: string
  receiptCount: number
  receiptHashes: string[]
  epoch: number
  previousBatchId: string | null
  previousMerkleRoot: string | null
  committedAt: string
  committedBy: string
  signature: string
}

export interface ReceiptInclusionProof {
  batchId: string
  merkleRoot: string
  receiptHash: string
  proof: MerkleProofNode[]
  leafIndex: number
  verified: boolean
}

export interface ReceiptLedger {
  batches: ReceiptBatch[]
  pendingReceipts: string[]
}

export interface BatchVerification {
  valid: boolean
  errors: string[]
  signatureValid: boolean
  rootValid: boolean
  chainValid: boolean
}

export interface BatchChainVerification {
  valid: boolean
  errors: string[]
  batchCount: number
  totalReceipts: number
}

// ══════════════════════════════════════
// LEDGER PRIMITIVES (factory + queue mutation)
// ══════════════════════════════════════

export function createReceiptLedger(): ReceiptLedger {
  return { batches: [], pendingReceipts: [] }
}

export function addReceipt(ledger: ReceiptLedger, receiptHash: string): void {
  ledger.pendingReceipts.push(receiptHash)
}

// ══════════════════════════════════════
// commitBatch — moved to gateway
// ══════════════════════════════════════

export function commitBatch(_opts: {
  ledger: ReceiptLedger
  committerPrivateKey: string
  committerPublicKey: string
}): ReceiptBatch {
  throw new Error(
    'commitBatch moved to @aeoess/gateway src/sdk-migrated/core/receipt-ledger-impl.ts. ' +
    'Use ReceiptLedgerImpl from the gateway, or call signBatch/buildMerkleRoot primitives directly.'
  )
}

// ══════════════════════════════════════
// PROVE & VERIFY INCLUSION (pure primitives)
// ══════════════════════════════════════

/**
 * Build an inclusion proof for one receipt hash in a batch. `leafIndex` is the
 * informational `index` from generateMerkleProof (position in the generator's
 * sorted leaf array), or -1 when the hash is absent. `verified` reports whether
 * the generated path recomputes the root that generateMerkleProof built from
 * `batch.receiptHashes`. It is not compared with the returned `merkleRoot`
 * (`batch.merkleRoot`). It does not authenticate `leafIndex` or establish that
 * either root is trusted.
 */
export function proveInclusion(batch: ReceiptBatch, receiptHash: string): ReceiptInclusionProof {
  const merkleProof = generateMerkleProof(batch.receiptHashes, receiptHash)
  if (!merkleProof) {
    return { batchId: batch.batchId, merkleRoot: batch.merkleRoot, receiptHash, proof: [], leafIndex: -1, verified: false }
  }
  const verified = verifyMerkleProof(merkleProof)
  return { batchId: batch.batchId, merkleRoot: batch.merkleRoot, receiptHash, proof: merkleProof.proof, leafIndex: merkleProof.index, verified }
}

/**
 * Verify an inclusion proof via verifyMerkleProof against the proof's own
 * `merkleRoot`. Callers requiring membership in a committed batch must
 * independently establish that root (for example by comparing it with the
 * batch's signed root). `leafIndex` is informational and is read only for the
 * -1 absent-hash sentinel and for the empty-path case below.
 *
 * An empty path is the inclusion proof for a batch with exactly one receipt:
 * the root of that batch is the domain-separated leaf hash itself. Leaves are
 * hashed under 0x00 and internal nodes under 0x01, so without a SHA-256
 * collision the root of a batch with two or more receipts cannot equal a leaf
 * hash, and an empty path verifies only against a one-receipt root. It is accepted only with leafIndex 0.
 * Success establishes membership against the supplied root. It does not by
 * itself establish the size of the committed batch beyond what that root
 * commits to. Returns false for invalid inclusion paths and for verification
 * errors thrown by the underlying Merkle verifier.
 */
export function verifyInclusion(proof: ReceiptInclusionProof): boolean {
  if (!proof || !Array.isArray(proof.proof) || proof.leafIndex === -1) return false
  if (proof.proof.length === 0 && proof.leafIndex !== 0) return false
  const merkleProof: MerkleProof = { receiptHash: proof.receiptHash, root: proof.merkleRoot, proof: proof.proof, index: proof.leafIndex }
  try {
    return verifyMerkleProof(merkleProof)
  } catch {
    return false
  }
}

/** What the caller expects, established independently of the proof. */
export interface ExpectedInclusion {
  /** Root of the batch the caller trusts, such as the root in a batch whose signature the caller verified. */
  expectedRoot: string
  /** Hash of the receipt the caller intends to verify. */
  expectedReceiptHash: string
}

/**
 * Verify that the receipt the caller names is a leaf of the batch whose root
 * the caller supplies. The proof is untrusted input: its `receiptHash` must
 * equal `expectedReceiptHash`, its claimed `merkleRoot` must equal
 * `expectedRoot` (a proof that claims another root is refused, not
 * reinterpreted), and its path must recompute `expectedRoot`. The ledger
 * rules of verifyInclusion apply: the -1 absent sentinel is refused and an
 * empty path is accepted only with `leafIndex` 0. The supplied `verified`
 * flag is not read.
 *
 * Success establishes that the expected receipt hash is a leaf of the tree
 * with the expected root. It does not authenticate `batchId`, `leafIndex` or
 * the batch size, and it cannot tell whether the caller obtained
 * `expectedRoot` from a trusted source. The caller must independently compute
 * or establish the expected receipt hash. This function verifies inclusion of
 * that value, not the authenticity or contents of the underlying receipt.
 * Filling both expectations from the proof itself recreates the problem this
 * function exists to avoid. Returns false for missing or empty expectations,
 * invalid inclusion paths (including a sibling position other than 'left' or
 * 'right') and verification errors thrown by the underlying Merkle verifier.
 * verifyInclusion is unchanged.
 *
 * Example:
 *
 *   // The root comes from a batch you verified yourself. verifyBatch checks
 *   // the signature against batch.committedBy, so also compare that key with
 *   // the committer key you trust.
 *   const batchCheck = verifyBatch(batch)
 *   if (!batchCheck.valid || batch.committedBy !== trustedCommitterPublicKey) {
 *     throw new Error('batch not verified')
 *   }
 *   // The receipt hash comes from the receipt you hold, not from the proof.
 *   const expectedReceiptHash = hashOfTheReceiptYouHold
 *   const ok = verifyInclusionAgainstRoot(untrustedProof, {
 *     expectedRoot: batch.merkleRoot,
 *     expectedReceiptHash,
 *   })
 */
export function verifyInclusionAgainstRoot(proof: ReceiptInclusionProof, expected: ExpectedInclusion): boolean {
  if (!expected) return false
  const { expectedRoot, expectedReceiptHash } = expected
  if (typeof expectedRoot !== 'string' || expectedRoot.length === 0) return false
  if (typeof expectedReceiptHash !== 'string' || expectedReceiptHash.length === 0) return false
  if (!proof || !Array.isArray(proof.proof) || proof.leafIndex === -1) return false
  if (proof.receiptHash !== expectedReceiptHash) return false
  if (proof.merkleRoot !== expectedRoot) return false
  if (proof.proof.length === 0 && proof.leafIndex !== 0) return false
  return verifyMerkleProofAgainstRoot(
    { receiptHash: expectedReceiptHash, root: expectedRoot, proof: proof.proof, index: proof.leafIndex },
    expectedRoot,
  )
}

// ══════════════════════════════════════
// VERIFY BATCH (pure)
// ══════════════════════════════════════

export function verifyBatch(batch: ReceiptBatch, previousBatch?: ReceiptBatch | null): BatchVerification {
  const errors: string[] = []
  const expectedRoot = buildMerkleRoot(batch.receiptHashes)
  const rootValid = expectedRoot === batch.merkleRoot
  if (!rootValid) errors.push('Merkle root does not match receipt hashes')
  if (batch.receiptCount !== batch.receiptHashes.length) errors.push('Receipt count mismatch')

  const signable = {
    batchId: batch.batchId, merkleRoot: batch.merkleRoot,
    receiptCount: batch.receiptCount, epoch: batch.epoch,
    previousBatchId: batch.previousBatchId, previousMerkleRoot: batch.previousMerkleRoot,
    committedAt: batch.committedAt, committedBy: batch.committedBy,
  }
  const canonical = canonicalize(signable)
  let signatureValid = false
  try { signatureValid = verify(canonical, batch.signature, batch.committedBy) } catch { signatureValid = false }
  if (!signatureValid) errors.push('Invalid batch signature')

  let chainValid = true
  if (previousBatch) {
    if (batch.previousBatchId !== previousBatch.batchId) { chainValid = false; errors.push('Previous batch ID mismatch') }
    if (batch.previousMerkleRoot !== previousBatch.merkleRoot) { chainValid = false; errors.push('Previous Merkle root mismatch') }
    if (batch.epoch !== previousBatch.epoch + 1) { chainValid = false; errors.push(`Epoch not sequential: expected ${previousBatch.epoch + 1}, got ${batch.epoch}`) }
  } else if (previousBatch === null) {
    if (batch.previousBatchId !== null) { chainValid = false; errors.push('First batch should have null previousBatchId') }
    if (batch.epoch !== 0) { chainValid = false; errors.push('First batch should have epoch 0') }
  }

  return { valid: errors.length === 0, errors, signatureValid, rootValid, chainValid }
}

// ══════════════════════════════════════
// VERIFY BATCH CHAIN (pure)
// ══════════════════════════════════════

export function verifyBatchChain(batches: ReceiptBatch[]): BatchChainVerification {
  const errors: string[] = []
  let totalReceipts = 0
  if (batches.length === 0) return { valid: true, errors: [], batchCount: 0, totalReceipts: 0 }
  for (let i = 0; i < batches.length; i++) {
    const batch = batches[i]
    const previousBatch = i > 0 ? batches[i - 1] : null
    const result = verifyBatch(batch, previousBatch)
    if (!result.valid) {
      for (const err of result.errors) errors.push(`Batch ${i} (epoch ${batch.epoch}): ${err}`)
    }
    totalReceipts += batch.receiptCount
  }
  return { valid: errors.length === 0, errors, batchCount: batches.length, totalReceipts }
}
