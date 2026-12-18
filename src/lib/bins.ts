import type { Bin } from './types';
import { addDays, diffDays, startOfWeek, weekday } from './dates';

/** Le bac est-il collecté ce jour-là ? */
export function binOn(b: Bin, day: string): boolean {
  if (b.skip?.includes(day)) return false;
  if (b.extra?.includes(day)) return true;
  if (!b.days.includes(weekday(day))) return false;
  const weeks = Math.round(diffDays(startOfWeek(day), startOfWeek(b.start)) / 7);
  return ((weeks % b.every) + b.every) % b.every === 0;
}

export function nextCollection(b: Bin, from: string, horizon = 120): string | null {
  for (let i = 0; i <= horizon; i++) {
    const d = addDays(from, i);
    if (binOn(b, d)) return d;
  }
  return null;
}
