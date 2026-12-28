#!/usr/bin/env node
/**
 * Fails when clients would refuse the feed, now or soon. See "Sign the feed" in registry/README.md.
 *
 *   node scripts/check-feed.mjs [--feed ADDRESS] [--root-days N] [--targets-days N] [--published ADDRESS]
 *   node scripts/check-feed.mjs --only-roots
 *
 * --feed is the folder with the feed, registry/v3 when it is missing. A signature must last at least N days more (1). With
 * --published, the feed must also be able to take the place of the one at that address: a client that saw a signed feed refuses
 * an unsigned one, an older one and other roots. GitHub Pages can answer with a copy that is ten minutes old.
 *
 * --only-roots checks that each public root follows the one before it and that the newest one can be used. While GitHub signs,
 * the rest of the feed in the repository is not the one that is published.
 */
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { FeedError, openFeed, openRoots } from './feed-signatures.mjs';

const { values } = parseArgs({
  options: {
    feed: { type: 'string', default: new URL('../registry/v3/', import.meta.url).href },
    'root-days': { type: 'string', default: '1' },
    'targets-days': { type: 'string', default: '1' },
    published: { type: 'string' },
    'only-roots': { type: 'boolean' },
  },
});

const problems = [];
try {
  const address = new URL(values.feed);
  const file = (name) => read(new URL(`tuf/${name}`, address));
  const feed = values['only-roots'] ? undefined : await openFeed(file);
  const published = values.published ? await openPublished(values.published) : undefined;
  // The root goes first: the list of packages never lasts longer than the root, so an old root shortens both.
  if (values['only-roots']) {
    const roots = await openRoots(file);
    await checkNoGap(roots, address);
    if (roots.length) checkDate(`${roots.length}.root.json`, roots.at(-1), values['root-days']);
  } else if (feed) {
    checkDate('root.json', feed.roots.at(-1), values['root-days']);
    checkDate('targets.json', feed.targets, values['targets-days']);
    if (published) checkReplaces(feed, published);
    await checkNoGap(feed.roots, address);
    if (address.protocol === 'file:') await checkFiles(feed, address);
  } else if (published === null) {
    console.log('The feed is not signed, and it never was.');
  } else {
    problems.push('The feed is not signed.');
  }
} catch (error) {
  problems.push(error.message);
}
for (const problem of problems) console.log(`::error::${problem} See "Sign the feed" in registry/README.md.`);
process.exitCode = problems.length ? 1 : 0;

/** The published feed, or null when it was never signed. When no client accepts it, only its roots, if they are right. */
async function openPublished(address) {
  const file = (name) => read(new URL(`tuf/${name}`, address));
  const unlessWrong = (error) => {
    if (!(error instanceof FeedError)) throw error;
    console.log(`::warning::No client accepts the published feed. ${error.message}`);
  };
  const feed = await openFeed(file).catch(unlessWrong);
  if (feed) return feed;
  const roots = (await openRoots(file).catch(unlessWrong)) ?? [];
  return feed === null && !roots.length ? null : { roots };
}

function checkDate(name, { signed: { version, expires } }, minimum) {
  const days = Math.floor((Date.parse(expires) - Date.now()) / 86_400_000);
  console.log(`${name} has version ${version} and expires on ${expires}, in ${days} days.`);
  if (!(days >= Number(minimum))) problems.push(`${name} expires in ${days} days and must have at least ${minimum}.`);
}

/**
 * Reading the roots stops at the first number that is missing, but the tool that signs refuses the ones that come later. Only a
 * folder can say which files it has.
 */
async function checkNoGap(roots, address) {
  if (address.protocol !== 'file:') return;
  const names = await readdir(new URL('tuf/', address)).catch((error) => {
    if (error.code === 'ENOENT') return [];
    throw error;
  });
  for (const name of names) {
    if (Number(/^(\d+)\.root\.json$/.exec(name)?.[1]) > roots.length) problems.push(`${name} is there, but ${roots.length + 1}.root.json is missing.`);
  }
}

function checkReplaces(feed, published) {
  published.roots.forEach(({ canonical }, index) => {
    if (feed.roots[index]?.canonical !== canonical) problems.push(`${index + 1}.root.json is not the published one.`);
  });
  const [mine, theirs] = [feed.targets, published.targets];
  if (!theirs) return;
  if (mine.signed.version < theirs.signed.version) {
    problems.push(`targets.json has version ${mine.signed.version}, but version ${theirs.signed.version} is published and clients refuse to go back.`);
  } else if (mine.signed.version === theirs.signed.version && mine.text !== theirs.text) {
    problems.push(`targets.json is not the published one, but both have version ${mine.signed.version}.`);
  }
}

/** The site gives the fingerprint of feed.json to new users, and the CLI compares each archive with its signed hash. */
async function checkFiles({ fingerprint, targets }, address) {
  const { rootFingerprint } = JSON.parse(await readFile(new URL('../feed.json', address), 'utf8'));
  if (rootFingerprint !== fingerprint) problems.push('registry/feed.json does not have the fingerprint of root.json.');

  const folder = new URL('packages/', address);
  const files = (await readdir(folder, { recursive: true })).map((name) => name.replaceAll('\\', '/'));
  const archives = new Set(files.filter((name) => name.endsWith('/package.vlpkg')));
  const signed = targets.signed.targets;
  for (const name of new Set([...archives, ...Object.keys(signed)])) {
    const content = archives.has(name) ? await readFile(new URL(name, folder)) : null;
    if (!content) problems.push(`${name} is signed, but it is not in the feed.`);
    else if (signed[name]?.hashes.sha256 !== createHash('sha256').update(content).digest('hex')) problems.push(`${name} is not the archive that was signed.`);
  }
}

async function read(url) {
  if (url.protocol === 'file:') {
    return readFile(url, 'utf8').catch((error) => {
      if (error.code === 'ENOENT') return null;
      throw error;
    });
  }
  const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(30_000) });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`${url} answered HTTP ${response.status}.`);
  return response.text();
}
