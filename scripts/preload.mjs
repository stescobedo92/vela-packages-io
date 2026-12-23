import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/** Small chunks that this many files share are worth having before anybody knows which page is opened. */
const SHARED_BY = 4;

/**
 * Adds to the page every file that the app needs before it can start, so the browser asks for all of them at once.
 * Angular only lists the first 10 chunks; the rest, with the largest one, would wait until `main` has arrived and run.
 * The same happens with what the page's own chunk imports, one round trip later.
 *
 * Measure changes here over HTTPS: with HTTP/2 this list saves more than a second on a slow phone connection, but with
 * HTTP/1.1, as on http://localhost, so many files wait for each other and the page gets slower.
 */
export function addPreloads(html, site) {
  const files = new Map(
    readdirSync(site)
      .filter((name) => /^(?:main|chunk)-[A-Z0-9]+\.js$/.test(name))
      .map((name) => [name, importsOf(readFileSync(join(site, name), 'utf8'))]),
  );
  const main = [...files.keys()].find((name) => name.startsWith('main-'));
  if (!main) throw new Error(`${site} has no main-*.js.`);

  const needed = new Set([main]);
  // A Set also visits what is added while it is read, so this follows the imports of the imports.
  for (const name of needed) files.get(name).forEach((chunk) => needed.add(chunk));

  const uses = new Map();
  for (const [name, imports] of files) {
    if (!needed.has(name)) for (const chunk of imports) uses.set(chunk, (uses.get(chunk) ?? 0) + 1);
  }
  for (const [chunk, count] of uses) if (count >= SHARED_BY) needed.add(chunk);

  const links = [...needed].filter((name) => !html.includes(`"${name}"`)).map((name) => `<link rel="modulepreload" href="${name}">`);
  links.push('<link rel="preload" as="fetch" crossorigin href="config.json">');
  return html.replace('</head>', `${links.join('')}</head>`);
}

function importsOf(code) {
  return new Set([...code.matchAll(/(?:from|import)\s?"\.\/(chunk-[A-Z0-9]+\.js)"/g)].map(([, chunk]) => chunk));
}
