import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { getCloudConfig, normalizeUrl, saveCloudConfig, type CloudConfig } from '../lib/config';
import { createHousehold, joinHousehold, myHouseholds, supabase, type Household } from '../lib/cloud';
import { Field } from '../components/ui';

export function Welcome({ onLocal, onCloud }: { onLocal: () => void; onCloud: () => void }) {
  return (
    <div className="welcome">
      <div className="logo">🏡</div>
      <h1>Foyer</h1>
      <p className="muted">Courses, tâches, agenda et repas de toute la famille, au même endroit. Gratuit, sans publicité.</p>
      <div className="spacer" />
      <button className="btn primary block" onClick={onCloud}>
        Partager avec ma famille
      </button>
      <p className="small muted">Synchronisé sur tous les téléphones. Nécessite le serveur gratuit (voir le guide), ou un lien d'invitation.</p>
      <button className="btn block" onClick={onLocal}>
        Essayer sur cet appareil seulement
      </button>
      <p className="small muted">Aucun compte. Vous pourrez passer au partage plus tard sans rien perdre.</p>
    </div>
  );
}

function errMsg(e: unknown): string {
  const m = e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e);
  if (/Invalid login credentials/i.test(m)) return 'E-mail ou mot de passe incorrect.';
  if (/already registered/i.test(m)) return 'Un compte existe déjà avec cet e-mail : utilisez « Se connecter ».';
  if (/Email not confirmed/i.test(m)) return "Adresse e-mail pas encore confirmée : ouvrez le lien reçu par e-mail (ou désactivez la confirmation dans Supabase, voir le guide).";
  if (/Password should be/i.test(m)) return 'Le mot de passe doit faire au moins 6 caractères.';
  if (/Failed to fetch|NetworkError/i.test(m)) return 'Serveur injoignable. Vérifiez la connexion internet et l’adresse du serveur.';
  if (/Code d.invitation inconnu/i.test(m)) return "Code d'invitation inconnu.";
  if (/relation .* does not exist|Could not find the function/i.test(m)) return "La base n'est pas encore préparée : exécutez le script SQL (étape 3 du guide).";
  return m;
}

/**
 * Parcours de connexion : 1) adresse du serveur, 2) compte, 3) choix du foyer.
 * `joinCode` vient du lien d'invitation.
 */
export function CloudSetup({ joinCode, onDone, onCancel }: { joinCode?: string; onDone: (householdId: string, fresh: boolean) => void; onCancel: () => void }) {
  const [cfg, setCfg] = useState<CloudConfig | null>(getCloudConfig());
  const [session, setSession] = useState<Session | null>(null);
  const [checking, setChecking] = useState(!!cfg);

  useEffect(() => {
    if (!cfg) return;
    const sb = supabase(cfg);
    sb.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setChecking(false);
    });
    const { data } = sb.auth.onAuthStateChange((_e, sess) => setSession(sess));
    return () => data.subscription.unsubscribe();
  }, [cfg]);

  return (
    <div className="welcome text-left">
      <div style={{ textAlign: 'center' }}>
        <div className="logo">🏡</div>
        <h1>Foyer partagé</h1>
      </div>
      <div className="spacer" />
      {!cfg ? (
        <ServerStep onSaved={setCfg} />
      ) : checking ? (
        <p className="muted">Connexion…</p>
      ) : !session ? (
        <AuthStep cfg={cfg} invited={!!joinCode} />
      ) : (
        <HouseholdStep cfg={cfg} joinCode={joinCode} onDone={onDone} />
      )}
      <div className="spacer" />
      <div className="inline">
        <button className="btn ghost small" onClick={onCancel}>
          ← Retour
        </button>
        {cfg && !session && !joinCode && (
          <button
            className="btn ghost small"
            onClick={() => {
              saveCloudConfig(null);
              setCfg(null);
            }}
          >
            Changer de serveur
          </button>
        )}
      </div>
    </div>
  );
}

