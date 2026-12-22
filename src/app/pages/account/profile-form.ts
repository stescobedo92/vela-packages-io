import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { AccountClient } from '../../core/api/account-client';
import { Session } from '../../core/auth/session';
import { websiteProblem } from '../../core/forms/rules';
import { Submission } from '../../core/forms/submission';
import { FormError } from '../../shared/form-error';
import { TextField } from '../../shared/text-field';

@Component({
  selector: 'app-profile-form',
  imports: [FormError, TextField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 id="profile-title" i18n>Public profile</h2>
    <form class="form" novalidate aria-labelledby="profile-title" (submit)="save($event)">
      <app-form-error [message]="form.message()" />
      <app-text-field inputId="display-name" label="Name" i18n-label autocomplete="name" [optional]="true" [maxlength]="100"
        [(value)]="displayName" [error]="form.fields()['displayName']" />
      <app-text-field inputId="bio" label="About you" i18n-label [optional]="true" [rows]="3" [maxlength]="500"
        [(value)]="bio" [error]="form.fields()['bio']" />
      <app-text-field inputId="website" label="Website" i18n-label type="url" autocomplete="url" placeholder="https://" [optional]="true" [maxlength]="300"
        [(value)]="website" [error]="form.fields()['website']" />
      <div class="form__actions">
        <button type="submit" class="btn btn--main" [disabled]="form.busy()" i18n>Save profile</button>
        <span role="status">
          @if (saved()) {
            <span class="success" i18n>Profile saved</span>
          }
        </span>
      </div>
    </form>
  `,
})
export class ProfileForm {
  private readonly account = inject(AccountClient);
  private readonly session = inject(Session);

  protected readonly displayName = signal(this.session.user()?.displayName ?? '');
  protected readonly bio = signal(this.session.user()?.bio ?? '');
  protected readonly website = signal(this.session.user()?.website ?? '');
  protected readonly saved = signal(false);
  protected readonly form = new Submission();

  protected save(event: Event): void {
    event.preventDefault();
    this.saved.set(false);
    const profile = {
      displayName: this.displayName().trim() || null,
      bio: this.bio().trim() || null,
      website: this.website().trim() || null,
    };
    if (!this.form.accept({ website: websiteProblem(profile.website ?? '') })) return;
    this.form.send(this.account.updateProfile(profile), () => {
      this.session.patch(profile);
      this.saved.set(true);
    });
  }
}
