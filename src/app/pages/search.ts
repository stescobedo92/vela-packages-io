import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Params, Router, RouterLink } from '@angular/router';
import { RegistryClient } from '../core/api/registry-client';
import {
  DEFAULT_SEARCH,
  KINDS,
  SORTS,
  SearchState,
  TARGETS,
  changeSearch,
  parseSearch,
  searchParams,
  toPackageQuery,
} from '../core/search/search-state';
import { SiteInfo } from '../core/site';
import { SiteTitle } from '../core/site-title';
import { load } from '../core/util/load';
import { Failure } from '../shared/failure';
import { Icon } from '../shared/icon';
import { KIND_LABELS, SORT_LABELS, targetLabel } from '../shared/labels';
import { PackageList } from '../shared/package-list';
import { Pager } from '../shared/pager';
import { SearchBox } from '../shared/search-box';

@Component({
  selector: 'app-search',
  imports: [DecimalPipe, RouterLink, Failure, Icon, PackageList, Pager, SearchBox],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './search.html',
  styleUrl: './search.scss',
})
export class Search {
  private readonly client = inject(RegistryClient);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  protected readonly info = inject(SiteInfo);

  private readonly params = toSignal(this.route.queryParamMap, { requireSync: true });
  protected readonly state = computed(() => parseSearch(this.params()));
  protected readonly results = load(
    () => this.state(),
    (state) => this.client.search(toPackageQuery(state)),
    { keepPrevious: true },
  );

  protected readonly filtersOpen = signal(false);
  protected readonly filterCount = computed(() => {
    const { kind, target, prerelease } = this.state();
    return [kind, target, prerelease].filter(Boolean).length;
  });
  protected readonly activeKindLabel = computed(() => {
    const kind = this.state().kind;
    return kind ? KIND_LABELS[kind] : null;
  });
  protected readonly activeTargetLabel = computed(() => {
    const target = this.state().target;
    return target ? targetLabel(target) : null;
  });
  protected readonly pastTheEnd = computed(
    () => this.results.value()?.items.length === 0 && this.results.value()!.total > 0,
  );

  protected readonly kinds = KINDS.map((value) => ({ value, label: KIND_LABELS[value] }));
  protected readonly targets = TARGETS.map((value) => ({ value, label: targetLabel(value) }));
  /** The static feed knows neither downloads nor creation dates, so it cannot sort by them. */
  protected readonly sorts = SORTS.filter(
    (sort) => this.info.hasServer || sort === 'relevance' || sort === 'updated',
  ).map((value) => ({ value, label: SORT_LABELS[value] }));

  constructor() {
    const title = inject(SiteTitle);
    effect(() => {
      const { q } = this.state();
      title.set(q ? $localize`${q}:QUERY: in packages` : $localize`Packages`);
    });

    let page = untracked(this.state).page;
    effect(() => {
      const next = this.state().page;
      if (next !== page) scrollTo({ top: 0, behavior: 'instant' });
      page = next;
    });
  }

  protected change(change: Partial<SearchState>): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: searchParams(changeSearch(this.state(), change)),
    });
  }

  protected clear(): void {
    this.change({ ...DEFAULT_SEARCH, q: this.state().q, sort: this.state().sort });
  }

  protected readonly pageParams = (page: number): Params =>
    searchParams({ ...this.state(), page });
}
