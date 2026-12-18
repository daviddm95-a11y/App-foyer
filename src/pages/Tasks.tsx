import { useState } from 'react';
import type { Member, Repeat, Task } from '../lib/types';
import { useRecords, useStore, type Store } from '../lib/store';
import { describeRepeat, nextDue } from '../lib/recurrence';
import { diffDays, relativeDay, today } from '../lib/dates';
import { Avatar, Check, Empty, Field, MemberPicker, PageHead, Sheet, showToast, useMembers } from '../components/ui';

export function completeTask(s: Store, id: string, by?: string) {
  const t = s.get<Task>(id);
  if (!t) return;
  const before = t.data;
  const d = today();
  const next = nextDue(t.data.repeat, t.data.due, d);
  const history = [...t.data.history, { date: d, by: by ?? t.data.assignee }].slice(-50);
  if (next) {
    s.update<Task>(id, { due: next, history, done: false });
    showToast(`Fait ✓ Prochaine fois : ${relativeDay(next)}`, () => s.update<Task>(id, () => before));
  } else {
    s.update<Task>(id, { done: true, history });
    showToast('Tâche terminée', () => s.update<Task>(id, () => before));
  }
}

type Bucket = 'retard' | 'aujourdhui' | 'semaine' | 'plus-tard' | 'sans-date';
const BUCKETS: [Bucket, string][] = [
  ['retard', 'En retard'],
  ['aujourdhui', "Aujourd'hui"],
  ['semaine', 'Cette semaine'],
  ['plus-tard', 'Plus tard'],
  ['sans-date', 'Sans date'],
];

function bucketOf(t: Task, ref: string): Bucket {
  if (!t.due) return 'sans-date';
  const n = diffDays(t.due, ref);
  if (n < 0) return 'retard';
  if (n === 0) return 'aujourdhui';
  if (n < 7) return 'semaine';
  return 'plus-tard';
}

