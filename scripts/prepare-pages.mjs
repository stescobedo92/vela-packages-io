#!/usr/bin/env node
/**
 * Turns the production build into the read-only site for GitHub Pages: it selects the static feed, copies that feed
 * next to the site, and writes one HTML file for each page and the one that Pages serves for addresses that nobody knows.
 *
 * With GALLERY_MOVED_TO=https://packages.example.com all these pages send visitors to the same address on that site instead. The
 * feed stays, because projects that installed from it have its URL in their vela.toml and vela.lock.
 */
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pagesOf, sitemapOf } from './pages-html.mjs';
import { addPreloads } from './preload.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const site = process.argv[2] ?? join(root, 'dist', 'vela-gallery', 'browser');
const registry = process.argv[3] ?? join(root, 'registry');

if (!existsSync(join(site, 'index.html'))) {
  console.error(`There is no build in ${site}. Run "npm run build:pages".`);
  process.exit(1);
}

writeFileSync(join(site, 'config.json'), `${JSON.stringify({ feed: 'static' }, null, 2)}\n`);

// Pages cannot send a Content-Security-Policy with a nonce, so the placeholder of the server is removed.
const app = readFileSync(join(site, 'index.html'), 'utf8').replace(/ (ngcsp)?nonce="__CSP_NONCE__"/gi, '');
const movedTo = process.env.GALLERY_MOVED_TO;
if (!app.includes('<app-root>') || (!movedTo && app.includes('<link rel="canonical"'))) {
  console.error(`The build in ${site} is already a GitHub Pages site. Run "npm run build:pages" to build it again.`);
  process.exit(1);
}
const index = movedTo ? redirect(movedTo, app, '') : addPreloads(app, site);
writeFileSync(join(site, 'index.html'), index);
writeFileSync(join(site, '404.html'), index);
writeFileSync(join(site, '.nojekyll'), '');

// Only the feed that was checked: a file of the build with the same address would be published next to it.
rmSync(join(site, 'registry'), { recursive: true, force: true });
for (const name of ['packages', 'v3']) {
  cpSync(join(registry, name), join(site, 'registry', name), { recursive: true });
}

const feed = join(registry, 'v3');
const packages = readdirSync(join(feed, 'query', 'packages')).map((name) => json(join(feed, 'query', 'packages', name)));
// The feed has the public address of the CLI's index, and the gallery lies two folders above it.
const { '@id': source } = json(join(feed, 'index.json')).resources.find((resource) => resource['@type'].startsWith('PackageBaseAddress'));
const address = new URL('../../', source).href;
let pages = 0;
for (const { file, html } of pagesOf(movedTo ? app : index, address, packages)) {
  mkdirSync(dirname(join(site, file)), { recursive: true });
  writeFileSync(join(site, file), movedTo ? redirect(movedTo, app, file.replace(/(^index)?\.html$/, '')) : html);
  pages += 1;
}
if (!movedTo) writeFileSync(join(site, 'sitemap.xml'), sitemapOf(address, packages));

console.log(`GitHub Pages site ready in ${site} with ${pages} pages${movedTo ? `; they send visitors to ${movedTo}` : ''}`);

function json(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

/** The page that sends visitors from `path`, or from the address that they opened when it has no page, to the new site. */
function redirect(movedTo, app, path) {
  const { origin } = new URL(movedTo);
  const base = /<base href="([^"]*)"/.exec(app)?.[1] ?? '/';
  if (!origin.startsWith('https://')) throw new Error('GALLERY_MOVED_TO must start with https://.');
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Vela Packages has moved</title>
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <link rel="canonical" href="${origin}/${path}" />
    <script>
      location.replace(${JSON.stringify(origin)} + '/' + location.pathname.slice(${base.length}) + location.search + location.hash);
    </script>
  </head>
  <body>
    <p>Vela Packages has moved to <a href="${origin}/${path}">${origin}</a>.</p>
  </body>
</html>
`;
}
