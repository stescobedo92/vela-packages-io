import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AccountClient } from '../../core/api/account-client';
import { load } from '../../core/util/load';
import { DateText } from '../../shared/date-text';
import { Failure } from '../../shared/failure';

@Component({
  selector: 'app-my-packages',
  imports: [DecimalPipe, RouterLink, DateText, Failure],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="page__head line">
      <h1 i18n>Your packages</h1>
      <a class="btn btn--main" routerLink="/upload" i18n>Publish a package</a>
    </header>
    @if (packages.error(); as error) {
      <app-failure [error]="error" (retry)="packages.reload()" />
    } @else if (packages.value(); as list) {
      @if (list.items.length) {
        <div class="table-scroll" tabindex="0" role="region" aria-label="Your packages" i18n-aria-label>
          <table class="table table--stack">
            <thead>
              <tr>
                <th scope="col" i18n>Package</th>
                <th scope="col" i18n>Latest version</th>
                <th scope="col" class="num" i18n>Downloads</th>
                <th scope="col" i18n>Updated</th>
                <th scope="col"><span class="sr-only" i18n>Actions</span></th>
              </tr>
            </thead>
            <tbody>
              @for (item of list.items; track item.id) {
                <tr>
                  <th scope="row"><a class="mono" [routerLink]="['/packages', item.id]">{{ item.id }}</a></th>
                  <td class="versions" data-label="Latest version" i18n-data-label>
                    <span class="mono">{{ item.version }}</span>
                    @if (item.listed === false) {
                      <span class="state" i18n>Unlisted</span>
                    }
                    @if (item.deprecated) {
                      <span class="state state--warning" i18n>Deprecated</span>
                    }
                  </td>
                  <td class="num" data-label="Downloads" i18n-data-label>{{ item.totalDownloads | number }}</td>
                  <td data-label="Updated" i18n-data-label>
                    @if (item.updatedAt) {
                      <app-date [value]="item.updatedAt" />
                    }
                  </td>
                  <td class="num">
                    <a [routerLink]="['/account/packages', item.id]"><ng-container i18n>Manage</ng-container><span class="sr-only">&nbsp;{{ item.id }}</span></a>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      } @else {
        <p i18n>You have not published anything yet. Pack a library with <code>vela package pack</code> and upload the file.</p>
      }
    } @else {
      <p class="soft" role="status" i18n>Loading your packages…</p>
    }
  `,
  styles: `
    .line { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--s3); }
    .state { margin-left: var(--s2); }
    .versions { white-space: nowrap; }
  `,
})
export class MyPackages {
  private readonly account = inject(AccountClient);
  protected readonly packages = load(
    () => true,
    () => this.account.packages(),
  );
}
