import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { canonicalJson } from './feed-signatures.mjs';

const DAY = 86_400_000;
const sha256 = (content) => createHash('sha256').update(content).digest('hex');

/** A key as vela-registry makes it. */
export function newKey() {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const spki = publicKey.export({ format: 'der', type: 'spki' });
  return { id: sha256(spki), privateKey, public: { keytype: 'ecdsa-sha2-nistp256', keyval: { public: spki.toString('base64') } } };
}

export function signed(content, ...keys) {
  const data = Buffer.from(canonicalJson(content));
  const signatures = keys.map(({ id, privateKey }) => ({
    keyid: id, sig: sign('sha256', data, { key: privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64'),
  }));
  return JSON.stringify({ signatures, signed: content });
}

const expires = (days) => new Date(Date.now() + days * DAY + 60_000).toISOString();

export const rootOf = (version, rootKey, targetsKey, days = 300) => ({
  _type: 'root', version, expires: expires(days),
  keys: { [rootKey.id]: rootKey.public, [targetsKey.id]: targetsKey.public },
  roles: { root: { keyids: [rootKey.id], threshold: 1 }, targets: { keyids: [targetsKey.id], threshold: 1 } },
});

/** The files of a feed with one archive, by path. `roots` are the contents of 1.root.json, 2.root.json and so on. */
export function feedFiles({ rootKey, targetsKey, roots = [signed(rootOf(1, rootKey, targetsKey), rootKey)], version = 1, days = 90, archive = 'archive' }) {
  const name = 'a/1.0.0/package.vlpkg';
  const list = { _type: 'targets', version, expires: expires(days), targets: { [name]: { length: archive.length, hashes: { sha256: sha256(archive) } } } };
  return {
    'feed.json': JSON.stringify({ rootFingerprint: sha256(canonicalJson(JSON.parse(roots.at(-1)).signed)) }),
    [`v3/packages/${name}`]: archive,
    ...Object.fromEntries(roots.map((root, index) => [`v3/tuf/${index + 1}.root.json`, root])),
    'v3/tuf/root.json': roots.at(-1),
    'v3/tuf/targets.json': signed(list, targetsKey),
  };
}

export function writeFiles(folder, files) {
  for (const [name, content] of Object.entries(files)) {
    mkdirSync(dirname(join(folder, name)), { recursive: true });
    writeFileSync(join(folder, name), content);
  }
}
