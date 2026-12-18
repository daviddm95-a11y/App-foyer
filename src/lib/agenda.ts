import type { CalEvent, Member, Meal, Rec, Recipe, Task } from './types';
import { ageOn, birthdayOn, eventOccursOn } from './recurrence';
import { addDays, fromISO, toISO } from './dates';

export type AgendaEntry =
  | { type: 'event'; id: string; time?: string; title: string; colors: string[]; ev: CalEvent }
  | { type: 'birthday'; id: string; title: string; colors: string[] }
  | { type: 'task'; id: string; title: string; colors: string[]; task: Task };

export function entriesForDay(
  day: string,
  data: { events: Rec<CalEvent>[]; members: Rec<Member>[]; tasks: Rec<Task>[] },
  opts: { tasks?: boolean } = { tasks: true },
): AgendaEntry[] {
  const color = (id?: string) => data.members.find((m) => m.id === id)?.data.color;
  const out: AgendaEntry[] = [];
  for (const m of data.members) {
    if (m.data.birthday && birthdayOn(m.data.birthday, day)) {
      out.push({ type: 'birthday', id: m.id, title: `🎂 Anniversaire de ${m.data.name} (${ageOn(m.data.birthday, day)} ans)`, colors: [m.data.color] });
    }
  }
  const evs = data.events
    .filter((e) => eventOccursOn(e.data, day))
    .sort((a, b) => (a.data.time ?? '').localeCompare(b.data.time ?? ''));
  for (const e of evs) {
    out.push({ type: 'event', id: e.id, time: e.data.time, title: e.data.title, colors: e.data.members.map(color).filter((c): c is string => !!c), ev: e.data });
  }
  if (opts.tasks) {
    for (const t of data.tasks) {
      if (!t.data.done && t.data.due === day) out.push({ type: 'task', id: t.id, title: t.data.title, colors: [color(t.data.assignee)].filter((c): c is string => !!c), task: t.data });
    }
  }
  return out;
}

export function monthGrid(year: number, month: number): string[] {
  const first = new Date(year, month, 1);
  const start = addDays(toISO(first), -((first.getDay() + 6) % 7));
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
}

function icsEscape(s: string) {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}

function icsDate(day: string) {
  return day.replace(/-/g, '');
}

function icsDateTime(day: string, time: string) {
  return `${icsDate(day)}T${time.replace(':', '')}00`;
}

/** Export iCalendar (.ics) à importer dans Google Agenda, Apple Calendrier ou Outlook. */
export function toICS(events: Rec<CalEvent>[], members: Rec<Member>[], meals: Rec<Meal>[] = [], recipes: Rec<Recipe>[] = []): string {
  const now = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Foyer//FR', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:Foyer'];
  for (const e of events) {
    const d = e.data;
    lines.push('BEGIN:VEVENT', `UID:${e.id}@foyer`, `DTSTAMP:${now}`, `SUMMARY:${icsEscape(d.title)}`);
    if (d.time) {
      lines.push(`DTSTART;TZID=Europe/Paris:${icsDateTime(d.date, d.time)}`);
      const end = d.endTime && d.endTime > d.time ? d.endTime : `${String(Math.min(23, +d.time.slice(0, 2) + 1)).padStart(2, '0')}:${d.time.slice(3)}`;
      lines.push(`DTEND;TZID=Europe/Paris:${icsDateTime(d.date, end)}`);
    } else {
      lines.push(`DTSTART;VALUE=DATE:${icsDate(d.date)}`, `DTEND;VALUE=DATE:${icsDate(addDays(d.date, 1))}`);
    }
    const rr = { weekly: 'WEEKLY', monthly: 'MONTHLY', yearly: 'YEARLY', none: '' }[d.repeat];
    if (rr) lines.push(`RRULE:FREQ=${rr}`);
    const who = d.members.map((id) => members.find((m) => m.id === id)?.data.name).filter(Boolean);
    const desc = [who.length ? `Pour : ${who.join(', ')}` : '', d.notes ?? ''].filter(Boolean).join('\n');
    if (desc) lines.push(`DESCRIPTION:${icsEscape(desc)}`);
    lines.push('END:VEVENT');
  }
  for (const m of members) {
    if (!m.data.birthday) continue;
    lines.push('BEGIN:VEVENT', `UID:bday-${m.id}@foyer`, `DTSTAMP:${now}`, `SUMMARY:${icsEscape('🎂 ' + m.data.name)}`, `DTSTART;VALUE=DATE:${icsDate(m.data.birthday)}`, `DTEND;VALUE=DATE:${icsDate(addDays(m.data.birthday, 1))}`, 'RRULE:FREQ=YEARLY', 'END:VEVENT');
  }
  for (const meal of meals) {
    const title = meal.data.recipeId ? recipes.find((r) => r.id === meal.data.recipeId)?.data.title : meal.data.text;
    if (!title) continue;
    const t = meal.data.slot === 'midi' ? '12:00' : '19:30';
    lines.push('BEGIN:VEVENT', `UID:${meal.id}@foyer`, `DTSTAMP:${now}`, `SUMMARY:${icsEscape('🍽 ' + title)}`, `DTSTART;TZID=Europe/Paris:${icsDateTime(meal.data.date, t)}`, `DTEND;TZID=Europe/Paris:${icsDateTime(meal.data.date, t.replace(/^(\d\d)/, (h) => String(+h + 1).padStart(2, '0')))}`, 'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  // Lignes de 75 octets max (repli simple sur caractères)
  return lines.map((l) => (l.length > 74 ? l.match(/.{1,73}/g)!.join('\r\n ') : l)).join('\r\n') + '\r\n';
}

export function download(filename: string, content: string, type: string) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export { fromISO };
