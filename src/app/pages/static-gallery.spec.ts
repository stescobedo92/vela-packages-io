import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TestFeed, answerFeed } from '../core/api/feed.testing';
import { RegistryClient } from '../core/api/registry-client';
import { StaticRegistryClient } from '../core/api/static-registry-client';
import { APP_CONFIG } from '../core/config/app-config';
import { Docs } from './docs';
import { Home } from './home';
import { PackagePage } from './package';
import { Search } from './search';

const version = (number: string, more: object = {}) => ({ version: number, manifest: { packageType: 'source-library' }, ...more });
const CORE = { id: 'vela.core.http', versions: [version('0.14.0'), version('0.13.0')] };
const FEED = {
  rootFingerprint: 'ab12',
  data: [
    CORE,
    { id: 'vela.std.cli', versions: [version('0.1.0'), version('0.2.0'), version('0.3.0-rc.1'), version('0.1.5', { listed: false })] },
    { id: 'acme.beta', versions: [version('0.1.0-beta')] },
  ],
};

/** The pages as GitHub Pages serves them: one file with the packages, and no server. */
describe('static gallery', () => {
  const source = new URL('registry/v3/index.json', document.baseURI).href;
  let harness: RouterTestingHarness;

  async function open(path: string, feed: TestFeed | null = FEED): Promise<HTMLElement> {
    harness = await RouterTestingHarness.create(path);
    harness.detectChanges();
    if (feed) answer(feed);
    return harness.routeNativeElement!;
  }

  function answer(feed: TestFeed): void {
    answerFeed(TestBed.inject(HttpTestingController), feed);
    harness.detectChanges();
  }

  const text = (page: HTMLElement, selector: string) => page.querySelector(selector)?.textContent?.trim();

  beforeEach(configure);

  function configure(): void {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter(
          [
            { path: '', component: Home },
            { path: 'docs', component: Docs },
            { path: 'packages', component: Search },
            { path: 'packages/:id', component: PackagePage },
            { path: 'packages/:id/:version', component: PackagePage },
          ],
          withComponentInputBinding(),
        ),
        { provide: APP_CONFIG, useValue: { feed: 'static', staticFeedUrl: 'registry/v3/query/packages.json' } },
        { provide: RegistryClient, useClass: StaticRegistryClient },
      ],
    });
  }

  describe('the front page', () => {
    it('shows commands that work, with a stable package that a project can install', async () => {
      expect(text(await open(''), '.term-card pre')).toBe(
        `vela package trust --source ${source} --fingerprint ab12\nvela package add "vela.std.cli@^0.2.0" --source ${source}`,
      );
    });

    it('hides the example commands until the feed has answered', async () => {
      const page = await open('', null);
      expect(page.querySelector('.term-card__body')?.classList).toContain('is-pending');
      // As long as the real ones, so nothing moves when they arrive.
      expect(text(page, '.term-card pre')).toBe(
        `vela package trust --source ${source} --fingerprint ${'0'.repeat(64)}\nvela package add "vela.sample.hello@^0.1.0" --source ${source}`,
      );
      answer(FEED);
      expect(page.querySelector('.term-card__body')?.classList).not.toContain('is-pending');
      expect(text(page, '.term-card__note')).toContain('accept the signing key of this registry');
    });

    it('needs no trust command for a feed without signatures', async () => {
      const page = await open('', { ...FEED, rootFingerprint: null });
      expect(text(page, '.term-card pre')).toBe(`vela package add "vela.std.cli@^0.2.0" --source ${source}`);
    });

    it('does not offer to install a module that the compiler contains', async () => {
      const page = await open('', { rootFingerprint: 'ab12', data: [CORE] });
      expect(text(page, '.term-card pre')).toBe(`vela package trust --source ${source} --fingerprint ab12`);
    });

    it('teaches to create a package when there is nothing to trust or install', async () => {
      const page = await open('', { data: [CORE] });
      expect(text(page, '.term-card pre')).toContain('vela new package');
      expect(page.querySelectorAll('.term-tabs button').length).toBe(1);
      expect(page.querySelector('.term-card__note')).toBeNull();
    });

    it('lists what a project can install, and does not offer to push', async () => {
      const page = await open('');
      expect([...page.querySelectorAll('.pkg-link')].map((link) => link.textContent)).toEqual(['acme.beta', 'vela.std.cli']);
      expect(text(page, '.publish-banner')).toContain('pull request');
      expect(text(page, '.publish-banner')).not.toContain('vela package push');
    });

    it('links the documentation of the modules that the compiler contains', async () => {
      const fake = { ...CORE, id: 'evil.vela.core.http' };
      const page = await open('', { data: [...FEED.data, fake] });
      const links = [...page.querySelectorAll('.modules a')].map((link) => link.getAttribute('href'));
      expect(links).withContext('only its own modules, not a package with a similar name').toEqual(['/packages/vela.core.http']);
      const without = { data: FEED.data.filter((item) => item !== CORE) };
      TestBed.resetTestingModule();
      configure();
      expect((await open('', without)).querySelector('.modules')).toBeNull();
    });
  });

  describe('a package page', () => {
    const command = async (path: string) => text(await open(path), '#install-panel code');

    it('installs the compatible versions of the newest one', async () => {
      expect(await command('packages/vela.std.cli')).toBe(`vela package add "vela.std.cli@^0.2.0" --source ${source}`);
    });

    it('installs exactly the version that the address names', async () => {
      expect(await command('packages/vela.std.cli/0.1.0')).toBe(`vela package add vela.std.cli@0.1.0 --source ${source}`);
    });

    it('installs a prerelease by its exact number, because ranges skip it', async () => {
      expect(await command('packages/acme.beta')).toBe(`vela package add acme.beta@0.1.0-beta --source ${source}`);
    });

    it('shows the reference of a module without a file to download', async () => {
      const published = version('0.13.0', { downloadUrl: '../packages/a.vpkg', sha256: 'ab12', size: 10 });
      const core = { ...CORE, versions: [version('0.14.0'), published] };
      const headings = (page: HTMLElement) => [...page.querySelectorAll('aside h2')].map((heading) => heading.textContent);

      expect(headings(await open('packages/vela.core.http', { ...FEED, data: [core] }))).toEqual(['About']);
      TestBed.resetTestingModule();
      configure();
      expect(headings(await open('packages/vela.core.http/0.13.0', { ...FEED, data: [core] }))).toEqual(['About', 'File']);
    });

    for (const path of ['packages/vela.core.http', 'packages/vela.core.http/0.13.0']) {
      it(`says that a module of the compiler needs no installation: ${path}`, async () => {
        const page = await open(path);
        expect(page.querySelector('app-install')).toBeNull();
        expect(text(page, 'app-command code')).toBe('include vela.core.http as http;');
      });
    }
  });

  it('offers only the searches and orders that a static feed can answer', async () => {
    const page = await open('packages');
    expect(page.textContent).not.toContain('owner:');
    expect(page.querySelector('select')).toBeNull();
    expect(page.querySelectorAll('.state').length).toBe(1);
  });

  it('does not explain searches by owner in the docs', async () => {
    const page = await open('docs');
    expect(page.textContent).not.toContain('owner:');
    expect(page.textContent).toContain(`vela package add "acme.math@^1.0.0" --source ${source}`);
  });
});
