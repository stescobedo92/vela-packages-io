# Vela Packages

The package gallery of the [Vela](https://stescobedo92.github.io/VelaMiniCompiler/) programming language: search packages, read
about them, publish your own and manage them. It is an Angular application in front of the registry server of the
[compiler repository](https://github.com/stescobedo92/VelaMiniCompiler).

There are two ways to run it from the same code:

| | Server | GitHub Pages |
| --- | --- | --- |
| Address | your own domain | <https://stescobedo92.github.io/vela-packages-io/> |
| Packages from | the registry server (`/api`, `/v3`) | files in [`registry/`](registry/README.md) |
| Accounts, uploads, statistics | yes | no; packages arrive by pull request |
| How | [deploy/GUIDE.md](deploy/GUIDE.md) ([español](deploy/GUIA.md)) | the workflow *Deploy GitHub Pages* |

`config.json` selects the feed. The server's build does not contain the code of the other one.

## Try the whole site on your computer

You need Docker, Node.js 22.18 or later, and the compiler repository next to this one (or its path in `VELA_COMPILER_PATH`).

```bash
npm run stack          # builds, starts http://localhost:8080 and prints the administrator's password
npm run stack:down     # stops it and keeps the data
npm run stack:reset    # stops it and deletes the data
```

## Develop

```bash
npm ci
npm start              # http://localhost:4200, with /api and /v3 from a registry at http://localhost:5080
```

Without a registry, `npm run build:vps && npm run mock` serves the site at <http://localhost:4310> with invented packages. The mock
follows the same API and exists only for tests.

```bash
npm test -- --watch=false --browsers=ChromeHeadless    # unit tests
npx playwright install chromium                        # once
npm run build:vps && npm run test:e2e                  # browser tests against the mock, with the real security policy
npm run test:scripts                                   # the scripts that write the feed and the GitHub Pages site
npm run build:pages && npm run test:pages              # the GitHub Pages site, and browser tests of it
VELA_CLI=/path/to/vela npm run test:stack              # the complete flow: containers, browser and the real CLI
node deploy/e2e/operations.mjs                         # rehearses the server guide: HTTPS, backup, restore, update
```

## Project layout

```
src/app/core/      API clients (server and static feed), session, search state, Markdown, archives
src/app/shared/    components used by several pages
src/app/pages/     one component for each page
e2e/               browser tests and the mock registry
e2e-pages/         browser tests of the GitHub Pages site
registry/          the read-only feed of GitHub Pages
deploy/            containers, Caddy, server scripts, guides and the complete test
```

READMEs of packages are written by strangers. `src/app/core/markdown` turns them into safe elements, and the web server sends a
Content-Security-Policy that blocks scripts, styles and frames which are not part of the site. Keep both.

Interface texts are in English and marked for translation (`i18n` attributes and `$localize`); `npx ng extract-i18n` collects them.
