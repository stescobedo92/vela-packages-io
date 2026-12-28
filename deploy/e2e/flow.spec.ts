import { createHash, randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Page, expect, test } from '@playwright/test';
import { totp } from './totp';
import { Vela } from './vela';

/*
 * The life of a package, with nothing simulated: a browser, the real CLI and the real registry.
 * Names carry a random part, so the flow can run again on the same data.
 */
test.describe.configure({ mode: 'serial' });

const run = randomBytes(3).toString('hex');
const work = mkdtempSync(join(tmpdir(), 'vela-e2e-'));
const id = `e2e${run}.math`;
const publisher = { handle: `pub-${run}`, email: `pub-${run}@example.test`, password: 'sail-Harbor-42' };
const colleague = { handle: `col-${run}`, email: `col-${run}@example.test`, password: 'tide-Lantern-77' };
const admin = { handle: process.env['ADMIN_HANDLE'] ?? 'admin', password: process.env['ADMIN_PASSWORD'] ?? '' };

const publisherCli = new Vela(join(work, 'publisher'));
const consumerCli = new Vela(join(work, 'consumer'));

let secret = '';
let source = '';
let recoveryCodes: string[] = [];

const digest = (file: string) => createHash('sha256').update(readFileSync(file)).digest('hex');

/** What the browser refused because of the site's own Content-Security-Policy. */
let violations: string[] = [];
test.beforeEach(({ page }) => {
  violations = [];
  page.on('console', (message) => {
    if (/Content Security Policy|Trusted/i.test(message.text())) violations.push(message.text());
  });
});
test.afterEach(() => expect(violations).toEqual([]));

async function register(page: Page, account: typeof publisher): Promise<void> {
  await page.goto('/register');
  await page.getByLabel('User name').fill(account.handle);
  await page.getByLabel('Email').fill(account.email);
  await page.getByLabel('Password').fill(account.password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('button', { name: account.handle })).toBeVisible();
}

async function signIn(page: Page, account: { handle: string; password: string }, code?: string): Promise<void> {
  await page.goto('/login');
  await page.getByLabel('User name or email').fill(account.handle);
  await page.getByLabel('Password').fill(account.password);
  await page.getByRole('main').getByRole('button', { name: 'Sign in' }).click();
  if (code) {
    await page.getByLabel('Authentication code').fill(code);
    await page.getByRole('main').getByRole('button', { name: 'Sign in' }).click();
  }
  await expect(page.getByRole('button', { name: account.handle })).toBeVisible();
}

/** Writes a library version and packs it with the CLI. */
async function pack(version: string, body: string): Promise<string> {
  const folder = join(work, id);
  writeFileSync(
    join(folder, 'vela.toml'),
    `[package]\nname = "${id}"\nversion = "${version}"\nkind = "source-library"\nsummary = "Numbers for the end-to-end test"\nauthors = "Vela"\nlicense = "MIT"\ntags = "e2e, math"\nrelease_notes = "Notes of ${version}."\n`,
  );
  writeFileSync(join(folder, 'src', 'lib.vela'), body);
  writeFileSync(join(folder, 'README.md'), `# ${id}\n\nReadme of **${version}**.\n\n<script>window.hacked = 1</script><img src=x onerror="window.hacked = 1">\n`);
  const packed = await publisherCli.run(folder, 'package', 'pack');
  expect(packed.code, packed.output).toBe(0);
  return join(folder, 'artifacts', `${id}.${version}.vpkg`);
}

const double = 'fn math_double(value: Int) -> Int {\n    return value * 2;\n}\n';

let context: Page;
test.beforeAll(async ({ browser }) => {
  context = await browser.newPage();
});
test.afterAll(async () => context.close());

test('a person registers and creates an API key that is shown once', async () => {
  const page = context;
  await register(page, publisher);

  await page.goto('/account/api-keys');
  await page.getByLabel('Name', { exact: true }).fill('laptop');
  await page.getByLabel('Packages', { exact: true }).fill(`e2e${run}.*`);
  await page.getByRole('button', { name: 'Create key' }).click();
  await expect(page.getByRole('heading', { name: 'Key "laptop" created' })).toBeVisible();
  secret = (await page.locator('.secret code').innerText()).trim();
  expect(secret.length).toBeGreaterThan(20);

  await page.reload();
  await expect(page.getByRole('heading', { name: 'laptop' })).toBeVisible();
  expect(await page.content()).not.toContain(secret);
  source = (await (await page.request.get('/api/v1/site')).json()).sourceUrl;
});

