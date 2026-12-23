import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { RegistryClient } from '../core/api/registry-client';
import { load } from '../core/util/load';
import { Failure } from '../shared/failure';
import { Icon } from '../shared/icon';

const RANKING = 25;

@Component({
  selector: 'app-stats',
  imports: [DecimalPipe, RouterLink, Failure, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="wrap page">
      <header class="stats-head">
        <h1 i18n>Statistics</h1>
        <p class="soft" i18n>Live package distribution, download volume and top libraries across this registry.</p>
      </header>

      @if (stats.error(); as error) {
        <app-failure [error]="error" (retry)="stats.reload()" />
      } @else {
        <div class="kpis" [attr.aria-busy]="!stats.value()">
          <article class="kpi kpi--accent">
            <span class="kpi__tag"><app-icon name="trend" /> <ng-container i18n>Last 24 hours</ng-container></span>
            <strong class="kpi__val numbers">{{ stats.value()?.downloadsLast24Hours | number }}</strong>
            <span class="kpi__sub soft" i18n>Downloads</span>
          </article>
          <article class="kpi kpi--accent">
            <span class="kpi__tag"><app-icon name="download" /> <ng-container i18n>Last 30 days</ng-container></span>
            <strong class="kpi__val numbers">{{ stats.value()?.downloadsLast30Days | number }}</strong>
            <span class="kpi__sub soft" i18n>Downloads</span>
          </article>
          <article class="kpi">
            <span class="kpi__tag" i18n>Since the beginning</span>
            <strong class="kpi__val numbers">{{ stats.value()?.downloads | number }}</strong>
            <span class="kpi__sub soft" i18n>Total downloads</span>
          </article>
          <article class="kpi">
            <span class="kpi__tag"><app-icon name="package" /> <ng-container i18n>Packages</ng-container></span>
            <strong class="kpi__val numbers">{{ stats.value()?.packages | number }}</strong>
            <span class="kpi__sub soft" i18n>Published libraries &amp; tools</span>
          </article>
          <article class="kpi">
            <span class="kpi__tag" i18n>Versions</span>
            <strong class="kpi__val numbers">{{ stats.value()?.versions | number }}</strong>
            <span class="kpi__sub soft" i18n>Immutable releases</span>
          </article>
          <article class="kpi">
            <span class="kpi__tag" i18n>Owners</span>
            <strong class="kpi__val numbers">{{ stats.value()?.owners | number }}</strong>
            <span class="kpi__sub soft" i18n>Active publishers</span>
          </article>
        </div>
      }

      <section class="section leaderboard" aria-labelledby="ranking-title">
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
                  <td class="num rank">
                    <span class="rank-pill" [class.is-top]="i < 3">{{ i + 1 }}</span>
                  </td>
                  <th scope="row"><a class="mono break" [routerLink]="['/packages', item.id]">{{ item.id }}</a></th>
                  <td class="num">{{ item.totalDownloads | number }}</td>
                  <td class="share" aria-hidden="true">
                    <span class="track"><span class="bar" [style.width.%]="share(item.totalDownloads)"></span></span>
                  </td>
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
    .stats-head { display: grid; gap: var(--s1); }
    .kpis {
      display: grid;
      grid-template-columns: 1fr;
      gap: var(--s3);
    }
    @media (min-width: 34rem) {
      .kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
    @media (min-width: 56rem) {
      .kpis { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    }
    .kpi {
      display: grid;
      gap: 0.2rem;
      padding: var(--s4) var(--s5);
      border: 1px solid var(--line);
      border-radius: var(--r-block);
      background: var(--raised);
      box-shadow: var(--card-shadow);
    }
    .kpi--accent {
      border-top: 3px solid var(--flag-yellow);
    }
    .kpi__tag {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
      color: var(--ink-soft);
      font-size: var(--t-xs);
      font-weight: 700;
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }
    .kpi__val {
      min-height: 1.25em;
      font-size: var(--t-2xl);
      font-weight: 800;
      line-height: 1.15;
    }
    .kpi__val:empty::after { content: '\\200b'; }
    .kpi__sub { font-size: var(--t-xs); }

    .leaderboard {
      padding: var(--s5);
      border: 1px solid var(--line);
      border-radius: var(--r-block);
      background: var(--raised);
      box-shadow: var(--card-shadow);
    }
    .rank { width: 4.5rem; color: var(--ink-soft); }
    .rank-pill {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 1.75rem;
      padding: 0.1rem 0.45rem;
      border-radius: 999px;
      background: var(--sunken);
      color: var(--ink-soft);
      font-size: var(--t-xs);
      font-weight: 700;
    }
    .rank-pill.is-top {
      background: var(--flag-yellow);
      color: var(--flag-ink);
    }
    .ranking th[scope='row'] { white-space: normal; }
    .ranking .share { width: 40%; vertical-align: middle; }
    .track {
      display: block;
      overflow: hidden;
      height: 0.55rem;
      border-radius: 999px;
      background: var(--sunken);
    }
    .bar {
      display: block;
      height: 100%;
      min-width: 1px;
      border-radius: 999px;
      background: var(--chart);
    }
    @media (max-width: 40rem) {
      .leaderboard { padding: var(--s4); }
      .share { display: none; }
      .ranking .num:nth-child(3) { padding-right: 0; }
    }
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
