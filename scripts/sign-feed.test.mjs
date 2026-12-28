import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const path = (name) => fileURLToPath(new URL(name, import.meta.url));
const work = mkdtempSync(join(tmpdir(), 'vela-sign-'));
after(() => rmSync(work, { recursive: true }));

const KEY = '-----BEGIN PRIVATE KEY-----\nnot a real key\n-----END PRIVATE KEY-----';
const FINGERPRINT = 'ab'.repeat(32);

/**
 * Runs the export with a stand-in of vela-registry that writes down what it receives. TMPDIR is a folder of the test, so a key
 * that stays there is seen.
 */
function sign({ key = KEY, roots = ['1.root.json', '2.root.json'], status = 0 } = {}) {
  const folder = mkdtempSync(join(work, 'case-'));
  const registry = join(folder, 'registry');
  const temporary = join(folder, 'tmp');
  mkdirSync(join(registry, 'packages'), { recursive: true });
  mkdirSync(join(registry, 'v3', 'tuf'), { recursive: true });
  mkdirSync(temporary);
  for (const name of [...roots, 'root.json', 'targets.json']) writeFileSync(join(registry, 'v3', 'tuf', name), `old ${name}`);
  const tool = join(folder, 'vela-registry');
  writeFileSync(tool, `#!${process.execPath}
    const { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } = require('node:fs');
    const option = (name) => process.argv[process.argv.indexOf(name) + 1];
    const keys = option('--keys');
    writeFileSync(${JSON.stringify(join(folder, 'seen.json'))}, JSON.stringify({
      files: readdirSync(keys).sort(), key: readFileSync(keys + '/targets.key.pem', 'utf8'), mode: statSync(keys + '/targets.key.pem').mode & 0o777,
      variable: process.env.TARGETS_KEY ?? null,
    }));
    if (${status}) process.exit(${status});
    mkdirSync(option('--out') + '/tuf', { recursive: true });
    writeFileSync(option('--out') + '/tuf/targets.json', 'new');
    console.log('Signed until 2027-03-28. Root fingerprint: ${FINGERPRINT}');`);
  chmodSync(tool, 0o755);
  const env = { ...process.env, VELA_REGISTRY: tool, TMPDIR: temporary, TARGETS_KEY: key };
  const run = spawnSync(process.execPath, [path('export-registry.mjs'), '--sign', '--registry', registry], { encoding: 'utf8', env });
  const seen = existsSync(join(folder, 'seen.json')) ? JSON.parse(readFileSync(join(folder, 'seen.json'), 'utf8')) : null;
  return { ...run, seen, left: [...readdirSync(temporary), ...readdirSync(registry).filter((name) => name.startsWith('.export-'))], registry };
}

const targets = (registry) => readFileSync(join(registry, 'v3', 'tuf', 'targets.json'), 'utf8');

test('signs with the key of the variable and the public roots of the feed', { skip: process.platform === 'win32' }, () => {
  const { status, seen, left, registry, stdout, stderr } = sign();
  assert.equal(status, 0, stderr);
  assert.deepEqual(seen, { files: ['1.root.json', '2.root.json', 'targets.key.pem'], key: `${KEY}\n`, mode: 0o600, variable: null });
  assert.equal(targets(registry), 'new');
  assert.equal(JSON.parse(readFileSync(join(registry, 'feed.json'), 'utf8')).rootFingerprint, FINGERPRINT);
  assert.deepEqual(left, [], 'no key stays on the disk');
  assert.ok(!`${stdout}${stderr}`.includes('not a real key'));
});

test('changes nothing and leaves no key when the signature fails', { skip: process.platform === 'win32' }, () => {
  const { status, left, registry, stderr } = sign({ status: 3 });
  assert.equal(status, 1);
  assert.match(stderr, /export-static failed; nothing was changed/);
  assert.equal(targets(registry), 'old targets.json');
  assert.deepEqual(left, []);
});

test('explains a missing key or a missing root', () => {
  assert.match(sign({ key: ' ' }).stderr, /The secret PAGES_TARGETS_KEY is empty/);
  assert.match(sign({ roots: [] }).stderr, /registry\/v3\/tuf has no public root/);
});

test('looks at the dates of the published feed', async () => {
  const day = 86_400_000;
  const expires = { '/feed/tuf/targets.json': 80, '/feed/tuf/root.json': 40 };
  const server = createServer(({ url }, response) => {
    if (!(url in expires)) return response.writeHead(404).end();
    response.end(JSON.stringify({ signed: { expires: new Date(Date.now() + expires[url] * day + 60_000).toISOString() } }));
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const check = async (targetsDays, rootDays, folder = 'feed') => {
    const child = spawn(process.execPath, [path('check-feed-expiry.mjs'), targetsDays, rootDays, `http://127.0.0.1:${server.address().port}/${folder}/`]);
    let output = '';
    for (const stream of [child.stdout, child.stderr]) stream.on('data', (chunk) => (output += chunk));
    const [status] = await once(child, 'close');
    return { status, output };
  };
  try {
    assert.equal((await check(75, 30)).status, 0);
    const root = await check(75, 60);
    assert.equal(root.status, 1);
    assert.match(root.output, /::error::root\.json expires in 40 days and must have at least 60/);
    assert.match((await check(85, 30)).output, /::error::targets\.json expires in 80 days/);
    const missing = await check(1, 1, 'nothing');
    assert.equal(missing.status, 1);
    assert.match(missing.output, /answered HTTP 404/);
  } finally {
    server.close();
  }
});
