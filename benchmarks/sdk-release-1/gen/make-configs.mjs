// Copyright (c) 2026 Tymofii Pidlisnyi
// SPDX-License-Identifier: Apache-2.0
//
// Turns the round definition (full-round-1.json) into configurations the runners can
// execute directly.
//
//   node gen/make-configs.mjs calibration full-round-1.json <out.json>
//     A short configuration over every point of the round, run on the measuring host
//     itself (with run-round.sh) before the round.
//
//   node gen/make-configs.mjs run full-round-1.json <calibration.json> <calibration-summary.json> <out-dir>
//     Validates the calibration completely, then writes one executable configuration per
//     language and boundary, each point with a concrete sample count and batch setting,
//     bound to the runner commit and host of the calibration, and budget.json. Any
//     validation failure writes nothing and exits 1.
//
// Batch rule: a point whose calibration median per call is under `ticks` timer steps of
// that host is timed in batches of `size` calls. Batches have their own sampling budget,
// so the per-call sample ceiling never multiplies into batch counts.

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { execSync } from 'node:child_process'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const [cmd, ...args] = process.argv.slice(2)
const sha = (p) => createHash('sha256').update(readFileSync(p)).digest('hex')
const PARSE_NOT_APPLICABLE_OPS = new Set(['O1a', 'O3a'])
const HOST_KEYS = ['hostname', 'cpu_model', 'os', 'arch']

if (cmd === 'calibration') {
  const [roundPath, outPath] = args
  const round = JSON.parse(readFileSync(roundPath, 'utf8'))
  const c = round.calibration
  const cfg = {
    name: `${round.name}-calibration`,
    description: 'Host calibration: every point of the round, briefly, to set sample counts, batching and the budget on this host. Not for publication.',
    round_sha256: sha(roundPath),
    warmup_ms: c.warmup_ms, warmup_calls: c.warmup_calls, warmup_calls_py: c.warmup_calls_py,
    repetitions: c.repetitions, keep_raw: false, diagnostic_max_samples: c.samples,
    points: round.points.map(p => ({ id: p.id, samples: p.calibration_samples ?? c.samples,
      ...(p.calibration_warmup_calls ? { warmup_calls: p.calibration_warmup_calls, warmup_calls_py: p.calibration_warmup_calls_py } : {}) })),
  }
  writeFileSync(outPath, JSON.stringify(cfg, null, 2) + '\n')
  console.log(`calibration config: ${cfg.points.length} points, ${c.samples} samples each, ${c.repetitions} repetitions`)
  process.exit(0)
}

if (cmd !== 'run') {
  console.error('usage: make-configs.mjs calibration <round.json> <out.json> | run <round.json> <calibration.json> <summary.json> <out-dir>'); process.exit(2)
}

const [roundPath, calPath, summaryPath, outDir] = args
const round = JSON.parse(readFileSync(roundPath, 'utf8'))
const cal = JSON.parse(readFileSync(calPath, 'utf8'))
const summary = JSON.parse(readFileSync(summaryPath, 'utf8'))
const head = execSync('git rev-parse HEAD', { cwd: root }).toString().trim()
const treeDirty = execSync('git status --porcelain -- .', { cwd: root }).toString().trim().length > 0

// ---- Calibration validation. Every check runs, all failures are reported together.
const errors = []
const fail = (m) => errors.push(m)
const finitePositive = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0
const R = cal.repetitions
const calSha = sha(calPath)

if (cal.round_sha256 !== sha(roundPath)) fail('calibration configuration was made from a different round definition')
if (summary.eligible !== true || (summary.problems ?? []).length) fail(`calibration summary is not eligible: ${(summary.problems ?? []).join('; ') || 'eligible flag not true'}`)
if (summary.round?.repetitions !== R) fail(`calibration round ran ${summary.round?.repetitions} repetitions, the calibration configuration asks for ${R}`)
for (const k of ['ts-warm', 'ts-parse', 'py-warm', 'py-parse']) if (summary.round?.configs?.[k]?.sha256 !== calSha) fail(`round.json configuration ${k} is not this calibration configuration`)
if (treeDirty) fail('the working tree has uncommitted changes')

