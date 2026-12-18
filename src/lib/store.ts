import { useSyncExternalStore } from 'react';
import type { Kind, Rec } from './types';

export function uid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  // Repli pour les vieux navigateurs
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

export interface StorageLike {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

/** Horloge monotone : deux écritures rapides sur le même appareil ont toujours des horodatages croissants. */
let lastStamp = 0;
export function stamp(): string {
  const now = Math.max(Date.now(), lastStamp + 1);
  lastStamp = now;
  return new Date(now).toISOString();
}

type Listener = () => void;

/**
 * Base de données locale de l'application. Tout est gardé en mémoire et sur l'appareil,
 * l'application fonctionne donc hors ligne ; la synchronisation (si elle est configurée)
 * envoie les enregistrements « sales » et applique ceux reçus du serveur.
 */
export class Store {
  private records = new Map<string, Rec>();
  private dirty = new Set<string>();
  private listeners = new Set<Listener>();
  private version = 0;
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  onLocalChange: (() => void) | null = null;

  constructor(
    readonly key: string,
    private storage: StorageLike | null = typeof localStorage !== 'undefined' ? localStorage : null,
  ) {
    this.load();
  }

  private load() {
    if (!this.storage) return;
    try {
      const raw = this.storage.getItem(this.key);
      if (!raw) return;
      const parsed = JSON.parse(raw) as { records: Rec[]; dirty: string[] };
      for (const r of parsed.records) this.records.set(r.id, r);
      for (const d of parsed.dirty ?? []) this.dirty.add(d);
    } catch (e) {
      console.error('Lecture des données locales impossible', e);
    }
  }

  private persist() {
    if (!this.storage) return;
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.flush(), 150);
  }

  flush() {
    if (!this.storage) return;
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = null;
    this.storage.setItem(this.key, JSON.stringify({ records: [...this.records.values()], dirty: [...this.dirty] }));
  }

  private emit() {
    this.version++;
    for (const l of this.listeners) l();
  }

  subscribe = (l: Listener) => {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  };

  getVersion = () => this.version;

  all<T>(kind: Kind): Rec<T>[] {
    const out: Rec<T>[] = [];
    for (const r of this.records.values()) if (r.kind === kind && !r.deleted) out.push(r as Rec<T>);
    return out;
  }

  get<T>(id: string | undefined): Rec<T> | undefined {
    if (!id) return undefined;
    const r = this.records.get(id);
    return r && !r.deleted ? (r as Rec<T>) : undefined;
  }

  allRaw(): Rec[] {
    return [...this.records.values()];
  }

  add<T>(kind: Kind, data: T, id = uid()): Rec<T> {
    const rec: Rec<T> = { id, kind, data, updated_at: stamp(), deleted: false };
    this.write(rec);
    return rec;
  }

  update<T>(id: string, patch: Partial<T> | ((d: T) => T)) {
    const cur = this.records.get(id) as Rec<T> | undefined;
    if (!cur) return;
    const data = typeof patch === 'function' ? (patch as (d: T) => T)(cur.data) : { ...cur.data, ...patch };
    this.write({ ...cur, data, updated_at: stamp() });
  }

  remove(id: string) {
    const cur = this.records.get(id);
    if (!cur) return;
    this.write({ ...cur, deleted: true, updated_at: stamp() });
  }

  /** Annule une suppression. */
  restore(id: string) {
    const cur = this.records.get(id);
    if (!cur) return;
    this.write({ ...cur, deleted: false, updated_at: stamp() });
  }

  private write(rec: Rec) {
    this.records.set(rec.id, rec);
    this.dirty.add(rec.id);
    this.persist();
    this.emit();
    this.onLocalChange?.();
  }

  // ---- Synchronisation ----

  pending(): Rec[] {
    return [...this.dirty].map((id) => this.records.get(id)).filter((r): r is Rec => !!r);
  }

  hasPending(): boolean {
    return this.dirty.size > 0;
  }

  /** Marque comme envoyés les enregistrements qui n'ont pas changé depuis l'envoi. */
  markSynced(sent: Rec[]) {
    for (const s of sent) {
      const cur = this.records.get(s.id);
      if (cur && cur.updated_at === s.updated_at) this.dirty.delete(s.id);
    }
    this.persist();
  }

  /** Applique des enregistrements venus du serveur : la modification la plus récente gagne. */
  applyRemote(recs: Rec[]): number {
    let changed = 0;
    for (const r of recs) {
      const cur = this.records.get(r.id);
      if (cur && cur.updated_at > r.updated_at) continue;
      if (cur && cur.updated_at === r.updated_at && cur.deleted === r.deleted) {
        this.dirty.delete(r.id);
        continue;
      }
      this.records.set(r.id, { id: r.id, kind: r.kind, data: r.data, updated_at: r.updated_at, deleted: r.deleted });
      this.dirty.delete(r.id);
      changed++;
    }
    if (changed) {
      this.persist();
      this.emit();
    }
    return changed;
  }

  /** Remplace tout (restauration d'une sauvegarde). Tous les enregistrements deviennent « à envoyer ». */
  importAll(recs: Rec[]) {
    for (const r of recs) {
      this.records.set(r.id, { ...r, updated_at: stamp() });
      this.dirty.add(r.id);
    }
    this.persist();
    this.emit();
    this.onLocalChange?.();
  }

  /** Marque tout comme « à envoyer » (premier envoi vers un nouveau foyer). */
  markAllDirty() {
    for (const id of this.records.keys()) this.dirty.add(id);
    this.persist();
    this.onLocalChange?.();
  }
}

// ---- Store courant et hooks React ----

let current: Store | null = null;
const holderListeners = new Set<Listener>();

export function setStore(s: Store) {
  current?.flush();
  current = s;
  for (const l of holderListeners) l();
}

export function store(): Store {
  if (!current) throw new Error('Aucune base ouverte');
  return current;
}

function useStoreVersion(): Store {
  const s = useSyncExternalStore(
    (l) => {
      holderListeners.add(l);
      return () => holderListeners.delete(l);
    },
    () => current,
  );
  if (!s) throw new Error('Aucune base ouverte');
  useSyncExternalStore(s.subscribe, s.getVersion);
  return s;
}

export function useRecords<T>(kind: Kind): Rec<T>[] {
  return useStoreVersion().all<T>(kind);
}

export function useRecord<T>(id: string | undefined): Rec<T> | undefined {
  return useStoreVersion().get<T>(id);
}

export function useStore(): Store {
  return useStoreVersion();
}
