import { useEffect, useState } from 'react';
import type { Member, Rec } from '../lib/types';
import { useStore } from '../lib/store';
import { getCloudConfig, getMode, inviteLink } from '../lib/config';
import { myHouseholds, supabase, type Household } from '../lib/cloud';
import { signOut, syncNow, useSyncStatus } from '../lib/session';
import { download } from '../lib/agenda';
import { ageOn } from '../lib/recurrence';
import { today } from '../lib/dates';
import { Avatar, COLORS, Field, PageHead, Sheet, showToast, useMembers } from '../components/ui';
import { setMe, useMe } from '../lib/me';
import { ManageModules } from './Modules';

export function SyncBadge() {
  const { status, error } = useSyncStatus();
  if (status === 'local') return null;
  const color = { 'à jour': 'var(--accent)', synchro: 'var(--warn)', 'hors-ligne': 'var(--muted)', erreur: 'var(--danger)' }[status];
  return (
    <button className="sync btn ghost small" onClick={syncNow} title={error || 'Synchroniser maintenant'}>
      <span className="dot" style={{ background: color }} /> {status}
    </button>
  );
}

export default function Settings({ onSwitchToCloud }: { onSwitchToCloud: () => void }) {
  const members = useMembers();
  const [edit, setEdit] = useState<string | 'new' | null>(null);
  const me = useMe();
  const [manage, setManage] = useState(false);
  const mode = getMode();
  const s = useStore();

  const exportJson = () => {
    const data = { app: 'foyer', version: 1, exportedAt: new Date().toISOString(), records: s.allRaw().filter((r) => !r.deleted) };
    download(`foyer-sauvegarde-${today()}.json`, JSON.stringify(data, null, 1), 'application/json');
  };

  const importJson = (file: File) => {
    file.text().then((txt) => {
      try {
        const data = JSON.parse(txt) as { app?: string; records?: Rec[] };
        if (data.app !== 'foyer' || !Array.isArray(data.records)) throw new Error('format');
        if (!window.confirm(`Importer ${data.records.length} éléments ? Les éléments existants avec le même identifiant seront remplacés.`)) return;
        s.importAll(data.records);
        showToast('Sauvegarde importée');
      } catch {
        showToast("Ce fichier n'est pas une sauvegarde Foyer");
      }
    });
  };

  return (
    <div>
      <PageHead title="Famille et réglages" />
      <h2>Membres de la famille</h2>
      <div className="card">
        <ul className="list">
          {members.map((m) => (
            <li key={m.id} className="row tap" onClick={() => setEdit(m.id)}>
              <Avatar m={m} size={34} />
              <div className="grow">
                <div className="title">{m.data.name}</div>
                {m.data.birthday && <div className="sub">{ageOn(m.data.birthday, today())} ans</div>}
              </div>
              <span className="muted">›</span>
            </li>
          ))}
          <li className="row tap" onClick={() => setEdit('new')}>
            <span className="avatar" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}>
              +
            </span>
            <div className="grow title">Ajouter un membre</div>
          </li>
        </ul>
      </div>
      <p className="small muted">Les membres servent à attribuer tâches et événements. Les enfants n'ont pas besoin de compte.</p>

      {members.length > 0 && (
        <>
          <h2>Sur ce téléphone, je suis…</h2>
          <div className="chips">
            {members.map((m) => (
              <button key={m.id} className={'chip' + (me === m.id ? ' on' : '')} onClick={() => setMe(me === m.id ? null : m.id)}>
                <Avatar m={m} size={20} /> {m.data.name}
              </button>
            ))}
          </div>
          <p className="small muted">Sert à « Mes tâches », à signer vos messages et à savoir qui a fait quoi.</p>
        </>
      )}

      <h2>Modules</h2>
      <button className="btn block" onClick={() => setManage(true)}>
        🧩 Choisir les modules affichés
      </button>
      {manage && <ManageModules onClose={() => setManage(false)} />}

      {mode?.type === 'cloud' ? <CloudInfo householdId={mode.householdId} /> : <LocalInfo onSwitch={onSwitchToCloud} />}

      <h2>Sauvegarde</h2>
      <div className="card pad">
        <p className="small muted" style={{ marginTop: 0 }}>
          Téléchargez une copie de toutes vos données (fichier .json) à garder en lieu sûr.
        </p>
        <div className="inline">
          <button className="btn" onClick={exportJson}>
            ⤓ Exporter
          </button>
          <label className="btn" style={{ cursor: 'pointer' }}>
            ⤒ Importer
            <input type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files?.[0] && importJson(e.target.files[0])} />
          </label>
        </div>
      </div>
      <p className="small muted" style={{ textAlign: 'center', marginTop: 24 }}>
        Foyer · application familiale libre et gratuite
      </p>
      {edit && <EditMember id={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}
    </div>
  );
}

