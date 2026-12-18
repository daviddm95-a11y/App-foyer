import { useMemo, useState } from 'react';
import type { Entry, LogEntry, Member, Rec } from '../lib/types';
import type { CollectionDef, FieldDef, ModuleDef } from './registry';
import { useRecords, useStore, type Store } from '../lib/store';
import { normalize } from '../lib/shopping';
import { diffDays, formatShort, relativeDay, today } from '../lib/dates';
import { euros } from '../lib/budget';
import { compressImage } from '../lib/images';
import { barcodeBars } from '../lib/barcode';
import { useRoute, go } from '../lib/router';
import { Avatar, Empty, Field, MemberPicker, PageHead, Sheet, showToast, useMembers } from '../components/ui';
import { getMe } from '../lib/me';

type ChecklistItem = { text: string; done: boolean };

function str(v: unknown): string {
  return v === undefined || v === null ? '' : String(v);
}

export function Barcode({ value, height = 90 }: { value: string; height?: number }) {
  const { bars, width } = barcodeBars(value);
  return (
    <div style={{ background: '#fff', padding: '14px 10px 8px', borderRadius: 12, textAlign: 'center' }}>
      <svg viewBox={`0 0 ${width} 40`} width="100%" height={height} preserveAspectRatio="none" role="img" aria-label={`Code-barres ${value}`}>
        {bars.map(([x, w], i) => (
          <rect key={i} x={x} y={0} width={w} height={40} fill="#000" />
        ))}
      </svg>
      <div style={{ color: '#000', fontFamily: 'ui-monospace, monospace', letterSpacing: '0.15em', marginTop: 4 }}>{value}</div>
    </div>
  );
}

