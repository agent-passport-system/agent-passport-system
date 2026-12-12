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
// warm: calls on prepared objects. parse: each call starts from the instance's UTF-8
//   JSON bytes, so decoding and parsing are inside the timed interval.
// A point with `batch` set times that many consecutive calls per sample and reports the
//   batch mean per call. Its percentiles describe batches, not individual calls.

import { createPublicKey, verify as nodeVerify, createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execSync } from 'node:child_process'
import os from 'node:os'
import { PerformanceObserver, performance } from 'node:perf_hooks'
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

function refuse(msg) { console.error(`refusing to run: ${msg}`); process.exit(2) }
const gitHead = (() => { try { return execSync('git rev-parse HEAD', { cwd: root }).toString().trim() } catch { return null } })()
const gitDirty = (() => { try { return execSync('git status --porcelain -- .', { cwd: root }).toString().trim().length > 0 } catch { return null } })()
// Host identity, built the same way in both runners so configurations can be bound to it.
const host = { hostname: os.hostname(), cpu_model: os.cpus()[0]?.model ?? null, os: os.type(), arch: os.arch() }
const sameHost = (a, b) => ['hostname', 'cpu_model', 'os', 'arch'].every(k => a?.[k] === b?.[k])

// A generated configuration names its language, boundary, runner commit and host. Running
// it anywhere else is refused.
if (config.language !== undefined && config.language !== 'ts') refuse(`configuration is for language ${config.language}`)
if (config.boundary !== undefined && config.boundary !== boundary) refuse(`configuration is for boundary ${config.boundary}, not ${boundary}`)
if (config.runner_commit !== undefined && (config.runner_commit !== gitHead || gitDirty)) refuse(`configuration is bound to runner commit ${config.runner_commit}, tree is at ${gitHead}${gitDirty ? ' with uncommitted changes' : ''}`)
if (config.host !== undefined && !sameHost(config.host, host)) refuse(`configuration is bound to host ${JSON.stringify(config.host)}, this is ${JSON.stringify(host)}`)

// The installed package must be the one package-lock.json pins, as npm ci installs it.
const lockEntry = JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8')).packages['node_modules/agent-passport-system']
const installedEntry = (() => { try { return JSON.parse(readFileSync(join(root, 'node_modules/.package-lock.json'), 'utf8')).packages['node_modules/agent-passport-system'] } catch { return null } })()
const installedVersion = JSON.parse(readFileSync(join(root, 'node_modules/agent-passport-system/package.json'), 'utf8')).version
if (!installedEntry || installedEntry.integrity !== lockEntry.integrity || installedVersion !== lockEntry.version) refuse('node_modules does not match package-lock.json; run npm ci')

// Every point must carry a concrete sample count, either its own or the config's.
for (const cp of config.points) {
  const n = cp.samples ?? config.samples
  if (!Number.isInteger(n) || n < 1) { console.error(`point ${cp.id}: no concrete sample count in ${configPath}`); process.exit(2) }
  if (cp.batch !== undefined && (!Number.isInteger(cp.batch) || cp.batch < 2)) { console.error(`point ${cp.id}: batch must be an integer of at least 2`); process.exit(2) }
}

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
const decode = (bytes) => JSON.parse(bytes.toString('utf8'))

function fillerId(i) { return `sha256:${createHash('sha256').update(`filler:${i}`).digest('hex')}` }

