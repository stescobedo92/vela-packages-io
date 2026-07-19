# Vela package registry

Static package feed served alongside the GitHub Pages gallery.

## Layout

```
registry/
  v3/
    index.json              # Feed entrypoint (NuGet-style v3)
    query/packages.json     # Generated package index (do not edit by hand)
  packages/
    {package-id}/
      {version}/
        {package-id}.{version}.vpkg
        manifest.json
```

## Publish a package

1. Place the artifact under `registry/packages/<id>/<version>/`.
2. Add a `manifest.json` next to it (see example below).
3. Push to `master` **or** run the **Publish package feed** workflow.
4. The **Deploy GitHub Pages** workflow rebuilds the gallery and publishes the feed.

### Example `manifest.json`

```json
{
  "id": "vela.sample.lib",
  "version": "1.0.0",
  "title": "Vela.Sample.Lib",
  "description": "Sample library published to the gallery.",
  "authors": ["Your Name"],
  "license": "MIT",
  "packageType": "library",
  "targets": ["native-aot", "windows", "linux", "macos"],
  "tags": ["sample"],
  "listed": true
}
```

### CLI (future)

```bash
vela package login --source https://stescobedo92.github.io/vela-packages-io/registry/v3/index.json
vela push ./artifacts/MyLib.1.0.0.vpkg
```

> GitHub Pages is static hosting. Uploads today are via git/PR into `registry/packages/`. A future API can accept pushes and open PRs automatically.