function Stars({ value, onChange }: { value: number; onChange?: (v: number) => void }) {
  return (
    <span className="stars" aria-label={`${value} sur 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <button key={i} type="button" disabled={!onChange} onClick={() => onChange?.(i === value ? 0 : i)} aria-label={`${i} étoiles`} className={i <= value ? 'on' : ''}>
          ★
        </button>
      ))}
    </span>
  );
}

function dueBadge(date: string) {
  const n = diffDays(date, today());
  const cls = n < 0 ? 'badge late' : n <= 30 ? 'badge warn' : 'badge';
  return <span className={cls}>{n < 0 ? `dépassé (${formatShort(date)})` : relativeDay(date)}</span>;
}

function listLine(def: CollectionDef, e: Entry, members: Rec<Member>[]): string {
  return def.fields
    .filter((f) => f.inList && e[f.id] !== undefined && e[f.id] !== '' && e[f.id] !== null)
    .map((f) => {
      const v = e[f.id];
      if (f.type === 'money') return euros(Math.round(Number(v) * 100));
      if (f.type === 'date') return formatShort(str(v));
      if (f.type === 'bool') return v ? f.label : '';
      if (f.type === 'rating') return '★'.repeat(Number(v));
      if (f.type === 'member') return members.find((m) => m.id === v)?.data.name ?? '';
      if (f.type === 'members') return (v as string[]).map((id) => members.find((m) => m.id === id)?.data.name).filter(Boolean).join(', ');
      if (f.id === 'pretea') return `Prêté à ${str(v)}`;
      if (f.id === 'arrosage') return `Arrosage tous les ${str(v)} j`;
      if (f.id === 'quantite') return `${str(v)} bout.`;
      return str(v);
    })
    .filter(Boolean)
    .join(' · ');
}

export default function CollectionPage({ mod }: { mod: ModuleDef }) {
  const def = mod.collection!;
  const all = useRecords<Entry>('entry').filter((e) => e.data.module === mod.id);
  const members = useMembers();
  const { query } = useRoute();
  const openId = new URLSearchParams(query).get('id');
  const [q, setQ] = useState('');
  const [group, setGroup] = useState<string | null>(null);
  const [edit, setEdit] = useState<string | 'new' | null>(null);

  const groupField = def.fields.find((f) => f.id === def.groupBy);
  const groups = groupField?.options?.filter((o) => all.some((e) => e.data[groupField.id] === o)) ?? [];
  const nq = normalize(q);
  const shown = all
    .filter((e) => !group || e.data[def.groupBy!] === group)
    .filter((e) => !nq || def.fields.some((f) => ['text', 'textarea', 'select', 'address'].includes(f.type) && normalize(str(e.data[f.id])).includes(nq)))
    .sort((a, b) => {
      if (def.countdown) return str(a.data[def.countdown]).localeCompare(str(b.data[def.countdown])) || 0;
      return str(a.data[def.title]).localeCompare(str(b.data[def.title]), 'fr');
    });

  const close = () => go(mod.route);
  const photoField = def.fields.find((f) => f.type === 'photo');

  return (
    <div>
      <PageHead title={`${mod.emoji} ${mod.name}`} />
      {all.length > 5 && <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Chercher un(e) ${def.singular}…`} aria-label="Chercher" style={{ marginBottom: 10 }} />}
      {groups.length > 1 && (
        <div className="tabs">
          <button className={'chip' + (!group ? ' on' : '')} onClick={() => setGroup(null)}>
            Tout
          </button>
          {groups.map((g) => (
            <button key={g} className={'chip' + (group === g ? ' on' : '')} onClick={() => setGroup(group === g ? null : g)}>
              {g}
            </button>
          ))}
        </div>
      )}
      {shown.length === 0 ? (
        <Empty>
          <div style={{ fontSize: '2.4rem' }}>{mod.emoji}</div>
          {all.length ? 'Rien ne correspond.' : def.empty}
          <br />
          {!all.length && <span className="small">{mod.description}. Touchez « + » pour commencer.</span>}
        </Empty>
      ) : (
        <div className="card">
          <ul className="list">
            {shown.map((e) => {
              const reminders = def.fields.filter((f) => f.remind && e.data[f.id]).map((f) => str(e.data[f.id]));
              const soonest = reminders.sort()[0];
              const cd = def.countdown ? str(e.data[def.countdown]) : '';
              const photo = photoField ? str(e.data[photoField.id]) : '';
              return (
                <li key={e.id} className="row tap" onClick={() => go(`${mod.route}?id=${e.id}`)}>
                  {photo ? <img src={photo} alt="" className="thumb" /> : <span className="tile-ico" style={{ background: mod.color }}>{mod.emoji}</span>}
                  <div className="grow">
                    <div className="title">{str(e.data[def.title])}</div>
                    <div className="sub">{listLine(def, e.data, members)}</div>
                  </div>
                  {cd && cd >= today() ? <span className="badge">J-{diffDays(cd, today())}</span> : soonest && diffDays(soonest, today()) <= 60 ? dueBadge(soonest) : null}
                </li>
              );
            })}
          </ul>
        </div>
      )}
      <button className="fab" style={{ background: mod.color }} onClick={() => setEdit('new')} aria-label={`Ajouter un(e) ${def.singular}`}>
        +
      </button>
      {openId && !edit && <EntryView mod={mod} id={openId} onClose={close} onEdit={() => setEdit(openId)} />}
      {edit && <EntryForm mod={mod} id={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}
    </div>
  );
}

