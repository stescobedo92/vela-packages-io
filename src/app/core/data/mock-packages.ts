import { GalleryStats, PackageOwner, VelaPackage } from '../models/package.model';

export const OWNERS: PackageOwner[] = [
  {
    id: 'vela-team',
    displayName: 'Vela Team',
    handle: 'vela',
    avatarHue: 168,
    bio: 'Core maintainers of the Vela language, runtime, and first-party adapters.',
    website: 'https://stescobedo92.github.io/VelaMiniCompiler/',
    packagesCount: 8,
    totalDownloads: 4_820_400,
  },
  {
    id: 'native-forge',
    displayName: 'Native Forge',
    handle: 'nativeforge',
    avatarHue: 28,
    bio: 'High-performance native tooling and AOT-friendly utilities for Vela.',
    packagesCount: 4,
    totalDownloads: 912_300,
  },
  {
    id: 'clear-surface',
    displayName: 'Clear Surface',
    handle: 'clearsurface',
    avatarHue: 210,
    bio: 'Desktop UI kits and design systems built on Avalonia for Vela apps.',
    packagesCount: 3,
    totalDownloads: 640_120,
  },
  {
    id: 'signal-labs',
    displayName: 'Signal Labs',
    handle: 'signallabs',
    avatarHue: 320,
    bio: 'Networking, GraphQL, and gRPC adapters for service-oriented Vela apps.',
    packagesCount: 5,
    totalDownloads: 1_104_880,
  },
];

const day = (offset: number) => {
  const d = new Date('2026-07-19T12:00:00Z');
  d.setDate(d.getDate() - offset);
  return d.toISOString();
};

