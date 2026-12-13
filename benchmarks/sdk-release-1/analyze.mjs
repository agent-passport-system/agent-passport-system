// Copyright (c) 2026 Tymofii Pidlisnyi
// SPDX-License-Identifier: Apache-2.0
//
// Writes results tables and the drift check for an eligible round, from summary.json.
// Every number is a per repetition statistic or a range over repetitions. Nothing is
// pooled across repetitions. Batch points are reported in their own tables.
//
// Drift check: for each point, the five repetition medians in execution order, the
// Spearman rank correlation between repetition number and median, and whether the
// medians rise or fall monotonically. By chance alone a given point is monotonic in one
// direction with probability 1/120 at five repetitions.
//
// Usage: node analyze.mjs out/<round>        (writes RESULTS.md and analysis.json there)

import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const dir = process.argv[2]
const s = JSON.parse(readFileSync(join(dir, 'summary.json'), 'utf8'))
if (!s.eligible) { console.error('round is not eligible; see summary.json problems'); process.exit(1) }
const runsLog = readFileSync(join(dir, 'runs.log'), 'utf8')
const machineLog = readFileSync(join(dir, 'machine.log'), 'utf8')

const us = (ns) => (ns / 1000).toFixed(2)
const nsf = (ns) => ns.toFixed(1)
const range = (a, f) => { const lo = Math.min(...a), hi = Math.max(...a); return lo === hi ? f(lo) : `${f(lo)} to ${f(hi)}` }
function spearman(y) {
  const n = y.length, rank = (a) => { const idx = a.map((v, i) => [v, i]).sort((p, q) => p[0] - q[0]); const r = new Array(n); idx.forEach(([, i], k) => { r[i] = k + 1 }); return r }
  const rx = Array.from({ length: n }, (_, i) => i + 1), ry = rank(y)
  const d2 = rx.reduce((acc, v, i) => acc + (v - ry[i]) ** 2, 0)
  return 1 - (6 * d2) / (n * (n * n - 1))
}

const rows = s.points.filter(p => !p.not_applicable)
const drift = rows.map(p => {
  const m = p.repetition_medians_ns
  const up = m.every((v, i) => i === 0 || v > m[i - 1]), down = m.every((v, i) => i === 0 || v < m[i - 1])
  return { lang: p.lang, boundary: p.boundary, id: p.id, medians_ns: m, spearman: +spearman(m).toFixed(2), monotonic: up ? 'rising' : down ? 'falling' : 'no', last_over_first: +(m[m.length - 1] / m[0]).toFixed(3) }
})