const procs = summary.processes ?? []
const wantProcs = []
for (const lang of ['ts', 'py']) for (const b of ['warm', 'parse']) wantProcs.push(['diagnostic', lang, b, 0])
for (let r = 1; r <= R; r++) for (const lang of ['ts', 'py']) for (const b of ['warm', 'parse']) wantProcs.push(['timing', lang, b, r])
for (const [phase, lang, b, r] of wantProcs) {
  const m = procs.filter(p => p.phase === phase && p.lang === lang && p.boundary === b && p.rep === r)
  if (m.length !== 1) { fail(`${phase} ${lang} ${b} repetition ${r}: ${m.length} process records, expected 1`); continue }
  const p = m[0]
  if (p.exit !== 0) fail(`${phase} ${lang} ${b} repetition ${r}: exit ${p.exit}`)
  if ((p.invalid_points ?? []).length) fail(`${phase} ${lang} ${b} repetition ${r}: invalid points ${p.invalid_points.join(', ')}`)
  if (p.config_sha256 !== calSha) fail(`${phase} ${lang} ${b} repetition ${r}: ran configuration ${p.config_sha256}, not this calibration configuration`)
  if (p.runner_commit !== head) fail(`${phase} ${lang} ${b} repetition ${r}: runner commit ${p.runner_commit}, tree is at ${head}`)
  if (p.runner_dirty !== false) fail(`${phase} ${lang} ${b} repetition ${r}: ran on a tree with uncommitted changes`)
  if (p.manifest_sha256 !== sha(join(root, 'fixtures/manifest.json'))) fail(`${phase} ${lang} ${b} repetition ${r}: fixture manifest differs from the current one`)
  if (!p.host || HOST_KEYS.some(k => typeof p.host[k] !== 'string' || !p.host[k])) fail(`${phase} ${lang} ${b} repetition ${r}: host identity incomplete`)
  if (phase === 'timing' && !finitePositive(p.timer_step_min_ns)) fail(`${phase} ${lang} ${b} repetition ${r}: timer step not a finite positive value`)
}
if (procs.length !== wantProcs.length) fail(`${procs.length} process records, expected ${wantProcs.length}`)
const hosts = new Set(procs.map(p => JSON.stringify(HOST_KEYS.map(k => p.host?.[k]))))
if (hosts.size !== 1) fail(`calibration ran on more than one host: ${[...hosts].join(' | ')}`)
const host = procs[0]?.host ? Object.fromEntries(HOST_KEYS.map(k => [k, procs[0].host[k]])) : null

const calPoint = new Map(cal.points.map(p => [p.id, p]))
for (const fp of round.points) {
  if (!calPoint.has(fp.id)) fail(`calibration configuration lacks point ${fp.id}`)
  for (const lang of ['ts', 'py']) for (const b of ['warm', 'parse']) {
    const rows = (summary.points ?? []).filter(p => p.lang === lang && p.boundary === b && p.id === fp.id)
    const tag = `${lang}/${b}/${fp.id}`
    if (rows.length !== 1) { fail(`${tag}: ${rows.length} rows in the calibration summary, expected 1`); continue }
    const row = rows[0]
    if (row.not_applicable) { if (b !== 'parse' || !PARSE_NOT_APPLICABLE_OPS.has(row.op)) fail(`${tag}: marked not applicable, which only O1a and O3a from JSON bytes may be`); continue }
    const reps = row.reps ?? []
    const repIds = reps.map(r => r.rep).sort((a, b) => a - b)
    if (JSON.stringify(repIds) !== JSON.stringify(Array.from({ length: R }, (_, i) => i + 1))) fail(`${tag}: repetitions ${JSON.stringify(repIds)}, expected 1 to ${R}`)
    const wantN = calPoint.get(fp.id)?.samples
    for (const r of reps) {
      if (r.valid_run !== true || r.mismatches !== 0) fail(`${tag} repetition ${r.rep}: verification results did not all match`)
      if (r.n !== wantN) fail(`${tag} repetition ${r.rep}: ${r.n} samples, the calibration configuration asks for ${wantN}`)
      for (const k of ['median', 'p95']) if (!finitePositive(r[k])) fail(`${tag} repetition ${r.rep}: ${k} is ${r[k]}, not a finite positive value`)
      // A minimum of 0 is a real observation: a call that finished within one timer step.
      if (typeof r.min !== 'number' || !Number.isFinite(r.min) || r.min < 0) fail(`${tag} repetition ${r.rep}: min is ${r.min}, not a finite value of at least 0`)
    }
    if (!Array.isArray(row.repetition_medians_ns) || row.repetition_medians_ns.length !== R || !row.repetition_medians_ns.every(finitePositive)) fail(`${tag}: repetition medians incomplete or not finite positive values`)
  }
}

