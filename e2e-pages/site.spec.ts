import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import { servePages } from '../deploy/e2e/pages-host';

const BUILT = resolve(__dirname, '../dist/vela-gallery/browser');
const PORT = 4321;
const SITE = `http://localhost:${PORT}/vela-packages-io/`;
const PUBLIC = 'https://stescobedo92.github.io/vela-packages-io/';
const PAGES = ['', 'packages', 'docs', 'upload', 'packages/vela.std.cli', 'packages/vela.std.cli/0.1.0', 'packages/vela.core.http'];
let host: Server;

test.beforeAll(async () => {
  host = await servePages(BUILT, '/vela-packages-io/', PORT);
});
test.afterAll(() => host.close());

for (const path of PAGES) {
  test(`/${path} has a file of its own and works`, async ({ page, request }) => {
    const problems: string[] = [];
    page.on('console', (message) => ['error', 'warning'].includes(message.type()) && problems.push(message.text()));
    page.on('pageerror', (error) => problems.push(error.message));

    const response = await page.goto(SITE + path);
    expect(response?.status()).toBe(200);
    const html = await response!.text();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.waitForLoadState('networkidle');

    // What a search engine or a chat reads without running the app is what the app says.
    expect(/<title>([^<]*)<\/title>/.exec(html)?.[1]).toBe(await page.title());
    const canonical = /<link rel="canonical" href="([^"]*)"/.exec(html)?.[1];
    expect(canonical).toBe(PUBLIC + path.replace('/0.1.0', ''));
    expect((await request.get(canonical!.replace(PUBLIC, SITE))).status()).toBe(200);
    expect(problems).toEqual([]);
  });
}

test('a page downloads only the data that it shows', async ({ page }) => {
  const data: string[] = [];
  page.on('request', (request) => request.url().includes('/registry/') && data.push(request.url().replace(`${SITE}registry/v3/query/`, '')));

  await page.goto(`${SITE}packages`);
  await expect(page.getByRole('link', { name: 'vela.std.cli' })).toBeVisible();
  expect(data).toEqual(['packages.json']);

  await page.getByRole('link', { name: 'vela.std.cli' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'vela.std.cli' })).toBeVisible();
  expect(data).toEqual(['packages.json', 'packages/vela.std.cli.json']);
});

test('the front page leads to the documentation of a module that the compiler contains', async ({ page }) => {
  await page.goto(SITE);
  await page.getByRole('region', { name: 'Included in Vela' }).getByRole('link', { name: 'vela.core.http' }).click();
  await expect(page.getByRole('heading', { name: 'Vela already includes this module' })).toBeVisible();
  await expect(page.getByText('include vela.core.http as http;').first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Functions' })).toBeVisible();
});

test('the address of the first page is not shared from another one', async ({ page }) => {
  await page.goto(`${SITE}packages/vela.std.cli`);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `${PUBLIC}packages/vela.std.cli`);
  await page.getByRole('link', { name: 'Docs' }).first().click();
  await expect(page).toHaveURL(`${SITE}docs`);
  await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
});

test('after the move, every address opens on the new site', async ({ page }) => {
  const work = mkdtempSync(join(tmpdir(), 'vela-moved-'));
  cpSync(BUILT, work, { recursive: true });
  execFileSync(process.execPath, [resolve(__dirname, '../scripts/prepare-pages.mjs'), work], {
    env: { ...process.env, GALLERY_MOVED_TO: 'https://packages.example.test/' },
  });
  const moved = await servePages(work, '/vela-packages-io/', PORT + 1);
  try {
    await page.route('https://packages.example.test/**', (route) => route.fulfill({ contentType: 'text/html', body: 'The new site' }));
    const html = await (await page.request.get(`http://localhost:${PORT + 1}/vela-packages-io/packages/vela.std.cli`)).text();
    expect(html).toContain('<link rel="canonical" href="https://packages.example.test/packages/vela.std.cli" />');
    for (const address of ['', 'packages?q=http', 'packages/vela.std.cli/0.1.0?tab=versions#usage', 'packages/acme.nothing']) {
      await page.goto(`http://localhost:${PORT + 1}/vela-packages-io/${address}`);
      await page.waitForURL(`https://packages.example.test/${address}`);
    }
  } finally {
    moved.close();
    rmSync(work, { recursive: true });
  }
});

test('an address that nobody knows says so, with status 404', async ({ page }) => {
  expect((await page.goto(`${SITE}packages/acme.nothing`))?.status()).toBe(404);
  await expect(page.getByRole('heading', { name: /There is no package called/ })).toBeVisible();
});

test('the sitemap has the address of every listed package once', async ({ request }) => {
  const sitemap = await (await request.get(`${SITE}sitemap.xml`)).text();
  const feed = await (await request.get(`${SITE}registry/v3/query/packages.json`)).json();
  const addresses = [...sitemap.matchAll(/<loc>([^<]*)<\/loc>/g)].map(([, address]) => address);
  const listed = feed.data.filter((item: { listed: boolean }) => item.listed).map((item: { id: string }) => `packages/${item.id.toLowerCase()}`);
  expect(addresses).toEqual(['', 'packages', 'docs', 'upload', ...listed].map((path) => PUBLIC + path));
});
