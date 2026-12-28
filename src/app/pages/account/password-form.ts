import { ChangeDetectionStrategy, Component, inject, output, signal } from '@angular/core';
import { AccountClient } from '../../core/api/account-client';
import { Session } from '../../core/auth/session';
import { passwordProblem } from '../../core/forms/rules';
import { Submission } from '../../core/forms/submission';
import { FormError } from '../../shared/form-error';
import { TextField } from '../../shared/text-field';

@Component({
  selector: 'app-password-form',
  imports: [FormError, TextField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 id="password-title" i18n>Password</h2>
    <form class="form" novalidate aria-labelledby="password-title" (submit)="save($event)">
      <!-- Tells password managers which account this is. -->
      <input class="sr-only" type="text" autocomplete="username" [value]="session.user()?.handle" readonly tabindex="-1" aria-hidden="true" />
      <app-form-error [message]="form.message()" />
      <app-text-field inputId="current-password" label="Current password" i18n-label type="password" autocomplete="current-password"
        [(value)]="current" [error]="form.fields()['currentPassword']" />
      <app-text-field inputId="new-password" label="New password" i18n-label type="password" autocomplete="new-password"
        hint="At least 10 characters." i18n-hint
        [(value)]="next" [error]="form.fields()['newPassword']" />
      <label class="choice">
        <input #revoke type="checkbox" name="revoke-api-keys" [checked]="revokeKeys()" (change)="revokeKeys.set(revoke.checked)" />
        <span i18n>Also delete my API keys. Keep this on if somebody else may know your password.</span>
      </label>
      <div class="form__actions">
        <button type="submit" class="btn" [disabled]="form.busy()" i18n>Change password</button>
        <span role="status">
          @if (saved()) {
            <span class="success" i18n>Password changed. Every other browser was signed out.</span>
          }
        </span>
      </div>
    </form>
  `,
})
export class PasswordForm {
  private readonly account = inject(AccountClient);
  protected readonly session = inject(Session);
  /** A new password ends the other sessions of the account. */
  readonly changed = output<void>();

  protected readonly current = signal('');
  protected readonly next = signal('');
  /** On by default: a key that somebody made with the old password would keep publishing. */
  protected readonly revokeKeys = signal(true);
  protected readonly saved = signal(false);
  protected readonly form = new Submission({
    invalid_credentials: 'currentPassword',
    weak_password: 'newPassword',
  });

  protected save(event: Event): void {
    event.preventDefault();
    this.saved.set(false);
    const user = this.session.user();
    const complete = this.form.accept({
      currentPassword: !this.current() && $localize`Enter your current password.`,
      newPassword: passwordProblem(this.next(), user?.handle ?? '', user?.email ?? ''),
    });
    if (!complete) return;
    const request = this.account.changePassword(this.current(), this.next(), this.revokeKeys());
    this.form.send(request, () => {
      this.current.set('');
      this.next.set('');
      this.revokeKeys.set(true);
      this.saved.set(true);
      this.changed.emit();
    });
  }
}
