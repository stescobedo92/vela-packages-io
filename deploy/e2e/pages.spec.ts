import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import { servePages } from './pages-host';
import { Vela } from './vela';

/* The read-only site of GitHub Pages: what `npm run build:pages` writes, and a package installed from it. */
test.describe.configure({ mode: 'serial' });

const PORT = 4320;
const SITE = `http://localhost:${PORT}/vela-packages-io/`;
const FEED = `${SITE}registry/v3/index.json`;
const ID = 'vela.sample.hello';
const BUILT = resolve(__dirname, '../../dist/vela-gallery/browser');
const work = mkdtempSync(join(tmpdir(), 'vela-pages-'));
let host: Server;

test.beforeAll(async () => {
  host = await servePages(BUILT, '/vela-packages-io/', PORT);
});
test.afterAll(() => host.close());

test('the site shows the feed and hides what needs a server', async ({ page }) => {
  const problems: string[] = [];
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  page.on('request', (request) => request.url().includes('/api/') && problems.push(`called ${request.url()}`));

  await page.goto(SITE);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByRole('link', { name: ID }).first()).toBeVisible();
  await expect(page.getByRole('link', { name: 'Statistics' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: /Sign in|Register/ })).toHaveCount(0);
  await expect(page.getByText(/downloads/i)).toHaveCount(0);

  await page.getByRole('combobox').first().fill('hello');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/packages\?q=hello/);
  await page.getByRole('main').getByRole('link', { name: ID }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: ID })).toBeVisible();

  await page.getByRole('link', { name: 'Publish', exact: true }).click();
  await expect(page.getByText('This gallery is read-only for now')).toBeVisible();
  expect(problems).toEqual([]);
});

test('a shared address opens the package and says that the feed is not signed', async ({ page }) => {
  const response = await page.goto(`${SITE}packages/${ID}/0.1.0`);
  expect(response?.status(), 'Pages answers 404.html for addresses that only the app knows').toBe(404);
  await expect(page.getByText(`vela package add ${ID}@0.1.0 --source ${FEED}`)).toBeVisible();
  await expect(page.getByText('This registry does not sign its packages')).toBeVisible();
  await expect(page.getByText('$env:VELA_ALLOW_UNSIGNED = "1"')).toBeVisible();
  await expect(page.getByText('export VELA_ALLOW_UNSIGNED=1')).toBeVisible();

  const shown = (await page.locator('.hash code').innerText()).trim();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: /^Download/ }).click()]);
  const file = join(work, 'hello.vpkg');
  await download.saveAs(file);
  expect(createHash('sha256').update(readFileSync(file)).digest('hex')).toBe(shown);
});

test('the CLI installs the package only when unsigned feeds are allowed, and runs it', async () => {
  const careful = new Vela(join(work, 'home'));
  const willing = new Vela(join(work, 'home'), { VELA_ALLOW_UNSIGNED: '1' });
  expect((await careful.run(work, 'new', 'console', 'demo')).code).toBe(0);
  const project = join(work, 'demo');
  const add = `vela package add ${ID}@0.1.0 --source ${FEED}`;

  const refused = await careful.line(project, add);
  expect(refused.code, refused.output).not.toBe(0);
  expect(refused.output).toMatch(/unsigned/i);

  const added = await willing.line(project, add);
  expect(added.code, added.output).toBe(0);
  writeFileSync(
    join(project, 'src', 'main.vela'),
    `include vela.core;\ninclude ${ID} as hello;\n\nfn main() -> Int {\n    print(hello.greet("Ada"));\n    return 0;\n}\n`,
  );
  const ran = await willing.run(project, 'run', '.');
  expect(ran.code, ran.output).toBe(0);
  expect(ran.output).toContain('Hello, Ada!');

  const found = await willing.run(project, 'package', 'search', 'hello', '--source', FEED);
  expect(found.output).toContain(ID);
  const push = await willing.run(project, 'package', 'push', join(work, 'hello.vpkg'), '--source', FEED, '--api-key', 'none');
  expect(push.code, push.output).not.toBe(0);
  expect(push.output.replace(/\s+/g, ' ')).toContain('read-only');
});

test('after the move, every address opens on the new site and the feed stays', async ({ page, request }) => {
  const site = join(work, 'moved');
  cpSync(BUILT, site, { recursive: true });
  execFileSync(process.execPath, [resolve(__dirname, '../../scripts/prepare-pages.mjs'), site], {
    env: { ...process.env, GALLERY_MOVED_TO: 'https://packages.example.test/' },
  });
  const moved = await servePages(site, '/vela-packages-io/', PORT + 1);
  const old = `http://localhost:${PORT + 1}/vela-packages-io/`;
  try {
    await page.route('https://packages.example.test/**', (route) => route.fulfill({ contentType: 'text/html', body: 'The new site' }));
    for (const address of ['', 'packages?q=http', `packages/${ID}/0.1.0?tab=versions#usage`]) {
      await page.goto(old + address);
      await page.waitForURL(`https://packages.example.test/${address}`);
    }
    expect((await request.get(`${old}registry/v3/index.json`)).status()).toBe(200);
  } finally {
    moved.close();
  }
});
