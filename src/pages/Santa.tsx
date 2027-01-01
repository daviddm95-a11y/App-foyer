import { useMemo, useState } from 'react';
import type { LogEntry, Rec } from '../lib/types';
import { uid, useRecords, useStore } from '../lib/store';
import { diffDays, formatLong, today } from '../lib/dates';
import { getMode } from '../lib/config';
import { go, useRoute } from '../lib/router';
import { analyse, decodeTicket, draw, loadDraw, SANTA_MODULE, saveDraw, ticketLink, WISH_TYPE, type LocalDraw, type Santa, type SantaPerson, type Ticket } from '../lib/santa';
import { confirmAsk, Empty, Field, PageHead, Sheet, showToast, useMembers } from '../components/ui';

const WISH_MAX = 500;

function nextChristmas(): string {
  const t = today();
  const d = `${t.slice(0, 4)}-12-24`;
  return d >= t ? d : `${Number(t.slice(0, 4)) + 1}-12-24`;
}

function when(date: string): string {
  const n = diffDays(date, today());
  return n < 0 ? 'passé' : n === 0 ? "aujourd'hui !" : n === 1 ? 'demain' : `J-${n}`;
}

const euros = (n: number) => n.toLocaleString('fr-FR', { minimumFractionDigits: n % 1 ? 2 : 0 }) + ' €';
const dateTime = (iso: string) => new Date(iso).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

