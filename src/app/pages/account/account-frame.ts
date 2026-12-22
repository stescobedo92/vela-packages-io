import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Session } from '../../core/auth/session';

/** The account and administration pages, next to the list of all of them. */
@Component({
  selector: 'app-account-frame',
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="wrap page frame">
      <nav aria-label="Account pages" i18n-aria-label>
        <a routerLink="/account/packages" routerLinkActive="is-current" ariaCurrentWhenActive="page" i18n>Your packages</a>
        <a routerLink="/account/api-keys" routerLinkActive="is-current" ariaCurrentWhenActive="page" i18n>API keys</a>
        <a routerLink="/account/invitations" routerLinkActive="is-current" ariaCurrentWhenActive="page" i18n>Invitations</a>
        <a routerLink="/account" routerLinkActive="is-current" ariaCurrentWhenActive="page" [routerLinkActiveOptions]="{ exact: true }" i18n>Settings</a>
        @if (session.user()?.isAdmin) {
          <a routerLink="/admin/prefixes" routerLinkActive="is-current" ariaCurrentWhenActive="page" i18n>Reserved prefixes</a>
          <a routerLink="/admin/reports" routerLinkActive="is-current" ariaCurrentWhenActive="page" i18n>Reports</a>
        }
      </nav>
      <div class="content"><router-outlet /></div>
    </div>
  `,
  styles: `
    .frame { display: grid; gap: var(--s5) var(--s7); }
    nav { display: flex; flex-wrap: wrap; gap: var(--s1) var(--s5); border-bottom: 1px solid var(--line); }
    a { padding-block: var(--s2); color: var(--ink); font-weight: 600; text-decoration: none; }
    a:hover { text-decoration: underline; }
    .is-current { box-shadow: inset 0 -3px light-dark(#0d1b33, #ffc72c); }
    .content { min-width: 0; }
    @media (min-width: 52rem) {
      .frame { grid-template-columns: 12rem minmax(0, 1fr); align-items: start; }
      nav { position: sticky; top: calc(var(--header) + var(--s5)); display: grid; gap: 0; border: 0; }
      a { padding: var(--s2) var(--s3); border-left: 3px solid var(--line); }
      .is-current { border-left-color: light-dark(#0d1b33, #ffc72c); box-shadow: none; }
    }
  `,
})
export class AccountFrame {
  protected readonly session = inject(Session);
}
