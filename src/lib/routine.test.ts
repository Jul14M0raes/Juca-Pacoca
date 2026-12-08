import { describe, expect, it } from 'vitest';
import { routineEndDate, routineSessions } from './routine';
import type { Routine } from './types';

const fisio: Routine = { id: 'r1', list_id: null, title: 'Fisioterapia', weekdays: [1, 3, 5], time: '07:00', start_date: '2026-12-01', end_kind: 'count', end_date: null, session_count: 18, remind_minutes: 60 };
const pairs = (r: Routine, ex: Parameters<typeof routineSessions>[1], from: string, to: string) =>
  routineSessions(r, ex, from, to).map((x) => [x.date, x.number]);

describe('routineSessions', () => {
  it('numera as sessões seg/qua/sex a partir do início', () => {
    expect(pairs(fisio, [], '2026-12-01', '2026-12-11')).toEqual([['2026-12-02', 1], ['2026-12-04', 2], ['2026-12-07', 3], ['2026-12-09', 4], ['2026-12-11', 5]]);
    expect(routineSessions(fisio, [], '2026-12-09', '2026-12-09')[0].total).toBe(18);
  });
  it('sessão pulada não conta e renumera as seguintes', () => {
    const skip = [{ routine_id: 'r1', original_date: '2026-12-09', new_date: null }];
    expect(pairs(fisio, skip, '2026-12-09', '2026-12-11')).toEqual([['2026-12-11', 4]]);
  });
  it('sessão remarcada aparece na nova data e mantém a contagem', () => {
    const move = [{ routine_id: 'r1', original_date: '2026-12-09', new_date: '2026-12-10' }];
    expect(pairs(fisio, move, '2026-12-09', '2026-12-10')).toEqual([['2026-12-10', 4]]);
  });
  it('sem fim não tem total', () => {
    expect(routineSessions({ ...fisio, end_kind: 'none', session_count: null }, [], '2027-06-01', '2027-06-02')[0].total).toBeNull();
  });
});

describe('routineEndDate', () => {
  it('18 sessões terminam em 11/01', () => {
    expect(routineEndDate(fisio, [])).toBe('2027-01-11');
  });
  it('pular uma sessão empurra o fim', () => {
    expect(routineEndDate(fisio, [{ routine_id: 'r1', original_date: '2026-12-09', new_date: null }])).toBe('2027-01-13');
  });
  it('fim por data termina na última sessão até a data', () => {
    expect(routineEndDate({ ...fisio, end_kind: 'date', end_date: '2026-12-20', session_count: null }, [])).toBe('2026-12-18');
  });
  it('sem fim não tem data final', () => {
    expect(routineEndDate({ ...fisio, end_kind: 'none', session_count: null }, [])).toBeNull();
  });
});
