import { useEffect, useRef, useState } from 'react';
import type { Bin, Member, Message, Note, Task } from '../lib/types';
import { useRecords, useStore } from '../lib/store';
import { addDays, dayName, diffDays, formatShort, relativeDay, today, JOURS_COURTS } from '../lib/dates';
import { describeRepeat } from '../lib/recurrence';
import { binOn, nextCollection } from '../lib/bins';
import { useMe } from '../lib/me';
import { Avatar, Check, Empty, Field, PageHead, Sheet, showToast, useMembers } from '../components/ui';
import { assigneesOf, completeTask, EditTask, turnOf } from './Tasks';
import { MeBanner } from './Modules';

// ---------------------------------------------------------------- Routines

export function Routines() {
  const s = useStore();
  const tasks = useRecords<Task>('task').filter((t) => t.data.repeat.type !== 'none' && !t.data.done);
  const members = useMembers();
  const me = useMe();
  const [edit, setEdit] = useState<string | 'new' | null>(null);
  const ref = today();
  const monthStart = ref.slice(0, 8) + '01';
  const name = (id?: string) => members.find((m) => m.id === id)?.data.name;

  // Score du mois : qui a fait combien de routines
  const score = new Map<string, number>();
  for (const t of useRecords<Task>('task')) for (const h of t.data.history) if (h.by && h.date >= monthStart) score.set(h.by, (score.get(h.by) ?? 0) + 1);
  const sorted = tasks.sort((a, b) => (a.data.due ?? '9999').localeCompare(b.data.due ?? '9999'));

  return (
    <div>
      <PageHead title="🔁 Routines" />
      <MeBanner />
      {score.size > 0 && (
        <div className="card pad" style={{ marginBottom: 12 }}>
          <div className="small muted" style={{ marginBottom: 6 }}>
            Ce mois-ci
          </div>
          <div className="chips">
            {[...score]
              .sort((a, b) => b[1] - a[1])
              .map(([id, n]) => {
                const m = members.find((x) => x.id === id);
                return m ? (
                  <span key={id} className="chip" style={{ cursor: 'default' }}>
                    <Avatar m={m} size={22} /> {m.data.name} · {n}
                  </span>
                ) : null;
              })}
          </div>
        </div>
      )}
      {sorted.length === 0 ? (
        <Empty>
          <div style={{ fontSize: '2.4rem' }}>🔁</div>
          Aucune routine. Une routine est une tâche qui revient : vider le lave-vaisselle, nourrir le chat, aspirateur le samedi…
          <br />
          <span className="small">Avec plusieurs personnes, choisissez « Chacun son tour » : l'app sait à qui c'est le tour.</span>
        </Empty>
      ) : (
        <div className="card">
          <ul className="list">
            {sorted.map((t) => {
              const last = t.data.history[t.data.history.length - 1];
              const turn = turnOf(t.data);
              const a = assigneesOf(t.data);
              const late = t.data.due && diffDays(t.data.due, ref) < 0;
              const dueToday = t.data.due && diffDays(t.data.due, ref) <= 0;
              const mine = me && (turn === me || (!turn && a.includes(me)));
              return (
                <li key={t.id} className="row tap" onClick={() => setEdit(t.id)}>
                  <Check on={false} onClick={() => completeTask(s, t.id)} label={`J'ai fait « ${t.data.title} »`} />
                  <div className="grow">
                    <div className="title">
                      {t.data.title} {mine && dueToday && <span className="badge">pour moi</span>}
                    </div>
                    <div className="sub">
                      {t.data.due && <span className={'badge' + (late ? ' late' : '')}>{relativeDay(t.data.due)}</span>} ↻ {describeRepeat(t.data.repeat)}
                      {turn ? ` · au tour de ${name(turn)}` : a.length ? ` · ${a.map(name).filter(Boolean).join(', ')}` : ''}
                    </div>
                    {last && (
                      <div className="sub">
                        Dernière fois {relativeDay(last.date)}
                        {last.by && name(last.by) ? ` par ${name(last.by)}` : ''}
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      <button className="fab" onClick={() => setEdit('new')} aria-label="Nouvelle routine">
        +
      </button>
      {edit && <EditTask id={edit === 'new' ? null : edit} onClose={() => setEdit(null)} routine />}
    </div>
  );
}

// ---------------------------------------------------------------- Notes

const NOTE_COLORS = ['', '#fff3c4', '#e3efe9', '#e3ecf8', '#f8e3ea', '#efe6f8'];

function NoteBody({ body, onToggle }: { body: string; onToggle?: (line: number) => void }) {
  return (
    <div className="note-body">
      {body.split('\n').map((l, i) => {
        const m = /^\s*[-*]\s*\[( |x|X)\]\s?(.*)$/.exec(l);
        if (m)
          return (
            <div
              key={i}
              className={'note-check' + (m[1] !== ' ' ? ' done' : '')}
              onClick={(e) => {
                if (!onToggle) return;
                e.stopPropagation();
                onToggle(i);
              }}
            >
              <span className={'check small' + (m[1] !== ' ' ? ' on' : '')}>✓</span> {m[2]}
            </div>
          );
        return <div key={i}>{l || '\u00a0'}</div>;
      })}
    </div>
  );
}

function toggleLine(body: string, line: number): string {
  return body
    .split('\n')
    .map((l, i) => (i !== line ? l : /\[( )\]/.test(l) ? l.replace('[ ]', '[x]') : l.replace(/\[(x|X)\]/, '[ ]')))
    .join('\n');
}

export function Notes() {
  const s = useStore();
  const notes = useRecords<Note>('note');
  const members = useMembers();
  const me = useMe();
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState<string | 'new' | null>(null);
  const shown = notes
    .filter((n) => !q || (n.data.title + ' ' + n.data.body).toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => Number(!!b.data.pinned) - Number(!!a.data.pinned) || b.updated_at.localeCompare(a.updated_at));
  return (
    <div>
      <PageHead title="📝 Notes" />
      {notes.length > 4 && <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Chercher dans les notes…" style={{ marginBottom: 10 }} />}
      {shown.length === 0 ? (
        <Empty>
          <div style={{ fontSize: '2.4rem' }}>📝</div>
          {notes.length ? 'Aucune note ne correspond.' : 'Codes Wi-Fi, idées de week-end, liste pour la nounou… Tout le foyer voit les mêmes notes.'}
        </Empty>
      ) : (
        <div className="notes-grid">
          {shown.map((n) => {
            const by = members.find((m) => m.id === n.data.by);
            return (
              <div key={n.id} className="card note" style={n.data.color ? { background: n.data.color, color: '#1f2a27' } : undefined} onClick={() => setEdit(n.id)}>
                {n.data.pinned && <span className="pin">📌</span>}
                {n.data.title && <b>{n.data.title}</b>}
                <NoteBody body={n.data.body.split('\n').slice(0, 12).join('\n')} onToggle={(line) => s.update<Note>(n.id, { body: toggleLine(n.data.body, line) })} />
                {by && <div className="small" style={{ opacity: 0.6, marginTop: 6 }}>{by.data.name}</div>}
              </div>
            );
          })}
        </div>
      )}
      <button className="fab" onClick={() => setEdit('new')} aria-label="Nouvelle note">
        +
      </button>
      {edit && <EditNote id={edit === 'new' ? null : edit} me={me} onClose={() => setEdit(null)} />}
    </div>
  );
}

function EditNote({ id, me, onClose }: { id: string | null; me: string | null; onClose: () => void }) {
  const s = useStore();
  const existing = id ? s.get<Note>(id) : undefined;
  const [d, setD] = useState<Note>(existing?.data ?? { title: '', body: '', by: me ?? undefined });
  const save = () => {
    if (!d.title.trim() && !d.body.trim()) return onClose();
    if (existing) s.update<Note>(existing.id, () => d);
    else s.add<Note>('note', d);
    onClose();
  };
  return (
    <Sheet
      title={existing ? 'Note' : 'Nouvelle note'}
      onClose={save}
      actions={
        <>
          {existing && (
            <button
              className="btn danger"
              onClick={() => {
                s.remove(existing.id);
                onClose();
                showToast('Note supprimée', () => s.restore(existing.id));
              }}
            >
              Supprimer
            </button>
          )}
          <button className="btn primary" onClick={save}>
            OK
          </button>
        </>
      }
    >
      <input type="text" value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} placeholder="Titre" style={{ fontWeight: 600, marginBottom: 8 }} />
      <textarea value={d.body} onChange={(e) => setD({ ...d, body: e.target.value })} placeholder={'Écrivez ici…\n- [ ] une case à cocher'} style={{ minHeight: 200 }} autoFocus={!existing} />
      <div className="inline" style={{ marginTop: 8, flexWrap: 'wrap' }}>
        <button type="button" className="btn small" onClick={() => setD({ ...d, body: (d.body && !d.body.endsWith('\n') ? d.body + '\n' : d.body) + '- [ ] ' })}>
          ☑ Case à cocher
        </button>
        <button type="button" className={'btn small' + (d.pinned ? ' primary' : '')} onClick={() => setD({ ...d, pinned: !d.pinned })}>
          📌 Épingler
        </button>
        <span className="chips" style={{ flex: 'none' }}>
          {NOTE_COLORS.map((c) => (
            <button
              type="button"
              key={c || 'none'}
              aria-label={c ? 'Couleur' : 'Sans couleur'}
              className="swatch"
              style={{ background: c || 'var(--card)', outline: (d.color ?? '') === c ? '2px solid var(--accent)' : undefined }}
              onClick={() => setD({ ...d, color: c || undefined })}
            />
          ))}
        </span>
      </div>
    </Sheet>
  );
}

// ---------------------------------------------------------------- Poubelles

const BIN_PRESETS: [string, string][] = [
  ['Ordures ménagères', '#5b6168'],
  ['Recyclables (jaune)', '#e0b52b'],
  ['Verre', '#3f9a5a'],
  ['Biodéchets', '#8a5a3c'],
  ['Papiers (bleu)', '#3b6fb6'],
  ['Encombrants', '#9a6fb6'],
];

export function Bins() {
  const bins = useRecords<Bin>('bin');
  const [edit, setEdit] = useState<string | 'new' | null>(null);
  const ref = today();
  const days = Array.from({ length: 14 }, (_, i) => addDays(ref, i));
  return (
    <div>
      <PageHead title="🗑️ Poubelles" />
      {bins.length === 0 ? (
        <Empty>
          <div style={{ fontSize: '2.4rem' }}>🗑️</div>
          Indiquez les jours de collecte de chaque bac : l'accueil vous rappelle de le sortir la veille au soir.
        </Empty>
      ) : (
        <>
          <div className="card">
            <ul className="list">
              {bins.map((b) => {
                const n = nextCollection(b.data, ref);
                const soon = n && diffDays(n, ref) <= 1;
                return (
                  <li key={b.id} className="row tap" onClick={() => setEdit(b.id)}>
                    <span className="bin" style={{ background: b.data.color }} />
                    <div className="grow">
                      <div className="title">{b.data.name}</div>
                      <div className="sub">
                        {b.data.days.map((d) => ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'][d]).join(', ')}
                        {b.data.every > 1 ? `, une semaine sur ${b.data.every}` : ''}
                      </div>
                    </div>
                    {n && <span className={'badge' + (soon ? ' warn' : '')}>{n === ref ? "aujourd'hui" : n === addDays(ref, 1) ? 'demain : sortir ce soir' : relativeDay(n)}</span>}
                  </li>
                );
              })}
            </ul>
          </div>
          <h2>Les 2 prochaines semaines</h2>
          <div className="card pad">
            <div className="bin-cal">
              {days.map((d) => (
                <div key={d} className={'bin-day' + (d === ref ? ' today' : '')}>
                  <span className="small muted">{JOURS_COURTS[(new Date(d + 'T12:00').getDay() + 6) % 7]}</span>
                  <b>{Number(d.slice(8))}</b>
                  <span style={{ display: 'flex', gap: 2, justifyContent: 'center', minHeight: 10 }}>
                    {bins
                      .filter((b) => binOn(b.data, d))
                      .map((b) => (
                        <span key={b.id} className="dot" style={{ background: b.data.color, width: 9, height: 9 }} title={b.data.name} />
                      ))}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
      <button className="fab" onClick={() => setEdit('new')} aria-label="Ajouter un bac">
        +
      </button>
      {edit && <EditBin id={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}
    </div>
  );
}

function EditBin({ id, onClose }: { id: string | null; onClose: () => void }) {
  const s = useStore();
  const existing = id ? s.get<Bin>(id) : undefined;
  const [d, setD] = useState<Bin>(existing?.data ?? { name: '', color: BIN_PRESETS[0][1], days: [], every: 1, start: today() });
  const [skip, setSkip] = useState('');
  const ok = d.name.trim() && d.days.length > 0;
  const save = () => {
    if (!ok) return;
    // La date de référence doit tomber un jour de collecte (pour le rythme « une semaine sur deux »).
    let start = d.start;
    for (let i = 0; i < 7 && !d.days.includes((new Date(start + 'T12:00').getDay() + 6) % 7); i++) start = addDays(start, 1);
    const data = { ...d, name: d.name.trim(), start };
    if (existing) s.update<Bin>(existing.id, () => data);
    else s.add<Bin>('bin', data);
    onClose();
  };
  return (
    <Sheet
      title={existing ? 'Modifier le bac' : 'Nouveau bac'}
      onClose={onClose}
      actions={
        <>
          {existing && (
            <button className="btn danger" onClick={() => (s.remove(existing.id), onClose())}>
              Supprimer
            </button>
          )}
          <button className="btn primary" disabled={!ok} onClick={save}>
            Enregistrer
          </button>
        </>
      }
    >
      {!existing && (
        <div className="chips" style={{ marginBottom: 12 }}>
          {BIN_PRESETS.map(([n, c]) => (
            <button key={n} type="button" className={'chip' + (d.name === n ? ' on' : '')} onClick={() => setD({ ...d, name: n, color: c })}>
              <span className="dot" style={{ background: c }} /> {n}
            </button>
          ))}
        </div>
      )}
      <Field label="Nom du bac">
        <input type="text" value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} />
      </Field>
      <Field group label="Jours de collecte">
        <div className="chips">
          {JOURS_COURTS.map((j, i) => (
            <button type="button" key={i} className={'chip' + (d.days.includes(i) ? ' on' : '')} onClick={() => setD({ ...d, days: d.days.includes(i) ? d.days.filter((x) => x !== i) : [...d.days, i].sort() })}>
              {j}
            </button>
          ))}
        </div>
      </Field>
      <Field label="Fréquence">
        <select value={d.every} onChange={(e) => setD({ ...d, every: Number(e.target.value) })}>
          <option value={1}>Toutes les semaines</option>
          <option value={2}>Une semaine sur deux</option>
          <option value={4}>Toutes les 4 semaines</option>
        </select>
      </Field>
      {d.every > 1 && (
        <Field label="Une date de collecte connue">
          <input type="date" value={d.start} onChange={(e) => e.target.value && setD({ ...d, start: e.target.value })} />
        </Field>
      )}
      <Field label="Exception : collecte annulée (jour férié…)">
        <div className="inline">
          <input type="date" value={skip} onChange={(e) => setSkip(e.target.value)} />
          <button type="button" className="btn small" disabled={!skip} onClick={() => (setD({ ...d, skip: [...(d.skip ?? []), skip] }), setSkip(''))}>
            Ajouter
          </button>
        </div>
      </Field>
      {(d.skip ?? []).length > 0 && (
        <div className="chips">
          {d.skip!.map((x) => (
            <button key={x} type="button" className="chip" onClick={() => setD({ ...d, skip: d.skip!.filter((y) => y !== x) })}>
              {formatShort(x)} ✕
            </button>
          ))}
        </div>
      )}
      <div className="field" style={{ marginTop: 12 }}>
        <span className="small muted">Couleur</span>
        <div className="chips" style={{ marginTop: 4 }}>
          {BIN_PRESETS.map(([, c]) => (
            <button key={c} type="button" className="swatch" aria-label="Couleur" style={{ background: c, outline: d.color === c ? '2px solid var(--accent)' : undefined }} onClick={() => setD({ ...d, color: c })} />
          ))}
        </div>
      </div>
    </Sheet>
  );
}

// ---------------------------------------------------------------- Messages

export function Messages() {
  const s = useStore();
  const msgs = useRecords<Message>('message').sort((a, b) => a.data.at.localeCompare(b.data.at));
  const members = useMembers();
  const me = useMe();
  const [text, setText] = useState('');
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' });
  }, [msgs.length]);
  const who = (id?: string): Member | undefined => members.find((m) => m.id === id)?.data;
  let lastDay = '';
  return (
    <div>
      <PageHead title="💬 Messages" />
      <MeBanner />
      {msgs.length === 0 && <Empty>La discussion privée du foyer : rien ne sort de votre serveur.</Empty>}
      <div className="chat">
        {msgs.slice(-300).map((m) => {
          const day = m.data.at.slice(0, 10);
          const sep = day !== lastDay;
          lastDay = day;
          const mine = !!me && m.data.by === me;
          const w = who(m.data.by);
          return (
            <div key={m.id}>
              {sep && <div className="chat-day">{day === today() ? "Aujourd'hui" : `${dayName(day)} ${formatShort(day)}`}</div>}
              <div className={'bubble' + (mine ? ' mine' : '')}>
                {!mine && <b style={{ color: w?.color ?? 'var(--muted)' }}>{w?.name ?? 'Quelqu’un'}</b>}
                <div style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{m.data.text}</div>
                <span className="time">{m.data.at.slice(11, 16)}</span>
              </div>
            </div>
          );
        })}
        <div ref={end} />
      </div>
      <form
        className="chat-bar"
        onSubmit={(e) => {
          e.preventDefault();
          const t = text.trim();
          if (!t) return;
          const d = new Date();
          const at = `${today()}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
          s.add<Message>('message', { text: t, by: me ?? undefined, at });
          setText('');
        }}
      >
        <input type="text" value={text} onChange={(e) => setText(e.target.value)} placeholder={me ? 'Écrire au foyer…' : 'Choisissez d’abord qui vous êtes ci-dessus'} aria-label="Message" />
        <button className="btn primary" type="submit" disabled={!text.trim()}>
          Envoyer
        </button>
      </form>
    </div>
  );
}
