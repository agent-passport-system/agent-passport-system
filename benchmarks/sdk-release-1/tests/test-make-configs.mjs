// Copyright (c) 2026 Tymofii Pidlisnyi
// SPDX-License-Identifier: Apache-2.0
//
// Regression tests for the calibration validation in gen/make-configs.mjs.
//
// Builds a synthetic calibration summary that is valid for the current round definition,
// calibration configuration, fixture manifest, runner commit and host, then checks that
// the generator accepts it and rejects each defective copy without writing anything.
// The synthetic values are test inputs, not measurements. Run on a clean, committed tree,
// because the generator refuses to bind configurations to uncommitted code.
//
// Usage: node tests/test-make-configs.mjs <round.json> <calibration.json>

import { readFileSync, writeFileSync, mkdtempSync, readdirSync, existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { execSync, spawnSync } from 'node:child_process'
import { join, dirname } from 'node:path'
import { tmpdir } from 'node:os'
import os from 'node:os'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const [roundPath, calPath] = process.argv.slice(2)
const sha = (p) => createHash('sha256').update(readFileSync(p)).digest('hex')
const round = JSON.parse(readFileSync(roundPath, 'utf8'))
const cal = JSON.parse(readFileSync(calPath, 'utf8'))
const head = execSync('git rev-parse HEAD', { cwd: root }).toString().trim()
const host = { hostname: os.hostname(), cpu_model: os.cpus()[0]?.model, os: os.type(), arch: os.arch() }
const calSha = sha(calPath), manifestSha = sha(join(root, 'fixtures/manifest.json'))
const R = cal.repetitions
const manifest = JSON.parse(readFileSync(join(root, 'fixtures/manifest.json'), 'utf8'))
const opOf = Object.fromEntries(manifest.points.map(p => [p.id, p.op]))

function validSummary() {
  const proc = (phase, lang, boundary, rep) => ({ phase, lang, boundary, rep, exit: 0, config_sha256: calSha, host: { ...host },
    runner_commit: head, runner_dirty: false, manifest_sha256: manifestSha, timer_step_min_ns: 41, invalid_points: [] })
  const processes = []
  for (const lang of ['ts', 'py']) for (const b of ['warm', 'parse']) processes.push(proc('diagnostic', lang, b, 0))
  for (let r = 1; r <= R; r++) for (const lang of ['ts', 'py']) for (const b of ['warm', 'parse']) processes.push(proc('timing', lang, b, r))
  const points = []
  for (const fp of round.points) for (const lang of ['ts', 'py']) for (const b of ['warm', 'parse']) {
    const op = opOf[fp.id]
    if (b === 'parse' && (op === 'O1a' || op === 'O3a')) { points.push({ lang, boundary: b, id: fp.id, op, not_applicable: 'test' }); continue }
    const med = op === 'O3a' ? 50 : 100000
    const n = cal.points.find(p => p.id === fp.id).samples
    const reps = Array.from({ length: R }, (_, i) => ({ rep: i + 1, valid_run: true, mismatches: 0, n, median: med, p95: med * 1.1, min: med * 0.9 }))
    points.push({ lang, boundary: b, id: fp.id, op, reps, repetition_medians_ns: reps.map(r => r.median) })
  }
  const configs = Object.fromEntries(['ts-warm', 'ts-parse', 'py-warm', 'py-parse'].map(k => [k, { path: calPath, sha256: calSha }]))
  return { round: { repetitions: R, configs, runner_commit: head }, eligible: true, problems: [], processes, points }
}

const pick = (s, lang, b, id) => s.points.find(p => p.lang === lang && p.boundary === b && p.id === id)
const firstMeasured = round.points.find(p => opOf[p.id] === 'O2').id
const cases = [
  ['valid calibration', () => {}, 0],
  ['missing second repetition', (s) => {
    s.processes = s.processes.filter(p => p.rep !== 2)
    for (const p of s.points) if (p.reps) { p.reps = p.reps.filter(r => r.rep !== 2); p.repetition_medians_ns = p.reps.map(r => r.median) }
  }, 1],
  ['correctness mismatch in one repetition', (s) => { const r = pick(s, 'py', 'warm', firstMeasured).reps[0]; r.valid_run = false; r.mismatches = 3 }, 1],
  ['incorrect configuration hash', (s) => { s.processes[5].config_sha256 = '0'.repeat(64) }, 1],
  ['zero calibration median', (s) => { const p = pick(s, 'ts', 'warm', firstMeasured); p.reps[1].median = 0; p.repetition_medians_ns[1] = 0 }, 1],
  ['zero minimum with positive median (calls within one timer step)', (s) => { const p = pick(s, 'ts', 'warm', firstMeasured); p.reps[0].min = 0 }, 0],
  ['negative minimum', (s) => { const p = pick(s, 'ts', 'warm', firstMeasured); p.reps[0].min = -1 }, 1],
  ['zero p95', (s) => { const p = pick(s, 'py', 'warm', firstMeasured); p.reps[1].p95 = 0 }, 1],
  ['missing median', (s) => { const p = pick(s, 'ts', 'parse', firstMeasured); p.reps[0].median = null; p.repetition_medians_ns[0] = null }, 1],
  ['different runner commit in one process', (s) => { s.processes[6].runner_commit = 'f'.repeat(40) }, 1],
  ['different host in one process', (s) => { s.processes[7].host.cpu_model = 'Other CPU' }, 1],
  ['dirty tree in one process', (s) => { s.processes[8].runner_dirty = true }, 1],
  ['failed diagnostic process', (s) => { s.processes[1].exit = 1 }, 1],
  ['not applicable on a point that must be measured', (s) => { const p = pick(s, 'py', 'parse', firstMeasured); delete p.reps; p.not_applicable = 'x' }, 1],
  ['summary marked not eligible', (s) => { s.eligible = false; s.problems = ['test'] }, 1],
  ['missing point row', (s) => { s.points = s.points.filter(p => !(p.lang === 'ts' && p.boundary === 'warm' && p.id === firstMeasured)) }, 1],
]

let failed = 0
for (const [name, mutate, want] of cases) {
  const dir = mkdtempSync(join(tmpdir(), 'aps-bench-test-'))
  const s = validSummary(); mutate(s)
  writeFileSync(join(dir, 'summary.json'), JSON.stringify(s))
  const out = join(dir, 'configs')
  const r = spawnSync('node', [join(root, 'gen/make-configs.mjs'), 'run', roundPath, calPath, join(dir, 'summary.json'), out], { cwd: root, encoding: 'utf8' })
  const wrote = existsSync(out) ? readdirSync(out).length : 0
  const ok = r.status === want && (want === 0 ? wrote === 5 : wrote === 0)
  if (!ok) failed++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: exit ${r.status} (expected ${want}), files written ${wrote}${!ok ? `\n${r.stderr}${r.stdout}` : ''}`)
}
console.log(`${cases.length - failed}/${cases.length} cases passed`)
process.exit(failed ? 1 : 0)
