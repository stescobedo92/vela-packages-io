import { loadAppConfig, parseAppConfig } from './app-config';

describe('config.json', () => {
  it('selects one of the two feeds', () => {
    expect(parseAppConfig({ feed: 'server' }).feed).toBe('server');
    expect(parseAppConfig({ feed: 'static' }).staticFeedUrl).toBe('registry/v3/query/packages.json');
  });

  it('stops the site instead of guessing', async () => {
    for (const value of [null, 'server', {}, { feed: 'mock' }, { feed: 'static', staticFeedUrl: 1 }]) {
      expect(() => parseAppConfig(value)).toThrowError(/config\.json/);
    }
    await expectAsync(loadAppConfig('https://example.test/', async () => new Response('', { status: 404 }))).toBeRejectedWithError(/404/);
  });
});
