// Primary (reps 1-5) against sensitivity (reps 1-4), same summary.json fields, nothing pooled.
import { readFileSync, writeFileSync } from 'node:fs'
const P = JSON.parse(readFileSync('out/round-3/summary.json')), S = JSON.parse(readFileSync('out/round-3-sensitivity-reps1-4/summary.json'))
const key = p => `${p.lang}|${p.boundary}|${p.id}`
const sm = new Map(S.points.filter(p => !p.not_applicable).map(p => [key(p), p]))
const rows = []
for (const p of P.points.filter(p => !p.not_applicable)) {
  const m = p.repetition_medians_ns, s = sm.get(key(p)).repetition_medians_ns
  if (JSON.stringify(m.slice(0, 4)) !== JSON.stringify(s)) throw new Error('reps 1-4 differ ' + key(p))
  const lo = Math.min(...s), hi = Math.max(...s), r5 = m[4]
  const med = a => { const b = [...a].sort((x, y) => x - y), n = b.length; return n % 2 ? b[(n - 1) / 2] : (b[n / 2 - 1] + b[n / 2]) / 2 }
  rows.push({ k: key(p), r5_inside: r5 >= lo && r5 <= hi, r5_vs_range: r5 > hi ? r5 / hi - 1 : r5 < lo ? r5 / lo - 1 : 0, mid5: med(m), mid4: med(s), shift: med(m) / med(s) - 1 })
}
const out = rows.filter(r => !r.r5_inside)
const big = rows.filter(r => Math.abs(r.shift) > 0.01)
const lines = [`points ${rows.length}, rep 5 outside the range of reps 1-4: ${out.length}`,
  `largest rep-5 excursion beyond that range: ${(Math.max(...rows.map(r => Math.abs(r.r5_vs_range))) * 100).toFixed(2)}%`,
  `median of repetition medians, 1-5 vs 1-4: shift over 1% in ${big.length} points, largest ${(Math.max(...rows.map(r => Math.abs(r.shift))) * 100).toFixed(2)}%`]
for (const r of out.sort((a, b) => Math.abs(b.r5_vs_range) - Math.abs(a.r5_vs_range)).slice(0, 12)) lines.push(`  outside: ${r.k} by ${(r.r5_vs_range * 100).toFixed(2)}%`)
for (const r of big) lines.push(`  shift>1%: ${r.k} ${(r.shift * 100).toFixed(2)}%`)
// Paired TS/Python ratios per repetition, same point id and boundary present in both languages
const byLang = l => new Map(P.points.filter(p => p.lang === l && !p.not_applicable).map(p => [`${p.boundary}|${p.id}`, p.repetition_medians_ns]))
const ts = byLang('ts'), py = byLang('py'); const pr = []
for (const [k, t] of ts) if (py.has(k)) { const y = py.get(k); const r = t.map((v, i) => y[i] / v); pr.push({ k, r15: [Math.min(...r), Math.max(...r)], r14: [Math.min(...r.slice(0, 4)), Math.max(...r.slice(0, 4))] }) }
const changed = pr.filter(x => Math.abs(x.r15[0] / x.r14[0] - 1) > 0.01 || Math.abs(x.r15[1] / x.r14[1] - 1) > 0.01)
lines.push(`paired Python/TypeScript ratio points: ${pr.length}; range end moved over 1% by adding rep 5: ${changed.length}`)
for (const x of changed) lines.push(`  ${x.k}: 1-4 ${x.r14.map(v => v.toFixed(2)).join(' to ')}, 1-5 ${x.r15.map(v => v.toFixed(2)).join(' to ')}`)
const all = pr.map(x => x.r15[0]); lines.push(`Python/TypeScript ratio over all paired points and reps 1-5: ${Math.min(...pr.map(x => x.r15[0])).toFixed(2)} to ${Math.max(...pr.map(x => x.r15[1])).toFixed(2)}`)
writeFileSync('out/ROUND-3-SENSITIVITY.txt', lines.join('\n') + '\n'); console.log(lines.join('\n'))
