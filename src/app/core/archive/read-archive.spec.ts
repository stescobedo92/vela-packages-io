import { ArchiveError, readArchive } from './read-archive';

const encoder = new TextEncoder();

async function deflate(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** A ZIP file as the CLI writes it. Checksums are zero: the reader leaves them to the registry. */
async function zip(files: Record<string, string>): Promise<Blob> {
  const parts: Uint8Array[] = [];
  const directory: Uint8Array[] = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const [path, plain] = [encoder.encode(name), encoder.encode(text)];
    const data = await deflate(plain);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(8, 8, true);
    local.setUint16(26, path.length, true);
    const entry = new DataView(new ArrayBuffer(46));
    entry.setUint32(0, 0x02014b50, true);
    entry.setUint16(10, 8, true);
    entry.setUint32(20, data.length, true);
    entry.setUint32(24, plain.length, true);
    entry.setUint16(28, path.length, true);
    entry.setUint32(42, offset, true);
    parts.push(new Uint8Array(local.buffer), path, data);
    directory.push(new Uint8Array(entry.buffer), path);
    offset += 30 + path.length + data.length;
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint32(12, directory.reduce((sum, part) => sum + part.length, 0), true);
  end.setUint32(16, offset, true);
  return new Blob([...parts, ...directory, end.buffer] as BlobPart[]);
}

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
