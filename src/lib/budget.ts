import type { Expense } from './types';

export const CATEGORIES = ['Courses', 'Maison', 'Loisirs', 'Enfants', 'Transport', 'Santé', 'Restaurants', 'Cadeaux', 'Abonnements', 'Autre'];

/** Solde de chacun : positif = on lui doit de l'argent, négatif = il doit. Montants en centimes pour éviter les erreurs d'arrondi. */
export function balances(expenses: Expense[]): Map<string, number> {
  const b = new Map<string, number>();
  for (const e of expenses) {
    if (!e.paidBy || !e.split.length) continue;
    const cents = Math.round(e.amount * 100);
    b.set(e.paidBy, (b.get(e.paidBy) ?? 0) + cents);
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
