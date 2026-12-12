// Copyright (c) 2026 Tymofii Pidlisnyi
// SPDX-License-Identifier: Apache-2.0
//
// Summarizes the timing runs in one output directory, following METHOD.md section 7:
// statistics are per repetition (nearest rank on that repetition's samples), and across
// repetitions only the list of repetition medians and their range is reported. Nothing
// is pooled or averaged across repetitions. Diagnostic runs are not read.
//
// Usage: node summarize.mjs out/<run> [full-round-config.json]
// Writes <dir>/summary.json, and <dir>/budget.json when a full-round config is given.

import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const dir = process.argv[2]
const files = readdirSync(dir).filter(f => /^(ts|py)-timing-(warm|parse)-\d+\.json$/.test(f)).sort()
const runs = files.map(f => ({ file: f, lang: f.slice(0, 2), boundary: f.split('-')[2], rep: Number(f.match(/-(\d+)\.json$/)[1]), data: JSON.parse(readFileSync(join(dir, f), 'utf8')) }))

const byKey = new Map()
const processes = []
for (const r of runs) {
  processes.push({ file: r.file, lang: r.lang, boundary: r.boundary, rep: r.rep,
    clock_overhead_ns: r.data.clock_overhead_ns, empty_operation_ns: r.data.empty_operation_ns,
    loadavg_start: r.data.environment.loadavg_start, loadavg_end: r.data.environment.loadavg_end,
    runner_commit: r.data.environment.runner_commit, runner_dirty: r.data.environment.runner_dirty,
    manifest_sha256: r.data.environment.manifest_sha256,
    invalid_points: r.data.points.filter(p => p.correctness && !p.correctness.valid_run).map(p => p.id) })
  for (const p of r.data.points) {
    const k = `${r.lang}|${r.boundary}|${p.id}`
    if (!byKey.has(k)) byKey.set(k, { lang: r.lang, boundary: r.boundary, id: p.id, op: p.op, params: p.params, reps: [] })
    const e = byKey.get(k)
    if (p.boundary_not_applicable) { e.not_applicable = p.boundary_not_applicable; continue }
    e.instance_bytes = p.instance_bytes
    e.reps.push({ rep: r.rep, valid_run: p.correctness.valid_run, mismatches: p.correctness.mismatches,
      n: p.all.n, median: p.all.median, p95: p.all.p95, p99: p.all.p99, max: p.all.max,
      first_use: { n: p.first_use.n, median: p.first_use.median, p95: p.first_use.p95 },
      repeated_median: p.repeated?.median ?? null, gc_events: p.gc_events, wall_ns: p.wall_ns, warmup_calls: p.warmup_calls })
  }
}

const points = [...byKey.values()].map(e => {
  if (e.not_applicable) return { lang: e.lang, boundary: e.boundary, id: e.id, op: e.op, not_applicable: e.not_applicable }
  e.reps.sort((a, b) => a.rep - b.rep)
  const med = e.reps.map(x => x.median)
  return { ...e, repetition_medians_ns: med, median_range_ns: [Math.min(...med), Math.max(...med)],
    spread_of_medians: Math.max(...med) / Math.min(...med),
    first_use_medians_ns: e.reps.map(x => x.first_use.median), all_runs_valid: e.reps.every(x => x.valid_run) }
})

const summary = { directory: dir, files, processes, points,
  note: 'Calibration evidence from a developer machine. Not an estimate of performance on the primary Linux host. Not for publication.' }
writeFileSync(join(dir, 'summary.json'), JSON.stringify(summary, null, 1) + '\n')
console.log(`summary: ${files.length} runs, ${points.length} point rows, invalid runs: ${processes.flatMap(p => p.invalid_points.map(i => `${p.file}:${i}`)).join(', ') || 'none'}`)

// Execution budget for a proposed full round. Each full-round point names the pilot point
// whose per-call cost estimates it and a scale factor, stated in the config. The estimate
// takes the largest repetition median, so it errs toward a longer run.
if (process.argv[3]) {
  const full = JSON.parse(readFileSync(process.argv[3], 'utf8'))
  const lookup = (lang, boundary, id) => points.find(p => p.lang === lang && p.boundary === boundary && p.id === id)
  const rows = []
  let totalNs = 0
  for (const lang of ['ts', 'py']) for (const boundary of ['warm', 'parse']) for (const fp of full.points) {
    const src = lookup(lang, boundary, fp.estimate.from)
    if (!src) throw new Error(`no pilot point ${fp.estimate.from}`)
    if (src.not_applicable) { rows.push({ lang, boundary, id: fp.id, not_applicable: true }); continue }
    const perCall = src.median_range_ns[1] * fp.estimate.scale
    const target = full.sampling.target_seconds_per_repetition * 1e9
    const samples = fp.samples ?? Math.min(full.sampling.max_samples, Math.max(full.sampling.min_samples, Math.ceil(target / perCall)))
    const warmNs = Math.max(full.warmup_ms * 1e6, (lang === 'py' ? (fp.warmup_calls_py ?? full.warmup_calls_py) : (fp.warmup_calls ?? full.warmup_calls)) * perCall)
    const repNs = warmNs + samples * perCall * 1.15 // 15 percent for loop, correctness check and setup
    const ns = repNs * full.repetitions
    totalNs += ns
    rows.push({ lang, boundary, id: fp.id, from: fp.estimate.from, scale: fp.estimate.scale, per_call_ns: Math.round(perCall), samples, seconds_all_repetitions: +(ns / 1e9).toFixed(1) })
  }
  const budget = { config: process.argv[3], repetitions: full.repetitions, sampling: full.sampling, rows, total_minutes: +(totalNs / 6e10).toFixed(1),
    note: 'Estimated from the pilot on the machine that ran it. A different host changes every number; calibrate there before the full run.' }
  writeFileSync(join(dir, 'budget.json'), JSON.stringify(budget, null, 1) + '\n')
  console.log(`budget: ${rows.length} rows, about ${budget.total_minutes} minutes of measurement`)
}
