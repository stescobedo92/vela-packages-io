import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AccountClient } from '../../core/api/account-client';
import { ApiError } from '../../core/api/api-error';
import { describeError } from '../../core/api/error-text';
import { Invitation } from '../../core/api/models';
import { load } from '../../core/util/load';
import { DateText } from '../../shared/date-text';
import { Failure } from '../../shared/failure';

@Component({
  selector: 'app-invitations',
  imports: [RouterLink, DateText, Failure],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="page__head">
      <h1 i18n>Invitations</h1>
      <p i18n>Owners of a package can publish its versions, unlist them and invite others.</p>
    </header>
    <div role="status">
      @if (answered(); as text) {
        <p class="notice notice--success">{{ text }}</p>
      }
    </div>
    @if (problem(); as text) {
      <div class="notice notice--danger" role="alert"><p>{{ text }}</p></div>
    }
    @if (invitations.error(); as error) {
      <app-failure [error]="error" (retry)="invitations.reload()" />
    } @else if (invitations.value(); as list) {
      @if (list.length) {
        <ul class="rows">
          @for (item of list; track item.packageId) {
            <li>
              <p i18n>
                <a [routerLink]="['/profiles', item.invitedBy]">{{ item.invitedBy }}</a> invited you to own
                <a class="mono break" [routerLink]="['/packages', item.packageId]">{{ item.packageId }}</a>
                on <app-date [value]="item.createdAt" />.
              </p>
              <p class="form__actions">
                <button type="button" class="btn btn--small btn--main" [disabled]="busy()" (click)="answer(item, 'accept')">
                  <ng-container i18n>Accept</ng-container><span class="sr-only">&nbsp;{{ item.packageId }}</span>
                </button>
                <button type="button" class="btn btn--small" [disabled]="busy()" (click)="answer(item, 'decline')">
                  <ng-container i18n>Decline</ng-container><span class="sr-only">&nbsp;{{ item.packageId }}</span>
                </button>
              </p>
            </li>
          }
        </ul>
      } @else {
        <p i18n>You have no pending invitations.</p>
      }
    } @else {
      <p class="soft" role="status" i18n>Loading your invitations…</p>
    }
  `,
  styles: `
    li { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--s3); padding-block: var(--s4); }
    .notice { margin-bottom: var(--s4); }
  `,
})
export class Invitations {
  private readonly account = inject(AccountClient);
  protected readonly invitations = load(
    () => true,
    () => this.account.invitations(),
    { keepPrevious: true },
  );
  protected readonly busy = signal(false);
  protected readonly answered = signal<string | null>(null);
  protected readonly problem = signal<string | null>(null);

  protected answer({ packageId }: Invitation, answer: 'accept' | 'decline'): void {
    this.busy.set(true);
    this.problem.set(null);
    this.account.answerInvitation(packageId, answer).subscribe({
      complete: () => {
        this.busy.set(false);
        this.answered.set(
          answer === 'accept'
            ? $localize`You are now an owner of ${packageId}:ID:.`
            : $localize`You declined to own ${packageId}:ID:.`,
        );
        this.invitations.reload();
      },
      error: (cause: unknown) => {
        this.busy.set(false);
        this.problem.set(describeError(ApiError.from(cause)));
      },
    });
  }
}
