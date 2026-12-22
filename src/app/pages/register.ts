import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Session } from '../core/auth/session';
import { emailProblem, handleProblem, passwordProblem } from '../core/forms/rules';
import { Submission } from '../core/forms/submission';
import { SiteInfo } from '../core/site';
import { internalPath } from '../core/util/urls';
import { FormError } from '../shared/form-error';
import { TextField } from '../shared/text-field';

@Component({
  selector: 'app-register',
  imports: [RouterLink, FormError, TextField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="wrap page">
      <h1 i18n>Register</h1>
      @if (info.site()?.registration === 'closed') {
        <div class="notice">
          <p class="notice__title" i18n>This registry does not accept new accounts</p>
          <p i18n>Ask its administrator for one. You do not need an account to search and install packages.</p>
        </div>
      } @else {
        <p i18n>You need an account to publish packages, not to install them.</p>
        <form class="form" novalidate (submit)="send($event)">
          <app-form-error [message]="form.message()" />
          <app-text-field
            inputId="handle" label="User name" i18n-label autocomplete="username" [mono]="true" [maxlength]="39"
            hint="Public, and permanent. Lower-case letters, digits and hyphens." i18n-hint
            [value]="handle()" (valueChange)="handle.set($event.toLowerCase())" [error]="form.fields()['handle']" />
          <app-text-field
            inputId="email" label="Email" i18n-label type="email" autocomplete="email"
            hint="Only the administrators of this registry can see it." i18n-hint
            [(value)]="email" [error]="form.fields()['email']" />
          <app-text-field
            inputId="password" label="Password" i18n-label type="password" autocomplete="new-password"
            hint="At least 10 characters." i18n-hint
            [(value)]="password" [error]="form.fields()['password']" />
          <div class="form__actions">
            <button type="submit" class="btn btn--main" [disabled]="form.busy()" i18n>Create account</button>
          </div>
        </form>
      }
      <p i18n>Already registered? <a routerLink="/login" [queryParams]="{ returnUrl: returnUrl() }">Sign in</a></p>
    </div>
  `,
  styles: `
    .page { display: grid; gap: var(--s5); justify-content: start; }
    .form, p, .notice { width: min(28rem, calc(100vw - 2 * var(--gutter))); }
    .notice p { width: auto; }
  `,
})
export class Register {
  private readonly router = inject(Router);
  private readonly session = inject(Session);
  protected readonly info = inject(SiteInfo);
  readonly returnUrl = input<string>();

  protected readonly handle = signal('');
  protected readonly email = signal('');
  protected readonly password = signal('');
  protected readonly form = new Submission({
    handle_taken: 'handle',
    invalid_email: 'email',
    weak_password: 'password',
  });

  protected send(event: Event): void {
    event.preventDefault();
    const handle = this.handle().trim();
    const email = this.email().trim();
    const password = this.password();
    const complete = this.form.accept({
      handle: handleProblem(handle),
      email: emailProblem(email),
      password: passwordProblem(password, handle, email),
    });
    if (!complete) return;
    this.form.send(this.session.register({ handle, email, password }), () => {
      void this.router.navigateByUrl(internalPath(this.returnUrl(), '/upload'));
    });
  }
}
