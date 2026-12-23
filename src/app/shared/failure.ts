import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { ApiError } from '../core/api/api-error';
import { describeError } from '../core/api/error-text';

/** A failed request, where its result should have been. */
@Component({
  selector: 'app-failure',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p class="notice__title">{{ title() }}</p>
    <p>{{ text() }}</p>
    @if (retryable()) {
      <p><button type="button" class="btn btn--small" (click)="retry.emit()" i18n>Try again</button></p>
    }
  `,
  host: { class: 'notice notice--danger', role: 'alert' },
})
export class Failure {
  readonly title = input($localize`This could not be loaded`);
  readonly error = input.required<ApiError>();
  readonly retryable = input(true);
  readonly retry = output<void>();
  protected readonly text = computed(() => describeError(this.error()));
}
