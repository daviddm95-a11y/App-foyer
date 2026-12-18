// Paramètres de connexion au serveur Supabase de la famille.
// Ils peuvent venir de la compilation (variables VITE_…) ou être saisis dans l'application
// (et transmis par le lien d'invitation), pour qu'aucune recompilation ne soit nécessaire.

export interface CloudConfig {
  url: string;
  anonKey: string;
}

const KEY = 'foyer:cloud';

export function getCloudConfig(): CloudConfig | null {
  const envUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const envKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const c = JSON.parse(raw) as CloudConfig;
      if (c.url && c.anonKey) return c;
    }
  } catch {
    /* ignore */
  }
  if (envUrl && envKey) return { url: envUrl, anonKey: envKey };
  return null;
}

export function saveCloudConfig(c: CloudConfig | null) {
  if (c) localStorage.setItem(KEY, JSON.stringify(c));
  else localStorage.removeItem(KEY);
}

export function normalizeUrl(u: string): string {
  let s = u.trim();
  if (s && !/^https?:\/\//.test(s)) s = 'https://' + s;
  return s.replace(/\/+$/, '');
}

export type Mode = { type: 'local' } | { type: 'cloud'; householdId: string };

const MODE_KEY = 'foyer:mode';

export function getMode(): Mode | null {
  try {
    const raw = localStorage.getItem(MODE_KEY);
    return raw ? (JSON.parse(raw) as Mode) : null;
  } catch {
    return null;
  }
}

export function saveMode(m: Mode | null) {
  if (m) localStorage.setItem(MODE_KEY, JSON.stringify(m));
  else localStorage.removeItem(MODE_KEY);
}

export function storeKeyFor(m: Mode): string {
  return m.type === 'local' ? 'foyer:data:local' : `foyer:data:${m.householdId}`;
}

/** Lien d'invitation : ouvre l'application déjà configurée sur le bon serveur, avec le code du foyer. */
export function inviteLink(c: CloudConfig, code: string): string {
  const base = location.href.split('#')[0];
  const p = new URLSearchParams({ u: c.url, k: c.anonKey, c: code });
  return `${base}#/rejoindre?${p.toString()}`;
}