export default function SantaPage() {
  const s = useStore();
  const { query } = useRoute();
  const openId = new URLSearchParams(query).get('id');
  const santas = useRecords<Santa>('entry')
    .filter((e) => e.data.module === SANTA_MODULE)
    .sort((a, b) => b.data.date.localeCompare(a.data.date));
  const [edit, setEdit] = useState<string | 'new' | null>(null);
  const current = santas.find((x) => x.id === openId);

  return (
    <div>
      {current ? (
        <Detail key={current.id} rec={current} onEdit={() => setEdit(current.id)} />
      ) : (
        <>
          <PageHead title="🎅 Père Noël secret" />
          {santas.length === 0 ? (
            <Empty>
              <div style={{ fontSize: '2.4rem' }}>🎅</div>
              Chacun tire au sort une personne à gâter. Les invités extérieurs au foyer n'ont besoin d'aucun compte : ils reçoivent un lien.
            </Empty>
          ) : (
            <div className="card">
              <ul className="list">
                {santas.map((x) => (
                  <li key={x.id}>
                    <a className="row tap" style={{ textDecoration: 'none', color: 'inherit' }} href={`#/pere-noel?id=${x.id}`}>
                      <div className="grow">
                        <div className="title">{x.data.nom}</div>
                        <div className="sub">
                          {x.data.people.length} participants · {x.data.drawId ? 'tirage fait' : 'tirage à faire'}
                        </div>
                      </div>
                      <span className="badge">{when(x.data.date)}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <button className="fab" onClick={() => setEdit('new')} aria-label="Nouveau Père Noël secret">
            +
          </button>
        </>
      )}
      {edit && (
        <EditSanta
          rec={santas.find((x) => x.id === edit)}
          onClose={() => setEdit(null)}
          onDelete={(id) => {
            s.remove(id);
            setEdit(null);
            go('/pere-noel');
            showToast('Supprimé', () => s.restore(id));
          }}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------- Création et participants

function EditSanta({ rec, onClose, onDelete }: { rec?: Rec<Santa>; onClose: () => void; onDelete: (id: string) => void }) {
  const s = useStore();
  const members = useMembers();
  const [d, setD] = useState<Santa>(
    rec?.data ?? {
      module: SANTA_MODULE,
      nom: 'Noël en famille',
      date: nextChristmas(),
      people: members.map((m) => ({ id: m.id, name: m.data.name, memberId: m.id })),
      exclusions: [],
    },
  );
  const [budget, setBudget] = useState(d.budget ? String(d.budget).replace('.', ',') : '');
  const [name, setName] = useState('');
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const locked = !!rec?.data.drawId;
  const nameOf = (id: string) => d.people.find((p) => p.id === id)?.name ?? '?';
  const taken = (n: string) => d.people.some((p) => p.name.toLowerCase() === n.toLowerCase());

  const add = (p: SantaPerson) => {
    if (taken(p.name)) return showToast(`« ${p.name} » est déjà dans la liste : ajoutez une initiale.`);
    setD((x) => ({ ...x, people: [...x.people, p] }));
  };
  const addTyped = () => {
    const n = name.trim();
    if (!n) return;
    add({ id: uid(), name: n });
    if (!taken(n)) setName('');
  };
  const removePerson = (id: string) =>
    setD((x) => ({ ...x, people: x.people.filter((p) => p.id !== id), exclusions: x.exclusions.filter((e) => !e.includes(id)) }));
  const addExclusion = () => {
    if (!d.exclusions.some((e) => e.includes(a) && e.includes(b))) setD({ ...d, exclusions: [...d.exclusions, [a, b]] });
    setA('');
    setB('');
  };
  const amount = Number(budget.replace(',', '.'));
  const ok = d.nom.trim() && d.date && (budget === '' || amount > 0);

  const save = () => {
    const common = { nom: d.nom.trim(), date: d.date, budget: budget ? Math.round(amount * 100) / 100 : undefined };
    if (rec) {
      // Ne jamais réécrire la liste après un tirage, y compris s'il a eu lieu entre-temps sur un autre appareil.
      const drawn = !!s.get<Santa>(rec.id)?.data.drawId;
      s.update<Santa>(rec.id, drawn ? common : { ...common, people: d.people, exclusions: d.exclusions });
      if (drawn && !locked) showToast('Un tirage vient d’être fait : participants inchangés');
    } else {
      const r = s.add<Santa>('entry', { ...d, ...common });
      go(`/pere-noel?id=${r.id}`);
    }
    onClose();
  };

  return (
    <Sheet
      title={rec ? 'Modifier' : 'Nouveau Père Noël secret'}
      onClose={onClose}
      actions={
        <>
          {rec && (
            <button className="btn danger" onClick={() => onDelete(rec.id)}>
              Supprimer
            </button>
          )}
          <button className="btn primary" disabled={!ok} onClick={save}>
            Enregistrer
          </button>
        </>
      }
    >
      <Field label="Nom">
        <input type="text" value={d.nom} onChange={(e) => setD({ ...d, nom: e.target.value })} />
      </Field>
      <div className="grid2">
        <Field label="Date des cadeaux">
          <input type="date" value={d.date} onChange={(e) => setD({ ...d, date: e.target.value })} />
        </Field>
        <Field label="Budget par cadeau (€)">
          <input type="text" inputMode="decimal" value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="Libre" />
        </Field>
      </div>
      {locked ? (
        <p className="banner">Le tirage est fait : annulez-le pour changer les participants ou les exclusions.</p>
      ) : (
        <>
          <Field label={`Participants (${d.people.length})`} group>
            <div className="chips">
              {d.people.map((p) => (
                <button key={p.id} type="button" className="chip on" onClick={() => removePerson(p.id)} aria-label={`Retirer ${p.name}`}>
                  {p.name} ✕
                </button>
              ))}
              {members
                .filter((m) => !d.people.some((p) => p.memberId === m.id))
                .map((m) => (
                  <button key={m.id} type="button" className="chip" onClick={() => add({ id: m.id, name: m.data.name, memberId: m.id })}>
                    + {m.data.name}
                  </button>
                ))}
            </div>
          </Field>
          <form
            className="inline"
            style={{ marginBottom: 12 }}
            onSubmit={(e) => {
              e.preventDefault();
              addTyped();
            }}
          >
            <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ajouter quelqu'un : Mamie, Tonton…" aria-label="Nom du participant" maxLength={40} />
            <button className="btn" type="submit" disabled={!name.trim()}>
              Ajouter
            </button>
          </form>
          {d.people.length > 2 && (
            <Field label="Ne doivent pas se tirer l'un l'autre (couples…)" group>
              <div className="chips" style={{ marginBottom: 8 }}>
                {d.exclusions.map((e) => (
                  <button key={e.join()} type="button" className="chip" onClick={() => setD({ ...d, exclusions: d.exclusions.filter((x) => x !== e) })}>
                    {nameOf(e[0])} ⇹ {nameOf(e[1])} ✕
                  </button>
                ))}
              </div>
              <div className="inline">
                <select value={a} onChange={(e) => setA(e.target.value)} aria-label="Première personne">
                  <option value="">…</option>
                  {d.people.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <select value={b} onChange={(e) => setB(e.target.value)} aria-label="Deuxième personne">
                  <option value="">…</option>
                  {d.people
                    .filter((p) => p.id !== a)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                </select>
                <button type="button" className="btn" disabled={!a || !b || a === b} onClick={addExclusion}>
                  Exclure
                </button>
              </div>
            </Field>
          )}
        </>
      )}
    </Sheet>
  );
}

// ---------------------------------------------------------------- Détail, tirage et envoi

function Detail({ rec, onEdit }: { rec: Rec<Santa>; onEdit: () => void }) {
  const s = useStore();
  const d = rec.data;
  const wishRecs = useRecords<LogEntry>('log').filter((l) => l.data.module === SANTA_MODULE && l.data.parentId === rec.id);
  const [version, setVersion] = useState(0);
  const local = useMemo(() => loadDraw(rec.id, d.drawId), [rec.id, d.drawId, version]);
  const check = useMemo(() => analyse(d.people.map((p) => p.id), d.exclusions), [d.people, d.exclusions]);
  const [wishFor, setWishFor] = useState<SantaPerson | null>(null);
  const [handTo, setHandTo] = useState<SantaPerson | null>(null);

  const wishRec = (id: string) => wishRecs.filter((l) => l.data.by === id).sort((x, y) => y.updated_at.localeCompare(x.updated_at))[0];
  const names = (ids: string[]) => ids.map((id) => d.people.find((p) => p.id === id)?.name).join(', ');
  const saveLocal = (l: LocalDraw) => {
    saveDraw(rec.id, l);
    setVersion((v) => v + 1);
  };

  const doDraw = () => {
    const pairs = draw(d.people.map((p) => p.id), d.exclusions);
    if (!pairs) return showToast('Aucun tirage possible avec ces exclusions');
    const drawId = uid();
    try {
      // D'abord sur l'appareil : si l'enregistrement échoue, le foyer ne croit pas à un tirage perdu.
      saveLocal({ drawId, pairs, sent: [], opened: [] });
    } catch {
      return showToast('Stockage plein : tirage non enregistré');
    }
    s.update<Santa>(rec.id, { drawId, drawnAt: new Date().toISOString() });
  };

  const cancelDraw = () => {
    if (!confirmAsk('Annuler le tirage ? Les liens déjà envoyés afficheront encore l’ancien résultat : il faudra prévenir tout le monde.')) return;
    s.update<Santa>(rec.id, { drawId: undefined, drawnAt: undefined });
  };

  const ticket = (p: SantaPerson): Ticket | null => {
    const to = d.people.find((x) => x.id === local?.pairs[p.id]);
    if (!to) return null;
    return { event: d.nom, giver: p.name, receiver: to.name, date: d.date, budget: d.budget, wishes: wishRec(to.id)?.data.note, drawnAt: d.drawnAt ?? '' };
  };

  const send = async (p: SantaPerson) => {
    const t = ticket(p);
    if (!t || !local) return;
    const text = `🎅 ${p.name}, voici ton tirage pour « ${d.nom} ». Ce lien est pour toi seul(e), ne le transfère pas :\n${ticketLink(t)}`;
    try {
      if (navigator.share) await navigator.share({ text });
      else {
        await navigator.clipboard.writeText(text);
        showToast(`Message copié : collez-le à ${p.name}`);
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') showToast('Envoi impossible');
      return;
    }
    if (!local.sent.includes(p.id)) saveLocal({ ...local, sent: [...local.sent, p.id] });
  };

  const handTicket = handTo && ticket(handTo);

  return (
    <div>
      <PageHead title={d.nom}>
        <a className="btn small" href="#/pere-noel">
          Liste
        </a>
        <button className="btn small" onClick={onEdit}>
          Modifier
        </button>
      </PageHead>
      <div className="countdown" style={{ background: '#a83a2c' }}>
        <b>{when(d.date)}</b>
        <span>
          {formatLong(d.date)}
          {d.budget ? ` · ${euros(d.budget)} par cadeau` : ''}
        </span>
      </div>

      {!d.drawId && (
        <>
          {d.people.length < 3 ? (
            <div className="banner warn">Il faut au moins 3 participants.</div>
          ) : !check.possible ? (
            <div className="banner warn">Ces exclusions rendent le tirage impossible : retirez-en une ou ajoutez des participants.</div>
          ) : d.people.length === 3 ? (
            <div className="banner warn">À 3, chacun peut déduire tout le tirage dès qu'il voit son résultat.</div>
          ) : check.forced.length > 0 ? (
            <div className="banner warn">À cause des exclusions, le résultat est connu d'avance pour : {names(check.forced)}.</div>
          ) : null}
          <button className="btn primary block" disabled={d.people.length < 3 || !check.possible} onClick={doDraw}>
            🎲 Tirer au sort
          </button>
        </>
      )}
      {d.drawId && local && (
        <div className="banner">
          Tirage fait. Envoyez à chacun son lien en message privé, ou passez-lui ce téléphone. Le résultat n'existe que sur cet appareil : ne videz pas les données du navigateur avant d'avoir tout envoyé.
        </div>
      )}
      {d.drawId && !local && <div className="banner">Tirage fait{d.drawnAt ? ` le ${dateTime(d.drawnAt)}` : ''} sur un autre appareil. Seul cet appareil peut envoyer les liens.</div>}

      <h2>Participants et envies</h2>
      <div className="card">
        <ul className="list">
          {d.people.map((p) => {
            const w = wishRec(p.id)?.data.note;
            const state = local?.opened.includes(p.id) ? 'vu sur ce téléphone' : local?.sent.includes(p.id) ? 'lien envoyé' : '';
            return (
              <li key={p.id} className="row" style={{ flexWrap: 'wrap' }}>
                <div className="grow" style={{ flexBasis: 160 }}>
                  <div className="title">
                    {p.name} {state && <span className="badge">{state}</span>}
                  </div>
                  <div className="sub" style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
                    {w || 'Pas encore d’envies'}
                  </div>
                </div>
                <button className="btn small" onClick={() => setWishFor(p)} aria-label={`Envies de ${p.name}`}>
                  Envies
                </button>
                {local && (
                  <>
                    <button className="btn small" onClick={() => setHandTo(p)} aria-label={`Montrer son résultat à ${p.name}`}>
                      Montrer
                    </button>
                    <button className="btn small primary" onClick={() => void send(p)} aria-label={`Envoyer son lien à ${p.name}`}>
                      Envoyer
                    </button>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      </div>
      <p className="small muted">Les envies sont visibles par tout le foyer. Elles sont copiées dans le lien au moment de l'envoi : remplissez-les avant.</p>
      {d.drawId && (
        <button className="btn danger block" onClick={cancelDraw}>
          Annuler le tirage
        </button>
      )}

      {wishFor && <WishSheet santaId={rec.id} person={wishFor} existing={wishRec(wishFor.id)} onClose={() => setWishFor(null)} />}
      {handTo && handTicket && local && (
        <Sheet title={`Pour ${handTo.name}`} onClose={() => setHandTo(null)}>
          <TicketView
            t={handTicket}
            onOpen={() => {
              if (!local.opened.includes(handTo.id)) saveLocal({ ...local, opened: [...local.opened, handTo.id] });
            }}
          />
          <button className="btn block" style={{ marginTop: 12 }} onClick={() => setHandTo(null)}>
            Cacher et rendre le téléphone
          </button>
        </Sheet>
      )}
    </div>
  );
}

function WishSheet({ santaId, person, existing, onClose }: { santaId: string; person: SantaPerson; existing?: Rec<LogEntry>; onClose: () => void }) {
  const s = useStore();
  const [note, setNote] = useState(existing?.data.note ?? '');
  const save = () => {
    const v = note.trim();
    if (existing) s.update<LogEntry>(existing.id, { note: v });
    else if (v) s.add<LogEntry>('log', { module: SANTA_MODULE, parentId: santaId, date: today(), type: WISH_TYPE, by: person.id, note: v });
    onClose();
  };
  return (
    <Sheet
      title={`Envies de ${person.name}`}
      onClose={onClose}
      actions={
        <button className="btn primary" onClick={save}>
          Enregistrer
        </button>
      }
    >
      <Field label="Idées, tailles, liens, à éviter…">
        <textarea value={note} maxLength={WISH_MAX} onChange={(e) => setNote(e.target.value)} autoFocus />
      </Field>
    </Sheet>
  );
}

// ---------------------------------------------------------------- Révélation

function TicketView({ t, onOpen }: { t: Ticket; onOpen?: () => void }) {
  const [open, setOpen] = useState(false);
  if (!open)
    return (
      <div className="santa-ticket">
        <div className="santa-gift">🎁</div>
        <p>
          <b>{t.giver}</b>, vérifie que personne ne regarde.
        </p>
        <button
          className="btn primary"
          onClick={() => {
            setOpen(true);
            onOpen?.();
          }}
        >
          Je suis {t.giver}, ouvrir
        </button>
      </div>
    );
  return (
    <div className="santa-ticket" aria-live="polite">
      <p className="muted">{t.giver}, tu offres un cadeau à</p>
      <div className="santa-name">{t.receiver}</div>
      <p>
        {formatLong(t.date)}
        {t.budget ? ` · budget ${euros(t.budget)}` : ''}
      </p>
      {t.wishes && (
        <div className="card pad text-left">
          <b>Ses envies</b>
          <div style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{t.wishes}</div>
        </div>
      )}
    </div>
  );
}

/** Page ouverte par le lien personnel : fonctionne sans compte ni foyer. */
export function TicketPage({ query }: { query: string }) {
  const t = decodeTicket(new URLSearchParams(query).get('d') ?? '');
  return (
    <main className="app">
      <div className="welcome">
        {t ? (
          <>
            <h1>{t.event}</h1>
            <TicketView key={query} t={t} />
            <p className="small muted">Tirage du {dateTime(t.drawnAt)}. Garde ce lien pour revoir ton résultat ; si tu en reçois un plus récent, c'est le dernier qui compte.</p>
          </>
        ) : (
          <>
            <div className="logo">🎅</div>
            <h1>Lien incomplet</h1>
            <p>Le lien a été coupé ou modifié. Demande à l'organisateur de te le renvoyer.</p>
          </>
        )}
        {getMode() && (
          <a className="btn" href="#/">
            Ouvrir Foyer
          </a>
        )}
      </div>
    </main>
  );
}
