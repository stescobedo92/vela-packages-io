import { convertToParamMap } from '@angular/router';
import { DEFAULT_SEARCH, changeSearch, pageCount, pageLinks, parseSearch, searchParams, toPackageQuery } from './search-state';

describe('search state', () => {
  const read = (params: Record<string, string>) => parseSearch(convertToParamMap(params));

  it('is the same after a trip through the URL', () => {
    const state = { q: 'json c++ #1', kind: 'library', target: 'linux', prerelease: true, sort: 'updated', page: 3 } as const;
    const params = searchParams(state);
    expect(read(Object.fromEntries(Object.entries(params).map(([key, value]) => [key, String(value)])))).toEqual(state);
  });

  it('leaves the defaults out of the URL', () => {
    expect(searchParams(DEFAULT_SEARCH)).toEqual({});
  });

  it('ignores values that make no sense', () => {
    expect(read({ kind: 'malware', target: '<x>', prerelease: '1', sort: 'random', page: '-4' })).toEqual(DEFAULT_SEARCH);
    for (const page of ['0', '1.5', 'NaN', '501', '1e9', '']) expect(read({ page }).page).toBe(1);
  });

  it('goes back to the first page when anything else changes', () => {
    const state = { ...DEFAULT_SEARCH, q: 'json', page: 4 };
    expect(changeSearch(state, { kind: 'library' }).page).toBe(1);
    expect(changeSearch(state, { page: 5 }).page).toBe(5);
  });

  it('asks the registry for one page', () => {
    const query = toPackageQuery({ ...DEFAULT_SEARCH, page: 3 });
    expect(query.skip).toBe(40);
    expect(query.take).toBe(20);
  });

  it('never offers pages that the registry does not serve', () => {
    expect(pageCount(0)).toBe(1);
    expect(pageCount(41)).toBe(3);
    expect(pageCount(1_000_000)).toBe(500);
  });

  it('offers the pages around the current one', () => {
    expect(pageLinks(1, 1)).toEqual([1]);
    expect(pageLinks(1, 9)).toEqual([1, 2, 0, 9]);
    expect(pageLinks(3, 9)).toEqual([1, 2, 3, 4, 0, 9]);
    expect(pageLinks(4, 9)).toEqual([1, 2, 3, 4, 5, 0, 9]);
    expect(pageLinks(9, 9)).toEqual([1, 0, 8, 9]);
  });
});
