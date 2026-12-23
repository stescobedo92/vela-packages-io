#!/usr/bin/env node
/**
 * Turns the production build into the read-only site for GitHub Pages: it selects the static feed, copies that feed
 * next to the site, and adds the page that Pages serves for addresses that only the app knows.
 */
import { cpSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const site = join(root, 'dist', 'vela-gallery', 'browser');

if (!existsSync(join(site, 'index.html'))) {
  console.error(`There is no build in ${site}. Run "npm run build:pages".`);
  process.exit(1);
}

writeFileSync(join(site, 'config.json'), `${JSON.stringify({ feed: 'static' }, null, 2)}\n`);

// Pages cannot send a Content-Security-Policy with a nonce, so the placeholder of the server is removed.
const index = readFileSync(join(site, 'index.html'), 'utf8').replace(/ (ngcsp)?nonce="__CSP_NONCE__"/gi, '');
writeFileSync(join(site, 'index.html'), index);
writeFileSync(join(site, '404.html'), index);
writeFileSync(join(site, '.nojekyll'), '');

for (const name of ['packages', 'v3']) {
  cpSync(join(root, 'registry', name), join(site, 'registry', name), { recursive: true });
}

console.log(`GitHub Pages site ready in ${site}`);