if (errors.length) {
  console.error(`calibration rejected, ${errors.length} problem(s), nothing written:`)
  for (const e of errors.slice(0, 40)) console.error(`  ${e}`)
  if (errors.length > 40) console.error(`  ... and ${errors.length - 40} more`)
  process.exit(1)
}

// ---- Executable configurations.
mkdirSync(outDir, { recursive: true })
const s = round.sampling, bs = round.batch_sampling, rule = round.batch_rule
const budget = { round_sha256: sha(roundPath), calibration_config_sha256: calSha, calibration_summary_sha256: sha(summaryPath),
  runner_commit: head, host, configs: [] }
for (const lang of ['ts', 'py']) {
  const step = Math.max(...procs.filter(p => p.lang === lang && p.phase === 'timing').map(p => p.timer_step_min_ns))
  for (const boundary of ['warm', 'parse']) {
    const points = []
    let totalNs = 0
    for (const fp of round.points) {
      const row = summary.points.find(p => p.lang === lang && p.boundary === boundary && p.id === fp.id)
      if (row.not_applicable) { points.push({ id: fp.id, samples: 1, not_applicable_here: true }); continue }
      const perCall = Math.max(...row.repetition_medians_ns)
      const batched = perCall < rule.ticks * step
      const warm = lang === 'py' ? (fp.warmup_calls_py ?? round.warmup_calls_py) : (fp.warmup_calls ?? round.warmup_calls)
      let pt
      if (batched) {
        const batches = Math.min(bs.max_batches, Math.max(bs.min_batches, Math.ceil(bs.target_seconds_per_repetition * 1e9 / (perCall * rule.size))))
        pt = { id: fp.id, batch: rule.size, samples: batches }
        // The empty batch reference repeats the loop once more per point.
        totalNs += Math.max(round.warmup_ms * 1e6, warm * perCall) + batches * rule.size * perCall * 2.15
      } else {
        const samples = fp.samples ?? Math.min(s.max_samples, Math.max(s.min_samples, Math.ceil(s.target_seconds_per_repetition * 1e9 / perCall)))
        pt = { id: fp.id, samples }
        totalNs += Math.max(round.warmup_ms * 1e6, warm * perCall) + samples * perCall * 1.15
      }
      if (fp.warmup_calls) pt.warmup_calls = fp.warmup_calls
      if (fp.warmup_calls_py) pt.warmup_calls_py = fp.warmup_calls_py
      pt.calibration_per_call_ns = Math.round(perCall)
      points.push(pt)
    }
    const cfg = {
      name: `${round.name}-${lang}-${boundary}`,
      description: `Executable configuration for ${lang === 'ts' ? 'TypeScript' : 'Python'}, ${boundary === 'warm' ? 'prepared objects' : 'UTF-8 JSON bytes'}, generated from the host calibration. The runners refuse it for another language, boundary, runner commit or host.`,
      language: lang, boundary, runner_commit: head, host,
      round_sha256: sha(roundPath), calibration_config_sha256: calSha, calibration_summary_sha256: sha(summaryPath),
      timer_step_ns: step, batch_rule: rule,
      warmup_ms: round.warmup_ms, warmup_calls: round.warmup_calls, warmup_calls_py: round.warmup_calls_py,
      repetitions: round.repetitions, keep_raw: round.keep_raw, diagnostic_max_samples: round.diagnostic_max_samples,
      points,
    }
    const file = join(outDir, `run-${lang}-${boundary}.json`)
    writeFileSync(file, JSON.stringify(cfg, null, 2) + '\n')
    budget.configs.push({ file, sha256: sha(file), timer_step_ns: step, batched: points.filter(p => p.batch).map(p => p.id),
      minutes_per_repetition: +(totalNs / 6e10).toFixed(1), minutes_all_repetitions: +(totalNs * round.repetitions / 6e10).toFixed(1) })
  }
}
budget.total_minutes = +budget.configs.reduce((x, c) => x + c.minutes_all_repetitions, 0).toFixed(1)
budget.note = 'Measurement time only, estimated from this host\'s calibration, with 15 percent added for the loop, the correctness check and setup, and the empty batch reference for batched points. Diagnostics add about one repetition per configuration.'
writeFileSync(join(outDir, 'budget.json'), JSON.stringify(budget, null, 2) + '\n')
for (const c of budget.configs) console.log(`${c.file}: step ${c.timer_step_ns} ns, batched [${c.batched.join(', ')}], ${c.minutes_all_repetitions} min`)
console.log(`calibration accepted. host ${JSON.stringify(host)}, runner ${head.slice(0, 7)}, total about ${budget.total_minutes} minutes of measurement`)
