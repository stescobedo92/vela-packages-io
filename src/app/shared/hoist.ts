import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { FlagView } from './flag';
import { flagOf } from './flags';

const MAX_FLAGS = 12;

/** A line of signal flags spelling a text. Each flag is hoisted once, when its letter appears. */
@Component({
  selector: 'app-hoist',
  imports: [FlagView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (character of characters(); track $index + character) {
      @if (character === ' ') {
        <span class="gap"></span>
      } @else {
        <app-flag [character]="character" />
      }
    }
  `,
  styles: `
    /* The flags hang from a halyard, which reaches both edges of whatever holds the hoist. */
    :host { position: relative; display: flex; min-height: calc(var(--flag, 2.5rem) + 9px); padding-top: 9px; }
    :host::before { content: ''; position: absolute; top: 0; inset-inline: calc(-1 * var(--rope, 0px)); border-top: 3px solid currentColor; }
    app-flag { position: relative; transform-origin: top; animation: hoist var(--hoist) both; }
    app-flag::before { content: ''; position: absolute; bottom: 100%; inset-inline: 10%; height: 7px; border-inline: 2px solid currentColor; }
    .gap { flex: none; width: calc(var(--flag, 2.5rem) / 3); }
    app-flag + app-flag { margin-left: 3px; }
    @keyframes hoist { from { transform: scaleY(0); } }
  `,
  host: { 'aria-hidden': 'true' },
})
export class Hoist {
  readonly text = input.required<string>();

  protected readonly characters = computed(() =>
    [...this.text().trim().toLowerCase()]
      .map((character) => (flagOf(character) ? character : ' '))
      .slice(0, MAX_FLAGS),
  );
}
