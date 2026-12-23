import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AccountClient } from '../../core/api/account-client';
import { ApiError } from '../../core/api/api-error';
import { describeError } from '../../core/api/error-text';
import { Session } from '../../core/auth/session';
import { handleProblem } from '../../core/forms/rules';
import { Submission } from '../../core/forms/submission';
import { load } from '../../core/util/load';
import { Confirm } from '../../shared/confirm';
import { DateText } from '../../shared/date-text';
import { Failure } from '../../shared/failure';
import { FormError } from '../../shared/form-error';
import { TextField } from '../../shared/text-field';

@Component({
  selector: 'app-owners-editor',
  imports: [RouterLink, DateText, Failure, FormError, TextField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 id="owners-title" i18n>Owners</h2>
    @if (owners.error(); as error) {
      <app-failure [error]="error" (retry)="owners.reload()" />
    } @else {
      <ul class="rows">
        @for (owner of owners.value(); track owner.handle) {
          <li>
            <span>
              <a class="mono" [routerLink]="['/profiles', owner.handle]">{{ owner.handle }}</a>
              @if (owner.displayName) {
                <span class="soft">&nbsp;{{ owner.displayName }}</span>
              }
            </span>
            @if (editable() && owners.value()!.length > 1) {
              <button type="button" class="btn btn--small btn--danger" (click)="remove(owner.handle)">
                <ng-container i18n>Remove</ng-container><span class="sr-only">&nbsp;{{ owner.handle }}</span>
              </button>
            }
          </li>
        }
      </ul>
    }
    @if (problem(); as text) {
      <div class="notice notice--danger" role="alert"><p>{{ text }}</p></div>
    }
    @if (editable()) {
      @if (pending.error(); as error) {
        <app-failure [error]="error" (retry)="pending.reload()" />
      } @else if (pending.value()?.length) {
        <h3 id="pending-title" i18n>Pending invitations</h3>
        <ul class="rows" aria-labelledby="pending-title">
          @for (item of pending.value(); track item.handle) {
            <li>
              <span>
                <a class="mono" [routerLink]="['/profiles', item.handle]">{{ item.handle }}</a>
                <span class="soft" i18n>&nbsp;invited by {{ item.invitedBy }} on <app-date [value]="item.createdAt" /></span>
              </span>
              <button type="button" class="btn btn--small btn--danger" (click)="withdraw(item.handle)">
                <ng-container i18n>Withdraw</ng-container><span class="sr-only">&nbsp;{{ item.handle }}</span>
              </button>
            </li>
          }
        </ul>
      }
      <form class="form" novalidate (submit)="invite($event)">
        <app-form-error [message]="form.message()" />
        <app-text-field inputId="new-owner" label="Invite an owner" i18n-label [mono]="true" [maxlength]="39"
          hint="Their user name. They become an owner when they accept." i18n-hint
          [value]="handle()" (valueChange)="handle.set($event.toLowerCase())" [error]="form.fields()['handle']" />
        <div class="form__actions">
          <button type="submit" class="btn" [disabled]="form.busy()" i18n>Send invitation</button>
          <span role="status">
            @if (invited(); as name) {
              <span class="success" i18n>{{ name }} is invited</span>
            }
          </span>
        </div>
      </form>
    }
  `,
  styles: `
    li { display: flex; align-items: center; justify-content: space-between; gap: var(--s3); min-height: 3.25rem; }
  `,
})
export class OwnersEditor {
  private readonly account = inject(AccountClient);
  private readonly confirm = inject(Confirm);
  private readonly session = inject(Session);
  private readonly router = inject(Router);

  readonly id = input.required<string>();
  readonly editable = input(false);

  protected readonly owners = load(
    () => this.id(),
    (id) => this.account.owners(id),
    { keepPrevious: true },
  );
  /** Only owners may see them. */
  protected readonly pending = load(
    () => (this.editable() ? this.id() : undefined),
    (id) => this.account.pendingInvitations(id),
    { keepPrevious: true },
  );
  protected readonly handle = signal('');
  protected readonly invited = signal<string | null>(null);
  protected readonly problem = signal<string | null>(null);
  protected readonly form = new Submission({ not_found: 'handle', invalid_handle: 'handle', conflict: 'handle' });

  protected invite(event: Event): void {
    event.preventDefault();
    this.invited.set(null);
    const handle = this.handle().trim();
    const already = this.owners.value()?.some((owner) => owner.handle === handle);
    const problem = handleProblem(handle) ?? (already ? $localize`This person is already an owner.` : null);
    if (!this.form.accept({ handle: problem })) return;
    this.form.send(this.account.inviteOwner(this.id(), handle), () => {
      this.invited.set(handle);
      this.handle.set('');
      this.pending.reload();
    });
  }

  protected async remove(handle: string): Promise<void> {
    const self = handle === this.session.user()?.handle;
    const sure = await this.confirm.ask({
      title: self ? $localize`Stop owning this package?` : $localize`Remove ${handle}:HANDLE:?`,
      text: self
        ? $localize`You will not be able to publish or manage it, unless another owner invites you again.`
        : $localize`They will not be able to publish or manage this package any more, and the invitations that they sent are withdrawn.`,
      action: self ? $localize`Stop owning it` : $localize`Remove owner`,
      danger: true,
    });
    if (!sure) return;
    this.problem.set(null);
    this.account.removeOwner(this.id(), handle).subscribe({
      complete: () => {
        if (self) void this.router.navigateByUrl('/account/packages');
        else {
          this.owners.reload();
          this.pending.reload();
        }
      },
      error: (cause: unknown) => this.problem.set(describeError(ApiError.from(cause))),
    });
  }

  protected withdraw(handle: string): void {
    this.problem.set(null);
    this.invited.set(null);
    this.account.removeOwner(this.id(), handle).subscribe({
      complete: () => this.pending.reload(),
      error: (cause: unknown) => this.problem.set(describeError(ApiError.from(cause))),
    });
  }
}
