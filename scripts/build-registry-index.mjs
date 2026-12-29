#!/usr/bin/env node
/**
 * Writes what the read-only gallery shows, from the archives under registry/packages: registry/v3/query/packages.json, with the
 * newest version of each package, and registry/v3/query/packages/ID.json, with all its versions and READMEs. It fails when the
 * feed that the CLI installs from (written by export-registry.mjs) does not have exactly those archives: the site must not
 * offer a package that cannot be installed.
 *
 * VELA_COMPILER is the folder of a release of the compiler. Its packages/vela.core.* have the reference of the modules that the
 * compiler contains, and nobody installs them, so the site shows them without an archive: there is nothing to publish again when
 * a new version of Vela changes a module.
 *
 * Another registry folder can be given as the first argument.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openArchive, readPackageTable, readmeOf } from '../src/app/core/archive/read-archive.ts';
import { isBundled } from '../src/app/core/bundled.ts';
import { isFingerprint, isPackageId, isPackageVersion } from '../src/app/core/util/names.ts';
import { isPrerelease, sortVersions } from '../src/app/core/util/semver.ts';
import { summaryOf } from './summary.mjs';

/** Every visitor downloads the list, so one package cannot fill it. The usual entry has 700 characters. */
const MAX_CATALOG_ENTRY = 8192;

const registry = resolve(process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), '..', 'registry'));
const feed = join(registry, 'v3');
const problems = [];
const packages = new Map();

const json = (path) => JSON.parse(readFileSync(path, 'utf8'));
const list = (text) => (text ?? '').split(',').map((item) => item.trim()).filter(Boolean);
const optional = (value) => value || undefined;
const isDate = (value) => /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z$/.test(value) && !Number.isNaN(Date.parse(value));

const archives = readdirSync(join(registry, 'packages'), { recursive: true })
  .filter((name) => name.endsWith('.vpkg'))
  .sort();

for (const path of archives) {
  const file = join(registry, 'packages', path);
  const bytes = readFileSync(file);
  const at = relative(dirname(registry), file).replaceAll('\\', '/');
  let archive;
  try {
    archive = await openArchive(new Blob([bytes]));
  } catch (error) {
    problems.push(`${at}: this is not a Vela package (${error.message}). Create it with "vela package pack".`);
    continue;
  }

  const { name: id, version } = archive.manifest;
  if (!isPackageId(id) || !isPackageVersion(version)) {
    problems.push(`${at}: ${JSON.stringify(id)} ${JSON.stringify(version)} is not a valid package name and version`);
    continue;
  }
  if (takesAnotherAddress(id, version, at)) continue;
  const expected = `registry/packages/${id}/${version}/${id}.${version}.vpkg`;
  if (at !== expected) {
    problems.push(`${at}: the archive says ${id} ${version}, so it must be ${expected}`);
    continue;
  }

  const exported = join(feed, 'packages', id, version);
  if (!existsSync(join(exported, 'package.vlpkg')) || !readFileSync(join(exported, 'package.vlpkg')).equals(bytes)) {
    problems.push(`${at}: the installable feed does not have it. Run "npm run registry:export".`);
    continue;
  }

  // An optional manifest.json next to the archive says what an archive cannot: {"listed": false, "publishedAt": "…"}.
  const beside = join(dirname(file), 'manifest.json');
  const { listed = true, publishedAt } = (existsSync(beside) && json(beside)) || {};
  if (typeof listed !== 'boolean' || (publishedAt !== undefined && !isDate(publishedAt))) {
    problems.push(`${at}: in the manifest.json next to it, "listed" must be true or false, and "publishedAt" a date such as "2026-12-22T00:00:00Z"`);
    continue;
  }
  const { dependencies } = json(join(exported, 'manifest.json'));
  const readme = readmeOf(archive);
  const versions = packages.get(id) ?? [];
  packages.set(id, versions);
  versions.push({
    version,
    listed,
    size: bytes.length,
    sha256: createHash('sha256').update(bytes).digest('hex'),
    downloadUrl: `../packages/${id}/${version}/${basename(file)}`,
    manifest: {
      ...describe(archive.project, archive.manifest.kind),
      readme: (readme && (await archive.text(readme))) || undefined,
      publishedAt,
      dependencies,
    },
  });
}

/** The site has the pages packages/ID.html and packages/ID/VERSION.html, and Pages serves them without the ".html". */
function takesAnotherAddress(id, version, at) {
  const taken = id.toLowerCase() === 'index' || /\.html$/i.test(id) || /\.html$/i.test(version);
  if (taken) problems.push(`${at}: ${id} ${version} would take the address of another page. Do not use the name "index" or the ending ".html".`);
  return taken;
}

