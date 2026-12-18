import { useState } from 'react';
import type { BudgetLine, Expense } from '../lib/types';
import { useRecords, useStore } from '../lib/store';
import { CATEGORIES, euros, parseBankCsv } from '../lib/budget';
import { addMonths, diffDays, formatShort, fromISO, monthName, today } from '../lib/dates';
import { getMe } from '../lib/me';
import { Empty, Field, PageHead, Sheet, showToast } from '../components/ui';

const TYPES: [BudgetLine['type'], string, string][] = [
  ['revenu', 'Revenus', 'Salaires, allocations, aides'],
  ['charge', 'Charges fixes', 'Loyer, crédit, énergie, assurances, abonnements'],
  ['epargne', 'Épargne', 'Ce que vous mettez de côté chaque mois'],
  ['enveloppe', 'Enveloppes', 'Plafond par catégorie de dépense'],
];

const c = (v: number) => Math.round(v * 100);

export default function MonthBudget() {
  const s = useStore();
  const lines = useRecords<BudgetLine>('budget');
  const expenses = useRecords<Expense>('expense');
  const [month, setMonth] = useState(today().slice(0, 7));
  const [edit, setEdit] = useState<{ id: string | null; type: BudgetLine['type'] } | null>(null);
  const [csv, setCsv] = useState<ReturnType<typeof parseBankCsv> | null>(null);
  const m = fromISO(month + '-01');
  const sum = (t: BudgetLine['type']) => lines.filter((l) => l.data.type === t).reduce((a, l) => a + c(l.data.amount), 0);
  const income = sum('revenu');
  const fixed = sum('charge');
  const saving = sum('epargne');
  const inMonth = expenses.filter((e) => e.data.date.startsWith(month) && e.data.category !== 'Remboursement');
  const spent = inMonth.reduce((a, e) => a + c(e.data.amount), 0);
  const left = income - fixed - saving - spent;
  const isCurrent = month === today().slice(0, 7);
  const lastDay = addMonths(month + '-01', 1);
  const daysLeft = isCurrent ? Math.max(1, diffDays(lastDay, today())) : 0;
  const byCat = new Map<string, number>();
  for (const e of inMonth) byCat.set(e.data.category, (byCat.get(e.data.category) ?? 0) + c(e.data.amount));
  const envelopes = lines.filter((l) => l.data.type === 'enveloppe');

  return (
    <div>
      <PageHead title="💶 Budget">
        <label className="btn small" style={{ cursor: 'pointer' }}>
          📥 Relevé CSV
          <input
            type="file"
            accept=".csv,text/csv,text/plain"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              const buf = await f.arrayBuffer();
              let text = new TextDecoder('utf-8').decode(buf);
              if (text.includes('\ufffd')) text = new TextDecoder('windows-1252').decode(buf);
              const rows = parseBankCsv(text);
              if (!rows.length) showToast('Aucune dépense reconnue dans ce fichier');
              else setCsv(rows);
              e.target.value = '';
            }}
          />
        </label>
      </PageHead>
      <div className="inline" style={{ marginBottom: 10 }}>
        <button className="icon-btn" onClick={() => setMonth(addMonths(month + '-01', -1).slice(0, 7))} aria-label="Mois précédent">
          ‹
        </button>
        <b style={{ textAlign: 'center', textTransform: 'capitalize' }}>
          {monthName(m.getMonth())} {m.getFullYear()}
        </b>
        <button className="icon-btn" onClick={() => setMonth(addMonths(month + '-01', 1).slice(0, 7))} aria-label="Mois suivant">
          ›
        </button>
      </div>

      {income === 0 ? (
        <div className="card pad hero" style={{ background: '#2f8f6b' }}>
          <div className="small">Combien il vous reste ce mois-ci ?</div>
          <div style={{ margin: '6px 0 10px' }}>Indiquez vos revenus et charges fixes, une fois : l'app calcule le reste à vivre et ce que vous pouvez dépenser par jour.</div>
          <button className="btn" onClick={() => setEdit({ id: null, type: 'revenu' })}>
            + Ajouter un revenu
          </button>
        </div>
      ) : (
        <div className="card pad hero" style={{ background: left < 0 ? '#b3412f' : '#2f8f6b' }}>
          <div className="small">{isCurrent ? 'Il vous reste' : 'Reste en fin de mois'}</div>
          <div className="big">{euros(left)}</div>
          {isCurrent && left > 0 && (
            <div className="small">
              soit <b>{euros(Math.floor(left / daysLeft))}</b> par jour pendant {daysLeft} jour{daysLeft > 1 ? 's' : ''}
            </div>
          )}
          <div className="hero-bar">
            <span style={{ width: `${Math.min(100, ((fixed + saving) / income) * 100)}%`, background: 'rgba(255,255,255,.45)' }} />
            <span style={{ width: `${Math.min(100, (spent / income) * 100)}%`, background: 'rgba(255,255,255,.85)' }} />
          </div>
          <div className="small" style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
            <span>Revenus {euros(income)}</span>
            <span>Fixes {euros(fixed)}</span>
            {saving > 0 && <span>Épargne {euros(saving)}</span>}
            <span>Dépensé {euros(spent)}</span>
          </div>
        </div>
      )}

      {envelopes.length > 0 && (
        <>
          <h2>Enveloppes</h2>
          <div className="card pad">
            {envelopes.map((l) => {
              const used = byCat.get(l.data.category ?? l.data.label) ?? 0;
              const cap = c(l.data.amount);
              const pct = cap ? used / cap : 0;
              return (
                <div key={l.id} className="env" onClick={() => setEdit({ id: l.id, type: 'enveloppe' })}>
                  <div className="inline small">
                    <b>{l.data.category ?? l.data.label}</b>
                    <span style={{ textAlign: 'right' }} className={pct > 1 ? 'danger' : ''}>
                      {euros(used)} / {euros(cap)}
                    </span>
                  </div>
                  <div className="bar">
                    <span style={{ width: `${Math.min(100, pct * 100)}%`, background: pct > 1 ? 'var(--danger)' : pct > 0.8 ? 'var(--warn)' : 'var(--accent)' }} />
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {[...byCat].length > 0 && (
        <>
          <h2>Dépenses par catégorie</h2>
          <div className="card pad">
            {[...byCat]
              .sort((a, b) => b[1] - a[1])
              .map(([cat, v]) => (
                <div key={cat} className="inline small" style={{ marginBottom: 6 }}>
                  <span>{cat}</span>
                  <span style={{ flex: 2 }}>
                    <span style={{ display: 'block', height: 6, borderRadius: 3, background: 'var(--accent)', width: `${Math.max(3, (v / spent) * 100)}%` }} />
                  </span>
                  <span style={{ textAlign: 'right' }}>{euros(v)}</span>
                </div>
              ))}
            <a className="small" href="#/ardoise">
              Voir et ajouter des dépenses ›
            </a>
          </div>
        </>
      )}

      {TYPES.map(([t, label, hint]) => {
        const ls = lines.filter((l) => l.data.type === t);
        return (
          <section key={t}>
            <h2 className="inline">
              <span>{label}</span>
              <button className="btn small ghost" style={{ flex: 'none' }} onClick={() => setEdit({ id: null, type: t })}>
                + Ajouter
              </button>
            </h2>
            {ls.length === 0 ? (
              <p className="small muted" style={{ margin: '0 0 8px' }}>
                {hint}
              </p>
            ) : (
              <div className="card">
                <ul className="list">
                  {ls.map((l) => (
                    <li key={l.id} className="row tap" onClick={() => setEdit({ id: l.id, type: t })}>
                      <div className="grow title">{l.data.type === 'enveloppe' ? l.data.category : l.data.label}</div>
                      <b>{euros(c(l.data.amount))}</b>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        );
      })}
      {expenses.length === 0 && <Empty>Astuce : importez le relevé CSV de votre banque (bouton en haut) pour remplir les dépenses du mois d'un coup.</Empty>}
      {edit && <EditLine id={edit.id} type={edit.type} onClose={() => setEdit(null)} />}
      {csv && (
        <ImportCsv
          rows={csv}
          existing={expenses.map((e) => e.data)}
          onClose={() => setCsv(null)}
          onImport={(rows) => {
            for (const r of rows) s.add<Expense>('expense', { ...r, paidBy: getMe() ?? undefined, split: [], ardoise: false });
            showToast(`${rows.length} dépenses importées`);
            setCsv(null);
          }}
        />
      )}
    </div>
  );
}

function EditLine({ id, type, onClose }: { id: string | null; type: BudgetLine['type']; onClose: () => void }) {
  const s = useStore();
  const existing = id ? s.get<BudgetLine>(id) : undefined;
  const [d, setD] = useState<BudgetLine>(existing?.data ?? { label: '', type, amount: 0, category: type === 'enveloppe' ? 'Courses' : undefined });
  const [amount, setAmount] = useState(existing ? String(existing.data.amount).replace('.', ',') : '');
  const v = Number(amount.replace(',', '.').replace(/\s/g, ''));
  const ok = (type === 'enveloppe' || d.label.trim()) && v > 0;
  const ph: Record<BudgetLine['type'], string> = { revenu: 'Salaire de Julie', charge: 'Loyer', epargne: 'Livret A', enveloppe: '' };
  return (
    <Sheet
      title={TYPES.find(([t]) => t === type)![1]}
      onClose={onClose}
      actions={
        <>
          {existing && (
            <button className="btn danger" onClick={() => (s.remove(existing.id), onClose())}>
              Supprimer
            </button>
          )}
          <button
            className="btn primary"
            disabled={!ok}
            onClick={() => {
              const data = { ...d, label: type === 'enveloppe' ? d.category ?? '' : d.label.trim(), amount: Math.round(v * 100) / 100 };
              if (existing) s.update<BudgetLine>(existing.id, () => data);
              else s.add<BudgetLine>('budget', data);
              onClose();
            }}
          >
            Enregistrer
          </button>
        </>
      }
    >
      {type === 'enveloppe' ? (
        <Field label="Catégorie">
          <select value={d.category} onChange={(e) => setD({ ...d, category: e.target.value })}>
            {CATEGORIES.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </Field>
      ) : (
        <Field label="Libellé">
          <input type="text" value={d.label} onChange={(e) => setD({ ...d, label: e.target.value })} placeholder={ph[type]} autoFocus={!existing} />
        </Field>
      )}
      <Field label={type === 'enveloppe' ? 'Plafond par mois (€)' : 'Montant par mois (€)'}>
        <input type="text" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0,00" />
      </Field>
    </Sheet>
  );
}

function ImportCsv({ rows, existing, onClose, onImport }: { rows: ReturnType<typeof parseBankCsv>; existing: Expense[]; onClose: () => void; onImport: (r: ReturnType<typeof parseBankCsv>) => void }) {
  const dup = (r: (typeof rows)[number]) => existing.some((e) => e.date === r.date && Math.abs(e.amount - r.amount) < 0.005);
  const [sel, setSel] = useState<boolean[]>(rows.map((r) => !dup(r)));
  const [cats, setCats] = useState(rows.map((r) => r.category));
  const n = sel.filter(Boolean).length;
  return (
    <Sheet
      title={`Relevé : ${rows.length} dépenses`}
      onClose={onClose}
      actions={
        <button className="btn primary" disabled={!n} onClick={() => onImport(rows.map((r, i) => ({ ...r, category: cats[i] })).filter((_, i) => sel[i]))}>
          Importer {n} dépense{n > 1 ? 's' : ''}
        </button>
      }
    >
      <p className="small muted" style={{ marginTop: 0 }}>
        Seuls les débits sont repris. Les lignes déjà présentes (même date, même montant) sont décochées. Le fichier reste sur votre téléphone : rien n'est envoyé ailleurs que dans votre foyer.
      </p>
      <div className="card">
        <ul className="list">
          {rows.map((r, i) => (
            <li key={i} className="row">
              <input type="checkbox" style={{ width: 22, height: 22, flex: 'none' }} checked={sel[i]} onChange={() => setSel(sel.map((x, k) => (k === i ? !x : x)))} aria-label={r.label} />
              <div className="grow">
                <div className="title small">{r.label}</div>
                <div className="sub">
                  {formatShort(r.date)}
                  {dup(r) ? ' · déjà saisie ?' : ''}
                </div>
                              <select value={cats[i]} onChange={(e) => setCats(cats.map((x, k) => (k === i ? e.target.value : x)))} style={{ width: 'auto', minHeight: 32, padding: '2px 6px', fontSize: 14, marginTop: 4 }} aria-label="Catégorie">
                {CATEGORIES.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
              </div>

              <b className="small" style={{ width: 70, textAlign: 'right' }}>
                {euros(c(r.amount))}
              </b>
            </li>
          ))}
        </ul>
      </div>
    </Sheet>
  );
}
