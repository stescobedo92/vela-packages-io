import { APIRequestContext, Page, expect, test as base } from '@playwright/test';

export const PASSWORD = 'correct horse battery';

/** Every test starts with the same data, and fails if the browser refused or reported something on the way. */
export const test = base.extend<{ clean: void; allowed: RegExp }>({
  /** Console errors that a test expects, such as the browser's own line for a 404. */
  allowed: [/^(?!)/, { option: true }],
  clean: [
    async ({ page, request, allowed }, use) => {
      expect((await request.get('/test/reset')).ok()).toBe(true);
      // Pictures of READMEs come from other sites; tests do not depend on the network.
      await page.route(/^https:/, (route) => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="20"/>' }));
      const problems: string[] = [];
      page.on('pageerror', (error) => problems.push(`page error: ${error.message}`));
      page.on('console', (message) => {
        if (message.type() === 'error' || /Content Security Policy|Trusted ?Type/i.test(message.text())) problems.push(message.text());
      });
      await use();
      expect(problems.filter((text) => !allowed.test(text))).toEqual([]);
    },
    { auto: true },
  ],
});
export { expect };

/** The next requests under `path` fail in this way; null makes them work again. */
export async function failRequests(request: APIRequestContext, failure: object | null): Promise<void> {
  await request.post('/test/fail', { data: failure });
}

export async function signIn(page: Page, login = 'ana'): Promise<void> {
  await page.goto('/login');
  await page.getByLabel('User name or email').fill(login);
  await page.getByRole('textbox', { name: 'Password' }).fill(PASSWORD);
  await page.getByRole('main').getByRole('button', { name: 'Sign in' }).click();
  if (login === 'root') {
    await page.getByLabel('Authentication code').fill('123456');
    await page.getByRole('main').getByRole('button', { name: 'Sign in' }).click();
  }
  await expect(page.getByRole('main').getByRole('button', { name: 'Sign in' })).toHaveCount(0);
}

/** What a write from the site itself carries. */
const headers = { Origin: 'http://localhost:4315', 'X-Vela-Request': '1' };

/** The same account in another browser, which is the one of `request`. */
export async function signInElsewhere(request: APIRequestContext, login = 'ana'): Promise<void> {
  const answer = await request.post('/api/v1/auth/login', { headers, data: { login, password: PASSWORD } });
  expect(answer.status()).toBe(200);
}

export async function signOutElsewhere(request: APIRequestContext): Promise<void> {
  expect((await request.post('/api/v1/auth/logout', { headers })).ok()).toBe(true);
}

export async function isSignedIn(request: APIRequestContext): Promise<boolean> {
  return (await request.get('/api/v1/auth/me')).ok();
}
