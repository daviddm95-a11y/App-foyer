import { describe, expect, it, vi, beforeEach } from 'vitest';
import { Store, type StorageLike } from '../src/lib/store';
import { CloudSync } from '../src/lib/cloud';
import type { Rec } from '../src/lib/types';

function mem(): StorageLike {
  const d: Record<string, string> = {};
  return { getItem: (k) => d[k] ?? null, setItem: (k, v) => void (d[k] = v), removeItem: (k) => void delete d[k] };
}

/** Faux serveur Supabase : reproduit la table `records` avec la règle « la plus récente gagne ». */
function fakeServer() {
  const rows = new Map<string, any>();
  let clock = 0;
  const handlers: ((p: any) => void)[] = [];
  const client = {
    from: () => ({
      upsert: async (batch: any[]) => {
        for (const r of batch) {
          const cur = rows.get(r.id);
          if (cur && r.updated_at < cur.updated_at) continue;
          const row = { ...r, server_updated_at: new Date(Date.UTC(2026, 0, 1) + ++clock * 1000).toISOString() };
          rows.set(r.id, row);
          handlers.forEach((h) => h({ new: row }));
        }
        return { error: null };
      },
      select: () => {
        const q: any = { since: '', from: 0, to: 0 };
        const chain: any = {
          eq: () => chain,
          gt: (_c: string, v: string) => ((q.since = v), chain),
          order: () => chain,
          range: async (a: number, b: number) => {
            const data = [...rows.values()].filter((r) => r.server_updated_at > q.since).sort((x, y) => x.server_updated_at.localeCompare(y.server_updated_at)).slice(a, b + 1);
            return { data, error: null };
          },
        };
        return chain;
      },
    }),
    channel: () => {
      const ch: any = {
        on: (_e: string, _f: unknown, h: (p: any) => void) => (handlers.push(h), ch),
        subscribe: (cb: (s: string) => void) => (cb('SUBSCRIBED'), ch),
      };
      return ch;
    },
    removeChannel: () => {},
  };
  return { client, rows };
}

beforeEach(() => {
  const ls = mem();
  vi.stubGlobal('localStorage', ls);
  vi.stubGlobal('navigator', { onLine: true });
  vi.stubGlobal('window', { addEventListener() {}, removeEventListener() {} });
  vi.stubGlobal('document', { addEventListener() {}, removeEventListener() {}, visibilityState: 'visible' });
});

const tick = () => new Promise((r) => setTimeout(r, 30));

describe('CloudSync', () => {
  it('deux téléphones voient les mêmes données', async () => {
    const { client } = fakeServer();
    const a = new Store('a', mem());
    const b = new Store('b', mem());
    const sa = new CloudSync(client as any, 'H', a);
    const sb = new CloudSync(client as any, 'H', b);
    sa.start();
    sb.start();
    await tick();
    const r = a.add('item', { name: 'lait' });
    await new Promise((res) => setTimeout(res, 500)); // l'envoi attend 400 ms pour grouper les saisies
    expect(b.get<{ name: string }>(r.id)?.data.name).toBe('lait');
    b.update<{ name: string; done?: boolean }>(r.id, { done: true });
    await new Promise((res) => setTimeout(res, 500));
    expect(a.get<{ done: boolean }>(r.id)?.data.done).toBe(true);
    expect(sa.status).toBe('à jour');
    sa.stop();
    sb.stop();
  });

  it('les modifications faites hors ligne partent au retour du réseau', async () => {
    const { client, rows } = fakeServer();
    const a = new Store('a', mem());
    (navigator as any).onLine = false;
    const sa = new CloudSync(client as any, 'H', a);
    sa.start();
    a.add('task', { title: 'hors ligne' });
    await new Promise((res) => setTimeout(res, 450));
    expect(sa.status).toBe('hors-ligne');
    expect(rows.size).toBe(0);
    (navigator as any).onLine = true;
    sa.schedule(0);
    await tick();
    expect(rows.size).toBe(1);
    expect(a.hasPending()).toBe(false);
    sa.stop();
  });

  it('un nouvel appareil récupère tout l’historique', async () => {
    const { client } = fakeServer();
    const a = new Store('a', mem());
    const recs: Rec[] = [];
    for (let i = 0; i < 1500; i++) recs.push(a.add('item', { name: 'x' + i }));
    const sa = new CloudSync(client as any, 'H', a);
    sa.start();
    await tick();
    await tick();
    const c = new Store('c', mem());
    const sc = new CloudSync(client as any, 'H', c);
    sc.start();
    await new Promise((res) => setTimeout(res, 100));
    expect({ n: c.all('item').length, st: sc.status, err: sc.lastError }).toEqual({ n: 1500, st: 'à jour', err: '' });
    sa.stop();
    sc.stop();
  });
});
