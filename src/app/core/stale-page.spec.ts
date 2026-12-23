import { NavigationError } from '@angular/router';
import { reloadStalePage } from './stale-page';

describe('a page that is older than the site', () => {
  let visited: string[];
  let page: Pick<Window, 'location' | 'sessionStorage'>;

  beforeEach(() => {
    visited = [];
    const stored = new Map<string, string>();
    page = {
      location: { assign: (url: string) => visited.push(url) } as unknown as Location,
      sessionStorage: { getItem: (key: string) => stored.get(key) ?? null, setItem: (key: string, value: string) => stored.set(key, value) } as unknown as Storage,
    };
  });

  const fail = (message: string) => reloadStalePage(new NavigationError(1, '/docs', new TypeError(message)), page);

  it('loads the address again, once', () => {
    fail('Failed to fetch dynamically imported module: http://localhost/chunk-OLD.js');
    fail('Failed to fetch dynamically imported module: http://localhost/chunk-OLD.js');
    expect(visited).toEqual(['/docs']);
  });

  it('knows the message of each browser', () => {
    fail('error loading dynamically imported module');
    expect(visited.length).toBe(1);
  });

  it('leaves other errors alone', () => {
    fail('Cannot read properties of undefined');
    expect(visited).toEqual([]);
  });
});
