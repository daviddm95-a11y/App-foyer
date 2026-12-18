import { useState } from 'react';
import type { Food, FoodPlace, Item, LogEntry, ShoppingList } from '../lib/types';
import { useRecords, useStore, type Store } from '../lib/store';
import { addDays, addMonths, diffDays, formatShort, today } from '../lib/dates';
import { Empty, Field, PageHead, Sheet, showToast } from '../components/ui';
import { addItemsToList } from './Shopping';
import { DEFAULT_LIST_ID } from '../lib/session';

const PLACES: [FoodPlace, string][] = [
  ['Frigo', '🧊'],
  ['Congélateur', '❄️'],
  ['Placard', '🥫'],
];

function status(f: Food, ref: string): { cls: string; label: string } {
  if (!f.expires) return { cls: '', label: '' };
  const n = diffDays(f.expires, ref);
  if (n < 0) return { cls: 'late', label: `périmé depuis ${-n} j` };
  if (n === 0) return { cls: 'late', label: "à manger aujourd'hui" };
  if (n <= 2) return { cls: 'warn', label: n === 1 ? 'demain' : 'dans 2 jours' };
  return { cls: '', label: `jusqu'au ${formatShort(f.expires)}` };
}

export function defaultListId(s: Store): string {
  if (s.get<ShoppingList>(DEFAULT_LIST_ID)) return DEFAULT_LIST_ID;
  const lists = s.all<ShoppingList>('list').sort((a, b) => a.data.order - b.data.order);
  if (lists[0]) return lists[0].id;
  s.add<ShoppingList>('list', { name: 'Courses', order: 0 }, DEFAULT_LIST_ID);
  return DEFAULT_LIST_ID;
}

