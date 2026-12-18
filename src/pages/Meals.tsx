import { useState } from 'react';
import type { Meal, MealSlot, Recipe } from '../lib/types';
import { useRecords, useStore } from '../lib/store';
import { addDays, formatShort, dayName, startOfWeek, today } from '../lib/dates';
import { mergeIngredients, normalize, scaleQty } from '../lib/shopping';
import { Empty, Field, PageHead, Sheet, showToast } from '../components/ui';
import { addItemsToList, DEFAULT_LIST_ID } from './Shopping';
import { RecipeView } from './Recipes';

export const ALL_SLOTS: MealSlot[] = ['matin', 'midi', 'gouter', 'soir'];
export const SLOT_LABEL: Record<MealSlot, string> = { matin: 'Matin', midi: 'Midi', gouter: 'Goûter', soir: 'Soir' };

export default function Meals() {
  const s = useStore();
  const meals = useRecords<Meal>('meal');
  const recipes = useRecords<Recipe>('recipe');
  const [week, setWeek] = useState(() => startOfWeek(today()));
  const [slot, setSlot] = useState<{ date: string; slot: MealSlot } | null>(null);
  const [view, setView] = useState<string | null>(null);
  const days = Array.from({ length: 7 }, (_, i) => addDays(week, i));
  const [slots, setSlots] = useState<MealSlot[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('foyer:repas') ?? '') as MealSlot[];
    } catch {
      return ['midi', 'soir'];
    }
  });
  const toggleSlot = (sl: MealSlot) => {
    const next = ALL_SLOTS.filter((x) => (x === sl ? !slots.includes(x) : slots.includes(x)));
    if (!next.length) return;
    setSlots(next);
    localStorage.setItem('foyer:repas', JSON.stringify(next));
  };
  const t = today();

  const mealAt = (date: string, sl: MealSlot) => meals.find((m) => m.data.date === date && m.data.slot === sl);
  const label = (m?: (typeof meals)[number]) => (m?.data.recipeId ? recipes.find((r) => r.id === m.data.recipeId)?.data.title ?? 'Recette supprimée' : m?.data.text);

  const toShopping = () => {
    const list = meals
      .filter((m) => m.data.recipeId && m.data.date >= week && m.data.date <= addDays(week, 6) && m.data.date >= t)
      .flatMap((m) => {
        const r = recipes.find((x) => x.id === m.data.recipeId);
        if (!r) return [];
        const f = (m.data.servings ?? r.data.servings) / (r.data.servings || 1);
        return r.data.ingredients.map((i) => ({ ...i, qty: scaleQty(i.qty, f) }));
      });
    if (!list.length) {
      showToast('Aucune recette à venir cette semaine');
      return;
    }
    const n = addItemsToList(s, localStorage.getItem('foyer:list') ?? DEFAULT_LIST_ID, mergeIngredients(list));
    showToast(`${n} ingrédient(s) ajouté(s) aux courses`);
  };

  return (
    <div>
      <PageHead title="Menu de la semaine" />
      <div className="inline" style={{ marginBottom: 10 }}>
        <button className="icon-btn" onClick={() => setWeek(addDays(week, -7))} aria-label="Semaine précédente">
          ‹
        </button>
        <b style={{ textAlign: 'center' }}>
          {week === startOfWeek(t) ? 'Cette semaine' : `Semaine du ${formatShort(week)}`}
        </b>
        <button className="icon-btn" onClick={() => setWeek(addDays(week, 7))} aria-label="Semaine suivante">
          ›
        </button>
      </div>
      <div className="chips" style={{ marginBottom: 10 }}>
        {ALL_SLOTS.map((sl) => (
          <button key={sl} className={'chip' + (slots.includes(sl) ? ' on' : '')} onClick={() => toggleSlot(sl)}>
            {SLOT_LABEL[sl]}
          </button>
        ))}
      </div>
      <div className="card">
        {days.map((d) => (
          <div key={d} className={'meal-day' + (d === t ? ' today' : '')} style={{ gridTemplateColumns: `${slots.length > 2 ? 58 : 74}px repeat(${slots.length}, 1fr)` }}>
            <div className="day">
              <b>{dayName(d)}</b>
              <span className="muted">{formatShort(d)}</span>
            </div>
            {slots.map((sl) => {
              const m = mealAt(d, sl);
              return (
                <button key={sl} className={'slot' + (m ? ' filled' : '')} onClick={() => setSlot({ date: d, slot: sl })}>
                  <span className="lbl">{SLOT_LABEL[sl]}</span>
                  {label(m) ?? <span className="muted">+</span>}
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <div className="spacer" />
      <button className="btn primary block" onClick={toShopping}>
        🛒 Ajouter les ingrédients de la semaine aux courses
      </button>
      <p className="small muted">Seuls les repas à venir avec une recette sont pris en compte. Les quantités identiques sont additionnées.</p>
      {slot && (
        <PickMeal
          date={slot.date}
          slot={slot.slot}
          onClose={() => setSlot(null)}
          onView={(id) => {
            setSlot(null);
            setView(id);
          }}
        />
      )}
      {view && <RecipeView id={view} onClose={() => setView(null)} />}
    </div>
  );
}

function PickMeal({ date, slot, onClose, onView }: { date: string; slot: MealSlot; onClose: () => void; onView: (id: string) => void }) {
  const s = useStore();
  const recipes = useRecords<Recipe>('recipe').sort((a, b) => a.data.title.localeCompare(b.data.title, 'fr'));
  const existing = s.all<Meal>('meal').find((m) => m.data.date === date && m.data.slot === slot);
  const [text, setText] = useState(existing?.data.text ?? '');
  const [q, setQ] = useState('');
  const [servings, setServings] = useState(existing?.data.servings ?? 0);
  const current = existing?.data.recipeId ? recipes.find((r) => r.id === existing.data.recipeId) : undefined;

  const set = (data: Partial<Meal>) => {
    const full: Meal = { date, slot, recipeId: undefined, text: undefined, servings: servings || undefined, ...data };
    if (existing) s.update<Meal>(existing.id, () => full);
    else s.add<Meal>('meal', full);
    onClose();
  };

  const nq = normalize(q);
  const shown = recipes.filter((r) => !nq || normalize(r.data.title).includes(nq));

  return (
    <Sheet title={`${dayName(date)} ${slot}`} onClose={onClose}>
      {current && (
        <div className="card pad" style={{ marginBottom: 12 }}>
          <b>{current.data.title}</b>
          <div className="inline" style={{ marginTop: 8 }}>
            <button className="btn small" onClick={() => onView(current.id)}>
              Voir la recette
            </button>
            <button
              className="btn small danger"
              onClick={() => {
                if (existing) s.remove(existing.id);
                onClose();
              }}
            >
              Retirer
            </button>
          </div>
        </div>
      )}
      <Field label="Texte libre (restes, resto, pizza…)">
        <form
          className="inline"
          onSubmit={(e) => {
            e.preventDefault();
            if (text.trim()) set({ text: text.trim() });
          }}
        >
          <input type="text" value={text} onChange={(e) => setText(e.target.value)} placeholder="Restes de la veille" />
          <button className="btn" type="submit" disabled={!text.trim()}>
            OK
          </button>
        </form>
      </Field>
      <Field label="Nombre de personnes (vide = celui de la recette)">
        <input type="number" min={0} value={servings || ''} onChange={(e) => setServings(Number(e.target.value))} />
      </Field>
      <Field label="Ou choisir une recette">
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Chercher…" />
      </Field>
      {shown.length === 0 ? (
        <Empty>Aucune recette. Ajoutez-en dans « Plus → Recettes ».</Empty>
      ) : (
        <div className="card">
          <ul className="list">
            {shown.map((r) => (
              <li key={r.id} className="row tap" onClick={() => set({ recipeId: r.id })}>
                <div className="grow">
                  <div className="title">{r.data.title}</div>
                  <div className="sub">{r.data.servings} pers.</div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
      {existing && !current && (
        <button
          className="btn danger block"
          style={{ marginTop: 12 }}
          onClick={() => {
            s.remove(existing.id);
            onClose();
          }}
        >
          Vider ce repas
        </button>
      )}
    </Sheet>
  );
}
