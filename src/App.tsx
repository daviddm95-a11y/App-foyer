import { Component, useEffect, useState, type ReactNode } from 'react';
import { getCloudConfig, getMode, normalizeUrl, saveCloudConfig, saveMode, storeKeyFor, type Mode } from './lib/config';
import { supabase } from './lib/cloud';
import { openSession } from './lib/session';
import { Store } from './lib/store';
import { useRoute, go } from './lib/router';
import { Toaster } from './components/ui';
import { CloudSetup, Welcome } from './pages/Setup';
import Home from './pages/Home';
import Shopping from './pages/Shopping';
import Tasks from './pages/Tasks';
import Calendar from './pages/Calendar';
import Meals from './pages/Meals';
import Recipes from './pages/Recipes';
import Budget from './pages/Budget';
import More from './pages/More';
import Settings from './pages/Settings';

type Phase = { k: 'boot' } | { k: 'welcome' } | { k: 'cloud'; joinCode?: string } | { k: 'ready' };

function readInvite(): string | undefined {
  const h = location.hash;
  if (!h.startsWith('#/rejoindre')) return undefined;
  const p = new URLSearchParams(h.split('?')[1] ?? '');
  const u = p.get('u');
  const k = p.get('k');
  if (u && k) saveCloudConfig({ url: normalizeUrl(u), anonKey: k });
  history.replaceState(null, '', location.pathname + location.search + '#/');
  return p.get('c') ?? undefined;
}

export default function App() {
  const [phase, setPhase] = useState<Phase>({ k: 'boot' });

  useEffect(() => {
    const invite = readInvite();
    const mode = getMode();
    if (invite && mode?.type !== 'cloud') {
      setPhase({ k: 'cloud', joinCode: invite });
      return;
    }
    if (!mode) {
      setPhase({ k: 'welcome' });
      return;
    }
    if (mode.type === 'local') {
      openSession(mode);
      setPhase({ k: 'ready' });
      return;
    }
    const cfg = getCloudConfig();
    if (!cfg) {
      setPhase({ k: 'cloud' });
      return;
    }
    supabase(cfg)
      .auth.getSession()
      .then(({ data }) => {
        if (data.session) {
          openSession(mode);
          setPhase({ k: 'ready' });
        } else setPhase({ k: 'cloud' });
      });
  }, []);

  const startCloud = (householdId: string, fresh: boolean) => {
    const prev = getMode();
    let importFrom;
    if (prev?.type === 'local' || !prev) {
      const local = new Store(storeKeyFor({ type: 'local' }));
      const recs = local.allRaw().filter((r) => !r.deleted);
      const meaningful = recs.filter((r) => r.kind !== 'list').length > 0;
      if (meaningful && window.confirm(`Transférer les ${recs.length} éléments déjà saisis sur cet appareil vers le foyer partagé ?`)) importFrom = recs;
    }
    void fresh;
    const mode: Mode = { type: 'cloud', householdId };
    saveMode(mode);
    openSession(mode, importFrom);
    go('/');
    setPhase({ k: 'ready' });
  };

  if (phase.k === 'boot') return null;
  if (phase.k === 'welcome')
    return (
      <Welcome
        onLocal={() => {
          const m: Mode = { type: 'local' };
          saveMode(m);
          openSession(m);
          setPhase({ k: 'ready' });
        }}
        onCloud={() => setPhase({ k: 'cloud' })}
      />
    );
  if (phase.k === 'cloud')
    return (
      <div className="app">
        <CloudSetup joinCode={phase.joinCode} onDone={startCloud} onCancel={() => setPhase(getMode() ? { k: 'ready' } : { k: 'welcome' })} />
      </div>
    );
  return <Shell onSwitchToCloud={() => setPhase({ k: 'cloud' })} />;
}

const NAV = [
  ['/', '🏠', 'Accueil'],
  ['/courses', '🛒', 'Courses'],
  ['/taches', '✅', 'Tâches'],
  ['/agenda', '📅', 'Agenda'],
  ['/repas', '🍽', 'Repas'],
  ['/plus', '☰', 'Plus'],
] as const;

function Shell({ onSwitchToCloud }: { onSwitchToCloud: () => void }) {
  const { path } = useRoute();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [path]);
  let page;
  switch (path) {
    case '/courses':
      page = <Shopping />;
      break;
    case '/taches':
      page = <Tasks />;
      break;
    case '/agenda':
      page = <Calendar />;
      break;
    case '/repas':
      page = <Meals />;
      break;
    case '/recettes':
      page = <Recipes />;
      break;
    case '/depenses':
      page = <Budget />;
      break;
    case '/famille':
      page = <Settings onSwitchToCloud={onSwitchToCloud} />;
      break;
    case '/plus':
      page = <More />;
      break;
    default:
      page = <Home />;
  }
  const active = ['/recettes', '/depenses', '/famille'].includes(path) ? '/plus' : NAV.some(([p]) => p === path) ? path : '/';
  return (
    <>
      <main className="app">
        <ErrorBoundary key={path}>{page}</ErrorBoundary>
      </main>
      <nav className="bottom" aria-label="Navigation principale">
        <ul>
          {NAV.map(([p, ico, label]) => (
            <li key={p}>
              <a href={'#' + p} className={active === p ? 'on' : ''} aria-current={active === p ? 'page' : undefined}>
                <span className="ico">{ico}</span>
                {label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <Toaster />
    </>
  );
}

class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="card pad">
        <h2>Oups, cette page a rencontré un problème.</h2>
        <p className="small muted">{this.state.error.message}</p>
        <p className="small muted">Vos données ne sont pas perdues.</p>
        <button className="btn primary" onClick={() => location.reload()}>
          Recharger
        </button>
      </div>
    );
  }
}
