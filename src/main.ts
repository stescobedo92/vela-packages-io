/// <reference types="@angular/localize" />

import { bootstrapApplication } from '@angular/platform-browser';
import { App } from './app/app';
import { appConfig } from './app/app.config';
import { HttpRegistryClient } from './app/core/api/http-registry-client';
import { RegistryClient } from './app/core/api/registry-client';
import { provideStaticFeed } from './app/core/api/static-feed';
import { APP_CONFIG, loadAppConfig } from './app/core/config/app-config';

async function start(): Promise<void> {
  const config = await loadAppConfig();
  const client =
    config.feed === 'static'
      ? await provideStaticFeed()
      : [{ provide: RegistryClient, useClass: HttpRegistryClient }];

  await bootstrapApplication(App, {
    ...appConfig,
    providers: [...appConfig.providers, { provide: APP_CONFIG, useValue: config }, client],
  });
}

start().catch((error: unknown) => {
  console.error(error);
  const message = document.createElement('p');
  message.className = 'wrap page';
  message.setAttribute('role', 'alert');
  message.textContent = $localize`The gallery could not start. Reload the page; if it keeps happening, the site's configuration needs attention.`;
  document.body.prepend(message);
});