export const PACKAGES: VelaPackage[] = [
  {
    id: 'vela.core.console',
    title: 'Vela.Core.Console',
    description:
      'First-party console I/O for Vela. Write lines, read input, and format output with source-aware runtime errors.',
    summary: 'Console I/O for Vela programs',
    iconGlyph: '⌘',
    iconHue: 168,
    authors: ['Vela Team'],
    owners: ['vela-team'],
    tags: ['core', 'console', 'io', 'official'],
    license: 'MIT',
    projectUrl: 'https://stescobedo92.github.io/VelaMiniCompiler/',
    repositoryUrl: 'https://github.com/stescobedo92/VelaMiniCompiler',
    packageType: 'library',
    targets: ['native-aot', 'windows', 'linux', 'macos'],
    totalDownloads: 1_842_110,
    listed: true,
    verified: true,
    createdAt: day(420),
    updatedAt: day(2),
    versions: [
      { version: '0.3.0', publishedAt: day(2), downloads: 120_400, prerelease: false, listed: true, releaseNotes: 'Vela 0.3 alignment, richer formatting helpers.' },
      { version: '0.2.1', publishedAt: day(60), downloads: 540_200, prerelease: false, listed: true },
      { version: '0.2.0', publishedAt: day(120), downloads: 680_100, prerelease: false, listed: true },
      { version: '0.3.0-rc.1', publishedAt: day(12), downloads: 18_200, prerelease: true, listed: true },
    ],
    dependencies: [],
    readme: `# Vela.Core.Console

Write to the terminal with a clear surface.

\`\`\`vela
include vela.core.console as console;

fn main() -> Void {
    console.write_line("Hello from Vela 0.3");
}
\`\`\`

## Features
- Line and raw writes
- Checked formatting helpers
- Source-aware runtime errors
`,
  },
  {
    id: 'vela.gui.avalonia',
    title: 'Vela.Gui.Avalonia',
    description:
      'Avalonia-backed desktop GUI for Vela: forms, lists, menus, callbacks, and rich controls — isolated from the core runtime until you opt in.',
    summary: 'Cross-platform desktop GUI adapter',
    iconGlyph: '▣',
    iconHue: 210,
    authors: ['Vela Team', 'Clear Surface'],
    owners: ['vela-team', 'clear-surface'],
    tags: ['gui', 'avalonia', 'desktop', 'adapter'],
    license: 'MIT',
    projectUrl: 'https://stescobedo92.github.io/VelaMiniCompiler/',
    repositoryUrl: 'https://github.com/stescobedo92/VelaMiniCompiler',
    packageType: 'adapter',
    targets: ['native-aot', 'windows', 'linux', 'macos'],
    totalDownloads: 968_420,
    listed: true,
    verified: true,
    createdAt: day(200),
    updatedAt: day(5),
    versions: [
      { version: '0.3.0', publishedAt: day(5), downloads: 88_100, prerelease: false, listed: true, releaseNotes: 'Menus, list virtualization, and rich controls.' },
      { version: '0.2.0', publishedAt: day(90), downloads: 420_300, prerelease: false, listed: true },
      { version: '0.3.0-beta.2', publishedAt: day(20), downloads: 12_400, prerelease: true, listed: true },
    ],
    dependencies: [{ id: 'vela.core.runtime', versionRange: '>=0.3.0' }],
    readme: `# Vela.Gui.Avalonia

Build native desktop tools with Avalonia-backed forms.

\`\`\`vela
include vela.gui.avalonia as ui;

fn main() -> Void {
    ui.run_app("My Tool", () => {
        ui.label("Ready");
    });
}
\`\`\`
`,
  },
  {
    id: 'vela.http.kestrel',
    title: 'Vela.Http.Kestrel',
    description:
      'Host JSON REST APIs on Kestrel with typed Vela handlers. Bring HTTP into your Native AOT apps without dragging unused adapters into the core.',
    summary: 'REST hosting on Kestrel',
    iconGlyph: '⇄',
    iconHue: 320,
    authors: ['Vela Team', 'Signal Labs'],
    owners: ['vela-team', 'signal-labs'],
    tags: ['http', 'rest', 'kestrel', 'api'],
    license: 'MIT',
    packageType: 'adapter',
    targets: ['native-aot', 'windows', 'linux', 'macos'],
    totalDownloads: 754_880,
    listed: true,
    verified: true,
    createdAt: day(180),
    updatedAt: day(3),
    versions: [
      { version: '0.3.0', publishedAt: day(3), downloads: 64_200, prerelease: false, listed: true },
      { version: '0.2.4', publishedAt: day(45), downloads: 310_000, prerelease: false, listed: true },
    ],
    dependencies: [
      { id: 'vela.core.runtime', versionRange: '>=0.3.0' },
      { id: 'vela.json', versionRange: '>=0.2.0' },
    ],
    readme: `# Vela.Http.Kestrel

Typed REST handlers for Vela services.
`,
  },
  {
    id: 'vela.graphql',
    title: 'Vela.GraphQL',
    description:
      'GraphQL adapter for Vela: define schemas, map resolvers by name, and serve typed queries alongside your REST and gRPC surfaces.',
    summary: 'GraphQL adapter for Vela services',
    iconGlyph: '◈',
    iconHue: 280,
    authors: ['Signal Labs'],
    owners: ['signal-labs'],
    tags: ['graphql', 'api', 'adapter'],
    license: 'Apache-2.0',
    packageType: 'adapter',
    targets: ['native-aot', 'linux', 'windows'],
    totalDownloads: 312_440,
    listed: true,
    verified: false,
    createdAt: day(100),
    updatedAt: day(8),
    versions: [
      { version: '0.1.2', publishedAt: day(8), downloads: 42_100, prerelease: false, listed: true },
      { version: '0.1.0', publishedAt: day(40), downloads: 180_200, prerelease: false, listed: true },
    ],
    dependencies: [{ id: 'vela.http.kestrel', versionRange: '>=0.3.0' }],
    readme: `# Vela.GraphQL\n\nServe GraphQL from Vela with typed resolvers.`,
  },
  {
    id: 'vela.grpc',
    title: 'Vela.gRPC',
    description:
      'Map unary gRPC methods by name and call them from Vela. Adapter isolation keeps the core runtime lean until you need RPC.',
    summary: 'Unary gRPC adapter',
    iconGlyph: '⚡',
    iconHue: 45,
    authors: ['Vela Team', 'Signal Labs'],
    owners: ['vela-team', 'signal-labs'],
    tags: ['grpc', 'rpc', 'adapter', 'network'],
    license: 'MIT',
    packageType: 'adapter',
    targets: ['native-aot', 'windows', 'linux', 'macos'],
    totalDownloads: 428_900,
    listed: true,
    verified: true,
    createdAt: day(160),
    updatedAt: day(6),
    versions: [
      { version: '0.3.0', publishedAt: day(6), downloads: 51_300, prerelease: false, listed: true },
      { version: '0.2.0', publishedAt: day(70), downloads: 220_100, prerelease: false, listed: true },
    ],
    dependencies: [{ id: 'vela.core.runtime', versionRange: '>=0.3.0' }],
    readme: `# Vela.gRPC\n\nUnary gRPC for Native AOT Vela services.`,
  },
  {
    id: 'vela.json',
    title: 'Vela.Json',
    description:
      'Fast, trim-friendly JSON encode/decode for Vela. Designed for AOT and explicit module boundaries.',
    summary: 'JSON encode & decode',
    iconGlyph: '{ }',
    iconHue: 190,
    authors: ['Native Forge'],
    owners: ['native-forge'],
    tags: ['json', 'serialization', 'aot'],
    license: 'MIT',
    packageType: 'library',
    targets: ['native-aot', 'windows', 'linux', 'macos', 'wasm'],
    totalDownloads: 1_205_600,
    listed: true,
    verified: true,
    createdAt: day(300),
    updatedAt: day(4),
    versions: [
      { version: '0.2.3', publishedAt: day(4), downloads: 95_400, prerelease: false, listed: true },
      { version: '0.2.0', publishedAt: day(80), downloads: 510_000, prerelease: false, listed: true },
    ],
    dependencies: [],
    readme: `# Vela.Json\n\nTrim-friendly JSON for Native AOT.`,
  },
  {
    id: 'vela.core.runtime',
    title: 'Vela.Core.Runtime',
    description:
      'Compact, trimmable Vela runtime with checked overflow, indexes, null access, casts, and boxing. The foundation every package builds on.',
    summary: 'Core Vela runtime',
    iconGlyph: '◆',
    iconHue: 168,
    authors: ['Vela Team'],
    owners: ['vela-team'],
    tags: ['core', 'runtime', 'aot', 'official'],
    license: 'MIT',
    packageType: 'library',
    targets: ['native-aot', 'windows', 'linux', 'macos', 'wasm'],
    totalDownloads: 2_104_500,
    listed: true,
    verified: true,
    createdAt: day(500),
    updatedAt: day(1),
    versions: [
      { version: '0.3.0', publishedAt: day(1), downloads: 140_200, prerelease: false, listed: true, releaseNotes: 'Checked arithmetic refinements, smaller trim surface.' },
      { version: '0.2.8', publishedAt: day(50), downloads: 800_000, prerelease: false, listed: true },
    ],
    dependencies: [],
    readme: `# Vela.Core.Runtime\n\nThe compact runtime behind Native AOT Vela apps.`,
  },
  {
    id: 'vela.cli.scaffold',
    title: 'Vela.Cli.Scaffold',
    description:
      'Scaffold Vela projects, adapters, and package manifests from the command line. Opinionated templates for libraries, GUI tools, and services.',
    summary: 'Project scaffolding CLI',
    iconGlyph: '⚒',
    iconHue: 28,
    authors: ['Native Forge'],
    owners: ['native-forge'],
    tags: ['cli', 'scaffold', 'tool', 'templates'],
    license: 'MIT',
    packageType: 'tool',
    targets: ['windows', 'linux', 'macos'],
    totalDownloads: 186_220,
    listed: true,
    verified: false,
    createdAt: day(90),
    updatedAt: day(10),
    versions: [
      { version: '0.4.1', publishedAt: day(10), downloads: 22_400, prerelease: false, listed: true },
      { version: '0.4.0', publishedAt: day(25), downloads: 60_100, prerelease: false, listed: true },
    ],
    dependencies: [{ id: 'vela.core.console', versionRange: '>=0.3.0' }],
    readme: `# Vela.Cli.Scaffold\n\n\`vela scaffold lib my-package\``,
  },
  {
    id: 'vela.ui.tokens',
    title: 'Vela.Ui.Tokens',
    description:
      'Design tokens and theme primitives for Clear Surface / Avalonia Vela apps. Spacing, type ramps, and semantic color roles.',
    summary: 'UI design tokens',
    iconGlyph: '◎',
    iconHue: 200,
    authors: ['Clear Surface'],
    owners: ['clear-surface'],
    tags: ['ui', 'design', 'tokens', 'theme'],
    license: 'MIT',
    packageType: 'library',
    targets: ['native-aot', 'windows', 'linux', 'macos'],
    totalDownloads: 241_880,
    listed: true,
    verified: false,
    createdAt: day(110),
    updatedAt: day(14),
    versions: [
      { version: '1.1.0', publishedAt: day(14), downloads: 31_200, prerelease: false, listed: true },
      { version: '1.0.0', publishedAt: day(55), downloads: 120_000, prerelease: false, listed: true },
    ],
    dependencies: [{ id: 'vela.gui.avalonia', versionRange: '>=0.3.0' }],
    readme: `# Vela.Ui.Tokens\n\nSemantic tokens for Vela desktop UIs.`,
  },
  {
    id: 'vela.template.service',
    title: 'Vela.Template.Service',
    description:
      'Starter template for a Vela microservice with REST + optional gRPC, structured logging, and Native AOT publish profile.',
    summary: 'Microservice project template',
    iconGlyph: '▤',
    iconHue: 145,
    authors: ['Signal Labs'],
    owners: ['signal-labs'],
    tags: ['template', 'service', 'rest', 'grpc'],
    license: 'MIT',
    packageType: 'template',
    targets: ['native-aot', 'linux'],
    totalDownloads: 98_450,
    listed: true,
    verified: false,
    createdAt: day(70),
    updatedAt: day(18),
    versions: [
      { version: '0.2.0', publishedAt: day(18), downloads: 18_900, prerelease: false, listed: true },
      { version: '0.1.0', publishedAt: day(50), downloads: 52_000, prerelease: false, listed: true },
    ],
    dependencies: [],
    readme: `# Vela.Template.Service\n\n\`vela new service my-api --template vela.template.service\``,
  },
  {
    id: 'vela.checked.math',
    title: 'Vela.Checked.Math',
    description:
      'Extended checked arithmetic helpers and numeric algorithms that respect Vela’s overflow and bounds guarantees.',
    summary: 'Checked math utilities',
    iconGlyph: '∑',
    iconHue: 12,
    authors: ['Native Forge'],
    owners: ['native-forge'],
    tags: ['math', 'checked', 'numerics'],
    license: 'MIT',
    packageType: 'library',
    targets: ['native-aot', 'windows', 'linux', 'macos', 'wasm'],
    totalDownloads: 156_780,
    listed: true,
    verified: false,
    createdAt: day(130),
    updatedAt: day(22),
    versions: [
      { version: '0.1.4', publishedAt: day(22), downloads: 14_200, prerelease: false, listed: true },
    ],
    dependencies: [{ id: 'vela.core.runtime', versionRange: '>=0.2.0' }],
    readme: `# Vela.Checked.Math\n\nNumerics that fail loud when they should.`,
  },
  {
    id: 'vela.symbols.icons',
    title: 'Vela.Symbols.Icons',
    description:
      'Curated icon symbol pack for Vela package manifests and CLI tooling. Use as package icons or in-app glyph sets.',
    summary: 'Icon symbol pack',
    iconGlyph: '✦',
    iconHue: 55,
    authors: ['Clear Surface'],
    owners: ['clear-surface'],
    tags: ['icons', 'symbols', 'assets'],
    license: 'CC-BY-4.0',
    packageType: 'symbol',
    targets: ['windows', 'linux', 'macos', 'wasm'],
    totalDownloads: 72_310,
    listed: true,
    verified: false,
    createdAt: day(40),
    updatedAt: day(15),
    versions: [
      { version: '0.9.0', publishedAt: day(15), downloads: 22_100, prerelease: false, listed: true },
      { version: '0.9.0-rc.1', publishedAt: day(28), downloads: 4_200, prerelease: true, listed: true },
    ],
    dependencies: [],
    readme: `# Vela.Symbols.Icons\n\nGlyphs for Vela package surfaces.`,
  },
];

export const GALLERY_STATS: GalleryStats = {
  packages: PACKAGES.length + 1284,
  downloads: PACKAGES.reduce((sum, p) => sum + p.totalDownloads, 0) + 8_420_000,
  authors: OWNERS.length + 312,
  versions: PACKAGES.reduce((sum, p) => sum + p.versions.length, 0) + 4200,
  lastDayDownloads: 184_220,
};
