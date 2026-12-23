import { expect, failRequests, signIn, test } from './fixtures';

test.describe('register', () => {
  test.use({ allowed: /status of 409/ });

  test('explains each mistake next to its field and moves there', async ({ page }) => {
    await page.goto('/register');
    await page.getByRole('button', { name: 'Create account' }).click();
    const handle = page.getByLabel('User name');
    await expect(handle).toBeFocused();
    await expect(handle).toHaveAccessibleDescription(/Enter a user name/);
    await expect(handle).toHaveAttribute('aria-invalid', 'true');

    await handle.fill('ANA');
    await expect(handle).toHaveValue('ana');
    await page.getByLabel('Email').fill('new@example.test');
    await page.getByRole('textbox', { name: 'Password' }).fill('short');
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page.getByRole('textbox', { name: 'Password' })).toHaveAccessibleDescription(/at least 10 characters/);

    await page.getByRole('textbox', { name: 'Password' }).fill('sail-Harbor-42');
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(handle).toHaveAccessibleDescription(/use/);
    await handle.fill('newcomer');
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page).toHaveURL('/upload');
    await expect(page.getByRole('button', { name: 'newcomer' })).toBeVisible();
  });
});

test('after signing in, only addresses of this site are followed', async ({ page }) => {
  for (const target of ['https://evil.example', '//evil.example', '/\\evil.example', 'javascript:alert(1)']) {
    await page.goto(`/login?returnUrl=${encodeURIComponent(target)}`);
    await page.getByLabel('User name or email').fill('ana');
    await page.getByRole('textbox', { name: 'Password' }).fill('correct horse battery');
    await page.getByRole('main').getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('button', { name: 'ana' })).toBeVisible();
    expect(new URL(page.url()).origin).toBe('http://localhost:4315');
    await page.getByRole('button', { name: 'ana' }).click();
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page.getByRole('banner').getByRole('link', { name: 'Sign in' })).toBeVisible();
  }
});

test('an API key is shown once, with the command that saves it', async ({ page }) => {
  await signIn(page);
  await page.goto('/account/api-keys');
  await page.getByLabel('Name').fill('Laptop');
  await page.getByRole('button', { name: 'Create key' }).click();
  const secret = await page.locator('.secret code').innerText();
  expect(secret).toMatch(/^test_/);
  // The command asks for the key. As an argument, other users of the computer could read it.
  await expect(page.locator('app-command').filter({ hasText: 'vela package login' })).toContainText('vela package login --source http://localhost:4315/v3/index.json');
  await expect(page.locator('app-command').filter({ hasText: secret })).toHaveCount(0);
  await expect(page.getByText('--api-key')).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Laptop' })).toBeVisible();
  await expect(page.getByText(secret)).toHaveCount(0);

  await page.getByRole('button', { name: 'Revoke Laptop' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Revoke Laptop' })).toBeFocused();
  await page.getByRole('button', { name: 'Revoke Laptop' }).click();
  await dialog.getByRole('button', { name: /Revoke/ }).click();
  await expect(page.getByText('You have no keys.')).toBeVisible();
});

test.describe('when the session ends', () => {
  test.use({ allowed: /status of (401|429)/ });

  test('the page asks to sign in and comes back', async ({ page, context }) => {
    await signIn(page);
    await page.goto('/account/packages');
    await expect(page.getByRole('heading', { level: 1, name: 'Your packages' })).toBeVisible();
    await context.clearCookies();
    await page.goto('/account/api-keys');
    await expect(page).toHaveURL(/\/login\?returnUrl=%2Faccount%2Fapi-keys/);
    await page.getByLabel('User name or email').fill('ana');
    await page.getByRole('textbox', { name: 'Password' }).fill('correct horse battery');
    await page.getByRole('main').getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL('/account/api-keys');
  });

  test('too many attempts say how long to wait', async ({ page, request }) => {
    await failRequests(request, { path: '/api/v1/auth/login', status: 429, code: 'rate_limited', detail: 'Too many requests.', extra: { retryAfter: 40 } });
    await page.goto('/login');
    await page.getByLabel('User name or email').fill('ana');
    await page.getByRole('textbox', { name: 'Password' }).fill('wrong-password');
    await page.getByRole('main').getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('alert')).toContainText('40 seconds');
  });
});

test.describe('pages of administrators', () => {
  // The first answer to a sign-in with two factors.
  test.use({ allowed: /status of 401/ });

  test('are not for everybody', async ({ page }) => {
    await signIn(page);
    await page.goto('/admin/reports');
    await expect(page).toHaveURL('/');
    await page.context().clearCookies();
    await signIn(page, 'root');
    await page.goto('/admin/reports');
    await expect(page.getByText('The README tries to run a script.')).toBeVisible();
  });
});
