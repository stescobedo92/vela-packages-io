/**
 * The HTML files of the read-only site. GitHub Pages answers an address without a file with status 404, and search engines and
 * chat previews do not run the app: each page needs its own file, with its title, its summary and its address.
 */
import { isBundled, includeLine } from '../src/app/core/bundled.ts';
import { commandsFor, compatibleWith } from '../src/app/core/commands.ts';
import { isPrerelease } from '../src/app/core/util/semver.ts';
import { summaryOf } from './summary.mjs';

const SITE = 'Vela Packages';
const CATALOG = 'registry/v3/query/packages.json';

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
/** Packages are written by strangers, and their text ends in the HTML of the site. */
const escape = (text) => text.replace(/[&<>"']/g, (character) => ENTITIES[character]);

/**
 * Every page of the site: the file that Pages serves for its address, and its HTML.
 * `app` is the built index.html, `site` the public address of the gallery and `packages` the packages with all their versions.
 */
export function* pagesOf(app, site, packages) {
  const page = (path, title, options = {}) => ({
    file: path ? `${path}.html` : 'index.html',
    html: render(app, { address: new URL(options.canonical ?? path, site).href, title, data: [CATALOG], ...options }),
  });

  yield page('');
  yield page('packages', 'Packages', { description: 'All the packages of the Vela programming language, with their documentation and versions.' });
  yield page('docs', 'Docs', { description: 'How to install, trust and publish packages for the Vela programming language.' });
  yield page('upload', 'Publish a package', { description: 'How to publish a package for the Vela programming language.' });

  const commands = commandsFor(new URL('registry/v3/index.json', site).href);
  for (const { id: written, latestVersion, versions } of packages) {
    // The app shows ids in lowercase, and its addresses have them so.
    const id = written.toLowerCase();
    const canonical = `packages/${id}`;
    for (const { version, listed, manifest } of versions) {
      const summary = summaryOf(manifest);
      const range = version === latestVersion && listed && !isPrerelease(version) ? compatibleWith(version) : version;
      const options = {
        canonical,
        description: summary,
        listed,
        data: [CATALOG, detailOf(id)],
        body: [
          `<h1>${escape(`${id} ${version}`)}</h1>`,
          ...(summary ? [`<p>${escape(summary)}</p>`] : []),
          `<pre>${escape(isBundled(id) ? includeLine(id) : commands.add(id, range))}</pre>`,
        ].join(''),
      };
      if (version === latestVersion) yield page(canonical, `${id} ${version}`, options);
      yield page(`${canonical}/${version}`, `${id} ${version}`, options);
    }
  }
}

/** Where the gallery reads one package with all its versions, relative to the site. */
export const detailOf = (id) => `registry/v3/query/packages/${id.toLowerCase()}.json`;

/** The addresses that search engines should know: one for each package, not one for each version. */
export function sitemapOf(site, packages) {
  const paths = ['', 'packages', 'docs', 'upload', ...packages.filter((item) => item.listed).map(({ id }) => `packages/${id.toLowerCase()}`)];
  const urls = paths.map((path) => `<url><loc>${escape(new URL(path, site).href)}</loc></url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
}

function render(app, { address, title, description, listed = true, data, body = '' }) {
  const fullTitle = title ? `${title} | ${SITE}` : SITE;
  const [, usual] = /<meta name="description" content="([^"]*)"/.exec(app) ?? [];
  const summary = description ? escape(description) : usual;
  const head = [
    `<link rel="canonical" href="${escape(address)}">`,
    ...(listed ? [] : ['<meta name="robots" content="noindex">']),
    `<meta property="og:site_name" content="${SITE}">`,
    '<meta property="og:type" content="website">',
    `<meta property="og:title" content="${escape(title ?? SITE)}">`,
    `<meta property="og:description" content="${summary}">`,
    `<meta property="og:url" content="${escape(address)}">`,
    '<meta name="twitter:card" content="summary">',
    // The app asks for these files as soon as it runs; the browser can bring them while the scripts arrive.
    ...data.map((path) => `<link rel="preload" as="fetch" crossorigin href="${escape(path)}">`),
  ].join('');

  let html = replaceOnce(app, /<title>[^<]*<\/title>/, `<title>${escape(fullTitle)}</title>`);
  html = replaceOnce(html, /<meta name="description" content="[^"]*"/, `<meta name="description" content="${summary}"`);
  html = replaceOnce(html, /<\/head>/, `${head}</head>`);
  return body ? replaceOnce(html, /<noscript>/, `<noscript>${body}`) : html;
}

/** A page without its title or summary would go unnoticed, so a template that changed stops the build. */
function replaceOnce(html, pattern, text) {
  if (!pattern.test(html)) throw new Error(`The built index.html has no ${pattern}.`);
  return html.replace(pattern, () => text);
}
