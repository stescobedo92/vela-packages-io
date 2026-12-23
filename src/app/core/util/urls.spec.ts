import { internalPath, webUrl } from './urls';

describe('addresses', () => {
  it('returns only to pages of this site', () => {
    expect(internalPath('/upload?x=1')).toBe('/upload?x=1');
    for (const value of ['//evil.test', '/\\evil.test', 'https://evil.test', 'javascript:alert(1)', '', null, undefined]) {
      expect(internalPath(value, '/home')).withContext(String(value)).toBe('/home');
    }
  });

  it('accepts only web addresses from publishers', () => {
    expect(webUrl('https://example.test')).toBe('https://example.test/');
    for (const value of ['javascript:alert(1)', 'data:text/html,x', 'ftp://example.test', '/path', 'x', '', null]) {
      expect(webUrl(value)).withContext(String(value)).toBeNull();
    }
  });
});