test('the CLI packs a library and the browser publishes it', async () => {
  const page = context;
  const created = await publisherCli.run(work, 'new', 'package', id);
  expect(created.code, created.output).toBe(0);
  const file = await pack('1.0.0', double);

  await page.goto('/upload');
  await page.getByLabel('Drop a .vpkg file here, or choose one').setInputFiles(file);
  await expect(page.getByRole('heading', { name: 'Check it before publishing' })).toBeVisible();
  await page.getByRole('button', { name: 'Publish 1.0.0' }).click();
  await expect(page.getByText(`${id} 1.0.0 is published`)).toBeVisible();

  await page.getByRole('link', { name: 'See its page' }).click();
  await expect(page.getByRole('heading', { level: 1, name: id })).toBeVisible();
  await expect(page.getByText('Readme of 1.0.0.')).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { hacked?: number }).hacked)).toBeUndefined();

  // The same version again is refused before it is sent.
  await page.goto('/upload');
  await page.getByLabel('Drop a .vpkg file here, or choose one').setInputFiles(file);
  await expect(page.getByText('This version is already published')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Publish 1.0.0' })).toBeDisabled();
});

test('the download has the SHA-256 that the page shows', async () => {
  const page = context;
  await page.goto(`/packages/${id}`);
  const shown = (await page.locator('.hash code').innerText()).trim();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: /^Download/ }).click()]);
  const file = join(work, 'downloaded.vpkg');
  await download.saveAs(file);
  expect(digest(file)).toBe(shown);
  expect(digest(file)).toBe(digest(join(work, id, 'artifacts', `${id}.1.0.0.vpkg`)));
});

test('the CLI pushes a new version with the key', async () => {
  const page = context;
  const folder = join(work, id);
  await pack('1.1.0', `${double}\nfn math_triple(value: Int) -> Int {\n    return value * 3;\n}\n`);
  const login = await publisherCli.answer(folder, secret, 'package', 'login', '--source', source);
  expect(login.code, login.output).toBe(0);
  expect(login.output).not.toContain(secret);
  const push = await publisherCli.run(folder, 'package', 'push', `artifacts/${id}.1.1.0.vpkg`, '--source', source);
  expect(push.code, push.output).toBe(0);

  await page.goto(`/packages?q=${id}`);
  await expect(page.getByRole('link', { name: id }).first()).toBeVisible();
  await page.goto(`/packages/${id}`);
  await expect(page.getByText('Readme of 1.1.0.')).toBeVisible();

  // The key only covers its pattern.
  const other = await publisherCli.run(work, 'new', 'package', `other${run}.tool`);
  expect(other.code, other.output).toBe(0);
  const outside = join(work, `other${run}.tool`);
  await publisherCli.run(outside, 'package', 'pack');
  const refused = await publisherCli.run(outside, 'package', 'push', `artifacts/other${run}.tool.0.1.0.vpkg`, '--source', source);
  expect(refused.code, refused.output).not.toBe(0);
});

