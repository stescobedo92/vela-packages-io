/*
 * The gallery shows these values inside commands that people paste in a terminal. The letters are the ones that the compiler
 * accepts (VelaPackageName), and none of them can make a shell expand or run something. The compiler also refuses names of
 * Windows devices, such as `con`; that protects its folders and is not checked here.
 */

const MAX_LENGTH = 128;

export const isPackageId = (text: unknown): boolean =>
  typeof text === 'string' && text.length <= MAX_LENGTH && /^[A-Za-z][A-Za-z0-9_-]*(\.[A-Za-z0-9_-]+)*$/.test(text);

export const isPackageVersion = (text: unknown): boolean =>
  typeof text === 'string' && text.length <= MAX_LENGTH && /^\d[A-Za-z0-9+-]*(\.[A-Za-z0-9+-]+)*$/.test(text);

/** The SHA-256 of a signing key. */
export const isFingerprint = (text: unknown): boolean =>
  typeof text === 'string' && /^[0-9a-f]{64}$/.test(text);
