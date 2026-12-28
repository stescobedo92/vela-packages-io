import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { APP_CONFIG } from '../config/app-config';
import { ApiError } from './api-error';
import { TestFeed, answerFeed } from './feed.testing';
import { RegistryClient } from './registry-client';
import { StaticRegistryClient } from './static-registry-client';

const version = (number: string, more: object = {}, manifest: object = {}) => ({
  version: number,
  downloadUrl: `../packages/x/${number}/x.${number}.vpkg`,
  manifest: { summary: 'Vectors', packageType: 'source-library', tags: ['math'], ...manifest },
  ...more,
});

const FEED = {
  rootFingerprint: 'ab12',
  data: [
    { id: 'acme.math', versions: [version('1.2.0'), version('1.10.0', { size: 10, sha256: 'f0' }), version('2.0.0-rc.1')] },
    { id: 'acme.app', versions: [version('1.0.0', {}, { packageType: 'application', dependencies: { 'acme.math': '^1.0.0' } })] },
    { id: 'acme.beta', versions: [version('0.1.0-beta')] },
    { id: 'acme.hidden', listed: false, versions: [version('1.0.0', { listed: false })] },
  ],
};

describe('static registry client', () => {
  let client: RegistryClient;

  /** The feed is requested when somebody asks for something; the answer is given then. */
  async function ask<T>(request: (client: RegistryClient) => import('rxjs').Observable<T>, feed: TestFeed = FEED): Promise<T> {
    const answer = firstValueFrom(request(client));
    answerFeed(TestBed.inject(HttpTestingController), feed);
    return answer;
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: APP_CONFIG, useValue: { feed: 'static', staticFeedUrl: 'registry/v3/query/packages.json' } },
        { provide: RegistryClient, useClass: StaticRegistryClient },
      ],
    });
    client = TestBed.inject(RegistryClient);
  });

  it('shows the newest stable version by precedence', async () => {
    const detail = await ask((c) => c.package('Acme.Math'));
    expect(detail.latest.version).toBe('1.10.0');
    expect(detail.versions.map((item) => item.version)).toEqual(['2.0.0-rc.1', '1.10.0', '1.2.0']);
    expect(detail.latest.downloadUrl).toBe(new URL('registry/packages/x/1.10.0/x.1.10.0.vpkg', document.baseURI).href);
  });

  it('never makes up what the feed does not know', async () => {
    const detail = await ask((c) => c.package('acme.math'));
    expect([detail.totalDownloads, detail.latest.downloads, detail.updatedAt, detail.verified]).toEqual([null, null, null, false]);
    expect(detail.latest.owners).toEqual([]);
    for (const request of [(c: RegistryClient) => c.stats(), (c: RegistryClient) => c.owner('ana')]) {
      await expectAsync(ask<unknown>(request)).toBeRejectedWithError(ApiError);
    }
  });

  it('searches, filters and pages in the browser', async () => {
    const ids = async (query: Parameters<RegistryClient['search']>[0]) => (await ask((c) => c.search(query))).items.map((item) => item.id);
    expect(await ids({})).toEqual(['acme.app', 'acme.math']);
    expect(await ids({ prerelease: true })).toEqual(['acme.app', 'acme.beta', 'acme.math']);
    expect(await ids({ kind: 'application' })).toEqual(['acme.app']);
    expect(await ids({ q: 'id:math' })).toEqual(['acme.math']);
    expect(await ids({ q: 'owner:ana' })).toEqual([]);
    expect(await ids({ skip: 1, take: 1 })).toEqual(['acme.math']);
  });

  it('puts what a project can install before the modules that the compiler contains', async () => {
    const feed = { data: ['vela.core.app', 'zeta.tool', 'vela.corelib', 'acme.math'].map((id) => ({ id, versions: [version('1.0.0')] })) };
    for (const sort of ['relevance', 'updated'] as const) {
      const { items } = await ask((c) => c.search({ sort }), feed);
      expect(items.map((item) => item.id)).toEqual(['acme.math', 'vela.corelib', 'zeta.tool', 'vela.core.app']);
      TestBed.inject(HttpTestingController).verify();
    }
  });

  it('finds the packages that use another one', async () => {
    expect((await ask((c) => c.dependents('acme.math', 0, 10))).items.map((item) => item.id)).toEqual(['acme.app']);
  });

  it('says where the CLI installs from and whether the feed is signed', async () => {
    const site = await ask((c) => c.site());
    expect(site.sourceUrl).toBe(new URL('registry/v3/index.json', document.baseURI).href);
    expect(site.tufRootFingerprint).toBe('ab12');
    expect(site.registration).toBe('closed');
  });

  it('reports an unsigned feed as such', async () => {
    expect((await ask((c) => c.site(), { data: [] })).tufRootFingerprint).toBeNull();
  });

  it('reads one small file for a package, once for all its answers', async () => {
    const http = TestBed.inject(HttpTestingController);
    const answers = Promise.all([firstValueFrom(client.package('Acme.Math')), firstValueFrom(client.version('acme.math', '1.2.0'))]);
    const [call, ...others] = http.match(() => true);
    expect(others).toEqual([]);
    expect(call.request.url).toBe(new URL('registry/v3/query/packages/acme.math.json', document.baseURI).href);
    call.flush(FEED.data[0]);
    expect((await answers).map((item) => item.version)).toEqual(['1.10.0', '1.2.0']);
  });

  it('asks again for a package after a failure', async () => {
    const http = TestBed.inject(HttpTestingController);
    const failed = firstValueFrom(client.package('acme.math')).catch(() => 'failed');
    http.match(() => true).forEach((call) => call.flush('', { status: 503, statusText: 'Busy' }));
    expect(await failed).toBe('failed');
    expect((await ask((c) => c.package('acme.math'))).id).toBe('acme.math');
  });

  it('never builds an address from an id that is not one', async () => {
    for (const id of ['../../index', 'a/b', '..', 'a?b']) {
      const error = await firstValueFrom(client.package(id)).catch((cause: unknown) => cause);
      expect((error as ApiError).status).withContext(id).toBe(404);
    }
    TestBed.inject(HttpTestingController).expectNone(() => true);
  });

  it('answers not found like the registry', async () => {
    for (const request of [(c: RegistryClient) => c.package('nope'), (c: RegistryClient) => c.version('acme.math', '9.9.9')]) {
      const error = await ask<unknown>(request).catch((cause: unknown) => cause);
      expect((error as ApiError).status).toBe(404);
    }
  });
});
