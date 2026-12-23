import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { tap } from 'rxjs';
import { AccountClient } from '../../core/api/account-client';
import { ApiError } from '../../core/api/api-error';
import { describeError } from '../../core/api/error-text';
import { ApiKey, ApiKeyScope, CreatedApiKey } from '../../core/api/models';
import { Submission } from '../../core/forms/submission';
import { SiteInfo } from '../../core/site';
import { load } from '../../core/util/load';
import { Command } from '../../shared/command';
import { Confirm } from '../../shared/confirm';
import { CopyButton } from '../../shared/copy-button';
import { DateText } from '../../shared/date-text';
import { Failure } from '../../shared/failure';
import { FormError } from '../../shared/form-error';
import { SCOPE_LABELS } from '../../shared/labels';
import { TextField } from '../../shared/text-field';

const SCOPES: readonly ApiKeyScope[] = ['push-new', 'push-version', 'unlist'];

@Component({
  selector: 'app-api-keys',
  imports: [Command, CopyButton, DateText, Failure, FormError, TextField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './api-keys.html',
  styles: `
    .secret { display: flex; flex-wrap: wrap; align-items: center; gap: var(--s3); }
    .secret code { font-size: var(--t-l); font-weight: 600; }
    .keys { display: grid; }
    .key { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: var(--s2) var(--s4); padding-block: var(--s4); }
    .key h3 { overflow-wrap: anywhere; }
    .key dl { display: flex; flex-wrap: wrap; gap: var(--s2) var(--s5); }
    .key dl div { min-width: 0; }
    .key dt { color: var(--ink-soft); font-size: var(--t-xs); }
    .key dd { font-size: var(--t-s); overflow-wrap: anywhere; }
    .key .btn { align-self: start; }
  `,
})
export class ApiKeys {
  private readonly account = inject(AccountClient);
  private readonly confirm = inject(Confirm);
  protected readonly info = inject(SiteInfo);

  protected readonly keys = load(
    () => true,
    () => this.account.apiKeys(),
    { keepPrevious: true },
  );

  protected readonly scopeOptions = SCOPES.map((value) => ({ value, label: SCOPE_LABELS[value] }));
  protected readonly lifetimes = [30, 90, 180, 365];

  protected readonly name = signal('');
  protected readonly pattern = signal('*');
  protected readonly days = signal(90);
  protected readonly scopes = signal<readonly ApiKeyScope[]>(['push-new', 'push-version']);
  protected readonly password = signal('');
  /** Only when the registry asks: right after signing in, a key needs no second proof. */
  protected readonly askPassword = signal(false);
  protected readonly form = new Submission({
    password_required: 'password',
    invalid_credentials: 'password',
  });

  protected readonly created = signal<CreatedApiKey | null>(null);
  protected readonly loginCommand = computed(() => this.info.commands()?.login() ?? '');
  protected readonly revokeError = signal<string | null>(null);
  private readonly secret = viewChild<ElementRef<HTMLElement>>('secret');

  protected toggle(scope: ApiKeyScope, on: boolean): void {
    this.scopes.update((scopes) => SCOPES.filter((s) => (s === scope ? on : scopes.includes(s))));
  }

  protected create(event: Event): void {
    event.preventDefault();
    const name = this.name().trim();
    const pattern = this.pattern().trim();
    const complete = this.form.accept({
      name: !name && $localize`Give the key a name, so that you know later where you use it.`,
      scopes: !this.scopes().length && $localize`Choose at least one thing the key may do.`,
      pattern:
        !/^[a-zA-Z0-9._*-]+$/.test(pattern) &&
        $localize`Enter a package id. An asterisk stands for any text, as in acme.*`,
      password: this.askPassword() && !this.password() && $localize`Enter your password.`,
    });
    if (!complete) return;
    const password = this.password() || undefined;
    const key = { name, pattern, scopes: this.scopes(), expiresInDays: this.days(), password };
    const request = this.account.createApiKey(key).pipe(
      tap({
        error: (cause: unknown) => {
          if (ApiError.from(cause).code === 'password_required') this.askPassword.set(true);
        },
      }),
    );
    this.form.send(request, (created) => {
      this.created.set(created);
      this.name.set('');
      this.password.set('');
      this.askPassword.set(false);
      this.keys.reload();
      setTimeout(() => this.secret()?.nativeElement.focus());
    });
  }

  protected scopesOf(key: ApiKey): string {
    return key.scopes.map((scope) => SCOPE_LABELS[scope] ?? scope).join(', ');
  }

  protected expired(key: ApiKey): boolean {
    return Date.parse(key.expiresAt) <= Date.now();
  }

  protected async revoke(key: ApiKey): Promise<void> {
    const sure = await this.confirm.ask({
      title: $localize`Revoke "${key.name}:NAME:"?`,
      text: $localize`Whatever uses this key stops being able to publish right away. A revoked key cannot be restored.`,
      action: $localize`Revoke key`,
      danger: true,
    });
    if (!sure) return;
    this.revokeError.set(null);
    this.account.revokeApiKey(key.id).subscribe({
      complete: () => {
        if (this.created()?.id === key.id) this.created.set(null);
        this.keys.reload();
      },
      error: (cause: unknown) => this.revokeError.set(describeError(ApiError.from(cause))),
    });
  }
}
