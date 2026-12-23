#!/usr/bin/env node
/**
 * Writes the feed that the `vela` CLI installs from (registry/v3) with the registry's own `export-static` command.
 *
 *   node scripts/export-registry.mjs [--url URL] [--keys DIR]
 *
 * The command comes from VELA_REGISTRY (path of the vela-registry executable) or VELA_REGISTRY_IMAGE (its container
 * image). --keys is the keys folder of `vela-registry init-trust`; without it the feed is not signed.
 */
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const registry = join(root, 'registry');
const { values } = parseArgs({ options: { url: { type: 'string' }, keys: { type: 'string' } } });
const url = values.url ?? process.env.PAGES_FEED_URL ?? 'https://stescobedo92.github.io/vela-packages-io/registry/v3/';

const work = mkdtempSync(join(registry, '.export-'));
try {
  const { command, args } = exporter();
  const run = spawnSync(command, args, { encoding: 'utf8' });
  process.stdout.write(run.stdout ?? '');
  process.stderr.write(run.stderr ?? '');
  if (run.error || run.status !== 0) fail(run.error?.message ?? 'export-static failed; nothing was changed.');

  // Everything is replaced except registry/v3/query, which belongs to build-registry-index.mjs.
  for (const name of ['index.json', 'search.json', 'packages', 'tuf']) {
    rmSync(join(registry, 'v3', name), { recursive: true, force: true });
    const exported = join(work, 'v3', name);
    if (existsSync(exported)) cpSync(exported, join(registry, 'v3', name), { recursive: true });
  }
  const rootFingerprint = /Root fingerprint: ([0-9a-f]{64})/.exec(run.stdout)?.[1] ?? null;
  if (values.keys && !rootFingerprint) fail('The feed was signed, but its fingerprint is missing from the output.');
  writeFileSync(join(registry, 'feed.json'), `${JSON.stringify({ rootFingerprint }, null, 2)}\n`);
} finally {
  rmSync(work, { recursive: true, force: true });
}

function exporter() {
  const options = (packages, out, keys) => [
    'export-static', '--packages', packages, '--out', out, '--public-url', url, ...(keys ? ['--keys', keys] : []),
  ];
  const packages = join(registry, 'packages');
  const keys = values.keys && resolve(values.keys);
  if (process.env.VELA_REGISTRY) {
    return { command: process.env.VELA_REGISTRY, args: options(packages, join(work, 'v3'), keys) };
  }
  if (process.env.VELA_REGISTRY_IMAGE) {
    mkdirSync(join(work, 'v3'));
    const user = process.getuid ? ['--user', `${process.getuid()}:${process.getgid()}`] : [];
    const mounts = ['-v', `${packages}:/in:ro`, '-v', `${work}:/out`, ...(keys ? ['-v', `${keys}:/keys:ro`] : [])];
    return {
      command: 'docker',
      args: ['run', '--rm', '--network', 'none', ...user, ...mounts, process.env.VELA_REGISTRY_IMAGE, ...options('/in', '/out/v3', keys && '/keys')],
    };
  }
  return fail('Set VELA_REGISTRY to the vela-registry executable, or VELA_REGISTRY_IMAGE to its container image.');
}

function fail(message) {
  console.error(message);
  rmSync(work, { recursive: true, force: true });
  process.exit(1);
}
