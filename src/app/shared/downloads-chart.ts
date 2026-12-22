import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { DailyDownloads } from '../core/api/models';
import { fillDays, niceCeiling } from './daily';

/** Downloads per day as columns. The line above the columns tells the total, or the day under the pointer. */
@Component({
  selector: 'app-downloads-chart',
  imports: [DatePipe, DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let shown = active();
    <p class="readout" aria-hidden="true">
      @if (shown) {
        <strong>{{ shown.downloads | number }}</strong>
        <span>{{ shown.date | date: 'mediumDate' : 'UTC' }}</span>
      } @else {
        <strong>{{ total() | number }}</strong>
        <span i18n>last {{ days() }} days</span>
      }
    </p>
    @if (total() > 0) {
      <div class="plot" role="img" [attr.aria-label]="summary()" (pointerleave)="active.set(null)">
        <span class="top">{{ ceiling() | number }}</span>
        @for (day of daily(); track day.date) {
          <span class="slot" [class.is-active]="day === shown" (pointerenter)="active.set(day)">
            <span class="column" [style.height.%]="(100 * day.downloads) / ceiling()"></span>
          </span>
        }
      </div>
      <p class="axis" aria-hidden="true">
        <span>{{ daily()[0].date | date: 'MMM d' : 'UTC' }}</span>
        <span>{{ daily().at(-1)!.date | date: 'MMM d' : 'UTC' }}</span>
      </p>
      <details>
        <summary i18n>Downloads per day as a table</summary>
        <table class="table">
          <thead>
            <tr><th scope="col" i18n>Day</th><th scope="col" class="num" i18n>Downloads</th></tr>
          </thead>
          <tbody>
            @for (day of newestFirst(); track day.date) {
              <tr><td>{{ day.date | date: 'mediumDate' : 'UTC' }}</td><td class="num">{{ day.downloads | number }}</td></tr>
            }
          </tbody>
        </table>
      </details>
    }
  `,
  styles: `
    :host { display: grid; gap: var(--s2); }
    .readout { display: flex; align-items: baseline; gap: var(--s2); font-size: var(--t-s); }
    .readout strong { font-size: var(--t-m); }
    .readout span, .axis, .top { color: var(--ink-soft); }
    .plot { position: relative; display: flex; height: 5rem; border-top: 1px solid var(--line); border-bottom: 1px solid var(--line-strong); }
    .top { position: absolute; top: 0; left: 0; padding-right: var(--s1); background: var(--page); font-size: var(--t-xs); line-height: 1.3; }
    .slot { flex: 1; display: flex; align-items: flex-end; justify-content: center; min-width: 0; padding-inline: 1px; }
    .column { width: 100%; max-width: 1.5rem; border-radius: 2px 2px 0 0; background: light-dark(#1451b4, #8fbaff); }
    .is-active .column { background: var(--ink); }
    .is-active { background: var(--sunken); }
    .axis { display: flex; justify-content: space-between; font-size: var(--t-xs); }
    summary { color: var(--link); font-size: var(--t-s); cursor: pointer; }
    table { margin-top: var(--s2); }
    @media (forced-colors: active) { .column { background: CanvasText; } .is-active .column { background: Highlight; } }
  `,
})
export class DownloadsChart {
  readonly history = input.required<readonly DailyDownloads[]>();
  readonly days = input(30);

  protected readonly active = signal<DailyDownloads | null>(null);
  protected readonly daily = computed(() => fillDays(this.history(), this.days(), new Date()));
  protected readonly newestFirst = computed(() => [...this.daily()].reverse());
  protected readonly total = computed(() => this.daily().reduce((sum, day) => sum + day.downloads, 0));
  protected readonly ceiling = computed(() => niceCeiling(Math.max(...this.daily().map((day) => day.downloads))));
  protected readonly summary = computed(() => {
    const best = this.daily().reduce((a, b) => (b.downloads > a.downloads ? b : a));
    return $localize`Column chart: ${this.total()}:TOTAL: downloads in the last ${this.days()}:DAYS: days, at most ${best.downloads}:MAXIMUM: in one day. The table below has every day.`;
  });
}
