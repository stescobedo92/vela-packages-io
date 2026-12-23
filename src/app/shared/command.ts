import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { CopyButton } from './copy-button';

/** One or more commands, ready to copy. */
@Component({
  selector: 'app-command',
  imports: [CopyButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <pre><code>{{ text() }}</code></pre>
    <app-copy [text]="text()" [label]="label()" [main]="main()" />
  `,
  styles: `
    :host {
      display: flex; align-items: center; gap: var(--s3); padding: var(--s3) var(--s3) var(--s3) var(--s4);
      border: 1px solid var(--terminal-line); border-radius: var(--r-block); background: var(--terminal); color: var(--terminal-ink);
    }
    pre { flex: 1; min-width: 0; padding-block: var(--s2); font-size: var(--t-s); line-height: 1.6; white-space: pre-wrap; overflow-wrap: anywhere; }
    app-copy { align-self: start; }
    @media (max-width: 40rem) {
      :host { flex-direction: column; align-items: stretch; gap: var(--s2); }
      app-copy { align-self: end; }
    }
  `,
})
export class Command {
  readonly text = input.required<string>();
  readonly label = input.required<string>();
  readonly main = input(false);
}
