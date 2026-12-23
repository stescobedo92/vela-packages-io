import { ChangeDetectionStrategy, Component, computed, input, model, signal } from '@angular/core';

/** A labelled text control with its hint and its error, connected for assistive technology. */
@Component({
  selector: 'app-text-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <label [for]="inputId()">
      {{ label() }}
      @if (optional()) {
        <span class="optional" i18n>(optional)</span>
      }
    </label>
    @if (hint()) {
      <p class="field__hint" [id]="inputId() + '-hint'">{{ hint() }}</p>
    }
    @if (rows()) {
      <textarea
        #area
        class="input"
        [id]="inputId()"
        [name]="name() || inputId()"
        [rows]="rows()"
        [value]="value()"
        [attr.maxlength]="maxlength()"
        [attr.aria-required]="!optional()"
        [attr.aria-invalid]="!!error()"
        [attr.aria-describedby]="description()"
        (input)="value.set(area.value)"
      ></textarea>
    } @else {
      <span class="line">
        <input
          #box
          class="input"
          [class.mono]="mono()"
          [id]="inputId()"
          [name]="name() || inputId()"
          [type]="type() === 'password' && shown() ? 'text' : type()"
          [value]="value()"
          [attr.autocomplete]="autocomplete()"
          [attr.inputmode]="inputmode()"
          [attr.maxlength]="maxlength()"
          [attr.placeholder]="placeholder()"
          [attr.autocapitalize]="plain() ? 'none' : null"
          [attr.autocorrect]="plain() ? 'off' : null"
          [attr.spellcheck]="plain() ? 'false' : null"
          [attr.aria-required]="!optional()"
          [attr.aria-invalid]="!!error()"
          [attr.aria-describedby]="description()"
          (input)="value.set(box.value)"
        />
        @if (type() === 'password') {
          <button type="button" class="btn" [attr.aria-controls]="inputId()" (click)="shown.set(!shown())">
            @if (shown()) {
              <ng-container i18n>Hide</ng-container>
            } @else {
              <ng-container i18n>Show</ng-container>
            }
            <span class="sr-only" i18n>password</span>
          </button>
        }
      </span>
    }
    @if (error()) {
      <p class="field__error" [id]="inputId() + '-error'">{{ error() }}</p>
    }
  `,
  styles: `
    .optional { color: var(--ink-soft); font-weight: 400; }
    .line { display: flex; gap: var(--s2); }
    .line .input { flex: 1; min-width: 0; }
    .line .btn { flex: none; min-width: 4.5rem; min-height: 2.75rem; }
  `,
  host: { class: 'field' },
})
export class TextField {
  /** Not `id`: Angular would leave that attribute on the host too, and the label would point at the host. */
  readonly inputId = input.required<string>();
  readonly label = input.required<string>();
  readonly value = model('');
  readonly name = input('');
  readonly type = input<'text' | 'email' | 'password' | 'url'>('text');
  readonly hint = input<string>();
  readonly error = input<string>();
  readonly optional = input(false);
  /** Lines of a multi-line control; 0 is a single line. */
  readonly rows = input(0);
  readonly maxlength = input<number | null>(null);
  readonly autocomplete = input<string>('off');
  readonly inputmode = input<string | null>(null);
  readonly placeholder = input<string | null>(null);
  readonly mono = input(false);

  protected readonly shown = signal(false);
  /** Names, addresses and codes are not prose: no capitals and no spelling marks. */
  protected readonly plain = computed(() => this.type() !== 'text' || this.mono());
  protected readonly description = computed(
    () =>
      [this.hint() && `${this.inputId()}-hint`, this.error() && `${this.inputId()}-error`]
        .filter(Boolean)
        .join(' ') || null,
  );
}
