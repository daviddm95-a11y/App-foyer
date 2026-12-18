import type { Expense } from './types';

export const CATEGORIES = ['Courses', 'Maison', 'Loisirs', 'Enfants', 'Transport', 'Santé', 'Restaurants', 'Cadeaux', 'Abonnements', 'Autre'];

/** Solde de chacun : positif = on lui doit de l'argent, négatif = il doit. Montants en centimes pour éviter les erreurs d'arrondi. */
export function balances(expenses: Expense[]): Map<string, number> {
  const b = new Map<string, number>();
  for (const e of expenses) {
    if (e.ardoise === false || !e.paidBy || !e.split.length) continue;
    const cents = Math.round(e.amount * 100);
    b.set(e.paidBy, (b.get(e.paidBy) ?? 0) + cents);
    if (e.shares) {
      // Parts personnalisées (en euros) ; l'écart d'arrondi éventuel revient au premier
      const parts = e.split.map((m) => Math.round((e.shares![m] ?? 0) * 100));
      const diff = cents - parts.reduce((a, x) => a + x, 0);
      parts[0] += diff;
      e.split.forEach((m, i) => b.set(m, (b.get(m) ?? 0) - parts[i]));
      continue;
    }
    const share = Math.floor(cents / e.split.length);
    let rest = cents - share * e.split.length;
    for (const m of e.split) {
      const extra = rest > 0 ? 1 : 0;
      rest -= extra;
      b.set(m, (b.get(m) ?? 0) - share - extra);
    }
  }
  return b;
}

/** Remboursements minimaux pour remettre tout le monde à zéro. */
export function settle(b: Map<string, number>): { from: string; to: string; cents: number }[] {
  const debtors = [...b].filter(([, v]) => v < 0).map(([k, v]) => ({ k, v: -v })).sort((a, c) => c.v - a.v);
  const creditors = [...b].filter(([, v]) => v > 0).map(([k, v]) => ({ k, v })).sort((a, c) => c.v - a.v);
  const out: { from: string; to: string; cents: number }[] = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const x = Math.min(debtors[i].v, creditors[j].v);
    if (x > 0) out.push({ from: debtors[i].k, to: creditors[j].k, cents: x });
    debtors[i].v -= x;
    creditors[j].v -= x;
    if (debtors[i].v === 0) i++;
    if (creditors[j].v === 0) j++;
  }
  return out;
}

export function euros(cents: number): string {
  return (cents / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });
}

// ---- Import d'un relevé bancaire (CSV exporté depuis l'appli de la banque)

const CAT_KEYWORDS: [string, string[]][] = [
  ['Courses', ['carrefour', 'leclerc', 'auchan', 'intermarche', 'lidl', 'aldi', 'monoprix', 'franprix', 'casino', 'super u', 'hyper u', 'picard', 'biocoop', 'netto', 'grand frais']],
  ['Transport', ['sncf', 'total', 'esso', 'shell', 'bp ', 'avia', 'ratp', 'navigo', 'peage', 'vinci', 'sanef', 'uber', 'blablacar', 'parking', 'station']],
  ['Restaurants', ['restaurant', 'mcdo', 'mcdonald', 'burger', 'kfc', 'deliveroo', 'uber eats', 'just eat', 'pizza', 'boulangerie', 'cafe', 'brasserie']],
  ['Abonnements', ['netflix', 'spotify', 'disney', 'canal', 'orange', 'sfr', 'bouygues', 'free mobile', 'free telecom', 'amazon prime', 'deezer', 'apple.com', 'google']],
  ['Santé', ['pharmacie', 'docteur', 'dr ', 'medecin', 'dentiste', 'mutuelle', 'laboratoire', 'opticien', 'kine']],
  ['Maison', ['ikea', 'leroy merlin', 'castorama', 'brico', 'edf', 'engie', 'veolia', 'suez', 'loyer', 'darty', 'boulanger', 'conforama', 'but ']],
  ['Enfants', ['creche', 'cantine', 'ecole', 'jouet', 'king jouet', 'okaidi', 'vertbaudet', 'cadum']],
  ['Loisirs', ['cinema', 'fnac', 'cultura', 'decathlon', 'steam', 'playstation', 'nintendo', 'parc', 'musee', 'piscine']],
];

export function guessCategory(label: string): string {
  const l = ' ' + label.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '') + ' ';
  for (const [cat, words] of CAT_KEYWORDS) if (words.some((w) => l.includes(w))) return cat;
  return 'Autre';
}

function parseAmount(s: string): number | null {
  const t = s.replace(/[\s\u00a0€"]/g, '');
  if (!/^[+-]?\d[\d.,]*$/.test(t)) return null;
  let n = t;
  if (n.includes(',') && n.includes('.')) n = n.lastIndexOf(',') > n.lastIndexOf('.') ? n.replace(/\./g, '').replace(',', '.') : n.replace(/,/g, '');
  else n = n.replace(',', '.');
  const v = Number(n);
  return Number.isFinite(v) ? v : null;
}

function parseDate(s: string): string | null {
  const t = s.trim().replace(/"/g, '');
  let m = /^(\d{2})[/.-](\d{2})[/.-](\d{4})$/.exec(t);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  m = /^(\d{2})[/.-](\d{2})[/.-](\d{2})$/.exec(t);
  if (m) return `20${m[3]}-${m[2]}-${m[1]}`;
  m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  return null;
}

function splitLine(line: string, sep: string): string[] {
  const out: string[] = [];
  let cur = '';
  let q = false;
  for (const ch of line) {
    if (ch === '"') q = !q;
    else if (ch === sep && !q) {
      out.push(cur.trim());
      cur = '';
    } else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

/** Lit un CSV de banque (séparateur ; ou ,) : renvoie les débits sous forme de dépenses. */
export function parseBankCsv(text: string): { date: string; label: string; amount: number; category: string }[] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  if (!lines.length) return [];
  const sep = (lines[0].match(/;/g)?.length ?? 0) >= (lines[0].match(/,/g)?.length ?? 0) ? ';' : ',';
  const rows = lines.map((l) => splitLine(l, sep));
  const norm = (x: string) => x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  // En-tête éventuel : colonnes « débit » et « crédit » séparées
  const head = rows.find((r) => !r.some((c) => parseDate(c)));
  const debitCol = head ? head.findIndex((c) => /debit/.test(norm(c))) : -1;
  const creditCol = head ? head.findIndex((c) => /credit/.test(norm(c))) : -1;
  const out: { date: string; label: string; amount: number; category: string }[] = [];
  for (const r of rows) {
    const di = r.findIndex((c) => parseDate(c));
    if (di < 0) continue;
    const nums = r.map((c, i) => (i !== di ? parseAmount(c) : null));
    const label = r.filter((c, i) => i !== di && i !== debitCol && i !== creditCol && nums[i] === null && !parseDate(c)).sort((a, b) => b.length - a.length)[0] ?? '';
    let amount: number | null = null;
    if (debitCol >= 0) {
      const v = nums[debitCol];
      if (v !== null && v !== 0) amount = Math.abs(v);
    } else {
      const v = nums.find((n) => n !== null && n < 0);
      if (v !== undefined && v !== null) amount = -v;
    }
    if (!amount || amount <= 0) continue;
    const clean = label.replace(/\s+/g, ' ').replace(/^(paiement par carte|prelevement|prlv|carte|cb|vir)\s+/i, '').trim();
    out.push({ date: parseDate(r[di])!, label: clean || 'Dépense', amount: Math.round(amount * 100) / 100, category: guessCategory(clean) });
  }
  return out;
}
