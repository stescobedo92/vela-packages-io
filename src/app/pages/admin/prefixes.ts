import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AccountClient } from '../../core/api/account-client';
import { ApiError } from '../../core/api/api-error';
import { describeError } from '../../core/api/error-text';
import { ReservedPrefix } from '../../core/api/models';
import { handleProblem } from '../../core/forms/rules';
import { Submission } from '../../core/forms/submission';
import { load } from '../../core/util/load';
import { Confirm } from '../../shared/confirm';
import { Failure } from '../../shared/failure';
import { FormError } from '../../shared/form-error';
import { TextField } from '../../shared/text-field';

@Component({
  selector: 'app-prefixes',
  imports: [RouterLink, Failure, FormError, TextField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="page__head">
      <h1 i18n>Reserved prefixes</h1>
      <p i18n>
        Only the owner of a prefix can publish new ids that start with it. Its packages show the "Verified" mark.
      </p>
    </header>
    <form class="form" novalidate (submit)="reserve($event)">
      <app-form-error [message]="form.message()" />
      <app-text-field inputId="prefix" label="Prefix" i18n-label [mono]="true" [maxlength]="100" hint="For example, acme" i18n-hint
        [value]="prefix()" (valueChange)="prefix.set($event.toLowerCase())" [error]="form.fields()['prefix']" />
      <app-text-field inputId="prefix-owner" label="Owner" i18n-label [mono]="true" [maxlength]="39" hint="A user name" i18n-hint
        [value]="owner()" (valueChange)="owner.set($event.toLowerCase())" [error]="form.fields()['owner']" />
      <div class="form__actions">
        <button type="submit" class="btn btn--main" [disabled]="form.busy()" i18n>Reserve prefix</button>
      </div>
    </form>
    <section class="section" aria-labelledby="reserved-title">
      <h2 id="reserved-title" i18n>Reserved now</h2>
      @if (problem(); as text) {
        <div class="notice notice--danger" role="alert"><p>{{ text }}</p></div>
      }
      @if (prefixes.error(); as error) {
        <app-failure [error]="error" (retry)="prefixes.reload()" />
      } @else if (prefixes.value(); as list) {
        @if (list.length) {
          <ul class="rows">
            @for (item of list; track item.prefix) {
              <li>
                <span i18n><strong class="mono break">{{ item.prefix }}</strong> for <a class="mono" [routerLink]="['/profiles', item.owner]">{{ item.owner }}</a></span>
                <button type="button" class="btn btn--small btn--danger" (click)="release(item)">
                  <ng-container i18n>Release</ng-container><span class="sr-only">&nbsp;{{ item.prefix }}</span>
                </button>
              </li>
            }
          </ul>
        } @else {
          <p i18n>No prefix is reserved.</p>
        }
      } @else {
        <p class="soft" role="status" i18n>Loading the prefixes…</p>
      }
    </section>
  `,
  styles: `
    :host { display: grid; gap: var(--s5); }
    li { display: flex; align-items: center; justify-content: space-between; gap: var(--s3); min-height: 3.25rem; }
  `,
})
export class Prefixes {
  private readonly account = inject(AccountClient);
  private readonly confirm = inject(Confirm);

  protected readonly prefixes = load(
    () => true,
    () => this.account.prefixes(),
    { keepPrevious: true },
  );
  protected readonly prefix = signal('');
  protected readonly owner = signal('');
  protected readonly problem = signal<string | null>(null);
  protected readonly form = new Submission({ not_found: 'owner', invalid_handle: 'owner', conflict: 'prefix' });

  protected reserve(event: Event): void {
    event.preventDefault();
    const prefix = this.prefix().trim();
    const owner = this.owner().trim();
    const complete = this.form.accept({
      prefix: !/^[a-z][a-z0-9._-]*$/.test(prefix) && $localize`Enter the beginning of a package id, without an asterisk.`,
      owner: handleProblem(owner),
    });
    if (!complete) return;
    this.form.send(this.account.reservePrefix({ prefix, owner }), () => {
      this.prefix.set('');
      this.owner.set('');
      this.prefixes.reload();
    });
  }

  protected async release({ prefix }: ReservedPrefix): Promise<void> {
    const sure = await this.confirm.ask({
      title: $localize`Release ${prefix}:PREFIX:?`,
      text: $localize`Anybody will be able to publish new ids that start with it, and its packages lose the "Verified" mark.`,
      action: $localize`Release prefix`,
      danger: true,
    });
    if (!sure) return;
    this.problem.set(null);
    this.account.releasePrefix(prefix).subscribe({
      complete: () => this.prefixes.reload(),
      error: (cause: unknown) => this.problem.set(describeError(ApiError.from(cause))),
    });
  }
}
