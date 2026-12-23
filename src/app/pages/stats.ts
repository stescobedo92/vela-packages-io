import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { RegistryClient } from '../core/api/registry-client';
import { load } from '../core/util/load';
import { Failure } from '../shared/failure';

const RANKING = 25;

@Component({
  selector: 'app-stats',
  imports: [DecimalPipe, RouterLink, Failure],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="wrap page">
      <h1 i18n>Statistics</h1>
      @if (stats.error(); as error) {
        <app-failure [error]="error" (retry)="stats.reload()" />
      } @else {
        <div class="tables" [attr.aria-busy]="!stats.value()">
          <table class="table">
            <caption i18n>Downloads</caption>
            <tbody>
              <tr><th scope="row" i18n>Last 24 hours</th><td class="num">{{ stats.value()?.downloadsLast24Hours | number }}</td></tr>
              <tr><th scope="row" i18n>Last 30 days</th><td class="num">{{ stats.value()?.downloadsLast30Days | number }}</td></tr>
              <tr><th scope="row" i18n>Since the beginning</th><td class="num">{{ stats.value()?.downloads | number }}</td></tr>
            </tbody>
          </table>
          <table class="table">
            <caption i18n>In the registry</caption>
            <tbody>
              <tr><th scope="row" i18n>Packages</th><td class="num">{{ stats.value()?.packages | number }}</td></tr>
              <tr><th scope="row" i18n>Versions</th><td class="num">{{ stats.value()?.versions | number }}</td></tr>
              <tr><th scope="row" i18n>Owners</th><td class="num">{{ stats.value()?.owners | number }}</td></tr>
            </tbody>
          </table>
        </div>
      }

      <section class="section" aria-labelledby="ranking-title">
        <h2 id="ranking-title" i18n>Most downloaded packages</h2>
        @if (ranking.error(); as error) {
          <app-failure [error]="error" (retry)="ranking.reload()" />
        } @else if (ranking.value()?.items?.length === 0) {
          <p i18n>There are no packages yet.</p>
        } @else {
          <table class="table ranking" [attr.aria-busy]="!ranking.value()">
            <thead>
              <tr>
                <th scope="col" class="num rank" i18n>Position</th>
                <th scope="col" i18n>Package</th>
                <th scope="col" class="num" i18n>Downloads</th>
                <th scope="col" class="share"><span class="sr-only" i18n>Compared with the first</span></th>
              </tr>
            </thead>
            <tbody>
              @for (item of ranking.value()?.items; track item.id; let i = $index) {
                <tr>
                  <td class="num rank">{{ i + 1 }}</td>
                  <th scope="row"><a class="mono break" [routerLink]="['/packages', item.id]">{{ item.id }}</a></th>
                  <td class="num">{{ item.totalDownloads | number }}</td>
                  <td class="share" aria-hidden="true"><span class="bar" [style.width.%]="share(item.totalDownloads)"></span></td>
                </tr>
              }
            </tbody>
          </table>
        }
      </section>
    </div>
  `,
  styles: `
    .page { display: grid; gap: var(--s6); }
    .tables { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(18rem, 100%), 1fr)); gap: var(--s5) var(--s7); }
    caption { padding-bottom: var(--s2); font-size: var(--t-xl); font-weight: 700; text-align: left; }
    .tables th { color: var(--ink); font-weight: 400; }
    .tables td { width: 8rem; padding-right: 0; font-size: var(--t-l); font-weight: 700; }
    /* The row keeps its height until the number arrives. */
    .tables td:empty::after { content: '\\200b'; }
    .rank { width: 4.5rem; color: var(--ink-soft); }
    .ranking th[scope='row'] { white-space: normal; }
    .ranking .share { width: 40%; vertical-align: middle; }
    .bar { display: block; height: 0.75rem; min-width: 1px; border-radius: 0 2px 2px 0; background: var(--chart); }
    @media (max-width: 40rem) { .share { display: none; } .ranking .num:nth-child(3) { padding-right: 0; } }
    @media (forced-colors: active) { .bar { background: CanvasText; } }
  `,
})
export class Stats {
  private readonly client = inject(RegistryClient);

  protected readonly stats = load(
    () => true,
    () => this.client.stats(),
  );
  protected readonly ranking = load(
    () => true,
    () => this.client.search({ sort: 'downloads', prerelease: true, take: RANKING }),
  );

  protected share(downloads: number | null): number {
    const first = this.ranking.value()?.items[0]?.totalDownloads ?? 0;
    return first > 0 ? (100 * (downloads ?? 0)) / first : 0;
  }
}
