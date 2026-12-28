import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { expect, failRequests, signIn, test } from './fixtures';

const sample = join(__dirname, '../registry/packages/vela.sample.hello/0.1.0/vela.sample.hello.0.1.0.vpkg');

// The page asks whether the version exists, and the browser reports the 404 of a new one.
test.use({ allowed: /status of 404/ });

test('a file dropped on the page is checked, published and found', async ({ page }) => {
  await signIn(page);
  await page.goto('/upload');
  const data = await page.evaluateHandle(
    ({ name, bytes }) => {
      const transfer = new DataTransfer();
      transfer.items.add(new File([Uint8Array.from(atob(bytes), (c) => c.charCodeAt(0))], name));
      return transfer;
    },
    { name: 'vela.sample.hello.0.1.0.vpkg', bytes: readFileSync(sample).toString('base64') },
  );
  await page.locator('.drop').dispatchEvent('drop', { dataTransfer: data });
  await expect(page.getByRole('heading', { name: 'Check it before publishing' })).toBeVisible();
  await expect(page.getByText('vela.sample.hello', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Publish 0.1.0' }).click();
  await expect(page.getByText('vela.sample.hello 0.1.0 is published')).toBeVisible();
  await page.getByRole('link', { name: 'See its page' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'vela.sample.hello' })).toBeVisible();

  await page.goto('/upload');
  await page.getByLabel(/Drop a .vpkg file here/).setInputFiles(sample);
  await expect(page.getByRole('alert')).toContainText('already published');
  await expect(page.getByRole('button', { name: 'Publish 0.1.0' })).toBeDisabled();
});

test.describe('a name that only differs in its separators', () => {
  test.use({ allowed: /status of (404|409)/ });

  test('is explained when the registry refuses it', async ({ page, request }) => {
    await signIn(page);
    await page.goto('/upload');
    await page.getByLabel(/Drop a .vpkg file here/).setInputFiles(sample);
    await failRequests(request, { path: '/api/v2/package', status: 409, code: 'name_too_similar', detail: 'Technical text of the registry.' });
    await page.getByRole('button', { name: 'Publish 0.1.0' }).click();
    await expect(page.getByRole('alert')).toContainText('except for its dots, hyphens or underscores');
  });
});

test('files that are not packages are refused before they leave the computer', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => request.method() === 'PUT' && uploads.push(request.url()));
  await signIn(page);
  await page.goto('/upload');
  const file = page.getByLabel(/Drop a .vpkg file here/);
  await file.setInputFiles({ name: 'notes.vpkg', mimeType: 'text/plain', buffer: Buffer.from('not a zip') });
  await expect(page.getByRole('alert')).toBeVisible();
  await file.setInputFiles({ name: 'big.vpkg', mimeType: 'application/zip', buffer: Buffer.alloc(1_100_000) });
  await expect(page.getByRole('alert')).toContainText(/1 MB|large/i);
  expect(uploads).toEqual([]);
});

test('an owner unlists a version with the keyboard alone, and searches stop showing the package', async ({ page }) => {
  await signIn(page);
  await page.goto('/account/packages/acme.math');
  await expect(page.getByRole('button', { name: /^Unlist/ }).first()).toBeVisible();
  const count = await page.getByRole('button', { name: /^Unlist/ }).count();
  for (let i = 0; i < count; i++) {
    await page.getByRole('button', { name: /^Unlist/ }).first().focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: /^Unlist/ }).focus();
    await page.keyboard.press('Enter');
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Unlist/ })).toHaveCount(count - i - 1);
  }
  await page.goto('/packages?q=id%3Aacme.math&prerelease=true');
  await expect(page.getByRole('heading', { name: 'Nothing matches this search' })).toBeVisible();
  await page.goto('/packages/acme.math');
  await expect(page.getByText('This version is unlisted')).toBeVisible();
});
