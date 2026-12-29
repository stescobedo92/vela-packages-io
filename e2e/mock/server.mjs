#!/usr/bin/env node
/**
 * In-memory registry that follows the HTTP contract, for tests only. It also serves the production build with the
 * headers of the real web server, so tests run under the Content-Security-Policy that users get.
 *
 *   node e2e/mock/server.mjs --port 4310 --gallery full|one|empty [--dist DIR]
 */
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fullGallery, oneGallery, users as initialUsers } from './data.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const option = (name, fallback) => {
  const at = process.argv.indexOf(`--${name}`);
  return at > 0 ? process.argv[at + 1] : fallback;
};
const port = Number(option('port', '4310'));
const gallery = option('gallery', 'full');
const dist = resolve(root, option('dist', 'dist/vela-gallery/browser'));
const origin = `http://localhost:${port}`;
const MAX_BYTES = 1024 * 1024;
const CODE = '123456';

let state;
function reset() {
  state = {
    packages: gallery === 'full' ? fullGallery() : gallery === 'one' ? oneGallery() : [],
    users: initialUsers(),
    sessions: new Map(),
    /** Whether people signed in so long ago that some changes need the password again. */
    stale: false,
    keys: new Map(),
    invitations: [
      { packageId: 'tideline.json', handle: 'ana', invitedBy: 'tideline', createdAt: new Date().toISOString() },
      ...(gallery === 'full' ? [{ packageId: 'acme.math', handle: 'rosa', invitedBy: 'ana', createdAt: new Date().toISOString() }] : []),
    ],
    prefixes: [{ prefix: 'acme.', owner: 'ana' }],
    reports: [{ id: 1, packageId: 'evil.readme', reason: 'malware', message: 'The README tries to run a script.', reportedBy: 'rosa', createdAt: new Date().toISOString() }],
    fail: null,
  };
}
reset();

class Problem extends Error {
  constructor(status, code, detail, extra = {}) {
    super(code);
    Object.assign(this, { status, code, detail, extra });
  }
}

const isPrerelease = (version) => version.includes('-');
const latestOf = (item) => {
  const listed = item.versions.filter((v) => v.listed);
  const pool = listed.length ? listed : item.versions;
  return pool.find((v) => !isPrerelease(v.version)) ?? pool[0];
};
const sum = (item) => item.versions.reduce((total, v) => total + v.downloads, 0);
const bytesOf = (item, version) => Buffer.from(version.content ?? `archive of ${item.id} ${version.version}`);

function toSummary(item, prerelease = true) {
  const latest = latestOf(item);
  return {
    id: item.id, version: latest.version, title: item.title, summary: item.summary, authors: item.authors, owners: item.owners,
    tags: item.tags, license: item.license, kind: item.kind, targets: item.targets, totalDownloads: sum(item), verified: item.verified,
    prerelease: isPrerelease(latest.version), deprecated: !!latest.deprecation, hasIcon: item.hasIcon,
    createdAt: item.versions.at(-1).publishedAt, updatedAt: latest.publishedAt, listed: item.versions.some((v) => v.listed),
  };
}

function toVersion(item, version) {
  return {
    id: item.id, version: version.version, title: item.title, summary: item.summary, description: item.description, authors: item.authors,
    owners: item.owners, tags: item.tags, license: item.license, kind: item.kind, targets: item.targets, projectUrl: item.projectUrl,
    repositoryUrl: item.repositoryUrl, releaseNotes: item.releaseNotes, readme: item.readme, dependencies: item.dependencies,
    publishedAt: version.publishedAt, publishedBy: item.owners[0], downloads: version.downloads, size: version.size,
    sha256: createHash('sha256').update(bytesOf(item, version)).digest('hex'), listed: version.listed, prerelease: isPrerelease(version.version),
    hasIcon: item.hasIcon, deprecation: version.deprecation, downloadUrl: `${origin}/api/v1/packages/${item.id}/${version.version}/download`,
  };
}

