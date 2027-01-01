import type { Bin, Entry, Food, LogEntry, Member, Rec } from './types';
import { MODULES } from '../modules/registry';
import { addDays, diffDays, fromISO, toISO } from './dates';
import { nextCollection } from './bins';
import { ageOn } from './recurrence';

export interface Upcoming {
  key: string;
  date: string;
  emoji: string;
  title: string;
  sub?: string;
  route: string;
  color: string;
}

function nextBirthday(birth: string, from: string): string {
  const b = fromISO(birth);
  let y = fromISO(from).getFullYear();
  for (;;) {
    let d = new Date(y, b.getMonth(), b.getDate());
    if (d.getMonth() !== b.getMonth()) d = new Date(y, 1, 28); // 29 février
    const iso = toISO(d);
    if (iso >= from) return iso;
    y++;
  }
}

/** Tout ce qui arrive bientôt, tous modules confondus, pour l'accueil et l'agenda. */
export function collectUpcoming(
  data: { entries: Rec<Entry>[]; logs: Rec<LogEntry>[]; foods: Rec<Food>[]; bins: Rec<Bin>[]; members: Rec<Member>[] },
  ref: string,
  horizon = 60,
  enabled?: Set<string>,
): Upcoming[] {
  const out: Upcoming[] = [];
  const on = (id: string) => !enabled || enabled.has(id);
  const within = (d: string) => diffDays(d, ref) <= horizon;

  for (const e of data.entries) {
    if (e.data.module === 'proches') {
      if (on('anniversaires') && typeof e.data.naissance === 'string' && e.data.naissance) {
        const d = nextBirthday(e.data.naissance, ref);
        if (diffDays(d, ref) <= 30) out.push({ key: `${e.id}:bd`, date: d, emoji: '🎂', title: `Anniversaire de ${String(e.data.nom ?? '')}`, sub: e.data.naissance.startsWith('1900') ? undefined : `${ageOn(e.data.naissance, d)} ans`, route: '/anniversaires', color: '#c2557f' });
      }
      continue;
    }
    if (e.data.module === 'pere-noel') {
      const d = e.data.date;
      if (on('pere-noel') && typeof d === 'string' && d >= ref && within(d)) out.push({ key: `${e.id}:noel`, date: d, emoji: '🎅', title: String(e.data.nom ?? ''), sub: e.data.drawId ? 'Père Noël secret' : 'Tirage à faire', route: `/pere-noel?id=${e.id}`, color: '#c0563f' });
      continue;
    }
    const mod = MODULES.find((m) => m.id === e.data.module);
    if (!mod?.collection || !on(mod.id)) continue;
    const title = String(e.data[mod.collection.title] ?? '');
    for (const f of mod.collection.fields) {
      const v = e.data[f.id];
      if (f.remind && typeof v === 'string' && v && within(v) && diffDays(v, ref) >= -30) {
        out.push({ key: `${e.id}:${f.id}`, date: v, emoji: mod.emoji, title: `${f.remind} : ${title}`, route: `${mod.route}?id=${e.id}`, color: mod.color });
      }
    }
    if (mod.collection.countdown) {
      const v = e.data[mod.collection.countdown];
      if (typeof v === 'string' && v && within(v) && v >= ref) out.push({ key: `${e.id}:cd`, date: v, emoji: mod.emoji, title, sub: 'Jour J', route: `${mod.route}?id=${e.id}`, color: mod.color });
    }
  }

  // Dernière échéance « prochaine fois » de chaque type, par fiche
  const latest = new Map<string, Rec<LogEntry>>();
  for (const l of data.logs) {
    if (!l.data.next) continue;
    const k = `${l.data.parentId}:${l.data.type}`;
    const cur = latest.get(k);
    if (!cur || cur.data.date < l.data.date) latest.set(k, l);
  }
  for (const l of latest.values()) {
    const mod = MODULES.find((m) => m.id === l.data.module);
    const parent = data.entries.find((e) => e.id === l.data.parentId);
    if (!mod?.collection || !parent || !on(mod.id) || !within(l.data.next!)) continue;
    out.push({ key: l.id, date: l.data.next!, emoji: mod.emoji, title: `${l.data.type} : ${String(parent.data[mod.collection.title] ?? '')}`, route: `${mod.route}?id=${parent.id}`, color: mod.color });
  }

  if (on('frigo'))
    for (const f of data.foods) {
      if (f.data.expires && diffDays(f.data.expires, ref) <= 3) {
        out.push({ key: f.id, date: f.data.expires, emoji: '🧊', title: `${f.data.name} à consommer`, sub: f.data.place, route: '/frigo', color: '#2f8f9d' });
      }
    }

  if (on('ordures'))
    for (const b of data.bins) {
      const d = nextCollection(b.data, ref, 7);
      if (d && diffDays(d, ref) <= 1) out.push({ key: b.id, date: d, emoji: '🗑️', title: `Bac ${b.data.name}`, sub: d === ref ? 'collecte aujourd’hui' : 'à sortir ce soir', route: '/poubelles', color: b.data.color });
    }

  if (on('anniversaires'))
    for (const m of data.members) {
      if (!m.data.birthday) continue;
      const d = nextBirthday(m.data.birthday, ref);
      if (diffDays(d, ref) <= 30) out.push({ key: `${m.id}:bd`, date: d, emoji: '🎂', title: `Anniversaire de ${m.data.name}`, sub: `${ageOn(m.data.birthday, d)} ans`, route: '/anniversaires', color: m.data.color });
    }

  return out.sort((a, b) => a.date.localeCompare(b.date));
}

export { nextBirthday, addDays };
