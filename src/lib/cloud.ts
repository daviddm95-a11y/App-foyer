import { createClient, type SupabaseClient, type RealtimeChannel } from '@supabase/supabase-js';
import type { CloudConfig } from './config';
import type { Rec } from './types';
import type { Store } from './store';

let client: SupabaseClient | null = null;
let clientFor = '';

export function supabase(c: CloudConfig): SupabaseClient {
  const k = c.url + c.anonKey;
  if (!client || clientFor !== k) {
    client = createClient(c.url, c.anonKey, {
      auth: { persistSession: true, autoRefreshToken: true, storageKey: 'foyer:auth' },
    });
    clientFor = k;
  }
  return client;
}

export interface Household {
  id: string;
  name: string;
  invite_code: string;
}

export async function myHouseholds(sb: SupabaseClient): Promise<Household[]> {
  const { data, error } = await sb.from('households').select('id,name,invite_code').order('created_at');
  if (error) throw error;
  return data ?? [];
}

export async function createHousehold(sb: SupabaseClient, name: string): Promise<Household> {
  const { data, error } = await sb.rpc('create_household', { p_name: name });
  if (error) throw error;
  return data as Household;
}

export async function joinHousehold(sb: SupabaseClient, code: string): Promise<Household> {
  const { data, error } = await sb.rpc('join_household', { p_code: code.trim().toUpperCase() });
  if (error) throw error;
  if (!data) throw new Error('Code inconnu');
  return data as Household;
}

export type SyncStatus = 'hors-ligne' | 'synchro' | 'à jour' | 'erreur';

interface Row {
  id: string;
  household_id: string;
  kind: Rec['kind'];
  data: unknown;
  updated_at: string;
  deleted: boolean;
  server_updated_at: string;
}

function toRec(r: Row): Rec {
  return { id: r.id, kind: r.kind, data: r.data, updated_at: new Date(r.updated_at).toISOString(), deleted: r.deleted };
}

/**
 * Synchronise le store local avec la table `records` du foyer :
 * envoi des modifications locales, récupération des modifications des autres, et temps réel.
 */
export class CloudSync {
  status: SyncStatus = 'synchro';
  lastError = '';
  private channel: RealtimeChannel | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private running = false;
  private again = false;
  private stopped = false;
  private listeners = new Set<() => void>();
  private cursorKey: string;

  constructor(
    private sb: SupabaseClient,
    private householdId: string,
    private store: Store,
  ) {
    this.cursorKey = `${store.key}:curseur`;
  }

  onStatus(l: () => void) {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }

  private setStatus(s: SyncStatus, err = '') {
    this.status = s;
    this.lastError = err;
    for (const l of this.listeners) l();
  }

  start() {
    this.store.onLocalChange = () => this.schedule(400);
    this.channel = this.sb
      .channel(`records:${this.householdId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'records', filter: `household_id=eq.${this.householdId}` },
        (payload) => {
          const row = payload.new as Row | undefined;
          if (row && row.id) this.store.applyRemote([toRec(row)]);
        },
      )
      .subscribe((st) => {
        // À la (re)connexion du temps réel, on rattrape ce qui a pu être manqué.
        if (st === 'SUBSCRIBED') this.schedule(0);
      });
    window.addEventListener('online', this.onWake);
    document.addEventListener('visibilitychange', this.onWake);
    this.schedule(0);
  }

  stop() {
    this.stopped = true;
    this.store.onLocalChange = null;
    if (this.timer) clearTimeout(this.timer);
    if (this.channel) this.sb.removeChannel(this.channel);
    window.removeEventListener('online', this.onWake);
    document.removeEventListener('visibilitychange', this.onWake);
  }

  private onWake = () => {
    if (document.visibilityState === 'visible') this.schedule(0);
  };

  schedule(ms: number) {
    if (this.stopped) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.run(), ms);
  }

  private async run() {
    if (this.running) {
      this.again = true;
      return;
    }
    if (!navigator.onLine) {
      this.setStatus('hors-ligne');
      return;
    }
    this.running = true;
    this.setStatus('synchro');
    try {
      await this.push();
      await this.pull();
      this.setStatus(this.store.hasPending() ? 'synchro' : 'à jour');
    } catch (e) {
      const msg = e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e);
      this.setStatus(navigator.onLine ? 'erreur' : 'hors-ligne', msg);
      this.schedule(15000); // nouvel essai
    } finally {
      this.running = false;
      if (this.again) {
        this.again = false;
        this.schedule(0);
      }
    }
  }

  private async push() {
    const pending = this.store.pending();
    for (let i = 0; i < pending.length; i += 200) {
      const batch = pending.slice(i, i + 200);
      const rows = batch.map((r) => ({
        id: r.id,
        household_id: this.householdId,
        kind: r.kind,
        data: r.data,
        updated_at: r.updated_at,
        deleted: r.deleted,
      }));
      const { error } = await this.sb.from('records').upsert(rows, { onConflict: 'household_id,id' });
      if (error) throw error;
      this.store.markSynced(batch);
    }
  }

  private async pull() {
    // On relit 10 s avant le dernier curseur pour ne rien rater entre deux transactions.
    let cursor = localStorage.getItem(this.cursorKey) ?? '1970-01-01T00:00:00Z';
    const since = new Date(new Date(cursor).getTime() - 10000).toISOString();
    let from = 0;
    for (;;) {
      const { data, error } = await this.sb
        .from('records')
        .select('*')
        .eq('household_id', this.householdId)
        .gt('server_updated_at', since)
        .order('server_updated_at')
        .range(from, from + 999);
      if (error) throw error;
      const rows = (data ?? []) as Row[];
      this.store.applyRemote(rows.map(toRec));
      for (const r of rows) if (r.server_updated_at > cursor) cursor = r.server_updated_at;
      if (rows.length < 1000) break;
      from += 1000;
    }
    localStorage.setItem(this.cursorKey, cursor);
  }
}