test('another computer trusts the registry, installs the package and runs a project with it', async () => {
  const page = context;
  const created = await consumerCli.run(work, 'new', 'console', 'demo');
  expect(created.code, created.output).toBe(0);
  const project = join(work, 'demo');

  // The commands are the ones that the package page shows.
  await page.goto(`/packages/${id}`);
  const add = (await page.locator('#install-panel code').innerText()).trim();
  expect(add).toBe(`vela package add "${id}@^1.1.0" --source ${source}`);
  await page.getByText('First time with this registry?').click();
  const trust = (await page.locator('app-command').filter({ hasText: 'vela package trust' }).innerText()).split('\n')[0].trim();

  const early = await consumerCli.line(project, add);
  expect(early.code, 'a registry that is not trusted yet must be refused').not.toBe(0);

  const trusted = await consumerCli.line(project, trust);
  expect(trusted.code, trusted.output).toBe(0);
  const added = await consumerCli.line(project, add);
  expect(added.code, added.output).toBe(0);
  expect(readFileSync(join(project, 'vela.toml'), 'utf8')).toContain(id);

  writeFileSync(
    join(project, 'src', 'main.vela'),
    `include vela.core;\ninclude ${id} as math;\n\nfn main() -> Int {\n    print(math.double(21));\n    print(math.triple(5));\n    return 0;\n}\n`,
  );
  // With the registry as the default, the short commands of the site work too.
  const makeDefault = await consumerCli.run(project, 'package', 'source', source);
  expect(makeDefault.code, makeDefault.output).toBe(0);
  const again = await consumerCli.run(project, 'package', 'add', `${id}@1.1.0`);
  expect(again.code, again.output).toBe(0);
  const whole = await consumerCli.run(project, 'package', 'restore');
  expect(whole.code, whole.output).toBe(0);
  const restored = await consumerCli.run(project, 'package', 'restore', id, '--version', '1.1.0', '--source', source);
  expect(restored.code, restored.output).toBe(0);
  const ran = await consumerCli.run(project, 'run', '.');
  expect(ran.code, ran.output).toBe(0);
  expect(ran.output).toContain('42');
  expect(ran.output).toContain('15');

  await expect
    .poll(async () => (await (await page.request.get(`/api/v1/packages/${id}`)).json()).totalDownloads, { timeout: 30_000 })
    .toBeGreaterThan(0);
});

