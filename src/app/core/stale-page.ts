import { NavigationError } from '@angular/router';

const KEY = 'vela-packages-reloaded';

/**
 * After an update of the site, a page that was already open asks for files that no longer exist. Loading the address again
 * brings the new version. It happens at most once every 10 seconds, so a broken connection does not become a loop.
 */
export function reloadStalePage(error: NavigationError, page: Pick<Window, 'location' | 'sessionStorage'> = window): void {
  // Chromium, Firefox and Safari word this differently, and none gives it a type of its own.
  if (!/dynamically imported module|module script failed/i.test(String(error.error))) return;
  try {
    if (Date.now() - Number(page.sessionStorage.getItem(KEY)) < 10_000) return;
    page.sessionStorage.setItem(KEY, String(Date.now()));
  } catch {
    return;
  }
  page.location.assign(error.url);
}
