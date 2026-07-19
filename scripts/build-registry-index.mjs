#!/usr/bin/env node
/**
 * Walks registry/packages and writes registry/v3/query/packages.json
 * so the static feed stays in sync when packages are uploaded.
 */
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const packagesRoot = join(root, 'registry', 'packages');
const outFile = join(root, 'registry', 'v3', 'query', 'packages.json');

function listDirs(path) {
  try {
    return readdirSync(path).filter((name) => {
      try {
        return statSync(join(path, name)).isDirectory();
      } catch {
        return false;
      }
    });
  } catch {
    return [];
  }
}

const packages = [];

for (const id of listDirs(packagesRoot).sort()) {
  const versions = [];
  for (const version of listDirs(join(packagesRoot, id)).sort()) {
    const versionDir = join(packagesRoot, id, version);
    const manifestPath = join(versionDir, 'manifest.json');
    let manifest = { id, version };
    try {
      manifest = { ...manifest, ...JSON.parse(readFileSync(manifestPath, 'utf8')) };
    } catch {
      /* optional manifest */
    }

    const files = readdirSync(versionDir).filter((f) => f.endsWith('.vpkg'));
    versions.push({
      version,
      listed: manifest.listed !== false,
      artifact: files[0] ?? null,
      downloadUrl: files[0]
        ? `../packages/${encodeURIComponent(id)}/${encodeURIComponent(version)}/${encodeURIComponent(files[0])}`
        : null,
      manifest,
    });
  }

  if (!versions.length) continue;

  const latest = versions[versions.length - 1];
  packages.push({
    id,
    title: latest.manifest.title ?? id,
    description: latest.manifest.description ?? '',
    authors: latest.manifest.authors ?? [],
    license: latest.manifest.license ?? '',
    packageType: latest.manifest.packageType ?? 'library',
    targets: latest.manifest.targets ?? [],
    tags: latest.manifest.tags ?? [],
    listed: latest.manifest.listed !== false,
    latestVersion: latest.version,
    versions,
    totalDownloads: Number(latest.manifest.totalDownloads ?? 0),
  });
}

const feed = {
  generatedAt: new Date().toISOString(),
  count: packages.length,
  data: packages,
};

mkdirSync(dirname(outFile), { recursive: true });
writeFileSync(outFile, `${JSON.stringify(feed, null, 2)}\n`, 'utf8');
console.log(`Wrote ${packages.length} package(s) → registry/v3/query/packages.json`);
