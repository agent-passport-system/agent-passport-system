// The release line decided in the authorize job of release.yml. The current major is
// released from main to npm latest. An older major is released only from its reviewed
// maintenance branch maint/<major>.x, to the dist-tag legacy-<major>, so a maintenance
// release never moves latest. These tests run the authorize script itself, taken from
// the workflow file, against a scratch repository.

import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const workflow = readFileSync(new URL('../workflows/release.yml', import.meta.url), 'utf8')

function authorizeScript() {
  const marker = '        id: verify\n        run: |\n'
  const start = workflow.indexOf(marker)
  assert.ok(start > 0, 'authorize verify step not found')
  const lines = []
  for (const line of workflow.slice(start + marker.length).split('\n')) {
    if (line.startsWith('          ') || line.trim() === '') lines.push(line.slice(10))
    else break
  }
  return lines.join('\n')
}

function scratch() {
  const root = mkdtempSync(join(tmpdir(), 'release-line-'))
  const repo = join(root, 'repo')
  const origin = join(root, 'origin.git')
  const git = (...a) => execFileSync('git', a, { cwd: repo, encoding: 'utf8' }).trim()
  execFileSync('git', ['init', '-q', '--bare', origin])
  execFileSync('git', ['init', '-q', '-b', 'trunk', repo])
  git('config', 'user.email', 't@example.invalid')
  git('config', 'user.name', 't')
  git('config', 'commit.gpgsign', 'false')
  git('config', 'tag.gpgsign', 'false')
  const commit = (version) => {
    writeFileSync(join(repo, 'package.json'), JSON.stringify({
      name: 'agent-passport-system', version,
      repository: { url: 'git+https://github.com/agent-passport-system/agent-passport-system.git' },
    }))
    git('add', 'package.json')
    git('commit', '-qm', version)
    return git('rev-parse', 'HEAD')
  }
  commit('8.2.2')
  git('tag', 'base')
  git('checkout', '-q', '-b', 'maint/8.x')
  const maint = commit('8.2.3')
  git('checkout', '-q', '-b', 'main', 'base')
  commit('9.0.0')
  const main = commit('9.0.1')
  git('checkout', '-q', '-b', 'stray', 'base')
  const stray = commit('8.2.4')
  git('checkout', '-q', '-b', 'offmaint', 'maint/8.x')
  const offMaint = commit('9.0.2')
  git('checkout', '-q', '-b', 'ahead', 'main')
  const ahead = commit('10.0.0')
  git('remote', 'add', 'origin', origin)
  git('push', '-q', 'origin', 'main', 'maint/8.x')
  const script = join(root, 'authorize.sh')
  writeFileSync(script, authorizeScript())
  const run = (sha, version) => {
    git('checkout', '-q', sha)
    git('tag', `v${version}`, sha)
    const out = join(root, `out-${version}`)
    writeFileSync(out, '')
    const r = spawnSync('bash', [script], {
      cwd: repo, encoding: 'utf8',
      env: { ...process.env, GITHUB_REF_TYPE: 'tag', GITHUB_ACTOR_ID: '171286556',
        GITHUB_REF_NAME: `v${version}`, GITHUB_SHA: sha, GITHUB_OUTPUT: out },
    })
    return { status: r.status, output: readFileSync(out, 'utf8'), log: r.stdout + r.stderr }
  }
  return { root, run, main, maint, stray, offMaint, ahead }
}

test('the authorize script decides the release line and dist-tag from reviewed branches', (t) => {
  const s = scratch()
  t.after(() => rmSync(s.root, { recursive: true, force: true }))

  const current = s.run(s.main, '9.0.1')
  assert.equal(current.status, 0, current.log)
  assert.match(current.output, /^dist_tag=latest$/m)

  const maintenance = s.run(s.maint, '8.2.3')
  assert.equal(maintenance.status, 0, maintenance.log)
  assert.match(maintenance.output, /^dist_tag=legacy-8$/m)

  const stray = s.run(s.stray, '8.2.4')
  assert.notEqual(stray.status, 0, 'an older major outside maint/8.x must be refused')
  assert.doesNotMatch(stray.output, /dist_tag=/)

  const offMaint = s.run(s.offMaint, '9.0.2')
  assert.notEqual(offMaint.status, 0, 'the current major outside main must be refused')

  const ahead = s.run(s.ahead, '10.0.0')
  assert.notEqual(ahead.status, 0, 'a major above main must be refused')
  assert.match(ahead.log, /above main's major/)
})

test('publication passes the decided dist-tag explicitly and checks it afterwards', () => {
  assert.match(workflow, /dist_tag: \$\{\{ steps\.verify\.outputs\.dist_tag \}\}/)
  const publish = /npm publish "\.\/\$TARBALL"[^\n]*/.exec(workflow)
  assert.ok(publish, 'npm publish line not found')
  assert.match(publish[0], /--tag "\$DIST_TAG"/)
  assert.match(workflow, /\^\(latest\|legacy-\[0-9\]\+\)\$/)
  assert.match(workflow, /Verify the npm dist-tag points at this version/)
  assert.doesNotMatch(workflow, /publishConfig['"]?\s*:/)
})
