import { ElementRef, Injector, afterNextRender, inject, signal } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiError } from '../api/api-error';
import { describeError } from '../api/error-text';

export type FieldErrors = Readonly<Record<string, string>>;

/**
 * Sending a form: busy state, errors next to their field, and the focus on what needs attention.
 * `fieldOf` says which field an error code of the registry talks about. Create it in an injection context.
 */
export class Submission {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);

  readonly busy = signal(false);
  readonly fields = signal<FieldErrors>({});
  /** What concerns the whole form. */
  readonly message = signal<string | null>(null);

  constructor(private readonly fieldOf: Readonly<Record<string, string>> = {}) {}

  /** Shows the problems found in the browser. Returns true when there are none. */
  accept(problems: Readonly<Record<string, string | null | false | undefined>>): boolean {
    const found = Object.entries(problems).filter((entry): entry is [string, string] => !!entry[1]);
    this.message.set(null);
    this.fields.set(Object.fromEntries(found));
    if (found.length) this.focusProblem();
    return !found.length;
  }

  send<T>(request: Observable<T>, done: (value: T) => void): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.message.set(null);
    this.fields.set({});
    let last: T | undefined;
    request.subscribe({
      next: (value) => (last = value),
      error: (cause: unknown) => {
        this.busy.set(false);
        this.fail(ApiError.from(cause));
      },
      complete: () => {
        this.busy.set(false);
        done(last as T);
      },
    });
  }

  fail(error: ApiError): void {
    const field = this.fieldOf[error.code];
    if (field) this.fields.set({ [field]: describeError(error) });
    else if (Object.keys(error.fields).length) this.fields.set(error.fields);
    else this.message.set(describeError(error));
    this.focusProblem();
  }

  private focusProblem(): void {
    afterNextRender(
      () => {
        const field = this.host.querySelector<HTMLElement>('[aria-invalid="true"]');
        if (field) return field.focus();
        // The registry named a field that this form does not have.
        const rest = Object.values(this.fields());
        if (!this.message() && rest.length) this.message.set(rest.join(' '));
        this.host.querySelector<HTMLElement>('[data-form-error]')?.focus();
      },
      { injector: this.injector },
    );
  }
}
