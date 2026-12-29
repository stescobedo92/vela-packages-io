import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { canonicalJson, openFeed } from './feed-signatures.mjs';
import { feedFiles, newKey, rootOf, signed, writeFiles } from './signed-feed.testing.mjs';

const path = (name) => fileURLToPath(new URL(name, import.meta.url));
const work = mkdtempSync(join(tmpdir(), 'vela-sign-'));
after(() => rmSync(work, { recursive: true }));

const KEY = '-----BEGIN PRIVATE KEY-----\nnot a real key\n-----END PRIVATE KEY-----';
const FINGERPRINT = 'ab'.repeat(32);

/**
 * Runs the export with a stand-in of vela-registry that writes down what it receives. TMPDIR is a folder of the test, so a key
 * that stays there is seen.
 */
function sign({ key = KEY, roots = ['1.root.json', '2.root.json'], status = 0, signal = '', to = [], fingerprint = FINGERPRINT } = {}) {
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
    for (const target of ${JSON.stringify(to)}) process.kill({ script: process.ppid, tool: process.pid }[target], '${signal}');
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

for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  // A terminal sends it to both, and "kill" to the script alone.
  for (const to of [['script', 'tool'], ['script']]) {
    test(`changes nothing and leaves no key when ${signal} stops the ${to.join(' and the ')}`, { skip: process.platform === 'win32' }, () => {
      const { status, left, registry, seen, stderr } = sign({ signal, to });
      assert.ok(seen, 'the key was there');
      assert.equal(status, 1);
      assert.match(stderr, /; nothing was changed\./);
      assert.equal(targets(registry), 'old targets.json');
      assert.deepEqual(left, []);
    });
  }
}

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

const rootKey = newKey();
const targetsKey = newKey();
const first = signed(rootOf(1, rootKey, targetsKey), rootKey);
const second = signed(rootOf(2, rootKey, targetsKey), rootKey);
const feedOf = (options) => feedFiles({ rootKey, targetsKey, roots: [first], ...options });

