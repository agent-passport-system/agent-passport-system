// Copyright (c) 2026 Tymofii Pidlisnyi
// SPDX-License-Identifier: Apache-2.0
//
// Turns the round definition (full-round-1.json) into configurations the runners can
// execute directly.
//
//   node gen/make-configs.mjs calibration full-round-1.json <out.json>
//     A short configuration over every point of the round, run on the measuring host
//     itself before the round, to measure that host's per-call cost and timer step.
//
//   node gen/make-configs.mjs run full-round-1.json <calibration-summary.json> <out-dir>
//     Four executable configurations, one per language and boundary, each point with a
//     concrete sample count computed from that host's calibration, and budget.json.
//
// Batch rule: a point whose calibration median per call is under `ticks` timer steps of
// that host is timed in batches of `size` calls. Batches have their own sampling budget,
// so the per-call sample ceiling never multiplies into batch counts.

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join } from 'node:path'

const [cmd, roundPath, a, b] = process.argv.slice(2)
const round = JSON.parse(readFileSync(roundPath, 'utf8'))
const sha = (p) => createHash('sha256').update(readFileSync(p)).digest('hex')

if (cmd === 'calibration') {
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
  writeFileSync(a, JSON.stringify(cfg, null, 2) + '\n')
  console.log(`calibration config: ${cfg.points.length} points, ${c.samples} samples each, ${c.repetitions} repetitions`)
} else if (cmd === 'run') {
  const summary = JSON.parse(readFileSync(a, 'utf8'))
  const outDir = b
  mkdirSync(outDir, { recursive: true })
  const s = round.sampling, bs = round.batch_sampling, rule = round.batch_rule
  const budget = { round: roundPath, round_sha256: sha(roundPath), calibration_summary: a, calibration_summary_sha256: sha(a), host: summary.host ?? null, configs: [] }
  for (const lang of ['ts', 'py']) {
    const procs = summary.processes.filter(p => p.lang === lang)
    const steps = procs.map(p => p.timer_step_min_ns ?? p.clock_overhead_ns.median)
    const step = Math.max(...steps)
    for (const boundary of ['warm', 'parse']) {
      const points = []
      let totalNs = 0
      for (const fp of round.points) {
        const cal = summary.points.find(p => p.lang === lang && p.boundary === boundary && p.id === fp.id)
        if (!cal) throw new Error(`calibration has no ${lang}/${boundary}/${fp.id}`)
        if (cal.not_applicable) { points.push({ id: fp.id, samples: 1 }); continue }
        const perCall = Math.max(...cal.repetition_medians_ns)
        const batched = perCall < rule.ticks * step
        const warm = lang === 'py' ? (fp.warmup_calls_py ?? round.warmup_calls_py) : (fp.warmup_calls ?? round.warmup_calls)
        let pt
        if (batched) {
          const batches = Math.min(bs.max_batches, Math.max(bs.min_batches, Math.ceil(bs.target_seconds_per_repetition * 1e9 / (perCall * rule.size))))
          pt = { id: fp.id, batch: rule.size, samples: batches }
          totalNs += Math.max(round.warmup_ms * 1e6, warm * perCall) + batches * rule.size * perCall * 1.15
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
        description: `Executable configuration for ${lang === 'ts' ? 'TypeScript' : 'Python'}, ${boundary === 'warm' ? 'prepared objects' : 'UTF-8 JSON bytes'}, generated from the host calibration. Run only with that runner and boundary.`,
        language: lang, boundary, round_sha256: sha(roundPath), calibration_summary_sha256: sha(a),
        timer_step_ns: step, batch_rule: rule,
        warmup_ms: round.warmup_ms, warmup_calls: round.warmup_calls, warmup_calls_py: round.warmup_calls_py,
        repetitions: round.repetitions, keep_raw: round.keep_raw, diagnostic_max_samples: round.diagnostic_max_samples,
        points,
      }
      const file = join(outDir, `run-${lang}-${boundary}.json`)
      writeFileSync(file, JSON.stringify(cfg, null, 2) + '\n')
      budget.configs.push({ file, timer_step_ns: step, batched: points.filter(p => p.batch).map(p => p.id),
        minutes_per_repetition: +(totalNs / 6e10).toFixed(1), minutes_all_repetitions: +(totalNs * round.repetitions / 6e10).toFixed(1) })
    }
  }
  budget.total_minutes = +budget.configs.reduce((x, c) => x + c.minutes_all_repetitions, 0).toFixed(1)
  budget.note = 'Measurement time only, estimated from this host\'s calibration, with 15 percent added for the loop, the correctness check and setup. Diagnostics add about one repetition per configuration.'
  writeFileSync(join(outDir, 'budget.json'), JSON.stringify(budget, null, 2) + '\n')
  for (const c of budget.configs) console.log(`${c.file}: step ${c.timer_step_ns} ns, batched [${c.batched.join(', ')}], ${c.minutes_all_repetitions} min`)
  console.log(`total about ${budget.total_minutes} minutes of measurement`)
} else {
  console.error('usage: make-configs.mjs calibration <round.json> <out.json> | run <round.json> <summary.json> <out-dir>'); process.exit(2)
}
