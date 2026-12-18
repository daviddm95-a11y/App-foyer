import { useEffect, useMemo, useState } from 'react';
import type { Item, ShoppingList } from '../lib/types';
import { useRecords, useStore, type Store } from '../lib/store';
import { AISLES, guessAisle, mergeIngredients, normalize, parseIngredient, sameItemName } from '../lib/shopping';
import { Check, Empty, Field, PageHead, Sheet, showToast } from '../components/ui';
import { stamp } from '../lib/store';

import { DEFAULT_LIST_ID } from '../lib/session';
export { DEFAULT_LIST_ID };

/** Rayons appris : si un article a été rangé à la main dans un rayon, on s'en souvient. */
function learnedAisles(items: Item[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const i of items) out[normalize(i.name)] = i.aisle;
  return out;
}

export function addItemsToList(s: Store, listId: string, entries: { name: string; qty?: string }[]): number {
  const items = s.all<Item>('item');
  const learned = learnedAisles(items.map((i) => i.data));
  let added = 0;
  for (const e of entries) {
    const existing = items.find((i) => i.data.listId === listId && sameItemName(i.data.name, e.name));
    if (existing) {
      if (existing.data.done) {
        s.update<Item>(existing.id, { done: false, qty: e.qty ?? existing.data.qty });
        added++;
      } else if (e.qty && existing.data.qty !== e.qty) {
        const merged = existing.data.qty ? mergeIngredients([{ name: e.name, qty: existing.data.qty }, { name: e.name, qty: e.qty }])[0].qty : e.qty;
        s.update<Item>(existing.id, { qty: merged });
        added++;
      }
      continue;
    }
    s.add<Item>('item', { listId, name: e.name, qty: e.qty, aisle: guessAisle(e.name, learned), done: false });
    added++;
  }
  return added;
}

function useWakeLock(on: boolean) {
  useEffect(() => {
    if (!on || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;
    const req = () =>
      navigator.wakeLock
        .request('screen')
        .then((l) => {
          if (cancelled) l.release();
          else lock = l;
        })
        .catch(() => {});
    req();
    const onVis = () => document.visibilityState === 'visible' && req();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVis);
      lock?.release().catch(() => {});
    };
  }, [on]);
}

