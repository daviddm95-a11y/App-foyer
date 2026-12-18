import type { Ingredient } from './types';

export const AISLES = [
  'Fruits et légumes',
  'Boulangerie',
  'Crèmerie et œufs',
  'Boucherie et poisson',
  'Épicerie salée',
  'Épicerie sucrée',
  'Surgelés',
  'Boissons',
  'Hygiène et beauté',
  'Entretien',
  'Bébé',
  'Animaux',
  'Autre',
] as const;

const KEYWORDS: Record<string, string[]> = {
  'Fruits et légumes': ['pomme', 'poire', 'banane', 'orange', 'citron', 'fraise', 'framboise', 'raisin', 'kiwi', 'melon', 'pastèque', 'tomate', 'salade', 'laitue', 'carotte', 'courgette', 'aubergine', 'poivron', 'oignon', 'ail', 'échalote', 'pomme de terre', 'patate', 'champignon', 'concombre', 'brocoli', 'chou', 'épinard', 'haricot vert', 'poireau', 'avocat', 'persil', 'basilic', 'coriandre', 'menthe', 'ciboulette', 'thym', 'fruit', 'légume', 'clémentine', 'mandarine', 'pêche', 'abricot', 'cerise', 'radis', 'navet', 'betterave', 'céleri', 'fenouil', 'potiron', 'courge', 'gingembre', 'mangue', 'ananas'],
  Boulangerie: ['pain', 'baguette', 'brioche', 'croissant', 'viennoiserie', 'pain de mie', 'biscotte'],
  'Crèmerie et œufs': ['lait', 'beurre', 'crème', 'yaourt', 'yogourt', 'fromage', 'emmental', 'gruyère', 'comté', 'mozzarella', 'parmesan', 'chèvre', 'camembert', 'œuf', 'oeuf', 'skyr', 'petit suisse', 'fromage blanc', 'mascarpone', 'ricotta', 'feta', 'raclette'],
  'Boucherie et poisson': ['poulet', 'bœuf', 'boeuf', 'porc', 'veau', 'agneau', 'dinde', 'canard', 'steak', 'viande', 'haché', 'jambon', 'lardon', 'saucisse', 'chorizo', 'saumon', 'thon frais', 'cabillaud', 'poisson', 'crevette', 'moule', 'escalope', 'rôti', 'merguez', 'filet'],
  'Épicerie salée': ['pâtes', 'pates', 'spaghetti', 'riz', 'semoule', 'quinoa', 'lentille', 'pois chiche', 'farine', 'huile', 'vinaigre', 'sel', 'poivre', 'épice', 'moutarde', 'mayonnaise', 'ketchup', 'sauce', 'conserve', 'thon', 'sardine', 'bouillon', 'olive', 'chips', 'cracker', 'coulis', 'concentré', 'cornichon', 'levure', 'chapelure', 'soupe', 'nouille', 'tortilla', 'wrap'],
  'Épicerie sucrée': ['sucre', 'chocolat', 'confiture', 'miel', 'céréale', 'biscuit', 'gâteau', 'compote', 'nutella', 'pâte à tartiner', 'café', 'thé', 'cacao', 'vanille', 'sirop', 'bonbon', 'madeleine', 'muesli', 'flocon'],
  Surgelés: ['surgelé', 'glace', 'frites', 'pizza surgelée', 'poêlée', 'sorbet'],
  Boissons: ['eau', 'jus', 'soda', 'coca', 'bière', 'vin', 'limonade', 'sirop', 'boisson', 'champagne', 'cidre'],
  'Hygiène et beauté': ['shampoing', 'shampooing', 'savon', 'gel douche', 'dentifrice', 'brosse à dents', 'déodorant', 'coton', 'rasoir', 'papier toilette', 'mouchoir', 'serviette hygiénique', 'tampon', 'crème hydratante', 'après-shampoing'],
  Entretien: ['lessive', 'liquide vaisselle', 'pastille lave', 'éponge', 'sac poubelle', 'javel', 'nettoyant', 'essuie-tout', 'sopalin', 'adoucissant', 'aluminium', 'film', 'désodorisant', 'vinaigre blanc'],
  Bébé: ['couche', 'lingette', 'lait infantile', 'petit pot', 'biberon'],
  Animaux: ['croquette', 'pâtée', 'litière', 'friandise chien', 'friandise chat'],
};

function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/œ/g, 'oe')
    .trim();
}

