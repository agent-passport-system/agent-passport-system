// Copyright (c) 2026 Tymofii Pidlisnyi
// SPDX-License-Identifier: Apache-2.0
//
// TypeScript runner for the SDK benchmark. Measures agent-passport-system as installed
// from npm (see ../package.json). One process = one repetition.
//
// Usage: node ts/run.mjs <config.json> <diagnostic|timing> <warm|parse> <out.json>
//
// diagnostic: every call is checked against the fixture manifest, with resolver call
//   counts recorded per call. Timings from this mode are not published.
// timing: the same calls with nothing but the clock inside the timed interval. Every
//   result is kept and checked against the manifest after the loop.

import { createPublicKey, verify as nodeVerify, createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execSync } from 'node:child_process'
import os from 'node:os'
import { PerformanceObserver } from 'node:perf_hooks'
import {
  verifyReceiptV1, verifyReceiptWithDecisionV1, verifyAuthorityDelegationChain,
  InMemoryAuthorityRevocationStore, createAuthorityRevocationResolver,
  recordAuthorityRevocation, verifyAuthorityRevocation,
} from 'agent-passport-system'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '..')
const [configPath, mode, boundary, outPath] = process.argv.slice(2)
if (!['diagnostic', 'timing'].includes(mode) || !['warm', 'parse'].includes(boundary)) {
  console.error('usage: node ts/run.mjs <config.json> <diagnostic|timing> <warm|parse> <out.json>'); process.exit(2)
}
const config = JSON.parse(readFileSync(configPath, 'utf8'))
const manifest = JSON.parse(readFileSync(join(root, 'fixtures/manifest.json'), 'utf8'))
const NOW = manifest.evaluation_time
const keyTable = new Map(manifest.keys.map(k => [`${k.id}|${k.verification_method}`, k.public_key]))

// Resolver call counters, read only in diagnostic mode.
const counts = { key: 0, revocation: 0 }
const diag = mode === 'diagnostic'
const resolveKey = (issuer, vm) => {
  if (diag) counts.key++
  return keyTable.get(`${issuer}|${vm}`) ?? { outcome: 'not_found' }
}
const resolveReceiptKey = (signer, keyId) => {
  if (diag) counts.key++
  return keyTable.get(`${signer}|${keyId}`)
}
const SPKI_ED25519 = Buffer.from('302a300506032b6570032100', 'hex')

function fillerId(i) { return `sha256:${createHash('sha256').update(`filler:${i}`).digest('hex')}` }

