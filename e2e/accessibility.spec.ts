import AxeBuilder from '@axe-core/playwright';
import { Page } from '@playwright/test';
import { expect, failRequests, signIn, test } from './fixtures';

const visitor = [
  '/', '/packages', '/packages?q=http&target=linux', '/packages?q=doesnotexist', '/packages/acme.math', '/packages/acme.math?tab=versions',
  '/packages/acme.math?tab=dependencies', '/packages/acme.math?tab=stats', '/packages/evil.readme', '/packages/no.such.package',
  '/profiles/ana', '/stats', '/docs', '/upload', '/login', '/register', '/nothing',
];
const owner = ['/upload', '/account', '/account/packages', '/account/packages/acme.math', '/account/api-keys', '/account/invitations', '/report/acme.math'];
const administrator = ['/admin/prefixes', '/admin/reports'];

// Pages that do not exist, and the first answer to a sign-in with two factors.
test.use({ allowed: /status of (401|404)/ });
test.setTimeout(120_000);

/** Automated rules find about half of the problems; the keyboard and screen reader names are tested in the other files. */
async function check(page: Page, path: string): Promise<string[]> {
  await page.goto(path);
  await page.waitForLoadState('networkidle');
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze();
  const problems = violations.map((v) => `${path}: ${v.id} (${v.help}) ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}`);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (overflow > 0) problems.push(`${path}: the page is ${overflow}px too wide`);
  if ((await page.getByRole('heading', { level: 1 }).count()) !== 1) problems.push(`${path}: it needs exactly one h1`);
  const joined = /\S*[a-z]\.[A-Z][a-z]\S*/.exec(await page.getByRole('main').innerText());
  if (joined) problems.push(`${path}: two sentences without a space: ${joined[0]}`);
  return problems;
}

for (const scheme of ['light', 'dark'] as const) {
  for (const width of [360, 1280]) {
    test(`every page passes the automatic rules and fits: ${scheme}, ${width}px`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.setViewportSize({ width, height: 900 });
      const problems: string[] = [];
      for (const path of visitor) problems.push(...(await check(page, path)));
      await signIn(page);
      for (const path of owner) problems.push(...(await check(page, path)));
      await page.context().clearCookies();
      await signIn(page, 'root');
      for (const path of administrator) problems.push(...(await check(page, path)));
      expect(problems).toEqual([]);
    });
  }
}

test.describe('when the registry does not answer', () => {
  test.use({ allowed: /status of (401|503)/ });

  test('every page still says where you are', async ({ page, request }) => {
    await failRequests(request, { path: '/api/v1', status: 503, code: 'server_error', detail: 'The database is busy.' });
    const problems: string[] = [];
    for (const path of ['/', '/packages', '/packages/acme.math', '/profiles/ana', '/stats', '/docs']) {
      problems.push(...(await check(page, path)));
      await expect(page.getByRole('main').getByRole('button', { name: 'Try again' }).first(), path).toBeVisible();
    }
    expect(problems).toEqual([]);
  });
});

test('the header has room for the search box at every width', async ({ page }) => {
  await page.goto('/packages/acme.math');
  const box = page.getByRole('combobox', { name: 'Search packages' });
  for (let width = 320; width <= 1440; width += 80) {
    await page.setViewportSize({ width, height: 800 });
    expect((await box.boundingBox())!.width, `${width}px`).toBeGreaterThan(160);
  }
});

test('the first Tab offers to skip to the content, and a new page is announced', async ({ page }) => {
  await page.goto('/docs');
  // The link exists when the app runs, and before that the key does nothing.
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: /Skip to/ });
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => !!document.activeElement?.closest('main'))).toBe(true);

  await page.getByRole('navigation', { name: 'Site' }).getByRole('link', { name: 'Statistics' }).click();
  await expect(page).toHaveTitle(/Statistics/);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});

test('on a phone the menu opens and closes with the keyboard', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/');
  const button = page.getByRole('button', { name: 'Menu' });
  await expect(page.getByRole('navigation', { name: 'Site' })).toBeHidden();
  await button.focus();
  await page.keyboard.press('Enter');
  await expect(button).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('navigation', { name: 'Site' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('navigation', { name: 'Site' })).toBeHidden();
  await expect(button).toBeFocused();
});
