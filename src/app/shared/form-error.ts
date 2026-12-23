import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** The problem of a whole form. It takes the focus when it appears, so nobody misses it. */
@Component({
  selector: 'app-form-error',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (message()) {
      <div class="notice notice--danger" role="alert" tabindex="-1" data-form-error>
        <p>{{ message() }}</p>
      </div>
    }
  `,
  styles: `:host:empty { display: none; }`,
})
export class FormError {
  readonly message = input.required<string | null>();
}