// Build the per-point context and two call functions: one on parsed objects, one that
// parses the instance's JSON bytes first.
function setup(point, raw, instances) {
  const p = point.params
  const op = point.op
  if (op === 'O1a') {
    const prepared = instances.map(i => ({
      key: createPublicKey({ key: Buffer.concat([SPKI_ED25519, Buffer.from(i.public_key, 'hex')]), format: 'der', type: 'spki' }),
      msg: Buffer.from(i.message, 'utf8'), sig: Buffer.from(i.signature, 'hex'),
    }))
    const run = (x) => nodeVerify(null, x.msg, x.key, x.sig)
    return { warm: (k) => run(prepared[k]), parse: (k) => { const i = JSON.parse(raw[k]); return run({ key: createPublicKey({ key: Buffer.concat([SPKI_ED25519, Buffer.from(i.public_key, 'hex')]), format: 'der', type: 'spki' }), msg: Buffer.from(i.message, 'utf8'), sig: Buffer.from(i.signature, 'hex') }) },
      check: (r) => ({ verified: r }) }
  }
  if (op === 'O1b') {
    const run = (i) => verifyReceiptV1(i.receipt, resolveReceiptKey, i.receipt.issuer === i.boundary_identity ? { boundaryIdentity: i.boundary_identity } : {})
    return { warm: (k) => run(instances[k]), parse: (k) => run(JSON.parse(raw[k])), check: (r) => ({ status: r.status }) }
  }
  if (op === 'O4') {
    const run = (i) => verifyReceiptWithDecisionV1(i.receipt, i.evidence, resolveReceiptKey,
      i.predecessor === undefined ? { boundaryIdentity: i.boundary_identity } : { boundaryIdentity: i.boundary_identity, predecessor: i.predecessor })
    return { warm: (k) => run(instances[k]), parse: (k) => run(JSON.parse(raw[k])), check: (r) => ({
      status: r.status, boundary_identity: r.stage?.boundary_identity, signer_authority: r.receipt?.signer_authority,
      decision_ref_bound: r.decision_ref_bound, decision_output_bound: r.decision_output_bound,
      temporal_relation_valid: r.temporal_relation_valid, predecessor_bound: r.predecessor_bound,
      receipt_status: r.receipt?.status, errors: r.errors }) }
  }
  if (op === 'O2') {
    const store = new InMemoryAuthorityRevocationStore()
    for (const i of instances) {
      for (const id of i.tracked) store.track(id)
      for (const rv of i.revoked) recordAuthorityRevocation(store, i.chain[rv.delegation_index], rv.revocation, { resolveVerificationKey: resolveKey })
    }
    const inner = createAuthorityRevocationResolver(store, { resolveVerificationKey: resolveKey })
    const resolveRevocation = (d) => { if (diag) counts.revocation++; return inner(d) }
    const issuer = instances[0].trust_root_issuer
    const trustRoot = (d) => d.issuer === issuer
    const run = (i) => verifyAuthorityDelegationChain(i.chain, { now: NOW, resolveVerificationKey: resolveKey, trustRoot, resolveRevocation })
    return { warm: (k) => run(instances[k]), parse: (k) => run(JSON.parse(raw[k])), check: (r, k) => {
      const f = r.failures[0]
      return { state: r.state, first_failure: f ? { code: f.code, index: f.index === instances[k].chain.length - 1 ? 'leaf' : f.index } : null }
    } }
  }
  if (op.startsWith('O3')) {
    const store = new InMemoryAuthorityRevocationStore()
    const size = point.store_size
    const working = instances.filter(i => i.tracked).length
    for (let f = 0; f < Math.max(0, size - working); f++) store.track(fillerId(f))
    const keyOnly = resolveKey
    for (const i of instances) {
      if (i.tracked) store.track(i.delegation.delegation_id)
      if (i.revocation) recordAuthorityRevocation(store, i.delegation, i.revocation, { resolveVerificationKey: keyOnly })
    }
    if (op === 'O3a') {
      const run = (i) => [store.tracks(i.delegation.delegation_id), store.get(i.delegation.delegation_id)]
      return { warm: (k) => run(instances[k]), parse: (k) => run(JSON.parse(raw[k])), check: (r) => ({ tracks: r[0], has_record: r[1] !== undefined }) }
    }
    if (op === 'O3b') {
      const run = (i) => verifyAuthorityRevocation(i.revocation, i.delegation, { resolveVerificationKey: keyOnly })
      return { warm: (k) => run(instances[k]), parse: (k) => run(JSON.parse(raw[k])), check: (r) => ({ state: r.state }) }
    }
    const resolver = createAuthorityRevocationResolver(store, { resolveVerificationKey: keyOnly })
    return { warm: (k) => resolver(instances[k].delegation), parse: (k) => resolver(JSON.parse(raw[k]).delegation), check: (r) => ({ resolution: r }) }
  }
  throw new Error(`unknown op ${op}`)
}

// Compare an observed summary with the manifest expectation. Only the fields the
// expectation names are compared.
function mismatch(expected, observed) {
  const out = []
  for (const [k, v] of Object.entries(expected)) {
    if (k === 'errors_include') { if (!(observed.errors ?? []).includes(v)) out.push(`errors lacks ${v}`); continue }
    if (JSON.stringify(observed[k] ?? null) !== JSON.stringify(v)) out.push(`${k}: expected ${JSON.stringify(v)}, got ${JSON.stringify(observed[k] ?? null)}`)
  }
  return out
}

function nearestRank(sorted, q) { return sorted[Math.min(sorted.length - 1, Math.ceil(q * sorted.length) - 1)] }
function stats(samples) {
  const s = Float64Array.from(samples).sort()
  return { n: s.length, median: nearestRank(s, 0.5), p95: nearestRank(s, 0.95), p99: s.length >= 1000 ? nearestRank(s, 0.99) : null, min: s[0], max: s[s.length - 1] }
}

let gcEvents = 0
new PerformanceObserver((list) => { gcEvents += list.getEntries().length }).observe({ entryTypes: ['gc'] })

// Clock overhead: two consecutive reads.
const overhead = []
for (let i = 0; i < 10000; i++) { const a = process.hrtime.bigint(); const b = process.hrtime.bigint(); overhead.push(Number(b - a)) }

// Empty operation: the same timed loop around a call that does nothing, so its cost is
// the harness's own per-call cost, as distinct from the cost of two clock reads.
const noop = (k) => k
for (let i = 0; i < 20000; i++) noop(i)
const empty = []
for (let i = 0; i < 10000; i++) { const a = process.hrtime.bigint(); const r = noop(i & 63); const b = process.hrtime.bigint(); empty.push(Number(b - a) + (r & 0)) }

// Operations for which parsing JSON bytes is not a meaningful boundary: they take no
// record as input, so no parse is added to fill the matrix.
const PARSE_NOT_APPLICABLE = {
  O1a: 'a bare signature check takes key, message and signature bytes, not a JSON record',
  O3a: 'store access takes an identifier already held by the caller, not a JSON record',
}

