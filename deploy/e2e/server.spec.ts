import { execFileSync } from 'node:child_process';
import { expect, test } from '@playwright/test';

/* What the web server adds around the gallery and the registry. */

const project = process.env['STACK_PROJECT'];

test('the page has a strict policy with a new nonce in every response, and is never stored', async ({ request }) => {
  const nonces = new Set<string>();
  for (const path of ['/', '/packages/any.name', '/index.html']) {
    const response = await request.get(path, { headers: { Accept: 'text/html' } });
    expect(response.status()).toBe(200);
    const policy = response.headers()['content-security-policy'] ?? '';
    const nonce = /'nonce-([\w-]{36})'/.exec(policy)?.[1] ?? '';
    expect(policy).toContain("default-src 'none'; script-src 'self';");
    expect(policy).toContain("frame-ancestors 'none'");
    expect(policy).not.toMatch(/unsafe|data:|\*/);
    const html = await response.text();
    expect(html).toContain(`ngcspnonce="${nonce}"`);
    expect(html).not.toMatch(/__CSP_NONCE__|\{\{/);
    expect(response.headers()['cache-control']).toBe('no-cache');
    expect(response.headers()['x-content-type-options']).toBe('nosniff');
    expect(response.headers()['server']).toBeUndefined();
    nonces.add(nonce);
  }
  expect(nonces.size).toBe(3);
});

test('files with a hash are kept for a year and arrive compressed; a missing one is not the page', async ({ request }) => {
  const html = await (await request.get('/')).text();
  const main = /src="(main-[A-Z0-9]{8}\.js)"/.exec(html)?.[1];
  const script = await request.get(`/${main}`, { headers: { 'Accept-Encoding': 'gzip, br' } });
  expect(script.headers()['cache-control']).toBe('public, max-age=31536000, immutable');
  expect(script.headers()['content-encoding']).toBe('br');
  expect(script.headers()['content-type']).toContain('javascript');

  const old = await request.get('/main-ABCDEFGH.js');
  expect(old.status()).toBe(404);
  expect(old.headers()['cache-control']).toBeUndefined();

  const config = await request.get('/config.json');
  expect(config.headers()['cache-control']).toBe('no-cache');
  expect(await config.json()).toEqual({ feed: 'server' });
});

test('the registry answers through the web server, which refuses requests that are too large', async ({ request }) => {
  expect((await request.get('/health')).status()).toBe(200);
  const index = await (await request.get('/v3/index.json')).json();
  expect(JSON.stringify(index)).toContain(`${new URL((await request.get('/')).url()).origin}/v3/`);

  const large = await request.post('/api/v1/auth/login', { data: { login: 'x'.repeat(1_200_000), password: 'x' } });
  expect(large.status()).toBe(413);
  const upload = await request.put('/api/v2/package', {
    headers: { 'X-Vela-ApiKey': 'not-a-key' },
    multipart: { package: { name: 'a.vpkg', mimeType: 'application/octet-stream', buffer: Buffer.alloc(33_000_000) } },
  });
  expect([401, 413]).toContain(upload.status());
});

test('the registry cannot take all the memory of the server', () => {
  test.skip(!project, 'needs the containers');
  const docker = (...args: string[]) => execFileSync('docker', args, { encoding: 'utf8' }).trim();
  const container = docker('compose', '-p', project!, 'ps', '--quiet', 'registry');
  // The same value for memory and for memory with swap: the container has no swap.
  expect(docker('inspect', '--format', '{{.HostConfig.Memory}} {{.HostConfig.MemorySwap}}', container)).toBe('671088640 671088640');
});

test('no API key, cookie or password reaches the logs', async ({ request }) => {
  test.skip(!project, 'needs the containers');
  const marker = `secret-marker-${Date.now()}`;
  const seen = await request.put('/api/v2/package', { headers: { 'X-Vela-ApiKey': marker, 'X-Marker-Seen': 'yes' }, multipart: { package: 'x' } });
  await request.get('/api/v1/auth/me', { headers: { Cookie: `vela-session=${marker}`, Authorization: `Bearer ${marker}` } });
  const login = await request.post('/api/v1/auth/login', {
    headers: { Origin: new URL(seen.url()).origin, 'X-Vela-Request': '1' },
    data: { login: 'nobody', password: marker },
  });
  expect(login.status()).toBe(401);
  const read = () => execFileSync('docker', ['compose', '-p', project!, 'logs', '--no-color'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  await expect.poll(read).toContain('X-Marker-Seen');
  expect(read()).not.toContain(marker);
});

// The last test, because it uses up the requests of this minute.
test('visitors cannot get around the request limit by inventing an address', async ({ request }) => {
  const statuses = new Set<number>();
  for (let round = 0; round < 15 && !statuses.has(429); round++) {
    const batch = Array.from({ length: 100 }, (_, i) =>
      request.get('/api/v1/site', { headers: { 'X-Forwarded-For': `203.0.${round}.${i}` } }),
    );
    for (const response of await Promise.all(batch)) statuses.add(response.status());
  }
  expect([...statuses].sort()).toEqual([200, 429]);
});
