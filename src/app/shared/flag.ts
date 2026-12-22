import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { flagOf } from './flags';

/** A signal flag. Decoration: the text it stands for is always next to it. */
@Component({
  selector: 'app-flag',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (flag(); as flag) {
      <svg viewBox="-1 -1 62 62" [class.pennant]="flag.pennant">
        <g>
          @for (shape of flag.shapes; track $index) {
            <path [attr.d]="shape.path" [attr.class]="shape.color" />
          }
        </g>
        <path class="edge" [attr.d]="flag.edge" />
      </svg>
    }
  `,
  styles: `
    :host { display: block; flex: none; width: var(--flag, 2.5rem); aspect-ratio: 1; }
    svg { width: 100%; height: 100%; }
    .pennant g { clip-path: polygon(0 0, 100% 25%, 100% 75%, 0 100%); }
    .blue { fill: var(--flag-blue); }
    .red { fill: var(--flag-red); }
    .yellow { fill: var(--flag-yellow); }
    .white { fill: var(--flag-white); }
    .ink { fill: var(--flag-ink); }
    .edge { fill: none; stroke: var(--flag-ink); stroke-width: 1; stroke-opacity: 0.35; vector-effect: non-scaling-stroke; }
  `,
  host: { 'aria-hidden': 'true' },
})
export class FlagView {
  readonly character = input.required<string>();
  protected readonly flag = computed(() => flagOf(this.character()));
}