export default function Shopping() {
  const s = useStore();
  const lists = useRecords<ShoppingList>('list').sort((a, b) => a.data.order - b.data.order || a.data.name.localeCompare(b.data.name));
  const allItems = useRecords<Item>('item');
  const [listId, setListId] = useState(() => localStorage.getItem('foyer:list') ?? DEFAULT_LIST_ID);
  const [text, setText] = useState('');
  const [storeMode, setStoreMode] = useState(false);
  const [edit, setEdit] = useState<string | null>(null);
  const [manage, setManage] = useState(false);
  const [showRecent, setShowRecent] = useState(false);
  useWakeLock(storeMode);

  const current = lists.find((l) => l.id === listId) ?? lists[0];
  useEffect(() => {
    if (current) localStorage.setItem('foyer:list', current.id);
  }, [current]);

  const items = allItems.filter((i) => i.data.listId === current?.id);
  const todo = items.filter((i) => !i.data.done);
  const recent = items.filter((i) => i.data.done).sort((a, b) => (b.data.doneAt ?? '').localeCompare(a.data.doneAt ?? ''));

  const groups = useMemo(() => {
    const g = new Map<string, typeof todo>();
    for (const a of AISLES) g.set(a, []);
    for (const i of todo) {
      const k = g.has(i.data.aisle) ? i.data.aisle : 'Autre';
      g.get(k)!.push(i);
    }
    for (const v of g.values()) v.sort((a, b) => a.data.name.localeCompare(b.data.name, 'fr'));
    return [...g].filter(([, v]) => v.length);
  }, [todo]);

  const suggestions = useMemo(() => {
    const q = normalize(text);
    if (!q) return [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const i of allItems) {
      const n = normalize(i.data.name);
      if (n.includes(q) && !seen.has(n) && !(i.data.listId === current?.id && !i.data.done)) {
        seen.add(n);
        out.push(i.data.name);
      }
    }
    return out.slice(0, 6);
  }, [text, allItems, current]);

  if (!current) return <Empty>Chargement…</Empty>;

  const add = (raw: string) => {
    const parts = raw
      .split(/[,;\n]/)
      .map((x) => x.trim())
      .filter(Boolean);
    if (!parts.length) return;
    const n = addItemsToList(s, current.id, parts.map(parseIngredient));
    if (n === 0) showToast('Déjà dans la liste');
    setText('');
  };

  const toggle = (id: string, done: boolean) => {
    s.update<Item>(id, { done, doneAt: done ? stamp() : undefined });
  };

  const clearRecent = () => {
    const ids = recent.map((r) => r.id);
    ids.forEach((id) => s.remove(id));
    showToast(`${ids.length} article(s) effacé(s)`);
  };

  return (
    <div className={storeMode ? 'store-mode' : ''}>
      <PageHead title={storeMode ? current.data.name : 'Courses'}>
        <button className={'btn small' + (storeMode ? ' primary' : '')} onClick={() => setStoreMode(!storeMode)}>
          {storeMode ? 'Terminer' : '🛒 Mode magasin'}
        </button>
      </PageHead>

      {!storeMode && (
        <>
          <div className="tabs">
            {lists.map((l) => (
              <button key={l.id} className={'chip' + (l.id === current.id ? ' on' : '')} onClick={() => setListId(l.id)}>
                {l.data.name}
                <span className="small">{allItems.filter((i) => i.data.listId === l.id && !i.data.done).length || ''}</span>
              </button>
            ))}
            <button className="chip" onClick={() => setManage(true)} aria-label="Gérer les listes">
              ⚙︎ Listes
            </button>
          </div>
          <div className="add-bar">
            <form
              className="inline"
              onSubmit={(e) => {
                e.preventDefault();
                add(text);
              }}
            >
              <input type="text" value={text} onChange={(e) => setText(e.target.value)} placeholder="Ajouter : 2 baguettes, lait, 500 g de farine…" enterKeyHint="done" aria-label="Ajouter un article" />
              <button className="btn primary" type="submit" disabled={!text.trim()}>
                Ajouter
              </button>
            </form>
            {suggestions.length > 0 && (
              <div className="suggest">
                {suggestions.map((n) => (
                  <button key={n} className="chip" onClick={() => add(n)}>
                    + {n}
                  </button>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {todo.length === 0 ? (
        <Empty>{storeMode ? 'Tout est pris 🎉' : 'La liste est vide. Ajoutez un article ci-dessus.'}</Empty>
      ) : (
        <div className="card">
          {groups.map(([aisle, list]) => (
            <div key={aisle}>
              <div className="aisle-title">{aisle}</div>
              <ul className="list">
                {list.map((i) => (
                  <li key={i.id} className="row tap" onClick={() => (storeMode ? toggle(i.id, true) : setEdit(i.id))}>
                    <Check on={false} onClick={() => toggle(i.id, true)} label={`Cocher ${i.data.name}`} />
                    <div className="grow">
                      <div className="title">{i.data.name}</div>
                      {i.data.qty && <div className="sub">{i.data.qty}</div>}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      {recent.length > 0 && (
        <>
          <h2 className="inline">
            <button className="btn ghost small" style={{ justifyContent: 'flex-start', padding: 0 }} onClick={() => setShowRecent(!showRecent)}>
              {showRecent ? '▾' : '▸'} Dans le panier / récents ({recent.length})
            </button>
            {showRecent && !storeMode && (
              <button className="btn ghost small right" onClick={clearRecent}>
                Effacer
              </button>
            )}
          </h2>
          {showRecent && (
            <div className="card">
              <ul className="list">
                {recent.map((i) => (
                  <li key={i.id} className="row done tap" onClick={() => toggle(i.id, false)}>
                    <Check on onClick={() => toggle(i.id, false)} label={`Remettre ${i.data.name}`} />
                    <div className="grow">
                      <div className="title">{i.data.name}</div>
                      {i.data.qty && <div className="sub">{i.data.qty}</div>}
                    </div>
                  </li>
                ))}
              </ul>
              <p className="small muted pad" style={{ margin: 0 }}>
                Touchez un article pour le remettre dans la liste.
              </p>
            </div>
          )}
        </>
      )}

      {edit && <EditItem id={edit} lists={lists.map((l) => ({ id: l.id, name: l.data.name }))} onClose={() => setEdit(null)} />}
      {manage && <ManageLists onClose={() => setManage(false)} onSelect={setListId} />}
    </div>
  );
}

function EditItem({ id, lists, onClose }: { id: string; lists: { id: string; name: string }[]; onClose: () => void }) {
  const s = useStore();
  const item = s.get<Item>(id);
  const [d, setD] = useState<Item | null>(item ? { ...item.data } : null);
  if (!item || !d) return null;
  const save = () => {
    s.update<Item>(id, { name: d.name.trim() || item.data.name, qty: d.qty?.trim() || undefined, aisle: d.aisle, listId: d.listId });
    onClose();
  };
  return (
    <Sheet
      title="Article"
      onClose={onClose}
      actions={
        <>
          <button
            className="btn danger"
            onClick={() => {
              s.remove(id);
              onClose();
              showToast('Article supprimé');
            }}
          >
            Supprimer
          </button>
          <button className="btn primary" onClick={save}>
            Enregistrer
          </button>
        </>
      }
    >
      <Field label="Nom">
        <input type="text" value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} />
      </Field>
      <Field label="Quantité">
        <input type="text" value={d.qty ?? ''} onChange={(e) => setD({ ...d, qty: e.target.value })} placeholder="ex. 2, 500 g, 1 paquet" />
      </Field>
      <Field label="Rayon (retenu pour la prochaine fois)">
        <select value={d.aisle} onChange={(e) => setD({ ...d, aisle: e.target.value })}>
          {AISLES.map((a) => (
            <option key={a}>{a}</option>
          ))}
        </select>
      </Field>
      {lists.length > 1 && (
        <Field label="Liste">
          <select value={d.listId} onChange={(e) => setD({ ...d, listId: e.target.value })}>
            {lists.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </Field>
      )}
    </Sheet>
  );
}

function ManageLists({ onClose, onSelect }: { onClose: () => void; onSelect: (id: string) => void }) {
  const s = useStore();
  const lists = useRecords<ShoppingList>('list').sort((a, b) => a.data.order - b.data.order);
  const [name, setName] = useState('');
  return (
    <Sheet title="Listes de courses" onClose={onClose}>
      <div className="card">
        <ul className="list">
          {lists.map((l) => (
            <li key={l.id} className="row">
              <input
                type="text"
                defaultValue={l.data.name}
                onBlur={(e) => e.target.value.trim() && e.target.value !== l.data.name && s.update<ShoppingList>(l.id, { name: e.target.value.trim() })}
                aria-label="Nom de la liste"
              />
              {lists.length > 1 && (
                <button
                  className="icon-btn"
                  aria-label={`Supprimer ${l.data.name}`}
                  onClick={() => {
                    if (!window.confirm(`Supprimer la liste « ${l.data.name} » et ses articles ?`)) return;
                    s.all<Item>('item')
                      .filter((i) => i.data.listId === l.id)
                      .forEach((i) => s.remove(i.id));
                    s.remove(l.id);
                  }}
                >
                  🗑
                </button>
              )}
            </li>
          ))}
        </ul>
      </div>
      <div className="spacer" />
      <form
        className="inline"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          const r = s.add<ShoppingList>('list', { name: name.trim(), order: lists.length });
          setName('');
          onSelect(r.id);
        }}
      >
        <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="Nouvelle liste (Pharmacie, Bricolage…)" />
        <button className="btn primary" type="submit">
          Créer
        </button>
      </form>
    </Sheet>
  );
}
