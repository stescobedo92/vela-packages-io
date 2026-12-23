import { expect, failRequests, test } from './fixtures';

const results = '.results app-package-row, .results li';

test('suggestions work with the keyboard and open the package', async ({ page }) => {
  await page.goto('/');
  const box = page.getByRole('combobox', { name: 'Search packages' });
  await box.fill('acme');
  await expect(page.getByRole('option').first()).toBeVisible();
  await expect(box).toHaveAttribute('aria-expanded', 'true');

  await box.press('Escape');
  await expect(page.getByRole('option')).toHaveCount(0);
  await box.press('ArrowDown');
  const active = page.getByRole('option', { selected: true });
  await expect(active).toHaveCount(1);
  await expect(box).toHaveAttribute('aria-activedescendant', (await active.getAttribute('id'))!);
  const id = await active.innerText();
  await box.press('Enter');
  await expect(page).toHaveURL(`/packages/${id}`);
  await expect(page.getByRole('heading', { level: 1, name: id })).toBeVisible();
});

test('the search is in the address, so it can be shared and the back button works', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('combobox').fill('http');
  await page.getByRole('combobox').press('Enter');
  await expect(page).toHaveURL('/packages?q=http');
  await expect(page.getByRole('status').filter({ hasText: /packages? for http/ })).toBeVisible();

  await page.getByRole('radio', { name: 'Linux' }).check();
  await expect(page).toHaveURL(/q=http&target=linux/);
  await page.getByLabel('Sort by').selectOption('downloads');
  await expect(page).toHaveURL(/sort=downloads/);

  await page.goBack();
  await expect(page).toHaveURL('/packages?q=http&target=linux');
  await page.goBack();
  await expect(page.getByRole('radio', { name: 'Any platform' })).toBeChecked();

  await page.goto('/packages?q=http&target=linux&prerelease=true');
  await expect(page.getByRole('radio', { name: 'Linux' })).toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Include prereleases' })).toBeChecked();
  await expect(page.getByRole('combobox', { name: 'Search packages' })).toHaveValue('http');
});

test('the server gives one page at a time', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', (request) => request.url().includes('/api/v1/packages?') && asked.push(new URL(request.url()).search));
  await page.goto('/packages');
  await expect(page.getByRole('status').filter({ hasText: 'packages' })).toBeVisible();
  const first = await page.locator(results).first().innerText();
  await page.getByRole('navigation', { name: /pages/i }).getByRole('link', { name: 'Page 2' }).click();
  await expect(page).toHaveURL('/packages?page=2');
  await expect.poll(() => page.locator(results).first().innerText()).not.toBe(first);
  expect(asked.at(-1)).toContain('skip=20&take=20');
});

test('no results, a page past the end and strange values all explain what to do', async ({ page }) => {
  await page.goto('/packages?q=doesnotexist');
  await expect(page.getByRole('heading', { name: 'Nothing matches this search' })).toBeVisible();
  await page.goto('/packages?page=400');
  await expect(page.getByRole('heading', { name: 'There are not that many pages' })).toBeVisible();
  await page.goto('/packages?page=-1&kind=zzz&sort=%00&target=%3Cscript%3E');
  await expect(page.locator(results).first()).toBeVisible();
  await page.goto('/packages?q=%3Cimg%20src%3Dx%20onerror%3Dalert(1)%3E');
  await expect(page.getByRole('status').filter({ hasText: '<img src=x onerror=alert(1)>' })).toBeVisible();
});

test.describe('when the registry fails', () => {
  test.use({ allowed: /Failed to load resource/ });

  test('the page says so and can try again', async ({ page, request }) => {
    await failRequests(request, { path: '/api/v1/packages', status: 503, code: 'server_error', detail: 'The database is busy.' });
    await page.goto('/packages?q=http');
    await expect(page.getByText('The search did not work')).toBeVisible();
    await failRequests(request, null);
    await page.getByRole('button', { name: /again/i }).click();
    await expect(page.locator(results).first()).toBeVisible();
  });
});

test('an empty registry invites to publish', async ({ page }) => {
  await page.goto('http://localhost:4316/packages');
  await expect(page.getByRole('heading', { name: 'There are no packages yet' })).toBeVisible();
  await page.goto('http://localhost:4316/');
  await expect(page.getByRole('main').getByRole('link', { name: /publish/i }).first()).toBeVisible();
  await expect(page.getByText(/NaN|undefined|null/)).toHaveCount(0);
});

test.describe('after an update of the site', () => {
  test.use({ allowed: /status of 404|dynamically imported module/ });

  test('a page that was open loads the new version when it needs a file that is gone', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    // The files of the old version stop existing until the page loads again.
    let updated = false;
    await page.route(/\/chunk-[A-Z0-9]+\.js$/, (route) => (updated ? route.continue() : route.fulfill({ status: 404 })));
    page.on('request', (request) => (updated ||= request.isNavigationRequest()));
    await page.getByRole('navigation', { name: 'Site' }).getByRole('link', { name: 'Docs' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Using Vela packages' })).toBeVisible();
    expect(updated).toBe(true);
  });
});
