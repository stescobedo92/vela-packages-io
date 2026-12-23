import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AccountClient } from '../../core/api/account-client';
import { ApiError } from '../../core/api/api-error';
import { describeError } from '../../core/api/error-text';
import { PackageVersionItem } from '../../core/api/models';
import { RegistryClient } from '../../core/api/registry-client';
import { Session } from '../../core/auth/session';
import { load } from '../../core/util/load';
import { sortVersions } from '../../core/util/semver';
import { Confirm } from '../../shared/confirm';
import { DateText } from '../../shared/date-text';
import { Failure } from '../../shared/failure';
import { DeprecationForm } from './deprecation-form';
import { OwnersEditor } from './owners-editor';

@Component({
  selector: 'app-manage',
  imports: [DecimalPipe, RouterLink, DateText, DeprecationForm, Failure, OwnersEditor],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './manage.html',
  styles: `
    .state { margin-left: var(--s2); }
    .actions { display: flex; justify-content: flex-end; gap: var(--s2); }
    @container (width < 36rem) { .actions { justify-content: flex-start; } }
    td { white-space: nowrap; }
    app-deprecation-form { display: block; margin-top: var(--s4); }
  `,
})
export class Manage {
  private readonly client = inject(RegistryClient);
  private readonly account = inject(AccountClient);
  private readonly confirm = inject(Confirm);
  private readonly session = inject(Session);

  readonly id = input.required<string>();

  protected readonly detail = load(
    () => this.id(),
    (id) => this.client.package(id),
    { keepPrevious: true },
  );
  protected readonly versions = computed(() => sortVersions(this.detail.value()?.versions ?? []));
  protected readonly isOwner = computed(
    () => !!this.detail.value()?.owners.includes(this.session.user()?.handle ?? ''),
  );
  /** Administrators act on reports, so they may list and deprecate what they do not own. */
  protected readonly allowed = computed(() => this.isOwner() || !!this.session.user()?.isAdmin);

  protected readonly busy = signal(false);
  protected readonly done = signal<string | null>(null);
  protected readonly problem = signal<string | null>(null);
  protected readonly deprecating = signal<string | null>(null);

  protected async setListed({ version }: PackageVersionItem, listed: boolean): Promise<void> {
    if (!listed) {
      const sure = await this.confirm.ask({
        title: $localize`Unlist version ${version}:VERSION:?`,
        text: $localize`Searches stop showing it and version ranges skip it. Projects that already use it can still restore it, and you can list it again.`,
        action: $localize`Unlist version`,
      });
      if (!sure) return;
    }
    this.busy.set(true);
    this.problem.set(null);
    this.done.set(null);
    this.account.setListed(this.id(), version, listed).subscribe({
      complete: () => {
        this.busy.set(false);
        this.done.set(
          listed
            ? $localize`Version ${version}:VERSION: is listed again.`
            : $localize`Version ${version}:VERSION: is unlisted.`,
        );
        this.detail.reload();
      },
      error: (cause: unknown) => {
        this.busy.set(false);
        this.problem.set(describeError(ApiError.from(cause)));
      },
    });
  }

  protected deprecationSaved(text: string): void {
    this.deprecating.set(null);
    this.done.set(text);
    this.detail.reload();
  }
}
