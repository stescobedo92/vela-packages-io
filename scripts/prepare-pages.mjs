#!/usr/bin/env node
/**
 * Turns the production build into the read-only site for GitHub Pages: it selects the static feed, copies that feed
 * next to the site, and adds the page that Pages serves for addresses that only the app knows.
 *
 * With GALLERY_MOVED_TO=https://packages.example.com the pages send visitors to the same address on that site instead. The
 * feed stays, because projects that installed from it have its URL in their vela.toml and vela.lock.
 */
import { cpSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { addPreloads } from './preload.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const site = process.argv[2] ?? join(root, 'dist', 'vela-gallery', 'browser');

if (!existsSync(join(site, 'index.html'))) {
  console.error(`There is no build in ${site}. Run "npm run build:pages".`);
  process.exit(1);
}

writeFileSync(join(site, 'config.json'), `${JSON.stringify({ feed: 'static' }, null, 2)}\n`);

// Pages cannot send a Content-Security-Policy with a nonce, so the placeholder of the server is removed.
const app = readFileSync(join(site, 'index.html'), 'utf8').replace(/ (ngcsp)?nonce="__CSP_NONCE__"/gi, '');
const movedTo = process.env.GALLERY_MOVED_TO;
const index = movedTo ? redirect(new URL(movedTo).origin, /<base href="([^"]*)"/.exec(app)?.[1] ?? '/') : addPreloads(app, site);
writeFileSync(join(site, 'index.html'), index);
writeFileSync(join(site, '404.html'), index);
writeFileSync(join(site, '.nojekyll'), '');

for (const name of ['packages', 'v3']) {
  cpSync(join(root, 'registry', name), join(site, 'registry', name), { recursive: true });
}

console.log(`GitHub Pages site ready in ${site}${movedTo ? `; it sends visitors to ${movedTo}` : ''}`);

function redirect(origin, base) {
  if (!origin.startsWith('https://')) throw new Error('GALLERY_MOVED_TO must start with https://.');
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Vela Packages has moved</title>
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <link rel="canonical" href="${origin}/" />
    <script>
      location.replace(${JSON.stringify(origin)} + '/' + location.pathname.slice(${base.length}) + location.search + location.hash);
    </script>
  </head>
  <body>
    <p>Vela Packages has moved to <a href="${origin}/">${origin}</a>.</p>
  </body>
</html>
`;
}