function ServerStep({ onSaved }: { onSaved: (c: CloudConfig) => void }) {
  const [url, setUrl] = useState('');
  const [key, setKey] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setErr('');
    const c = { url: normalizeUrl(url), anonKey: key.trim() };
    if (!/^https:\/\/.+/.test(c.url) || c.anonKey.length < 20) {
      setErr("Vérifiez l'adresse (https://…supabase.co) et la clé.");
      return;
    }
    setBusy(true);
    try {
      const r = await fetch(`${c.url}/auth/v1/settings`, { headers: { apikey: c.anonKey } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      saveCloudConfig(c);
      onSaved(c);
    } catch {
      setErr("Impossible de joindre ce serveur avec cette clé. Recopiez l'URL et la clé « anon / publishable » depuis Supabase.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <p className="small muted">
        Une seule personne fait ce réglage (étape 4 du guide). Les autres membres reçoivent ensuite un lien d'invitation et n'ont rien à saisir ici.
      </p>
      <Field label="Adresse du projet Supabase (Project URL)">
        <input type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://abcdefgh.supabase.co" autoCapitalize="off" />
      </Field>
      <Field label="Clé publique (anon / publishable key)">
        <input type="text" value={key} onChange={(e) => setKey(e.target.value)} placeholder="eyJhbGciOi… ou sb_publishable_…" autoCapitalize="off" />
      </Field>
      {err && <div className="banner warn">{err}</div>}
      <button className="btn primary block" onClick={submit} disabled={busy}>
        {busy ? 'Vérification…' : 'Continuer'}
      </button>
    </>
  );
}

function AuthStep({ cfg, invited }: { cfg: CloudConfig; invited: boolean }) {
  const [mode, setMode] = useState<'login' | 'signup'>(invited ? 'signup' : 'login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const sb = supabase(cfg);

  const submit = async () => {
    setErr('');
    setInfo('');
    setBusy(true);
    try {
      if (mode === 'login') {
        const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
      } else {
        const { data, error } = await sb.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: location.href.split('#')[0] } });
        if (error) throw error;
        if (!data.session) setInfo('Compte créé. Ouvrez le lien de confirmation reçu par e-mail, puis revenez ici pour vous connecter.');
      }
    } catch (e) {
      setErr(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div className="chips" style={{ marginBottom: 14 }}>
        <button type="button" className={'chip' + (mode === 'signup' ? ' on' : '')} onClick={() => setMode('signup')}>
          Créer mon compte
        </button>
        <button type="button" className={'chip' + (mode === 'login' ? ' on' : '')} onClick={() => setMode('login')}>
          Se connecter
        </button>
      </div>
      <Field label="E-mail">
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
      </Field>
      <Field label="Mot de passe (6 caractères minimum)">
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={6} required />
      </Field>
      {err && <div className="banner warn">{err}</div>}
      {info && <div className="banner">{info}</div>}
      <button className="btn primary block" type="submit" disabled={busy}>
        {busy ? '…' : mode === 'login' ? 'Se connecter' : 'Créer mon compte'}
      </button>
      {mode === 'login' && (
        <button
          type="button"
          className="btn ghost small block"
          onClick={async () => {
            if (!email.trim()) {
              setErr("Saisissez d'abord votre e-mail.");
              return;
            }
            const { error } = await sb.auth.resetPasswordForEmail(email.trim(), { redirectTo: location.href.split('#')[0] });
            if (error) setErr(errMsg(error));
            else setInfo('E-mail de réinitialisation envoyé.');
          }}
        >
          Mot de passe oublié ?
        </button>
      )}
    </form>
  );
}

function HouseholdStep({ cfg, joinCode, onDone }: { cfg: CloudConfig; joinCode?: string; onDone: (id: string, fresh: boolean) => void }) {
  const sb = supabase(cfg);
  const [list, setList] = useState<Household[] | null>(null);
  const [name, setName] = useState('');
  const [code, setCode] = useState(joinCode ?? '');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        if (joinCode) {
          const h = await joinHousehold(sb, joinCode);
          if (!cancelled) onDone(h.id, false);
          return;
        }
        const l = await myHouseholds(sb);
        if (cancelled) return;
        if (l.length === 1) onDone(l[0].id, false);
        else setList(l);
      } catch (e) {
        if (!cancelled) {
          setErr(errMsg(e));
          setList([]);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []); // eslint-disable-line

  const run = async (f: () => Promise<Household>, fresh: boolean) => {
    setErr('');
    setBusy(true);
    try {
      const h = await f();
      onDone(h.id, fresh);
    } catch (e) {
      setErr(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  if (!list) return <p className="muted">Recherche de votre foyer…</p>;

  return (
    <>
      {err && <div className="banner warn">{err}</div>}
      {list.length > 1 && (
        <>
          <h2>Vos foyers</h2>
          <div className="card">
            <ul className="list">
              {list.map((h) => (
                <li key={h.id} className="row tap" onClick={() => onDone(h.id, false)}>
                  <div className="grow title">{h.name}</div>›
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
      <h2>Créer le foyer de la famille</h2>
      <form
        className="inline"
        onSubmit={(e) => {
          e.preventDefault();
          run(() => createHousehold(sb, name || 'Notre foyer'), true);
        }}
      >
        <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="Famille Martin" />
        <button className="btn primary" disabled={busy}>
          Créer
        </button>
      </form>
      <h2>Ou rejoindre un foyer existant</h2>
      <form
        className="inline"
        onSubmit={(e) => {
          e.preventDefault();
          if (code.trim()) run(() => joinHousehold(sb, code), false);
        }}
      >
        <input type="text" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="Code d'invitation" autoCapitalize="characters" />
        <button className="btn" disabled={busy || !code.trim()}>
          Rejoindre
        </button>
      </form>
    </>
  );
}
