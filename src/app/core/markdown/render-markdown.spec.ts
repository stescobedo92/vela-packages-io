import { renderMarkdown } from './render-markdown';

/** Every one of these comes from a publisher that nobody checked. None may leave a way to run code or imitate the site. */
const HOSTILE: Readonly<Record<string, string>> = {
  'script element': '<script>alert(1)</script>',
  'script split by case': '<ScRiPt>alert(1)</sCrIpT>',
  'nested script': '<scr<script>ipt>alert(1)</scr</script>ipt>',
  'inline handler': '<img src="https://example.test/a.png" onerror="alert(1)">',
  'handler without quotes': '<a href=https://example.test onmouseover=alert(1)>x</a>',
  'handler after a slash': '<details/open/ontoggle=alert(1)>x</details>',
  'javascript link': '[x](javascript:alert(1))',
  'javascript link with capitals': '[x](JaVaScRiPt:alert(1))',
  'javascript link with entities': '[x](&#106;avascript:alert(1))',
  'javascript link with a tab': '<a href="java&#9;script:alert(1)">x</a>',
  'javascript link with a leading control character': '<a href="&#1;javascript:alert(1)">x</a>',
  'javascript autolink': '<javascript:alert(1)>',
  'javascript reference': '[x][1]\n\n[1]: javascript:alert(1)',
  'vbscript link': '[x](vbscript:msgbox(1))',
  'data link': '[x](data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==)',
  'data image': '![x](data:image/svg+xml;base64,PHN2Zy8+)',
  'blob link': '[x](blob:https://example.test/1)',
  'file link': '[x](file:///etc/passwd)',
  svg: '<svg onload="alert(1)"><a xlink:href="javascript:alert(1)"><text>x</text></a></svg>',
  mathml: '<math><mtext><table><mglyph><style><!--</style><img title="--&gt;&lt;img src=1 onerror=alert(1)&gt;">',
  iframe: '<iframe src="https://example.test" srcdoc="<script>alert(1)</script>"></iframe>',
  object: '<object data="https://example.test/x.swf"></object><embed src="https://example.test/x.swf">',
  form: '<form action="https://example.test"><input name="password"><button>Sign in</button></form>',
  style: '<style>body{display:none}</style><p style="position:fixed;inset:0">x</p>',
  base: '<base href="https://example.test/">',
  meta: '<meta http-equiv="refresh" content="0;url=https://example.test">',
  link: '<link rel="stylesheet" href="https://example.test/x.css">',
  template: '<template><script>alert(1)</script></template>',
  noscript: '<noscript><p title="</noscript><img src=x onerror=alert(1)>">',
  'fence that closes early': '```html"><img src=x onerror=alert(1)>\nx\n```',
  'alt text': '![x" onerror="alert(1)](https://example.test/a.png)',
  'link title': '[x](https://example.test "x\\" onclick=\\"alert(1)")',
  'DOM clobbering': '<a id="config" name="location" href="https://example.test">x</a><img name="cookie" src="https://example.test/a.png">',
};

const ALLOWED_ATTRIBUTES = new Set([
  'href', 'src', 'alt', 'title', 'align', 'width', 'height', 'start', 'colspan', 'rowspan', 'open',
  // Added by the renderer itself.
  'id', 'rel', 'loading', 'decoding', 'referrerpolicy', 'class', 'tabindex',
]);

function render(source: string, repositoryUrl?: string): HTMLElement {
  const host = document.createElement('div');
  host.append(renderMarkdown(source, { repositoryUrl }));
  return host;
}