function FieldView({ f, v, members }: { f: FieldDef; v: unknown; members: Rec<Member>[] }) {
  const s = str(v);
  switch (f.type) {
    case 'phone':
      return (
        <div className="inline">
          <span>{s}</span>
          <a className="btn small" href={`tel:${s.replace(/\s/g, '')}`}>
            📞 Appeler
          </a>
          <a className="btn small" href={`sms:${s.replace(/\s/g, '')}`}>
            💬 SMS
          </a>
        </div>
      );
    case 'email':
      return <a href={`mailto:${s}`}>{s}</a>;
    case 'url':
      return (
        <a href={/^https?:/.test(s) ? s : `https://${s}`} target="_blank" rel="noreferrer" style={{ overflowWrap: 'anywhere' }}>
          {s}
        </a>
      );
    case 'address':
      return (
        <div>
          <div>{s}</div>
          <a className="btn small" style={{ marginTop: 6 }} href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(s)}`} target="_blank" rel="noreferrer">
            🗺️ Itinéraire
          </a>
        </div>
      );
    case 'money':
      return <b>{euros(Math.round(Number(v) * 100))}</b>;
    case 'date':
      return (
        <span>
          {formatShort(s)} {s.slice(0, 4)} {f.remind && dueBadge(s)}
        </span>
      );
    case 'bool':
      return <span>{v ? 'Oui' : 'Non'}</span>;
    case 'rating':
      return <Stars value={Number(v)} />;
    case 'photo':
      return <img src={s} alt={f.label} style={{ width: '100%', borderRadius: 12, maxHeight: 420, objectFit: 'contain', background: 'var(--accent-soft)' }} />;
    case 'barcode':
      return <Barcode value={s} />;
    case 'member': {
      const m = members.find((x) => x.id === v);
      return m ? (
        <span className="inline" style={{ justifyContent: 'flex-start' }}>
          <Avatar m={m} /> {m.data.name}
        </span>
      ) : null;
    }
    case 'members':
      return <span>{(v as string[]).map((id) => members.find((m) => m.id === id)?.data.name).filter(Boolean).join(', ')}</span>;
    case 'textarea':
      return <div style={{ whiteSpace: 'pre-wrap' }}>{s}</div>;
    default:
      return <span>{s}</span>;
  }
}

function EntryView({ mod, id, onClose, onEdit }: { mod: ModuleDef; id: string; onClose: () => void; onEdit: () => void }) {
  const s = useStore();
  const def = mod.collection!;
  const e = useRecords<Entry>('entry').find((x) => x.id === id);
  const members = useMembers();
  if (!e) return null;
  const has = (f: FieldDef) => {
    const v = e.data[f.id];
    return v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && v.length === 0) && !(f.type === 'rating' && !v);
  };
  const barcodeFirst = def.fields.find((f) => f.type === 'barcode' && has(f));
  const cd = def.countdown ? str(e.data[def.countdown]) : '';

  return (
    <Sheet
      title={`${mod.emoji} ${str(e.data[def.title])}`}
      onClose={onClose}
      actions={
        <>
          <button
            className="btn danger"
            onClick={() => {
              if (!window.confirm(`Supprimer « ${str(e.data[def.title])} » ?`)) return;
              s.remove(e.id);
              onClose();
              showToast('Supprimé', () => s.restore(e.id));
            }}
          >
            Supprimer
          </button>
          <button className="btn primary" onClick={onEdit}>
            Modifier
          </button>
        </>
      }
    >
      {barcodeFirst && (
        <div style={{ marginBottom: 14 }}>
          <Barcode value={str(e.data[barcodeFirst.id])} height={110} />
          <p className="small muted" style={{ textAlign: 'center' }}>
            Montez la luminosité de l’écran et présentez le code en caisse.
          </p>
        </div>
      )}
      {cd && cd >= today() && (
        <div className="countdown" style={{ background: mod.color }}>
          <b>J-{diffDays(cd, today())}</b>
          <span>{diffDays(cd, today()) === 0 ? "C'est aujourd'hui !" : `jusqu'au ${formatShort(cd)}`}</span>
        </div>
      )}
      <div className="card">
        <ul className="list">
          {def.fields
            .filter((f) => f.id !== def.title && f.type !== 'barcode' && f.type !== 'checklist' && has(f))
            .map((f) => (
              <li key={f.id} className="row" style={{ alignItems: 'flex-start', flexDirection: f.type === 'photo' ? 'column' : 'row' }}>
                <span className="muted small" style={{ width: f.type === 'photo' ? 'auto' : 110, flex: 'none', paddingTop: 2 }}>
                  {f.label}
                </span>
                <div className="grow">
                  <FieldView f={f} v={e.data[f.id]} members={members} />
                </div>
              </li>
            ))}
        </ul>
      </div>
      {def.fields
        .filter((f) => f.type === 'checklist')
        .map((f) => (
          <ChecklistBlock key={f.id} label={f.label} items={(e.data[f.id] as ChecklistItem[]) ?? []} onChange={(items) => s.update<Entry>(e.id, { [f.id]: items })} />
        ))}
      {def.logs && <Logs mod={mod} parentId={e.id} />}
    </Sheet>
  );
}

