import { ArchiveError, readArchive } from './read-archive';
import { zip } from './zip.testing';

const problemOf = async (file: Blob) =>
  readArchive(file).then(
    () => 'none',
    (error: unknown) => (error instanceof ArchiveError ? error.problem : `unexpected: ${error}`),
  );

describe('readArchive', () => {
  const project = '[package]\nname = "acme.math"\nsummary = "Say \\"hi\\""\nlicense = "MIT"\n\n[dependencies]\nsummary = "no"\n';

  it('describes an archive of the CLI, which writes names with capitals', async () => {
    const manifest = '{\r\n  "FormatVersion": 1, "Name": "acme.math", "Version": "1.0.0", "Kind": "library" }';
    const archive = await readArchive(await zip({ 'vela.toml': project, 'src/lib.vela': '', 'readme.md': '# x', 'vpkg.json': manifest }));
    expect(archive).toEqual({
      id: 'acme.math',
      version: '1.0.0',
      kind: 'library',
      files: ['vela.toml', 'src/lib.vela', 'readme.md', 'vpkg.json'],
      hasReadme: true,
      summary: 'Say "hi"',
      license: 'MIT',
    });
  });

  it('says what is missing', async () => {
    const archive = await readArchive(await zip({ 'vpkg.json': '{"name":"a","version":"1.0.0"}' }));
    expect(archive.kind).toBe('source-library');
    expect([archive.hasReadme, archive.summary, archive.license]).toEqual([false, null, null]);
  });

  it('explains files that are not packages', async () => {
    expect(await problemOf(new Blob([]))).toBe('not-an-archive');
    expect(await problemOf(new Blob(['id=vela.sample.hello']))).toBe('not-an-archive');
    expect(await problemOf(await zip({ 'a.txt': 'x' }))).toBe('no-manifest');
    expect(await problemOf(await zip({ 'vpkg.json': 'x' }))).toBe('bad-manifest');
    expect(await problemOf(await zip({ 'vpkg.json': '{"name":1,"version":"1.0.0"}' }))).toBe('bad-manifest');
    expect(await problemOf((await zip({ 'vpkg.json': '{}' })).slice(20))).toBe('not-an-archive');
  });

  it('stops at a manifest that expands without end', async () => {
    expect(await problemOf(await zip({ 'vpkg.json': ' '.repeat(8 * 1024 * 1024) }))).toBe('bad-manifest');
  });
});
