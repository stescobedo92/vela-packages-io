# The read-only package feed

GitHub Pages serves this folder next to the gallery until the registry server runs on its own domain. The `vela` CLI installs
from it. It accepts no uploads: a package arrives through a pull request.

```
registry/
  packages/{id}/{version}/{id}.{version}.vpkg   the archives, added by pull request
  samples/                                      source code of the sample packages
  v3/                                           generated from the archives; do not edit
  v3/tuf/{n}.root.json                          the public roots, which name the key that signs the feed
  feed.json                                     generated: the fingerprint of the newest root, or null
```

## Add a package

1. Pack it: `vela package pack` writes `artifacts/{id}.{version}.vpkg`.
2. Copy the file to `registry/packages/{id}/{version}/`. The name, version, summary, license and README come from the archive.
3. Open a pull request. A published version never changes: raise the version for every change.

The checks of the pull request build the feed with your archive, so you need neither the registry tool nor a key. Leave
`registry/v3` and `registry/feed.json` as they are. After a maintainer merges it, the feed is signed, by GitHub or by hand, and
the package is published.

Do not add a package whose name starts with `vela.core.`: see the next section.

An optional `manifest.json` next to the archive hides a version from searches or gives its date:
`{"listed": false, "publishedAt": "2026-12-22T00:00:00Z"}`.

## The modules of the compiler

The compiler contains the modules `vela.core.*`, and nobody installs them. Their pages have the reference of the latest release of
Vela: the workflow *Deploy GitHub Pages* takes it from the folder `packages` of that
[release](https://github.com/stescobedo92/VelaMiniCompiler/releases/latest), so there is nothing to publish here. It runs every
day while GitHub signs the feed; to see a new release at once, press *Run workflow*. The archives up to 0.14.0 stay, because a published version is never
removed, and *Validate package upload* refuses new ones. When a module leaves the compiler, its archives stay as unlisted.

When the latest release cannot be read, or has no `packages` folder, nothing is published and the site stays as it was. Mark a
good release of the compiler as the latest one, and run the workflow again.

To see those pages on your computer, set `VELA_COMPILER` to the folder of the compiler before you run `npm run build:pages`. Do not
commit the `registry/v3/query/packages.json` that this writes.

## Try the feed on your computer

The site shows a package only when `registry/v3` contains it. `scripts/export-registry.mjs` writes that folder with the registry
tool, which you build from the [compiler](https://github.com/stescobedo92/VelaMiniCompiler) with the .NET 10 SDK:

```bash
dotnet publish ../VelaMiniCompiler/src/Vela.Registry.Server -c Release -o ../vela-registry
export VELA_REGISTRY=../vela-registry/vela-registry     # or VELA_REGISTRY_IMAGE, with the name of its container image
npm run registry:export                                 # without a signature; do not commit it
```

`registry:export` also writes what the website shows: `registry/v3/query/packages.json`, with the newest version of each package,
and one file for each package in `registry/v3/query/packages/`, with all its versions and READMEs. Git ignores that folder,
because every build of the site writes it again. `npm run build:pages` also writes one HTML page for each package and version, so
that search engines and chats see its name and summary, and `sitemap.xml`.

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

`vela-registry init-trust --out ../pages-trust` made the keys once, outside the repository. They belong only to this feed, never to
the server:

| File in `pages-trust` | What it does | Where it lives |
| --- | --- | --- |
| `offline/root.key.pem` | Signs the root, once a year | Offline, with a backup. It never goes to GitHub |
| `keys/targets.key.pem` | Signs the list of packages. The signature lasts 90 days | On GitHub (next section), or with the maintainer |
| `keys/{n}.root.json` | Says which key signs the list | Public, in `registry/v3/tuf/` |

### Let GitHub sign it

The workflow *Deploy GitHub Pages* then signs the feed each time it publishes the site, and every day. Nobody has to sign by
hand, and a computer that trusts the feed needs no change. Only the owner of the key does these steps:

1. In *Settings, Environments*, create the environment `feed-signing`. In *Deployment branches and tags*, choose *Selected branches
   and tags* and add only `master`, so that no pull request and no other branch can use the key.
2. In that environment, add the secret `PAGES_TARGETS_KEY` with the content of `pages-trust/keys/targets.key.pem`.
3. In *Settings, Secrets and variables, Actions, Variables*, add the variable `PAGES_SIGNING` with the value `true`.
4. In *Actions, Deploy GitHub Pages*, press *Run workflow* and check that the job *Sign the feed* is green.

From then on, **what is merged into `master` is signed and published**, so protect that branch and review each archive. A pull
request that changes a published archive or a public root fails *Validate package upload*: do not merge it unless you know why.

To stop, delete the variable first, and then sign by hand and commit the result. Until that commit the site is not published again
and keeps its last feed, because the feed of the repository is older and a computer refuses to go back.

If the key leaks, run `vela-registry renew-trust --dir ../pages-trust --new-targets-key`, change the secret and commit
the new root as described below: clients then refuse the old key.

### Sign it by hand

Without the variable, the site has the feed of the repository. After every new package, and before the 90 days end:

```bash
node scripts/export-registry.mjs --keys ../pages-trust/keys     # needs VELA_REGISTRY; see "Try the feed on your computer"
npm run registry:index
```

Commit the result together with the archive. On the third day of each month, *Validate package upload* opens an issue when less
than 35 days are left.

### Renew the root every year

The root expires one year after it was made, also when GitHub signs. Before that date:

```bash
vela-registry renew-trust --dir ../pages-trust
cp ../pages-trust/keys/*.root.json registry/v3/tuf/
```

Keep the old roots, because a computer that trusts one of them follows the next ones to the newest. Put the new fingerprint, which
the command prints, in "Install from it". If you sign by hand, export again too. Then commit everything together.

### What is checked before the site is published

`scripts/check-feed.mjs` checks the signatures as the CLI does, their dates, the hash of each archive, and that the feed can take the
place of the published one. When it fails, the site stays as it was.

A copy of this repository that publishes its own site has no key for this feed. Before the first time that it is published, set
`PAGES_FEED_URL` to the address of its own `registry/v3/`, delete `registry/v3/tuf`, and export the feed without a signature or
with its own keys.

### When the signature is not renewed

On the third day of each month, *Validate package upload* reads the dates of the published feed. When GitHub did not renew the
signature, or when the root has less than 90 days left, it fails and opens an issue in this repository.

GitHub stops the scheduled runs of a repository without activity for 60 days. The same run enables them again each month, which
should avoid it, but GitHub does not promise it. If they stopped, open *Actions, Deploy GitHub Pages*, press *Enable workflow* and
then *Run workflow*, and do the same with *Validate package upload*.

## When the server is ready

See [Move from GitHub Pages to your server](../deploy/GUIDE.md#move-from-github-pages) in the deployment guide.
