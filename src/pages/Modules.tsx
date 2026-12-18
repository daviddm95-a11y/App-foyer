import { useState } from 'react';
import { GROUPS, MODULES, type ModuleDef } from '../modules/registry';
import { setEnabledModules, useEnabledModules } from '../lib/modules';
import { useStore, useRecords } from '../lib/store';
import type { Entry } from '../lib/types';
import { setMe, useMe } from '../lib/me';
import { Avatar, PageHead, Sheet, useMembers } from '../components/ui';

/** « Qui suis-je ? » : demandé une fois par appareil, sert à « Mes tâches », aux messages, au bébé… */
export function MeBanner() {
  const me = useMe();
  const members = useMembers();
  if (me && members.some((m) => m.id === me)) return null;
  if (!members.length) return null;
  return (
    <div className="banner">
      <div style={{ marginBottom: 6 }}>Qui utilise ce téléphone ?</div>
      <div className="chips">
        {members.map((m) => (
          <button key={m.id} className="chip" onClick={() => setMe(m.id)}>
            <Avatar m={m} size={20} /> {m.data.name}
          </button>
        ))}
      </div>
    </div>
  );
}

export function ModuleTile({ m, count }: { m: ModuleDef; count?: number }) {
  return (
    <a className="tile" href={'#' + m.route} style={{ ['--c' as string]: m.color }}>
      <span className="tile-emoji">{m.emoji}</span>
      <span className="tile-name">{m.name}</span>
      {count ? <span className="tile-count">{count}</span> : null}
    </a>
  );
}

export function useModuleCounts(): Map<string, number> {
  const entries = useRecords<Entry>('entry');
  const c = new Map<string, number>();
  for (const e of entries) c.set(e.data.module, (c.get(e.data.module) ?? 0) + 1);
  return c;
}

export default function ModulesPage() {
  const enabled = useEnabledModules();
  const counts = useModuleCounts();
  const [manage, setManage] = useState(false);
  const on = new Set(enabled);
  return (
    <div>
      <PageHead title="Modules">
        <a className="btn small" href="#/famille">
          ⚙️ Réglages
        </a>
      </PageHead>
      <MeBanner />
      {GROUPS.map((g) => {
        const mods = MODULES.filter((m) => m.group === g && on.has(m.id));
        if (!mods.length) return null;
        return (
          <section key={g}>
            <h2>{g}</h2>
            <div className="tiles">
              {mods.map((m) => (
                <ModuleTile key={m.id} m={m} count={counts.get(m.id)} />
              ))}
            </div>
          </section>
        );
      })}
      <button className="btn block" style={{ marginTop: 20 }} onClick={() => setManage(true)}>
        ➕ Ajouter ou retirer des modules ({enabled.length}/{MODULES.length})
      </button>
      {manage && <ManageModules onClose={() => setManage(false)} />}
    </div>
  );
}

export function ManageModules({ onClose }: { onClose: () => void }) {
  const s = useStore();
  const enabled = useEnabledModules();
  const on = new Set(enabled);
  const toggle = (id: string) => setEnabledModules(s, on.has(id) ? enabled.filter((x) => x !== id) : [...enabled, id]);
  return (
    <Sheet title="Modules du foyer" onClose={onClose} actions={<button className="btn primary" onClick={onClose}>Terminé</button>}>
      <p className="small muted" style={{ marginTop: 0 }}>
        Affichez seulement ce qui sert à votre famille. Retirer un module ne supprime pas ses données. Le choix vaut pour tout le foyer.
      </p>
      {GROUPS.map((g) => (
        <section key={g}>
          <h2>{g}</h2>
          <div className="card">
            <ul className="list">
              {MODULES.filter((m) => m.group === g).map((m) => (
                <li key={m.id} className="row tap" onClick={() => toggle(m.id)}>
                  <span className="tile-ico" style={{ background: m.color }}>
                    {m.emoji}
                  </span>
                  <div className="grow">
                    <div className="title">{m.name}</div>
                    <div className="sub">{m.description}</div>
                  </div>
                  <span className={'switch' + (on.has(m.id) ? ' on' : '')} role="switch" aria-checked={on.has(m.id)} aria-label={m.name} />
                </li>
              ))}
            </ul>
          </div>
        </section>
      ))}
    </Sheet>
  );
}
