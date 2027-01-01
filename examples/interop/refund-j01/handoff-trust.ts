// Builds the two handoff trust files for an admission run of vocab #193.
//
// OFFLINE TEST FIXTURE. The signing key is derived from a public seed, so anyone can sign with it.
// No handoff is signed in an admission-only run. These files only name the key that would sign one.
//
// Usage (from the repository root, after npm run build):
//   node_modules/.bin/tsx examples/interop/refund-j01/handoff-trust.ts --out <dir> --seed <test seed>
//     --evaluation-id <id> --selected-at <UTC> --not-before <UTC> --not-after <UTC>
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { publicKeyFromPrivate } from '../../../dist/src/index.js'
import { strictJCS } from '../../../dist/src/v2/receipt-core/jcs.js'
import { CONTRACT_REVISION, fileRef, parseArgs, sha256Hex } from './common.ts'

const a = parseArgs(process.argv.slice(2))
for (const k of ['out', 'seed', 'evaluation-id', 'selected-at', 'not-before', 'not-after']) {
  if (a[k] === undefined) throw new Error(`--${k} is required`)
}
const ms = (k: string) => {
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(a[k]) || Number.isNaN(Date.parse(a[k]))) throw new Error(`--${k}: expected YYYY-MM-DDTHH:MM:SSZ`)
  return Date.parse(a[k])
}
if (!(ms('not-before') <= ms('selected-at') && ms('selected-at') < ms('not-after'))) throw new Error('selected-at must fall inside the key validity')

const key = {
  issuer: 'aps-admission-standin', key_id: 'aps-handoff-test-1', role: 'admission-signer',
  public_key_hex: publicKeyFromPrivate(sha256Hex(`APS-J01-193-TEST-KEY-V1\0${a['seed']}\0handoff-admission`)),
  not_before: a['not-before'], not_after: a['not-after'], revoked_at: null,
}
const issuance = Buffer.from(strictJCS({
  schema: 'refund-sandbox-trust/0.1', version: '1', workflow_id: 'wf-refund-193',
  provider_namespaces: ['sim-local'], keys: [key],
}), 'utf8')
const evaluation = Buffer.from(strictJCS({
  schema: 'refund-sandbox-trust-evaluation/0.1', contract_revision: CONTRACT_REVISION, workflow_id: 'wf-refund-193',
  evaluation_id: a['evaluation-id'], selected_at: a['selected-at'],
  accepted_issuance_snapshots: [fileRef(issuance)], keys: [key],
}), 'utf8')
const out = resolve(a['out'])
mkdirSync(join(out, 'trust'), { recursive: true })
for (const [path, data] of [['trust/handoff-issuance.json', issuance], ['trust/handoff-evaluation.json', evaluation]] as const) {
  writeFileSync(join(out, path), data, { flag: 'wx' })
  process.stdout.write(`${fileRef(data)}  ${data.length}  ${path}\n`)
}