const out = {
  runner: 'ts/run.mjs', mode, boundary, config: config.name,
  environment: {
    node: process.version, v8: process.versions.v8, openssl: process.versions.openssl,
    platform: `${os.type()} ${os.release()} ${os.arch()}`, cpu: os.cpus()[0]?.model, cpus: os.cpus().length,
    memory_bytes: os.totalmem(), loadavg_start: os.loadavg(),
    package: { name: 'agent-passport-system', version: JSON.parse(readFileSync(join(root, 'node_modules/agent-passport-system/package.json'), 'utf8')).version,
      integrity: JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8')).packages['node_modules/agent-passport-system'].integrity },
    runner_commit: (() => { try { return execSync('git rev-parse HEAD', { cwd: root }).toString().trim() } catch { return null } })(),
    runner_dirty: (() => { try { return execSync('git status --porcelain -- .', { cwd: root }).toString().trim().length > 0 } catch { return null } })(),
    manifest_sha256: createHash('sha256').update(readFileSync(join(root, 'fixtures/manifest.json'))).digest('hex'),
    command: process.argv.join(' '),
  },
  clock_overhead_ns: stats(overhead),
  empty_operation_ns: stats(empty),
  points: [],
}

for (const cp of config.points) {
  const point = manifest.points.find(p => p.id === cp.id)
  if (boundary === 'parse' && PARSE_NOT_APPLICABLE[point.op]) {
    out.points.push({ id: point.id, op: point.op, params: point.params, boundary_not_applicable: PARSE_NOT_APPLICABLE[point.op] })
    continue
  }
  const text = readFileSync(join(root, 'fixtures', point.id, 'instances.json'), 'utf8')
  const instances = JSON.parse(text)
  const raw = instances.map(i => JSON.stringify(i))
  const ctx = setup(point, raw, instances)
  const call = boundary === 'warm' ? ctx.warm : ctx.parse
  const W = point.warmup_instances, M = point.measured_instances
  const expected = { ...point.expected }

  // Warmup on the warmup instances only, so the first pass over the measured instances
  // is their first use in this process with an already optimized runtime.
  const tw = process.hrtime.bigint()
  let w = 0
  while (w < (cp.warmup_calls ?? config.warmup_calls) || Number(process.hrtime.bigint() - tw) < config.warmup_ms * 1e6) { call(w % W); w++ }

  const target = cp.samples ?? config.samples
  const samples = new Float64Array(target)
  const results = new Array(target)
  const instanceOf = new Uint32Array(target)
  const keyCounts = diag ? new Uint32Array(target) : null
  const revCounts = diag ? new Uint32Array(target) : null
  const gc0 = gcEvents
  const tStart = process.hrtime.bigint()
  for (let s = 0; s < target; s++) {
    const k = W + (s % M)
    if (diag) { counts.key = 0; counts.revocation = 0 }
    const t0 = process.hrtime.bigint()
    const r = call(k)
    const t1 = process.hrtime.bigint()
    samples[s] = Number(t1 - t0); results[s] = r; instanceOf[s] = k
    if (diag) { keyCounts[s] = counts.key; revCounts[s] = counts.revocation }
  }
  const wallNs = Number(process.hrtime.bigint() - tStart)

  // Correctness, outside the timed interval.
  let mismatches = 0; const examples = []
  for (let s = 0; s < target; s++) {
    const m = mismatch(expected, ctx.check(results[s], instanceOf[s]))
    if (m.length) { mismatches++; if (examples.length < 3) examples.push({ sample: s, instance: instanceOf[s], issues: m }) }
  }
  const firstUse = Array.from(samples.subarray(0, Math.min(M, target)))
  const repeated = Array.from(samples.subarray(Math.min(M, target)))
  const entry = {
    id: point.id, op: point.op, params: point.params, expected, expected_source: point.expected_source,
    instance_bytes: point.instance_bytes, warmup_calls: w, wall_ns: wallNs, gc_events: gcEvents - gc0,
    correctness: { checked: target, mismatches, examples, valid_run: mismatches === 0 },
    first_use: stats(firstUse), repeated: repeated.length ? stats(repeated) : null, all: stats(samples),
  }
  if (diag) {
    const dist = (a) => { const m = new Map(); for (const v of a) m.set(v, (m.get(v) ?? 0) + 1); return Object.fromEntries(m) }
    entry.resolver_calls = { key: dist(keyCounts), revocation: dist(revCounts) }
  }
  if (config.keep_raw) entry.raw_samples_ns = Array.from(samples)
  out.points.push(entry)
  // Keep a checksum over results so no result can be treated as unused.
  out.checksum = (out.checksum ?? 0) + results.length
}
out.environment.loadavg_end = os.loadavg()
writeFileSync(outPath, JSON.stringify(out, null, 1) + '\n')
const bad = out.points.filter(p => p.correctness && !p.correctness.valid_run).map(p => p.id)
console.log(`${mode}/${boundary}: ${out.points.length} points, invalid runs: ${bad.length ? bad.join(', ') : 'none'}`)
process.exit(bad.length ? 1 : 0)
