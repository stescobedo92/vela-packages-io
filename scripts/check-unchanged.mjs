#!/usr/bin/env node
/**
 * Fails when something that is published for ever was changed, moved or removed: the archive of a version, which clients know by
 * its hash, or a public root, which says who can sign the feed. New ones are fine.
 *
 *   node scripts/check-unchanged.mjs BEFORE AFTER     (two commits)
 */
import { execFileSync } from 'node:child_process';

const [before, after] = process.argv.slice(2);
const changed = execFileSync('git', [
  'diff', '--name-only', '--no-renames', '--diff-filter=a', before, after, '--', 'registry/packages/*.vpkg', 'registry/v3/tuf/*.root.json',
], { encoding: 'utf8' }).split('\n').filter(Boolean);

for (const path of changed) {
  console.log(`::error::${path} is already published and must not change. ${path.endsWith('.vpkg') ? 'Raise the version instead.' : 'Add the next root instead.'}`);
  process.exitCode = 1;
}
