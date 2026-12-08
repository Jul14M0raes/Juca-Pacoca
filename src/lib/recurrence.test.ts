import { describe, expect, it } from 'vitest';
import { nextDueDate } from './recurrence';

describe('nextDueDate', () => {
  it('diária atrasada concluída hoje vai para amanhã', () => {
    expect(nextDueDate({ kind: 'daily' }, '2026-12-05', '2026-12-08')).toBe('2026-12-09');
  });
  it('semanal pula para o próximo dia marcado', () => {
    expect(nextDueDate({ kind: 'weekly', days: [1, 4] }, '2026-12-08', '2026-12-08')).toBe('2026-12-10');
  });
  it('a cada N dias concluída adiantada conta da data dela', () => {
    expect(nextDueDate({ kind: 'every', days: 3 }, '2026-12-10', '2026-12-08')).toBe('2026-12-13');
  });
  it('mensal no dia 31 cai no último dia de fevereiro', () => {
    expect(nextDueDate({ kind: 'monthly', day: 31 }, '2027-01-31', '2027-01-31')).toBe('2027-02-28');
  });
  it('mensal no dia 31 volta para 31 em março (não escorrega)', () => {
    expect(nextDueDate({ kind: 'monthly', day: 31 }, '2027-02-28', '2027-02-28')).toBe('2027-03-31');
  });
});