function ChecklistBlock({ label, items, onChange }: { label: string; items: ChecklistItem[]; onChange: (v: ChecklistItem[]) => void }) {
  const [text, setText] = useState('');
  const done = items.filter((i) => i.done).length;
  return (
    <>
      <h2>
        {label} {items.length > 0 && <span className="small muted">({done}/{items.length})</span>}
      </h2>
      <div className="card">
        <ul className="list">
          {items.map((it, i) => (
            <li key={i} className={'row tap' + (it.done ? ' done' : '')} onClick={() => onChange(items.map((x, k) => (k === i ? { ...x, done: !x.done } : x)))}>
              <span className={'check' + (it.done ? ' on' : '')}>✓</span>
              <div className="grow title">{it.text}</div>
              <button
                className="icon-btn"
                aria-label="Retirer"
                onClick={(ev) => {
                  ev.stopPropagation();
                  onChange(items.filter((_, k) => k !== i));
                }}
              >
                ✕
              </button>
            </li>
          ))}
          <li className="row">
            <form
              className="inline"
              style={{ width: '100%' }}
              onSubmit={(ev) => {
                ev.preventDefault();
                if (!text.trim()) return;
                onChange([...items, { text: text.trim(), done: false }]);
                setText('');
              }}
            >
              <input type="text" value={text} onChange={(ev) => setText(ev.target.value)} placeholder="Ajouter…" />
              <button className="btn small" type="submit">
                +
              </button>
            </form>
          </li>
        </ul>
      </div>
    </>
  );
}