const findPackage = (id) => {
  const item = state.packages.find((p) => p.id === id.toLowerCase());
  if (!item) throw new Problem(404, 'not_found', 'There is no package with that id.');
  return item;
};
const findVersion = (item, version) => {
  const match = item.versions.find((v) => v.version === version);
  if (!match) throw new Problem(404, 'not_found', 'The package has no such version.');
  return match;
};
const page = (items, query) => {
  const skip = Number(query.get('skip') ?? 0);
  const take = Math.min(100, Number(query.get('take') ?? 20));
  return { total: items.length, items: items.slice(skip, skip + take) };
};
const toMe = ({ password, createdAt, ...me }) => me;

function search(query) {
  const prerelease = query.get('prerelease') === 'true';
  const terms = (query.get('q') ?? '').toLowerCase().split(/\s+/).filter(Boolean);
  const matches = state.packages.map((item) => [item, toSummary(item)]).filter(([item, s]) =>
    s.listed && (prerelease || !s.prerelease)
    && (!query.get('kind') || s.kind === query.get('kind'))
    && (!query.get('target') || !s.targets.length || s.targets.includes(query.get('target')))
    && terms.every((term) => {
      const [, field, value] = /^(id|tag|owner|author):(.+)$/.exec(term) ?? [];
      if (field === 'id') return s.id.includes(value);
      if (field === 'tag') return s.tags.includes(value);
      if (field === 'owner') return s.owners.includes(value);
      if (field === 'author') return s.authors.some((a) => a.toLowerCase().includes(value));
      return [s.id, s.summary ?? '', ...s.tags].some((text) => text.toLowerCase().includes(term));
    })).map(([, s]) => s);
  const by = {
    downloads: (a, b) => b.totalDownloads - a.totalDownloads,
    updated: (a, b) => b.updatedAt.localeCompare(a.updatedAt),
    created: (a, b) => b.createdAt.localeCompare(a.createdAt),
  }[query.get('sort')] ?? ((a, b) => Number(b.id.includes(terms[0] ?? '')) - Number(a.id.includes(terms[0] ?? '')) || b.totalDownloads - a.totalDownloads);
  return page(matches.sort(by), query);
}

function readBody(request) {
  return new Promise((done, fail) => {
    const chunks = [];
    request.on('data', (chunk) => chunks.push(chunk)).on('end', () => done(Buffer.concat(chunks))).on('error', fail);
  });
}

function readUpload(body, type) {
  const boundary = /boundary=(.+)$/.exec(type ?? '')?.[1];
  const start = body.indexOf('\r\n\r\n') + 4;
  const end = body.indexOf(`\r\n--${boundary}`, start);
  const name = /filename="([^"]+)"/.exec(body.subarray(0, start).toString())?.[1] ?? '';
  return { name, content: body.subarray(start, end) };
}

