import { APIRequestContext, Page } from '@playwright/test';
import { PASSWORD, expect, failRequests, isSignedIn, signIn, signInElsewhere, signOutElsewhere, test as base } from './fixtures';

/** `other` is one more browser, besides the page and `request`. */
const test = base.extend<{ other: APIRequestContext }>({
  other: async ({ playwright, baseURL }, use) => {
    const context = await playwright.request.newContext({ baseURL });
    await use(context);
    await context.dispose();
  },
});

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

test.describe('an API key some time after signing in', () => {
  test.use({ allowed: /status of (400|403)/ });

  test('needs the password again', async ({ page, request }) => {
    await signIn(page);
    await page.goto('/account/api-keys');
    const password = page.getByRole('textbox', { name: 'Password' });
    await expect(password).toHaveCount(0);
    await request.post('/test/stale');
    await page.getByLabel('Name').fill('Laptop');
    await page.getByRole('button', { name: 'Create key' }).click();
    await expect(password).toBeFocused();
    await expect(password).toHaveAccessibleDescription(/Enter your password/);
    await expect(page.locator('.secret')).toHaveCount(0);

    await password.fill('not my password');
    await page.getByRole('button', { name: 'Create key' }).click();
    await expect(password).toHaveAccessibleDescription(/not correct/);
    await password.fill(PASSWORD);
    await page.getByRole('button', { name: 'Create key' }).click();
    await expect(page.locator('.secret code')).toHaveText(/^test_/);
    await expect(password).toHaveCount(0);
  });
});

test('changing the password deletes the API keys unless the person refuses', async ({ page }) => {
  await signIn(page);
  const createKey = async (name: string) => {
    await page.goto('/account/api-keys');
    await page.getByLabel('Name').fill(name);
    await page.getByRole('button', { name: 'Create key' }).click();
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
  };
  const change = async (current: string, next: string, keepKeys: boolean) => {
    await page.goto('/account');
    const revoke = page.getByRole('checkbox', { name: /delete my API keys/ });
    await expect(revoke).toBeChecked();
    if (keepKeys) await revoke.uncheck();
    await page.getByRole('textbox', { name: 'Current password' }).fill(current);
    await page.getByRole('textbox', { name: 'New password' }).fill(next);
    await page.getByRole('button', { name: 'Change password' }).click();
    await expect(page.getByText('Password changed')).toBeVisible();
    await page.goto('/account/api-keys');
  };
  await createKey('Laptop');
  await change(PASSWORD, 'sail-Harbor-42', true);
  await expect(page.getByRole('heading', { name: 'Laptop' })).toBeVisible();
  await change('sail-Harbor-42', 'sail-Harbor-43', false);
  await expect(page.getByText('You have no keys.')).toBeVisible();
});

