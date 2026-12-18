import { describe, expect, it } from 'vitest';
import { Store, type StorageLike } from '../src/lib/store';

function mem(): StorageLike & { data: Record<string, string> } {
  const data: Record<string, string> = {};
  return { data, getItem: (k) => data[k] ?? null, setItem: (k, v) => void (data[k] = v), removeItem: (k) => void delete data[k] };
}

describe('Store', () => {
  it('ajoute, modifie, supprime et persiste', () => {
    const st = mem();
    const s = new Store('k', st);
    const r = s.add('task', { title: 'a' });
    s.update<{ title: string }>(r.id, { title: 'b' });
    expect(s.get<{ title: string }>(r.id)?.data.title).toBe('b');
    s.flush();
    const s2 = new Store('k', st);
    expect(s2.all('task')).toHaveLength(1);
    expect(s2.pending()).toHaveLength(1);
    s2.remove(r.id);
    expect(s2.all('task')).toHaveLength(0);
    s2.restore(r.id);
    expect(s2.all('task')).toHaveLength(1);
  });

  it('la modification la plus récente gagne', () => {
    const s = new Store('k', mem());
    const r = s.add('task', { title: 'local' });
    const older = { ...r, data: { title: 'ancien' }, updated_at: '2000-01-01T00:00:00.000Z' };
    expect(s.applyRemote([older])).toBe(0);
    expect(s.get<{ title: string }>(r.id)?.data.title).toBe('local');
    const newer = { ...r, data: { title: 'distant' }, updated_at: '2999-01-01T00:00:00.000Z' };
    expect(s.applyRemote([newer])).toBe(1);
    expect(s.get<{ title: string }>(r.id)?.data.title).toBe('distant');
    expect(s.hasPending()).toBe(false);
  });

  it("n'efface pas une modification faite pendant l'envoi", () => {
    const s = new Store('k', mem());
    const r = s.add('task', { title: 'a' });
    const sent = s.pending();
    s.update<{ title: string }>(r.id, { title: 'b' });
    s.markSynced(sent);
    expect(s.hasPending()).toBe(true);
  });
});
