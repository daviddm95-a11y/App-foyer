import { useSyncExternalStore } from 'react';

function read() {
  const h = location.hash.replace(/^#/, '') || '/';
  const [path, query = ''] = h.split('?');
  return { path, query };
}

let snap = read();
let key = location.hash;
function getSnap() {
  if (location.hash !== key) {
    key = location.hash;
    snap = read();
  }
  return snap;
}

export function useRoute() {
  return useSyncExternalStore((l) => {
    window.addEventListener('hashchange', l);
    return () => window.removeEventListener('hashchange', l);
  }, getSnap);
}

export function go(path: string) {
  location.hash = path;
}
