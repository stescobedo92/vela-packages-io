import { ParamMap, Params } from '@angular/router';
import { PackageKind, PackageQuery, PackageSort } from '../api/models';

/** Everything that defines a search. It lives in the URL, so results can be shared and the back button works. */
export interface SearchState {
  readonly q: string;
  readonly kind: PackageKind | '';
  readonly target: string;
  readonly prerelease: boolean;
  readonly sort: PackageSort;
  /** Starts at 1. */
  readonly page: number;
}

export const PAGE_SIZE = 20;
/** The registry does not skip more than 10,000 results. */
const MAX_PAGE = 500;

export const KINDS: readonly PackageKind[] = ['source-library', 'library', 'application'];
export const SORTS: readonly PackageSort[] = ['relevance', 'downloads', 'updated', 'created'];
export const TARGETS: readonly string[] = ['windows', 'linux', 'macos', 'wasm', 'android', 'ios'];

export const DEFAULT_SEARCH: SearchState = {
  q: '',
  kind: '',
  target: '',
  prerelease: false,
  sort: 'relevance',
  page: 1,
};

/** Reads a search from the URL. Values that make no sense count as absent. */
export function parseSearch(params: ParamMap): SearchState {
  const page = Number(params.get('page'));
  return {
    q: (params.get('q') ?? '').trim(),
    kind: KINDS.find((kind) => kind === params.get('kind')) ?? '',
    target: TARGETS.find((target) => target === params.get('target')) ?? '',
    prerelease: params.get('prerelease') === 'true',
    sort: SORTS.find((sort) => sort === params.get('sort')) ?? 'relevance',
    page: Number.isInteger(page) && page >= 1 && page <= MAX_PAGE ? page : 1,
  };
}

/** Writes a search to query parameters, leaving out the defaults. */
export function searchParams(state: Partial<SearchState>): Params {
  const params: Params = {};
  if (state.q?.trim()) params['q'] = state.q.trim();
  if (state.kind) params['kind'] = state.kind;
  if (state.target) params['target'] = state.target;
  if (state.prerelease) params['prerelease'] = 'true';
  if (state.sort && state.sort !== 'relevance') params['sort'] = state.sort;
  if (state.page && state.page > 1) params['page'] = state.page;
  return params;
}

/** Applies a change. Anything but turning the page starts again from the first one. */
export function changeSearch(state: SearchState, change: Partial<SearchState>): SearchState {
  return { ...state, page: 1, ...change };
}

export function toPackageQuery(state: SearchState): PackageQuery {
  return {
    q: state.q,
    kind: state.kind,
    target: state.target,
    prerelease: state.prerelease,
    sort: state.sort,
    skip: (state.page - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
  };
}

export function pageCount(total: number): number {
  return Math.min(MAX_PAGE, Math.max(1, Math.ceil(total / PAGE_SIZE)));
}

/** Page numbers to offer around the current one; 0 stands for a gap. */
export function pageLinks(current: number, count: number): number[] {
  const wanted = [1, current - 1, current, current + 1, count].filter((n) => n >= 1 && n <= count);
  const pages = [...new Set(wanted)].sort((a, b) => a - b);
  return pages.flatMap((page, i) => {
    const previous = pages[i - 1] ?? 0;
    if (page - previous === 2) return [page - 1, page];
    return page - previous > 2 ? [0, page] : [page];
  });
}
