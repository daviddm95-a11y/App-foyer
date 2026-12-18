import { useMemo, useState } from 'react';
import type { Bin, CalEvent, Entry, Food, Item, LogEntry, Meal, Note, Recipe, Task } from '../lib/types';
import { useRecords, useStore, type Store } from '../lib/store';
import { entriesForDay } from '../lib/agenda';
import { addDays, diffDays, formatLong, relativeDay, today } from '../lib/dates';
import { holidayOn } from '../lib/holidays';
import { collectUpcoming } from '../lib/upcoming';
import { parseQuick, type Intent } from '../lib/quickadd';
import { useEnabledModules } from '../lib/modules';
import { useMe } from '../lib/me';
import { go } from '../lib/router';
import { MODULES } from '../modules/registry';
import { showToast, useMembers } from '../components/ui';
import { TaskRow, assigneesOf } from './Tasks';
import { SyncBadge } from './Settings';
import { addItemsToList } from './Shopping';
import { defaultListId } from './Frigo';
import { MeBanner, ModuleTile, ManageModules, useModuleCounts } from './Modules';

const INTENT_LABEL: Record<Intent['type'], [string, string]> = {
  courses: ['🛒', 'Courses'],
  task: ['✅', 'Tâche'],
  event: ['📅', 'Agenda'],
  note: ['📝', 'Note'],
  frigo: ['🧊', 'Frigo'],
};

function retype(intent: Intent, to: Intent['type'], raw: string): Intent {
  if (intent.type === to) return intent;
  const title = (intent.type === 'courses' ? intent.items.join(', ') : intent.type === 'frigo' ? intent.name : intent.title) || raw;
  const date = intent.type === 'event' ? intent.date : intent.type === 'task' ? intent.due : intent.type === 'frigo' ? intent.expires : undefined;
  switch (to) {
    case 'courses':
      return { type: 'courses', items: raw.split(/,|;/).map((x) => x.trim()).filter(Boolean) };
    case 'task':
      return { type: 'task', title, due: date };
    case 'event':
      return { type: 'event', title, date: date ?? today(), time: intent.type === 'event' ? intent.time : undefined };
    case 'note':
      return { type: 'note', title: raw.slice(0, 60), body: raw };
    case 'frigo':
      return { type: 'frigo', name: title, expires: date };
  }
}

function describe(i: Intent): string {
  switch (i.type) {
    case 'courses':
      return i.items.join(', ');
    case 'task':
      return i.title + (i.due ? ` · ${relativeDay(i.due)}` : '');
    case 'event':
      return i.title + ` · ${relativeDay(i.date)}` + (i.time ? ` à ${i.time.replace(':', ' h ')}` : '');
    case 'note':
      return i.title;
    case 'frigo':
      return i.name + (i.expires ? ` · jusqu'au ${relativeDay(i.expires)}` : '');
  }
}

function save(s: Store, i: Intent, me: string | null): { label: string; undo: () => void } {
  const ids: string[] = [];
  const add = <T,>(kind: Parameters<Store['add']>[0], d: T) => ids.push(s.add<T>(kind, d).id);
  switch (i.type) {
    case 'courses': {
      const before = new Set(s.all<Item>('item').map((x) => x.id));
      addItemsToList(s, defaultListId(s), i.items.map((name) => ({ name })));
      ids.push(...s.all<Item>('item').filter((x) => !before.has(x.id)).map((x) => x.id));
      return { label: `${i.items.length} article${i.items.length > 1 ? 's' : ''} ajouté${i.items.length > 1 ? 's' : ''} aux courses`, undo: () => ids.forEach((x) => s.remove(x)) };
    }
    case 'task':
      add<Task>('task', { title: i.title, due: i.due, repeat: { type: 'none' }, done: false, history: [], assignees: me ? [me] : [] });
      break;
    case 'event':
      add<CalEvent>('event', { title: i.title, date: i.date, time: i.time, members: me ? [me] : [], repeat: 'none' });
      break;
    case 'note':
      add<Note>('note', { title: i.title, body: i.body, by: me ?? undefined });
      break;
    case 'frigo':
      add<Food>('food', { name: i.name, place: 'Frigo', expires: i.expires, addedAt: today() });
      break;
  }
  return { label: `${INTENT_LABEL[i.type][1]} : ${describe(i)}`, undo: () => ids.forEach((x) => s.remove(x)) };
}