function LocalInfo({ onSwitch }: { onSwitch: () => void }) {
  return (
    <>
      <h2>Partage avec la famille</h2>
      <div className="card pad">
        <p style={{ marginTop: 0 }}>
          Pour l'instant, vos données restent <b>uniquement sur cet appareil</b>.
        </p>
        <p className="small muted">Pour partager les listes et l'agenda entre tous les téléphones de la famille, connectez un serveur gratuit (voir le guide d'installation). Vos données actuelles pourront être transférées.</p>
        <button className="btn primary" onClick={onSwitch}>
          Synchroniser avec la famille
        </button>
      </div>
    </>
  );
}

function CloudInfo({ householdId }: { householdId: string }) {
  const cfg = getCloudConfig();
  const [h, setH] = useState<Household | null>(null);
  const [email, setEmail] = useState('');
  const { status, error } = useSyncStatus();

  useEffect(() => {
    if (!cfg) return;
    const sb = supabase(cfg);
    sb.auth.getUser().then(({ data }) => setEmail(data.user?.email ?? ''));
    myHouseholds(sb)
      .then((list) => setH(list.find((x) => x.id === householdId) ?? null))
      .catch(() => {});
  }, [householdId]);

  if (!cfg) return null;
  const link = h ? inviteLink(cfg, h.invite_code) : '';

  const share = async () => {
    const text = `Rejoins notre foyer sur l'appli familiale : ${link}\n(code : ${h?.invite_code})`;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Foyer', text });
        return;
      } catch {
        /* annulé */
      }
    }
    await navigator.clipboard.writeText(text);
    showToast('Lien copié');
  };

  const renew = async () => {
    if (!h || !window.confirm("Créer un nouveau code ? L'ancien lien ne fonctionnera plus (les membres déjà inscrits ne sont pas touchés).")) return;
    const { data, error: e } = await supabase(cfg).rpc('new_invite_code', { p_household: h.id });
    if (e) showToast('Erreur : ' + e.message);
    else setH({ ...h, invite_code: data as string });
  };

  return (
    <>
      <h2>Foyer partagé</h2>
      <div className="card pad">
        <div className="inline" style={{ marginBottom: 8 }}>
          <b>{h?.name ?? '…'}</b>
          <SyncBadge />
        </div>
        {status === 'erreur' && <div className="banner warn small">Synchronisation impossible : {error}</div>}
        <p className="small muted" style={{ marginTop: 0 }}>
          Pour inviter un proche, envoyez-lui ce lien. Il crée son compte et arrive directement dans le foyer.
        </p>
        {h && (
          <>
            <p>
              Code d'invitation : <code style={{ fontSize: '1.1rem', letterSpacing: '0.1em' }}>{h.invite_code}</code>
            </p>
            <div className="inline">
              <button className="btn primary" onClick={share}>
                Partager le lien d'invitation
              </button>
              <button className="btn small ghost" onClick={renew}>
                Nouveau code
              </button>
            </div>
          </>
        )}
        <hr />
        <div className="inline">
          <span className="small muted">Connecté : {email}</span>
          <button
            className="btn small"
            onClick={async () => {
              if (!window.confirm('Se déconnecter de cet appareil ?')) return;
              await signOut();
              location.hash = '/';
              location.reload();
            }}
          >
            Se déconnecter
          </button>
        </div>
      </div>
    </>
  );
}

function EditMember({ id, onClose }: { id: string | null; onClose: () => void }) {
  const s = useStore();
  const count = s.all<Member>('member').length;
  const existing = id ? s.get<Member>(id) : undefined;
  const [d, setD] = useState<Member>(existing?.data ?? { name: '', color: COLORS[count % COLORS.length] });
  const save = () => {
    if (!d.name.trim()) return;
    const data = { ...d, name: d.name.trim(), birthday: d.birthday || undefined };
    if (existing) s.update<Member>(existing.id, () => data);
    else s.add<Member>('member', data);
    onClose();
  };
  return (
    <Sheet
      title={existing ? 'Modifier' : 'Nouveau membre'}
      onClose={onClose}
      actions={
        <>
          {existing && (
            <button
              className="btn danger"
              onClick={() => {
                if (!window.confirm(`Retirer ${existing.data.name} ?`)) return;
                s.remove(existing.id);
                onClose();
              }}
            >
              Retirer
            </button>
          )}
          <button className="btn primary" onClick={save} disabled={!d.name.trim()}>
            Enregistrer
          </button>
        </>
      }
    >
      <Field label="Prénom">
        <input type="text" autoFocus={!existing} value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} />
      </Field>
      <Field label="Date de naissance (pour les anniversaires, facultatif)">
        <input type="date" value={d.birthday ?? ''} onChange={(e) => setD({ ...d, birthday: e.target.value })} />
      </Field>
      <Field group label="Couleur">
        <div className="chips">
          {COLORS.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={`Couleur ${c}`}
              onClick={() => setD({ ...d, color: c })}
              style={{ width: 40, height: 40, borderRadius: '50%', background: c, border: d.color === c ? '3px solid var(--ink)' : '3px solid transparent', cursor: 'pointer' }}
            />
          ))}
        </div>
      </Field>
    </Sheet>
  );
}
