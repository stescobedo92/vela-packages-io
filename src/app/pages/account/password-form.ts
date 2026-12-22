import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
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
      <div class="form__actions">
        <button type="submit" class="btn" [disabled]="form.busy()" i18n>Change password</button>
        <span role="status">
          @if (saved()) {
            <span class="success" i18n>Password changed</span>
          }
        </span>
      </div>
    </form>
  `,
})
export class PasswordForm {
  private readonly account = inject(AccountClient);
  protected readonly session = inject(Session);

  protected readonly current = signal('');
  protected readonly next = signal('');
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
    this.form.send(this.account.changePassword(this.current(), this.next()), () => {
      this.current.set('');
      this.next.set('');
      this.saved.set(true);
    });
  }
}
