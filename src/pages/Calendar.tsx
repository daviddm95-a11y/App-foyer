import { useState } from 'react';
import type { CalEvent, Member, Task } from '../lib/types';
import { useRecords, useStore } from '../lib/store';
import { entriesForDay, monthGrid, toICS, download } from '../lib/agenda';
import { addMonths, formatLong, fromISO, JOURS_COURTS, monthName, today } from '../lib/dates';
import { Empty, Field, MemberPicker, PageHead, Sheet, showToast } from '../components/ui';
import { completeTask } from './Tasks';
import type { Bin, Entry, Food, LogEntry } from '../lib/types';
import { holidayOn } from '../lib/holidays';
import { collectUpcoming } from '../lib/upcoming';
import { useEnabledModules } from '../lib/modules';
import { go } from '../lib/router';

export default function Calendar() {
  const events = useRecords<CalEvent>('event');
  const members = useRecords<Member>('member');
  const tasks = useRecords<Task>('task');
  const s = useStore();
  const [sel, setSel] = useState(today());
  const [cursor, setCursor] = useState(() => today().slice(0, 8) + '01');
  const [edit, setEdit] = useState<{ id: string | null; date: string } | null>(null);
  const c = fromISO(cursor);
  const grid = monthGrid(c.getFullYear(), c.getMonth());
  const data = { events, members, tasks };
  const t = today();

  const dayEntries = entriesForDay(sel, data);
  const entries = useRecords<Entry>('entry');
  const logs = useRecords<LogEntry>('log');
  const foods = useRecords<Food>('food');
  const bins = useRecords<Bin>('bin');
  const enabled = new Set(useEnabledModules());
  const memberIds = new Set(members.map((m) => m.id));
  const extras = collectUpcoming({ entries, logs, foods, bins, members }, sel, 0, enabled).filter((u) => u.date === sel && !(u.key.endsWith(':bd') && memberIds.has(u.key.split(':')[0])));
  const holiday = holidayOn(sel);

  return (
    <div>
      <PageHead title="Agenda">
        <button
          className="btn small"
          onClick={() => {
            setSel(t);
            setCursor(t.slice(0, 8) + '01');
          }}
        >
          Aujourd'hui
        </button>
      </PageHead>
      <div className="card pad">
        <div className="inline" style={{ marginBottom: 6 }}>
          <button className="icon-btn" onClick={() => setCursor(addMonths(cursor, -1))} aria-label="Mois précédent">
            ‹
          </button>
          <b style={{ textAlign: 'center', textTransform: 'capitalize' }}>
            {monthName(c.getMonth())} {c.getFullYear()}
          </b>
          <button className="icon-btn" onClick={() => setCursor(addMonths(cursor, 1))} aria-label="Mois suivant">
            ›
          </button>
        </div>
        <div className="month">
          {JOURS_COURTS.map((j, i) => (
            <div key={i} className="dow">
              {j}
            </div>
          ))}
          {grid.map((d) => {
            const e = entriesForDay(d, data, { tasks: false });
            const dots = e.flatMap((x) => (x.colors.length ? x.colors : ['var(--muted)'])).slice(0, 4);
            return (
              <button key={d} className={[fromISO(d).getMonth() !== c.getMonth() ? 'out' : '', d === t ? 'today' : '', d === sel ? 'sel' : '', holidayOn(d) ? 'holiday' : ''].join(' ')} onClick={() => setSel(d)} aria-label={formatLong(d) + (holidayOn(d) ? `, ${holidayOn(d)}` : '')}>
                {fromISO(d).getDate()}
                <span className="dots">
                  {dots.map((col, i) => (
                    <span key={i} className="dot" style={{ background: d === sel ? 'currentColor' : col }} />
                  ))}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <h2 style={{ textTransform: 'capitalize' }}>{formatLong(sel)}</h2>
      {holiday && <div className="banner">🇫🇷 {holiday} (jour férié)</div>}
      {extras.length > 0 && (
        <div className="card" style={{ marginBottom: 10 }}>
          <ul className="list">
            {extras.map((u) => (
              <li key={u.key} className="row tap" onClick={() => go(u.route)}>
                <span>{u.emoji}</span>
                <div className="grow">
                  <div className="title">{u.title}</div>
                  {u.sub && <div className="sub">{u.sub}</div>}
                </div>
                <span className="muted">›</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {dayEntries.length === 0 ? (
        extras.length || holiday ? null : <Empty>Rien de prévu.</Empty>
      ) : (
        <div className="card">
          <ul className="list">
            {dayEntries.map((e) => (
              <li
                key={e.type + e.id}
                className={'row' + (e.type !== 'birthday' ? ' tap' : '')}
                onClick={() => {
                  if (e.type === 'event') setEdit({ id: e.id, date: sel });
                  if (e.type === 'task') completeTask(s, e.id);
                }}
              >
                <span style={{ width: 4, alignSelf: 'stretch', borderRadius: 4, background: e.colors[0] ?? 'var(--line)' }} />
                <div className="grow">
                  <div className="title">{e.type === 'task' ? '☐ ' + e.title : e.title}</div>
                  <div className="sub">
                    {e.type === 'event' && (e.time ? `${e.time}${e.ev.endTime ? ' – ' + e.ev.endTime : ''}` : 'Toute la journée')}
                    {e.type === 'event' && e.ev.repeat !== 'none' && ' · ↻'}
                    {e.type === 'task' && 'Tâche · touchez pour la marquer faite'}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="spacer" />
      <button
        className="btn small"
        onClick={() => {
          download('foyer-agenda.ics', toICS(events, members), 'text/calendar');
          showToast('Fichier .ics téléchargé : ouvrez-le pour l’importer dans votre agenda');
        }}
      >
        ⤓ Exporter vers Google / Apple Agenda
      </button>

      <button className="fab" onClick={() => setEdit({ id: null, date: sel })} aria-label="Nouvel événement">
        +
      </button>
      {edit && <EditEvent id={edit.id} date={edit.date} onClose={() => setEdit(null)} />}
    </div>
  );
}

function EditEvent({ id, date, onClose }: { id: string | null; date: string; onClose: () => void }) {
  const s = useStore();
  const existing = id ? s.get<CalEvent>(id) : undefined;
  const [d, setD] = useState<CalEvent>(existing?.data ?? { title: '', date, members: [], repeat: 'none' });
  const save = () => {
    if (!d.title.trim()) return;
    const data = { ...d, title: d.title.trim(), time: d.time || undefined, endTime: d.endTime || undefined };
    if (existing) s.update<CalEvent>(existing.id, () => data);
    else s.add<CalEvent>('event', data);
    onClose();
  };
  return (
    <Sheet
      title={existing ? "Modifier l'événement" : 'Nouvel événement'}
      onClose={onClose}
      actions={
        <>
          {existing && (
            <button
              className="btn danger"
              onClick={() => {
                s.remove(existing.id);
                onClose();
                showToast('Événement supprimé', () => s.restore(existing.id));
              }}
            >
              Supprimer
            </button>
          )}
          <button className="btn primary" onClick={save} disabled={!d.title.trim()}>
            Enregistrer
          </button>
        </>
      }
    >
      <Field label="Titre">
        <input type="text" autoFocus={!existing} value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} placeholder="Dentiste, piscine, repas chez mamie…" />
      </Field>
      <Field label="Date">
        <input type="date" value={d.date} onChange={(e) => e.target.value && setD({ ...d, date: e.target.value })} />
      </Field>
      <div className="grid2">
        <Field label="Début (vide = journée)">
          <input type="time" value={d.time ?? ''} onChange={(e) => setD({ ...d, time: e.target.value })} />
        </Field>
        <Field label="Fin">
          <input type="time" value={d.endTime ?? ''} onChange={(e) => setD({ ...d, endTime: e.target.value })} disabled={!d.time} />
        </Field>
      </div>
      <Field group label="Pour qui ?">
        <MemberPicker multiple value={d.members} onChange={(v) => setD({ ...d, members: v })} />
      </Field>
      <Field label="Répétition">
        <select value={d.repeat} onChange={(e) => setD({ ...d, repeat: e.target.value as CalEvent['repeat'] })}>
          <option value="none">Une fois</option>
          <option value="weekly">Chaque semaine</option>
          <option value="monthly">Chaque mois</option>
          <option value="yearly">Chaque année</option>
        </select>
      </Field>
      <Field label="Notes">
        <textarea value={d.notes ?? ''} onChange={(e) => setD({ ...d, notes: e.target.value })} style={{ minHeight: 70 }} />
      </Field>
    </Sheet>
  );
}
