import assert from 'node:assert/strict';
import { test } from 'node:test';
import { detailOf, pagesOf, sitemapOf } from './pages-html.mjs';
import { summaryOf } from './summary.mjs';

const SITE = 'https://packages.example.test/gallery/';
const APP = `<!doctype html><html lang="en"><head><title>Vela Packages</title>
<meta name="description" content="The usual text."/></head><body><app-root></app-root><noscript>Needs JavaScript.</noscript></body></html>`;

const version = (number, manifest = {}, listed = true) => ({ version: number, listed, manifest });
const math = { id: 'Acme.Math', listed: true, latestVersion: '1.2.0', versions: [version('2.0.0-beta'), version('1.2.0', { summary: 'Sums' }), version('1.0.0', { description: 'Old sums' })] };

const write = (...packages) => new Map([...pagesOf(APP, SITE, packages)].map(({ file, html }) => [file, html]));
const read = (html, pattern) => pattern.exec(html)?.[1];

test('writes one file for each address', () => {
  assert.deepEqual([...write(math).keys()], [
    'index.html', 'packages.html', 'docs.html', 'upload.html',
    'packages/acme.math/2.0.0-beta.html', 'packages/acme.math.html', 'packages/acme.math/1.2.0.html', 'packages/acme.math/1.0.0.html',
  ]);
});

test('says what each page is without running the app', () => {
  const pages = write(math);
  const latest = pages.get('packages/acme.math.html');
  assert.equal(read(latest, /<title>([^<]*)/), 'acme.math 1.2.0 | Vela Packages');
  assert.equal(read(latest, /<meta name="description" content="([^"]*)"/), 'Sums');
  assert.equal(read(latest, /<meta property="og:title" content="([^"]*)"/), 'acme.math 1.2.0');
  assert.match(latest, /<noscript><h1>acme\.math 1\.2\.0<\/h1><p>Sums<\/p><pre>vela package add &quot;acme\.math@\^1\.2\.0&quot; --source https:\/\/packages\.example\.test\/gallery\/registry\/v3\/index\.json<\/pre>/);

  const home = pages.get('index.html');
  assert.equal(read(home, /<title>([^<]*)/), 'Vela Packages');
  assert.equal(read(home, /<meta property="og:description" content="([^"]*)"/), 'The usual text.');
});

test('sends the versions of a package to one address in search engines', () => {
  const pages = write(math);
  for (const file of ['packages/acme.math.html', 'packages/acme.math/1.0.0.html', 'packages/acme.math/2.0.0-beta.html']) {
    assert.equal(read(pages.get(file), /<link rel="canonical" href="([^"]*)"/), `${SITE}packages/acme.math`);
  }
});

test('an old version installs that version, and a module of the compiler installs nothing', () => {
  const pages = write(math, { id: 'vela.core.http', listed: true, latestVersion: '1.0.0', versions: [version('1.0.0')] });
  assert.match(pages.get('packages/acme.math/1.0.0.html'), /<pre>vela package add acme\.math@1\.0\.0 /);
  assert.match(pages.get('packages/vela.core.http.html'), /<pre>include vela\.core\.http as http;<\/pre>/);
});

test('a package cannot write HTML in the site', () => {
  const summary = `"><script>alert(1)</script><noscript>' $& $1 $\``;
  const html = write({ ...math, versions: [version('1.2.0', { summary })] }).get('packages/acme.math.html');
  assert.ok(!html.includes('<script'));
  assert.equal(html.match(/<noscript>/g).length, 1);
  assert.equal(read(html, /<meta name="description" content="([^"]*)"/), '&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt;&lt;noscript&gt;&#39; $&amp; $1 $`');
});

test('a long or empty text gives a short summary', () => {
  assert.equal(summaryOf({ summary: ' ', description: 'Sums\n  and more' }), 'Sums and more');
  assert.equal(summaryOf({ summary: ' ' }), undefined);
  assert.equal(summaryOf({ summary: 'a'.repeat(300) }), 'a'.repeat(300));
  assert.equal(summaryOf({ summary: `${'a'.repeat(298)}😀😀` }), `${'a'.repeat(298)}…`);
});

test('search engines do not keep a version that its author withdrew', () => {
  const hidden = { id: 'acme.old', listed: false, latestVersion: '1.0.0', versions: [version('1.0.0', {}, false)] };
  assert.match(write(hidden).get('packages/acme.old.html'), /<meta name="robots" content="noindex">/);
  assert.doesNotMatch(write(math).get('packages/acme.math.html'), /noindex/);
  assert.doesNotMatch(sitemapOf(SITE, [hidden]), /acme\.old/);
});

test('asks early for the data of the page and for nothing else', () => {
  const preloads = (html) => [...html.matchAll(/<link rel="preload" as="fetch" crossorigin href="([^"]*)"/g)].map(([, path]) => path);
  const pages = write(math);
  assert.deepEqual(preloads(pages.get('packages.html')), ['registry/v3/query/packages.json']);
  assert.deepEqual(preloads(pages.get('packages/acme.math.html')), ['registry/v3/query/packages.json', detailOf('Acme.Math')]);
  assert.equal(detailOf('Acme.Math'), 'registry/v3/query/packages/acme.math.json');
});

test('the sitemap has each package once', () => {
  const addresses = [...sitemapOf(SITE, [math]).matchAll(/<loc>([^<]*)<\/loc>/g)].map(([, address]) => address);
  assert.deepEqual(addresses, ['', 'packages', 'docs', 'upload', 'packages/acme.math'].map((path) => SITE + path));
});

test('stops when the built page changed so much that a title or a summary would be lost', () => {
  for (const missing of [/<title>.*<\/title>/, /<meta name="description"[^>]*>/, /<\/head>/, /<noscript>/]) {
    assert.throws(() => [...pagesOf(APP.replace(missing, ''), SITE, [math])], /The built index\.html has no/);
  }
});
