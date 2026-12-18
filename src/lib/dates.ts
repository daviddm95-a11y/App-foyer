// Toutes les dates « jour » sont des chaînes AAAA-MM-JJ en heure locale.

export function toISO(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function fromISO(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function today(): string {
  return toISO(new Date());
}

export function addDays(s: string, n: number): string {
  const d = fromISO(s);
  d.setDate(d.getDate() + n);
  return toISO(d);
}

export function addMonths(s: string, n: number): string {
  const d = fromISO(s);
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + n);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, last));
  return toISO(d);
}

/** 0 = lundi … 6 = dimanche */
export function weekday(s: string): number {
  return (fromISO(s).getDay() + 6) % 7;
}

export function startOfWeek(s: string): string {
  return addDays(s, -weekday(s));
}

export function diffDays(a: string, b: string): number {
  return Math.round((fromISO(a).getTime() - fromISO(b).getTime()) / 86400000);
}

const JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

export const JOURS_COURTS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

export function dayName(s: string): string {
  return JOURS[weekday(s)];
}

export function monthName(m: number): string {
  return MOIS[m];
}

export function formatLong(s: string): string {
  const d = fromISO(s);
  return `${JOURS[weekday(s)]} ${d.getDate()} ${MOIS[d.getMonth()]}`;
}

const MOIS_COURTS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

export function formatShort(s: string): string {
  const d = fromISO(s);
  return `${d.getDate()} ${MOIS_COURTS[d.getMonth()]}`;
}

export function relativeDay(s: string, ref = today()): string {
  const n = diffDays(s, ref);
  if (n === 0) return "aujourd'hui";
  if (n === 1) return 'demain';
  if (n === -1) return 'hier';
  if (n > 1 && n < 7) return dayName(s);
  if (n < 0) return `il y a ${-n} j`;
  return formatShort(s);
}
