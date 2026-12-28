import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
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
function sign({ key = KEY, roots = ['1.root.json', '2.root.json'], status = 0, fingerprint = FINGERPRINT } = {}) {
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
    console.log('Signed until 2027-03-28. Root fingerprint: ${fingerprint}');`);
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

test('refuses a feed whose fingerprint is missing', { skip: process.platform === 'win32' }, () => {
  const { status, stderr, registry } = sign({ fingerprint: '' });
  assert.equal(status, 1);
  assert.match(stderr, /its fingerprint is missing/);
  assert.equal(targets(registry), 'old targets.json');
});

/** Starts a server with feeds, each one as {root: [version, days], targets: [version, days]}, and checks them. */
async function withFeeds(feeds, run) {
  const server = createServer(({ url }, response) => {
    const [, feed, name] = /^\/(\w+)\/tuf\/(\w+)\.json$/.exec(url);
    if (feed === 'broken') return response.writeHead(503).end();
    const document = feeds[feed]?.[name];
    if (!document) return response.writeHead(404).end();
    const [version, days] = document;
    response.end(JSON.stringify({ signed: { version, expires: new Date(Date.now() + days * 86_400_000 + 60_000).toISOString() } }));
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = (feed) => `http://127.0.0.1:${server.address().port}/${feed}/`;
  const check = async (feed, published, ...options) => {
    const args = [path('check-feed.mjs'), '--feed', address(feed), ...(published ? ['--published', address(published)] : []), ...options];
    const child = spawn(process.execPath, args);
    let output = '';
    for (const stream of [child.stdout, child.stderr]) stream.on('data', (chunk) => (output += chunk));
    const [status] = await once(child, 'close');
    return { status, output };
  };
  try {
    await run(check);
  } finally {
    server.close();
  }
}

test('looks at the dates of a feed', () =>
  withFeeds({ feed: { root: [1, 40], targets: [7, 40] } }, async (check) => {
    assert.equal((await check('feed', null, '--root-days', '40', '--targets-days', '40')).status, 0);
    const { status, output } = await check('feed', null, '--root-days', '90', '--targets-days', '75');
    assert.equal(status, 1);
    assert.match(output, /::error::root\.json expires in 40 days and must have at least 90[^]*::error::targets\.json expires in 40 days/);
    const missing = await check('nothing');
    assert.equal(missing.status, 1);
    assert.match(missing.output, /::error::The feed has no root\.json/);
    assert.match((await check('broken')).output, /::error::.*answered HTTP 503/);
  }));

test('refuses a feed that clients of the published one would refuse', () =>
  withFeeds({
    published: { root: [2, 300], targets: [7, 80] },
    newer: { root: [2, 300], targets: [8, 90] },
    older: { root: [2, 300], targets: [6, 60] },
    forgotten: { root: [1, 300], targets: [8, 90] },
    expired: { root: [2, 300], targets: [8, -1] },
  }, async (check) => {
    for (const feed of ['published', 'newer']) assert.equal((await check(feed, 'published')).status, 0, feed);
    assert.match((await check('older', 'published')).output, /::error::targets\.json has version 6, but version 7 is published/);
    assert.match((await check('forgotten', 'published')).output, /::error::root\.json has version 1, but version 2 is published/);
    for (const feed of ['older', 'forgotten', 'expired', 'unsigned']) assert.equal((await check(feed, 'published')).status, 1, feed);
    assert.equal((await check('unsigned', 'unsigned')).status, 0, 'a feed that was never signed');
    assert.equal((await check('newer', 'unsigned')).status, 0, 'the first signature');
    assert.equal((await check('newer', 'broken')).status, 1, 'the published feed cannot be read');
  }));

test('refuses a change of what is already published', () => {
  const folder = mkdtempSync(join(work, 'git-'));
  const git = (...args) => execFileSync('git', args, { cwd: folder, encoding: 'utf8' }).trim();
  const put = (name, text) => {
    mkdirSync(join(folder, name, '..'), { recursive: true });
    writeFileSync(join(folder, name), text);
  };
  // Trees are enough to compare, so the test makes no commits.
  const tree = () => {
    git('add', '--all');
    return git('write-tree');
  };
  const check = (before, after) => spawnSync(process.execPath, [path('check-unchanged.mjs'), before, after], { cwd: folder, encoding: 'utf8' });
  git('init', '--quiet');
  put('registry/packages/a/1.0.0/a.1.0.0.vpkg', 'one');
  put('registry/v3/tuf/1.root.json', 'root');
  put('registry/v3/tuf/targets.json', 'list');
  const published = tree();

  put('registry/packages/a/1.1.0/a.1.1.0.vpkg', 'one');
  put('registry/v3/tuf/2.root.json', 'next root');
  put('registry/v3/tuf/targets.json', 'new list');
  const added = tree();
  assert.equal(check(published, added).status, 0);

  put('registry/packages/a/1.1.0/a.1.1.0.vpkg', 'two');
  put('registry/v3/tuf/1.root.json', 'forged root');
  const changed = check(added, tree());
  assert.equal(changed.status, 1);
  assert.match(changed.stdout, /a\.1\.1\.0\.vpkg is already published[^]*Raise the version[^]*1\.root\.json is already published[^]*Add the next root/);

  const removed = check(added, published);
  assert.equal(removed.status, 1);
  assert.match(removed.stdout, /a\.1\.1\.0\.vpkg[^]*2\.root\.json/);
  assert.notEqual(check('nothing', added).status, 0, 'a commit that does not exist');
});
