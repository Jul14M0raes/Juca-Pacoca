import { describe, expect, it } from 'vitest';
import { buildDays, eventOccursOn, itemsOn, monthCells, overdueTasks } from './agenda';
import { todayISO } from './dates';
import type { EventItem, Routine, Task } from './types';

const task = (o: Partial<Task>): Task => ({ id: 't', list_id: null, title: 'x', due_date: null, due_time: null, done_at: null, repeat: null, remind_minutes: null, ...o });
const niver = { id: 'e', list_id: null, title: 'Aniv.', date: '2024-02-29', time: null, yearly: true, category: 'aniversario', subject: null, remind_minutes: null } as EventItem;

describe('agenda', () => {
  it('monta os próximos dias e as atrasadas, mesmo às 23:30', () => {
    const today = todayISO(new Date(2026, 11, 8, 23, 30));
    const data = { tasks: [task({ id: 'a', due_date: '2026-12-08' }), task({ id: 'b', due_date: '2026-12-07' })], events: [], routines: [], exceptions: [] };
    const days = buildDays(today, 3, data);
    expect(days.map((d) => d.label)).toEqual(['Hoje', 'Amanhã', 'Quinta']);
    expect(days[0].items.map((i) => i.id)).toEqual(['a']);
    expect(overdueTasks(today, data.tasks).map((t) => t.id)).toEqual(['b']);
  });

  it('aniversário de 29/02 cai em 28/02 nos anos não bissextos', () => {
    expect(eventOccursOn(niver, '2027-02-28')).toBe(true);
    expect(eventOccursOn(niver, '2028-02-29')).toBe(true);
    expect(eventOccursOn(niver, '2028-02-28')).toBe(false);
    expect(eventOccursOn({ ...niver, yearly: false }, '2027-02-28')).toBe(false);
  });

  it('grade do mês começa no domingo e fecha semanas', () => {
    const cells = monthCells(2026, 12);
    expect(cells.length).toBe(35);
    expect(cells[0]).toEqual({ date: '2026-11-29', inMonth: false });
    expect(cells[2]).toEqual({ date: '2026-12-01', inMonth: true });
  });

  it('itens do dia: com hora em ordem de hora, depois sem hora', () => {
    const fisio: Routine = { id: 'r', list_id: null, title: 'Fisio', weekdays: [1, 3, 5], time: '07:00', start_date: '2026-12-01', end_kind: 'count', session_count: 18, end_date: null, remind_minutes: 60 };
    const ev = { ...niver, id: 'ev', date: '2026-12-09', yearly: false, time: '08:00', category: 'geral' } as EventItem;
    const items = itemsOn('2026-12-09', { tasks: [task({ id: 'tk', due_date: '2026-12-09' })], events: [ev], routines: [fisio], exceptions: [] });
    expect(items.map((i) => i.kind)).toEqual(['routine', 'event', 'task']);
    expect(items[0].subtitle).toBe('rotina · sessão 4 de 18');
  });
});
