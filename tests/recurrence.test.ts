import { describe, expect, it } from 'vitest';
import { nextDue, eventOccursOn, birthdayOn, ageOn } from '../src/lib/recurrence';
import { addMonths, weekday } from '../src/lib/dates';

describe('nextDue', () => {
  it('pas de répétition', () => {
    expect(nextDue({ type: 'none' }, '2026-12-18', '2026-12-18')).toBeNull();
  });
  it('tous les jours, faite à temps', () => {
    expect(nextDue({ type: 'daily', every: 1 }, '2026-12-18', '2026-12-18')).toBe('2026-12-19');
  });
  it('tous les 2 jours, faite en retard : saute au futur', () => {
    expect(nextDue({ type: 'daily', every: 2 }, '2026-12-10', '2026-12-18')).toBe('2026-12-20');
  });
  it('N jours après la réalisation', () => {
    expect(nextDue({ type: 'after', days: 10 }, '2026-12-01', '2026-12-18')).toBe('2026-12-28');
  });
  it('chaque mois, fin de mois', () => {
    expect(nextDue({ type: 'monthly', every: 1 }, '2026-01-31', '2026-01-31')).toBe('2026-02-28');
  });
  it('chaque semaine le lundi et le jeudi', () => {
    // 2026-12-14 est un lundi
    expect(weekday('2026-12-14')).toBe(0);
    const r = { type: 'weekly' as const, every: 1, days: [0, 3] };
    expect(nextDue(r, '2026-12-14', '2026-12-14')).toBe('2026-12-17');
    expect(nextDue(r, '2026-12-17', '2026-12-17')).toBe('2026-12-21');
  });
  it('toutes les 2 semaines sans jour précisé', () => {
    expect(nextDue({ type: 'weekly', every: 2, days: [] }, '2026-12-14', '2026-12-14')).toBe('2026-12-28');
  });
  it('chaque semaine, faite très en retard : prochaine occurrence future', () => {
    const n = nextDue({ type: 'weekly', every: 1, days: [] }, '2026-11-02', '2026-12-18')!;
    expect(n > '2026-12-18').toBe(true);
    expect(weekday(n)).toBe(0);
  });
});

describe('agenda', () => {
  it('événements répétés', () => {
    const e = { title: 'x', date: '2026-01-15', members: [], repeat: 'monthly' as const };
    expect(eventOccursOn(e, '2026-03-15')).toBe(true);
    expect(eventOccursOn(e, '2026-03-16')).toBe(false);
    expect(eventOccursOn(e, '2025-12-15')).toBe(false);
    expect(eventOccursOn({ ...e, repeat: 'weekly' }, '2026-01-29')).toBe(true);
    expect(eventOccursOn({ ...e, repeat: 'yearly' }, '2027-01-15')).toBe(true);
  });
  it('anniversaires et âge', () => {
    expect(birthdayOn('2015-06-03', '2026-06-03')).toBe(true);
    expect(birthdayOn('2016-02-29', '2027-02-28')).toBe(true);
    expect(birthdayOn('2016-02-29', '2028-02-28')).toBe(false);
    expect(ageOn('2015-06-03', '2026-06-02')).toBe(10);
    expect(ageOn('2015-06-03', '2026-06-03')).toBe(11);
  });
  it('addMonths garde le jour quand possible', () => {
    expect(addMonths('2026-03-31', -1)).toBe('2026-02-28');
    expect(addMonths('2026-12-01', 1)).toBe('2027-01-01');
  });
});
