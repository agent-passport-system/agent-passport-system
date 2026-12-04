// Copyright (c) 2026 Tymofii Pidlisnyi
// SPDX-License-Identifier: Apache-2.0
//
// node --test suite for the frozen Liu composition vectors.
//
// The vectors in vectors/ carry issued_at 2026-07-18 and are kept byte for byte.
// Two later requirements make the current SDK reject them: valid_until in
// CoreDecisionOutputV1 (4.3.0) and the sha256:<64 hex> delegation_ref form (7.0.0).
// This suite therefore checks three separate things.
//   1. pins the committed bytes by digest, so the frozen set cannot change silently
//   2. recomputes the historical digests and signatures with independent-verify.mjs,
//      which imports no SDK code, and runs tamper cases through it and through the
//      SDK verify path
//   3. pins the current SDK's rejection of the historical records and of their
//      four-member decision output, so a validator change that starts accepting
//      them fails here instead of passing unnoticed
// Passing establishes consistency with the historical construction and the fixture
// keys. It does not establish validity under the current receipt profile, and the
// standalone verifier is our own code, so it is not an external reproduction.
// The committed vectors are not modified. Tamper cases run on temporary copies or
// in-memory clones, and temporary copies are removed after each case. The suite
// does not run emit-vectors.ts, which cannot reproduce these records through the
// current SDK.

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { verifyReceiptV1 } from '../../src/v2/receipt-core/receipt.js'
import { validateCoreDecisionOutputV1 } from '../../src/v2/receipt-core/decision-ref.js'
import type { JsonValue, ReceiptV1 } from '../../src/v2/receipt-core/types.js'
import { verifyRevocationObservation } from '../../src/v2/revocation-enforcement/observation.js'
import type { SignedRevocationObservation } from '../../src/v2/revocation-enforcement/types.js'
import { verifyObservationVector } from './verify-vectors.js'

const HERE = dirname(fileURLToPath(import.meta.url))
const VERIFIER = join(HERE, 'independent-verify.mjs')
const load = (...p: string[]): unknown => JSON.parse(readFileSync(join(HERE, ...p), 'utf8'))
const sha256File = (...p: string[]): string =>
  createHash('sha256').update(readFileSync(join(HERE, ...p))).digest('hex')
const flipHexNibble = (hex: string, at: number): string =>
  hex.slice(0, at) + ((parseInt(hex[at], 16) ^ 0x1).toString(16)) + hex.slice(at + 1)

// SHA-256 of each committed file as it stands at main 876749a. The records carry
// issued_at 2026-07-18T19:30:00.000Z.
const FROZEN: Record<string, string> = {
  'v1-permit/input.json': '3dab8fd7e90ebf352191907330b18e4a6882178e67e3fb7968379df18caa5557',
  'v1-permit/keys.json': 'b456bb5022511e8c871ba26f5cd855955c388b81b0edbba92078e0860f13f433',
  'v1-permit/record.json': '89ac63b1edad7753bf7775304402c1100a4f7aa2ef7494068e29df39b8ddf217',
  'v2-denial/input.json': 'ef4e3e26f9394d2b5f24ad631c8242a28259667e0496bbf3454d1c365df374ab',
  'v2-denial/keys.json': 'b456bb5022511e8c871ba26f5cd855955c388b81b0edbba92078e0860f13f433',
  'v2-denial/record.json': '3506259f9a1e50b9424f53ca0ff8d3638a2893a2259e1243df4a1536a2d53891',
  'v3-observation/input.json': '7383cc88422a87d509a50417b723ae7b489c15c64a55efc29d201501a34eee4f',
  'v3-observation/record.json': '3680253516835ac8577215ecc9a1790bb65905e984d5b3da2589b235f7310ae4',
}

/** Every file under vectors/, as forward-slash paths relative to vectors/, sorted. */
function vectorInventory(dir = join(HERE, 'vectors'), prefix = ''): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(e =>
    e.isDirectory() ? vectorInventory(join(dir, e.name), `${prefix}${e.name}/`)
      : e.isFile() ? [`${prefix}${e.name}`] : [`${prefix}${e.name} (not a regular file)`]).sort()
}

