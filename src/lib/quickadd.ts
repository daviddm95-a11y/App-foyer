import { addDays, today, weekday } from './dates';

export type Intent =
  | { type: 'courses'; items: string[] }
  | { type: 'event'; title: string; date: string; time?: string }
  | { type: 'task'; title: string; due?: string }
  | { type: 'note'; title: string; body: string }
  | { type: 'frigo'; name: string; expires?: string };

const JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
const MOIS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];

function norm(s: string) {
  return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/** Trouve une date et une heure dans une phrase française ; renvoie le reste du texte. */
export function extractWhen(text: string, ref = today()): { date?: string; time?: string; rest: string } {
  let rest = ` ${text} `;
  let date: string | undefined;
  let time: string | undefined;
  const n = () => norm(rest);

  const tm = n().match(/\s(?:a\s+|vers\s+)?(\d{1,2})\s*(?:h|:)\s*(\d{2})?(?=\s|$)/);
  if (tm) {
    const h = Number(tm[1]);
    const m = Number(tm[2] ?? 0);
    if (h < 24 && m < 60) {
      time = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
      rest = rest.slice(0, tm.index!) + ' ' + rest.slice(tm.index! + tm[0].length);
    }
  }
  const rules: [RegExp, (m: RegExpMatchArray) => string | undefined][] = [
    [/\s(aujourd'?hui|ce soir|ce matin|cet apres-midi)(?=\s)/, () => ref],
    [/\sapres-demain(?=\s)/, () => addDays(ref, 2)],
    [/\sdemain(?:\s+(?:matin|soir|midi))?(?=\s)/, () => addDays(ref, 1)],
    [/\s(?:dans\s+)?(\d+)\s+jours?(?=\s)/, (m) => addDays(ref, Number(m[1]))],
    [/\s(?:le\s+)?(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?(?=\s)/, (m) => {
      const y = m[3] ? (m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : Number(ref.slice(0, 4));
      const d = `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
      return !m[3] && d < ref ? `${y + 1}${d.slice(4)}` : d;
    }],
    [new RegExp(`\\s(?:le\\s+)?(\\d{1,2})(?:er)?\\s+(${MOIS.join('|')})(?:\\s+(\\d{4}))?(?=\\s)`), (m) => {
      const y = m[3] ? Number(m[3]) : Number(ref.slice(0, 4));
      const d = `${y}-${String(MOIS.indexOf(m[2]) + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
      return !m[3] && d < ref ? `${y + 1}${d.slice(4)}` : d;
    }],
    [new RegExp(`\\s(?:ce\\s+|le\\s+)?(${JOURS.join('|')})(?:\\s+prochain)?(?=\\s)`), (m) => {
      const target = JOURS.indexOf(m[1]);
      let diff = (target - weekday(ref) + 7) % 7;
      if (diff === 0) diff = 7;
      return addDays(ref, diff);
    }],
  ];
  for (const [re, f] of rules) {
    const m = n().match(re);
    if (m) {
      date = f(m);
      rest = rest.slice(0, m.index!) + ' ' + rest.slice(m.index! + m[0].length);
      break;
    }
  }
  return { date, time, rest: rest.replace(/\s+/g, ' ').trim() };
}

function clean(s: string) {
  return s.trim().replace(/^(de |d'|du |des |le |la |les |un |une )/i, '').replace(/[.!]+$/, '').trim();
}

/**
 * Comprend une phrase courte et devine où la ranger.
 * « acheter du lait et des œufs » → courses ; « dentiste jeudi 14h » → agenda ;
 * « penser à appeler la banque demain » → tâche ; « yaourts au frigo jusqu'au 12/01 » → frigo.
 */
export function parseQuick(input: string, ref = today()): Intent | null {
  const text = input.trim();
  if (!text) return null;
  const n = norm(text);

  const shop = n.match(/^(?:acheter|ajoute(?:r)?(?: aux courses)?|courses|il (?:faut|manque)|plus de)\s*:?\s*(.*)$/);
  if (shop || /\s(aux|a la liste de) courses$/.test(n)) {
    const body = shop ? text.slice(text.length - shop[1].length) : text.replace(/\s(aux|à la liste de|a la liste de) courses$/i, '');
    const items = body
      .split(/,|;|\set\s/i)
      .map(clean)
      .filter(Boolean);
    return { type: 'courses', items };
  }

  const fridge = n.match(/^(.*?)\s+(?:au frigo|au congel(?:ateur)?|au placard)(?:\s+(?:jusqu'?au|perime le|dlc)\s+(.*))?$/);
  if (fridge) {
    const w = fridge[2] ? extractWhen(fridge[2], ref) : { date: undefined };
    return { type: 'frigo', name: clean(text.slice(0, fridge[1].length)), expires: w.date };
  }

  const note = n.match(/^note\s*:?\s*(.*)$/);
  if (note) {
    const body = text.slice(text.length - note[1].length);
    return { type: 'note', title: body.split(/[.\n]/)[0].slice(0, 60), body };
  }

  const taskPrefix = n.match(/^(?:tache|a faire|penser a|rappel(?:le-moi)?(?: de)?|ne pas oublier(?: de)?)\s*:?\s*/);
  const w = extractWhen(taskPrefix ? text.slice(taskPrefix[0].length) : text, ref);
  const title = w.rest.charAt(0).toUpperCase() + w.rest.slice(1);
  if (taskPrefix) return { type: 'task', title, due: w.date };
  if (w.time || (w.date && /\b(rdv|rendez-vous|rendez vous|dentiste|medecin|docteur|reunion|anniversaire|diner|dejeuner|soiree|match|cours|piscine|ecole|vaccin|coiffeur|kine|orthodontiste|pediatre)\b/.test(n))) {
    return { type: 'event', title: title.replace(/^(rdv|rendez-vous)\s+/i, (m) => m), date: w.date ?? ref, time: w.time };
  }
  if (w.date) return { type: 'task', title, due: w.date };
  // Une liste courte de mots sans verbe = des courses
  if (text.split(/\s+/).length <= 3 || /,/.test(text)) return { type: 'courses', items: text.split(/,|;|\set\s/i).map(clean).filter(Boolean) };
  return { type: 'task', title };
}
