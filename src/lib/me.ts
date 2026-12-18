import { useSyncExternalStore } from 'react';

// « Qui suis-je ? » : le membre de la famille qui utilise cet appareil (pour « Mes tâches », les messages…).
const KEY = 'foyer:moi';
const ls = new Set<() => void>();

export function getMe(): string | null {
  return localStorage.getItem(KEY);
}

export function setMe(id: string | null) {
  if (id) localStorage.setItem(KEY, id);
  else localStorage.removeItem(KEY);
  ls.forEach((l) => l());
}

export function useMe(): string | null {
  return useSyncExternalStore(
    (l) => {
      ls.add(l);
      return () => ls.delete(l);
    },
    getMe,
  );
}
