import { createHash, createPublicKey, verify } from 'node:crypto';

/** The feed is not one that the CLI accepts, whoever reads it. */
export class FeedError extends Error {}

/**
 * Reads the signed documents of a feed and checks them as the CLI does (src/Vela.Packages/Tuf in the compiler): each root is
 * signed by the one before it and by itself, root.json is the newest one, and the key that it names signed the list of
 * packages. The dates are left to the caller.
 *
 * `read` gives the text of a file of the "tuf" folder, or null when there is none. The answer is null for an unsigned feed.
 */
export async function openFeed(read) {
  const newest = await read('root.json');
  const list = await read('targets.json');
  if (newest === null && list === null) return null;

  const roots = await openRoots(read);
  const root = parse('root.json', newest);
  if (root.canonical !== roots.at(-1)?.canonical) throw new FeedError(`root.json is not the newest root, ${roots.length}.root.json.`);
  const targets = parse('targets.json', list);
  requireSignature('targets.json', targets, root, 'targets');
  return { roots, targets, fingerprint: createHash('sha256').update(root.canonical).digest('hex') };
}

/** Reads and checks 1.root.json, 2.root.json and so on. */
export async function openRoots(read) {
  const roots = [];
  for (;;) {
    const name = `${roots.length + 1}.root.json`;
    const text = await read(name);
    if (text === null) return roots;
    const next = parse(name, text);
    if (next.signed.version !== roots.length + 1) throw new FeedError(`${name} has version ${next.signed.version}.`);
    requireSignature(name, next, roots.at(-1) ?? next, 'root');
    requireSignature(name, next, next, 'root');
    roots.push(next);
  }
}

/** What is signed: sorted names, no spaces, whole numbers, and only the quote and the backslash escaped. */
export function canonicalJson(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join()}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort().map((name) => `${canonicalJson(name)}:${canonicalJson(value[name])}`).join()}}`;
  }
  if (typeof value === 'string') return `"${value.replace(/["\\]/g, '\\$&')}"`;
  if (typeof value === 'number' && !Number.isSafeInteger(value)) throw new FeedError(`${value} is not a whole number.`);
  return String(value);
}

function parse(name, text) {
  if (text === null) throw new FeedError(`${name} is missing.`);
  try {
    const { signed, signatures } = JSON.parse(text);
    return { text, signed, signatures, canonical: canonicalJson(signed) };
  } catch (error) {
    throw new FeedError(`${name} cannot be read: ${error.message}`);
  }
}

function requireSignature(name, { signatures, canonical }, { signed }, role) {
  const valid = new Set();
  let threshold;
  try {
    const { keyids } = signed.roles[role];
    threshold = signed.roles[role].threshold;
    for (const { keyid, sig } of signatures) {
      if (!keyids.includes(keyid)) continue;
      const { keytype, keyval } = signed.keys[keyid];
      if (keytype !== 'ecdsa-sha2-nistp256') continue;
      const key = createPublicKey({ key: Buffer.from(keyval.public, 'base64'), format: 'der', type: 'spki' });
      if (verify('sha256', Buffer.from(canonical), { key, dsaEncoding: 'ieee-p1363' }, Buffer.from(sig, 'base64'))) valid.add(keyval.public);
    }
  } catch (error) {
    throw new FeedError(`The signature of ${name} cannot be read: ${error.message}`);
  }
  if (!(threshold >= 1 && valid.size >= threshold)) throw new FeedError(`${name} is not signed by the ${role} key of root ${signed.version}.`);
}
