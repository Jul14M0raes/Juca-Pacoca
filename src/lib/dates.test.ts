import { describe, expect, it } from 'vitest';
import { hhmm, addDaysISO, dayLabel, longDate, shortDate, todayISO, weekdayOf } from './dates';

describe('dates', () => {
  it('usa o calendário local, não UTC', () => {
    expect(todayISO(new Date(2026, 11, 8, 23, 30))).toBe('2026-12-08');
  });
  it('soma dias atravessando o ano', () => {
    expect(addDaysISO('2026-12-31', 1)).toBe('2027-01-01');
  });
  it('dia da semana com 0 = domingo', () => {
    expect(weekdayOf('2026-12-08')).toBe(2);
  });
  it('rótulos Hoje, Amanhã e nome do dia', () => {
    expect(dayLabel('2026-12-08', '2026-12-08')).toBe('Hoje');
    expect(dayLabel('2026-12-09', '2026-12-08')).toBe('Amanhã');
    expect(dayLabel('2026-12-10', '2026-12-08')).toBe('Quinta');
  });
  it('formatos curto e longo', () => {
    expect(shortDate('2026-12-10')).toBe('qui 10');
    expect(longDate('2026-12-08')).toBe('terça · 8 de dezembro');
  });
});

describe('hhmm', () => {
  it('corta os segundos que o Postgres devolve', () => {
    expect(hhmm('07:00:00')).toBe('07:00');
    expect(hhmm('07:00')).toBe('07:00');
    expect(hhmm(null)).toBe(null);
  });
});
