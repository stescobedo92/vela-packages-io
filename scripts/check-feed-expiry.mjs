#!/usr/bin/env node
/** Fails when a signature of the feed expires in fewer days than the first argument. See "Sign the feed" in registry/README.md. */
import { readFileSync } from 'node:fs';

const minimum = Number(process.argv[2] ?? 1);
for (const name of ['root', 'targets']) {
  const { expires } = JSON.parse(readFileSync(new URL(`../registry/v3/tuf/${name}.json`, import.meta.url), 'utf8')).signed;
  const days = Math.floor((Date.parse(expires) - Date.now()) / 86_400_000);
  console.log(`${name}.json expires on ${expires}, in ${days} days.`);
  if (!(days >= minimum)) {
    console.log(`::error::Sign the feed again: ${name}.json expires in ${days} days and must have at least ${minimum}.`);
    process.exitCode = 1;
  }
}
