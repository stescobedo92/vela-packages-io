#!/usr/bin/env node
/**
 * Fails when a signature of the feed expires too soon. See "Sign the feed" in registry/README.md.
 *
 *   node scripts/check-feed-expiry.mjs TARGETS_DAYS ROOT_DAYS [URL]
 *
 * URL is the folder of the published feed. Without it, the feed of the repository is read.
 */
import { readFile } from 'node:fs/promises';

const [targetsDays, rootDays] = process.argv.slice(2, 4).map(Number);
const feed = new URL(process.argv[4] ?? '../registry/v3/', import.meta.url);

for (const [name, minimum] of [['targets', targetsDays], ['root', rootDays]]) {
  try {
    const { expires } = JSON.parse(await read(new URL(`tuf/${name}.json`, feed))).signed;
    const days = Math.floor((Date.parse(expires) - Date.now()) / 86_400_000);
    console.log(`${name}.json expires on ${expires}, in ${days} days.`);
    if (!(days >= minimum)) throw new Error(`${name}.json expires in ${days} days and must have at least ${minimum}.`);
  } catch (error) {
    console.log(`::error::${error.message} See "Sign the feed" in registry/README.md.`);
    process.exitCode = 1;
  }
}

async function read(url) {
  if (url.protocol === 'file:') return readFile(url, 'utf8');
  const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`${url} answered HTTP ${response.status}.`);
  return response.text();
}
