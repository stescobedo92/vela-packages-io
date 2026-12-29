#!/usr/bin/env node
/**
 * Writes the feed that the `vela` CLI installs from (registry/v3) with the registry's own `export-static` command.
 *
 *   node scripts/export-registry.mjs [--url URL] [--keys DIR | --sign]
 *
 * The command comes from VELA_REGISTRY (path of the vela-registry executable) or VELA_REGISTRY_IMAGE (its container
 * image). --keys is the keys folder of `vela-registry init-trust`. --sign is for the workflow: the key comes from the variable
 * TARGETS_KEY, and the public roots from the feed that is already there. Without any of them the feed is not signed.
 */
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { setImmediate } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const { values } = parseArgs({
  options: { url: { type: 'string' }, keys: { type: 'string' }, sign: { type: 'boolean' }, registry: { type: 'string' } },
});
const registry = resolve(values.registry ?? join(root, 'registry'));
const url = values.url ?? process.env.PAGES_FEED_URL ?? 'https://stescobedo92.github.io/vela-packages-io/registry/v3/';

const temporary = [];
// With a listener, a signal does not end this script, which deletes the key first.
let stopped = null;
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => (stopped = signal));
try {
  const keys = values.sign ? keysFromVariable() : values.keys && resolve(values.keys);
  const work = mkdtempSync(join(registry, '.export-'));
  temporary.push(work);
  const { command, args } = exporter(work, keys);
  // The tool does not need the variable, and what it starts could print its own environment.
  const { TARGETS_KEY, ...env } = process.env;
  const run = spawnSync(command, args, { encoding: 'utf8', env });
  process.stdout.write(run.stdout ?? '');
  process.stderr.write(run.stderr ?? '');
  if (run.error || run.status !== 0) throw new Error(run.error?.message ?? 'export-static failed; nothing was changed.');
  // The listeners wait until the script is free, and the tool may have ended well without the signal.
  await setImmediate();
  if (stopped) throw new Error(`${stopped} stopped the export; nothing was changed.`);
  const rootFingerprint = /Root fingerprint: ([0-9a-f]{64})/.exec(run.stdout)?.[1] ?? null;
  if (keys && !rootFingerprint) throw new Error('The feed was signed, but its fingerprint is missing from the output.');

  // Everything is replaced except registry/v3/query, which belongs to build-registry-index.mjs.
  for (const name of ['index.json', 'search.json', 'packages', 'tuf']) {
    rmSync(join(registry, 'v3', name), { recursive: true, force: true });
    const exported = join(work, 'v3', name);
    if (existsSync(exported)) cpSync(exported, join(registry, 'v3', name), { recursive: true });
  }
  writeFileSync(join(registry, 'feed.json'), `${JSON.stringify({ rootFingerprint }, null, 2)}\n`);
} catch (error) {
  console.error(`${process.env.GITHUB_ACTIONS ? '::error::' : ''}${error.message}`);
  process.exitCode = 1;
} finally {
  for (const folder of temporary) rmSync(folder, { recursive: true, force: true });
}

/** A private folder with the key of the variable and the public roots, as `vela-registry init-trust` leaves them. */
function keysFromVariable() {
  const key = process.env.TARGETS_KEY?.trim();
  if (!key) throw new Error('The secret PAGES_TARGETS_KEY is empty. See "Let GitHub sign it" in registry/README.md.');
  const roots = join(registry, 'v3', 'tuf');
  const names = existsSync(roots) ? readdirSync(roots).filter((name) => /^\d+\.root\.json$/.test(name)) : [];
  if (!names.length) throw new Error('registry/v3/tuf has no public root. Sign the feed once on your computer.');
  const folder = mkdtempSync(join(tmpdir(), 'vela-keys-'));
  temporary.push(folder);
  for (const name of names) cpSync(join(roots, name), join(folder, name));
  writeFileSync(join(folder, 'targets.key.pem'), `${key}\n`, { mode: 0o600 });
  return folder;
}

function exporter(work, keys) {
  const options = (packages, out, folder) => [
    'export-static', '--packages', packages, '--out', out, '--public-url', url, ...(folder ? ['--keys', folder] : []),
  ];
  const packages = join(registry, 'packages');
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
  throw new Error('Set VELA_REGISTRY to the vela-registry executable, or VELA_REGISTRY_IMAGE to its container image.');
}
