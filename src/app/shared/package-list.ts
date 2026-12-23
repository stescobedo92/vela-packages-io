import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { PackageSummary } from '../core/api/models';
import { PackageRow } from './package-row';

/** Cards of packages, and skeleton cards of the same height while they load, so nothing moves when they arrive. */
@Component({
  selector: 'app-package-list',
  imports: [PackageRow],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (packages(); as packages) {
      <ul class="rows">
        @for (item of packages; track item.id) {
          <li><app-package-row [package]="item" [compact]="compact()" /></li>
        }
      </ul>
    } @else {
      <div class="rows" aria-busy="true">
        <span class="sr-only" role="status" i18n>Loading packages</span>
        @for (row of bones(); track $index) {
          <div class="bones" [class.compact]="compact()">
            <span class="bone flag"></span>
            <span class="lines"><span class="bone name"></span><span class="bone"></span></span>
          </div>
        }
      </div>
    }
  `,
  styles: `
    .bones {
      display: flex;
      gap: var(--s4);
      height: 7.5rem;
      padding: var(--s4);
      border: 1px solid var(--line);
      border-radius: var(--r-block);
      background: var(--raised);
    }
    .bones.compact {
      height: 6.1rem;
      padding: 0.85rem var(--s4);
    }
    .flag { flex: none; width: 3.4rem; height: 3.4rem; border-radius: 10px; }
    .compact .flag { width: 2.7rem; height: 2.7rem; border-radius: 8px; }
    .lines { display: grid; flex: 1; align-content: start; gap: var(--s2); max-width: 34rem; }
    .name { width: 40%; }
  `,
})
export class PackageList {
  readonly packages = input.required<readonly PackageSummary[] | undefined>();
  readonly compact = input(false);
  readonly expected = input(6);
  protected readonly bones = () => Array.from({ length: this.expected() });
}
