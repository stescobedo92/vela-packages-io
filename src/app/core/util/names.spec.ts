import { isFingerprint, isPackageId, isPackageVersion } from './names';

const HOSTILE = ['$(id)', '`id`', ';id', '|sh', '&id', ' x', '"', "'", '\n', '%PATH%', '!x', '/..', '\\', '<', '>'];

describe('names in commands', () => {
  it('accept what the compiler accepts', () => {
    for (const id of ['vela.std.cli', 'acme.math', 'A_b-c.9', 'a'.repeat(128)]) expect(isPackageId(id)).withContext(id).toBeTrue();
    for (const version of ['0.1.0', '2.0.0-rc.1', '1.0.0+build.5']) expect(isPackageVersion(version)).withContext(version).toBeTrue();
    expect(isFingerprint('0f'.repeat(32))).toBeTrue();
  });

  it('refuse what a shell could expand or run', () => {
    for (const text of HOSTILE) {
      expect(isPackageId(`acme${text}`)).withContext(text).toBeFalse();
      expect(isPackageVersion(`1.0.0${text}`)).withContext(text).toBeFalse();
      expect(isFingerprint(`${'0f'.repeat(32)}${text}`)).withContext(text).toBeFalse();
    }
  });

  it('refuse what is not text', () => {
    for (const value of [undefined, null, 1, ['acme.math']]) {
      expect([isPackageId(value), isPackageVersion(value), isFingerprint(value)]).toEqual([false, false, false]);
    }
  });

  it('refuse what the compiler refuses', () => {
    for (const id of ['', '1a', '.a', 'a.', 'a..b', 'a'.repeat(129)]) expect(isPackageId(id)).withContext(id).toBeFalse();
    for (const version of ['', 'v1', '1.', '1..0', '1'.repeat(129)]) expect(isPackageVersion(version)).withContext(version).toBeFalse();
    for (const fingerprint of ['', 'ab12', '0F'.repeat(32)]) expect(isFingerprint(fingerprint)).withContext(fingerprint).toBeFalse();
  });
});