export default function Frigo() {
  const s = useStore();
  const foods = useRecords<Food>('food');
  const logs = useRecords<LogEntry>('log').filter((l) => l.data.module === 'frigo');
  const bought = useRecords<Item>('item');
  const [place, setPlace] = useState<FoodPlace | null>(null);
  const [edit, setEdit] = useState<string | 'new' | null>(null);
  const ref = today();
  const shown = foods
    .filter((f) => !place || f.data.place === place)
    .sort((a, b) => (a.data.expires ?? '9999').localeCompare(b.data.expires ?? '9999') || a.data.name.localeCompare(b.data.name, 'fr'));
  const month = ref.slice(0, 7);
  const eaten = logs.filter((l) => l.data.type === 'Mangé' && l.data.date.startsWith(month)).length;
  const thrown = logs.filter((l) => l.data.type === 'Jeté' && l.data.date.startsWith(month)).length;

  // Ce qui vient d'être acheté (coché dans les courses ces 3 derniers jours) et pas encore rangé ici
  const recent = bought
    .filter((i) => i.data.done && i.data.doneAt && diffDays(ref, i.data.doneAt.slice(0, 10)) <= 3)
    .filter((i) => !foods.some((f) => f.data.name.toLowerCase() === i.data.name.toLowerCase()))
    .slice(0, 12);

  const out = (id: string, type: 'Mangé' | 'Jeté') => {
    const f = s.get<Food>(id);
    if (!f) return;
    s.remove(id);
    const log = s.add<LogEntry>('log', { module: 'frigo', parentId: 'frigo', date: ref, type, note: f.data.name });
    showToast(type === 'Mangé' ? `${f.data.name} : consommé 👍` : `${f.data.name} : jeté`, () => {
      s.restore(id);
      s.remove(log.id);
    });
  };

  return (
    <div>
      <PageHead title="🧊 Au frigo" />
      <div className="tabs">
        <button className={'chip' + (!place ? ' on' : '')} onClick={() => setPlace(null)}>
          Tout ({foods.length})
        </button>
        {PLACES.map(([p, e]) => (
          <button key={p} className={'chip' + (place === p ? ' on' : '')} onClick={() => setPlace(place === p ? null : p)}>
            {e} {p} ({foods.filter((f) => f.data.place === p).length})
          </button>
        ))}
      </div>
      {(eaten > 0 || thrown > 0) && (
        <div className="banner">
          Ce mois-ci : <b>{eaten}</b> produit{eaten > 1 ? 's' : ''} consommé{eaten > 1 ? 's' : ''} à temps, <b>{thrown}</b> jeté{thrown > 1 ? 's' : ''}.
          {eaten + thrown > 0 && ` Anti-gaspi : ${Math.round((eaten / (eaten + thrown)) * 100)} %.`}
        </div>
      )}
      {recent.length > 0 && (
        <div className="card pad" style={{ marginBottom: 12 }}>
          <div className="small muted" style={{ marginBottom: 6 }}>
            Tout juste acheté : touchez pour le ranger
          </div>
          <div className="chips">
            {recent.map((i) => (
              <button
                key={i.id}
                className="chip"
                onClick={() => {
                  s.add<Food>('food', { name: i.data.name, qty: i.data.qty, place: place ?? 'Frigo', addedAt: ref, expires: addDays(ref, 5) });
                  showToast(`${i.data.name} rangé (date à vérifier)`);
                }}
              >
                + {i.data.name}
              </button>
            ))}
          </div>
        </div>
      )}
      {shown.length === 0 ? (
        <Empty>
          <div style={{ fontSize: '2.4rem' }}>🧊</div>
          Notez ce qui est au frigo avec sa date limite : l'accueil vous prévient 3 jours avant.
        </Empty>
      ) : (
        <div className="card">
          <ul className="list">
            {shown.map((f) => {
              const st = status(f.data, ref);
              return (
                <li key={f.id} className="row tap" onClick={() => setEdit(f.id)}>
                  <span style={{ fontSize: '1.3rem' }}>{PLACES.find(([p]) => p === f.data.place)?.[1]}</span>
                  <div className="grow">
                    <div className="title">
                      {f.data.name} {f.data.qty && <span className="muted small">· {f.data.qty}</span>}
                    </div>
                    {st.label && <span className={'badge ' + st.cls}>{st.label}</span>}
                  </div>
                  <button className="btn small" onClick={(e) => (e.stopPropagation(), out(f.id, 'Mangé'))} aria-label={`${f.data.name} consommé`}>
                    😋
                  </button>
                  <button className="btn small" onClick={(e) => (e.stopPropagation(), out(f.id, 'Jeté'))} aria-label={`${f.data.name} jeté`}>
                    🗑
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      <button className="fab" onClick={() => setEdit('new')} aria-label="Ajouter un aliment">
        +
      </button>
      {edit && <EditFood id={edit === 'new' ? null : edit} place={place ?? 'Frigo'} onClose={() => setEdit(null)} />}
    </div>
  );
}

function EditFood({ id, place, onClose }: { id: string | null; place: FoodPlace; onClose: () => void }) {
  const s = useStore();
  const existing = id ? s.get<Food>(id) : undefined;
  const ref = today();
  const [d, setD] = useState<Food>(existing?.data ?? { name: '', place, addedAt: ref, expires: addDays(ref, 3) });
  const [again, setAgain] = useState(false);
  const save = (close = true) => {
    if (!d.name.trim()) return;
    const data = { ...d, name: d.name.trim() };
    if (existing) s.update<Food>(existing.id, () => data);
    else s.add<Food>('food', data);
    if (close) onClose();
    else {
      setD({ name: '', place: d.place, addedAt: ref, expires: d.expires });
      setAgain(true);
    }
  };
  const quick: [string, string][] = [
    ["Aujourd'hui", ref],
    ['+2 j', addDays(ref, 2)],
    ['+5 j', addDays(ref, 5)],
    ['+1 sem.', addDays(ref, 7)],
    ['+1 mois', addMonths(ref, 1)],
    ['+3 mois', addMonths(ref, 3)],
  ];
  return (
    <Sheet
      title={existing ? d.name : 'Ajouter'}
      onClose={onClose}
      actions={
        <>
          {existing ? (
            <button
              className="btn"
              onClick={() => {
                addItemsToList(s, defaultListId(s), [{ name: d.name }]);
                showToast(`${d.name} ajouté aux courses`);
              }}
            >
              🛒 Racheter
            </button>
          ) : (
            <button className="btn" disabled={!d.name.trim()} onClick={() => save(false)}>
              + Suivant
            </button>
          )}
          <button className="btn primary" disabled={!d.name.trim()} onClick={() => save()}>
            Enregistrer
          </button>
        </>
      }
    >
      {again && <p className="small muted">Ajouté ✓ Saisissez le suivant.</p>}
      <Field label="Aliment">
        <input type="text" autoFocus value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} placeholder="Yaourts, reste de lasagnes…" />
      </Field>
      <Field label="Quantité">
        <input type="text" value={d.qty ?? ''} onChange={(e) => setD({ ...d, qty: e.target.value || undefined })} placeholder="4, 500 g, une boîte…" />
      </Field>
      <Field group label="Où ?">
        <div className="chips">
          {PLACES.map(([p, e]) => (
            <button key={p} type="button" className={'chip' + (d.place === p ? ' on' : '')} onClick={() => setD({ ...d, place: p })}>
              {e} {p}
            </button>
          ))}
        </div>
      </Field>
      <Field group label="À consommer avant">
        <div className="chips" style={{ marginBottom: 8 }}>
          {quick.map(([l, v]) => (
            <button key={l} type="button" className={'chip' + (d.expires === v ? ' on' : '')} onClick={() => setD({ ...d, expires: v })}>
              {l}
            </button>
          ))}
          <button type="button" className={'chip' + (!d.expires ? ' on' : '')} onClick={() => setD({ ...d, expires: undefined })}>
            Pas de date
          </button>
        </div>
        <input type="date" value={d.expires ?? ''} onChange={(e) => setD({ ...d, expires: e.target.value || undefined })} aria-label="Date limite" />
      </Field>
    </Sheet>
  );
}
