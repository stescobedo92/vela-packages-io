/** Returns the address when it is an absolute http(s) URL, and null for anything else a publisher wrote. */
export function webUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch {
    return null;
  }
}

/** Short text for a link to an external site: the host without `www.`. */
export function hostOf(value: string): string {
  try {
    return new URL(value).host.replace(/^www\./, '');
  } catch {
    return value;
  }
}

/** Accepts only paths of this site as the place to return to after signing in. */
export function internalPath(value: string | null | undefined, fallback = '/'): string {
  return value && /^\/(?![/\\])/.test(value) ? value : fallback;
}
