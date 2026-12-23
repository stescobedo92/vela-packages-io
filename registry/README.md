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
npm run registry:export
```

When the repository variable `REGISTRY_IMAGE` has the name of that image, the Pages workflow does this on its own.

## Install from it

The feed is **not signed** yet, and Vela refuses unsigned packages unless you allow them. The variable turns off signature checks
for every source used in that terminal, so do not set it permanently.

```bash
export VELA_ALLOW_UNSIGNED=1          # PowerShell: $env:VELA_ALLOW_UNSIGNED = "1"
vela package add vela.sample.hello@0.1.0 --source https://stescobedo92.github.io/vela-packages-io/registry/v3/index.json
```

## Sign the feed

Use keys made only for this feed, never the ones of the server: the workflow has to know one of them.

1. On your own computer: `vela-registry init-trust --out pages-trust`. Keep `pages-trust/offline` offline, with a backup.
2. Commit `pages-trust/keys/1.root.json` as `registry/keys/1.root.json`. It is public.
3. Save the content of `pages-trust/keys/targets.key.pem` as the repository secret `PAGES_TARGETS_KEY`.
4. Set the repository variables `REGISTRY_IMAGE` (see above) and `PAGES_SIGNING` = `true`.

The site then shows the `vela package trust` command instead of the warning. The signature lasts 90 days and the workflow renews
it every month. The root lasts one year: before it expires, run `vela-registry renew-trust --dir pages-trust` and commit the new
`N.root.json` next to the first one.

## When the server is ready

See [Move from GitHub Pages to your server](../deploy/GUIDE.md#move-from-github-pages) in the deployment guide.
