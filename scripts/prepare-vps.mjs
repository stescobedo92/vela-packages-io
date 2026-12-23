/*
 * Prepares the output of `npm run build:vps` for Caddy (used by deploy/Dockerfile):
 * a new CSP nonce in every response, and files compressed once, at the highest level, instead of on every request.
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';
import { addPreloads } from './preload.mjs';

const site = process.argv[2];
if (!site) throw new Error('Usage: node scripts/prepare-vps.mjs FOLDER');

const page = join(site, 'index.html');
const html = readFileSync(page, 'utf8');
if (!html.includes('"__CSP_NONCE__"')) throw new Error(`${page} has no __CSP_NONCE__ to replace.`);
if (html.includes('{{')) throw new Error(`${page} has "{{", which Caddy would run as a template.`);
writeFileSync(page, addPreloads(html, site).replaceAll('__CSP_NONCE__', '{{placeholder "http.request.uuid"}}'));

const config = JSON.parse(readFileSync(join(site, 'config.json'), 'utf8'));
if (config.feed !== 'server') throw new Error('config.json must select the registry server.');

const files = readdirSync(site, { recursive: true }).map((name) => join(site, name));
for (const file of files.filter((name) => /\.(?:js|css|svg)$/.test(name))) {
  const content = readFileSync(file);
  // A name that only the read-only client of GitHub Pages has.
  if (content.includes('rootFingerprint')) throw new Error(`${file} has code of the static feed; build with "npm run build:vps".`);
  writeFileSync(`${file}.br`, brotliCompressSync(content, { params: { [constants.BROTLI_PARAM_SIZE_HINT]: content.length } }));
  writeFileSync(`${file}.gz`, gzipSync(content, { level: 9 }));
}
