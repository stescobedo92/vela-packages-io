import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, test } from './fixtures';

test('the package page shows how to install it, its versions and its statistics', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/packages/acme.math');
  await expect(page.getByRole('heading', { level: 1, name: 'acme.math' })).toBeVisible();
  await expect(page).toHaveTitle(/acme\.math/);

  await page.getByRole('button', { name: 'Copy the install command' }).click();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toMatch(/^vela package add "acme\.math@\^\d+\.\d+\.\d+" --source http:\/\/localhost:4315\/v3\/index\.json$/);

  await page.getByRole('tab', { name: /Versions/ }).click();
  await expect(page).toHaveURL(/tab=versions/);
  const versions = page.getByRole('tabpanel', { name: /Versions/ }).getByRole('row');
  await expect(versions).toHaveCount(6); // The header and five versions.
  await versions.last().getByRole('link').click();
  await expect(page).toHaveURL(/\/packages\/acme\.math\/\d/);
  await expect(page.getByText('There is a newer version')).toBeVisible();
  // The address names one version, so the command installs that one.
  await expect(page.locator('#install-panel code')).toHaveText(/^vela package add acme\.math@\d\S* --source /);
});

test('tabs follow the keyboard pattern', async ({ page }) => {
  await page.goto('/packages/acme.math');
  const tabs = page.getByRole('tablist', { name: 'About this package' }).getByRole('tab');
  await tabs.first().focus();
  await page.keyboard.press('ArrowRight');
  await expect(tabs.nth(1)).toBeFocused();
  await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('End');
  await expect(tabs.last()).toBeFocused();
  await page.keyboard.press('Home');
  await expect(tabs.first()).toHaveAttribute('aria-selected', 'true');
});

test('the downloaded file has the checksum of the page', async ({ page }) => {
  await page.goto('/packages/acme.math');
  const download = page.waitForEvent('download');
  await page.getByRole('link', { name: /Download/ }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^acme\.math\..+\.vpkg$/);
  const hash = createHash('sha256').update(readFileSync(await file.path())).digest('hex');
  await expect(page.locator('.hash code')).toHaveText(hash);
});

test('a hostile README cannot run code, send data or cover the page', async ({ page }) => {
  const outside: string[] = [];
  page.on('request', (request) => !request.url().startsWith('http://localhost') && outside.push(request.url()));
  page.on('dialog', (dialog) => {
    outside.push(`dialog: ${dialog.message()}`);
    void dialog.dismiss();
  });
  await page.goto('/packages/evil.readme');
  const readme = page.locator('app-markdown');
  await expect(readme).toBeVisible();
  expect(await readme.locator('script, style, iframe, object, form, input, button, svg, [style], [onclick], [onerror]').count()).toBe(0);
  for (const link of await readme.getByRole('link').all()) {
    expect(await link.getAttribute('href')).toMatch(/^(https?:|mailto:|#readme-)/);
    if (!(await link.getAttribute('href'))?.startsWith('#')) expect(await link.getAttribute('rel')).toContain('nofollow');
  }
  expect(await page.evaluate(() => ['hacked', 'pwned'].filter((name) => name in window))).toEqual([]);
  // Images over https are allowed; nothing else may leave.
  expect(outside.filter((url) => !/\.(png|jpe?g|gif|svg|webp)(\?|$)/i.test(url))).toEqual([]);
});

test.describe('addresses that do not exist', () => {
  test.use({ allowed: /status of 404/ });

  test('are explained', async ({ page }) => {
    await page.goto('/packages/no.such.package');
    await expect(page.getByRole('heading', { name: /There is no package called/ })).toBeVisible();
    await page.goto('/packages/acme.math/99.0.0');
    await expect(page.getByRole('heading', { name: /has no version 99\.0\.0/ })).toBeVisible();
    await page.goto('/profiles/nobody');
    await expect(page.getByRole('main').getByRole('heading').first()).toBeVisible();
    await page.goto('/nothing/here');
    await expect(page).toHaveTitle(/Page not found/);
  });
});
