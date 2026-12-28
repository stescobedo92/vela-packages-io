/*
 * The gallery shows these values inside commands that people paste in a terminal. The rules are the ones of the compiler
 * (VelaPackageName), and leave no character that a shell could expand or run.
 */

const MAX_LENGTH = 128;

export const isPackageId = (text: string): boolean =>
  text.length <= MAX_LENGTH && /^[A-Za-z][A-Za-z0-9_-]*(\.[A-Za-z0-9_-]+)*$/.test(text);

export const isPackageVersion = (text: string): boolean =>
  text.length <= MAX_LENGTH && /^\d[A-Za-z0-9+-]*(\.[A-Za-z0-9+-]+)*$/.test(text);

/** The SHA-256 of a signing key. */
export const isFingerprint = (text: string): boolean => /^[0-9a-f]{64}$/.test(text);
