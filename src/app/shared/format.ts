import { DOCUMENT, LOCALE_ID, Pipe, PipeTransform, inject } from '@angular/core';

const DAY = 86_400_000;

/** "3 days ago". The exact moment belongs in the element's title. */
@Pipe({ name: 'ago' })
export class AgoPipe implements PipeTransform {
  private readonly format = new Intl.RelativeTimeFormat(inject(LOCALE_ID), { numeric: 'auto' });

  transform(value: string): string {
    const elapsed = new Date(value).getTime() - Date.now();
    if (Number.isNaN(elapsed)) return value;
    const days = Math.round(elapsed / DAY);
    if (Math.abs(elapsed) < DAY) {
      const hours = Math.round(elapsed / 3_600_000);
      return hours === 0 ? this.format.format(0, 'minute') : this.format.format(hours, 'hour');
    }
    if (Math.abs(days) < 30) return this.format.format(days, 'day');
    if (Math.abs(days) < 365) return this.format.format(Math.round(days / 30.44), 'month');
    return this.format.format(Math.round(days / 365.25), 'year');
  }
}

/** Bytes as people read them: 1 KB is 1024 bytes, as in the tools that show the same file. */
export function fileSize(bytes: number, locale: string): string {
  let value = bytes;
  let unit = 0;
  const units = ['B', 'KB', 'MB', 'GB'];
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  const digits = unit === 0 || value >= 100 ? 0 : 1;
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: digits }).format(value)} ${units[unit]}`;
}

@Pipe({ name: 'fileSize' })
export class FileSizePipe implements PipeTransform {
  private readonly locale = inject(LOCALE_ID);

  transform(bytes: number): string {
    return fileSize(bytes, this.locale);
  }
}

/** Short form for large numbers: 12.9K. Use it only where the full number is also available. */
@Pipe({ name: 'compact' })
export class CompactPipe implements PipeTransform {
  private readonly format = new Intl.NumberFormat(inject(LOCALE_ID), { notation: 'compact', maximumFractionDigits: 1 });

  transform(value: number): string {
    return this.format.format(value);
  }
}

/** Resolves a site path against the base URL, which is not "/" on GitHub Pages. */
@Pipe({ name: 'sitePath' })
export class SitePathPipe implements PipeTransform {
  private readonly base = inject(DOCUMENT).baseURI;

  transform(path: string): string {
    return new URL(path, this.base).href;
  }
}