/** Runs check-feed.mjs on files, against a server with `published`. A function answers instead of a server with files. */
async function check(files, { published, options = [], remote = false } = {}) {
  const folder = mkdtempSync(join(work, 'feed-'));
  writeFiles(folder, { 'v3/packages/.keep': '', ...files });
  const server = createServer(({ url }, response) => {
    if (typeof published === 'function') return published(response);
    const content = { ...(remote ? files : published) }[url.slice(1)];
    response.writeHead(content === undefined ? 404 : 200).end(content);
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const site = `http://127.0.0.1:${server.address().port}/v3/`;
    const args = ['--feed', remote ? site : `${pathToFileURL(folder)}/v3/`, ...(published ? ['--published', site] : []), ...options];
    const child = spawn(process.execPath, [path('check-feed.mjs'), ...args]);
    let output = '';
    for (const stream of [child.stdout, child.stderr]) stream.on('data', (chunk) => (output += chunk));
    const [status] = await once(child, 'close');
    return { ok: status === 0, errors: output.split('\n').filter((line) => line.startsWith('::error::')).join('\n'), output };
  } finally {
    server.close();
  }
}

/**
 * The folder holds what the real tool wrote with keys that were deleted: init-trust, renew-trust and export-static of
 * vela.core.app. The fingerprint is the one that the tool printed.
 */
test('understands the signatures of the real registry tool', async () => {
  const read = (change) => async (name) => {
    const file = new URL(`signed-by-vela-registry/${name}`, import.meta.url);
    return existsSync(file) ? change(readFileSync(file, 'utf8'), name) : null;
  };
  const feed = await openFeed(read((text) => text));
  assert.equal(feed.roots.length, 2);
  assert.equal(feed.fingerprint, 'ab3a8481821f6c07f02f7bba5a9efe9d1a5bbed732937b76c7d8448314374d4a');
  const changed = read((text, name) => (name === 'targets.json' ? text.replace('"length":1', '"length":2') : text));
  await assert.rejects(openFeed(changed), /targets\.json is not signed by the targets key/);
});

test('looks at the dates of a feed, in files and on a site', async () => {
  const feed = feedOf({ roots: [signed(rootOf(1, rootKey, targetsKey, 40), rootKey)], days: 40 });
  for (const remote of [false, true]) {
    assert.ok((await check(feed, { remote, options: ['--root-days', '40', '--targets-days', '40'] })).ok);
    const { ok, errors } = await check(feed, { remote, options: ['--root-days', '90', '--targets-days', '75'] });
    assert.ok(!ok);
    assert.match(errors, /root\.json expires in 40 days and must have at least 90[^]*targets\.json expires in 40 days/);
  }
  assert.ok((await check(feedOf({ days: 1 }))).ok);
  assert.match((await check(feedOf({ days: 0 }))).errors, /targets\.json expires in 0 days and must have at least 1/);
  const ended = signed(rootOf(1, rootKey, targetsKey, 0), rootKey);
  assert.match((await check(feedOf({ roots: [ended] }))).errors, /root\.json expires in 0 days and must have at least 1/);
  assert.ok((await check(feedOf({ roots: [ended, second] }))).ok, 'only the newest root has to last');
});

test('refuses a feed that does not agree with its signatures', async () => {
  const other = newKey();
  const feed = feedOf({ roots: [first, second] });
  assert.equal((await check(feed)).errors, '');
  for (const [files, message] of [
    [{}, /The feed is not signed\./],
    [{ ...feed, 'v3/tuf/targets.json': undefined }, /targets\.json is missing/],
    [{ ...feed, 'v3/tuf/root.json': undefined }, /root\.json is missing/],
    [{ ...feed, 'v3/tuf/targets.json': '{' }, /targets\.json cannot be read/],
    [{ ...feed, 'v3/tuf/targets.json': '{"signed":{},"signatures":7}' }, /The signature of targets\.json cannot be read/],
    [{ ...feed, 'v3/tuf/1.root.json': undefined }, /root\.json is not the newest root/],
    [{ ...feed, 'v3/tuf/root.json': first }, /root\.json is not the newest root, 2\.root\.json/],
    [{ ...feed, 'v3/tuf/2.root.json': first }, /2\.root\.json has version 1/],
    [{ ...feed, 'v3/tuf/4.root.json': 'nonsense' }, /4\.root\.json is there, but 3\.root\.json is missing/],
    [feedOf({ roots: [first, signed(rootOf(2, other, targetsKey), other)] }), /2\.root\.json is not signed by the root key of root 1/],
    [feedOf({ roots: [first, signed(rootOf(2, other, targetsKey), rootKey)] }), /2\.root\.json is not signed by the root key of root 2/],
    [feedOf({ targetsKey: other }), /targets\.json is not signed by the targets key of root 1/],
    [{ ...feed, 'feed.json': '{"rootFingerprint":null}' }, /feed\.json does not have the fingerprint/],
    [{ ...feed, 'v3/packages/a/1.0.0/package.vlpkg': 'other' }, /a\/1\.0\.0\/package\.vlpkg is not the archive that was signed/],
    [{ ...feed, 'v3/packages/a/1.0.0/package.vlpkg': undefined }, /a\/1\.0\.0\/package\.vlpkg is signed, but it is not in the feed/],
    [{ ...feed, 'v3/packages/b/1.0.0/package.vlpkg': 'new' }, /b\/1\.0\.0\/package\.vlpkg is not the archive that was signed/],
  ]) {
    const present = Object.fromEntries(Object.entries(files).filter(([, content]) => content !== undefined));
    const { ok, errors } = await check(present);
    assert.match(errors, message);
    assert.ok(!ok);
  }
});

test('refuses a feed that cannot take the place of the published one', async () => {
  const published = feedOf({ roots: [first, second], version: 7 });
  const again = (options) => feedOf({ roots: [first, second], version: 7, ...options });
  for (const [files, message] of [
    [published, null],
    [again({ version: 8 }), null],
    [again({ version: 8, roots: [first, second, signed(rootOf(3, rootKey, targetsKey), rootKey)] }), null],
    [again({ version: 6 }), /targets\.json has version 6, but version 7 is published/],
    [again({ archive: 'other' }), /targets\.json is not the published one, but both have version 7/],
    [{ ...published, 'v3/tuf/targets.json': `${published['v3/tuf/targets.json']}\n` }, /both have version 7/],
    [again({ version: 8, roots: [first] }), /2\.root\.json is not the published one/],
    [again({ version: 8, roots: [signed(rootOf(1, rootKey, targetsKey, 299), rootKey), second] }), /1\.root\.json is not the published one/],
    [{}, /The feed is not signed\./],
  ]) {
    const { ok, errors } = await check(files, { published });
    if (message) assert.match(errors, message);
    else assert.equal(errors, '');
    assert.equal(ok, !message);
  }
});

test('knows when there is no published feed to compare with', async () => {
  const broken = { ...feedOf({ version: 9 }), 'v3/tuf/root.json': 'nonsense' };
  assert.ok((await check({}, { published: {} })).ok, 'it was never signed');
  assert.ok((await check(feedOf(), { published: {} })).ok, 'the first signature');
  const repaired = await check(feedOf(), { published: broken });
  assert.ok(repaired.ok, 'no client could accept the published one');
  assert.match(repaired.output, /::warning::No client accepts the published feed/);
  assert.match((await check({}, { published: broken })).errors, /The feed is not signed\./);
  assert.match((await check({}, { published: { 'v3/tuf/1.root.json': first } })).errors, /The feed is not signed\./);
  const otherRoot = feedOf({ roots: [signed(rootOf(1, rootKey, targetsKey, 299), rootKey)] });
  assert.match((await check(otherRoot, { published: broken })).errors, /1\.root\.json is not the published one/);
  assert.ok((await check(otherRoot, { published: { ...broken, 'v3/tuf/1.root.json': '{' } })).ok, 'not even its root can be read');
  const { ok, errors } = await check(feedOf(), { published: (response) => response.writeHead(503).end() });
  assert.ok(!ok, 'the site does not answer');
  assert.match(errors, /answered HTTP 503/);
});

test('counts keys, not signatures', async () => {
  const other = newKey();
  const role = (keyids, threshold) => ({ ...rootOf(1, rootKey, targetsKey), roles: { root: { keyids, threshold }, targets: { keyids: [targetsKey.id], threshold: 1 } } });
  const two = role([rootKey.id, other.id], 2);
  two.keys[other.id] = other.public;
  const alias = role([rootKey.id, 'alias'], 2);
  alias.keys.alias = rootKey.public;
  const unknown = role([rootKey.id], 1);
  unknown.keys[rootKey.id] = { ...rootKey.public, keytype: 'other' };
  assert.ok((await check(feedOf({ roots: [signed(two, rootKey, other)] }))).ok);
  for (const root of [
    signed(two, rootKey),
    signed(two, rootKey, rootKey),
    signed(alias, rootKey, { ...rootKey, id: 'alias' }),
    signed(unknown, rootKey),
    signed(role([rootKey.id], 0), other),
  ]) {
    assert.match((await check(feedOf({ roots: [root] }))).errors, /1\.root\.json is not signed by the root key of root 1/);
  }
  assert.throws(() => canonicalJson({ version: 1.5 }), /1\.5 is not a whole number/);
  assert.equal(canonicalJson({ b: [1, true, null], a: 'say "\\"\n' }), '{"a":"say \\"\\\\\\"\n","b":[1,true,null]}');
});

test('checks only the public roots while GitHub signs the rest', async () => {
  const roots = { 'v3/tuf/1.root.json': first, 'v3/tuf/2.root.json': second };
  for (const remote of [false, true]) {
    assert.ok((await check({ ...roots, 'v3/tuf/root.json': first }, { remote, options: ['--only-roots'] })).ok);
  }
  assert.ok((await check({}, { options: ['--only-roots'] })).ok, 'a feed that was never signed');
  const other = newKey();
  const third = signed(rootOf(3, rootKey, targetsKey), rootKey);
  for (const [files, message] of [
    [{ ...roots, 'v3/tuf/2.root.json': signed(rootOf(2, other, targetsKey), other) }, /2\.root\.json is not signed by the root key of root 1/],
    [{ 'v3/tuf/1.root.json': first, 'v3/tuf/3.root.json': third }, /3\.root\.json is there, but 2\.root\.json is missing/],
    [{ 'v3/tuf/2.root.json': second }, /2\.root\.json is there, but 1\.root\.json is missing/],
    [{ ...roots, 'v3/tuf/2.root.json': signed(rootOf(2, rootKey, targetsKey, 0), rootKey) }, /2\.root\.json expires in 0 days/],
  ]) {
    assert.match((await check(files, { options: ['--only-roots'] })).errors, message);
  }
});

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
  const check = (...args) => spawnSync(process.execPath, [path('check-unchanged.mjs'), ...args], { cwd: folder, encoding: 'utf8' });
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
  const outside = check(published, added, '--fork');
  assert.equal(outside.status, 1);
  assert.deepEqual(outside.stdout.match(/registry\/\S+(?= is generated)/g), ['registry/v3/tuf/2.root.json', 'registry/v3/tuf/targets.json']);

  put('registry/packages/a/1.1.0/a.1.1.0.vpkg', 'two');
  put('registry/v3/tuf/1.root.json', 'forged root');
  const changed = check(added, tree());
  assert.equal(changed.status, 1);
  assert.match(changed.stdout, /a\.1\.1\.0\.vpkg is already published[^]*Raise the version[^]*1\.root\.json is already published[^]*Add the next root/);

  const removed = check(added, published);
  assert.equal(removed.status, 1);
  assert.match(removed.stdout, /a\.1\.1\.0\.vpkg[^]*2\.root\.json/);
  assert.notEqual(check('nothing', added).status, 0, 'a commit that does not exist');

  const before = tree();
  put('registry/packages/vela.core.evil/1.0.0/vela.core.evil.1.0.0.vpkg', 'one');
  put('registry/packages/Vela.Core.Evil2/1.0.0/Vela.Core.Evil2.1.0.0.vpkg', 'one');
  put('registry/packages/vela.corelib/1.0.0/vela.corelib.1.0.0.vpkg', 'one');
  const reserved = check(before, tree());
  assert.equal(reserved.status, 1);
  assert.equal(reserved.stdout.match(/has a name that belongs to the compiler/g).length, 2, reserved.stdout);

  const withArchive = tree();
  put('registry/packages/vela.core.evil/1.0.0/manifest.json', '{"listed": false}');
  assert.equal(check(withArchive, tree()).status, 0, 'a version can be hidden');
});
