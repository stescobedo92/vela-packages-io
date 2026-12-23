import { DailyDownloads } from '../core/api/models';

const DAY = 86_400_000;

/** The last days up to today in UTC, oldest first. The registry leaves out days without downloads. */
export function fillDays(history: readonly DailyDownloads[], days: number, now: Date): DailyDownloads[] {
  const known = new Map(history.map((day) => [day.date.slice(0, 10), day.downloads]));
  return Array.from({ length: days }, (_, index) => {
    const date = new Date(now.getTime() - (days - 1 - index) * DAY).toISOString().slice(0, 10);
    return { date, downloads: known.get(date) ?? 0 };
  });
}

/** The next round number (1, 2 or 5 times a power of ten) for the top of an axis. */
export function niceCeiling(value: number): number {
  if (value <= 1) return 1;
  const power = 10 ** Math.floor(Math.log10(value));
  return [1, 2, 5, 10].map((step) => step * power).find((step) => step >= value) ?? value;
}
