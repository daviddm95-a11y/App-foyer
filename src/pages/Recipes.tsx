import { useMemo, useState } from 'react';
import type { Meal, MealSlot, Recipe } from '../lib/types';
import { useRecords, useStore } from '../lib/store';
import { formatIngredient, normalize, parseIngredient, scaleQty } from '../lib/shopping';
import { recipeFromText } from '../lib/recipeImport';
import { Empty, Field, PageHead, Sheet, showToast } from '../components/ui';
import { addItemsToList, DEFAULT_LIST_ID } from './Shopping';
import { today } from '../lib/dates';

export default function Recipes() {
  const recipes = useRecords<Recipe>('recipe').sort((a, b) => a.data.title.localeCompare(b.data.title, 'fr'));
  const [q, setQ] = useState('');
  const [tag, setTag] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [edit, setEdit] = useState<string | 'new' | null>(null);
  const [paste, setPaste] = useState(false);

  const tags = useMemo(() => [...new Set(recipes.flatMap((r) => r.data.tags))].sort(), [recipes]);
  const nq = normalize(q);
  const shown = recipes.filter(
    (r) => (!tag || r.data.tags.includes(tag)) && (!nq || normalize(r.data.title).includes(nq) || r.data.ingredients.some((i) => normalize(i.name).includes(nq))),
  );

  return (
    <div>
      <PageHead title="Recettes">
        <button className="btn small" onClick={() => setPaste(true)}>
          Coller une recette
        </button>
      </PageHead>
      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Chercher une recette ou un ingrédient…" aria-label="Chercher" />
      {tags.length > 0 && (
        <div className="tabs" style={{ marginTop: 10 }}>
          <button className={'chip' + (!tag ? ' on' : '')} onClick={() => setTag(null)}>
            Toutes
          </button>
          {tags.map((t) => (
            <button key={t} className={'chip' + (tag === t ? ' on' : '')} onClick={() => setTag(tag === t ? null : t)}>
              {t}
            </button>
          ))}
        </div>
      )}
      <div className="spacer" />
      {shown.length === 0 ? (
        <Empty>{recipes.length ? 'Aucune recette ne correspond.' : 'Pas encore de recette. Touchez « + » ou « Coller une recette ».'}</Empty>
      ) : (
        <div className="card">
          <ul className="list">
            {shown.map((r) => (
              <li key={r.id} className="row tap" onClick={() => setOpen(r.id)}>
                <div className="grow">
                  <div className="title">{r.data.title}</div>
                  <div className="sub">
                    {r.data.servings} pers.
                    {(r.data.prepMin || r.data.cookMin) && ` · ${(r.data.prepMin ?? 0) + (r.data.cookMin ?? 0)} min`}
                    {r.data.tags.length > 0 && ` · ${r.data.tags.join(', ')}`}
                  </div>
                </div>
                <span className="muted">›</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <button className="fab" onClick={() => setEdit('new')} aria-label="Nouvelle recette">
        +
      </button>
      {open && (
        <RecipeView
          id={open}
          onClose={() => setOpen(null)}
          onEdit={() => {
            setEdit(open);
            setOpen(null);
          }}
        />
      )}
      {edit && <EditRecipe id={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}
      {paste && <PasteRecipe onClose={() => setPaste(false)} onCreated={(id) => setOpen(id)} />}
    </div>
  );
}

export function RecipeView({ id, onClose, onEdit }: { id: string; onClose: () => void; onEdit?: () => void }) {
  const s = useStore();
  const r = s.get<Recipe>(id);
  const [servings, setServings] = useState(r?.data.servings ?? 4);
  const [plan, setPlan] = useState(false);
  if (!r) return null;
  const f = servings / (r.data.servings || 1);
  const ings = r.data.ingredients.map((i) => ({ ...i, qty: scaleQty(i.qty, f) }));
  return (
    <Sheet
      title={r.data.title}
      onClose={onClose}
      actions={
        <>
          {onEdit && (
            <button className="btn" onClick={onEdit}>
              Modifier
            </button>
          )}
          <button className="btn" onClick={() => setPlan(true)}>
            Planifier
          </button>
          <button
            className="btn primary"
            onClick={() => {
              const listId = localStorage.getItem('foyer:list') ?? DEFAULT_LIST_ID;
              const n = addItemsToList(s, listId, ings);
              showToast(`${n} ingrédient(s) ajouté(s) aux courses`);
            }}
          >
            + Courses
          </button>
        </>
      }
    >
      <div className="inline" style={{ marginBottom: 8 }}>
        <span className="muted small" style={{ flex: 'none' }}>
          Personnes
        </span>
        <button className="icon-btn" onClick={() => setServings(Math.max(1, servings - 1))} aria-label="Moins">
          −
        </button>
        <b style={{ flex: 'none' }}>{servings}</b>
        <button className="icon-btn" onClick={() => setServings(servings + 1)} aria-label="Plus">
          +
        </button>
        <span className="small muted" style={{ textAlign: 'right' }}>
          {r.data.prepMin ? `Prép. ${r.data.prepMin} min` : ''} {r.data.cookMin ? ` Cuisson ${r.data.cookMin} min` : ''}
        </span>
      </div>
      <h2>Ingrédients</h2>
      <div className="card">
        <ul className="list">
          {ings.map((i, k) => (
            <li key={k} className="row" style={{ minHeight: 40 }}>
              {formatIngredient(i)}
            </li>
          ))}
        </ul>
      </div>
      {r.data.steps.length > 0 && (
        <>
          <h2>Préparation</h2>
          <ol className="recipe-steps">
            {r.data.steps.map((st, k) => (
              <li key={k}>{st}</li>
            ))}
          </ol>
        </>
      )}
      {r.data.source && (
        <p className="small muted">
          Source :{' '}
          {/^https?:/.test(r.data.source) ? (
            <a href={r.data.source} target="_blank" rel="noreferrer">
              {r.data.source}
            </a>
          ) : (
            r.data.source
          )}
        </p>
      )}
      {plan && <PlanRecipe recipeId={id} servings={servings} onClose={() => setPlan(false)} />}
    </Sheet>
  );
}

function PlanRecipe({ recipeId, servings, onClose }: { recipeId: string; servings: number; onClose: () => void }) {
  const s = useStore();
  const [date, setDate] = useState(today());
  const [slot, setSlot] = useState<MealSlot>('soir');
  return (
    <Sheet
      title="Planifier le repas"
      onClose={onClose}
      actions={
        <button
          className="btn primary"
          onClick={() => {
            const existing = s.all<Meal>('meal').find((m) => m.data.date === date && m.data.slot === slot);
            if (existing) s.update<Meal>(existing.id, { recipeId, text: undefined, servings });
            else s.add<Meal>('meal', { date, slot, recipeId, servings });
            showToast('Ajouté au menu');
            onClose();
          }}
        >
          Ajouter au menu
        </button>
      }
    >
      <Field label="Jour">
        <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
      </Field>
      <div className="chips">
        {(['matin', 'midi', 'gouter', 'soir'] as MealSlot[]).map((x) => (
          <button key={x} className={'chip' + (slot === x ? ' on' : '')} onClick={() => setSlot(x)}>
            {{ matin: 'Matin', midi: 'Midi', gouter: 'Goûter', soir: 'Soir' }[x]}
          </button>
        ))}
      </div>
    </Sheet>
  );
}

export function EditRecipe({ id, onClose, initial }: { id: string | null; onClose: () => void; initial?: Recipe }) {
  const s = useStore();
  const existing = id ? s.get<Recipe>(id) : undefined;
  const base = existing?.data ?? initial ?? { title: '', servings: 4, ingredients: [], steps: [], tags: [] };
  const [title, setTitle] = useState(base.title);
  const [servings, setServings] = useState(base.servings);
  const [prep, setPrep] = useState(base.prepMin ? String(base.prepMin) : '');
  const [cook, setCook] = useState(base.cookMin ? String(base.cookMin) : '');
  const [tags, setTags] = useState(base.tags.join(', '));
  const [ings, setIngs] = useState(base.ingredients.map(formatIngredient).join('\n'));
  const [steps, setSteps] = useState(base.steps.join('\n'));
  const [source, setSource] = useState(base.source ?? '');

  const save = () => {
    if (!title.trim()) return;
    const data: Recipe = {
      title: title.trim(),
      servings: Math.max(1, servings || 1),
      prepMin: Number(prep) || undefined,
      cookMin: Number(cook) || undefined,
      tags: tags
        .split(',')
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean),
      ingredients: ings
        .split('\n')
        .map((l) => l.replace(/^[-•*]\s*/, '').trim())
        .filter(Boolean)
        .map(parseIngredient),
      steps: steps
        .split('\n')
        .map((l) => l.replace(/^(\d+[.)]|[-•*])\s*/, '').trim())
        .filter(Boolean),
      source: source.trim() || undefined,
    };
    if (existing) s.update<Recipe>(existing.id, () => data);
    else s.add<Recipe>('recipe', data);
    onClose();
  };

  return (
    <Sheet
      title={existing ? 'Modifier la recette' : 'Nouvelle recette'}
      onClose={onClose}
      actions={
        <>
          {existing && (
            <button
              className="btn danger"
              onClick={() => {
                if (!window.confirm('Supprimer cette recette ?')) return;
                s.remove(existing.id);
                onClose();
                showToast('Recette supprimée', () => s.restore(existing.id));
              }}
            >
              Supprimer
            </button>
          )}
          <button className="btn primary" onClick={save} disabled={!title.trim()}>
            Enregistrer
          </button>
        </>
      }
    >
      <Field label="Nom">
        <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Lasagnes de mamie" />
      </Field>
      <div className="grid2">
        <Field label="Personnes">
          <input type="number" min={1} value={servings} onChange={(e) => setServings(Number(e.target.value))} />
        </Field>
        <Field label="Catégories (séparées par des virgules)">
          <input type="text" value={tags} onChange={(e) => setTags(e.target.value)} placeholder="plat, rapide" />
        </Field>
        <Field label="Préparation (min)">
          <input type="number" min={0} value={prep} onChange={(e) => setPrep(e.target.value)} />
        </Field>
        <Field label="Cuisson (min)">
          <input type="number" min={0} value={cook} onChange={(e) => setCook(e.target.value)} />
        </Field>
      </div>
      <Field label="Ingrédients (un par ligne : « 200 g de farine »)">
        <textarea value={ings} onChange={(e) => setIngs(e.target.value)} placeholder={'500 g de pâtes\n2 tomates\n1 oignon'} />
      </Field>
      <Field label="Étapes (une par ligne)">
        <textarea value={steps} onChange={(e) => setSteps(e.target.value)} style={{ minHeight: 140 }} />
      </Field>
      <Field label="Source (lien ou livre, facultatif)">
        <input type="text" value={source} onChange={(e) => setSource(e.target.value)} />
      </Field>
    </Sheet>
  );
}

function PasteRecipe({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const [text, setText] = useState('');
  const [draft, setDraft] = useState<Recipe | null>(null);
  const s = useStore();
  if (draft)
    return (
      <EditRecipe
        id={null}
        initial={draft}
        onClose={() => {
          const last = s
            .all<Recipe>('recipe')
            .filter((r) => r.data.title === draft.title)
            .sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0];
          onClose();
          if (last) onCreated(last.id);
        }}
      />
    );
  return (
    <Sheet
      title="Coller une recette"
      onClose={onClose}
      actions={
        <button className="btn primary" disabled={!text.trim()} onClick={() => setDraft(recipeFromText(text))}>
          Continuer
        </button>
      }
    >
      <p className="small muted">
        Copiez une recette depuis un site ou un message (titre, puis ingrédients et étapes) et collez-la ici. Vous pourrez corriger avant d’enregistrer.
      </p>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        style={{ minHeight: 240 }}
        placeholder={'Gratin dauphinois\n\nIngrédients\n- 1 kg de pommes de terre\n- 50 cl de crème\n\nPréparation\n1. Éplucher…'}
      />
    </Sheet>
  );
}
