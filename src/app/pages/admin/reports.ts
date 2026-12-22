import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Params, RouterLink } from '@angular/router';
import { AccountClient } from '../../core/api/account-client';
import { PackageReport } from '../../core/api/models';
import { PAGE_SIZE } from '../../core/search/search-state';
import { load } from '../../core/util/load';
import { DateText } from '../../shared/date-text';
import { Failure } from '../../shared/failure';
import { REPORT_LABELS } from '../../shared/labels';
import { Pager } from '../../shared/pager';

@Component({
  selector: 'app-reports',
  imports: [RouterLink, DateText, Failure, Pager],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="page__head">
      <h1 i18n>Reports</h1>
      <p i18n>What people reported, newest first. You can unlist or deprecate any version from its package's page.</p>
    </header>
    @if (reports.error(); as error) {
      <app-failure [error]="error" (retry)="reports.reload()" />
    } @else if (reports.value(); as list) {
      @if (list.total) {
        <ul class="rows">
          @for (item of list.items; track item.id) {
            <li>
              <h2><a class="mono break" [routerLink]="['/packages', item.packageId]">{{ item.packageId }}</a></h2>
              <p>{{ reasonOf(item) }}</p>
              <p class="message">{{ item.message }}</p>
              <p class="soft small line">
                @if (item.reportedBy) {
                  <span i18n>Reported by <a [routerLink]="['/profiles', item.reportedBy]">{{ item.reportedBy }}</a></span>
                }
                <app-date [value]="item.createdAt" />
                <a [routerLink]="['/account/packages', item.packageId]"><ng-container i18n>Manage</ng-container><span class="sr-only">&nbsp;{{ item.packageId }}</span></a>
              </p>
            </li>
          }
        </ul>
        <app-pager [page]="number()" [total]="list.total" [params]="pageParams" />
      } @else {
        <p i18n>There are no reports.</p>
      }
    } @else {
      <p class="soft" role="status" i18n>Loading the reports…</p>
    }
  `,
  styles: `
    li { display: grid; gap: var(--s2); padding-block: var(--s4); }
    h2 { font-size: var(--t-l); }
    li > p:first-of-type { font-weight: 600; }
    .message { max-width: 44rem; white-space: pre-line; overflow-wrap: anywhere; }
    .line { display: flex; flex-wrap: wrap; gap: var(--s1) var(--s5); }
  `,
})
export class Reports {
  private readonly account = inject(AccountClient);
  readonly page = input<string>();

  protected readonly number = computed(() => Math.max(1, Math.trunc(Number(this.page())) || 1));
  protected readonly reports = load(
    () => this.number(),
    (page) => this.account.reports((page - 1) * PAGE_SIZE, PAGE_SIZE),
    { keepPrevious: true },
  );
  protected readonly pageParams = (page: number): Params => ({ page: page > 1 ? page : null });

  protected reasonOf(report: PackageReport): string {
    return (REPORT_LABELS as Record<string, string>)[report.reason] ?? report.reason;
  }
}
