import { ChangeDetectionStrategy, Component, computed, inject, output, signal } from '@angular/core';
import { encode } from 'uqr';
import { AccountClient } from '../../core/api/account-client';
import { TwoFactorSetup } from '../../core/api/models';
import { Session } from '../../core/auth/session';
import { PasswordAgain } from '../../core/forms/password-again';
import { Submission } from '../../core/forms/submission';
import { CopyButton } from '../../shared/copy-button';
import { FormError } from '../../shared/form-error';
import { TextField } from '../../shared/text-field';

@Component({
  selector: 'app-two-factor',
  imports: [CopyButton, FormError, TextField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 id="two-factor-title" i18n>Two-factor sign-in</h2>
    @if (recoveryCodes(); as codes) {
      <div class="notice notice--success" role="status">
        <p class="notice__title" i18n>Two-factor sign-in is on</p>
        <p i18n>
          Save these recovery codes now; they are not shown again. Each one signs you in once if you lose your phone.
        </p>
        <ul class="codes" aria-label="Recovery codes" i18n-aria-label>
          @for (code of codes; track code) {
            <li>{{ code }}</li>
          }
        </ul>
        <p class="form__actions">
          <app-copy [text]="codes.join('\n')" label="Copy the recovery codes" i18n-label />
          <button type="button" class="btn btn--small" (click)="recoveryCodes.set(null)" i18n>I saved them</button>
        </p>
      </div>
    } @else if (session.user()?.twoFactorEnabled) {
      <p i18n>It is on: signing in asks for a code from your authenticator app.</p>
      <form class="form" novalidate aria-labelledby="two-factor-title" (submit)="disable($event)">
        <app-form-error [message]="form.message()" />
        <app-text-field inputId="off-password" label="Password" i18n-label type="password" autocomplete="current-password"
          [(value)]="password" [error]="form.fields()['password']" />
        <app-text-field inputId="off-code" label="Authentication or recovery code" i18n-label autocomplete="one-time-code" [mono]="true"
          [(value)]="code" [error]="form.fields()['code']" />
        <div class="form__actions">
          <button type="submit" class="btn btn--danger" [disabled]="form.busy()" i18n>Turn off two-factor sign-in</button>
        </div>
      </form>
    } @else if (setup(); as setup) {
      <form class="form" novalidate aria-labelledby="two-factor-title" (submit)="enable($event)">
        <p i18n>Scan this image with an authenticator app, or type the key into it.</p>
        <svg class="qr" [attr.viewBox]="qr().box" role="img" aria-label="QR code with the key below" i18n-aria-label>
          <path [attr.d]="qr().path" />
        </svg>
        <div class="key">
          <code class="break">{{ setup.secret }}</code>
          <app-copy [text]="setup.secret" label="Copy the key" i18n-label />
        </div>
        <app-form-error [message]="form.message()" />
        <app-text-field inputId="on-code" label="Code that the app shows" i18n-label autocomplete="one-time-code" inputmode="numeric" [mono]="true"
          [(value)]="code" [error]="form.fields()['code']" />
        @if (passwordAgain.asked()) {
          <app-text-field inputId="on-password" label="Password" i18n-label type="password" autocomplete="current-password"
            hint="It is needed when some minutes have passed since you signed in." i18n-hint
            [(value)]="passwordAgain.value" [error]="form.fields()['password']" />
        }
        <div class="form__actions">
          <button type="submit" class="btn btn--main" [disabled]="form.busy()" i18n>Turn on</button>
          <button type="button" class="btn" [disabled]="form.busy()" (click)="cancel()" i18n>Cancel</button>
        </div>
      </form>
    } @else {
      <p i18n>
        It is off. Turn it on so that a stolen password is not enough to publish under your name.
      </p>
      <app-form-error [message]="form.message()" />
      <p><button type="button" class="btn" [disabled]="form.busy()" (click)="start()" i18n>Set up two-factor sign-in</button></p>
    }
  `,
  styles: `
    .qr { width: 12rem; height: 12rem; background: #fff; }
    .qr path { fill: #000; }
    .key { display: flex; flex-wrap: wrap; align-items: center; gap: var(--s3); }
    .codes {
      display: grid; grid-template-columns: repeat(auto-fill, minmax(min(36ch, 100%), 1fr)); gap: var(--s2) var(--s4);
      padding: 0; list-style: none; font: var(--t-s) / 1.55 var(--mono); overflow-wrap: anywhere;
    }
    p { max-width: 44rem; }
  `,
})
export class TwoFactor {
  private readonly account = inject(AccountClient);
  protected readonly session = inject(Session);
  /** Turning it on or off ends the other sessions of the account. */
  readonly changed = output<void>();

  protected readonly setup = signal<TwoFactorSetup | null>(null);
  protected readonly recoveryCodes = signal<readonly string[] | null>(null);
  protected readonly password = signal('');
  protected readonly code = signal('');
  protected readonly passwordAgain = new PasswordAgain();
  protected readonly form = new Submission({
    invalid_code: 'code',
    invalid_credentials: 'password',
    password_required: 'password',
  });

  protected readonly qr = computed(() => drawQr(this.setup()?.otpauthUri ?? ''));

  protected start(): void {
    this.form.send(this.account.startTwoFactor(), (setup) => {
      this.setup.set(setup);
      this.code.set('');
    });
  }

  protected cancel(): void {
    this.setup.set(null);
    this.passwordAgain.reset();
    this.form.accept({});
  }

  protected enable(event: Event): void {
    event.preventDefault();
    const code = this.code().replace(/\s/g, '');
    const complete = this.form.accept({
      code: !/^\d{6}$/.test(code) && $localize`Enter the six digits.`,
      password: this.passwordAgain.problem(),
    });
    if (!complete) return;
    const request = this.account.enableTwoFactor(code, this.passwordAgain.sent());
    this.form.send(this.passwordAgain.watch(request), ({ recoveryCodes }) => {
      this.setup.set(null);
      this.code.set('');
      this.recoveryCodes.set(recoveryCodes);
      this.session.patch({ twoFactorEnabled: true });
      this.changed.emit();
    });
  }

  protected disable(event: Event): void {
    event.preventDefault();
    const complete = this.form.accept({
      password: !this.password() && $localize`Enter your password.`,
      code: !this.code().trim() && $localize`Enter a code.`,
    });
    if (!complete) return;
    this.form.send(this.account.disableTwoFactor(this.password(), this.code().trim()), () => {
      this.password.set('');
      this.code.set('');
      this.session.patch({ twoFactorEnabled: false });
      this.changed.emit();
    });
  }
}

/** One path with a square per dark module, inside the four modules of white that readers need. */
function drawQr(text: string): { box: string; path: string } {
  if (!text) return { box: '0 0 1 1', path: '' };
  const { size, data } = encode(text, { ecc: 'M', border: 4 });
  const path = data
    .flatMap((row, y) => row.map((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : '')))
    .join('');
  return { box: `0 0 ${size} ${size}`, path };
}
