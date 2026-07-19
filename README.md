# Vela Packages

A modern package gallery for the [Vela](https://stescobedo92.github.io/VelaMiniCompiler/) programming language — inspired by [nuget.org](https://www.nuget.org/), built with Angular and deployed to **GitHub Pages**.

**Live site:** https://stescobedo92.github.io/vela-packages-io/

**Package feed:** https://stescobedo92.github.io/vela-packages-io/registry/v3/index.json

## Features

- Home hero with brand-first search and gallery stats
- Package browse with filters (type, targets, prerelease, sort)
- Advanced search syntax: `tag:`, `author:`, `id:`
- Package detail pages (README, versions, dependencies, targets)
- Upload / publish guidance
- Static registry under `registry/` (uploads redeploy with the site)
- Light / dark theme
- Responsive layout for mobile, tablet, and desktop

## Develop

```bash
npm install
npm start
```

Open `http://localhost:4200/`.

```bash
npm run build          # local production build
npm run build:pages    # production build + registry + GitHub Pages extras
npm run registry:index # regenerate registry/v3/query/packages.json
```

## GitHub Pages deploy

On every push to `master` / `main`, [.github/workflows/deploy-github-pages.yml](.github/workflows/deploy-github-pages.yml):

1. Installs dependencies
2. Builds the static package feed from `registry/packages/`
3. Builds the Angular app with `--base-href /vela-packages-io/`
4. Adds SPA `404.html`, `.nojekyll`, and the `registry/` tree
5. Deploys with official `actions/deploy-pages`

### One-time GitHub settings

1. Repo → **Settings** → **Pages**
2. **Source:** GitHub Actions
3. Ensure Actions are allowed for the repository

You can also trigger **Deploy GitHub Pages** manually from the Actions tab.

## Publishing packages

GitHub Pages is static hosting, so package binaries live in git and ship with the site:

```
registry/packages/{id}/{version}/
  manifest.json
  {id}.{version}.vpkg
```

1. Add the folder + files
2. Open a PR or push to `master`
3. **Validate package upload** checks manifests/artifacts
4. **Deploy GitHub Pages** republishes the gallery and feed

See [registry/README.md](registry/README.md).

## Project layout

```
.github/workflows/   deploy + package validation
registry/            static package feed & uploads
scripts/             feed index + Pages prepare
src/app/
  core/              models, mock data, services
  layout/            site header & footer
  shared/            package card, icons, pipes
  features/          home, packages, detail, publish, stats, docs, profile
```
