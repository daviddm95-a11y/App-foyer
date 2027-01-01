import { describe, expect, it } from 'vitest';
import { analyse, decodeTicket, draw, encodeTicket } from '../src/lib/santa';
import { collectUpcoming } from '../src/lib/upcoming';

const ids = (n: number) => Array.from({ length: n }, (_, i) => 'p' + i);

describe('Père Noël secret : tirage', () => {
  it('chacun offre et reçoit une fois, jamais à soi, exclusions respectées dans les deux sens', () => {
    const people = ids(8);
    const ex: [string, string][] = [['p0', 'p1'], ['p2', 'p3']];
    for (let i = 0; i < 300; i++) {
      const r = draw(people, ex)!;
      expect(Object.keys(r).sort()).toEqual(people);
      expect(Object.values(r).sort()).toEqual(people);
      for (const g of people) expect(r[g]).not.toBe(g);
      for (const [a, b] of ex) {
        expect(r[a]).not.toBe(b);
        expect(r[b]).not.toBe(a);
      }
    }
  });
  it('équitable : les 9 tirages possibles à 4 sortent à peu près autant', () => {
    const c = new Map<string, number>();
    for (let i = 0; i < 9000; i++) {
      const k = JSON.stringify(Object.entries(draw(ids(4), [])!).sort());
      c.set(k, (c.get(k) ?? 0) + 1);
    }
    expect(c.size).toBe(9);
    for (const n of c.values()) expect(Math.abs(n - 1000)).toBeLessThan(200);
  });
  it('contraintes impossibles', () => {
    expect(draw(ids(3), [['p0', 'p1']])).toBeNull();
    expect(analyse(ids(3), [['p0', 'p1']]).possible).toBe(false);
  });
  it('contraintes très serrées : trouve l’unique boucle', () => {
    // 20 personnes en cercle, seuls les voisins sont autorisés
    const p = ids(20);
    const ex: [string, string][] = [];
    for (let i = 0; i < 20; i++) for (let j = i + 1; j < 20; j++) if (j - i !== 1 && j - i !== 19) ex.push([p[i], p[j]]);
    const r = draw(p, ex)!;
    expect(new Set(Object.values(r)).size).toBe(20);
  });
  it('signale les résultats connus d’avance', () => {
    // Deux couples : chacun garde deux choix. Un de plus exclu : tout le monde est déterminé.
    expect(analyse(ids(4), [['p0', 'p1'], ['p2', 'p3']]).forced).toEqual([]);
    expect(analyse(ids(4), [['p0', 'p1'], ['p2', 'p3'], ['p0', 'p2']])).toEqual({ possible: true, forced: ids(4) });
    expect(analyse(ids(4), []).forced).toEqual([]);
  });
});

describe('Père Noël secret : lien', () => {
  const t = { event: 'Noël 🎄', giver: 'Zoé', receiver: 'Mamie Élise', date: '2027-12-24', budget: 20.5, wishes: 'Thé & livres\nhttps://a.fr/?x=1', drawnAt: '2027-12-01T10:00:00.000Z' };
  it('aller-retour, sûr dans une adresse', () => {
    const c = encodeTicket(t);
    expect(c).toMatch(/^[\w-]+$/);
    expect(decodeTicket(c)).toEqual(t);
  });
  it('lien coupé ou invalide', () => {
    expect(decodeTicket('')).toBeNull();
    expect(decodeTicket(encodeTicket(t).slice(0, -9))).toBeNull();
    expect(decodeTicket('!!!')).toBeNull();
  });
});

it('rappel dans « À venir »', () => {
  const e = { id: 'x', kind: 'entry' as const, updated_at: '', deleted: false, data: { module: 'pere-noel', nom: 'Noël', date: '2027-12-24' } };
  const d = { entries: [e], logs: [], foods: [], bins: [], members: [] };
  expect(collectUpcoming(d, '2027-12-01')[0]).toMatchObject({ date: '2027-12-24', sub: 'Tirage à faire' });
  expect(collectUpcoming(d, '2027-12-25')).toEqual([]);
});