describe('renderMarkdown with hostile input', () => {
  for (const [name, source] of Object.entries(HOSTILE)) {
    it(`leaves nothing dangerous: ${name}`, () => {
      const host = render(source);
      const forbidden =
        'script, style, iframe, object, embed, svg, math, form, input, button, base, meta, link, template, noscript, [style], [name], [srcdoc]';
      expect(host.querySelector(forbidden)).toBeNull();
      for (const element of host.querySelectorAll('*')) {
        for (const { name: attribute, value } of element.attributes) {
          expect(ALLOWED_ATTRIBUTES.has(attribute)).withContext(`${attribute}="${value}"`).toBeTrue();
        }
        if (element.id) expect(element.id).toMatch(/^readme-/);
      }
      for (const link of host.querySelectorAll('a')) expect(link.href).toMatch(/^(https?:|mailto:)/);
      for (const image of host.querySelectorAll('img')) expect(image.src).toMatch(/^https:/);
    });
  }

  it('does not run code while it parses', async () => {
    const spy = jasmine.createSpy('alert');
    const original = window.alert;
    window.alert = spy;
    const host = document.body.appendChild(document.createElement('div'));
    try {
      host.append(...Object.values(HOSTILE).map((source) => renderMarkdown(source)));
      await new Promise((done) => setTimeout(done, 100));
      expect(spy).not.toHaveBeenCalled();
    } finally {
      host.remove();
      window.alert = original;
    }
  });

  it('survives very long and very nested documents', () => {
    const start = performance.now();
    expect(render('x'.repeat(2_000_000)).textContent?.length).toBeLessThan(600_000);
    expect(render('> '.repeat(20_000) + 'end').textContent).toContain('end');
    render('['.repeat(5000));
    render('*a '.repeat(5000));
    expect(performance.now() - start).toBeLessThan(10_000);
  });
});

describe('renderMarkdown', () => {
  it('marks external links', () => {
    const link = render('[site](https://example.test/a)').querySelector('a');
    expect(link?.href).toBe('https://example.test/a');
    expect(link?.rel).toBe('nofollow noopener noreferrer');
  });

  it('keeps https images only, without telling them where the reader is', () => {
    const host = render('![logo](https://example.test/a.png) ![old](http://example.test/b.png)');
    const images = host.querySelectorAll('img');
    expect(images.length).toBe(1);
    expect(images[0].referrerPolicy).toBe('no-referrer');
    expect(images[0].loading).toBe('lazy');
    expect(host.textContent).toContain('old');
  });

  it('resolves relative links inside the GitHub repository and nowhere else', () => {
    const repository = 'https://github.com/acme/math.git';
    expect(render('[c](docs/a.md)', repository).querySelector('a')?.href).toBe('https://github.com/acme/math/blob/HEAD/docs/a.md');
    expect(render('![i](img/a.png)', repository).querySelector('img')?.src).toBe('https://github.com/acme/math/raw/HEAD/img/a.png');
    expect(render('[c](../../../settings)', repository).querySelector('a')).toBeNull();
    expect(render('[c](//example.test/a)', repository).querySelector('a')).toBeNull();
    expect(render('[c](/login)', repository).querySelector('a')).toBeNull();
    expect(render('[c](docs/a.md)', 'https://example.test/acme').querySelector('a')).toBeNull();
    expect(render('[c](docs/a.md)').querySelector('a')).toBeNull();
  });

  it('starts the outline below the title of the page and links to its own headings', () => {
    const host = render('# Usage\n\n## Usage\n\n[go](#usage)');
    expect(host.querySelector('h1')).toBeNull();
    expect(host.querySelector('h2')?.id).toBe('readme-usage');
    expect(host.querySelector('h3')?.id).toBe('readme-usage-1');
    expect(host.querySelector('a')?.getAttribute('href')).toBe('#readme-usage');
  });

  it('renders tables, code and task lists', () => {
    const host = render('| a | b |\n|---|---|\n| 1 | 2 |\n\n```vela\nlet a = 1 < 2;\n```\n\n- [x] done\n- [ ] open');
    expect(host.querySelectorAll('td').length).toBe(2);
    expect(host.querySelector('pre code')?.textContent).toContain('1 < 2');
    expect(host.textContent).toContain('☑ done');
    expect(host.textContent).toContain('☐ open');
  });
});
