import type { Repeat, CalEvent } from './types';
import { addDays, addMonths, weekday, diffDays, fromISO } from './dates';

/**
 * Prochaine échéance d'une tâche récurrente une fois qu'elle a été faite.
 * `due` = échéance actuelle, `doneOn` = jour où elle a été faite.
 * Retourne null si la tâche ne se répète pas.
 */
export function nextDue(repeat: Repeat, due: string | undefined, doneOn: string): string | null {
  const base = due ?? doneOn;
  switch (repeat.type) {
    case 'none':
      return null;
    case 'after':
      return addDays(doneOn, Math.max(1, repeat.days));
    case 'daily': {
      const every = Math.max(1, repeat.every);
      let next = addDays(base, every);
      while (diffDays(next, doneOn) <= 0) next = addDays(next, every);
      return next;
    }
    case 'monthly': {
      const every = Math.max(1, repeat.every);
      let next = addMonths(base, every);
      while (diffDays(next, doneOn) <= 0) next = addMonths(next, every);
      return next;
    }
    case 'weekly': {
      const days = repeat.days.length ? [...repeat.days].sort() : [weekday(base)];
      const every = Math.max(1, repeat.every);
      // On avance jour par jour à partir du lendemain du plus tard entre l'échéance et la réalisation.
      const from = diffDays(doneOn, base) > 0 ? doneOn : base;
      const weekStartBase = addDays(base, -weekday(base));
      for (let i = 1; i <= 7 * every * 2 + 7; i++) {
        const cand = addDays(from, i);
        const weeksFromBase = Math.floor(diffDays(addDays(cand, -weekday(cand)), weekStartBase) / 7);
        if (weeksFromBase % every === 0 && days.includes(weekday(cand))) return cand;
      }
      return addDays(from, 7 * every);
    }
  }
}

export function describeRepeat(r: Repeat): string {
  const J = ['lun', 'mar', 'mer', 'jeu', 'ven', 'sam', 'dim'];
  switch (r.type) {
    case 'none':
      return 'Une fois';
    case 'daily':
      return r.every === 1 ? 'Tous les jours' : `Tous les ${r.every} jours`;
    case 'weekly': {
      const d = r.days.length ? ` (${[...r.days].sort().map((x) => J[x]).join(', ')})` : '';
      return (r.every === 1 ? 'Chaque semaine' : `Toutes les ${r.every} semaines`) + d;
    }
    case 'monthly':
      return r.every === 1 ? 'Chaque mois' : `Tous les ${r.every} mois`;
    case 'after':
      return `${r.days} j après la dernière fois`;
  }
}

/** L'événement a-t-il lieu ce jour-là (en tenant compte de sa répétition) ? */
export function eventOccursOn(e: CalEvent, day: string): boolean {
  const n = diffDays(day, e.date);
  if (n < 0) return false;
  if (n === 0) return true;
  const a = fromISO(e.date);
  const b = fromISO(day);
  switch (e.repeat) {
    case 'none':
      return false;
    case 'weekly':
      return n % 7 === 0;
    case 'monthly':
      return a.getDate() === b.getDate();
    case 'yearly':
      return a.getDate() === b.getDate() && a.getMonth() === b.getMonth();
  }
}

/** Anniversaire (date de naissance AAAA-MM-JJ) ce jour-là ? Le 29 février tombe le 28 les années non bissextiles. */
export function birthdayOn(birth: string, day: string): boolean {
  const b = fromISO(birth);
  const d = fromISO(day);
  if (d.getFullYear() < b.getFullYear()) return false;
  if (b.getMonth() === 1 && b.getDate() === 29) {
    const leap = new Date(d.getFullYear(), 1, 29).getMonth() === 1;
    if (!leap) return d.getMonth() === 1 && d.getDate() === 28;
  }
  return b.getMonth() === d.getMonth() && b.getDate() === d.getDate();
}

export function ageOn(birth: string, day: string): number {
  const b = fromISO(birth);
  const d = fromISO(day);
  let age = d.getFullYear() - b.getFullYear();
  if (d.getMonth() < b.getMonth() || (d.getMonth() === b.getMonth() && d.getDate() < b.getDate())) age--;
  return age;
}
