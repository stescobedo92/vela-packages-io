import type { PackageKind } from '../api/models';

/** What an archive says about itself. */
export interface ArchiveSummary {
  readonly id: string;
  readonly version: string;
  readonly kind: PackageKind | string;
  readonly files: readonly string[];
  readonly hasReadme: boolean;
  /** From vela.toml; null when it is not stated. */
  readonly summary: string | null;
  readonly license: string | null;
}

export type ArchiveProblem = 'not-an-archive' | 'no-manifest' | 'bad-manifest';

export class ArchiveError extends Error {
  readonly problem: ArchiveProblem;

  constructor(problem: ArchiveProblem) {
    super(problem);
    this.problem = problem;
  }
}

/** An archive whose files are read when they are asked for. */
export interface OpenArchive {
  readonly files: readonly string[];
  /** `[package]` of vela.toml. */
  readonly project: ReadonlyMap<string, string>;
  readonly manifest: Readonly<Record<string, unknown>>;
  text(name: string): Promise<string | null>;
}

const END = 0x06054b50;
const ENTRY = 0x02014b50;
const LOCAL = 0x04034b50;
const STORED = 0;
const DEFLATED = 8;
/** No manifest is this large; a file that claims to be is not worth unpacking. */
const MAX_TEXT = 4 * 1024 * 1024;

interface Entry {
  readonly method: number;
  readonly size: number;
  readonly offset: number;
}

// scripts/build-registry-index.mjs imports this file into Node, which only removes types: keep to syntax it can erase.
export async function openArchive(file: Blob): Promise<OpenArchive> {
  const entries = await readDirectory(file);
  const text = (name: string) => readText(file, entries.get(name));
  const manifest = await text('vpkg.json');
  if (manifest === null) throw new ArchiveError('no-manifest');
  return {
    files: [...entries.keys()].filter((name) => !name.endsWith('/')),
    project: readPackageTable((await text('vela.toml')) ?? ''),
    manifest: readManifest(manifest),
    text,
  };
}

/** The readme that the project names, or README.md, as it is written in the archive. */
export function readmeOf({ files, project }: OpenArchive): string | null {
  const readme = (project.get('readme') ?? 'README.md').toLowerCase();
  return files.find((name) => name.toLowerCase() === readme) ?? null;
}

/**
 * Reads the manifest of a `.vpkg` in the browser, so that people see what they are about to publish. It is a preview:
 * the registry validates the whole archive when it arrives.
 */
export async function readArchive(file: Blob): Promise<ArchiveSummary> {
  const archive = await openArchive(file);
  const { name, version, kind } = archive.manifest;
  if (typeof name !== 'string' || typeof version !== 'string') throw new ArchiveError('bad-manifest');
  return {
    id: name,
    version,
    kind: typeof kind === 'string' ? kind : 'source-library',
    files: archive.files,
    hasReadme: readmeOf(archive) !== null,
    summary: archive.project.get('summary') ?? archive.project.get('description') ?? null,
    license: archive.project.get('license') ?? null,
  };
}

/** The CLI writes `Name` and other tools write `name`: the registry accepts both, and so does this. */
function readManifest(text: string): Record<string, unknown> {
  try {
    const content: unknown = JSON.parse(text);
    if (typeof content === 'object' && content) {
      return Object.fromEntries(Object.entries(content).map(([key, value]) => [key.toLowerCase(), value]));
    }
  } catch {
    // Not JSON; the answer is the same.
  }
  throw new ArchiveError('bad-manifest');
}

async function readDirectory(file: Blob): Promise<Map<string, Entry>> {
  // The end record is the last thing in the file, before a comment of at most 65,535 bytes.
  const tailStart = Math.max(0, file.size - 65_557);
  const tail = new DataView(await file.slice(tailStart).arrayBuffer());
  let end = tail.byteLength - 22;
  while (end >= 0 && tail.getUint32(end, true) !== END) end--;
  if (end < 0) throw new ArchiveError('not-an-archive');

  const size = tail.getUint32(end + 12, true);
  const start = tail.getUint32(end + 16, true);
  const buffer = await file.slice(start, start + size).arrayBuffer();
  const directory = new DataView(buffer);
  const names = new TextDecoder();
  const entries = new Map<string, Entry>();
  for (let at = 0; at + 46 <= directory.byteLength; ) {
    if (directory.getUint32(at, true) !== ENTRY) throw new ArchiveError('not-an-archive');
    const nameLength = directory.getUint16(at + 28, true);
    const rest = directory.getUint16(at + 30, true) + directory.getUint16(at + 32, true);
    entries.set(names.decode(new Uint8Array(buffer, at + 46, Math.min(nameLength, directory.byteLength - at - 46))), {
      method: directory.getUint16(at + 10, true),
      size: directory.getUint32(at + 20, true),
      offset: directory.getUint32(at + 42, true),
    });
    at += 46 + nameLength + rest;
  }
  return entries;
}

async function readText(file: Blob, entry: Entry | undefined): Promise<string | null> {
  if (!entry) return null;
  const header = new DataView(await file.slice(entry.offset, entry.offset + 30).arrayBuffer());
  if (header.byteLength < 30 || header.getUint32(0, true) !== LOCAL) throw new ArchiveError('not-an-archive');
  const start = entry.offset + 30 + header.getUint16(26, true) + header.getUint16(28, true);
  const data = file.slice(start, start + entry.size);
  if (entry.method !== STORED && entry.method !== DEFLATED) throw new ArchiveError('not-an-archive');

  const stream =
    entry.method === STORED ? data.stream() : data.stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let text = '';
  try {
    for (let read = 0; ; ) {
      const { done, value } = await reader.read();
      if (done) return text + decoder.decode();
      read += value.byteLength;
      if (read > MAX_TEXT) throw new ArchiveError('bad-manifest');
      text += decoder.decode(value, { stream: true });
    }
  } catch (error) {
    await reader.cancel().catch(() => undefined);
    throw error instanceof ArchiveError ? error : new ArchiveError('not-an-archive');
  }
}

/** The plain strings of `[package]`. Enough for a preview; the registry reads the file properly. */
export function readPackageTable(toml: string): Map<string, string> {
  const values = new Map<string, string>();
  let inside = false;
  for (const line of toml.split(/\r?\n/)) {
    const table = /^\s*\[([^\]]+)\]/.exec(line);
    if (table) inside = table[1].trim() === 'package';
    const pair = inside ? /^\s*([\w-]+)\s*=\s*"((?:[^"\\]|\\.)*)"/.exec(line) : null;
    if (pair) values.set(pair[1], pair[2].replace(/\\(["\\])/g, '$1'));
  }
  return values;
}
