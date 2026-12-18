import { useState } from 'react';
import type { Expense, Member } from '../lib/types';
import { useRecords, useStore } from '../lib/store';
import { balances, CATEGORIES, euros, settle } from '../lib/budget';
import { addMonths, formatShort, fromISO, monthName, today } from '../lib/dates';
import { Avatar, Empty, Field, MemberPicker, PageHead, Sheet, showToast, useMembers } from '../components/ui';

export default function Budget() {
  const expenses = useRecords<Expense>('expense').sort((a, b) => b.data.date.localeCompare(a.data.date));
  const members = useMembers();
  const s = useStore();
  const [month, setMonth] = useState(today().slice(0, 7));
  const [edit, setEdit] = useState<string | 'new' | null>(null);
  const m = fromISO(month + '-01');
  const inMonth = expenses.filter((e) => e.data.date.startsWith(month));
  const total = inMonth.reduce((a, e) => a + Math.round(e.data.amount * 100), 0);
  const byCat = new Map<string, number>();
  for (const e of inMonth) byCat.set(e.data.category, (byCat.get(e.data.category) ?? 0) + Math.round(e.data.amount * 100));
  const debts = settle(balances(expenses.map((e) => e.data)));
  const name = (id: string) => members.find((x) => x.id === id)?.data.name ?? '?';

  return (
    <div>
      <PageHead title="🧾 Dépenses et ardoise" />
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
      <div className="card stat">
        <span className="muted small">Total du mois</span>
        <b>{euros(total)}</b>
        {[...byCat]
          .sort((a, b) => b[1] - a[1])
          .map(([c, v]) => (
            <div key={c} className="inline small" style={{ marginTop: 6 }}>
              <span>{c}</span>
              <span style={{ flex: 2 }}>
                <span style={{ display: 'block', height: 6, borderRadius: 3, background: 'var(--accent)', width: `${Math.max(4, (v / total) * 100)}%` }} />
              </span>
              <span style={{ textAlign: 'right' }}>{euros(v)}</span>
            </div>
          ))}
      </div>

      {debts.length > 0 && (
        <>
          <h2>Qui doit quoi</h2>
          <div className="card">
            <ul className="list">
              {debts.map((d, i) => (
                <li key={i} className="row">
                  <div className="grow">
                    <b>{name(d.from)}</b> doit <b>{euros(d.cents)}</b> à <b>{name(d.to)}</b>
                  </div>
                  <button
                    className="btn small"
                    onClick={() => {
                      s.add<Expense>('expense', { label: 'Remboursement', amount: d.cents / 100, date: today(), paidBy: d.from, category: 'Remboursement', split: [d.to] });
                      showToast('Remboursement enregistré');
                    }}
                  >
                    Réglé
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}

      <h2>Dépenses du mois</h2>
      {inMonth.length === 0 ? (
        <Empty>Aucune dépense ce mois-ci.</Empty>
      ) : (
        <div className="card">
          <ul className="list">
            {inMonth.map((e) => (
              <li key={e.id} className="row tap" onClick={() => setEdit(e.id)}>
                <Avatar m={members.find((x) => x.id === e.data.paidBy)} />
                <div className="grow">
                  <div className="title">{e.data.label}</div>
                  <div className="sub">
                    {formatShort(e.data.date)} · {e.data.category}
                    {e.data.ardoise === false ? ' · hors ardoise' : ''}
                  </div>
                </div>
                <b>{euros(Math.round(e.data.amount * 100))}</b>
              </li>
            ))}
          </ul>
        </div>
      )}
      <button className="fab" onClick={() => setEdit('new')} aria-label="Nouvelle dépense">
        +
      </button>
      {edit && <EditExpense id={edit === 'new' ? null : edit} members={members} onClose={() => setEdit(null)} />}
    </div>
  );
}

function EditExpense({ id, members, onClose }: { id: string | null; members: { id: string; data: Member }[]; onClose: () => void }) {
  const s = useStore();
  const existing = id ? s.get<Expense>(id) : undefined;
  const [d, setD] = useState<Expense>(existing?.data ?? { label: '', amount: 0, date: today(), category: 'Courses', split: members.map((m) => m.id), paidBy: members[0]?.id });
  const [amount, setAmount] = useState(existing ? String(existing.data.amount).replace('.', ',') : '');
  const value = Number(amount.replace(',', '.').replace(/\s/g, ''));
  const sharesOk = !d.shares || Math.abs(Object.values(d.shares).reduce((a, x) => a + x, 0) - value) < 0.01;
  const ok = d.label.trim() && value > 0 && sharesOk;
  const save = () => {
    if (!ok) return;
    const data = { ...d, label: d.label.trim(), amount: Math.round(value * 100) / 100, shares: d.split.length > 1 ? d.shares && Object.fromEntries(d.split.map((m) => [m, d.shares![m] ?? 0])) : undefined };
    if (existing) s.update<Expense>(existing.id, () => data);
    else s.add<Expense>('expense', data);
    onClose();
  };
  return (
    <Sheet
      title={existing ? 'Modifier la dépense' : 'Nouvelle dépense'}
      onClose={onClose}
      actions={
        <>
          {existing && (
            <button
              className="btn danger"
              onClick={() => {
                s.remove(existing.id);
                onClose();
                showToast('Dépense supprimée', () => s.restore(existing.id));
              }}
            >
              Supprimer
            </button>
          )}
          <button className="btn primary" onClick={save} disabled={!ok}>
            Enregistrer
          </button>
        </>
      }
    >
      <div className="grid2">
        <Field label="Quoi ?">
          <input type="text" value={d.label} onChange={(e) => setD({ ...d, label: e.target.value })} placeholder="Supermarché" />
        </Field>
        <Field label="Montant (€)">
          <input type="text" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0,00" />
        </Field>
      </div>
      <Field label="Date">
        <input type="date" value={d.date} onChange={(e) => e.target.value && setD({ ...d, date: e.target.value })} />
      </Field>
      <Field label="Catégorie">
        <select value={d.category} onChange={(e) => setD({ ...d, category: e.target.value })}>
          {[...CATEGORIES, ...(CATEGORIES.includes(d.category) ? [] : [d.category])].map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </Field>
      <Field group label="Payé par">
        <MemberPicker value={d.paidBy ? [d.paidBy] : []} onChange={(v) => setD({ ...d, paidBy: v[0] })} />
      </Field>
      <Field group label="Partagé entre (pour « qui doit quoi »)">
        <MemberPicker multiple value={d.split} onChange={(v) => setD({ ...d, split: v, ardoise: v.length ? undefined : false })} />
      </Field>
      {d.split.length > 1 && (
        <Field group label="Répartition">
          <div className="chips" style={{ marginBottom: 8 }}>
            <button type="button" className={'chip' + (!d.shares ? ' on' : '')} onClick={() => setD({ ...d, shares: undefined })}>
              À parts égales
            </button>
            <button
              type="button"
              className={'chip' + (d.shares ? ' on' : '')}
              onClick={() => setD({ ...d, shares: Object.fromEntries(d.split.map((m) => [m, Math.round((value / d.split.length) * 100) / 100 || 0])) })}
            >
              Montants différents
            </button>
          </div>
          {d.shares &&
            d.split.map((id) => (
              <div key={id} className="inline" style={{ marginBottom: 6 }}>
                <span>{members.find((m) => m.id === id)?.data.name}</span>
                <input
                  type="text"
                  inputMode="decimal"
                  aria-label="Part"
                  value={String(d.shares![id] ?? 0).replace('.', ',')}
                  onChange={(e) => setD({ ...d, shares: { ...d.shares!, [id]: Number(e.target.value.replace(',', '.')) || 0 } })}
                />
              </div>
            ))}
          {d.shares && Math.abs(Object.values(d.shares).reduce((a, x) => a + x, 0) - value) > 0.009 && (
            <p className="small" style={{ color: 'var(--danger)' }}>
              Le total des parts ({Object.values(d.shares).reduce((a, x) => a + x, 0).toFixed(2).replace('.', ',')} €) ne correspond pas au montant.
            </p>
          )}
        </Field>
      )}
    </Sheet>
  );
}
