import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, signal } from '@angular/core';
import { Icon } from './icon';

/** Copies a text and says so, on screen and to screen readers. */
@Component({
  selector: 'app-copy',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button type="button" class="btn" [class.btn--main]="main()" [class.btn--small]="!main()" [attr.aria-label]="label()" (click)="copy()">
      <app-icon [name]="state() === 'copied' ? 'check' : 'copy'" />
      <span class="text">
        @switch (state()) {
          @case ('copied') { <ng-container i18n>Copied</ng-container> }
          @case ('failed') { <ng-container i18n>Copy failed</ng-container> }
          @default { <ng-container i18n>Copy</ng-container> }
        }
      </span>
    </button>
    <span class="sr-only" role="status">
      @if (state() === 'copied') { <ng-container i18n>Copied to the clipboard</ng-container> }
      @if (state() === 'failed') { <ng-container i18n>The browser did not allow copying. Select the text and copy it.</ng-container> }
    </span>
  `,
  styles: `
    :host { display: inline-block; position: relative; flex: none; }
    .btn { width: 100%; min-width: 6.5rem; }
    .btn--small { min-width: 5.75rem; }
  `,
})
export class CopyButton {
  readonly text = input.required<string>();
  /** What is copied, for people who cannot see where the button is. */
  readonly label = input.required<string>();
  readonly main = input(false);

  protected readonly state = signal<'idle' | 'copied' | 'failed'>('idle');
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  protected async copy(): Promise<void> {
    clearTimeout(this.timer);
    this.state.set((await writeText(this.text())) ? 'copied' : 'failed');
    this.timer = setTimeout(() => this.state.set('idle'), 2500);
  }
}

async function writeText(text: string): Promise<boolean> {
  try {
    // Missing on plain http, except on localhost.
    if (!navigator.clipboard) return false;
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
