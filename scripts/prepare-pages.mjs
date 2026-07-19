#!/usr/bin/env node
/**
 * Prepares the Angular browser build for GitHub Pages:
 * - SPA fallback (404.html)
 * - .nojekyll
 * - copies static registry feed next to the app
 */
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  writeFileSync,
} from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const browserDir = join(root, 'dist', 'vela-gallery', 'browser');
const registrySrc = join(root, 'registry');

if (!existsSync(join(browserDir, 'index.html'))) {
  console.error(`Missing build output: ${browserDir}/index.html`);
  process.exit(1);
}

copyFileSync(join(browserDir, 'index.html'), join(browserDir, '404.html'));
writeFileSync(join(browserDir, '.nojekyll'), '');

const registryDest = join(browserDir, 'registry');
mkdirSync(registryDest, { recursive: true });
cpSync(registrySrc, registryDest, { recursive: true });

console.log('GitHub Pages artifacts ready in dist/vela-gallery/browser');
console.log('  - 404.html (SPA fallback)');
console.log('  - .nojekyll');
console.log('  - registry/ (package feed + uploads)');
