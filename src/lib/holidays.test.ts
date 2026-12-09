import { describe, expect, it } from 'vitest';
import { easter, holidayOn, holidaysOf } from './holidays';

describe('feriados nacionais', () => {
  it('calcula a Páscoa', () => {
    expect(easter(2026)).toBe('2026-04-05');
    expect(easter(2027)).toBe('2027-03-28');
  });

  it('2027: datas móveis a partir da Páscoa', () => {
    expect(holidayOn('2027-02-08')?.name).toBe('Carnaval');
    expect(holidayOn('2027-02-09')).toEqual({ date: '2027-02-09', name: 'Carnaval', optional: true });
    expect(holidayOn('2027-03-26')?.name).toBe('Sexta-feira Santa');
    expect(holidayOn('2027-05-27')).toEqual({ date: '2027-05-27', name: 'Corpus Christi', optional: true });
  });

  it('feriados fixos, incluindo a Consciência Negra', () => {
    const names = holidaysOf(2027).filter((h) => !h.optional).map((h) => h.date.slice(5));
    expect(names).toEqual(['01-01', '01-04', '01-24', '03-26', '04-21', '05-01', '05-24', '09-07', '10-02', '10-12', '11-02', '11-15', '11-20', '12-25']);
    expect(holidayOn('2027-11-20')?.name).toBe('Consciência Negra');
    expect(holidayOn('2027-11-21')).toBeUndefined();
  });

  it('Rondônia e Porto Velho', () => {
    expect(holidayOn('2027-01-04')).toEqual({ date: '2027-01-04', name: 'Criação do Estado de Rondônia', scope: 'estadual' });
    expect(holidayOn('2027-05-24')?.scope).toBe('municipal');
    expect(holidayOn('2027-10-02')?.name).toBe('Aniversário de Porto Velho');
  });
});
