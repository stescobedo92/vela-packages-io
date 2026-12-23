// Invented packages for tests. Nothing here is ever part of the site.
const DAY = 86_400_000;
const ago = (days) => new Date(Date.now() - days * DAY).toISOString();

const README = `# acme.math

Vector and matrix math for Vela, with checked overflow and no allocations in the hot path.

![build](https://img.example.test/build.svg)

## Usage

\`\`\`vela
include acme.math as math;

fn main() -> Int {
    let a = math.vec3(1.0, 2.0, 3.0);
    print(math.dot(a, a));
    return 0;
}
\`\`\`

## What is in it

| Function | Result | Notes |
| --- | --- | --- |
| \`vec3\` | \`Vec3\` | Three floats |
| \`dot\` | \`Float\` | Dot product |
| \`normalize\` | \`Vec3\` | Fails on a zero vector |

- [x] Vectors
- [x] 4 × 4 matrices
- [ ] Quaternions

See [the changes](#changes), the [guide](docs/guide.md) or the [project site](https://acme.example.test/math).

> The API may change before 2.0.

## Changes

1. Matrices store their columns first.
2. \`normalize\` reports an error instead of returning NaN.
`;

export const HOSTILE_README = `# Hostile

<script>window.__pwned = 'script'</script>
<img src=x onerror="window.__pwned = 'onerror'">
<img src="https://img.example.test/ok.png" onload="window.__pwned = 'onload'" alt="Allowed picture">
<svg onload="window.__pwned = 'svg'"><script>window.__pwned = 'svg script'</script></svg>
<iframe srcdoc="<script>parent.__pwned = 'iframe'</script>"></iframe>
<form action="/api/v1/auth/logout" method="post"><button>Sign in again</button><input name="password"></form>
<style>body { display: none !important }</style>
<div style="position:fixed;inset:0" class="notice" id="main">Overlay</div>

[Click me](javascript:window.__pwned='link') and [this](data:text/html,<script>window.__pwned='data'</script>)
or a [good link](https://example.test/docs).
`;

const base = {
  authors: ['Acme Tools'],
  owners: ['ana'],
  tags: [],
  license: 'MIT',
  kind: 'source-library',
  targets: [],
  projectUrl: null,
  repositoryUrl: null,
  releaseNotes: null,
  readme: null,
  dependencies: [],
  verified: false,
  hasIcon: false,
};

const pkg = (id, summary, extra, versions) => ({
  ...base,
  id,
  title: null,
  summary,
  description: null,
  ...extra,
  versions: versions.map(([version, days, downloads, more]) => ({
    version,
    publishedAt: ago(days),
    downloads,
    listed: true,
    deprecation: null,
    size: 4_096 + downloads,
    ...more,
  })),
});