export default function Tasks() {
  const s = useStore();
  const tasks = useRecords<Task>('task');
  const members = useMembers();
  const [who, setWho] = useState<string | null>(null);
  const [edit, setEdit] = useState<string | 'new' | null>(null);
  const [showDone, setShowDone] = useState(false);
  const ref = today();

  const visible = tasks.filter((t) => !who || t.data.assignee === who);
  const open = visible.filter((t) => !t.data.done).sort((a, b) => (a.data.due ?? '9999').localeCompare(b.data.due ?? '9999') || a.data.title.localeCompare(b.data.title, 'fr'));
  const done = visible.filter((t) => t.data.done);

  return (
    <div>
      <PageHead title="Tâches" />
      {members.length > 0 && (
        <div className="tabs">
          <button className={'chip' + (!who ? ' on' : '')} onClick={() => setWho(null)}>
            Tout le monde
          </button>
          {members.map((m) => (
            <button key={m.id} className={'chip' + (who === m.id ? ' on' : '')} onClick={() => setWho(m.id)}>
              <span className="dot" style={{ background: m.data.color }} /> {m.data.name}
            </button>
          ))}
        </div>
      )}

      {open.length === 0 && <Empty>Rien à faire pour l'instant. Touchez « + » pour ajouter une tâche ou une corvée récurrente.</Empty>}

      {BUCKETS.map(([b, label]) => {
        const list = open.filter((t) => bucketOf(t.data, ref) === b);
        if (!list.length) return null;
        return (
          <section key={b}>
            <h2>{label}</h2>
            <div className="card">
              <ul className="list">
                {list.map((t) => (
                  <TaskRow key={t.id} id={t.id} task={t.data} onOpen={() => setEdit(t.id)} />
                ))}
              </ul>
            </div>
          </section>
        );
      })}

      {done.length > 0 && (
        <>
          <h2>
            <button className="btn ghost small" style={{ padding: 0 }} onClick={() => setShowDone(!showDone)}>
              {showDone ? '▾' : '▸'} Terminées ({done.length})
            </button>
          </h2>
          {showDone && (
            <div className="card">
              <ul className="list">
                {done.map((t) => (
                  <li key={t.id} className="row done tap" onClick={() => setEdit(t.id)}>
                    <Check on onClick={() => s.update<Task>(t.id, { done: false })} label="Rouvrir" />
                    <div className="grow">
                      <div className="title">{t.data.title}</div>
                    </div>
                    <button
                      className="icon-btn"
                      aria-label="Supprimer"
                      onClick={(e) => {
                        e.stopPropagation();
                        s.remove(t.id);
                      }}
                    >
                      🗑
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}

      <button className="fab" onClick={() => setEdit('new')} aria-label="Nouvelle tâche">
        +
      </button>
      {edit && <EditTask id={edit === 'new' ? null : edit} defaultAssignee={who ?? undefined} onClose={() => setEdit(null)} />}
    </div>
  );
}

export function TaskRow({ id, task, onOpen }: { id: string; task: Task; onOpen?: () => void }) {
  const s = useStore();
  const m = s.get<Member>(task.assignee);
  const late = task.due && diffDays(task.due, today()) < 0;
  return (
    <li className={'row' + (onOpen ? ' tap' : '')} onClick={onOpen}>
      <Check on={false} onClick={() => completeTask(s, id)} label={`Marquer « ${task.title} » comme fait`} />
      <div className="grow">
        <div className="title">{task.title}</div>
        <div className="sub">
          {task.due && <span className={'badge' + (late ? ' late' : '')}>{relativeDay(task.due)}</span>} {task.repeat.type !== 'none' && <span>↻ {describeRepeat(task.repeat)}</span>}
        </div>
      </div>
      {m && <Avatar m={m} />}
    </li>
  );
}

const REPEAT_PRESETS: { label: string; value: Repeat }[] = [
  { label: 'Une fois', value: { type: 'none' } },
  { label: 'Tous les jours', value: { type: 'daily', every: 1 } },
  { label: 'Chaque semaine', value: { type: 'weekly', every: 1, days: [] } },
  { label: 'Toutes les 2 semaines', value: { type: 'weekly', every: 2, days: [] } },
  { label: 'Chaque mois', value: { type: 'monthly', every: 1 } },
  { label: 'N jours après la dernière fois', value: { type: 'after', days: 7 } },
];

function EditTask({ id, defaultAssignee, onClose }: { id: string | null; defaultAssignee?: string; onClose: () => void }) {
  const s = useStore();
  const existing = id ? s.get<Task>(id) : undefined;
  const [d, setD] = useState<Task>(
    existing?.data ?? { title: '', assignee: defaultAssignee, due: today(), repeat: { type: 'none' }, done: false, history: [] },
  );
  const r = d.repeat;
  const J = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

  const save = () => {
    if (!d.title.trim()) return;
    const data = { ...d, title: d.title.trim() };
    if (existing) s.update<Task>(existing.id, () => data);
    else s.add<Task>('task', data);
    onClose();
  };

  return (
    <Sheet
      title={existing ? 'Modifier la tâche' : 'Nouvelle tâche'}
      onClose={onClose}
      actions={
        <>
          {existing && (
            <button
              className="btn danger"
              onClick={() => {
                const before = existing;
                s.remove(existing.id);
                onClose();
                showToast('Tâche supprimée', () => s.restore(before.id));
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
      <Field label="Quoi ?">
        <input type="text" autoFocus={!existing} value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} placeholder="Sortir les poubelles, arroser les plantes…" />
      </Field>
      <Field group label="Qui ?">
        <MemberPicker value={d.assignee ? [d.assignee] : []} onChange={(v) => setD({ ...d, assignee: v[0] })} />
      </Field>
      <Field label="Pour quand ?">
        <div className="inline">
          <input type="date" value={d.due ?? ''} onChange={(e) => setD({ ...d, due: e.target.value || undefined })} />
          {d.due && (
            <button type="button" className="btn small" onClick={() => setD({ ...d, due: undefined })}>
              Sans date
            </button>
          )}
        </div>
      </Field>
      <Field label="Répétition">
        <select
          value={REPEAT_PRESETS.findIndex((p) => JSON.stringify(p.value) === JSON.stringify(r)) === -1 ? 'custom' : String(REPEAT_PRESETS.findIndex((p) => JSON.stringify(p.value) === JSON.stringify(r)))}
          onChange={(e) => e.target.value !== 'custom' && setD({ ...d, repeat: REPEAT_PRESETS[Number(e.target.value)].value })}
        >
          {REPEAT_PRESETS.map((p, i) => (
            <option key={i} value={i}>
              {p.label}
            </option>
          ))}
          <option value="custom" disabled>
            {describeRepeat(r)}
          </option>
        </select>
      </Field>
      {r.type === 'weekly' && (
        <Field group label="Quels jours ? (aucun = le jour de l'échéance)">
          <div className="chips">
            {J.map((j, i) => (
              <button
                type="button"
                key={i}
                className={'chip' + (r.days.includes(i) ? ' on' : '')}
                onClick={() => setD({ ...d, repeat: { ...r, days: r.days.includes(i) ? r.days.filter((x) => x !== i) : [...r.days, i] } })}
              >
                {j}
              </button>
            ))}
          </div>
        </Field>
      )}
      {r.type === 'after' && (
        <Field label="Nombre de jours après la dernière fois">
          <input type="number" min={1} value={r.days} onChange={(e) => setD({ ...d, repeat: { type: 'after', days: Math.max(1, Number(e.target.value) || 1) } })} />
        </Field>
      )}
      <Field label="Notes">
        <textarea value={d.notes ?? ''} onChange={(e) => setD({ ...d, notes: e.target.value })} style={{ minHeight: 70 }} />
      </Field>
      {existing && d.history.length > 0 && (
        <p className="small muted">
          Faite {d.history.length} fois, dernière : {relativeDay(d.history[d.history.length - 1].date)}
        </p>
      )}
    </Sheet>
  );
}
