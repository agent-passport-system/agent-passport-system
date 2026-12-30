#!/usr/bin/env node

import { createHash } from 'node:crypto';
import { appendFile } from 'node:fs/promises';
import { basename, dirname, isAbsolute, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { readOpenedRegularFile } from './opened-regular-file.mjs';

const PACKAGE_NAME = 'agent-passport-system';
const PROVENANCE_PREDICATE = 'https://slsa.dev/provenance/v1';

export class ProvenanceUnavailableError extends Error {}
export class RegistryNotVisibleError extends Error {}

// The registry needs a moment to make a freshly published version, and its
// provenance metadata, readable. Only those not-yet-visible conditions are
// retried, 120 attempts with a fixed 15 s wait, just under thirty minutes in total.
// The 7.1.0 release took about two minutes to become visible, 8.0.0 about six and
// 6.1.1 about thirteen, so the earlier ten minute window failed a release that had
// published correctly. Any digest, integrity or identity mismatch still fails at once.
const RETRY_ATTEMPTS = 120;
const RETRY_DELAY_MS = 15_000;

export function artifactDigests(bytes) {
  return {
    shasum: createHash('sha1').update(bytes).digest('hex'),
    integrity: `sha512-${createHash('sha512').update(bytes).digest('base64')}`,
    sha256: createHash('sha256').update(bytes).digest('hex'),
  };
}

function hasExpectedProvenance(dist, version) {
  const attestations = dist?.attestations;
  if (attestations?.provenance?.predicateType !== PROVENANCE_PREDICATE) {
    return false;
  }

  const expectedUrl = `https://registry.npmjs.org/-/npm/v1/attestations/${PACKAGE_NAME}@${version}`;
  return attestations.url === expectedUrl;
}

export function classifyRegistryResponse({ status, document }, {
  version,
  localDigests,
  requirePresent = false,
  requireProvenance = false,
}) {
  if (status === 404) {
    if (requirePresent) {
      throw new RegistryNotVisibleError(
        `registry returned HTTP 404 for ${PACKAGE_NAME}@${version} after publication`,
      );
    }
    return { state: 'absent', provenance: 'absent', ...localDigests };
  }

  if (status !== 200) {
    throw new Error(`registry lookup returned HTTP ${status}; absence is not established`);
  }

  if (!document || typeof document !== 'object' || Array.isArray(document)) {
    throw new Error('registry returned HTTP 200 with a non-object JSON document');
  }
  if (document.name !== PACKAGE_NAME || document.version !== version) {
    throw new Error(`registry identity mismatch: expected ${PACKAGE_NAME}@${version}`);
  }

  const shasum = document.dist?.shasum;
  const integrity = document.dist?.integrity;
  if (!/^[0-9a-f]{40}$/.test(shasum ?? '')) {
    throw new Error('registry response has no valid dist.shasum');
  }
  if (!/^sha512-[A-Za-z0-9+/]+={0,2}$/.test(integrity ?? '')) {
    throw new Error('registry response has no valid sha512 dist.integrity');
  }
  if (shasum !== localDigests.shasum || integrity !== localDigests.integrity) {
    throw new Error(
      `published bytes differ from the packed artifact (registry sha1 ${shasum}, local sha1 ${localDigests.shasum})`,
    );
  }

  const provenance = hasExpectedProvenance(document.dist, version) ? 'present' : 'absent';
  if (requireProvenance && provenance !== 'present') {
    throw new ProvenanceUnavailableError(
      `registry metadata for ${PACKAGE_NAME}@${version} does not expose npm provenance`,
    );
  }

  return { state: 'identical', provenance, ...localDigests };
}

function validateVersion(version) {
  if (!/^[0-9]+\.[0-9]+\.[0-9]+(?:-[0-9A-Za-z.-]+)?$/.test(version ?? '')) {
    throw new Error(`invalid release version: ${version ?? '<missing>'}`);
  }
}

export async function loadArtifact(version, input, options = {}) {
  if (!input || isAbsolute(input) || basename(input) !== input) {
    throw new Error('TARBALL must be a basename in the current working directory');
  }
  const expected = `${PACKAGE_NAME}-${version}.tgz`;
  if (input !== expected) {
    throw new Error(`unexpected tarball name: expected ${expected}, got ${input}`);
  }

  const workingDirectory = resolve(options.cwd ?? '.');
  const fullPath = resolve(workingDirectory, input);
  if (dirname(fullPath) !== workingDirectory) {
    throw new Error('tarball resolved outside the current working directory');
  }

  const bytes = await readOpenedRegularFile(
    fullPath,
    'tarball must be a regular, non-symlink file',
    options,
  );
  return artifactDigests(bytes);
}

async function fetchRegistryDocument(version) {
  const url = `https://registry.npmjs.org/${encodeURIComponent(PACKAGE_NAME)}/${encodeURIComponent(version)}`;
  const response = await fetch(url, {
    headers: {
      accept: 'application/json',
      'user-agent': 'agent-passport-system-release-guard',
    },
    redirect: 'error',
    signal: AbortSignal.timeout(15_000),
  });

  if (response.status !== 200) {
    return { status: response.status, document: undefined };
  }

  const text = await response.text();
  try {
    return { status: response.status, document: JSON.parse(text) };
  } catch (error) {
    throw new Error(`registry returned invalid JSON: ${error.message}`);
  }
}

async function writeOutputs(result) {
  if (!process.env.GITHUB_OUTPUT) return;
  const lines = [
    `state=${result.state}`,
    `provenance=${result.provenance}`,
    `shasum=${result.shasum}`,
    `integrity=${result.integrity}`,
    `sha256=${result.sha256}`,
  ];
  await appendFile(process.env.GITHUB_OUTPUT, `${lines.join('\n')}\n`, { encoding: 'utf8' });
}

/** Text for a run that gave up waiting. A missing version does not show that npm refused it. */
export function notVisibleNotice(version) {
  return `${PACKAGE_NAME}@${version} is not visible on npm yet. This does not show that the publication failed, `
    + 'because npm can accept a version and take longer to serve it. Do not publish it again. '
    + 'Look at the result of the publish step, and run verify-release.yml for this version once npm shows it.';
}

function isNotYetVisible(error) {
  return error instanceof RegistryNotVisibleError || error instanceof ProvenanceUnavailableError;
}

export async function resolveRegistryState(request, options = {}) {
  const {
    attempts = RETRY_ATTEMPTS,
    delayMs = RETRY_DELAY_MS,
    fetchDocument = fetchRegistryDocument,
    log = console.log,
    sleep = (ms) => new Promise((resolveDelay) => setTimeout(resolveDelay, ms)),
  } = options;

  for (let attempt = 1; ; attempt += 1) {
    const response = await fetchDocument(request.version);
    // An earlier attempt of this run may have published the version. Give npm the same
    // window to show it. Absence after that is still no permission to publish, which
    // release-publish-history.mjs decides.
    if (response.status === 404 && request.waitForPresent && !request.requirePresent && attempt < attempts) {
      log(`attempt ${attempt}/${attempts}: ${PACKAGE_NAME}@${request.version} is not visible, an earlier attempt may have published it; retrying in ${Math.round(delayMs / 1000)}s`);
      await sleep(delayMs);
      continue;
    }
    try {
      return classifyRegistryResponse(response, request);
    } catch (error) {
      if (!isNotYetVisible(error)) {
        log(`attempt ${attempt}/${attempts}: ${error.message}; not a visibility delay, not retrying`);
        throw error;
      }
      if (attempt >= attempts) {
        log(`attempt ${attempt}/${attempts}: ${error.message}; still not visible after ${attempts} attempts`);
        throw error;
      }
      log(`attempt ${attempt}/${attempts}: ${error.message}; retrying in ${Math.round(delayMs / 1000)}s`);
      await sleep(delayMs);
    }
  }
}

async function main() {
  const version = process.env.PACKAGE_VERSION;
  validateVersion(version);
  const localDigests = await loadArtifact(version, process.env.TARBALL);
  const requirePresent = process.env.REQUIRE_PRESENT === 'true';
  const requireProvenance = process.env.REQUIRE_PROVENANCE === 'true';
  const waitForPresent = process.env.WAIT_FOR_PRESENT === 'true';

  let result;
  try {
    result = await resolveRegistryState({
      version,
      localDigests,
      requirePresent,
      requireProvenance,
      waitForPresent,
    });
  } catch (error) {
    if (isNotYetVisible(error)) console.log(`::warning::${notVisibleNotice(version)}`);
    throw error;
  }

  await writeOutputs(result);
  if (result.state === 'absent') {
    console.log(`${PACKAGE_NAME}@${version}: registry state absent (HTTP 404)`);
  } else {
    console.log(
      `${PACKAGE_NAME}@${version}: registry bytes identical; npm provenance ${result.provenance}; sha1 ${result.shasum}`,
    );
  }
}

const invokedPath = process.argv[1] ? pathToFileURL(resolve(process.argv[1])).href : '';
if (import.meta.url === invokedPath) {
  main().catch((error) => {
    console.error(`::error::${error.message}`);
    process.exitCode = 1;
  });
}
