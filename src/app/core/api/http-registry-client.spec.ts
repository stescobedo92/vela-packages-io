import { HttpClient, provideHttpClient, withInterceptors, withNoXsrfProtection } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { APP_CONFIG } from '../config/app-config';
import { Session } from '../auth/session';
import { ApiError } from './api-error';
import { apiInterceptor } from './api.interceptor';
import { HttpRegistryClient } from './http-registry-client';
import { RegistryClient } from './registry-client';

describe('registry client', () => {
  let client: RegistryClient;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([apiInterceptor]), withNoXsrfProtection()),
        provideHttpClientTesting(),
        { provide: APP_CONFIG, useValue: { feed: 'server', staticFeedUrl: '' } },
        { provide: RegistryClient, useClass: HttpRegistryClient },
      ],
    });
    client = TestBed.inject(RegistryClient);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  const failWith = (status: number, body: object | string, headers: Record<string, string> = {}): ApiError => {
    let failure: unknown;
    client.package('acme.math').subscribe({ error: (error: unknown) => (failure = error) });
    http.expectOne('/api/v1/packages/acme.math').flush(body, { status, statusText: 'x', headers });
    expect(failure).toBeInstanceOf(ApiError);
    return failure as ApiError;
  };

  it('sends a search with only the filters in use', () => {
    client.search({ q: 'json & c++', kind: '', target: 'linux', prerelease: false, sort: 'updated', skip: 20, take: 20 }).subscribe();
    const { params } = http.expectOne((request) => request.url === '/api/v1/packages').request;
    expect(params.keys().sort()).toEqual(['q', 'skip', 'sort', 'take', 'target']);
    expect(params.get('q')).toBe('json & c++');
    expect(params.get('skip')).toBe('20');
  });

  it('escapes what goes into a path', () => {
    client.version('acme/../x', '1.0.0+a b').subscribe();
    expect(http.expectOne('/api/v1/packages/acme%2F..%2Fx/1.0.0%2Ba%20b').request.method).toBe('GET');
  });

  it('reads problem documents, with fields named as in the interface', () => {
    const error = failWith(400, { code: 'weak_password', detail: 'Too short.', errors: { Password: ['Use 10.', 'More.'] } });
    expect([error.status, error.code, error.detail]).toEqual([400, 'weak_password', 'Too short.']);
    expect(error.fields).toEqual({ password: 'Use 10.' });
  });

  it('copes with answers that are not problem documents', () => {
    expect(failWith(502, '<html>Bad gateway</html>').code).toBe('server_error');
    expect(failWith(413, '').code).toBe('too_large');
    expect(failWith(404, {}).code).toBe('not_found');
  });

  it('says how long to wait', () => {
    const error = failWith(429, { code: 'rate_limited' }, { 'Retry-After': '30' });
    expect(error.retryAfterSeconds).toBe(30);
  });

  it('knows when the server cannot be reached', () => {
    let failure: ApiError | undefined;
    client.stats().subscribe({ error: (error: ApiError) => (failure = error) });
    http.expectOne('/api/v1/stats').error(new ProgressEvent('error'));
    expect(failure?.code).toBe('offline');
  });

  it('marks writes, and only writes, as coming from this site', () => {
    const plain = TestBed.inject(HttpClient);
    plain.get('/api/v1/site').subscribe();
    expect(http.expectOne('/api/v1/site').request.headers.has('X-Vela-Request')).toBeFalse();
    plain.post('/api/v1/auth/logout', null).subscribe();
    expect(http.expectOne('/api/v1/auth/logout').request.headers.get('X-Vela-Request')).toBe('1');
  });

  it('ends the session only when the server says that it is over', () => {
    const session = TestBed.inject(Session);
    const expire = spyOn(session, 'expire');
    failWith(400, { code: 'invalid_code' });
    expect(expire).not.toHaveBeenCalled();
    failWith(401, { code: 'unauthenticated' });
    expect(expire).toHaveBeenCalledTimes(1);
  });
});
