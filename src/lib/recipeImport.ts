import type { Recipe } from './types';
import { parseIngredient } from './shopping';

function isoDurationToMin(s: unknown): number | undefined {
  if (typeof s !== 'string') return undefined;
  const m = s.match(/P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?/);
  if (!m) return undefined;
  const total = (+(m[1] ?? 0)) * 1440 + (+(m[2] ?? 0)) * 60 + +(m[3] ?? 0);
  return total || undefined;
}

function findRecipe(node: unknown): Record<string, unknown> | null {
  if (!node || typeof node !== 'object') return null;
  if (Array.isArray(node)) {
    for (const n of node) {
      const r = findRecipe(n);
      if (r) return r;
    }
    return null;
  }
  const o = node as Record<string, unknown>;
  const t = o['@type'];
  if (t === 'Recipe' || (Array.isArray(t) && t.includes('Recipe'))) return o;
  if (o['@graph']) return findRecipe(o['@graph']);
  return null;
}

function stepsOf(v: unknown): string[] {
  if (!v) return [];
  if (typeof v === 'string') return v.split(/\n+/).map((s) => s.trim()).filter(Boolean);
  if (Array.isArray(v))
    return v.flatMap((x) => {
      if (typeof x === 'string') return [x.trim()];
      const o = x as Record<string, unknown>;
      if (o['@type'] === 'HowToSection') return stepsOf(o.itemListElement);
      return typeof o.text === 'string' ? [o.text.trim()] : [];
    });
  return [];
}

function decode(s: string): string {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/<[^>]+>/g, '')
    .trim();
}

/**
 * Lit une recette depuis le code HTML d'une page (données schema.org/Recipe, présentes sur Marmiton,
 * 750g, Cuisine AZ, la plupart des blogs). Retourne null si rien n'est trouvé.
 */
export function recipeFromHtml(html: string, source?: string): Recipe | null {
  const re = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    let json: unknown;
    try {
      json = JSON.parse(m[1].trim());
    } catch {
      continue;
    }
    const r = findRecipe(json);
    if (!r) continue;
    const yieldRaw = Array.isArray(r.recipeYield) ? r.recipeYield[0] : r.recipeYield;
    const servings = parseInt(String(yieldRaw ?? '4'), 10) || 4;
    const ingredients = (Array.isArray(r.recipeIngredient) ? r.recipeIngredient : [])
      .map((x) => decode(String(x)))
      .filter(Boolean)
      .map(parseIngredient);
    const cat = r.recipeCategory;
    const tags = (Array.isArray(cat) ? cat : cat ? [cat] : []).map((x) => decode(String(x)).toLowerCase());
    return {
      title: decode(String(r.name ?? 'Recette')),
      servings,
      prepMin: isoDurationToMin(r.prepTime),
      cookMin: isoDurationToMin(r.cookTime),
      ingredients,
      steps: stepsOf(r.recipeInstructions).map(decode).filter(Boolean),
      tags,
      source,
    };
  }
  return null;
}

/** Recette collée en texte libre : première ligne = titre, puis « Ingrédients » / « Étapes » ou « Préparation ». */
export function recipeFromText(text: string): Recipe {
  const lines = text.split(/\r?\n/).map((l) => l.trim());
  const nonEmpty = lines.filter(Boolean);
  const title = nonEmpty[0] ?? 'Recette';
  const ingredients: string[] = [];
  const steps: string[] = [];
  let mode: 'none' | 'ing' | 'steps' = 'none';
  for (const l of lines.slice(lines.indexOf(title) + 1)) {
    if (!l) continue;
    if (/^ingr[ée]dients?\s*:?$/i.test(l)) {
      mode = 'ing';
      continue;
    }
    if (/^(étapes?|etapes?|préparation|preparation|instructions?|recette)\s*:?$/i.test(l)) {
      mode = 'steps';
      continue;
    }
    const clean = l.replace(/^([-•*]|\d+[.)])\s*/, '');
    if (mode === 'steps') steps.push(clean);
    else if (mode === 'ing' || /^[-•*]/.test(l)) ingredients.push(clean);
    else steps.push(clean);
  }
  return { title, servings: 4, ingredients: ingredients.map(parseIngredient), steps, tags: [] };
}
