import { InjectionToken } from '@angular/core';

/**
 * Where the gallery reads its data from.
 * - `server`: the registry API behind the same origin (the VPS deployment and `ng serve`).
 * - `static`: a read-only JSON feed published next to the site (GitHub Pages).
 */
export type FeedKind = 'server' | 'static';

export interface AppConfig {
  readonly feed: FeedKind;
  /**
   * URL of `packages.json`, relative to the site's base URL. The folder `packages` next to it has a file for each package.
   * Only used by the static feed.
   */
  readonly staticFeedUrl: string;
}

export const APP_CONFIG = new InjectionToken<AppConfig>('APP_CONFIG');

const DEFAULT_STATIC_FEED = 'registry/v3/query/packages.json';

/** Validates the content of `config.json`. A mistake there must stop the app, not select a feed silently. */
export function parseAppConfig(value: unknown): AppConfig {
  if (typeof value !== 'object' || value === null) {
    throw new Error('config.json must contain a JSON object.');
  }

  const { feed, staticFeedUrl } = value as Record<string, unknown>;
  if (feed !== 'server' && feed !== 'static') {
    throw new Error('config.json: "feed" must be "server" or "static".');
  }
  if (staticFeedUrl !== undefined && typeof staticFeedUrl !== 'string') {
    throw new Error('config.json: "staticFeedUrl" must be a string.');
  }

  return { feed, staticFeedUrl: staticFeedUrl || DEFAULT_STATIC_FEED };
}

/** Loads the runtime configuration that is deployed next to `index.html`. */
export async function loadAppConfig(
  baseUrl: string = document.baseURI,
  request: typeof fetch = fetch,
): Promise<AppConfig> {
  // Without options, so that the browser uses the copy that the page preloads.
  const response = await request(new URL('config.json', baseUrl));
  if (!response.ok) {
    throw new Error(`config.json could not be loaded (HTTP ${response.status}).`);
  }
  return parseAppConfig(await response.json());
}