export function fullGallery() {
  const list = [
    pkg('acme.math', 'Vector and matrix math with checked overflow', {
      description: 'Vector and matrix math for Vela, with checked overflow and no allocations in the hot path.',
      tags: ['math', 'vectors', 'simd'], targets: ['windows', 'linux', 'macos', 'wasm'], verified: true, readme: README,
      repositoryUrl: 'https://github.com/acme/vela-math', projectUrl: 'https://acme.example.test/math',
      releaseNotes: '- Matrices store their columns first.\n- `normalize` reports an error for a zero vector.',
      dependencies: [{ id: 'acme.core', range: '^1.0.0' }],
    }, [['1.3.0-beta.1', 1, 14], ['1.2.0', 6, 8_120], ['1.1.0', 60, 3_004], ['1.0.0', 180, 1_346, { deprecation: { reason: 'critical-bugs', message: 'Wrong result for negative numbers.', alternateId: null } }], ['0.9.0', 200, 12, { listed: false }]]),
    pkg('acme.core', 'Shared types of the Acme packages', { verified: true, tags: ['core'] }, [['1.4.2', 12, 15_480], ['1.4.1', 40, 9_000]]),
    pkg('tideline.json', 'JSON reader and writer that never copies the input text', { owners: ['tideline'], authors: ['Tideline'], tags: ['json', 'parser', 'serialization'], license: 'Apache-2.0', targets: ['windows', 'linux', 'macos'] }, [['2.0.1', 3, 21_377], ['2.0.0', 30, 4_100]]),
    pkg('tideline.http', 'HTTP/1.1 client with timeouts, retries and connection reuse', { owners: ['tideline'], authors: ['Tideline'], tags: ['http', 'client', 'network'], license: 'Apache-2.0', targets: ['windows', 'linux', 'macos'], dependencies: [{ id: 'tideline.json', range: '^2.0.0' }] }, [['1.8.0', 9, 11_902]]),
    pkg('northlight.log', 'Levelled logging with structured fields and rotating files', { owners: ['northlight'], authors: ['Northlight'], tags: ['logging'], targets: [] }, [['0.7.3', 21, 6_210]]),
    pkg('northlight.log.console-colors-for-terminals-with-limited-palettes', 'Colour themes for northlight.log when the terminal only has sixteen colours, chosen so that every level can also be told apart without colour and in high contrast modes', { owners: ['northlight'], authors: ['Northlight'], tags: ['logging', 'terminal', 'accessibility', 'colors'], license: 'MIT OR Apache-2.0' }, [['0.1.0-preview.20261104.3', 48, 88]]),
    pkg('rosa.yaml', 'YAML 1.2 reader', { owners: ['rosa'], authors: ['Rosa M.'], tags: ['yaml', 'parser'], license: null }, [['0.4.0', 400, 942, { deprecation: { reason: 'legacy', message: 'The reader is part of Vela since 0.7.', alternateId: 'tideline.json' } }]]),
    pkg('harbor.sqlite', 'Typed queries and migrations for SQLite databases', { owners: ['harbor'], authors: ['Harbor'], kind: 'library', tags: ['sqlite', 'database', 'sql'], targets: ['windows', 'linux', 'macos', 'android'] }, [['3.1.0', 2, 9_455]]),
    pkg('harbor.migrate', 'Command that applies database migrations in order', { owners: ['harbor'], authors: ['Harbor'], kind: 'application', tags: ['database', 'cli'], targets: ['windows', 'linux', 'macos'], dependencies: [{ id: 'harbor.sqlite', range: '^3.0.0' }] }, [['1.0.0', 2, 310]]),
    pkg('quill.text', 'Unicode segmentation, width and wrapping for terminals', { owners: ['ana'], tags: ['unicode', 'text'] }, [['0.3.0', 80, 2_015]]),
    pkg('kelp.arguments', 'Command line parser that writes its own help', { owners: ['tideline'], authors: ['Tideline'], tags: ['cli'] }, [['1.1.0', 33, 5_730]]),
    pkg('ziggurat.zip', 'Read and write ZIP archives as streams', { owners: ['rosa'], authors: ['Rosa M.'], tags: ['zip', 'compression'] }, [['1.0.2', 120, 1_377]]),
    pkg('evil.readme', 'Package whose README attacks the page', { owners: ['mallory'], authors: ['Mallory'], readme: HOSTILE_README, projectUrl: 'javascript:alert(1)', repositoryUrl: 'data:text/html,hi' }, [['1.0.0', 700, 1]]),
  ];
  for (let i = 1; i <= 24; i++) {
    list.push(pkg(`sample.part${String(i).padStart(2, '0')}`, `Sample package number ${i}`, { owners: ['sampler'], authors: ['Sampler'], tags: ['sample'] }, [['1.0.0', 300 + i, i]]));
  }
  return list;
}

export function oneGallery() {
  return [pkg('acme.math', 'Vector and matrix math with checked overflow', { tags: ['math'], readme: README }, [['0.1.0', 0, 0]])];
}

export const users = () => [
  { handle: 'ana', displayName: 'Ana Ruiz', email: 'ana@example.test', password: 'correct horse battery', bio: 'Compilers and numerical code.', website: 'https://ana.example.test', isAdmin: false, twoFactorEnabled: false, createdAt: ago(400) },
  { handle: 'root', displayName: null, email: 'root@example.test', password: 'correct horse battery', bio: null, website: null, isAdmin: true, twoFactorEnabled: true, createdAt: ago(500) },
  ...['tideline', 'northlight', 'rosa', 'harbor', 'mallory', 'sampler'].map((handle) => ({ handle, displayName: null, email: `${handle}@example.test`, password: 'correct horse battery', bio: null, website: null, isAdmin: false, twoFactorEnabled: false, createdAt: ago(300) })),
];
