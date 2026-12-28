import { DOCUMENT, Injectable, computed, inject, signal } from '@angular/core';
import { ApiError } from './api/api-error';
import { Site } from './api/models';
import { RegistryClient } from './api/registry-client';
import { commandsFor } from './commands';
import { APP_CONFIG } from './config/app-config';

/** Facts about this registry that the pages need to write correct commands. Requested once. */
@Injectable({ providedIn: 'root' })
export class SiteInfo {
  private readonly client = inject(RegistryClient);
  private readonly config = inject(APP_CONFIG);
  private readonly base = inject(DOCUMENT).baseURI;

  /** Whether there is a registry server: accounts, uploads, download counts and statistics. */
  readonly hasServer = this.config.feed === 'server';

  private readonly loaded = signal<Site | undefined>(undefined);
  readonly error = signal<ApiError | undefined>(undefined);
  readonly site = this.loaded.asReadonly();
  readonly source = computed(() => this.loaded()?.sourceUrl);
  readonly commands = computed(() => {
    const source = this.source();
    return source ? commandsFor(source) : null;
  });
  /** Null while unknown and when the registry does not sign its packages. */
  readonly fingerprint = computed(() => this.loaded()?.tufRootFingerprint || null);
  readonly unsigned = computed(() => !!this.loaded() && !this.fingerprint());

  /** Neither the registry's answer nor an error has arrived. */
  readonly pending = computed(() => !this.loaded() && !this.error());
  /** Of the usual length, to keep the room of the real ones while `pending`. The pages must hide them. */
  readonly placeholder = {
    commands: commandsFor(
      (this.hasServer
        ? new URL('v3/index.json', this.base)
        : new URL('../index.json', new URL(this.config.staticFeedUrl, this.base))
      ).href,
    ),
    fingerprint: '0'.repeat(64),
  };

  constructor() {
    this.load();
  }

  load(): void {
    this.error.set(undefined);
    this.client.site().subscribe({
      next: (site) => this.loaded.set(site),
      error: (error: unknown) => this.error.set(ApiError.from(error)),
    });
  }
}
