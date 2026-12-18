import { useEffect, useState } from 'react';
import type { BabyEvent, BabyKind, Entry } from '../lib/types';
import { useRecords, useStore } from '../lib/store';
import { diffDays, formatShort, relativeDay, today, dayName } from '../lib/dates';
import { ageOn } from '../lib/recurrence';
import { nextBirthday } from '../lib/upcoming';
import { useMe } from '../lib/me';
import { go } from '../lib/router';
import { Avatar, Empty, Field, PageHead, Sheet, showToast, useMembers } from '../components/ui';

// ---------------------------------------------------------------- Anniversaires

export function Birthdays() {
  const s = useStore();
  const members = useMembers();
  const proches = useRecords<Entry>('entry').filter((e) => e.data.module === 'proches');
  const gifts = useRecords<Entry>('entry').filter((e) => e.data.module === 'cadeaux');
  const [edit, setEdit] = useState<string | 'new' | null>(null);
  const ref = today();
  type Row = { id: string; name: string; birth: string; next: string; color: string; sub?: string; member: boolean };
  const rows: Row[] = [
    ...members.filter((m) => m.data.birthday).map((m) => ({ id: m.id, name: m.data.name, birth: m.data.birthday!, next: nextBirthday(m.data.birthday!, ref), color: m.data.color, sub: 'Foyer', member: true })),
    ...proches
      .filter((p) => typeof p.data.naissance === 'string' && p.data.naissance)
      .map((p) => ({ id: p.id, name: String(p.data.nom), birth: String(p.data.naissance), next: nextBirthday(String(p.data.naissance), ref), color: '#c2557f', sub: p.data.lien ? String(p.data.lien) : undefined, member: false })),
  ].sort((a, b) => a.next.localeCompare(b.next));
  const noDate = members.filter((m) => !m.data.birthday);
  const ideasFor = (name: string) => gifts.filter((g) => String(g.data.pour ?? '').toLowerCase().includes(name.toLowerCase().split(' ')[0]) && g.data.statut !== 'Offert').length;

  return (
    <div>
      <PageHead title="🎂 Anniversaires" />
      {rows.length === 0 ? (
        <Empty>
          <div style={{ fontSize: '2.4rem' }}>🎂</div>
          Ajoutez les anniversaires des grands-parents, cousins, amis… L'accueil vous prévient un mois avant.
        </Empty>
      ) : (
        <div className="card">
          <ul className="list">
            {rows.map((r) => {
              const n = diffDays(r.next, ref);
              const age = ageOn(r.birth, r.next);
              const ideas = ideasFor(r.name);
              const year = Number(r.birth.slice(0, 4));
              return (
                <li key={r.id} className="row tap" onClick={() => (r.member ? go('/famille') : setEdit(r.id))}>
                  <span className="avatar" style={{ background: r.color, width: 40, height: 40, fontSize: '1.2rem' }}>
                    {n === 0 ? '🎉' : '🎂'}
                  </span>
                  <div className="grow">
                    <div className="title">{r.name}</div>
                    <div className="sub">
                      {formatShort(r.next)}
                      {year > 1900 ? ` · ${age} ans` : ''}
                      {r.sub ? ` · ${r.sub}` : ''}
                      {ideas > 0 && ` · 🎁 ${ideas} idée${ideas > 1 ? 's' : ''}`}
                    </div>
                  </div>
                  <span className={'badge' + (n <= 7 ? ' warn' : '')}>{n === 0 ? "aujourd'hui !" : n === 1 ? 'demain' : `J-${n}`}</span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {noDate.length > 0 && (
        <p className="small muted">
          Sans date : {noDate.map((m) => m.data.name).join(', ')}. Ajoutez-la dans <a href="#/famille">Famille et réglages</a>.
        </p>
      )}
      <button className="fab" onClick={() => setEdit('new')} aria-label="Ajouter un proche">
        +
      </button>
      {edit && <EditProche id={edit === 'new' ? null : edit} onClose={() => setEdit(null)} onDelete={(id) => (s.remove(id), setEdit(null), showToast('Supprimé', () => s.restore(id)))} />}
    </div>
  );
}

function EditProche({ id, onClose, onDelete }: { id: string | null; onClose: () => void; onDelete: (id: string) => void }) {
  const s = useStore();
  const existing = id ? s.get<Entry>(id) : undefined;
  const [d, setD] = useState<Entry>(existing?.data ?? { module: 'proches', nom: '', naissance: '' });
  const [noYear, setNoYear] = useState(existing ? String(existing.data.naissance).startsWith('1900') : false);
  const ok = String(d.nom).trim() && d.naissance;
  return (
    <Sheet
      title={existing ? String(d.nom) : 'Nouvel anniversaire'}
      onClose={onClose}
      actions={
        <>
          {existing && (
            <button className="btn danger" onClick={() => onDelete(existing.id)}>
              Supprimer
            </button>
          )}
          <button
            className="btn primary"
            disabled={!ok}
            onClick={() => {
              const data = { ...d, nom: String(d.nom).trim() };
              if (existing) s.update<Entry>(existing.id, () => data);
              else s.add<Entry>('entry', data);
              onClose();
            }}
          >
            Enregistrer
          </button>
        </>
      }
    >
      <Field label="Prénom et nom">
        <input type="text" value={String(d.nom ?? '')} onChange={(e) => setD({ ...d, nom: e.target.value })} placeholder="Mamie Jeanne" autoFocus={!existing} />
      </Field>
      <Field label="Lien">
        <input type="text" value={String(d.lien ?? '')} onChange={(e) => setD({ ...d, lien: e.target.value || undefined })} placeholder="Grand-mère, parrain, amie…" />
      </Field>
      <Field label={noYear ? 'Jour et mois (année inconnue)' : 'Date de naissance'}>
        <input
          type="date"
          value={String(d.naissance ?? '')}
          onChange={(e) => setD({ ...d, naissance: e.target.value ? (noYear ? '1900' + e.target.value.slice(4) : e.target.value) : '' })}
        />
      </Field>
      <label className="inline small" style={{ marginBottom: 12 }}>
        <input type="checkbox" style={{ flex: 'none', width: 20, height: 20 }} checked={noYear} onChange={(e) => (setNoYear(e.target.checked), d.naissance && setD({ ...d, naissance: (e.target.checked ? '1900' : String(new Date().getFullYear() - 30)) + String(d.naissance).slice(4) }))} />
        <span>Je ne connais pas l'année</span>
      </label>
      <Field label="Idées, goûts">
        <textarea value={String(d.notes ?? '')} onChange={(e) => setD({ ...d, notes: e.target.value || undefined })} style={{ minHeight: 70 }} />
      </Field>
    </Sheet>
  );
}

// ---------------------------------------------------------------- Bébé

function nowLocal(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${today()}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}
function ms(iso: string) {
  return new Date(iso).getTime();
}
function dur(msLen: number): string {
  const m = Math.max(0, Math.round(msLen / 60000));
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
}
function hhmm(iso: string) {
  return iso.slice(11, 16).replace(':', ' h ');
}

const KIND: Record<BabyKind, [string, string]> = {
  tetee: ['🤱', 'Tétée'],
  biberon: ['🍼', 'Biberon'],
  couche: ['🧷', 'Couche'],
  sommeil: ['😴', 'Sommeil'],
  repas: ['🥣', 'Repas'],
  soin: ['🩺', 'Soin / médicament'],
};

function useTick(on: boolean) {
  const [, set] = useState(0);
  useEffect(() => {
    if (!on) return;
    const t = setInterval(() => set((x) => x + 1), 15000);
    return () => clearInterval(t);
  }, [on]);
}

export function Baby() {
  const s = useStore();
  const members = useMembers();
  const me = useMe();
  const all = useRecords<BabyEvent>('baby');
  const babies = members.filter((m) => all.some((e) => e.data.baby === m.id));
  const [baby, setBaby] = useState<string>(() => localStorage.getItem('foyer:bebe') ?? '');
  const [ml, setMl] = useState<null | true>(null);
  const [day, setDay] = useState(today());
  const ev = all.filter((e) => e.data.baby === baby).sort((a, b) => b.data.start.localeCompare(a.data.start));
  const running = ev.filter((e) => (e.data.type === 'tetee' || e.data.type === 'sommeil') && !e.data.end);
  useTick(true);
  const pick = (id: string) => {
    setBaby(id);
    localStorage.setItem('foyer:bebe', id);
  };
  const add = (d: Omit<BabyEvent, 'baby' | 'start' | 'by'> & { start?: string }) => {
    const r = s.add<BabyEvent>('baby', { baby, start: nowLocal(), by: me ?? undefined, ...d });
    if (navigator.vibrate) navigator.vibrate(10);
    return r;
  };
  const stop = (id: string) => s.update<BabyEvent>(id, { end: nowLocal() });
  const last = (t: BabyKind | BabyKind[]) => ev.find((e) => (Array.isArray(t) ? t : [t]).includes(e.data.type));
  const since = (t: BabyKind | BabyKind[]) => {
    const l = last(t);
    return l ? `il y a ${dur(Date.now() - ms(l.data.end ?? l.data.start))}` : '—';
  };
  const lastFeed = last(['tetee', 'biberon']);
  const ofDay = ev.filter((e) => e.data.start.startsWith(day));
  const totMl = ofDay.reduce((a, e) => a + (e.data.ml ?? 0), 0);
  const couches = ofDay.filter((e) => e.data.type === 'couche').length;
  const sleep = ofDay.filter((e) => e.data.type === 'sommeil').reduce((a, e) => a + ((e.data.end ? ms(e.data.end) : Date.now()) - ms(e.data.start)), 0);
  const feeds = ofDay.filter((e) => e.data.type === 'tetee' || e.data.type === 'biberon').length;

  return (
    <div>
      <PageHead title="🍼 Bébé" />
      <div className="tabs">
        {members.map((m) => (
          <button key={m.id} className={'chip' + (baby === m.id ? ' on' : '')} onClick={() => pick(m.id)}>
            <Avatar m={m} size={20} /> {m.data.name}
          </button>
        ))}
      </div>
      {!members.length && <div className="banner">Ajoutez d'abord bébé dans les membres du foyer (Famille et réglages).</div>}
      {members.length > 0 && !baby && <div className="banner">Choisissez l'enfant ci-dessus.{babies.length ? '' : ' (Ajoutez-le comme membre du foyer s’il n’y est pas.)'}</div>}
      {baby && (
        <>
          {running.map((r) => (
            <div key={r.id} className="card pad running">
              <span style={{ fontSize: '1.6rem' }}>{KIND[r.data.type][0]}</span>
              <div className="grow">
                <b>
                  {KIND[r.data.type][1]} {r.data.side ? (r.data.side === 'G' ? 'gauche' : 'droite') : ''} en cours
                </b>
                <div className="small">
                  depuis {hhmm(r.data.start)} · {dur(Date.now() - ms(r.data.start))}
                </div>
              </div>
              <button className="btn primary" onClick={() => stop(r.id)}>
                Terminer
              </button>
            </div>
          ))}
          <div className="grid2" style={{ margin: '10px 0' }}>
            <div className="card stat">
              <span className="muted small">Dernier repas</span>
              <b style={{ fontSize: '1.1rem' }}>{since(['tetee', 'biberon'])}</b>
              {lastFeed?.data.type === 'tetee' && lastFeed.data.side && <span className="small muted">dernier sein : {lastFeed.data.side === 'G' ? 'gauche' : 'droit'}</span>}
            </div>
            <div className="card stat">
              <span className="muted small">Dernière couche</span>
              <b style={{ fontSize: '1.1rem' }}>{since('couche')}</b>
            </div>
          </div>
          <div className="baby-grid">
            <button className="baby-btn" disabled={running.some((r) => r.data.type === 'tetee')} onClick={() => add({ type: 'tetee', side: 'G' })}>
              🤱<span>Tétée gauche</span>
            </button>
            <button className="baby-btn" disabled={running.some((r) => r.data.type === 'tetee')} onClick={() => add({ type: 'tetee', side: 'D' })}>
              🤱<span>Tétée droite</span>
            </button>
            <button className="baby-btn" onClick={() => setMl(true)}>
              🍼<span>Biberon</span>
            </button>
            <button className="baby-btn" onClick={() => (add({ type: 'couche', diaper: 'pipi' }), showToast('Couche pipi notée'))}>
              💧<span>Couche pipi</span>
            </button>
            <button className="baby-btn" onClick={() => (add({ type: 'couche', diaper: 'selles' }), showToast('Couche selles notée'))}>
              💩<span>Couche selles</span>
            </button>
            <button className="baby-btn" disabled={running.some((r) => r.data.type === 'sommeil')} onClick={() => add({ type: 'sommeil' })}>
              😴<span>Dodo</span>
            </button>
          </div>

          <div className="inline" style={{ marginTop: 18 }}>
            <button className="icon-btn" aria-label="Jour précédent" onClick={() => setDay(new Date(ms(day + 'T12:00') - 864e5).toISOString().slice(0, 10))}>
              ‹
            </button>
            <b style={{ textAlign: 'center' }}>{day === today() ? "Aujourd'hui" : `${dayName(day)} ${formatShort(day)}`}</b>
            <button className="icon-btn" aria-label="Jour suivant" disabled={day >= today()} onClick={() => setDay(new Date(ms(day + 'T12:00') + 864e5).toISOString().slice(0, 10))}>
              ›
            </button>
          </div>
          <p className="small muted" style={{ textAlign: 'center', marginTop: 0 }}>
            {feeds} repas{totMl ? ` · ${totMl} ml` : ''} · {couches} couche{couches > 1 ? 's' : ''} · {dur(sleep)} de sommeil
          </p>
          {ofDay.length > 0 && (
            <div className="card">
              <ul className="list">
                {ofDay.map((e) => {
                  const by = members.find((m) => m.id === e.data.by);
                  return (
                    <li key={e.id} className="row">
                      <span className="muted small" style={{ width: 48 }}>
                        {e.data.start.slice(11, 16)}
                      </span>
                      <span>{KIND[e.data.type][0]}</span>
                      <div className="grow">
                        <div className="title">
                          {KIND[e.data.type][1]}
                          {e.data.side ? ` ${e.data.side === 'G' ? 'gauche' : 'droite'}` : ''}
                          {e.data.ml ? ` · ${e.data.ml} ml` : ''}
                          {e.data.diaper ? ` · ${e.data.diaper}` : ''}
                        </div>
                        <div className="sub">
                          {e.data.end ? `${dur(ms(e.data.end) - ms(e.data.start))}` : e.data.type === 'tetee' || e.data.type === 'sommeil' ? 'en cours' : ''}
                          {by ? ` · ${by.data.name}` : ''}
                        </div>
                      </div>
                      <button className="icon-btn" aria-label="Supprimer" onClick={() => (s.remove(e.id), showToast('Supprimé', () => s.restore(e.id)))}>
                        🗑
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </>
      )}
      {ml && <Bottle onClose={() => setMl(null)} onSave={(v) => (add({ type: 'biberon', ml: v }), setMl(null), showToast(`Biberon de ${v} ml noté`))} last={last('biberon')?.data.ml} />}
    </div>
  );
}

function Bottle({ onClose, onSave, last }: { onClose: () => void; onSave: (ml: number) => void; last?: number }) {
  const [v, setV] = useState(last ?? 120);
  return (
    <Sheet
      title="Biberon"
      onClose={onClose}
      actions={
        <button className="btn primary" onClick={() => onSave(v)}>
          Noter {v} ml
        </button>
      }
    >
      <div className="inline" style={{ justifyContent: 'center' }}>
        <button className="btn" onClick={() => setV(Math.max(10, v - 10))}>
          −10
        </button>
        <b style={{ fontSize: '2rem', textAlign: 'center' }}>{v} ml</b>
        <button className="btn" onClick={() => setV(v + 10)}>
          +10
        </button>
      </div>
      <div className="chips" style={{ justifyContent: 'center', marginTop: 12 }}>
        {[60, 90, 120, 150, 180, 210, 240].map((x) => (
          <button key={x} className={'chip' + (v === x ? ' on' : '')} onClick={() => setV(x)}>
            {x}
          </button>
        ))}
      </div>
    </Sheet>
  );
}

export { relativeDay };
