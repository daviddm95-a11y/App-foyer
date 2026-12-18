import { describe, expect, it } from 'vitest';
import { guessAisle, mergeIngredients, parseIngredient, scaleQty } from '../src/lib/shopping';
import { balances, settle } from '../src/lib/budget';
import { recipeFromHtml, recipeFromText } from '../src/lib/recipeImport';

describe('rayons', () => {
  it('devine les rayons courants', () => {
    expect(guessAisle('Lait demi-écrémé')).toBe('Crèmerie et œufs');
    expect(guessAisle('pommes')).toBe('Fruits et légumes');
    expect(guessAisle('Pomme de terre')).toBe('Fruits et légumes');
    expect(guessAisle('baguette')).toBe('Boulangerie');
    expect(guessAisle('Liquide vaisselle')).toBe('Entretien');
    expect(guessAisle('vinaigre blanc')).toBe('Entretien');
    expect(guessAisle('papier toilette')).toBe('Hygiène et beauté');
    expect(guessAisle('truc inconnu')).toBe('Autre');
  });
  it('utilise ce qui a été appris', () => {
    expect(guessAisle('Lait', { lait: 'Bébé' })).toBe('Bébé');
  });
});

describe('ingrédients', () => {
  it('lit quantité et unité', () => {
    expect(parseIngredient('200 g de farine')).toEqual({ qty: '200 g', name: 'farine' });
    expect(parseIngredient('2 tomates')).toEqual({ qty: '2', name: 'tomates' });
    expect(parseIngredient("1 c. à soupe d'huile d'olive")).toEqual({ qty: '1 c. à soupe', name: "huile d'olive" });
    expect(parseIngredient('sel')).toEqual({ name: 'sel' });
    expect(parseIngredient('50 cl crème')).toEqual({ qty: '50 cl', name: 'crème' });
  });
  it('met à l’échelle', () => {
    expect(scaleQty('200 g', 1.5)).toBe('300 g');
    expect(scaleQty('3', 0.5)).toBe('1,5');
    expect(scaleQty('une pincée', 2)).toBe('une pincée');
  });
  it('fusionne les doublons', () => {
    const m = mergeIngredients([
      { name: 'Tomates', qty: '2' },
      { name: 'tomate', qty: '3' },
      { name: 'farine', qty: '200 g' },
      { name: 'Farine', qty: '1 kg' },
      { name: 'sel' },
    ]);
    expect(m).toContainEqual({ name: 'Tomates', qty: '5' });
    expect(m).toContainEqual({ name: 'farine', qty: '200 g + 1 kg' });
    expect(m).toContainEqual({ name: 'sel' });
  });
});

describe('dépenses', () => {
  it('calcule qui doit quoi', () => {
    const b = balances([
      { label: 'a', amount: 30, date: '', category: '', paidBy: 'A', split: ['A', 'B', 'C'] },
      { label: 'b', amount: 10, date: '', category: '', paidBy: 'B', split: ['A', 'B'] },
    ]);
    expect([...b.values()].reduce((x, y) => x + y, 0)).toBe(0);
    const s = settle(b);
    // A a avancé 30 et doit 15 → +15 ; B : +10 - 15 = -5 ; C : -10
    expect(s).toContainEqual({ from: 'C', to: 'A', cents: 1000 });
    expect(s).toContainEqual({ from: 'B', to: 'A', cents: 500 });
  });
  it('arrondis au centime sans perte', () => {
    const b = balances([{ label: 'x', amount: 10, date: '', category: '', paidBy: 'A', split: ['A', 'B', 'C'] }]);
    expect([...b.values()].reduce((x, y) => x + y, 0)).toBe(0);
  });
});

describe('import de recettes', () => {
  it('lit les données schema.org', () => {
    const html = `<html><head><script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"WebPage"},{"@type":"Recipe","name":"Crêpes","recipeYield":"6 personnes","prepTime":"PT10M","cookTime":"PT20M","recipeIngredient":["250 g de farine","4 œufs","50 cl de lait"],"recipeInstructions":[{"@type":"HowToStep","text":"Mélanger."},{"@type":"HowToStep","text":"Cuire."}],"recipeCategory":"Dessert"}]}</script></head></html>`;
    const r = recipeFromHtml(html, 'https://exemple.fr')!;
    expect(r.title).toBe('Crêpes');
    expect(r.servings).toBe(6);
    expect(r.prepMin).toBe(10);
    expect(r.cookMin).toBe(20);
    expect(r.ingredients[0]).toEqual({ qty: '250 g', name: 'farine' });
    expect(r.steps).toEqual(['Mélanger.', 'Cuire.']);
    expect(r.tags).toEqual(['dessert']);
  });
  it('lit une recette collée en texte', () => {
    const r = recipeFromText('Gratin\n\nIngrédients\n- 1 kg de pommes de terre\n- 50 cl de crème\n\nPréparation\n1. Éplucher\n2. Cuire');
    expect(r.title).toBe('Gratin');
    expect(r.ingredients).toEqual([
      { qty: '1 kg', name: 'pommes de terre' },
      { qty: '50 cl', name: 'crème' },
    ]);
    expect(r.steps).toEqual(['Éplucher', 'Cuire']);
  });
});
