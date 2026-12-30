#!/usr/bin/env node

// What earlier attempts of this release run did about publication. A version that npm
// does not show is no answer to that, because npm can accept a version and take
// longer to serve it. GitHub records how the publish step of every attempt ended:
//
//   never       no earlier attempt started the publish step. This one may publish.
//   published   an earlier attempt published. This one only verifies.
//   unresolved  the step started and did not succeed, or that cannot be established.
//               npm may or may not have the version, so nothing is published until
//               someone has looked.
//
// To settle an unresolved attempt after confirming with npm that it never received the
// version, a maintainer adds "<run id>/<attempt>" to the repository variable
// RELEASE_CONFIRMED_ABSENT and runs the workflow again. Each entry counts for the
// attempt it names. Several are separated by spaces or commas, and earlier entries
// stay, because a later attempt can be unresolved as well.

import { appendFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const PUBLISH_JOB = 'publish';
export const PUBLISH_STEP = 'Publish the exact tarball through Trusted Publishing';

/** How one earlier attempt ended, from the jobs GitHub lists for it. */
export function classifyAttempt(jobs) {
  if (!Array.isArray(jobs)) return 'unresolved';
  const found = jobs.filter((job) => job?.name === PUBLISH_JOB);
  if (found.length !== 1) return 'unresolved';
  const [job] = found;
  if (job.conclusion === 'skipped') return 'never';
  const steps = Array.isArray(job.steps) ? job.steps : [];
  // Cancelled while it waited for a runner.
  if (job.status === 'completed' && steps.length === 0 && !job.runner_id) return 'never';
  const step = steps.filter((entry) => entry?.name === PUBLISH_STEP);
  if (step.length !== 1) return 'unresolved';
  if (step[0].conclusion === 'success') return 'published';
  if (step[0].conclusion === 'skipped') return 'never';
  return 'unresolved';
}

/** One publication anywhere decides. Otherwise one open attempt does. */
export function combineAttempts(attempts, { runId, confirmedAbsent = '' } = {}) {
  if (attempts.some(({ outcome }) => outcome === 'published')) return 'published';
  const confirmed = new Set((confirmedAbsent ?? '').split(/[\s,]+/));
  const open = attempts.filter(({ attempt, outcome }) => outcome === 'unresolved'
    && !confirmed.has(`${runId}/${attempt}`));
  return open.length > 0 ? 'unresolved' : 'never';
}

async function listJobs({ repository, runId, attempt, token, fetchImpl }) {
  const url = `https://api.github.com/repos/${repository}/actions/runs/${runId}/attempts/${attempt}/jobs?per_page=100`;
  const response = await fetchImpl(url, {
    headers: {
      accept: 'application/vnd.github+json',
      authorization: `Bearer ${token}`,
      'user-agent': 'agent-passport-system-release-guard',
      'x-github-api-version': '2026-03-10',
    },
    redirect: 'error',
    signal: AbortSignal.timeout(15_000),
  });
  if (response.status !== 200) {
    throw new Error(`job lookup for attempt ${attempt} returned HTTP ${response.status}; what it published is not established`);
  }
  const document = await response.json();
  if (!Array.isArray(document?.jobs) || document.jobs.length !== document.total_count) {
    throw new Error(`job lookup for attempt ${attempt} is incomplete; what it published is not established`);
  }
  return document.jobs;
}

export async function publishHistory({ repository, runId, runAttempt, token, confirmedAbsent }, {
  fetchImpl = fetch,
  log = console.log,
} = {}) {
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository ?? '')) throw new Error('invalid GITHUB_REPOSITORY');
  if (!/^[1-9][0-9]*$/.test(runId ?? '')) throw new Error('invalid GITHUB_RUN_ID');
  if (!/^[1-9][0-9]*$/.test(runAttempt ?? '')) throw new Error('invalid GITHUB_RUN_ATTEMPT');
  const attempts = [];
  for (let attempt = 1; attempt < Number(runAttempt); attempt += 1) {
    if (!token) throw new Error('GH_TOKEN is required');
    const outcome = classifyAttempt(await listJobs({ repository, runId, attempt, token, fetchImpl }));
    log(`attempt ${attempt}: ${outcome}`);
    attempts.push({ attempt, outcome });
  }
  return combineAttempts(attempts, { runId, confirmedAbsent });
}

async function main() {
  const env = process.env;
  const state = await publishHistory({
    repository: env.GITHUB_REPOSITORY,
    runId: env.GITHUB_RUN_ID,
    runAttempt: env.GITHUB_RUN_ATTEMPT,
    token: env.GH_TOKEN,
    confirmedAbsent: env.CONFIRMED_ABSENT,
  });
  if (env.GITHUB_OUTPUT) await appendFile(env.GITHUB_OUTPUT, `state=${state}\n`, { encoding: 'utf8' });
  console.log(`publication by earlier attempts: ${state}`);
}

const invokedPath = process.argv[1] ? pathToFileURL(resolve(process.argv[1])).href : '';
if (import.meta.url === invokedPath) {
  main().catch((error) => {
    console.error(`::error::${error.message}`);
    process.exitCode = 1;
  });
}
