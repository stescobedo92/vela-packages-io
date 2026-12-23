import { Provider } from '@angular/core';

/** Replacement for `static-feed.ts` in the `vps` build, which can only read from the registry server. */
export function provideStaticFeed(): Promise<Provider[]> {
  return Promise.reject(
    new Error('This build reads from the registry server; config.json must use "feed": "server".'),
  );
}
