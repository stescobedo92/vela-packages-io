#!/usr/bin/env node
/**
 * Fails when the installs of the feed would stop working. See "Sign the feed" in registry/README.md.
 *
 *   node scripts/check-feed.mjs [--feed URL] [--root-days N] [--targets-days N] [--published URL]
 *
 * --feed is the folder with the feed; without it, the feed of the repository. A signature must last at least N days more (1).
 * With --published, the feed can take the place of the one at that address: a client that saw a signed feed refuses an
 * unsigned or an older one.
 */
import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';

const { values } = parseArgs({
  options: {
    feed: { type: 'string', default: '../registry/v3/' },
    'root-days': { type: 'string', default: '1' },
    'targets-days': { type: 'string', default: '1' },
    published: { type: 'string' },
  },
});
const feed = new URL(values.feed, import.meta.url);

// The root goes first: a list of packages never has more days than the root, so an old root shortens both.
for (const [name, minimum] of [['root', Number(values['root-days'])], ['targets', Number(values['targets-days'])]]) {
  try {
    const published = values.published && (await read(new URL(`tuf/${name}.json`, values.published)));
    const current = await read(new URL(`tuf/${name}.json`, feed));
    if (!current) {
      if (values.published && !published) continue; // It was never signed.
      throw new Error(`The feed has no ${name}.json, so nobody can check its signature.`);
    }
    const days = Math.floor((Date.parse(current.expires) - Date.now()) / 86_400_000);
    console.log(`${name}.json has version ${current.version} and expires on ${current.expires}, in ${days} days.`);
    if (!(days >= minimum)) throw new Error(`${name}.json expires in ${days} days and must have at least ${minimum}.`);
    if (published && !(current.version >= published.version)) {
      throw new Error(`${name}.json has version ${current.version}, but version ${published.version} is published and clients refuse to go back.`);
    }
  } catch (error) {
    console.log(`::error::${error.message} See "Sign the feed" in registry/README.md.`);
    process.exitCode = 1;
  }
}

/** The signed part of a document, or null when there is none. */
async function read(url) {
  if (url.protocol === 'file:') {
    const text = await readFile(url, 'utf8').catch((error) => {
      if (error.code === 'ENOENT') return null;
      throw error;
    });
    return text && JSON.parse(text).signed;
  }
  const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(30_000) });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`${url} answered HTTP ${response.status}.`);
  return (await response.json()).signed;
}