/** What `[package]` of a vela.toml says, with the names that the gallery reads. */
function describe(project, packageType) {
  return {
    title: optional(project.get('title')),
    summary: optional(project.get('summary')),
    description: optional(project.get('description')),
    authors: list(project.get('authors')),
    license: optional(project.get('license')),
    packageType,
    targets: list(project.get('targets')),
    tags: list(project.get('tags')),
    projectUrl: optional(project.get('project_url')),
    repositoryUrl: optional(project.get('repository_url')),
    releaseNotes: optional(project.get('release_notes')),
  };
}

const index = existsSync(join(feed, 'index.json')) ? json(join(feed, 'index.json')) : { resources: [] };
const signed = index.resources.some((resource) => resource['@type'].startsWith('TufRepository'));
const { rootFingerprint = null } = existsSync(join(registry, 'feed.json')) ? json(join(registry, 'feed.json')) : {};
if (signed !== !!rootFingerprint) {
  problems.push('registry/feed.json and registry/v3 disagree about the signature. Run "npm run registry:export".');
}
if (rootFingerprint !== null && !isFingerprint(rootFingerprint)) {
  problems.push('registry/feed.json: rootFingerprint must have 64 lowercase hexadecimal digits');
}
const search = existsSync(join(feed, 'search.json')) ? json(join(feed, 'search.json')).results : [];
for (const { name, versions } of search) {
  for (const version of versions) {
    if (!packages.get(name)?.some((item) => item.version === version)) {
      problems.push(`registry/v3 has ${name} ${version}, but registry/packages does not. Run "npm run registry:export".`);
    }
  }
}

if (process.env.VELA_COMPILER) {
  const folder = join(process.env.VELA_COMPILER, 'packages');
  const modules = existsSync(folder) ? readdirSync(folder).filter(isBundled).sort() : [];
  if (modules.length === 0) problems.push(`${folder} has no vela.core.* package. VELA_COMPILER must be the folder of the compiler.`);
  // Searches must not offer the reference of a module that left the compiler. Its page stays, and says that it is unlisted.
  for (const [id, versions] of packages) {
    if (isBundled(id) && !modules.includes(id)) for (const item of versions) item.listed = false;
  }
  for (const id of modules) {
    const [toml, readme] = ['vela.toml', 'README.md'].map((name) => join(folder, id, name)).map((path) => existsSync(path) && readFileSync(path, 'utf8'));
    const project = readPackageTable(toml || '');
    const version = project.get('version');
    if (!readme || project.get('name') !== id || !isPackageId(id) || !isPackageVersion(version)) {
      problems.push(`${join(folder, id)}: it must have a README.md, and a vela.toml with the name ${id} and a valid version`);
      continue;
    }
    if (takesAnotherAddress(id, version, join(folder, id))) continue;
    const versions = packages.get(id) ?? [];
    packages.set(id, versions);
    // An archive that was published for the same version says the same, and it can be downloaded.
    if (versions.some((item) => item.version === version)) continue;
    versions.push({ version, listed: true, manifest: { ...describe(project, project.get('kind')), readme } });
  }
}

const ids = new Map();
for (const id of packages.keys()) {
  const other = ids.get(id.toLowerCase());
  if (other) problems.push(`registry/packages has ${other} and ${id}, which are the same package to the CLI and to the gallery`);
  ids.set(id.toLowerCase(), id);
}

const data = [...packages].sort(([a], [b]) => (a < b ? -1 : 1)).map(([id, unsorted]) => {
  const versions = sortVersions(unsorted);
  const visible = versions.filter((item) => item.listed);
  const latest = visible.find((item) => !isPrerelease(item.version)) ?? visible[0] ?? versions[0];
  return { id, listed: visible.length > 0, latestVersion: latest.version, versions };
});

// Lists show one version of each package and no README, so they do not grow with every version that somebody publishes.
const catalog = data.map(({ versions, ...item }) => {
  const { version, listed, manifest } = versions.find((candidate) => candidate.version === item.latestVersion);
  const { readme, releaseNotes, description, ...rest } = manifest;
  const entry = { ...item, versions: [{ version, listed, manifest: { ...rest, summary: summaryOf(manifest) } }] };
  if (JSON.stringify(entry, null, 2).length > MAX_CATALOG_ENTRY) {
    problems.push(`${item.id} ${version}: the title, authors, tags, addresses and dependencies are too long for the list of packages`);
  }
  return entry;
});

if (problems.length) {
  for (const problem of problems) console.error(`${process.env.GITHUB_ACTIONS ? '::error::' : ''}${problem}`);
  process.exit(1);
}

const details = join(feed, 'query', 'packages');
rmSync(details, { recursive: true, force: true });
mkdirSync(details, { recursive: true });
for (const item of data) writeFileSync(join(details, `${item.id.toLowerCase()}.json`), JSON.stringify(item));
writeFileSync(
  join(feed, 'query', 'packages.json'),
  `${JSON.stringify({ count: catalog.length, rootFingerprint, data: catalog }, null, 2)}\n`,
);
console.log(`${data.length} package(s) in registry/v3/query/packages.json; the feed is ${signed ? 'signed' : 'NOT signed'}.`);