function QuickAdd() {
  const s = useStore();
  const me = useMe();
  const [text, setText] = useState('');
  const [force, setForce] = useState<Intent['type'] | null>(null);
  const parsed = useMemo(() => parseQuick(text), [text]);
  const intent = parsed && force ? retype(parsed, force, text.trim()) : parsed;
  const submit = () => {
    if (!intent) return;
    const r = save(s, intent, me);
    showToast(r.label, r.undo);
    setText('');
    setForce(null);
  };
  return (
    <div className="quick">
      <form
        className="quick-bar"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <span aria-hidden>✨</span>
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="« lait, œufs » · « dentiste mardi 14h » · « appeler la CAF demain »"
          aria-label="Ajout rapide"
          enterKeyHint="done"
        />
        {text && (
          <button className="btn primary small" type="submit" disabled={!intent}>
            Ajouter
          </button>
        )}
      </form>
      {intent && (
        <div className="quick-preview">
          <span className="small">
            {INTENT_LABEL[intent.type][0]} <b>{INTENT_LABEL[intent.type][1]}</b> : {describe(intent)}
          </span>
          <div className="chips" style={{ marginTop: 6 }}>
            {(Object.keys(INTENT_LABEL) as Intent['type'][])
              .filter((t) => t !== intent.type)
              .map((t) => (
                <button key={t} type="button" className="chip small-chip" onClick={() => setForce(t)}>
                  plutôt {INTENT_LABEL[t][0]} {INTENT_LABEL[t][1]}
                </button>
              ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function Home() {
  const t = today();
  const me = useMe();
  const members = useMembers();
  const enabled = useEnabledModules();
  const on = new Set(enabled);
  const counts = useModuleCounts();
  const [manage, setManage] = useState(false);
  const events = useRecords<CalEvent>('event');
  const tasks = useRecords<Task>('task');
  const meals = useRecords<Meal>('meal');
  const recipes = useRecords<Recipe>('recipe');
  const items = useRecords<Item>('item');
  const entries = useRecords<Entry>('entry');
  const logs = useRecords<LogEntry>('log');
  const foods = useRecords<Food>('food');
  const bins = useRecords<Bin>('bin');

  const agenda = entriesForDay(t, { events, members, tasks }, { tasks: false });
  const holiday = holidayOn(t);
  const myOpen = tasks.filter((x) => !x.data.done && x.data.due && diffDays(x.data.due, t) <= 0);
  const mine = me ? myOpen.filter((x) => assigneesOf(x.data).length === 0 || assigneesOf(x.data).includes(me)) : myOpen;
  // Rendez-vous des 7 prochains jours (hors aujourd'hui, déjà affiché plus bas) + rappels des modules
  const soon = [];
  for (let i = 1; i <= 7; i++) {
    const d = addDays(t, i);
    for (const e of entriesForDay(d, { events, members, tasks }, { tasks: false }))
      if (e.type === 'event') soon.push({ key: `${e.id}:${d}`, date: d, emoji: '📅', title: e.title, sub: e.time ? e.time.replace(':', ' h ') : undefined, route: '/agenda', color: e.colors[0] ?? '#3b6fb6' });
  }
  const upcoming = [...soon, ...collectUpcoming({ entries, logs, foods, bins, members }, t, 45, on)].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 14);
  const menu = (['matin', 'midi', 'gouter', 'soir'] as const)
    .map((sl) => {
      const m = meals.find((x) => x.data.date === t && x.data.slot === sl);
      const label = m?.data.recipeId ? recipes.find((r) => r.id === m.data.recipeId)?.data.title : m?.data.text;
      return { sl, label };
    })
    .filter((x) => x.label);
  const toBuy = items.filter((i) => !i.data.done).length;
  const meName = members.find((m) => m.id === me)?.data.name;
  const hour = new Date().getHours();
  const hello = hour < 5 ? 'Bonne nuit' : hour < 18 ? 'Bonjour' : 'Bonsoir';
  const tiles = MODULES.filter((m) => on.has(m.id));

  return (
    <div>
      <div className="page-head">
        <div style={{ flex: 1 }}>
          <div className="muted small" style={{ textTransform: 'capitalize' }}>
            {formatLong(t)}
            {holiday ? ` · ${holiday}` : ''}
          </div>
          <h1>
            {hello}
            {meName ? ` ${meName}` : ''} 👋
          </h1>
        </div>
        <SyncBadge />
        <a className="icon-btn" href="#/famille" aria-label="Réglages">
          ⚙️
        </a>
      </div>

      {members.length === 0 ? (
        <div className="banner">
          Bienvenue ! Commencez par ajouter les membres de la famille dans <a href="#/famille">Réglages</a>.
        </div>
      ) : (
        <MeBanner />
      )}

      <QuickAdd />

      <div className="today-strip">
        <a href="#/courses" className="pill" style={{ ['--c' as string]: '#2f8f6b' }}>
          <b>{toBuy}</b> à acheter
        </a>
        <a href="#/taches" className="pill" style={{ ['--c' as string]: '#2f8f9d' }}>
          <b>{mine.length}</b> tâche{mine.length > 1 ? 's' : ''} {me ? 'pour moi' : 'du jour'}
        </a>
        <a href="#/agenda" className="pill" style={{ ['--c' as string]: '#3b6fb6' }}>
          <b>{agenda.length}</b> à l'agenda
        </a>
      </div>

      {upcoming.length > 0 && (
        <>
          <h2>À venir</h2>
          <div className="hscroll">
            {upcoming.map((u) => {
              const n = diffDays(u.date, t);
              return (
                <a key={u.key} className="up-card" href={'#' + u.route} style={{ ['--c' as string]: u.color }}>
                  <span className="up-emoji">{u.emoji}</span>
                  <span className="up-when">{n < 0 ? `dépassé (${-n} j)` : n === 0 ? "aujourd'hui" : n === 1 ? 'demain' : `dans ${n} j`}</span>
                  <span className="up-title">{u.title}</span>
                  {u.sub && <span className="up-sub">{u.sub}</span>}
                </a>
              );
            })}
          </div>
        </>
      )}

      {(agenda.length > 0 || menu.length > 0) && (
        <>
          <h2>Aujourd'hui</h2>
          <div className="card">
            <ul className="list">
              {agenda.map((e) => (
                <li key={e.type + e.id} className="row tap" onClick={() => go('/agenda')}>
                  <span style={{ width: 4, alignSelf: 'stretch', borderRadius: 4, background: e.colors[0] ?? 'var(--line)' }} />
                  <div className="grow">
                    <div className="title">{e.title}</div>
                    {e.type === 'event' && <div className="sub">{e.time ?? 'Toute la journée'}</div>}
                  </div>
                </li>
              ))}
              {menu.map((m) => (
                <li key={m.sl} className="row tap" onClick={() => go('/repas')}>
                  <span>🍽️</span>
                  <div className="grow">
                    <div className="title">{m.label}</div>
                    <div className="sub" style={{ textTransform: 'capitalize' }}>
                      {m.sl === 'gouter' ? 'goûter' : m.sl}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}

      {mine.length > 0 && (
        <>
          <h2>{me ? 'Mes tâches du jour' : 'Tâches du jour'}</h2>
          <div className="card">
            <ul className="list">
              {mine.slice(0, 8).map((x) => (
                <TaskRow key={x.id} id={x.id} task={x.data} />
              ))}
            </ul>
          </div>
        </>
      )}

      <h2 className="inline">
        <span>Mes modules</span>
        <button className="btn small ghost" style={{ flex: 'none' }} onClick={() => setManage(true)}>
          Personnaliser
        </button>
      </h2>
      <div className="tiles">
        {tiles.map((m) => (
          <ModuleTile key={m.id} m={m} count={counts.get(m.id)} />
        ))}
        <button className="tile tile-add" onClick={() => setManage(true)}>
          <span className="tile-emoji">＋</span>
          <span className="tile-name">Ajouter</span>
        </button>
      </div>
      {manage && <ManageModules onClose={() => setManage(false)} />}
    </div>
  );
}
