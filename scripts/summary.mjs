/** A list shows one or two lines of each package, and search engines about 160 characters. */
const MAX_LENGTH = 300;

/** What lists and previews say about a package: its summary or the start of its description, in one line. */
export function summaryOf({ summary, description }) {
  const text = (summary?.trim() || description?.trim() || '').replace(/\s+/g, ' ');
  if (text.length <= MAX_LENGTH) return text || undefined;
  // The cut must not leave half of a character that takes two places.
  return `${text.slice(0, MAX_LENGTH - 1).replace(/[\uD800-\uDBFF]$/, '').trimEnd()}…`;
}