const out = []
const L = { ts: 'TypeScript, agent-passport-system 9.0.5 (npm)', py: 'Python, agent-passport-system 5.0.1 (PyPI)' }
const B = { warm: 'prepared objects', parse: 'from UTF-8 JSON bytes, decoding and parsing included' }
const host = s.host
out.push(`# Round results: ${dir}`, '', `Host: ${host?.cpu_model}, ${host?.os} ${host?.arch} (${host?.hostname}). Runner commit ${s.round.runner_commit}. ${s.round.repetitions} repetitions. Eligible: ${s.eligible}.`, '')
const ts = s.processes.filter(p => p.phase === 'timing')
out.push(`Started ${s.round.started}, ${ts.length} timing processes, first ${ts[0]?.started}, last ended ${ts[ts.length - 1]?.ended}.`, '')
for (const lang of ['ts', 'py']) {
  const pr = ts.filter(p => p.lang === lang)
  out.push(`${L[lang]}: clock read pair median ${range(pr.map(p => p.clock_overhead_ns.median), nsf)} ns, timer step ${range(pr.map(p => p.timer_step_min_ns), nsf)} ns, empty operation median ${range(pr.map(p => p.empty_operation_ns.median), nsf)} ns.`)
}
out.push('')
for (const lang of ['ts', 'py']) for (const boundary of ['warm', 'parse']) {
  const sel = s.points.filter(p => p.lang === lang && p.boundary === boundary)
  const single = sel.filter(p => !p.not_applicable && p.sample_unit === 'one call')
  const batch = sel.filter(p => !p.not_applicable && p.sample_unit !== 'one call')
  const na = sel.filter(p => p.not_applicable)
  out.push(`## ${L[lang]}, ${B[boundary]}`, '')
  out.push('Per call, microseconds. Ranges are over the repetitions. p99 only where a repetition has at least 1,000 samples. First use is one observation per measured instance.', '')
  out.push('| Point | Samples per repetition | Median | p95 | p99 | First use median (n) | GC events per repetition |', '|---|---|---|---|---|---|---|')
  for (const p of single) {
    const r = p.reps
    const p99 = r.every(x => x.p99 != null) ? range(r.map(x => x.p99), us) : 'not reported'
    const fu = p.first_use_medians_ns ? `${range(p.first_use_medians_ns, us)} (${r[0].first_use.n})` : '-'
    out.push(`| ${p.id} | ${range(r.map(x => x.n), String)} | ${range(p.repetition_medians_ns, us)} | ${range(r.map(x => x.p95), us)} | ${p99} | ${fu} | ${range(r.map(x => x.gc_events), String)} |`)
  }
  if (batch.length) {
    out.push('', 'Batch points: distribution of batch mean latency per call over 1,000 consecutive calls, nanoseconds, not individual call latencies. The empty batch reference is the same loop around a call that does nothing, measured right after the point, never subtracted.', '')
    out.push('| Point | Batches per repetition | Batch mean median | p95 | p99 | Empty batch reference median | GC events per repetition |', '|---|---|---|---|---|---|---|')
    for (const p of batch) {
      const r = p.reps
      const p99 = r.every(x => x.p99 != null) ? range(r.map(x => x.p99), nsf) : 'not reported'
      out.push(`| ${p.id} | ${range(r.map(x => x.n), String)} | ${range(p.repetition_medians_ns, nsf)} | ${range(r.map(x => x.p95), nsf)} | ${p99} | ${range(r.map(x => x.empty_batch_reference.median), nsf)} | ${range(r.map(x => x.gc_events), String)} |`)
    }
  }
  if (na.length) out.push('', `Not applicable from JSON bytes: ${na.map(p => p.id).join(', ')}.`)
  out.push('')
}
const mono = drift.filter(d => d.monotonic !== 'no')
out.push('## Drift across repetitions', '')
out.push(`${drift.length} point rows. Monotonic rising: ${drift.filter(d => d.monotonic === 'rising').length}. Monotonic falling: ${drift.filter(d => d.monotonic === 'falling').length}. Expected by chance in each direction: about ${(drift.length / 120).toFixed(1)}.`)
const lof = drift.map(d => d.last_over_first).sort((a, b) => a - b)
out.push(`Last repetition median over first, across rows: lowest ${lof[0]}, median ${lof[Math.floor(lof.length / 2)]}, highest ${lof[lof.length - 1]}.`, '')
if (mono.length) { out.push('| Row | Medians in order, ns | Spearman |', '|---|---|---|'); for (const d of mono) out.push(`| ${d.lang}/${d.boundary}/${d.id} | ${d.medians_ns.map(v => v.toFixed(0)).join(', ')} | ${d.spearman} |`); out.push('') }
const warnLines = (runsLog + machineLog).split('\n').filter(l => /warning level|CPU_Speed_Limit|Thermal/i.test(l) && !/No (thermal|performance) warning level has been recorded/.test(l))
out.push('## Machine state', '')
out.push(`Thermal or performance warnings recorded during the round: ${warnLines.length ? warnLines.length + ' lines, see machine.log' : 'none'}. Samples in machine.log: ${(machineLog.match(/^--- sample/gm) || []).length}. Power source lines not on AC: ${(runsLog + machineLog).split('\n').filter(l => /drawing from/.test(l) && !/AC Power/.test(l)).length}.`)
const loads = ts.flatMap(p => [p.loadavg_start?.[0], p.loadavg_end?.[0]]).filter(v => v != null)
out.push(`One minute load average at timing process starts and ends: ${range(loads, v => v.toFixed(2))}.`, '')
writeFileSync(join(dir, 'RESULTS.md'), out.join('\n') + '\n')
writeFileSync(join(dir, 'analysis.json'), JSON.stringify({ drift, thermal_warning_lines: warnLines }, null, 1) + '\n')
console.log(`wrote RESULTS.md and analysis.json: ${rows.length} rows, ${mono.length} monotonic, ${warnLines.length} warning lines`)