async function api(request, url) {
  const [, , , ...path] = url.pathname.split('/').map(decodeURIComponent);
  const { method } = request;
  const route = `${method} ${path.join('/')}`;
  const raw = await readBody(request);
  const cookie = /vela_session=([\w-]+)/.exec(request.headers.cookie ?? '')?.[1];
  const me = state.users.find((u) => u.handle === state.sessions.get(cookie)?.handle);
  const headers = {};
  const reply = (status, body) => ({ status, body, headers });
  const needUser = () => {
    if (!me) throw new Problem(401, 'unauthenticated', 'Sign in first.');
    return me;
  };
  const needOwner = (item) => {
    if (!item.owners.includes(needUser().handle)) throw new Problem(403, 'not_owner', 'You do not own this package.');
  };

  if (state.fail && url.pathname.startsWith(state.fail.path)) throw new Problem(state.fail.status, state.fail.code, state.fail.detail, state.fail.extra);

  if (!['GET', 'HEAD'].includes(method)) {
    const sameOrigin = request.headers.origin === origin;
    if (!sameOrigin || request.headers['x-vela-request'] !== '1') throw new Problem(403, 'csrf_rejected', 'The request did not come from this site.');
  }

  if (url.pathname === '/api/v2/package' && method === 'PUT') {
    needUser();
    if (raw.length > MAX_BYTES) throw new Problem(413, 'package_too_large', 'The package is larger than 1 MB.');
    const { name, content } = readUpload(raw, request.headers['content-type']);
    const [, id, version] = /^(.+?)\.(\d+\.\d+\.\d+(?:-[\w.-]+)?)\.vpkg$/.exec(name) ?? [];
    if (!id) throw new Problem(400, 'invalid_package', 'vpkg.json is missing from the archive.');
    const known = state.packages.find((p) => p.id === id);
    if (known && !known.owners.includes(me.handle)) throw new Problem(403, 'not_owner', 'You do not own this package.');
    if (known?.versions.some((v) => v.version === version)) throw new Problem(409, 'version_exists', `${id} ${version} already exists.`);
    const added = { version, publishedAt: new Date().toISOString(), downloads: 0, listed: true, deprecation: null, size: content.length, content };
    if (known) known.versions.unshift(added);
    else state.packages.push({ id, title: null, summary: 'Uploaded by a test', description: null, authors: [], owners: [me.handle], tags: [], license: 'MIT', kind: 'source-library', targets: [], projectUrl: null, repositoryUrl: null, releaseNotes: null, readme: '# Uploaded', dependencies: [], verified: false, hasIcon: false, versions: [added] });
    return reply(201, { id, version, url: `${origin}/packages/${id}/${version}` });
  }

  const input = raw.length ? JSON.parse(raw.toString()) : null;
  const signIn = (user) => {
    const id = randomUUID();
    state.sessions.set(id, { id: randomUUID(), handle: user.handle, createdAt: new Date().toISOString() });
    headers['Set-Cookie'] = `vela_session=${id}; Path=/; HttpOnly; SameSite=Strict`;
  };
  /** Like the registry: the other sessions end, and this one goes on with another cookie. */
  const replaceSessions = () => {
    const session = state.sessions.get(cookie);
    for (const [key, { handle }] of state.sessions) if (handle === me.handle) state.sessions.delete(key);
    const id = randomUUID();
    state.sessions.set(id, session);
    headers['Set-Cookie'] = `vela_session=${id}; Path=/; HttpOnly; SameSite=Strict`;
  };
  const wrongPassword = (field) => new Problem(400, 'invalid_credentials', 'The password is not correct.', { errors: { [field]: ['The password is not correct.'] } });
  const confirmPassword = () => {
    const { password } = needUser();
    if (state.stale && !input.password) throw new Problem(403, 'password_required', 'Enter your password again.', { errors: { password: ['Enter your password again.'] } });
    if (state.stale && input.password !== password) throw wrongPassword('password');
    state.stale = false;
  };

  switch (route) {
    case 'GET site':
      return reply(200, { name: 'Vela Packages', publicUrl: origin, sourceUrl: `${origin}/v3/index.json`, tufRootFingerprint: createHash('sha256').update('test root').digest('hex'), registration: 'open', maxPackageBytes: MAX_BYTES });
    case 'GET stats': {
      const downloads = state.packages.reduce((total, p) => total + sum(p), 0);
      return reply(200, { packages: state.packages.length, versions: state.packages.reduce((n, p) => n + p.versions.length, 0), owners: new Set(state.packages.flatMap((p) => p.owners)).size, downloads, downloadsLast24Hours: Math.round(downloads / 90), downloadsLast30Days: Math.round(downloads / 4) });
    }
    case 'GET packages':
      return reply(200, search(url.searchParams));
    case 'GET packages/autocomplete': {
      const q = (url.searchParams.get('q') ?? '').toLowerCase();
      return reply(200, state.packages.map((p) => p.id).filter((id) => id.includes(q)).slice(0, 10));
    }
    case 'POST auth/register': {
      if (!/^[a-z][a-z0-9-]{1,38}$/.test(input.handle)) throw new Problem(400, 'invalid_handle', 'That user name is not valid.', { errors: { handle: ['Use letters, digits and hyphens.'] } });
      if (state.users.some((u) => u.handle === input.handle)) throw new Problem(409, 'handle_taken', 'That handle is in use.');
      if (state.users.some((u) => u.email === input.email)) throw new Problem(409, 'account_unavailable', 'An account cannot be created with these details.');
      if (input.password.length < 10) throw new Problem(400, 'weak_password', 'Use at least 10 characters.', { errors: { password: ['Use at least 10 characters.'] } });
      const user = { handle: input.handle, displayName: null, email: input.email, password: input.password, bio: null, website: null, isAdmin: false, twoFactorEnabled: false, createdAt: new Date().toISOString() };
      state.users.push(user);
      signIn(user);
      return reply(201, toMe(user));
    }
    case 'POST auth/login': {
      const user = state.users.find((u) => [u.handle, u.email].includes(input.login) && u.password === input.password);
      if (!user) throw new Problem(401, 'invalid_credentials', 'Wrong user name or password.');
      if (user.twoFactorEnabled && !input.code) throw new Problem(401, 'two_factor_required', 'A code is needed.');
      if (user.twoFactorEnabled && input.code !== CODE) throw new Problem(401, 'invalid_code', 'Wrong code.');
      signIn(user);
      return reply(200, toMe(user));
    }
    case 'POST auth/logout':
      state.sessions.delete(cookie);
      return reply(204);
    case 'GET auth/me':
      return reply(200, toMe(needUser()));
    case 'PUT account/profile':
      Object.assign(needUser(), { displayName: input.displayName, bio: input.bio, website: input.website });
      return reply(200, toMe(me));
    case 'PUT account/password':
      if (input.currentPassword !== needUser().password) throw wrongPassword('currentPassword');
      if (input.newPassword.length < 10) throw new Problem(400, 'weak_password', 'Use at least 10 characters.');
      me.password = input.newPassword;
      if (input.revokeApiKeys !== false) state.keys.delete(me.handle);
      replaceSessions();
      return reply(204);
    case 'POST account/two-factor/setup':
      return reply(200, { secret: 'JBSWY3DPEHPK3PXP', otpauthUri: `otpauth://totp/Vela%20Packages:${needUser().handle}?secret=JBSWY3DPEHPK3PXP&issuer=Vela%20Packages` });
    case 'POST account/two-factor/enable':
      confirmPassword();
      if (input.code !== CODE) throw new Problem(400, 'invalid_code', 'Wrong code.');
      needUser().twoFactorEnabled = true;
      replaceSessions();
      // As long as the ones of the registry: seven groups of four.
      return reply(200, { recoveryCodes: Array.from({ length: 8 }, (_, i) => `test-code-000${i + 1}${'-wxyz'.repeat(4)}`) });
    case 'POST account/two-factor/disable':
      if (input.password !== needUser().password) throw wrongPassword('password');
      if (input.code !== CODE) throw new Problem(400, 'invalid_code', 'Wrong code.');
      me.twoFactorEnabled = false;
      replaceSessions();
      return reply(204);
    case 'GET account/packages': {
      const items = state.packages.filter((p) => p.owners.includes(needUser().handle)).map((p) => toSummary(p));
      return reply(200, { total: items.length, items });
    }
    case 'GET account/api-keys':
      return reply(200, state.keys.get(needUser().handle) ?? []);
    case 'POST account/api-keys': {
      confirmPassword();
      const key = { id: randomUUID(), name: input.name, scopes: input.scopes, pattern: input.pattern, createdAt: new Date().toISOString(), expiresAt: new Date(Date.now() + input.expiresInDays * 86_400_000).toISOString(), lastUsedAt: null };
      state.keys.set(needUser().handle, [key, ...(state.keys.get(me.handle) ?? [])]);
      return reply(201, { ...key, secret: `test_${randomUUID().replaceAll('-', '')}` });
    }
    case 'GET account/sessions': {
      // The registry ends a session 14 days after its last use, and 30 days after the sign-in at the latest.
      const { handle } = needUser();
      const mine = [...state.sessions].filter(([, session]) => session.handle === handle).reverse();
      return reply(200, mine.map(([key, { id, createdAt }]) => ({ id, createdAt, expiresAt: new Date(Date.parse(createdAt) + 14 * 86_400_000).toISOString(), current: key === cookie })));
    }
    case 'GET account/invitations':
      return reply(200, state.invitations.filter((i) => i.handle === needUser().handle).map(({ handle, ...i }) => i));
    case 'GET admin/prefixes':
    case 'GET admin/reports':
    case 'POST admin/prefixes':
      if (!needUser().isAdmin) throw new Problem(403, 'forbidden', 'Only administrators can do this.');
      if (route === 'GET admin/prefixes') return reply(200, state.prefixes);
      if (route === 'GET admin/reports') return reply(200, page(state.reports, url.searchParams));
      if (!state.users.some((u) => u.handle === input.owner)) throw new Problem(404, 'not_found', 'There is no user with that name.');
      state.prefixes.push(input);
      return reply(201, input);
  }

  const [area, id, third, fourth, fifth] = path;
  if (area === 'owners' && method === 'GET') {
    const user = state.users.find((u) => u.handle === id.toLowerCase());
    if (!user) throw new Problem(404, 'not_found', 'There is no such user.');
    const owned = state.packages.filter((p) => p.owners.includes(user.handle));
    return reply(200, { handle: user.handle, displayName: user.displayName, bio: user.bio, website: user.website, createdAt: user.createdAt, packages: owned.length, downloads: owned.reduce((n, p) => n + sum(p), 0) });
  }
  if (area === 'admin' && id === 'prefixes' && method === 'DELETE') {
    if (!needUser().isAdmin) throw new Problem(403, 'forbidden', 'Only administrators can do this.');
    state.prefixes = state.prefixes.filter((p) => p.prefix !== third);
    return reply(204);
  }
  if (area === 'account' && id === 'api-keys' && method === 'DELETE') {
    state.keys.set(needUser().handle, (state.keys.get(me.handle) ?? []).filter((key) => key.id !== third));
    return reply(204);
  }
  if (area === 'account' && id === 'sessions' && fourth === 'end' && method === 'POST') {
    confirmPassword();
    const [key] = [...state.sessions].find(([, session]) => session.id === third && session.handle === me.handle) ?? [];
    if (!key) throw new Problem(404, 'not_found', 'There is no such session.');
    state.sessions.delete(key);
    return reply(204);
  }
  if (area === 'account' && id === 'invitations' && method === 'POST') {
    const invitation = state.invitations.find((i) => i.packageId === third && i.handle === needUser().handle);
    if (!invitation) throw new Problem(404, 'not_found', 'There is no such invitation.');
    state.invitations = state.invitations.filter((i) => i !== invitation);
    if (fourth === 'accept') findPackage(third).owners.push(me.handle);
    return reply(204);
  }
  if (area === 'packages' && id) {
    const item = findPackage(id);
    if (!third && method === 'GET') return reply(200, { ...toSummary(item), listed: item.versions.some((v) => v.listed), versions: item.versions.map((v) => ({ version: v.version, publishedAt: v.publishedAt, downloads: v.downloads, prerelease: isPrerelease(v.version), listed: v.listed, deprecated: !!v.deprecation, size: v.size })), latest: toVersion(item, latestOf(item)) });
    if (third === 'dependents') return reply(200, page(state.packages.filter((p) => p.dependencies.some((d) => d.id === item.id)).map((p) => toSummary(p)), url.searchParams));
    if (third === 'downloads') {
      const daily = Array.from({ length: Number(url.searchParams.get('days') ?? 30) }, (_, i) => ({ date: new Date(Date.now() - i * 86_400_000).toISOString().slice(0, 10), downloads: Math.round((sum(item) / 400) * (1.4 + Math.sin(i * 1.7) + Math.cos(i / 3))) })).filter((d) => d.downloads > 0);
      return reply(200, { daily, versions: item.versions.map((v) => ({ version: v.version, downloads: v.downloads })) });
    }
    if (third === 'report') {
      state.reports.unshift({ id: state.reports.length + 1, packageId: item.id, reason: input.reason, message: input.message, reportedBy: needUser().handle, createdAt: new Date().toISOString() });
      return reply(202);
    }
    if (third === 'invitations' && method === 'GET') {
      needOwner(item);
      return reply(200, state.invitations.filter((i) => i.packageId === item.id).map(({ packageId, ...i }) => i));
    }
    if (third === 'owners') {
      if (method === 'GET') return reply(200, item.owners.map((handle) => ({ handle, displayName: state.users.find((u) => u.handle === handle)?.displayName ?? null })));
      needOwner(item);
      if (method === 'POST') {
        if (!state.users.some((u) => u.handle === input.handle)) throw new Problem(404, 'not_found', 'There is no user with that name.');
        state.invitations.push({ packageId: item.id, handle: input.handle, invitedBy: me.handle, createdAt: new Date().toISOString() });
        return reply(201);
      }
      const invitation = state.invitations.find((i) => i.packageId === item.id && i.handle === fourth);
      if (invitation) {
        state.invitations = state.invitations.filter((i) => i !== invitation);
        return reply(204);
      }
      if (item.owners.length === 1) throw new Problem(409, 'last_owner', 'A package needs an owner.');
      item.owners = item.owners.filter((handle) => handle !== fourth);
      state.invitations = state.invitations.filter((i) => i.packageId !== item.id || i.invitedBy !== fourth);
      return reply(204);
    }
    const version = findVersion(item, third);
    if (!fourth) return reply(200, toVersion(item, version));
    if (fourth === 'download') {
      version.downloads++;
      headers['Content-Type'] = 'application/octet-stream';
      headers['Content-Disposition'] = `attachment; filename="${item.id}.${version.version}.vpkg"`;
      return reply(200, bytesOf(item, version));
    }
    needOwner(item);
    if (fourth === 'listing') version.listed = input.listed;
    if (fourth === 'deprecation') version.deprecation = input;
    return reply(204);
  }
  throw new Problem(404, 'not_found', null);
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.txt': 'text/plain' };

/** The policy is read from the real configuration, so both cannot drift apart. */
function securityHeaders(nonce) {
  const file = join(root, 'deploy/caddy/Caddyfile');
  if (!existsSync(file)) return {};
  const policy = /Content-Security-Policy "([^"]+)"/.exec(readFileSync(file, 'utf8'))?.[1];
  if (!policy) throw new Error('The Caddyfile has no Content-Security-Policy.');
  return { 'Content-Security-Policy': policy.replace('{http.request.uuid}', nonce).replace(/\s*\{\$[^}]*\}/g, '') };
}