test('unlisting hides a version and deprecating warns about it', async () => {
  const page = context;
  await page.goto(`/account/packages/${id}`);
  await page.getByRole('button', { name: 'Unlist 1.1.0' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Unlist version' }).click();
  await expect(page.getByRole('button', { name: 'List again 1.1.0' })).toBeVisible();
  await page.goto(`/packages/${id}`);
  await expect(page.getByText('Readme of 1.0.0.')).toBeVisible();
  await page.goto(`/packages/${id}/1.1.0`);
  await expect(page.getByText('Readme of 1.1.0.')).toBeVisible();

  await page.goto(`/account/packages/${id}`);
  await page.getByRole('button', { name: 'List again 1.1.0' }).click();
  await expect(page.getByRole('button', { name: 'Unlist 1.1.0' })).toBeVisible();

  await page.getByRole('button', { name: 'Deprecate 1.0.0' }).click();
  await page.getByLabel('It has critical bugs').check();
  await page.getByLabel('Message').fill('Doubles too much.');
  await page.getByRole('button', { name: 'Save deprecation' }).click();
  await expect(page.getByText('Version 1.0.0 is deprecated.')).toBeVisible();
  await page.goto(`/packages/${id}/1.0.0`);
  await expect(page.getByText('Doubles too much.')).toBeVisible();
});

test('two-factor sign-in protects the account', async () => {
  const page = context;
  await page.goto('/account');
  await page.getByRole('button', { name: 'Set up two-factor sign-in' }).click();
  const key = (await page.locator('.key code').innerText()).trim();
  await page.getByLabel('Code that the app shows').fill('000000');
  await page.getByRole('button', { name: 'Turn on' }).click();
  await expect(page.locator('.field__error')).toBeVisible();
  await page.getByLabel('Code that the app shows').fill(totp(key));
  await page.getByRole('button', { name: 'Turn on' }).click();
  await expect(page.getByText('Two-factor sign-in is on')).toBeVisible();
  recoveryCodes = (await page.locator('.codes').innerText()).trim().split(/\s+/);
  expect(recoveryCodes.length).toBeGreaterThan(5);

  await page.getByRole('button', { name: publisher.handle }).click();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('link', { name: 'Sign in' }).first()).toBeVisible();

  await signIn(page, publisher, totp(key, 1));
  await page.goto('/account');
  await page.getByRole('textbox', { name: 'Password', exact: true }).fill(publisher.password);
  await page.getByLabel('Authentication or recovery code').fill(recoveryCodes[0]);
  await page.getByRole('button', { name: 'Turn off two-factor sign-in' }).click();
  await expect(page.getByRole('button', { name: 'Set up two-factor sign-in' })).toBeVisible();
});

test('an owner invites a colleague, who accepts and can be removed', async ({ browser }) => {
  const page = context;
  const other = await browser.newPage();
  await register(other, colleague);
  await other.goto(`/account/packages/${id}`);
  await expect(other.getByText('You do not own this package')).toBeVisible();

  await page.goto(`/account/packages/${id}`);
  await page.getByLabel('Invite an owner').fill('nobody-has-this-name');
  await page.getByRole('button', { name: 'Send invitation' }).click();
  await expect(page.locator('.field__error')).toBeVisible();
  await page.getByLabel('Invite an owner').fill(colleague.handle);
  await page.getByRole('button', { name: 'Send invitation' }).click();
  await expect(page.getByText(`${colleague.handle} is invited`)).toBeVisible();

  await other.goto('/account/invitations');
  await other.getByRole('button', { name: `Accept ${id}` }).click();
  await expect(other.getByText('You have no pending invitations.')).toBeVisible();
  await other.goto(`/account/packages/${id}`);
  await expect(other.getByRole('heading', { name: 'Versions' })).toBeVisible();

  await page.reload();
  await page.getByRole('button', { name: `Remove ${colleague.handle}` }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Remove owner' }).click();
  await expect(page.getByRole('button', { name: `Remove ${colleague.handle}` })).toHaveCount(0);

  await other.goto(`/report/${id}`);
  await other.getByLabel('Something else').check();
  await other.getByLabel('What you found').fill(`Report of the test ${run}.`);
  await other.getByRole('button', { name: 'Send report' }).click();
  await expect(other.getByText('Report sent')).toBeVisible();
  await other.close();
});

test('an administrator sees the report and reserves the prefix', async ({ browser }) => {
  test.skip(!admin.password, 'ADMIN_PASSWORD is not set');
  const page = await browser.newPage();
  await signIn(page, admin);
  await page.goto('/admin/reports');
  await expect(page.getByText(`Report of the test ${run}.`)).toBeVisible();

  await page.goto('/admin/prefixes');
  await page.getByLabel('Prefix', { exact: true }).fill(`e2e${run}`);
  await page.getByLabel('Owner', { exact: true }).fill(publisher.handle);
  await page.getByRole('button', { name: 'Reserve prefix' }).click();
  await expect(page.getByRole('button', { name: `Release e2e${run}` })).toBeVisible();
  await page.goto(`/packages/${id}`);
  await expect(page.getByText('Verified').first()).toBeVisible();
  await page.goto('/admin/prefixes');
  await page.getByRole('button', { name: `Release e2e${run}` }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Release prefix' }).click();
  await expect(page.getByRole('button', { name: `Release e2e${run}` })).toHaveCount(0);
  await page.close();
});

test('a revoked key stops working, and changing the password deletes the others', async () => {
  const page = context;
  await page.goto('/account');
  await page.getByLabel('Current password').fill('not-the-password');
  await page.getByLabel('New password').fill('new-Anchor-2027');
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(page.locator('.field__error')).toBeVisible();
  // The person may keep the keys for this change.
  await page.getByLabel('Current password').fill(publisher.password);
  await page.getByRole('checkbox', { name: /delete my API keys/ }).uncheck();
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(page.getByText('Password changed')).toBeVisible();

  await page.goto('/account/api-keys');
  await page.getByRole('button', { name: 'Revoke laptop' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /Revoke/ }).click();
  await expect(page.getByText('You have no keys.')).toBeVisible();
  await pack('1.2.0', double);
  const refused = await publisherCli.run(join(work, id), 'package', 'push', `artifacts/${id}.1.2.0.vpkg`, '--source', source);
  expect(refused.code, refused.output).not.toBe(0);
  expect((await page.request.get(`/api/v1/packages/${id}/1.2.0`)).status()).toBe(404);

  await page.getByLabel('Name', { exact: true }).fill('second');
  await page.getByRole('button', { name: 'Create key' }).click();
  await expect(page.getByRole('button', { name: 'Revoke second' })).toBeVisible();
  await page.goto('/account');
  await page.getByLabel('Current password').fill('new-Anchor-2027');
  await page.getByLabel('New password').fill('newer-Anchor-2028');
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(page.getByText('Password changed')).toBeVisible();
  await page.goto('/account/api-keys');
  await expect(page.getByText('You have no keys.')).toBeVisible();
});