// Build the per-point context: a call on prepared objects, a call from UTF-8 JSON bytes
// (absent where that boundary does not apply), and a summary of a result for checking.
function setup(point, raw, instances) {
  const op = point.op
  if (op === 'O1a') {
    const prepared = instances.map(i => ({
      key: createPublicKey({ key: Buffer.concat([SPKI_ED25519, Buffer.from(i.public_key, 'hex')]), format: 'der', type: 'spki' }),
      msg: Buffer.from(i.message, 'utf8'), sig: Buffer.from(i.signature, 'hex'),
    }))
    return { warm: (k) => nodeVerify(null, prepared[k].msg, prepared[k].key, prepared[k].sig), parse: null, check: (r) => ({ verified: r }) }
  }
  if (op === 'O1b') {
    const run = (i) => verifyReceiptV1(i.receipt, resolveReceiptKey, i.receipt.issuer === i.boundary_identity ? { boundaryIdentity: i.boundary_identity } : {})
    return { warm: (k) => run(instances[k]), parse: (k) => run(decode(raw[k])), check: (r) => ({ status: r.status }) }
  }
  if (op === 'O4') {
    const run = (i) => verifyReceiptWithDecisionV1(i.receipt, i.evidence, resolveReceiptKey,
      i.predecessor === undefined ? { boundaryIdentity: i.boundary_identity } : { boundaryIdentity: i.boundary_identity, predecessor: i.predecessor })
    return { warm: (k) => run(instances[k]), parse: (k) => run(decode(raw[k])), check: (r) => ({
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
    return { warm: (k) => run(instances[k]), parse: (k) => run(decode(raw[k])), check: (r, k) => {
      const f = r.failures[0]
      return { state: r.state, first_failure: f ? { code: f.code, index: f.index === instances[k].chain.length - 1 ? 'leaf' : f.index } : null }
    } }
  }
  if (op.startsWith('O3')) {
    const store = new InMemoryAuthorityRevocationStore()
    const size = point.store_size
    const working = instances.filter(i => i.tracked).length
    for (let f = 0; f < Math.max(0, size - working); f++) store.track(fillerId(f))
    for (const i of instances) {
      if (i.tracked) store.track(i.delegation.delegation_id)
      if (i.revocation) recordAuthorityRevocation(store, i.delegation, i.revocation, { resolveVerificationKey: resolveKey })
    }
    if (op === 'O3a') {
      const ids = instances.map(i => i.delegation.delegation_id)
      return { warm: (k) => [store.tracks(ids[k]), store.get(ids[k])], parse: null, check: (r) => ({ tracks: r[0], has_record: r[1] !== undefined }) }
    }
    if (op === 'O3b') {
      const run = (i) => verifyAuthorityRevocation(i.revocation, i.delegation, { resolveVerificationKey: resolveKey })
      return { warm: (k) => run(instances[k]), parse: (k) => run(decode(raw[k])), check: (r) => ({ state: r.state }) }
    }
    const resolver = createAuthorityRevocationResolver(store, { resolveVerificationKey: resolveKey })
    return { warm: (k) => resolver(instances[k].delegation), parse: (k) => resolver(decode(raw[k]).delegation), check: (r) => ({ resolution: r }) }
  }
  throw new Error(`unknown op ${op}`)
}

// Operations for which starting from JSON bytes is not a meaningful boundary.
const PARSE_NOT_APPLICABLE = {
  O1a: 'a bare signature check takes key, message and signature bytes, not a JSON record',
  O3a: 'store access takes an identifier already held by the caller, not a JSON record',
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
  if (!samples.length) return null
  const s = Float64Array.from(samples).sort()
  return { n: s.length, median: nearestRank(s, 0.5), p95: nearestRank(s, 0.95), p99: s.length >= 1000 ? nearestRank(s, 0.99) : null, min: s[0], max: s[s.length - 1] }
}

// GC observation. Entries are delivered asynchronously, so each measured loop records its
// start and end on the performance clock, the runner yields to the event loop after the
// loop, and only entries that started inside the interval are counted for that point.
const gcEntries = []
const gcObserver = new PerformanceObserver((list) => { for (const e of list.getEntries()) gcEntries.push({ start: e.startTime, duration: e.duration }) })
gcObserver.observe({ entryTypes: ['gc'] })
const flush = () => new Promise((r) => setImmediate(r))
async function gcIn(p0, p1) {
  await flush(); await flush()
  const inside = gcEntries.filter(e => e.start >= p0 && e.start <= p1)
  return { events: inside.length, total_ms: inside.reduce((a, e) => a + e.duration, 0) }
}

// Clock overhead: two consecutive reads. The smallest nonzero difference estimates the
// clock's step on this machine.
const overhead = []
for (let i = 0; i < 10000; i++) { const a = process.hrtime.bigint(); const b = process.hrtime.bigint(); overhead.push(Number(b - a)) }
const timerStep = Math.min(...overhead.filter(v => v > 0))

// Empty operation: the same timed loop around a call that does nothing.
const noop = (k) => k
for (let i = 0; i < 20000; i++) noop(i)
const empty = []
for (let i = 0; i < 10000; i++) { const a = process.hrtime.bigint(); const r = noop(i & 63); const b = process.hrtime.bigint(); empty.push(Number(b - a) + (r & 0)) }


const out = {
  runner: 'ts/run.mjs', mode, boundary, config: config.name,
  environment: {
    node: process.version, v8: process.versions.v8, openssl: process.versions.openssl,
    platform: `${os.type()} ${os.release()} ${os.arch()}`, cpu: os.cpus()[0]?.model, cpus: os.cpus().length,
    memory_bytes: os.totalmem(), loadavg_start: os.loadavg(),
    host,
    package: { name: 'agent-passport-system', version: installedVersion, integrity: installedEntry.integrity, matches_package_lock: true },
    package_lock_sha256: createHash('sha256').update(readFileSync(join(root, 'package-lock.json'))).digest('hex'),
    runner_commit: gitHead,
    runner_dirty: gitDirty,
    manifest_sha256: createHash('sha256').update(readFileSync(join(root, 'fixtures/manifest.json'))).digest('hex'),
    config_sha256: createHash('sha256').update(readFileSync(configPath)).digest('hex'),
    command: process.argv.join(' '),
  },
  clock_overhead_ns: stats(overhead),
  timer_step_min_ns: timerStep,
  empty_operation_ns: stats(empty),
  gc_observation: 'PerformanceObserver gc entries whose start falls inside the measured loop, collected after the loop',
  config_bound: ['language', 'boundary', 'runner_commit', 'host'].every(k => config[k] !== undefined),
  points: [],
}

for (const cp of config.points) {
  const point = manifest.points.find(p => p.id === cp.id)
  if (!point) { console.error(`point ${cp.id} is not in the fixture manifest`); process.exit(2) }
  if (boundary === 'parse' && PARSE_NOT_APPLICABLE[point.op]) {
    out.points.push({ id: point.id, op: point.op, params: point.params, boundary_not_applicable: PARSE_NOT_APPLICABLE[point.op] })
    continue
  }
  const fileBytes = readFileSync(join(root, 'fixtures', point.id, 'instances.jsonl'))
  if (createHash('sha256').update(fileBytes).digest('hex') !== point.file_sha256) refuse(`fixture ${point.id} does not match its manifest digest`)
  const raw = fileBytes.toString('utf8').split('\n').filter(Boolean).map(l => Buffer.from(l, 'utf8'))
  const instances = raw.map(b => JSON.parse(b.toString('utf8')))
  const ctx = setup(point, raw, instances)
  const call = boundary === 'warm' ? ctx.warm : ctx.parse
  const W = point.warmup_instances, M = point.measured_instances
  const B = cp.batch ?? 1
  const expected = { ...point.expected }

  // Warmup on the warmup instances only, so the first pass over the measured instances
  // is their first use in this process with an already optimized runtime.
  const tw = process.hrtime.bigint()
  let w = 0
  while (w < (cp.warmup_calls ?? config.warmup_calls) || Number(process.hrtime.bigint() - tw) < config.warmup_ms * 1e6) { call(w % W); w++ }

  let target = cp.samples ?? config.samples
  if (diag && config.diagnostic_max_samples) target = Math.min(target, config.diagnostic_max_samples)
  const calls = target * B
  const samples = new Float64Array(target)
  const results = new Array(calls)
  const instanceOf = new Uint32Array(calls)
  const keyCounts = diag ? new Uint32Array(calls) : null
  const revCounts = diag ? new Uint32Array(calls) : null
  const p0 = performance.now()
  const tStart = process.hrtime.bigint()
  if (B === 1) {
    for (let s = 0; s < target; s++) {
      const k = W + (s % M)
      if (diag) { counts.key = 0; counts.revocation = 0 }
      const t0 = process.hrtime.bigint()
      const r = call(k)
      const t1 = process.hrtime.bigint()
      samples[s] = Number(t1 - t0); results[s] = r; instanceOf[s] = k
      if (diag) { keyCounts[s] = counts.key; revCounts[s] = counts.revocation }
    }
  } else {
    for (let s = 0; s < target; s++) {
      const base = s * B
      if (diag) {
        for (let j = 0; j < B; j++) { counts.key = 0; counts.revocation = 0; const k = W + ((base + j) % M); results[base + j] = call(k); instanceOf[base + j] = k; keyCounts[base + j] = counts.key; revCounts[base + j] = counts.revocation }
        continue
      }
      const t0 = process.hrtime.bigint()
      for (let j = 0; j < B; j++) results[base + j] = call(W + ((base + j) % M))
      const t1 = process.hrtime.bigint()
      samples[s] = Number(t1 - t0) / B
      for (let j = 0; j < B; j++) instanceOf[base + j] = W + ((base + j) % M)
    }
  }
  const wallNs = Number(process.hrtime.bigint() - tStart)
  const p1 = performance.now()
  const gc = await gcIn(p0, p1)

  // Correctness, outside the timed interval: every call's result.
  let mismatches = 0; const examples = []
  for (let c = 0; c < calls; c++) {
    const m = mismatch(expected, ctx.check(results[c], instanceOf[c]))
    if (m.length) { mismatches++; if (examples.length < 3) examples.push({ call: c, instance: instanceOf[c], issues: m }) }
  }
  const entry = {
    id: point.id, op: point.op, params: point.params, expected, expected_source: point.expected_source,
    instance_bytes: point.instance_bytes, warmup_calls: w, wall_ns: wallNs, gc_events: gc.events, gc_total_ms: gc.total_ms,
    correctness: { checked: calls, mismatches, examples, valid_run: mismatches === 0 },
  }
  if (B === 1) {
    entry.sample_unit = 'one call'
    entry.first_use = stats(Array.from(samples.subarray(0, Math.min(M, target))))
    entry.repeated = target > M ? stats(Array.from(samples.subarray(M))) : null
    entry.all = stats(samples)
  } else {
    entry.sample_unit = `batch mean per call over ${B} consecutive calls`
    entry.batch = B
    entry.first_use = null
    entry.first_use_note = 'not separable in batch mode: the first batch contains the first use of every measured instance'
    entry.all = diag ? null : stats(samples)
    if (!diag) {
      // Empty batch reference for this point: the same loop, the same index computation
      // and the same result store, around a call that does nothing. Never subtracted.
      const sink = new Array(calls), es = new Float64Array(target)
      for (let s = 0; s < target; s++) {
        const base = s * B
        const t0 = process.hrtime.bigint()
        for (let j = 0; j < B; j++) sink[base + j] = noop(W + ((base + j) % M))
        const t1 = process.hrtime.bigint()
        es[s] = Number(t1 - t0) / B
      }
      entry.empty_batch_reference = { sample_unit: entry.sample_unit, per_call_ns: stats(es), checksum: sink.length }
    }
  }
  if (diag) {
    const dist = (a) => { const m = new Map(); for (const v of a) m.set(v, (m.get(v) ?? 0) + 1); return Object.fromEntries(m) }
    entry.resolver_calls = { key: dist(keyCounts), revocation: dist(revCounts) }
  }
  if (config.keep_raw && !diag) entry.raw_samples_ns = Array.from(samples)
  out.points.push(entry)
  out.checksum = (out.checksum ?? 0) + results.length
}
gcObserver.disconnect()
out.environment.loadavg_end = os.loadavg()
writeFileSync(outPath, JSON.stringify(out, null, 1) + '\n')
const bad = out.points.filter(p => p.correctness && !p.correctness.valid_run).map(p => p.id)
console.log(`${mode}/${boundary}: ${out.points.length} points, invalid runs: ${bad.length ? bad.join(', ') : 'none'}`)
process.exit(bad.length ? 1 : 0)
