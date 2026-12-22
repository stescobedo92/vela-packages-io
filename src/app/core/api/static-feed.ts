import { Provider } from '@angular/core';
import { RegistryClient } from './registry-client';

/**
 * Provides the client of the static feed. It is loaded on demand, and the `vps` build configuration replaces this
 * file with `static-feed.vps.ts`, so that code does not exist there.
 */
export async function provideStaticFeed(): Promise<Provider[]> {
  const { StaticRegistryClient } = await import('./static-registry-client');
  return [{ provide: RegistryClient, useClass: StaticRegistryClient }];
}