/** Devine le rayon d'un article à partir de son nom. Le mot-clé le plus long l'emporte (« vinaigre blanc » avant « vinaigre »). */
export function guessAisle(name: string, learned: Record<string, string> = {}): string {
  const n = normalize(name);
  if (learned[n]) return learned[n];
  let best: { aisle: string; len: number } | null = null;
  for (const [aisle, words] of Object.entries(KEYWORDS)) {
    for (const w of words) {
      const k = normalize(w);
      const re = new RegExp(`(^|[^a-z])${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}s?($|[^a-z])`);
      if (re.test(n) && (!best || k.length > best.len)) best = { aisle, len: k.length };
    }
  }
  return best?.aisle ?? 'Autre';
}

const UNITS = ['kg', 'g', 'mg', 'l', 'cl', 'ml', 'dl', 'c. à soupe', 'c. à café', 'cuillère à soupe', 'cuillères à soupe', 'cuillère à café', 'cuillères à café', 'cs', 'cc', 'pincée', 'pincées', 'sachet', 'sachets', 'boîte', 'boîtes', 'tranche', 'tranches', 'gousse', 'gousses', 'brin', 'brins', 'bouquet', 'pot', 'pots', 'verre', 'verres', 'tasse', 'tasses', 'paquet', 'paquets', 'botte', 'bottes', 'feuille', 'feuilles'];

/** « 200 g de farine » → { qty: '200 g', name: 'farine' } */
export function parseIngredient(line: string): Ingredient {
  const s = line.trim().replace(/\s+/g, ' ');
  const m = s.match(/^(\d+(?:[.,]\d+)?(?:\s*\/\s*\d+)?|½|¼|¾)\s*(.*)$/);
  if (!m) return { name: s };
  let rest = m[2];
  let qty = m[1];
  const units = [...UNITS].sort((a, b) => b.length - a.length);
  for (const u of units) {
    const re = new RegExp(`^${u.replace(/\./g, '\\.')}(?=\\s|$)`, 'i');
    if (re.test(rest)) {
      qty += ` ${rest.slice(0, u.length)}`;
      rest = rest.slice(u.length).trim();
      break;
    }
  }
  rest = rest.replace(/^(de |d'|d’)/i, '').trim();
  return { name: rest || s, qty };
}

export function formatIngredient(i: Ingredient): string {
  return i.qty ? `${i.qty} ${i.name}` : i.name;
}

function parseQty(q: string): { n: number; unit: string } | null {
  const m = q.trim().match(/^(\d+(?:[.,]\d+)?)\s*(.*)$/);
  if (!m) return null;
  return { n: parseFloat(m[1].replace(',', '.')), unit: m[2].trim().toLowerCase() };
}

function fmt(n: number): string {
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100).replace('.', ',');
}

/** Met une quantité à l'échelle d'un nombre de portions. */
export function scaleQty(q: string | undefined, factor: number): string | undefined {
  if (!q || factor === 1) return q;
  const p = parseQty(q);
  if (!p) return q;
  return `${fmt(p.n * factor)}${p.unit ? ' ' + p.unit : ''}`;
}

/**
 * Fusionne une liste d'ingrédients : même nom (insensible à la casse/accents) et même unité → quantités additionnées.
 * Sinon les quantités sont juxtaposées (« 2 + 200 g »).
 */
export function mergeIngredients(list: Ingredient[]): Ingredient[] {
  const byName = new Map<string, { name: string; qtys: string[] }>();
  for (const i of list) {
    const key = normalize(i.name).replace(/s$/, '');
    const cur = byName.get(key) ?? { name: i.name, qtys: [] };
    if (i.qty) cur.qtys.push(i.qty);
    byName.set(key, cur);
  }
  const out: Ingredient[] = [];
  for (const { name, qtys } of byName.values()) {
    if (!qtys.length) {
      out.push({ name });
      continue;
    }
    const sums = new Map<string, number>();
    const others: string[] = [];
    for (const q of qtys) {
      const p = parseQty(q);
      if (p) sums.set(p.unit, (sums.get(p.unit) ?? 0) + p.n);
      else others.push(q);
    }
    const parts = [...[...sums].map(([u, n]) => `${fmt(n)}${u ? ' ' + u : ''}`), ...others];
    out.push({ name, qty: parts.join(' + ') });
  }
  return out;
}

export function sameItemName(a: string, b: string): boolean {
  return normalize(a).replace(/s$/, '') === normalize(b).replace(/s$/, '');
}

export { normalize };
