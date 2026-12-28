import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Session } from '../../core/auth/session';
import { PasswordForm } from './password-form';
import { ProfileForm } from './profile-form';
import { Sessions } from './sessions';
import { TwoFactor } from './two-factor';

@Component({
  selector: 'app-settings',
  imports: [RouterLink, PasswordForm, ProfileForm, Sessions, TwoFactor],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="page__head">
      <h1 i18n>Account settings</h1>
      <p i18n>
        You are <a class="mono" [routerLink]="['/profiles', session.user()?.handle]">{{ session.user()?.handle }}</a>,
        registered with {{ session.user()?.email }}.
      </p>
    </header>
    <app-profile-form class="section" />
    <app-password-form class="section" (changed)="sessions.reload()" />
    <app-two-factor class="section" (changed)="sessions.reload()" />
    <app-sessions #sessions class="section" />
  `,
})
export class Settings {
  protected readonly session = inject(Session);
}
