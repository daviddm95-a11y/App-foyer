import type { CalEvent, Item, Meal, Member, Recipe, Task } from '../lib/types';
import { useRecords } from '../lib/store';
import { entriesForDay } from '../lib/agenda';
import { addDays, diffDays, formatLong, relativeDay, today } from '../lib/dates';
import { birthdayOn, ageOn } from '../lib/recurrence';
import { go } from '../lib/router';
import { TaskRow } from './Tasks';
import { SyncBadge } from './Settings';

export default function Home() {
  const t = today();
  const events = useRecords<CalEvent>('event');
  const members = useRecords<Member>('member');
  const tasks = useRecords<Task>('task');
  const meals = useRecords<Meal>('meal');
  const recipes = useRecords<Recipe>('recipe');
  const items = useRecords<Item>('item');

  const agenda = entriesForDay(t, { events, members, tasks }, { tasks: false });
  const dueTasks = tasks
    .filter((x) => !x.data.done && x.data.due && diffDays(x.data.due, t) <= 0)
    .sort((a, b) => (a.data.due ?? '').localeCompare(b.data.due ?? ''));
  const mealsToday = (['midi', 'soir'] as const).map((sl) => {
    const m = meals.find((x) => x.data.date === t && x.data.slot === sl);
    const label = m?.data.recipeId ? recipes.find((r) => r.id === m.data.recipeId)?.data.title : m?.data.text;
    return { sl, label };
  });
  const toBuy = items.filter((i) => !i.data.done).length;

  // Anniversaires dans les 30 prochains jours
  const upcoming: { name: string; day: string; age: number }[] = [];
  for (let i = 1; i <= 30; i++) {
    const d = addDays(t, i);
    for (const m of members) if (m.data.birthday && birthdayOn(m.data.birthday, d)) upcoming.push({ name: m.data.name, day: d, age: ageOn(m.data.birthday, d) });
  }

  const hour = new Date().getHours();
  const hello = hour < 5 ? 'Bonne nuit' : hour < 18 ? 'Bonjour' : 'Bonsoir';

  return (
    <div>
      <div className="page-head">
        <div style={{ flex: 1 }}>
          <div className="muted small" style={{ textTransform: 'capitalize' }}>
            {formatLong(t)}
          </div>
          <h1>{hello} 👋</h1>
        </div>
        <SyncBadge />
      </div>

      {members.length === 0 && (
        <div className="banner">
          Bienvenue ! Commencez par ajouter les membres de la famille dans{' '}
          <a href="#/famille" onClick={() => go('/famille')}>
            Plus → Famille
          </a>
          .
        </div>
      )}

      <div className="grid2">
        <a className="card stat" href="#/courses" style={{ textDecoration: 'none', color: 'inherit' }}>
          <span className="muted small">🛒 À acheter</span>
          <b>{toBuy}</b>
        </a>
        <a className="card stat" href="#/taches" style={{ textDecoration: 'none', color: 'inherit' }}>
          <span className="muted small">✅ Tâches du jour</span>
          <b>{dueTasks.length}</b>
        </a>
      </div>

      <h2>Aujourd'hui</h2>
      {agenda.length === 0 ? (
        <div className="card pad muted small">Rien à l'agenda.</div>
      ) : (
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
          </ul>
        </div>
      )}

      <h2>Au menu</h2>
      <div className="card">
        <ul className="list">
          {mealsToday.map((m) => (
            <li key={m.sl} className="row tap" onClick={() => go('/repas')}>
              <span className="muted small" style={{ width: 40, textTransform: 'capitalize' }}>
                {m.sl}
              </span>
              <div className="grow">{m.label ?? <span className="muted">Pas encore prévu</span>}</div>
            </li>
          ))}
        </ul>
      </div>

      {dueTasks.length > 0 && (
        <>
          <h2>À faire</h2>
          <div className="card">
            <ul className="list">
              {dueTasks.map((x) => (
                <TaskRow key={x.id} id={x.id} task={x.data} />
              ))}
            </ul>
          </div>
        </>
      )}

      {upcoming.length > 0 && (
        <>
          <h2>Anniversaires à venir</h2>
          <div className="card">
            <ul className="list">
              {upcoming.map((u) => (
                <li key={u.name + u.day} className="row">
                  🎂
                  <div className="grow">
                    {u.name} <span className="muted">({u.age} ans)</span>
                  </div>
                  <span className="badge">{relativeDay(u.day)}</span>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </div>
  );
}
