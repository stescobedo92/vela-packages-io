import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Params, RouterLink } from '@angular/router';
import { pageCount, pageLinks } from '../core/search/search-state';

/** Page links of a list whose page lives in the URL. */
@Component({
  selector: 'app-pager',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (count() > 1) {
      <nav aria-label="Pages of results" i18n-aria-label>
        @if (page() > 1) {
          <a class="btn btn--small" rel="prev" [routerLink]="[]" [queryParams]="paramsOf(page() - 1)" i18n>Previous</a>
        }
        @for (number of links(); track $index) {
          @if (number === 0) {
            <span class="gap" aria-hidden="true">…</span>
          } @else if (number === page()) {
            <span class="current" aria-current="page"><span class="sr-only" i18n>Page </span>{{ number }}</span>
          } @else {
            <a class="number" [routerLink]="[]" [queryParams]="paramsOf(number)"><span class="sr-only" i18n>Page </span>{{ number }}</a>
          }
        }
        @if (page() < count()) {
          <a class="btn btn--small" rel="next" [routerLink]="[]" [queryParams]="paramsOf(page() + 1)" i18n>Next</a>
        }
      </nav>
    }
  `,
  styles: `
    nav { display: flex; flex-wrap: wrap; align-items: center; gap: var(--s1); padding-top: var(--s5); }
    .number, .current, .gap { min-width: 2rem; padding: var(--s1) var(--s2); text-align: center; font-variant-numeric: tabular-nums; }
    .number { border-radius: var(--r-control); }
    .number:hover { background: var(--sunken); }
    .current { border-bottom: 3px solid light-dark(#0d1b33, #ffc72c); font-weight: 700; }
    @media (max-width: 30rem) { .number, .gap { display: none; } }
  `,
})
export class Pager {
  readonly page = input.required<number>();
  readonly total = input.required<number>();
  readonly params = input.required<(page: number) => Params>();

  protected readonly count = computed(() => pageCount(this.total()));
  protected readonly links = computed(() => pageLinks(this.page(), this.count()));

  protected paramsOf(page: number): Params {
    return this.params()(page);
  }
}