test.describe('the sessions of an account', () => {
  test.use({ allowed: /status of (400|403|404)/ });

  const heading = (page: Page) => page.getByRole('heading', { name: 'Where you are signed in' });
  const sessionsOf = (page: Page) => page.getByRole('list', { name: 'Where you are signed in' }).getByRole('listitem');
  const passwordOf = (page: Page) => page.getByRole('textbox', { name: 'Password', exact: true });
  const signOut = { name: /^Sign out the browser of / };

  test('are closed one by one, and only the chosen one', async ({ page, request, other }) => {
    await signInElsewhere(request);
    await signInElsewhere(other);
    await signIn(page);
    await page.goto('/account');
    const sessions = sessionsOf(page);
    await expect(sessions).toHaveCount(3);
    // Signing out of this browser is in the menu of the header.
    await expect(sessions.filter({ hasText: 'This browser' }).getByRole('button')).toHaveCount(0);
    const end = new Date(Date.now() + 14 * 86_400_000).toLocaleDateString('en-US', { dateStyle: 'medium' });
    await expect(sessions.first()).toContainText(`Ends on ${end}. Using it may extend that.`);

    // The latest sign-in comes first.
    await sessions.nth(2).getByRole('button', signOut).click();
    await expect(page.getByRole('status').getByText('That browser was signed out.')).toBeVisible();
    await expect(heading(page)).toBeFocused();
    await expect(sessions).toHaveCount(2);
    expect(await isSignedIn(request)).toBe(false);
    expect(await isSignedIn(other)).toBe(true);

    // The next one starts without the message of the last one.
    await request.post('/test/stale');
    await sessions.nth(1).getByRole('button', signOut).click();
    await expect(passwordOf(page)).toBeFocused();
    await expect(page.getByText('That browser was signed out.')).toHaveCount(0);
  });

  test('need the password some time after signing in', async ({ page, request, other }) => {
    await signInElsewhere(request);
    await signInElsewhere(other);
    await signIn(page);
    await page.goto('/account');
    const sessions = sessionsOf(page);
    const password = passwordOf(page);
    const confirm = page.getByRole('form', { name: 'Where you are signed in' }).locator('button[type=submit]');

    await request.post('/test/stale');
    await sessions.nth(1).getByRole('button', signOut).click();
    await expect(password).toBeFocused();
    await expect(password).toHaveAccessibleDescription(/Enter your password/);
    await expect(confirm).toHaveAccessibleName(signOut.name);
    await expect(sessions.nth(1)).toHaveAttribute('aria-current', 'true');
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(password).toHaveCount(0);
    await expect(sessions.nth(1).getByRole('button', signOut)).toBeFocused();
    await expect(sessions.nth(1)).not.toHaveAttribute('aria-current');

    await sessions.nth(1).getByRole('button', signOut).click();
    await password.fill('not my password');
    await confirm.click();
    await expect(password).toHaveAccessibleDescription(/The password is not correct/);
    expect(await isSignedIn(other)).toBe(true);

    await password.fill(PASSWORD);
    await confirm.click();
    await expect(page.getByText('That browser was signed out.')).toBeVisible();
    await expect(sessions).toHaveCount(2);
    await expect(password).toHaveCount(0);
    expect(await isSignedIn(other)).toBe(false);
    expect(await isSignedIn(request)).toBe(true);
  });

  test('may end before the person ends them', async ({ page, request }) => {
    await signInElsewhere(request);
    await signIn(page);
    await page.goto('/account');
    const sessions = sessionsOf(page);
    await expect(sessions).toHaveCount(2);
    await signOutElsewhere(request);
    await request.post('/test/stale');
    await sessions.getByRole('button', signOut).click();
    await passwordOf(page).fill(PASSWORD);
    await passwordOf(page).press('Enter');
    await expect(page.getByText('The registry did not find that session')).toBeVisible();
    await expect(sessions).toHaveCount(1);
    await expect(passwordOf(page)).toHaveCount(0);
  });

  test('do not end by the second click of a double click', async ({ page, request, other }) => {
    await signInElsewhere(request);
    await signInElsewhere(other);
    await signIn(page);
    await page.goto('/account');
    const sessions = sessionsOf(page);
    await sessions.nth(1).getByRole('button', signOut).click();
    await expect(sessions).toHaveCount(2);
    const asked: string[] = [];
    page.on('request', (sent) => sent.method() === 'POST' && asked.push(sent.url()));
    await sessions.nth(1).getByRole('button', signOut).hover();
    await page.mouse.down({ clickCount: 2 });
    await page.mouse.up({ clickCount: 2 });
    await sessions.nth(1).getByRole('button', signOut).click({ trial: true });
    expect(asked).toEqual([]);
    expect(await isSignedIn(request)).toBe(true);
  });

  test('end elsewhere with a new password', async ({ page, request }) => {
    await signInElsewhere(request);
    await signIn(page);
    await page.goto('/account');
    const sessions = sessionsOf(page);
    await expect(sessions).toHaveCount(2);
    // A question about a session that is about to end goes away with it.
    await request.post('/test/stale');
    await sessions.getByRole('button', signOut).click();
    await expect(passwordOf(page)).toBeFocused();
    await page.getByRole('textbox', { name: 'Current password' }).fill(PASSWORD);
    await page.getByRole('textbox', { name: 'New password' }).fill('sail-Harbor-42');
    await page.getByRole('button', { name: 'Change password' }).click();
    await expect(page.getByText('Every other browser was signed out.')).toBeVisible();
    await expect(sessions).toHaveCount(1);
    await expect(sessions).toContainText('This browser');
    await expect(passwordOf(page)).toHaveCount(0);
  });

  test('may end with a new password while the registry answers about one', async ({ page, request }) => {
    await signInElsewhere(request);
    await signIn(page);
    await page.goto('/account');
    await request.post('/test/stale');
    const ends = '**/api/v1/account/sessions/*/end';
    const held = () => new Promise<() => void>((resolve) => page.route(ends, (route) => resolve(() => void route.continue()), { times: 1 }));
    const newPassword = 'sail-Harbor-42';

    let holding = held();
    await sessionsOf(page).getByRole('button', signOut).click();
    let release = await holding;
    await page.getByRole('textbox', { name: 'Current password' }).fill(PASSWORD);
    await page.getByRole('textbox', { name: 'New password' }).fill(newPassword);
    await page.getByRole('button', { name: 'Change password' }).click();
    await expect(sessionsOf(page)).toHaveCount(1);
    release();
    await expect(passwordOf(page)).toBeFocused();
    await expect(page.getByRole('button', signOut)).toHaveAccessibleName(/ of \w+ \d+, \d{4}/);

    holding = held();
    await passwordOf(page).fill(newPassword);
    await passwordOf(page).press('Enter');
    release = await holding;
    await expect(page.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    release();
    await expect(page.getByText('The registry did not find that session')).toBeVisible();
    await expect(passwordOf(page)).toHaveCount(0);
  });

  test('are never mentioned by a registry that cannot list them', async ({ page, request }) => {
    await signIn(page);
    await failRequests(request, { path: '/api/v1/account/sessions', status: 404, code: 'not_found', detail: 'Not found.' });
    let answer = () => {};
    const waiting = new Promise<void>((resolve) => (answer = resolve));
    await page.route('**/api/v1/account/sessions', async (route) => {
      await waiting;
      await route.continue();
    });
    const asked = page.waitForRequest('**/api/v1/account/sessions');
    const answered = page.waitForResponse('**/api/v1/account/sessions');
    await page.goto('/account');
    await asked;
    await expect(page.getByRole('heading', { name: 'Two-factor sign-in' })).toBeVisible();
    await expect(heading(page)).toHaveCount(0);
    answer();
    await answered;
    await expect(heading(page)).toHaveCount(0);
  });
});

test.describe('two-factor sign-in some time after signing in', () => {
  test.use({ allowed: /status of (400|403)/ });

  test('needs the password once, and ends the other sessions', async ({ page, request }) => {
    await signInElsewhere(request);
    await signIn(page);
    await page.goto('/account');
    await request.post('/test/stale');
    await page.getByRole('button', { name: 'Set up two-factor sign-in' }).click();
    const code = page.getByLabel('Code that the app shows');
    await code.fill('654 321');
    const password = page.getByRole('textbox', { name: 'Password', exact: true });
    const turnOn = page.getByRole('button', { name: 'Turn on' });
    await expect(password).toHaveCount(0);
    await turnOn.click();
    await expect(password).toBeFocused();
    await expect(password).toHaveAccessibleDescription(/Enter your password/);
    await password.fill(PASSWORD);

    // The registry accepted the password and refused the code.
    await turnOn.click();
    await expect(code).toHaveAccessibleDescription(/That code is not valid/);
    await expect(password).toHaveCount(0);
    await code.fill('123 456');
    const sent = page.waitForRequest('**/account/two-factor/enable');
    await turnOn.click();
    expect((await sent).postDataJSON()).toEqual({ code: '123456' });
    await expect(page.getByText('Two-factor sign-in is on')).toBeVisible();
    await expect(page.getByRole('list', { name: 'Where you are signed in' }).getByRole('listitem')).toHaveCount(1);
  });
});

async function turnOnTwoFactor(page: Page): Promise<void> {
  await page.goto('/account');
  await page.getByRole('button', { name: 'Set up two-factor sign-in' }).click();
  await page.getByLabel('Code that the app shows').fill('123456');
  await page.getByRole('button', { name: 'Turn on' }).click();
}

for (const width of [1280, 390, 320]) {
  test(`the recovery codes can be read in a window of ${width} pixels`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await signIn(page);
    await turnOnTwoFactor(page);
    const codes = page.getByRole('list', { name: 'Recovery codes' });
    await expect(codes.getByRole('listitem')).toHaveCount(8);
    await expect(codes.getByRole('listitem').last()).toHaveText('test-code-0008-wxyz-wxyz-wxyz-wxyz');

    // A code can take two lines, but no other one covers it, and all of it is in the box and in the window.
    const layout = await codes.evaluate((list) => {
      const box = list.getBoundingClientRect();
      const parts = [...list.children].map((item) => {
        const range = document.createRange();
        range.selectNodeContents(item);
        return [...range.getClientRects()];
      });
      return {
        hidden: parts.flat().filter(({ left, right, top, bottom }) => left < box.left || right > box.right || top < box.top || bottom > box.bottom).length,
        wide: box.right > document.documentElement.clientWidth,
        covered: parts.filter((own, i) =>
          parts.slice(i + 1).flat().some((b) => own.some((a) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom)),
        ).length,
      };
    });
    expect(layout).toEqual({ hidden: 0, wide: false, covered: 0 });
  });
}

