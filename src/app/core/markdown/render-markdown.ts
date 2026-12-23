import DOMPurify, { type Config } from 'dompurify';
import { Marked } from 'marked';

/** Longer documents are cut: a README this large is an attack or a mistake. */
export const MAX_MARKDOWN_LENGTH = 512 * 1024;

export interface MarkdownOptions {
  /** Repository of the package. Relative links and images are resolved against it when it is on GitHub. */
  readonly repositoryUrl?: string | null;
  /** Prefix of the ids given to headings, so a README cannot reuse an id of the page. */
  readonly idPrefix?: string;
}

const PURIFY: Config = {
  // Only what Markdown produces, plus the few HTML tags READMEs commonly use. No forms, media, SVG or styles.
  ALLOWED_TAGS: [
    'a', 'b', 'blockquote', 'br', 'code', 'dd', 'del', 'details', 'div', 'dl', 'dt', 'em', 'h1', 'h2', 'h3', 'h4',
    'h5', 'h6', 'hr', 'i', 'img', 'ins', 'kbd', 'li', 'ol', 'p', 'picture', 'pre', 'q', 's', 'samp', 'span', 'strong',
    'sub', 'summary', 'sup', 'table', 'tbody', 'td', 'tfoot', 'th', 'thead', 'tr', 'ul', 'var',
  ],
  // `class`, `id` and `style` are left out on purpose: with them a README could imitate or cover parts of the site.
  ALLOWED_ATTR: ['href', 'src', 'alt', 'title', 'align', 'width', 'height', 'start', 'colspan', 'rowspan', 'open'],
  ALLOW_ARIA_ATTR: false,
  ALLOW_DATA_ATTR: false,
  RETURN_DOM_FRAGMENT: true,
};

const markdown = new Marked({
  gfm: true,
  async: false,
  renderer: {
    // Form controls are not allowed in the output, so task lists use characters.
    checkbox: ({ checked }) => (checked ? '☑ ' : '☐ '),
  },
});

/**
 * Turns Markdown written by a package publisher into DOM nodes that are safe to insert in the page.
 *
 * The text is hostile until proven otherwise. DOMPurify removes everything outside a short allow list, and then each
 * link and image is checked again here with the URL parser. The result is nodes, not a string, so the browser never
 * parses it a second time.
 */
export function renderMarkdown(source: string, options: MarkdownOptions = {}): DocumentFragment {
  const text = source.slice(0, MAX_MARKDOWN_LENGTH);
  let html: string;
  try {
    html = markdown.parse(text) as string;
  } catch {
    // Thousands of nested quotes or lists exhaust the parser's stack. The reader still gets the text.
    return plainText(text);
  }
  const fragment = DOMPurify.sanitize(html, PURIFY) as unknown as DocumentFragment;
  const prefix = options.idPrefix ?? 'readme-';
  const repository = githubRepository(options.repositoryUrl);

  prepareHeadings(fragment, prefix);
  fragment.querySelectorAll('a').forEach((link) => prepareLink(link, prefix, repository));
  fragment.querySelectorAll('img').forEach((image) => prepareImage(image, repository));
  fragment.querySelectorAll('table, pre').forEach(makeScrollable);
  return fragment;
}

function plainText(text: string): DocumentFragment {
  const fragment = document.createDocumentFragment();
  const block = fragment.appendChild(document.createElement('pre'));
  block.textContent = text;
  makeScrollable(block);
  return fragment;
}

function prepareHeadings(fragment: DocumentFragment, prefix: string): void {
  const used = new Map<string, number>();
  fragment.querySelectorAll('h1, h2, h3, h4, h5, h6').forEach((heading) => {
    // The page already has its h1, so the document's outline starts one level below.
    const level = Math.min(6, Number(heading.tagName[1]) + 1);
    const replacement = heading.ownerDocument.createElement(`h${level}`);
    replacement.append(...heading.childNodes);

    const slug = slugify(replacement.textContent ?? '');
    if (slug) {
      const count = used.get(slug) ?? 0;
      used.set(slug, count + 1);
      replacement.id = `${prefix}${slug}${count ? `-${count}` : ''}`;
    }
    heading.replaceWith(replacement);
  });
}

/** Same rules as GitHub, so tables of contents written for it keep working. */
function slugify(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .replace(/\s/g, '-');
}

function prepareLink(link: HTMLAnchorElement, prefix: string, repository: string | null): void {
  const href = link.getAttribute('href')?.trim();
  if (href?.startsWith('#') && href.length > 1) {
    // <base href> would turn "#usage" into a link to the home page; the component scrolls to this id instead.
    link.setAttribute('href', `#${prefix}${decode(href.slice(1)).toLowerCase()}`);
    return;
  }

  const url = href ? resolve(href, repository, 'blob') : null;
  if (!url || !['https:', 'http:', 'mailto:'].includes(url.protocol)) {
    link.replaceWith(...link.childNodes);
    return;
  }
  link.setAttribute('href', url.href);
  link.setAttribute('rel', 'nofollow noopener noreferrer');
}

function prepareImage(image: HTMLImageElement, repository: string | null): void {
  const source = image.getAttribute('src')?.trim();
  const url = source ? resolve(source, repository, 'raw') : null;
  // The site's Content-Security-Policy only loads https images; anything else would be a broken icon.
  if (url?.protocol !== 'https:') {
    image.replaceWith(image.getAttribute('alt') ?? '');
    return;
  }
  image.setAttribute('src', url.href);
  image.setAttribute('loading', 'lazy');
  image.setAttribute('decoding', 'async');
  image.setAttribute('referrerpolicy', 'no-referrer');
  if (!image.hasAttribute('alt')) image.setAttribute('alt', '');
}

function makeScrollable(element: Element): void {
  const scroller = element.ownerDocument.createElement('div');
  scroller.className = 'markdown__scroll';
  scroller.tabIndex = 0;
  element.replaceWith(scroller);
  scroller.append(element);
}

function resolve(value: string, repository: string | null, view: 'blob' | 'raw'): URL | null {
  try {
    return new URL(value);
  } catch {
    // Not absolute. "//host" and "/path" would leave the repository, so only plain relative paths are resolved.
    if (!repository || /^[/\\#?]/.test(value)) return null;
  }
  const base = `${repository}/${view}/HEAD/`;
  try {
    const url = new URL(value, base);
    return url.href.startsWith(base) ? url : null;
  } catch {
    return null;
  }
}

function githubRepository(value: string | null | undefined): string | null {
  const match = /^https:\/\/github\.com\/([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:\/|$)/.exec(value ?? '');
  return match ? `https://github.com/${match[1]}/${match[2]}` : null;
}

function decode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}
