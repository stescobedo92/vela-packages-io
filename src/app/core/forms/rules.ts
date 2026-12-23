/** The registry's rules for accounts, checked here first so that mistakes are explained without a round trip. */

export function handleProblem(handle: string): string | null {
  if (!handle) return $localize`Enter a user name.`;
  if (handle.length < 2 || handle.length > 39) return $localize`Use between 2 and 39 characters.`;
  if (!/^[a-z]/.test(handle)) return $localize`Start with a letter.`;
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(handle)) {
    return $localize`Use only letters, digits and single hyphens between them.`;
  }
  return null;
}

export function emailProblem(email: string): string | null {
  if (!email) return $localize`Enter your email address.`;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ? null
    : $localize`Enter a complete address, such as name@example.com.`;
}

export function passwordProblem(password: string, ...not: readonly string[]): string | null {
  if (!password) return $localize`Enter a password.`;
  if (password.length < 10) return $localize`Use at least 10 characters.`;
  if (password.length > 256) return $localize`Use at most 256 characters.`;
  if (new Set(password).size < 5) return $localize`Use at least 5 different characters.`;
  if (not.some((value) => value && value.toLowerCase() === password.toLowerCase())) {
    return $localize`Do not use your user name or email as the password.`;
  }
  return null;
}

export function websiteProblem(website: string): string | null {
  if (!website) return null;
  try {
    const { protocol } = new URL(website);
    if (protocol === 'https:' || protocol === 'http:') return null;
  } catch {
    // Explained below.
  }
  return $localize`Enter a complete address that starts with https://.`;
}
