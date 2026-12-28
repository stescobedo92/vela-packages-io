# The read-only package feed

GitHub Pages serves this folder next to the gallery until the registry server runs on its own domain. The `vela` CLI installs
from it. It accepts no uploads: a package arrives through a pull request.

```
registry/
  packages/{id}/{version}/{id}.{version}.vpkg   the archives, added by pull request
  samples/                                      source code of the sample packages
  v3/                                           generated from the archives; do not edit
  feed.json                                     generated: the fingerprint of the signing key, or null
```

## Add a package

1. Pack it: `vela package pack` writes `artifacts/{id}.{version}.vpkg`.
2. Copy the file to `registry/packages/{id}/{version}/`. The name, version, summary, license and README come from the archive.
3. Open a pull request. A published version never changes: raise the version for every change.

An optional `manifest.json` next to the archive hides a version from searches or gives its date:
`{"listed": false, "publishedAt": "2026-12-22T00:00:00Z"}`.

## Generate the feed (maintainers)

`registry/v3` must contain every archive, or the build fails. Point one of these variables at the registry server and run the
script; then commit the result together with the archive:

```bash
export VELA_REGISTRY=/path/to/vela-registry          # the executable, or
export VELA_REGISTRY_IMAGE=ghcr.io/OWNER/vela-registry:TAG   # its image
node scripts/export-registry.mjs --keys ../pages-trust/keys     # see "Sign the feed"; without --keys the feed loses its signature
npm run registry:index
```

When the repository variable `REGISTRY_IMAGE` has the name of that image, the Pages workflow does this on its own.

`registry:index` writes what the website shows: `registry/v3/query/packages.json`, with the newest version of each package, and
one file for each package in `registry/v3/query/packages/`, with all its versions and READMEs. Git ignores that folder, because
every build of the site writes it again. `npm run build:pages` also writes one HTML page for each package and version, so that
search engines and chats see its name and summary, and `sitemap.xml`.

## Install from it

The feed is signed. Trust its key once on each computer, and then add packages:

```bash
vela package trust --source https://stescobedo92.github.io/vela-packages-io/registry/v3/index.json \
  --fingerprint fc783e36239cc84abfdf8faacfa6bd086a0c2d2ac8fe51e99afe4553651da71c
vela package source https://stescobedo92.github.io/vela-packages-io/registry/v3/index.json    # optional: your default registry
vela package add "vela.std.cli@^0.1.0"
```

These commands need Vela 0.8.0 or later.

## Sign the feed

A maintainer signs it on their own computer, so no key is on GitHub. The keys belong only to this feed, never to the server:

```bash
vela-registry init-trust --out ../pages-trust     # once, outside the repository; keep offline/ offline, with a backup
export VELA_REGISTRY=/path/to/vela-registry
node scripts/export-registry.mjs --keys ../pages-trust/keys
npm run registry:index
```

Commit the result. Do it again after every new package and **before the signature expires, 90 days later**. The workflow *Validate
package upload* checks the date on the first day of each month and fails when less than 35 days are left, so GitHub sends a
message. The root lasts one year: before it expires, run `vela-registry renew-trust --dir ../pages-trust` and export again.

### Let GitHub sign it

The workflow can sign instead, but then it has to know one of the keys.

1. Commit `pages-trust/keys/1.root.json` as `registry/keys/1.root.json`. It is public.
2. Save the content of `pages-trust/keys/targets.key.pem` as the repository secret `PAGES_TARGETS_KEY`.
3. Set the repository variables `REGISTRY_IMAGE` (see above) and `PAGES_SIGNING` = `true`.

It renews the signature every month. After `renew-trust`, commit the new `N.root.json` next to the first one.

## When the server is ready

See [Move from GitHub Pages to your server](../deploy/GUIDE.md#move-from-github-pages) in the deployment guide.
