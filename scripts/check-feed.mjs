#!/usr/bin/env node
/**
 * Fails when clients would refuse the feed, now or soon. See "Sign the feed" in registry/README.md.
 *
 *   node scripts/check-feed.mjs [--feed ADDRESS] [--root-days N] [--targets-days N] [--published ADDRESS]
 *
 * --feed is the folder with the feed, registry/v3 when it is missing. A signature must last at least N days more (1). With
 * --published, the feed must also be able to take the place of the one at that address: a client that saw a signed feed refuses
 * an unsigned one, an older one and other roots. GitHub Pages can answer with a copy that is ten minutes old.
 */
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { FeedError, openFeed } from './feed-signatures.mjs';

const { values } = parseArgs({
  options: {
    feed: { type: 'string', default: new URL('../registry/v3/', import.meta.url).href },
    'root-days': { type: 'string', default: '1' },
    'targets-days': { type: 'string', default: '1' },
    published: { type: 'string' },
  },
});

const problems = [];
try {
  const address = new URL(values.feed);
  const feed = await openFeed((name) => read(new URL(`tuf/${name}`, address)));
  const published = values.published ? await openPublished(values.published) : undefined;
  if (feed) {
    checkDates(feed);
    if (published) checkReplaces(feed, published);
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

/** The published feed, or null when there is none that a client could have accepted. */
async function openPublished(address) {
  try {
    return await openFeed((name) => read(new URL(`tuf/${name}`, address)));
  } catch (error) {
    if (!(error instanceof FeedError)) throw error;
    console.log(`::warning::No client accepts the published feed, so any signed feed can replace it. ${error.message}`);
    return null;
  }
}

// The root goes first: the list of packages never lasts longer than the root, so an old root shortens both.
function checkDates({ root, targets }) {
  for (const [name, { version, expires }, minimum] of [
    ['root.json', root.signed, Number(values['root-days'])],
    ['targets.json', targets.signed, Number(values['targets-days'])],
  ]) {
    const days = Math.floor((Date.parse(expires) - Date.now()) / 86_400_000);
    console.log(`${name} has version ${version} and expires on ${expires}, in ${days} days.`);
    if (!(days >= minimum)) problems.push(`${name} expires in ${days} days and must have at least ${minimum}.`);
  }
}

function checkReplaces(feed, published) {
  published.roots.forEach(({ canonical }, index) => {
    if (feed.roots[index]?.canonical !== canonical) problems.push(`${index + 1}.root.json is not the published one.`);
  });
  const [mine, theirs] = [feed.targets, published.targets];
  if (mine.signed.version < theirs.signed.version) {
    problems.push(`targets.json has version ${mine.signed.version}, but version ${theirs.signed.version} is published and clients refuse to go back.`);
  } else if (mine.signed.version === theirs.signed.version && mine.canonical !== theirs.canonical) {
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
