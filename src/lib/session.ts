import { useSyncExternalStore } from 'react';
import { Store, setStore } from './store';
import { CloudSync, supabase, type SyncStatus } from './cloud';
import { getCloudConfig, saveMode, storeKeyFor, type Mode } from './config';
import type { ShoppingList, Rec } from './types';

export const DEFAULT_LIST_ID = '00000000-0000-4000-8000-000000000001';

let sync: CloudSync | null = null;
const listeners = new Set<() => void>();
let statusSnap: { status: SyncStatus | 'local'; error: string } = { status: 'local', error: '' };

function emit() {
  statusSnap = sync ? { status: sync.status, error: sync.lastError } : { status: 'local', error: '' };
  for (const l of listeners) l();
}

export function useSyncStatus() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => statusSnap,
  );
}

function seedDefaults(s: Store) {
  if (s.allRaw().some((r) => r.kind === 'list')) return;
  s.add<ShoppingList>('list', { name: 'Courses', order: 0 }, DEFAULT_LIST_ID);
}

/** Ouvre la base correspondant au mode (local ou foyer synchronisé) et démarre la synchro. */
export function openSession(mode: Mode, importFrom?: Rec[]): Store {
  sync?.stop();
  sync = null;
  const s = new Store(storeKeyFor(mode));
  if (importFrom?.length) s.importAll(importFrom);
  setStore(s);
  if (mode.type === 'local') {
    seedDefaults(s);
    emit();
    return s;
  }
  const cfg = getCloudConfig();
  if (!cfg) throw new Error('Serveur non configuré');
  const sb = supabase(cfg);
  sync = new CloudSync(sb, mode.householdId, s);
  let seeded = false;
  sync.onStatus(() => {
    if (!seeded && sync?.status === 'à jour') {
      seeded = true;
      seedDefaults(s);
    }
    emit();
  });
  sync.start();
  // Hors ligne au premier lancement : on crée quand même la liste par défaut (même identifiant partout).
  if (!navigator.onLine) seedDefaults(s);
  emit();
  return s;
}

export function syncNow() {
  sync?.schedule(0);
}

export function closeSession() {
  sync?.stop();
  sync = null;
  emit();
}

export async function signOut() {
  const cfg = getCloudConfig();
  closeSession();
  saveMode(null);
  if (cfg) await supabase(cfg).auth.signOut();
}
