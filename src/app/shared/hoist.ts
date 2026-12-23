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
        <span class="unit">
          <app-flag [character]="character" />
          <span class="letter">{{ character }}</span>
        </span>
      }
    }
  `,
  styles: `
    /* The flags hang from a halyard, which reaches both edges of whatever holds the hoist. */
    :host { position: relative; display: flex; min-height: calc(var(--flag, 2.5rem) + 28px); padding-top: 9px; }
    :host::before { content: ''; position: absolute; top: 0; inset-inline: calc(-1 * var(--rope, 0px)); border-top: 3px solid currentColor; }
    app-flag {
      position: relative;
      transform-origin: top;
      filter: drop-shadow(0 3px 5px rgb(13 27 51 / 0.16));
      animation: hoist var(--hoist) both;
    }
    app-flag::before { content: ''; position: absolute; bottom: 100%; inset-inline: 10%; height: 7px; border-inline: 2px solid currentColor; }
    .gap { flex: none; width: calc(var(--flag, 2.5rem) / 3); }
    .unit {
      display: grid;
      justify-items: center;
      gap: 0.3rem;
    }
    .unit + .unit { margin-left: 0.35rem; }
    .letter {
      padding: 0.05rem 0.32rem;
      border-radius: 4px;
      background: light-dark(rgb(13 27 51 / 0.12), rgb(255 199 44 / 0.16));
      color: light-dark(#0d1b33, #ffd766);
      font-family: var(--mono);
      font-size: 0.6875rem;
      font-weight: 700;
      line-height: 1.2;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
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
