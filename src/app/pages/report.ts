import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AccountClient } from '../core/api/account-client';
import { ReportReason } from '../core/api/models';
import { Submission } from '../core/forms/submission';
import { FormError } from '../shared/form-error';
import { REPORT_LABELS } from '../shared/labels';
import { TextField } from '../shared/text-field';

const REASONS: readonly ReportReason[] = ['malware', 'vulnerability', 'copyright', 'impersonation', 'other'];

@Component({
  selector: 'app-report',
  imports: [RouterLink, FormError, TextField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="wrap page">
      <h1 i18n>Report <span class="mono break">{{ id() }}</span></h1>
      @if (sent()) {
        <div class="notice notice--success" role="status">
          <p class="notice__title" i18n>Report sent</p>
          <p i18n>The administrators of this registry will review it.</p>
          <p><a [routerLink]="['/packages', id()]" i18n>Go back to the package</a></p>
        </div>
      } @else {
        <p i18n>
          For problems that its administrators must act on. For bugs and questions, use the package's own repository.
        </p>
        <form class="form" novalidate (submit)="send($event)">
          <app-form-error [message]="form.message()" />
          <fieldset class="field" [attr.aria-describedby]="form.fields()['reason'] ? 'reason-error' : null">
            <legend i18n>What is wrong</legend>
            @for (option of reasons; track option.value; let first = $first) {
              <label class="choice">
                <input type="radio" name="reason" [value]="option.value" [checked]="reason() === option.value"
                  [attr.aria-invalid]="first && !!form.fields()['reason']" (change)="reason.set(option.value)" />
                <span>{{ option.label }}</span>
              </label>
            }
            @if (form.fields()['reason']; as error) {
              <p id="reason-error" class="field__error">{{ error }}</p>
            }
          </fieldset>
          <app-text-field inputId="report-message" label="What you found" i18n-label [rows]="6" [maxlength]="4000"
            hint="Say which version, and how to see the problem. Do not include passwords or keys." i18n-hint
            [(value)]="message" [error]="form.fields()['message']" />
          <div class="form__actions">
            <button type="submit" class="btn btn--main" [disabled]="form.busy()" i18n>Send report</button>
            <a class="btn btn--quiet" [routerLink]="['/packages', id()]" i18n>Cancel</a>
          </div>
        </form>
      }
    </div>
  `,
  styles: `
    .page { display: grid; gap: var(--s5); }
    .page > * { width: min(40rem, 100%); }
  `,
})
export class Report {
  private readonly account = inject(AccountClient);
  readonly id = input.required<string>();

  protected readonly reasons = REASONS.map((value) => ({ value, label: REPORT_LABELS[value] }));
  protected readonly reason = signal<ReportReason | null>(null);
  protected readonly message = signal('');
  protected readonly sent = signal(false);
  protected readonly form = new Submission();

  protected send(event: Event): void {
    event.preventDefault();
    const reason = this.reason();
    const message = this.message().trim();
    const complete = this.form.accept({
      reason: !reason && $localize`Choose one.`,
      message: !message && $localize`Describe what you found.`,
    });
    if (!complete || !reason) return;
    this.form.send(this.account.report(this.id(), reason, message), () => this.sent.set(true));
  }
}
