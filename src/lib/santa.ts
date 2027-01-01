// Père Noël secret : tirage au sort et liens personnels.
// Le résultat du tirage n'est JAMAIS écrit dans les données du foyer (elles sont lisibles par tous) :
// il reste sur l'appareil qui a fait le tirage, et chaque participant reçoit un lien qui ne contient que son propre résultat.

export interface SantaPerson {
  id: string;
  name: string;
  memberId?: string;
}

/** Données partagées avec le foyer (module « pere-noel »). Ne doit contenir aucun résultat. */
export interface Santa {
  module: string;
  nom: string;
  date: string;
  budget?: number;
  people: SantaPerson[];
  exclusions: [string, string][]; // ne se tirent pas l'un l'autre (couples…)
  drawId?: string;
  drawnAt?: string; // ISO
  [field: string]: unknown;
}

/** giver → receiver */
export type Pairs = Record<string, string>;

export const SANTA_MODULE = 'pere-noel';
export const WISH_TYPE = 'envie';

function randomInt(max: number): number {
  const limit = Math.floor(0x100000000 / max) * max;
  const buf = new Uint32Array(1);
  do crypto.getRandomValues(buf);
  while (buf[0] >= limit);
  return buf[0] % max;
}

function shuffle<T>(a: T[]): T[] {
  const out = [...a];
  for (let i = out.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function checker(exclusions: [string, string][]) {
  const no = new Set(exclusions.flatMap(([a, b]) => [`${a}|${b}`, `${b}|${a}`]));
  return (a: string, b: string) => a !== b && !no.has(`${a}|${b}`);
}

/** Couplage complet par chemins augmentants ; null si les contraintes le rendent impossible. */
function matching(givers: string[], receivers: string[], ok: (a: string, b: string) => boolean): Pairs | null {
  const giverOf = new Map<string, string>();
  const assign = (g: string, seen: Set<string>): boolean => {
    for (const r of receivers) {
      if (!ok(g, r) || seen.has(r)) continue;
      seen.add(r);
      const cur = giverOf.get(r);
      if (cur === undefined || assign(cur, seen)) {
        giverOf.set(r, g);
        return true;
      }
    }
    return false;
  };
  for (const g of givers) if (!assign(g, new Set())) return null;
  return Object.fromEntries([...giverOf].map(([r, g]) => [g, r]));
}

/** Tire au sort. Renvoie null si aucun tirage ne respecte les exclusions. */
export function draw(ids: string[], exclusions: [string, string][]): Pairs | null {
  if (ids.length < 2) return null;
  const ok = checker(exclusions);
  // Mélanger jusqu'à un tirage valide donne la même chance à chaque tirage possible.
  for (let i = 0; i < 2000; i++) {
    const r = shuffle(ids);
    if (ids.every((g, k) => ok(g, r[k]))) return Object.fromEntries(ids.map((g, k) => [g, r[k]]));
  }
  // Contraintes très serrées : on construit une solution, si elle existe.
  return matching(shuffle(ids), shuffle(ids), ok);
}

/** Vérifie les contraintes avant le tirage : impossible, ou résultat devinable pour certains. */
export function analyse(ids: string[], exclusions: [string, string][]): { possible: boolean; forced: string[] } {
  const ok = checker(exclusions);
  if (ids.length < 2 || !matching(ids, ids, ok)) return { possible: false, forced: [] };
  const forced = ids.filter((g) => {
    const options = ids.filter((r) => ok(g, r) && matching(ids.filter((x) => x !== g), ids.filter((x) => x !== r), ok));
    return options.length === 1;
  });
  return { possible: true, forced };
}

// ---- Lien personnel ----

export interface Ticket {
  event: string;
  giver: string;
  receiver: string;
  date: string;
  budget?: number;
  wishes?: string;
  drawnAt: string;
}

/** Encodage (pas un chiffrement) : évite seulement de lire le nom au premier coup d'œil dans le message. */
export function encodeTicket(t: Ticket): string {
  const bytes = new TextEncoder().encode(JSON.stringify([1, t.event, t.giver, t.receiver, t.date, t.budget ?? 0, t.wishes ?? '', t.drawnAt]));
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeTicket(code: string): Ticket | null {
  try {
    const bin = atob(code.replace(/-/g, '+').replace(/_/g, '/'));
    const a = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)))) as unknown[];
    if (!Array.isArray(a) || a[0] !== 1) return null;
    const [, event, giver, receiver, date, budget, wishes, drawnAt] = a;
    if (![event, giver, receiver, date, wishes, drawnAt].every((x) => typeof x === 'string') || typeof budget !== 'number') return null;
    if (!giver || !receiver || !/^\d{4}-\d{2}-\d{2}$/.test(date as string) || Number.isNaN(Date.parse(drawnAt as string))) return null;
    return { event, giver, receiver, date, budget: budget || undefined, wishes: wishes || undefined, drawnAt } as Ticket;
  } catch {
    return null;
  }
}

/** Le résultat est après le « # » : il n'est transmis à aucun serveur web. */
export function ticketLink(t: Ticket): string {
  return `${location.href.split('#')[0]}#/tirage?d=${encodeTicket(t)}`;
}

// ---- Résultat gardé sur l'appareil de l'organisateur ----

export interface LocalDraw {
  drawId: string;
  pairs: Pairs;
  sent: string[];
  opened: string[];
}

const key = (id: string) => `foyer:noel:${id}`;

export function loadDraw(santaId: string, drawId: string | undefined): LocalDraw | null {
  if (!drawId) return null;
  try {
    const d = JSON.parse(localStorage.getItem(key(santaId)) ?? 'null') as LocalDraw | null;
    return d?.drawId === drawId ? d : null;
  } catch {
    return null;
  }
}

export function saveDraw(santaId: string, d: LocalDraw) {
  localStorage.setItem(key(santaId), JSON.stringify(d));
}