test('the recovery codes are copied one on each line', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await signIn(page);
  await turnOnTwoFactor(page);
  await page.getByRole('button', { name: 'Copy the recovery codes' }).click();
  await expect(page.getByText('Copied to the clipboard')).toBeAttached();
  const copied = (await page.evaluate(() => navigator.clipboard.readText())).split('\n');
  expect(copied).toEqual(await page.getByRole('list', { name: 'Recovery codes' }).getByRole('listitem').allTextContents());
  expect(copied).toHaveLength(8);
});

test('owners see the invitations of a package and can withdraw them', async ({ page }) => {
  await signIn(page);
  await page.goto('/account/packages/acme.math');
  await expect(page.getByRole('list', { name: 'Pending invitations' })).toContainText(/rosa\s+invited by ana on/);
  await page.getByLabel('Invite an owner').fill('root');
  await page.getByRole('button', { name: 'Send invitation' }).click();
  await expect(page.getByRole('list', { name: 'Pending invitations' }).getByRole('listitem')).toHaveCount(2);
  await page.getByRole('button', { name: 'Withdraw rosa' }).click();
  await expect(page.getByRole('list', { name: 'Pending invitations' }).getByRole('listitem')).toHaveCount(1);
  await page.reload();
  await expect(page.getByRole('list', { name: 'Pending invitations' })).toContainText('root');
  await page.getByRole('button', { name: 'Withdraw root' }).click();
  await expect(page.getByRole('heading', { name: 'Pending invitations' })).toHaveCount(0);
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