/** Run independent-verify.mjs. A spawn error, a signal or a timeout throws with stderr
 *  attached, so an infrastructure failure is not mistaken for a verification result. */
function runVerifier(root?: string): { status: number; lines: string[] } {
  const res = spawnSync(process.execPath, root ? [VERIFIER, root] : [VERIFIER],
    { encoding: 'utf8', timeout: 30_000 })
  const stderr = (res.stderr ?? '').trim()
  if (res.error) throw new Error(`independent-verify.mjs did not run: ${res.error.message}\n${stderr}`)
  if (res.signal !== null || res.status === null) {
    throw new Error(`independent-verify.mjs terminated by ${res.signal ?? 'unknown cause'}\n${stderr}`)
  }
  if (res.status !== 0 && res.status !== 1) {
    throw new Error(`independent-verify.mjs exited ${res.status}, expected 0 or 1\n${stderr}`)
  }
  // stderr lines are kept, prefixed, so a crash inside the verifier shows in the
  // assertion message instead of reading as a missing PASS or FAIL line.
  const lines = res.stdout.split('\n').filter(Boolean)
  if (stderr) lines.push(...stderr.split('\n').map(l => `stderr: ${l}`))
  return { status: res.status, lines }
}

/** Copy the vectors to a temporary root, apply one mutation, run the independent verifier. */
function verifyMutated(file: string, mutate: (record: Record<string, any>) => void) {
  const root = mkdtempSync(join(tmpdir(), 'liu-tamper-'))
  try {
    cpSync(join(HERE, 'vectors'), join(root, 'vectors'), { recursive: true })
    const path = join(root, 'vectors', file)
    const record = JSON.parse(readFileSync(path, 'utf8'))
    mutate(record)
    writeFileSync(path, JSON.stringify(record, null, 1) + '\n')
    return runVerifier(root)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

function sdkKeyResolver(vector: string) {
  const keys = load('vectors', vector, 'keys.json') as { signer: string; key_id: string; public_key_hex: string }
  return (signer: string, keyId: string): string | undefined =>
    signer === keys.signer && keyId === keys.key_id ? keys.public_key_hex : undefined
}

describe('liu composition vectors: frozen historical set', () => {
  it('vectors/ holds exactly the frozen files, each byte-identical', () => {
    assert.deepEqual(vectorInventory(), Object.keys(FROZEN).sort())
    for (const [file, digest] of Object.entries(FROZEN)) {
      assert.equal(sha256File('vectors', ...file.split('/')), digest, `vectors/${file} changed`)
    }
  })

  it('independent verifier passes every historical check', () => {
    const { status, lines } = runVerifier()
    assert.equal(status, 0, lines.join('\n'))
    assert.equal(lines.filter(l => l.startsWith('PASS ')).length, 17, lines.join('\n'))
    assert.equal(lines.filter(l => l.startsWith('FAIL ')).length, 0, lines.join('\n'))
  })

  it('v1 permit records an allow tied to the evidence and chain state', () => {
    const receipt = load('vectors', 'v1-permit', 'record.json') as ReceiptV1
    assert.equal(receipt.receipt_type, 'policy-decision')
    assert.equal(receipt.result.decision, 'allow')
    assert.deepEqual(receipt.result.narrowed_subset, ['inventory_check'])
    assert.ok(receipt.decision_ref, 'decision_ref present')
    assert.equal(receipt.evidence_refs.length, 2)
  })

  it('v2 denial records the subset violation, not a generic deny', () => {
    const receipt = load('vectors', 'v2-denial', 'record.json') as ReceiptV1
    assert.equal(receipt.receipt_type, 'policy-decision')
    assert.equal(receipt.result.decision, 'deny')
    assert.equal(receipt.result.reason, 'requested_action_outside_narrowed_subset')
    assert.equal(receipt.result.requested_action, 'cart_add')
    assert.deepEqual(receipt.result.narrowed_subset, ['inventory_check'])
    assert.ok(!(receipt.result.narrowed_subset as string[]).includes(receipt.result.requested_action as string))
  })

  it('v3 observation carries the SET reference and the deny that followed, and verifies through the SDK', () => {
    const record = load('vectors', 'v3-observation', 'record.json') as SignedRevocationObservation
    assert.equal(record.status_source.kind, 'set')
    assert.equal(record.decision.effect, 'deny')
    assert.equal(record.maximum_staleness_ms, 300000)
    assert.equal(record.affected_scope, 'inventory_check')
    const res = verifyObservationVector()
    assert.equal(res.valid, true, res.detail)
  })
})

describe('liu composition vectors: tamper cases through the independent verifier', () => {
  it('flipping one signature nibble on the permit receipt fails loud', () => {
    const { status, lines } = verifyMutated('v1-permit/record.json', r => {
      r.signatures[0].value = flipHexNibble(r.signatures[0].value, 3)
    })
    assert.equal(status, 1)
    assert.ok(lines.includes('FAIL v1-permit signature by test-key-1'), lines.join('\n'))
    assert.ok(lines.includes('PASS v1-permit receipt_id recomputes'), 'signatures sit outside the receipt_id preimage')
  })

  it('mutating one evidence_refs digest breaks the receipt_id, the signature and the tie-back', () => {
    const { status, lines } = verifyMutated('v1-permit/record.json', r => {
      r.evidence_refs[0].sha256 = flipHexNibble(r.evidence_refs[0].sha256, 0)
    })
    assert.equal(status, 1)
    for (const want of [
      'FAIL v1-permit receipt_id recomputes',
      'FAIL v1-permit signature by test-key-1',
      'FAIL v1-permit authorization_details digest ties back to input.json',
    ]) assert.ok(lines.includes(want), `${want}\n${lines.join('\n')}`)
  })

  it('changing the denied action breaks the action_ref recomputation', () => {
    const { status, lines } = verifyMutated('v2-denial/input.json', i => {
      i.rego_decision_context.evaluated_input.action = 'inventory_check'
    })
    assert.equal(status, 1)
    assert.ok(lines.includes('FAIL v2-denial action_ref recomputes from input.json'), lines.join('\n'))
  })

  it('flipping one signature nibble on the observation fails loud', () => {
    const { status, lines } = verifyMutated('v3-observation/record.json', r => {
      r.signature = flipHexNibble(r.signature, 5)
    })
    assert.equal(status, 1)
    assert.ok(lines.some(l => l.startsWith('FAIL v3-observation signature')), lines.join('\n'))
  })
})

describe('liu composition vectors: tamper cases through the SDK verify path', () => {
  // v3 is the one record the current SDK still accepts, so its signature check is
  // exercised here directly. The standalone verifier case above does not replace it.
  it('flipping one signature nibble on the observation is rejected by verifyRevocationObservation', () => {
    const record = structuredClone(load('vectors', 'v3-observation', 'record.json')) as SignedRevocationObservation
    assert.equal(verifyRevocationObservation(record, { expectedObserverKey: record.observer_key }).valid, true)
    record.signature = flipHexNibble(record.signature, 5)
    const res = verifyRevocationObservation(record, { expectedObserverKey: record.observer_key })
    assert.equal(res.valid, false)
  })
})

describe('liu composition vectors: current SDK rejects the historical format', () => {
  for (const vector of ['v1-permit', 'v2-denial'] as const) {
    it(`${vector} is refused on its delegation_ref form`, () => {
      const receipt = load('vectors', vector, 'record.json') as ReceiptV1
      const res = verifyReceiptV1(receipt, sdkKeyResolver(vector))
      assert.equal(res.valid, false)
      assert.ok(res.errors.includes('ReceiptV1: delegation_ref'), `errors: ${res.errors.join(',')}`)
    })
  }

  it('the four-member historical decision output is refused for missing valid_until', () => {
    // The permit output exactly as README.md "Construction of action_ref and
    // decision_ref" defines it for v1. The authority ref value does not matter
    // here, only that the shape lacks valid_until.
    const historical = {
      profile: 'aps-core-decision-output-v1', verdict: 'permit',
      effective_authority_ref: '0'.repeat(64), constraints: ['inventory_check'],
    }
    assert.throws(() => validateCoreDecisionOutputV1(historical as unknown as JsonValue),
      /CoreDecisionOutputV1: missing field valid_until/)
  })
})
