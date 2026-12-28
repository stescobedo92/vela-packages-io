#!/usr/bin/env node
/**
 * Fails when something that is published for ever was changed, moved or removed: the archive of a version, which clients know by
 * its hash, or a public root, which says who can sign the feed. New ones are fine, except for the modules of the compiler: the
 * site takes their reference from its releases, and says that Vela includes them.
 *
 *   node scripts/check-unchanged.mjs BEFORE AFTER [--fork]     (two commits)
 *
 * With --fork, the author is not a maintainer, so nothing of the generated and signed feed can change or be added either.
 */
import { execFileSync } from 'node:child_process';
import { parseArgs } from 'node:util';

const { values, positionals: [before, after] } = parseArgs({ allowPositionals: true, options: { fork: { type: 'boolean' } } });
const changes = (...options) =>
  execFileSync('git', ['diff', '--name-only', '--no-renames', ...options], { encoding: 'utf8' }).split('\n').filter(Boolean);

const problems = [
  ...changes('--diff-filter=a', before, after, '--', 'registry/packages/*.vpkg').map(
    (path) => `${path} is already published and must not change. Raise the version instead.`),
  ...changes('--diff-filter=A', before, after, '--', ':(icase)registry/packages/vela.core.*.vpkg').map(
    (path) => `${path} has a name that belongs to the compiler. Its modules are not published here.`),
  ...changes('--diff-filter=a', before, after, '--', 'registry/v3/tuf/*.root.json').map(
    (path) => `${path} is already published and must not change. Add the next root instead.`),
  ...(values.fork ? changes(before, after, '--', 'registry/v3', 'registry/feed.json') : []).map(
    (path) => `${path} is generated and signed after the merge. Leave it as it was.`),
];
for (const problem of problems) console.log(`::error::${problem}`);
process.exitCode = problems.length ? 1 : 0;
