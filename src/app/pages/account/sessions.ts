import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { AccountClient } from '../../core/api/account-client';
import { AccountSession } from '../../core/api/models';
import { PasswordAgain } from '../../core/forms/password-again';
import { Submission } from '../../core/forms/submission';
import { load } from '../../core/util/load';
import { Failure } from '../../shared/failure';
import { FormError } from '../../shared/form-error';
import { TextField } from '../../shared/text-field';

/** The browsers that are signed in to the account. With a registry that cannot tell, which answers 404, there is nothing. */
@Component({
  selector: 'app-sessions',
  imports: [DatePipe, Failure, FormError, TextField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (sessions.status() !== 'missing') {
      <h2 id="sessions-title" i18n>Where you are signed in</h2>
      <p i18n>Sign out what you do not recognise. To sign out everything else at once, change your password.</p>
      @if (sessions.error(); as error) {
        <app-failure [error]="error" (retry)="sessions.reload()" />
      } @else if (sessions.value(); as list) {
        <form class="form" novalidate aria-labelledby="sessions-title" (submit)="end($event, chosen())">
          <app-form-error [message]="form.message()" />
          @if (passwordAgain.asked()) {
            <app-text-field inputId="session-password" label="Password" i18n-label type="password" autocomplete="current-password"
              hint="It is needed when some minutes have passed since you signed in." i18n-hint
              [(value)]="passwordAgain.value" [error]="form.fields()['password']" />
            <div class="form__actions">
              <button type="submit" class="btn btn--danger" [disabled]="form.busy()" i18n>Sign out that browser</button>
              <button type="button" class="btn" (click)="cancel()" i18n>Cancel</button>
            </div>
          }
          <ul class="rows" aria-labelledby="sessions-title">
            @for (item of list; track item.id) {
              <li class="session" [class.is-chosen]="passwordAgain.asked() && item.id === chosen()?.id">
                <p>
                  <span i18n>Signed in on <time [attr.datetime]="item.createdAt">{{ item.createdAt | date: 'medium' }}</time></span>
                  @if (item.current) {
                    <span class="state state--success" i18n>This browser</span>
                  }
                  <span class="soft" i18n>Ends on <time [attr.datetime]="item.expiresAt">{{ item.expiresAt | date: 'mediumDate' }}</time> at the latest</span>
                </p>
                @if (!item.current) {
                  <button type="button" class="btn btn--small" [disabled]="form.busy()" (click)="end($event, item)">
                    <ng-container i18n>Sign out</ng-container><span class="sr-only" i18n>&nbsp;the browser of {{ item.createdAt | date: 'medium' }}</span>
                  </button>
                }
              </li>
            }
          </ul>
        </form>
      } @else {
        <p class="soft" role="status" i18n>Loading your sessions…</p>
      }
    }
  `,
  styles: `
    .session { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: var(--s4); padding-block: var(--s3); }
    .session p { display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--s1) var(--s3); }
    .session .soft { flex-basis: 100%; font-size: var(--t-s); }
    .is-chosen { box-shadow: inset 3px 0 var(--line-strong); padding-inline-start: var(--s3); }
    p { max-width: 44rem; }
  `,
})
export class Sessions {
  private readonly account = inject(AccountClient);

  protected readonly sessions = load(
    () => true,
    () => this.account.sessions(),
    { keepPrevious: true },
  );

  protected readonly chosen = signal<AccountSession | null>(null);
  protected readonly passwordAgain = new PasswordAgain();
  protected readonly form = new Submission({
    password_required: 'password',
    invalid_credentials: 'password',
  });

  reload(): void {
    this.sessions.reload();
  }

  protected end(event: Event, item: AccountSession | null): void {
    event.preventDefault();
    if (!item) return;
    this.chosen.set(item);
    if (!this.form.accept({ password: this.passwordAgain.problem() })) return;
    const request = this.account.endSession(item.id, this.passwordAgain.sent());
    this.form.send(this.passwordAgain.watch(request), () => {
      this.chosen.set(null);
      this.reload();
    });
  }

  protected cancel(): void {
    this.chosen.set(null);
    this.passwordAgain.reset();
    this.form.accept({});
  }
}
