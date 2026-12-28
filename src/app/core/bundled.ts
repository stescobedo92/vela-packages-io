export const BUNDLED_PREFIX = 'vela.core.';

/**
 * Whether the compiler contains the module of this package. It reserves these ids: a program includes such a module
 * without installing anything, and the package has only its reference.
 */
export const isBundled = (id: string): boolean => id.toLowerCase().startsWith(BUNDLED_PREFIX);

/** How a program includes the module, under the name that its README uses. */
export const includeLine = (id: string): string => `include ${id} as ${id.slice(id.lastIndexOf('.') + 1)};`;
