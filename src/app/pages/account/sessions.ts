import { DOCUMENT, DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, ElementRef, inject, linkedSignal, signal, viewChild } from '@angular/core';
import { catchError, map, of } from 'rxjs';
import { AccountClient } from '../../core/api/account-client';
import { ApiError } from '../../core/api/api-error';
import { AccountSession } from '../../core/api/models';
import { PasswordAgain } from '../../core/forms/password-again';
import { Submission } from '../../core/forms/submission';
import { LoadStatus, load } from '../../core/util/load';
import { Failure } from '../../shared/failure';
import { FormError } from '../../shared/form-error';
import { TextField } from '../../shared/text-field';

/** The browsers that are signed in to the account. With a registry that cannot tell, which answers 404, there is nothing. */
@Component({
  selector: 'app-sessions',
  imports: [DatePipe, Failure, FormError, TextField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (shown()) {
      <h2 #title id="sessions-title" tabindex="-1" i18n>Where you are signed in</h2>
      <p i18n>Sign out the browsers that you no longer use. If you do not recognise one, change your password, which signs out every other browser at once.</p>
      <div role="status">
        @if (ended() === true) {
          <p class="notice notice--success" i18n>That browser was signed out.</p>
        } @else if (ended() === false) {
          <p class="notice" i18n>The registry did not find that session, so the list was updated.</p>
        }
      </div>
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
              <button type="submit" class="btn btn--danger" [disabled]="form.busy()" i18n>Sign out the browser of {{ chosen()?.createdAt | date: 'medium' }}</button>
              <button type="button" class="btn" [disabled]="form.busy()" (click)="cancel()" i18n>Cancel</button>
            </div>
          }
          <ul class="rows" aria-labelledby="sessions-title">
            @for (item of list; track item.id) {
              <li class="session" [attr.aria-current]="passwordAgain.asked() && item.id === chosen()?.id ? 'true' : null">
                <p>
                  <span i18n>Signed in on <time [attr.datetime]="item.createdAt">{{ item.createdAt | date: 'medium' }}</time></span>
                  @if (item.current) {
                    <span class="state state--success" i18n>This browser</span>
                  }
                  <span class="soft" i18n>Ends on <time [attr.datetime]="item.expiresAt">{{ item.expiresAt | date: 'mediumDate' }}</time>. Using it may extend that.</span>
                </p>
                @if (!item.current) {
                  <button type="button" class="btn btn--small" [id]="'end-' + item.id" [disabled]="form.busy()" (click)="choose($event, item)" i18n>
                    Sign out<span class="sr-only"> the browser of {{ item.createdAt | date: 'medium' }}</span>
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
    .session[aria-current] { box-shadow: inset 3px 0 var(--line-strong); padding-inline-start: var(--s3); }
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

  /** Nothing before the first answer, which may be that the registry has no such list; later, a reload hides nothing. */
  protected readonly shown = linkedSignal<LoadStatus, boolean>({
    source: this.sessions.status,
    computation: (status, previous) => (status === 'loading' ? !!previous?.value : status !== 'missing'),
  });

  /** The session to end, while the registry asks for the password. */
  protected readonly chosen = signal<AccountSession | null>(null);
  protected readonly passwordAgain = new PasswordAgain();
  protected readonly form = new Submission({
    password_required: 'password',
    invalid_credentials: 'password',
  });

  /** Whether the registry ended the last session that the person chose; false when it did not find that session. */
  protected readonly ended = signal<boolean | null>(null);
  private readonly document = inject(DOCUMENT);
  private readonly title = viewChild<ElementRef<HTMLElement>>('title');

  /** Something else on the page ended sessions. */
  reload(): void {
    this.ended.set(null);
    // The answer to a request on its way may still ask for the password, and that question names the chosen session.
    if (!this.form.busy()) this.forget();
    this.sessions.reload();
  }

  protected choose(event: MouseEvent, item: AccountSession): void {
    // The second click of a double click may fall on the next session, which moved up when the first one ended.
    if (event.detail <= 1) this.end(event, item);
  }

  protected end(event: Event, item: AccountSession | null): void {
    event.preventDefault();
    if (!item) return;
    this.ended.set(null);
    this.chosen.set(item);
    if (!this.form.accept({ password: this.passwordAgain.problem() })) return;
    const request = this.passwordAgain.watch(this.account.endSession(item.id, this.passwordAgain.sent())).pipe(
      map(() => true),
      catchError((cause: unknown) => {
        if (ApiError.from(cause).code === 'not_found') return of(false);
        throw cause;
      }),
    );
    this.form.send(request, (ended) => {
      this.chosen.set(null);
      this.ended.set(ended);
      this.sessions.reload();
      // The button that had the focus goes away with its session.
      this.title()?.nativeElement.focus();
    });
  }

  protected cancel(): void {
    const opener = this.document.getElementById(`end-${this.chosen()?.id}`);
    this.forget();
    opener?.focus();
  }

  private forget(): void {
    this.chosen.set(null);
    this.passwordAgain.reset();
    this.form.accept({});
  }
}
