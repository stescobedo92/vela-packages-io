import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ApiError } from '../core/api/api-error';
import { Session } from '../core/auth/session';
import { Submission } from '../core/forms/submission';
import { SiteInfo } from '../core/site';
import { internalPath } from '../core/util/urls';
import { FormError } from '../shared/form-error';
import { TextField } from '../shared/text-field';

@Component({
  selector: 'app-login',
  imports: [RouterLink, FormError, TextField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="wrap page">
      <h1 i18n>Sign in</h1>
      @if (session.expired()) {
        <p class="notice" role="status" i18n>Your session ended. Sign in again to continue where you were.</p>
      }
      <form class="form" novalidate (submit)="send($event)">
        <app-form-error [message]="form.message()" />
        @if (!needsCode()) {
          <app-text-field
            inputId="login" label="User name or email" i18n-label autocomplete="username" [mono]="true"
            [(value)]="login" [error]="form.fields()['login']" />
          <app-text-field
            inputId="password" label="Password" i18n-label type="password" autocomplete="current-password"
            [(value)]="password" [error]="form.fields()['password']" />
        } @else {
          <app-text-field
            inputId="code" label="Authentication code" i18n-label autocomplete="one-time-code" [mono]="true"
            hint="The six digits in your authenticator app, or one of your recovery codes." i18n-hint
            [(value)]="code" [error]="form.fields()['code']" />
        }
        <div class="form__actions">
          <button type="submit" class="btn btn--main" [disabled]="form.busy()" i18n>Sign in</button>
          @if (needsCode()) {
            <button type="button" class="btn btn--quiet" (click)="restart()" i18n>Use another account</button>
          }
        </div>
      </form>
      @if (!needsCode()) {
        @if (info.site()?.registration === 'open') {
          <p i18n>No account yet? <a routerLink="/register" [queryParams]="{ returnUrl: returnUrl() }">Register</a></p>
        }
        <p class="soft small" i18n>
          Forgot your password? This registry does not send email. Ask its administrator to set a new one.
        </p>
      }
    </div>
  `,
  styles: `
    .page { display: grid; gap: var(--s5); justify-content: start; }
    .form, p { width: min(28rem, calc(100vw - 2 * var(--gutter))); }
  `,
})
export class Login {
  private readonly router = inject(Router);
  protected readonly session = inject(Session);
  protected readonly info = inject(SiteInfo);
  readonly returnUrl = input<string>();

  protected readonly login = signal('');
  protected readonly password = signal('');
  protected readonly code = signal('');
  protected readonly needsCode = signal(false);
  protected readonly form = new Submission({ invalid_code: 'code' });

  protected send(event: Event): void {
    event.preventDefault();
    const login = this.login().trim();
    const code = this.code().replace(/\s/g, '');
    const complete = this.form.accept({
      login: !login && $localize`Enter your user name or email.`,
      password: !this.password() && $localize`Enter your password.`,
      code: this.needsCode() && !code && $localize`Enter the code.`,
    });
    if (!complete || this.form.busy()) return;

    this.form.busy.set(true);
    this.session.login({ login, password: this.password(), ...(code ? { code } : {}) }).subscribe({
      next: () => void this.router.navigateByUrl(internalPath(this.returnUrl(), '/account/packages')),
      error: (cause: unknown) => {
        this.form.busy.set(false);
        const error = ApiError.from(cause);
        if (error.code === 'two_factor_required') {
          this.needsCode.set(true);
          setTimeout(() => document.getElementById('code')?.focus());
        } else {
          this.form.fail(error);
        }
      },
    });
  }

  protected restart(): void {
    this.needsCode.set(false);
    this.password.set('');
    this.code.set('');
    this.form.accept({});
  }
}