function Logs({ mod, parentId }: { mod: ModuleDef; parentId: string }) {
  const s = useStore();
  const def = mod.collection!.logs!;
  const logs = useRecords<LogEntry>('log')
    .filter((l) => l.data.parentId === parentId)
    .sort((a, b) => b.data.date.localeCompare(a.data.date));
  const [adding, setAdding] = useState(false);
  const [d, setD] = useState<LogEntry>({ module: mod.id, parentId, date: today(), type: def.types[0] });
  const [amount, setAmount] = useState('');
  const total = logs.reduce((a, l) => a + (l.data.amount ?? 0), 0);

  const lastByType = new Map<string, LogEntry>();
  for (const l of [...logs].reverse()) lastByType.set(l.data.type, l.data);

  return (
    <>
      <h2 className="inline">
        <span>{def.label}</span>
        {def.withAmount && total > 0 && <span className="small muted" style={{ textAlign: 'right' }}>Total {euros(Math.round(total * 100))}</span>}
      </h2>
      {def.quick && (
        <button
          className="btn block"
          style={{ marginBottom: 10 }}
          onClick={() => {
            s.add<LogEntry>('log', { module: mod.id, parentId, date: today(), type: def.quick!, by: getMe() ?? undefined });
            showToast(`${def.quick} noté aujourd’hui`);
          }}
        >
          ✓ {def.quick} fait aujourd’hui
          {lastByType.get(def.quick) && <span className="small muted"> (dernier : {relativeDay(lastByType.get(def.quick)!.date)})</span>}
        </button>
      )}
      {adding ? (
        <div className="card pad">
          <div className="grid2">
            <Field label="Quoi">
              <select value={d.type} onChange={(e) => setD({ ...d, type: e.target.value })}>
                {def.types.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </Field>
            <Field label="Date">
              <input type="date" value={d.date} onChange={(e) => e.target.value && setD({ ...d, date: e.target.value })} />
            </Field>
            {def.withAmount && (
              <Field label="Coût (€)">
                <input type="text" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0,00" />
              </Field>
            )}
            {def.withNext && (
              <Field label="Prochaine fois (rappel)">
                <input type="date" value={d.next ?? ''} onChange={(e) => setD({ ...d, next: e.target.value || undefined })} />
              </Field>
            )}
          </div>
          <Field label="Détail">
            <input type="text" value={d.note ?? ''} onChange={(e) => setD({ ...d, note: e.target.value })} placeholder="Vidange, rappel CHPPiL, 45 000 km…" />
          </Field>
          <div className="inline">
            <button className="btn" onClick={() => setAdding(false)}>
              Annuler
            </button>
            <button
              className="btn primary"
              onClick={() => {
                const a = Number(amount.replace(',', '.'));
                s.add<LogEntry>('log', { ...d, amount: a > 0 ? a : undefined, by: getMe() ?? undefined });
                setAdding(false);
                setAmount('');
                setD({ module: mod.id, parentId, date: today(), type: def.types[0] });
              }}
            >
              Ajouter
            </button>
          </div>
        </div>
      ) : (
        <button className="btn block" onClick={() => setAdding(true)}>
          + Ajouter au {def.label.toLowerCase()}
        </button>
      )}
      {logs.length > 0 && (
        <div className="card" style={{ marginTop: 10 }}>
          <ul className="list">
            {logs.map((l) => (
              <li key={l.id} className="row">
                <div className="grow">
                  <div className="title">
                    {l.data.type} <span className="muted small">· {formatShort(l.data.date)} {l.data.date.slice(0, 4)}</span>
                  </div>
                  <div className="sub">
                    {[l.data.note, l.data.amount ? euros(Math.round(l.data.amount * 100)) : ''].filter(Boolean).join(' · ')}
                    {l.data.next && <> · prochain {dueBadge(l.data.next)}</>}
                  </div>
                </div>
                <button className="icon-btn" aria-label="Supprimer" onClick={() => s.remove(l.id)}>
                  🗑
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

function FieldInput({ f, value, onChange }: { f: FieldDef; value: unknown; onChange: (v: unknown) => void }) {
  const [busy, setBusy] = useState(false);
  const s = str(value);
  switch (f.type) {
    case 'textarea':
      return <textarea value={s} onChange={(e) => onChange(e.target.value)} placeholder={f.placeholder} style={{ minHeight: 80 }} />;
    case 'number':
      return <input type="number" inputMode="numeric" value={s} onChange={(e) => onChange(e.target.value === '' ? undefined : Number(e.target.value))} placeholder={f.placeholder} />;
    case 'money':
      return <input type="text" inputMode="decimal" value={s.replace('.', ',')} onChange={(e) => onChange(e.target.value === '' ? undefined : e.target.value)} placeholder="0,00" />;
    case 'date':
      return <input type="date" value={s} onChange={(e) => onChange(e.target.value || undefined)} />;
    case 'select':
      return (
        <select value={s} onChange={(e) => onChange(e.target.value || undefined)}>
          <option value="">—</option>
          {f.options!.map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
      );
    case 'member':
      return <MemberPicker value={s ? [s] : []} onChange={(v) => onChange(v[0])} />;
    case 'members':
      return <MemberPicker multiple value={(value as string[]) ?? []} onChange={(v) => onChange(v)} />;
    case 'phone':
      return <input type="tel" value={s} onChange={(e) => onChange(e.target.value)} placeholder="06 12 34 56 78" />;
    case 'email':
      return <input type="email" value={s} onChange={(e) => onChange(e.target.value)} />;
    case 'url':
      return <input type="url" value={s} onChange={(e) => onChange(e.target.value)} placeholder="https://…" autoCapitalize="off" />;
    case 'rating':
      return <Stars value={Number(value ?? 0)} onChange={onChange} />;
    case 'bool':
      return (
        <div className="chips">
          <button type="button" className={'chip' + (value ? ' on' : '')} onClick={() => onChange(true)}>
            Oui
          </button>
          <button type="button" className={'chip' + (!value ? ' on' : '')} onClick={() => onChange(false)}>
            Non
          </button>
        </div>
      );
    case 'barcode':
      return (
        <>
          <input type="text" inputMode="numeric" value={s} onChange={(e) => onChange(e.target.value.replace(/\s/g, ''))} placeholder="Numéro sous le code-barres" autoCapitalize="off" />
          {s.length >= 4 && (
            <div style={{ marginTop: 8 }}>
              <Barcode value={s} height={60} />
            </div>
          )}
        </>
      );
    case 'photo':
      return (
        <div>
          {s && <img src={s} alt="" style={{ width: '100%', maxHeight: 220, objectFit: 'contain', borderRadius: 12, marginBottom: 8 }} />}
          <div className="inline">
            <label className="btn" style={{ cursor: 'pointer' }}>
              {busy ? 'Traitement…' : s ? '📷 Changer' : '📷 Prendre / choisir une photo'}
              <input
                type="file"
                accept="image/*"
                hidden
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  setBusy(true);
                  try {
                    onChange(await compressImage(file));
                  } catch (err) {
                    showToast((err as Error).message);
                  } finally {
                    setBusy(false);
                  }
                }}
              />
            </label>
            {s && (
              <button type="button" className="btn small" onClick={() => onChange(undefined)}>
                Retirer
              </button>
            )}
          </div>
        </div>
      );
    case 'checklist': {
      const items = (value as ChecklistItem[]) ?? [];
      return (
        <textarea
          value={items.map((i) => (i.done ? '[x] ' : '') + i.text).join('\n')}
          onChange={(e) =>
            onChange(
              e.target.value
                .split('\n')
                .map((l) => l.trimStart())
                .filter((l, i, arr) => l || i === arr.length - 1)
                .map((l) => ({ text: l.replace(/^\[x\]\s*/i, ''), done: /^\[x\]/i.test(l) })),
            )
          }
          placeholder={'Une ligne par élément\nPasseports\nChargeurs'}
        />
      );
    }
    default:
      return <input type="text" value={s} onChange={(e) => onChange(e.target.value)} placeholder={f.placeholder} />;
  }
}

function cleanEntry(def: CollectionDef, d: Entry): Entry {
  const out: Entry = { module: d.module };
  for (const f of def.fields) {
    let v = d[f.id];
    if (f.type === 'money' && typeof v === 'string') v = Number(v.replace(',', '.').replace(/\s/g, '')) || undefined;
    if (f.type === 'checklist' && Array.isArray(v)) v = (v as ChecklistItem[]).filter((i) => i.text.trim());
    if (typeof v === 'string') v = v.trim() || undefined;
    if (v !== undefined) out[f.id] = v;
  }
  return out;
}

export function addEntry(s: Store, module: string, data: Omit<Entry, 'module'>) {
  return s.add<Entry>('entry', { module, ...data });
}

function EntryForm({ mod, id, onClose }: { mod: ModuleDef; id: string | null; onClose: () => void }) {
  const s = useStore();
  const def = mod.collection!;
  const existing = id ? s.get<Entry>(id) : undefined;
  const [d, setD] = useState<Entry>(existing?.data ?? { module: mod.id });
  const missing = def.fields.filter((f) => f.required && !str(d[f.id]).trim());
  const save = () => {
    if (missing.length) return;
    const data = cleanEntry(def, d);
    if (existing) s.update<Entry>(existing.id, () => data);
    else {
      const r = s.add<Entry>('entry', data);
      go(`${mod.route}?id=${r.id}`);
    }
    onClose();
  };
  const groupsOrder = useMemo(() => def.fields, [def]);
  return (
    <Sheet
      title={existing ? `Modifier` : `Nouveau : ${def.singular}`}
      onClose={onClose}
      actions={
        <button className="btn primary" onClick={save} disabled={missing.length > 0}>
          Enregistrer
        </button>
      }
    >
      {groupsOrder.map((f) => (
        <Field key={f.id} label={f.label + (f.required ? ' *' : '')} group={['member', 'members', 'rating', 'bool', 'photo'].includes(f.type)}>
          <FieldInput f={f} value={d[f.id]} onChange={(v) => setD({ ...d, [f.id]: v })} />
        </Field>
      ))}
    </Sheet>
  );
}