function serveFile(url, response) {
  const file = normalize(join(dist, url.pathname));
  const known = file.startsWith(dist) && extname(file) && existsSync(file);
  // Package ids have dots, so only the extensions of real assets count as missing files.
  if (!known && TYPES[extname(file)] && !url.pathname.startsWith('/packages/')) {
    response.writeHead(404).end();
    return;
  }
  const nonce = randomUUID();
  const path = known ? file : join(dist, 'index.html');
  let body = readFileSync(path);
  if (path.endsWith('index.html')) body = body.toString().replaceAll('__CSP_NONCE__', nonce);
  response.writeHead(200, { 'Content-Type': TYPES[extname(path)] ?? 'application/octet-stream', ...securityHeaders(nonce) }).end(body);
}

createServer(async (request, response) => {
  const url = new URL(request.url, origin);
  try {
    if (url.pathname === '/test/reset') {
      reset();
      return response.writeHead(204).end();
    }
    if (url.pathname === '/test/stale') {
      state.stale = true;
      return response.writeHead(204).end();
    }
    if (url.pathname === '/test/fail') {
      state.fail = JSON.parse((await readBody(request)).toString());
      return response.writeHead(204).end();
    }
    if (!url.pathname.startsWith('/api/')) return serveFile(url, response);
    const { status, body, headers } = await api(request, url);
    const binary = Buffer.isBuffer(body);
    response.writeHead(status, { ...(body && !binary ? { 'Content-Type': 'application/json' } : {}), ...headers });
    response.end(binary ? body : body === undefined ? undefined : JSON.stringify(body));
  } catch (error) {
    if (!(error instanceof Problem)) console.error(error);
    const problem = error instanceof Problem ? error : new Problem(500, 'server_error', null);
    const { retryAfter, ...extra } = problem.extra ?? {};
    response.writeHead(problem.status, { 'Content-Type': 'application/problem+json', ...(retryAfter ? { 'Retry-After': String(retryAfter) } : {}) });
    response.end(JSON.stringify({ status: problem.status, code: problem.code, detail: problem.detail, ...extra }));
  }
}).listen(port, () => console.log(`Mock registry (${gallery}) at ${origin}`));
