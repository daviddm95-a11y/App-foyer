import { describe, expect, it } from 'vitest';
import { binOn, nextCollection } from '../src/lib/bins';
import { easter, holidayOn } from '../src/lib/holidays';
import { barcodeBars, code128, isEan13 } from '../src/lib/barcode';
import { extractWhen, parseQuick } from '../src/lib/quickadd';

const REF = '2026-12-18'; // vendredi

describe('poubelles', () => {
  const jaune = { name: 'Jaune', color: '#ff0', days: [2], every: 2, start: '2026-12-16' }; // un mercredi sur deux
  it('une semaine sur deux', () => {
    expect(binOn(jaune, '2026-12-16')).toBe(true);
    expect(binOn(jaune, '2026-12-23')).toBe(false);
    expect(binOn(jaune, '2026-12-30')).toBe(true);
    expect(binOn(jaune, '2026-12-02')).toBe(true);
    expect(nextCollection(jaune, REF)).toBe('2026-12-30');
  });
  it('exceptions', () => {
    expect(binOn({ ...jaune, skip: ['2026-12-30'] }, '2026-12-30')).toBe(false);
    expect(binOn({ ...jaune, extra: ['2026-12-31'] }, '2026-12-31')).toBe(true);
  });
});

describe('jours fériés', () => {
  it('Pâques et fériés mobiles', () => {
    expect(easter(2026)).toBe('2026-04-05');
    expect(easter(2027)).toBe('2027-03-28');
    expect(holidayOn('2026-04-06')).toBe('Lundi de Pâques');
    expect(holidayOn('2026-05-14')).toBe('Ascension');
    expect(holidayOn('2026-05-25')).toBe('Lundi de Pentecôte');
    expect(holidayOn('2026-12-25')).toBe('Noël');
    expect(holidayOn('2026-12-24')).toBeUndefined();
  });
});

describe('code-barres', () => {
  it('Code 128 : motifs valides', () => {
    const w = code128('ABC-12');
    // chaque symbole fait 11 modules (6 largeurs), le symbole d'arrêt 13 (7 largeurs)
    expect((w.length - 7) % 6).toBe(0);
    for (let i = 0; i < w.length - 7; i += 6) expect(w.slice(i, i + 6).reduce((a, b) => a + b, 0)).toBe(11);
    expect(w.slice(-7).reduce((a, b) => a + b, 0)).toBe(13);
  });
  it('Code 128 : table complète et sans doublon', () => {
    const all = new Set<string>();
    for (let v = 0; v < 103; v++) {
      // encode chaque valeur seule via le jeu B (caractères 32 à 127 → valeurs 0 à 95)
      if (v < 95) all.add(code128(String.fromCharCode(v + 32)).slice(6, 12).join(''));
    }
    expect(all.size).toBe(95);
    expect(code128('PJJ123C').length).toBe((1 + 7 + 1) * 6 + 7);
  });
  it('EAN-13', () => {
    expect(isEan13('3017620422003')).toBe(true);
    expect(isEan13('3017620422004')).toBe(false);
    expect(barcodeBars('3017620422003').width).toBe(95 + 20);
  });
});

describe('saisie rapide', () => {
  it('dates en français', () => {
    expect(extractWhen('dentiste jeudi à 14h30', REF)).toEqual({ date: '2026-12-24', time: '14:30', rest: 'dentiste' });
    expect(extractWhen('demain', REF).date).toBe('2026-12-19');
    expect(extractWhen('le 3 janvier', REF).date).toBe('2027-01-03');
    expect(extractWhen('le 12/01', REF).date).toBe('2027-01-12');
    expect(extractWhen('vendredi', REF).date).toBe('2026-12-25');
  });
  it('devine le module', () => {
    expect(parseQuick('acheter du lait, des œufs et du pain', REF)).toEqual({ type: 'courses', items: ['lait', 'œufs', 'pain'] });
    expect(parseQuick('lait', REF)).toEqual({ type: 'courses', items: ['lait'] });
    expect(parseQuick('Dentiste de Léa jeudi 14h', REF)).toEqual({ type: 'event', title: 'Dentiste de Léa', date: '2026-12-24', time: '14:00' });
    expect(parseQuick('penser à appeler la banque demain', REF)).toEqual({ type: 'task', title: 'Appeler la banque', due: '2026-12-19' });
    expect(parseQuick("yaourts au frigo jusqu'au 22/12", REF)).toEqual({ type: 'frigo', name: 'yaourts', expires: '2026-12-22' });
    expect(parseQuick('Réparer le vélo de Hugo samedi', REF)).toEqual({ type: 'task', title: 'Réparer le vélo de Hugo', due: '2026-12-19' });
  });
});

import { balances, parseBankCsv, guessCategory } from '../src/lib/budget';

describe('budget', () => {
  it('lit un CSV de banque française (débits négatifs)', () => {
    const csv = 'Date;Libellé;Montant\n02/12/2026;CB CARREFOUR MARKET 01/12;-54,30\n03/12/2026;VIR SALAIRE;2 100,00\n05/12/2026;PRLV NETFLIX;-13,49\n';
    const r = parseBankCsv(csv);
    expect(r).toEqual([
      { date: '2026-12-02', label: 'CARREFOUR MARKET 01/12', amount: 54.3, category: 'Courses' },
      { date: '2026-12-05', label: 'NETFLIX', amount: 13.49, category: 'Abonnements' },
    ]);
  });
  it('lit un CSV avec colonnes débit / crédit', () => {
    const r = parseBankCsv('date,libelle,debit,credit\n2026-12-01,"Pharmacie du centre",12.50,\n2026-12-02,Remboursement,,30.00\n');
    expect(r).toEqual([{ date: '2026-12-01', label: 'Pharmacie du centre', amount: 12.5, category: 'Santé' }]);
  });
  it('devine les catégories', () => {
    expect(guessCategory('LEROY MERLIN 75')).toBe('Maison');
    expect(guessCategory('Truc inconnu')).toBe('Autre');
  });
  it('ardoise : parts personnalisées et dépenses hors ardoise', () => {
    const b = balances([
      { label: 'Resto', amount: 90, date: '2026-12-01', paidBy: 'a', category: 'Restaurants', split: ['a', 'b'], shares: { a: 30, b: 60 } },
      { label: 'Banque', amount: 500, date: '2026-12-01', paidBy: 'a', category: 'Autre', split: ['a', 'b'], ardoise: false },
    ]);
    expect(b.get('a')).toBe(6000);
    expect(b.get('b')).toBe(-6000);
  });
});
