// Copyright (c) 2026 Tymofii Pidlisnyi
// SPDX-License-Identifier: Apache-2.0
//
// Summarizes the timing runs in one output directory, following METHOD.md section 7:
// statistics are per repetition (nearest rank on that repetition's samples), and across
// repetitions only the list of repetition medians and their range is reported. Nothing
// is pooled or averaged across repetitions. Diagnostic runs are not read.
//
// Usage: node summarize.mjs out/<run>        (writes <dir>/summary.json)

import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const dir = process.argv[2]
const files = readdirSync(dir).filter(f => /^(ts|py)-timing-(warm|parse)-\d+\.json$/.test(f)).sort()
const runs = files.map(f => ({ file: f, lang: f.slice(0, 2), boundary: f.split('-')[2], rep: Number(f.match(/-(\d+)\.json$/)[1]), data: JSON.parse(readFileSync(join(dir, f), 'utf8')) }))

const byKey = new Map()
const processes = []
for (const r of runs) {
  const e = r.data.environment
  processes.push({ file: r.file, lang: r.lang, boundary: r.boundary, rep: r.rep, config: r.data.config,
    clock_overhead_ns: r.data.clock_overhead_ns, timer_step_min_ns: r.data.timer_step_min_ns ?? null,
    empty_operation_ns: r.data.empty_operation_ns, empty_batch: r.data.empty_batch ?? null,
    cpu: e.cpu ?? e.processor ?? null, platform: e.platform, loadavg_start: e.loadavg_start, loadavg_end: e.loadavg_end,
    runner_commit: e.runner_commit, runner_dirty: e.runner_dirty, manifest_sha256: e.manifest_sha256, config_sha256: e.config_sha256 ?? null,
    invalid_points: r.data.points.filter(p => p.correctness && !p.correctness.valid_run).map(p => p.id) })
  for (const p of r.data.points) {
    const k = `${r.lang}|${r.boundary}|${p.id}`
    if (!byKey.has(k)) byKey.set(k, { lang: r.lang, boundary: r.boundary, id: p.id, op: p.op, params: p.params, reps: [] })
    const x = byKey.get(k)
    if (p.boundary_not_applicable) { x.not_applicable = p.boundary_not_applicable; continue }
    x.instance_bytes = p.instance_bytes
    x.sample_unit = p.sample_unit ?? 'one call'
    x.reps.push({ rep: r.rep, valid_run: p.correctness.valid_run, mismatches: p.correctness.mismatches, calls_checked: p.correctness.checked,
      n: p.all.n, median: p.all.median, p95: p.all.p95, p99: p.all.p99, max: p.all.max,
      first_use: p.first_use ? { n: p.first_use.n, median: p.first_use.median, p95: p.first_use.p95 } : null,
      repeated_median: p.repeated?.median ?? null, gc_events: p.gc_events, gc_total_ms: p.gc_total_ms ?? null,
      wall_ns: p.wall_ns, warmup_calls: p.warmup_calls })
  }
}

const points = [...byKey.values()].map(x => {
  if (x.not_applicable) return { lang: x.lang, boundary: x.boundary, id: x.id, op: x.op, not_applicable: x.not_applicable }
  x.reps.sort((a, b) => a.rep - b.rep)
  const med = x.reps.map(y => y.median)
  return { ...x, repetition_medians_ns: med, median_range_ns: [Math.min(...med), Math.max(...med)],
    spread_of_medians: Math.max(...med) / Math.min(...med),
    first_use_medians_ns: x.reps.every(y => y.first_use) ? x.reps.map(y => y.first_use.median) : null,
    all_runs_valid: x.reps.every(y => y.valid_run) }
})

const summary = { directory: dir, files, processes, points,
  note: 'Per repetition statistics only. A point whose sample_unit is not one call reports batch means per call, not individual call latencies.' }
writeFileSync(join(dir, 'summary.json'), JSON.stringify(summary, null, 1) + '\n')
console.log(`summary: ${files.length} runs, ${points.length} point rows, invalid runs: ${processes.flatMap(p => p.invalid_points.map(i => `${p.file}:${i}`)).join(', ') || 'none'}`)
