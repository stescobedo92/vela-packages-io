import { isPrerelease, sortVersions } from './semver';

describe('semver', () => {
  it('sorts by precedence, newest first, not alphabetically', () => {
    const versions = ['1.2.0', '1.10.0', '1.0.0-rc.1', '1.0.0', '1.0.0-alpha.2', '1.0.0-alpha.10', '1.0.0-alpha', '2.0.0-beta'];
    expect(sortVersions(versions.map((version) => ({ version }))).map((item) => item.version)).toEqual([
      '2.0.0-beta', '1.10.0', '1.2.0', '1.0.0', '1.0.0-rc.1', '1.0.0-alpha.10', '1.0.0-alpha.2', '1.0.0-alpha',
    ]);
  });

  it('knows prereleases', () => {
    expect(isPrerelease('1.0.0-rc.1')).toBeTrue();
    expect(isPrerelease('1.0.0')).toBeFalse();
    expect(isPrerelease('nonsense')).toBeFalse();
  });
});
