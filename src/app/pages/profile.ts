import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Params, RouterLink } from '@angular/router';
import { RegistryClient } from '../core/api/registry-client';
import { PAGE_SIZE } from '../core/search/search-state';
import { load } from '../core/util/load';
import { hostOf, webUrl } from '../core/util/urls';
import { Failure } from '../shared/failure';
import { PackageList } from '../shared/package-list';
import { Pager } from '../shared/pager';

@Component({
  selector: 'app-profile',
  imports: [DatePipe, DecimalPipe, RouterLink, Failure, PackageList, Pager],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="wrap page">
      @if (owner.status() === 'missing') {
        <h1 i18n>There is no user called {{ handle() }}</h1>
        <p><a routerLink="/packages" i18n>Search packages</a></p>
      } @else if (owner.error(); as error) {
        <h1 class="mono">{{ handle() }}</h1>
        <app-failure [error]="error" (retry)="owner.reload()" />
      } @else {
        <header class="page__head">
          <h1>{{ owner.value()?.displayName || handle() }}</h1>
          @if (owner.value(); as owner) {
            @if (owner.displayName) {
              <p class="mono">{{ owner.handle }}</p>
            }
            @if (owner.bio) {
              <p class="bio">{{ owner.bio }}</p>
            }
            <p class="soft line">
              <span i18n>
                {owner.packages, plural, =0 {No packages} =1 {1 package} other {{{ owner.packages | number }} packages}}
              </span>
              <span i18n>
                {owner.downloads, plural, =1 {1 download} other {{{ owner.downloads | number }} downloads}}
              </span>
              @if (owner.createdAt) {
                <span i18n>Joined in {{ owner.createdAt | date: 'MMMM y' }}</span>
              }
              @if (website(); as url) {
                <a [href]="url" rel="nofollow noopener noreferrer me">{{ hostOf(url) }}</a>
              }
            </p>
          }
        </header>

        <!-- Together with the lines above, whose number depends on the person, so that the list does not move. -->
        @if (owner.value()) {
          <section aria-labelledby="packages-title" class="section">
            <h2 id="packages-title" i18n>Packages</h2>
            @if (packages.error(); as error) {
              <app-failure [error]="error" (retry)="packages.reload()" />
            } @else if (packages.value()?.total === 0) {
              <p i18n>{{ handle() }} has not published any package yet.</p>
            } @else {
              <div>
                <app-package-list [packages]="packages.value()?.items" />
                @if (packages.value(); as list) {
                  <app-pager [page]="number()" [total]="list.total" [params]="pageParams" />
                }
              </div>
            }
          </section>
        }
      }
    </div>
  `,
  styles: `
    .bio { max-width: 44rem; white-space: pre-line; overflow-wrap: anywhere; }
    .line { display: flex; flex-wrap: wrap; gap: var(--s1) var(--s5); }
  `,
})
export class Profile {
  private readonly client = inject(RegistryClient);

  readonly handle = input.required<string>();
  readonly page = input<string>();

  protected readonly number = computed(() => Math.max(1, Math.trunc(Number(this.page())) || 1));
  protected readonly owner = load(
    () => this.handle(),
    (handle) => this.client.owner(handle),
  );
  protected readonly packages = load(
    () => ({ handle: this.handle(), page: this.number() }),
    ({ handle, page }) =>
      this.client.search({
        q: `owner:${handle}`,
        prerelease: true,
        sort: 'downloads',
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
      }),
    { keepPrevious: true },
  );
  protected readonly website = computed(() => webUrl(this.owner.value()?.website));
  protected readonly hostOf = hostOf;
  protected readonly pageParams = (page: number): Params => ({ page: page > 1 ? page : null });
}
