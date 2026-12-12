// Copyright (c) 2026 Tymofii Pidlisnyi
// SPDX-License-Identifier: Apache-2.0
//
// Summarizes one round directory written by run-round.sh, following METHOD.md section 7:
// statistics are per repetition (nearest rank on that repetition's samples), and across
// repetitions only the list of repetition medians and their range is reported. Nothing
// is pooled or averaged across repetitions.
//
// The expected matrix comes from round.json (4 diagnostics, 4 x repetitions timing
// processes), not from whatever files exist. The round is eligible only when every
// expected process is recorded in processes.jsonl with exit 0, its output exists and
// reports no invalid point, and all runs share one runner commit, a clean tree, one
// manifest and one host. The summary is always written. The exit status is 0 only for an
// eligible round.
//
// Usage: node summarize.mjs out/<run>        (writes <dir>/summary.json)

import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'

const dir = process.argv[2]
const problems = []
const round = existsSync(join(dir, 'round.json')) ? JSON.parse(readFileSync(join(dir, 'round.json'), 'utf8')) : null
if (!round) { console.error(`${dir}: no round.json, not a run-round.sh directory`); process.exit(1) }
const records = existsSync(join(dir, 'processes.jsonl')) ? readFileSync(join(dir, 'processes.jsonl'), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) : []

const expected = []
for (const lang of ['ts', 'py']) for (const boundary of ['warm', 'parse']) expected.push({ phase: 'diagnostic', lang, boundary, rep: 0, file: `${lang}-diag-${boundary}.json` })
for (let rep = 1; rep <= round.repetitions; rep++) for (const lang of ['ts', 'py']) for (const boundary of ['warm', 'parse']) expected.push({ phase: 'timing', lang, boundary, rep, file: `${lang}-timing-${boundary}-${rep}.json` })

const processes = []
for (const e of expected) {
  const recs = records.filter(r => r.file === e.file)
  if (recs.length !== 1) { problems.push(`${e.file}: ${recs.length} process records, expected 1`); continue }
  const rec = recs[0]
  if (rec.exit !== 0) problems.push(`${e.file}: exit ${rec.exit}`)
  if (!existsSync(join(dir, e.file))) { problems.push(`${e.file}: output missing`); continue }
  const data = JSON.parse(readFileSync(join(dir, e.file), 'utf8'))
  const env = data.environment
  const invalid = data.points.filter(p => p.correctness && !p.correctness.valid_run).map(p => p.id)
  if (invalid.length) problems.push(`${e.file}: invalid points ${invalid.join(', ')}`)
  if (data.mode !== (e.phase === 'diagnostic' ? 'diagnostic' : 'timing') || data.boundary !== e.boundary) problems.push(`${e.file}: mode or boundary does not match its name`)
  processes.push({ ...e, exit: rec.exit, started: rec.started, ended: rec.ended, config: data.config, config_sha256: env.config_sha256,
    host: env.host ?? null, runner_commit: env.runner_commit, runner_dirty: env.runner_dirty, manifest_sha256: env.manifest_sha256,
    clock_overhead_ns: data.clock_overhead_ns, timer_step_min_ns: data.timer_step_min_ns ?? null, empty_operation_ns: data.empty_operation_ns,
    loadavg_start: env.loadavg_start, loadavg_end: env.loadavg_end, invalid_points: invalid, data: e.phase === 'timing' ? data : null })
}
const unexpected = records.filter(r => !expected.some(e => e.file === r.file))
if (unexpected.length) problems.push(`unexpected process records: ${unexpected.map(r => r.file).join(', ')}`)

// One identity for the whole round.
const one = (key, f) => { const v = new Set(processes.map(f)); if (v.size !== 1) problems.push(`${key} differs across processes: ${[...v].join(' | ')}`); return [...v][0] }
one('runner_commit', p => p.runner_commit)
if (processes.some(p => p.runner_dirty !== false)) problems.push('a process ran on a tree with uncommitted changes')
one('manifest_sha256', p => p.manifest_sha256)
const hostKey = one('host', p => JSON.stringify(p.host && ['hostname', 'cpu_model', 'os', 'arch'].map(k => p.host[k])))
for (const p of processes) {
  const want = round.configs[`${p.lang}-${p.boundary}`]?.sha256
  if (p.config_sha256 !== want) problems.push(`${p.file}: ran configuration ${p.config_sha256}, round.json names ${want}`)
}
if (processes.some(p => p.runner_commit !== round.runner_commit)) problems.push('a process ran at a different commit than round.json records')

// Per point rows from timing processes.
const byKey = new Map()
for (const p of processes.filter(p => p.phase === 'timing')) {
  for (const pt of p.data.points) {
    const k = `${p.lang}|${p.boundary}|${pt.id}`
    if (!byKey.has(k)) byKey.set(k, { lang: p.lang, boundary: p.boundary, id: pt.id, op: pt.op, params: pt.params, reps: [] })
    const x = byKey.get(k)
    if (pt.boundary_not_applicable) { x.not_applicable = pt.boundary_not_applicable; continue }
    x.instance_bytes = pt.instance_bytes
    x.sample_unit = pt.sample_unit ?? 'one call'
    x.reps.push({ rep: p.rep, valid_run: pt.correctness.valid_run, mismatches: pt.correctness.mismatches, calls_checked: pt.correctness.checked,
      n: pt.all.n, median: pt.all.median, p95: pt.all.p95, p99: pt.all.p99, min: pt.all.min, max: pt.all.max,
      first_use: pt.first_use ? { n: pt.first_use.n, median: pt.first_use.median, p95: pt.first_use.p95 } : null,
      repeated_median: pt.repeated?.median ?? null, empty_batch_reference: pt.empty_batch_reference?.per_call_ns ?? null,
      gc_events: pt.gc_events, gc_total_ms: pt.gc_total_ms ?? null, wall_ns: pt.wall_ns, warmup_calls: pt.warmup_calls })
  }
}
const points = [...byKey.values()].map(x => {
  if (x.not_applicable) return { lang: x.lang, boundary: x.boundary, id: x.id, op: x.op, not_applicable: x.not_applicable }
  x.reps.sort((a, b) => a.rep - b.rep)
  const med = x.reps.map(y => y.median)
  if (x.reps.length !== round.repetitions) problems.push(`${x.lang}/${x.boundary}/${x.id}: ${x.reps.length} repetitions, expected ${round.repetitions}`)
  if (med.some(v => !Number.isFinite(v) || v <= 0)) problems.push(`${x.lang}/${x.boundary}/${x.id}: nonfinite or nonpositive median`)
  return { ...x, repetition_medians_ns: med, median_range_ns: [Math.min(...med), Math.max(...med)],
    spread_of_medians: Math.max(...med) / Math.min(...med),
    first_use_medians_ns: x.reps.every(y => y.first_use) ? x.reps.map(y => y.first_use.median) : null,
    all_runs_valid: x.reps.every(y => y.valid_run) }
})

for (const p of processes) delete p.data
const summary = { directory: dir, round, host: hostKey ? JSON.parse(hostKey) && processes[0].host : null,
  matrix: { expected: expected.length, recorded: processes.length }, eligible: problems.length === 0, problems, processes, points,
  note: 'Per repetition statistics only. A point whose sample_unit is not one call reports batch means per call, not individual call latencies.' }
writeFileSync(join(dir, 'summary.json'), JSON.stringify(summary, null, 1) + '\n')
console.log(`summary: ${processes.length}/${expected.length} expected processes, ${points.length} point rows, eligible: ${summary.eligible}`)
for (const p of problems) console.log(`  problem: ${p}`)
process.exit(summary.eligible ? 0 : 1)
