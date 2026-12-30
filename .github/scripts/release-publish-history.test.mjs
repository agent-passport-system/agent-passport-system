import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import {
  PUBLISH_JOB,
  PUBLISH_STEP,
  classifyAttempt,
  combineAttempts,
  publishHistory,
} from './release-publish-history.mjs';

const job = (conclusion, over = {}) => ({
  name: PUBLISH_JOB, status: 'completed', conclusion: 'failure', runner_id: 7,
  steps: [{ name: 'Set up job', conclusion: 'success' }, { name: PUBLISH_STEP, conclusion }], ...over,
});

test('an attempt whose publish step succeeded has published, also when the run failed later', () => {
  assert.equal(classifyAttempt([job('success')]), 'published');
});

test('an attempt that never reached the publish step has not published', () => {
  assert.equal(classifyAttempt([job('skipped')]), 'never');
  assert.equal(classifyAttempt([job(null, { conclusion: 'skipped', steps: [], runner_id: 0 })]), 'never');
  assert.equal(classifyAttempt([job(null, { conclusion: 'cancelled', steps: [], runner_id: 0 })]), 'never');
});

test('everything that does not show an outcome stays unresolved', () => {
  for (const conclusion of ['failure', 'cancelled', 'timed_out', null, undefined]) {
    assert.equal(classifyAttempt([job(conclusion)]), 'unresolved');
  }
  assert.equal(classifyAttempt([job(null, { steps: [] })]), 'unresolved', 'a runner was lost');
  assert.equal(classifyAttempt([job(null, { steps: [{ name: 'renamed', conclusion: 'success' }] })]), 'unresolved');
  assert.equal(classifyAttempt([]), 'unresolved');
  assert.equal(classifyAttempt([job('skipped'), job('skipped')]), 'unresolved');
  assert.equal(classifyAttempt(undefined), 'unresolved');
});

test('one publication decides, and a confirmation counts only for the attempt it names', () => {
  const open = [{ attempt: 1, outcome: 'unresolved' }, { attempt: 2, outcome: 'never' }];
  assert.equal(combineAttempts([]), 'never');
  assert.equal(combineAttempts([...open, { attempt: 3, outcome: 'published' }], { runId: '9', confirmedAbsent: '9/1' }), 'published');
  assert.equal(combineAttempts(open, { runId: '9' }), 'unresolved');
  assert.equal(combineAttempts(open, { runId: '9', confirmedAbsent: '9/1' }), 'never');
  assert.equal(combineAttempts(open, { runId: '9', confirmedAbsent: '9/2' }), 'unresolved');
  assert.equal(combineAttempts(open, { runId: '9', confirmedAbsent: '8/1' }), 'unresolved');
  assert.equal(combineAttempts([...open, { attempt: 3, outcome: 'unresolved' }], { runId: '9', confirmedAbsent: '9/1' }), 'unresolved');
});

test('two unresolved attempts need two confirmations', () => {
  const open = [{ attempt: 1, outcome: 'unresolved' }, { attempt: 2, outcome: 'unresolved' }];
  for (const confirmedAbsent of ['9/1', '9/2', '9/1 8/2', '9/12', '']) {
    assert.equal(combineAttempts(open, { runId: '9', confirmedAbsent }), 'unresolved', confirmedAbsent);
  }
  for (const confirmedAbsent of ['9/1 9/2', '9/2,9/1', '7/1, 9/1,\n9/2 ']) {
    assert.equal(combineAttempts(open, { runId: '9', confirmedAbsent }), 'never', confirmedAbsent);
  }
});

const base = { repository: 'o/r', runId: '9', token: 't' };
const answer = (jobs, over = {}) => ({ status: 200, json: async () => ({ total_count: jobs.length, jobs }), ...over });
const quiet = { log: () => {} };

test('the first attempt asks nobody, and a later one reads every earlier attempt', async () => {
  const none = async () => { throw new Error('no request expected'); };
  assert.equal(await publishHistory({ ...base, runAttempt: '1' }, { ...quiet, fetchImpl: none }), 'never');
  const urls = [];
  const fetchImpl = async (url) => { urls.push(url); return answer([job(urls.length === 1 ? 'success' : 'skipped')]); };
  assert.equal(await publishHistory({ ...base, runAttempt: '3' }, { ...quiet, fetchImpl }), 'published');
  assert.deepEqual(urls.map((url) => /attempts\/(\d+)\/jobs/.exec(url)[1]), ['1', '2']);
});

test('an answer that is missing or incomplete stops the run', async () => {
  const run = (response) => publishHistory({ ...base, runAttempt: '2' }, { ...quiet, fetchImpl: async () => response });
  await assert.rejects(() => run({ status: 404 }), /HTTP 404; what it published is not established/);
  await assert.rejects(() => run(answer([], { json: async () => ({ total_count: 101, jobs: [] }) })), /incomplete/);
  await assert.rejects(() => publishHistory({ ...base, token: '', runAttempt: '2' }, quiet), /GH_TOKEN/);
  await assert.rejects(() => publishHistory({ ...base, runAttempt: '0' }, quiet), /GITHUB_RUN_ATTEMPT/);
});

test('the workflow publishes only when no earlier attempt could have, and the names match', () => {
  const workflow = readFileSync(new URL('../workflows/release.yml', import.meta.url), 'utf8');
  const publishJob = workflow.slice(workflow.indexOf(`\n  ${PUBLISH_JOB}:\n`));
  assert.equal(workflow.split(`- name: ${PUBLISH_STEP}\n`).length, 2);
  const step = publishJob.slice(publishJob.indexOf(`- name: ${PUBLISH_STEP}\n`)).split('\n')[1].trim();
  assert.equal(step, "if: steps.history.outputs.state == 'never' && steps.registry.outputs.state == 'absent'");
  // Without this step, or with a condition on it, a repeated run could never publish.
  // The whole step is compared, because YAML accepts the condition in any position.
  const historyStep = (text) => {
    const from = text.slice(text.indexOf('- name: Establish what earlier attempts of this run published\n'));
    return from.slice(0, from.indexOf('\n      - ')).split('\n').slice(1).map((line) => line.trim()).filter(Boolean);
  };
  const expected = [
    'id: history',
    'env:',
    'CONFIRMED_ABSENT: ${{ vars.RELEASE_CONFIRMED_ABSENT }}',
    'GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}',
    'run: node release-source/.github/scripts/release-publish-history.mjs',
  ];
  assert.deepEqual(historyStep(publishJob), expected);
  for (const line of ['        id: history\n', `        ${expected.at(-1)}\n`]) {
    const conditional = publishJob.replace(line, `${line}        if: github.run_attempt == 1\n`);
    assert.notEqual(conditional, publishJob);
    assert.notDeepEqual(historyStep(conditional), expected);
  }
  assert.ok(publishJob.includes("REQUIRE_PRESENT: ${{ steps.history.outputs.state == 'published' }}\n"));
  assert.ok(publishJob.includes("WAIT_FOR_PRESENT: ${{ steps.history.outputs.state == 'unresolved' }}\n"));
  assert.match(publishJob.slice(0, publishJob.indexOf('\n    steps:')), /\n {6}actions: read\n/);
  const order = ['release-publish-history.mjs', 'id: registry', "steps.history.outputs.state != 'never' && steps.registry.outputs.state == 'absent'", 'npm publish '];
  const at = order.map((text) => publishJob.indexOf(text));
  assert.ok(at.every((position, n) => position > (n ? at[n - 1] : 0)), at.join(' '));
  assert.ok(!publishJob.slice(0, publishJob.indexOf('\n    steps:')).includes('continue-on-error'));
});
