import { describe, expect, it } from 'vitest';
import { computeReminders } from './reminders';
import type { AgendaData } from './types';

const now = new Date(2026, 11, 8, 10, 0);
const data: AgendaData = {
  tasks: [], exceptions: [],
  events: [{ id: 'p', list_id: null, title: 'Prova de cálculo', date: '2026-12-10', time: '08:00', yearly: false, category: 'escola', subject: 'Cálculo', remind_minutes: 3 * 24 * 60 }],
  routines: [{ id: 'r1', list_id: null, title: 'Fisioterapia', weekdays: [1, 3, 5], time: '07:00', start_date: '2026-12-01', end_kind: 'count', end_date: null, session_count: 18, remind_minutes: 60 }],
};

describe('computeReminders', () => {
  it('descarta avisos que já passaram e calcula a hora de cada sessão', () => {
    const r = computeReminders(now, 3, data);
    expect(r.find((x) => x.title === 'Prova de cálculo')).toBeUndefined(); // 07/12 08:00 já passou
    expect(r.filter((x) => x.title === 'Fisioterapia').map((x) => x.fire_at))
      .toEqual([new Date(2026, 11, 9, 6, 0).toISOString(), new Date(2026, 11, 11, 6, 0).toISOString()]);
  });

  it('o texto do aviso fala do dia em relação a quando ele chega', () => {
    const r = computeReminders(now, 3, data);
    expect(r.find((x) => x.title === 'Fisioterapia')!.body).toBe('hoje às 07:00'); // chega 09/12 06:00
    const prova = computeReminders(new Date(2026, 11, 6, 10, 0), 5, data).find((x) => x.title === 'Prova de cálculo')!;
    expect(prova.body).toBe('qui 10 às 08:00'); // chega 07/12
    expect(prova.url).toBe('/agenda?date=2026-12-10');
  });

  it('tarefa sem hora avisa às 09:00', () => {
    const r = computeReminders(now, 3, { ...data, events: [], routines: [], tasks: [
      { id: 't', list_id: null, title: 'Lixo', due_date: '2026-12-09', due_time: null, done_at: null, repeat: null, remind_minutes: 0 },
    ] });
    expect(r).toEqual([{ fire_at: new Date(2026, 11, 9, 9, 0).toISOString(), title: 'Lixo', body: 'hoje', url: '/' }]);
  });

  it('conta não paga e renovação de assinatura avisam dias antes; revisão semanal no domingo 18:00', () => {
    const r = computeReminders(now, 7, { tasks: [], events: [], routines: [], exceptions: [],
      bills: [{ id: 'luz', name: 'Luz', due_day: 12, amount: null, remind_days: 2, active: true },
        { id: 'agua', name: 'Água', due_day: 11, amount: 80, remind_days: 1, active: true }],
      payments: [{ bill_id: 'agua', month: '2026-12-01', amount: 80 }],
      subscriptions: [{ id: 'n', name: 'Netflix', amount: 39.9, yearly: false, start_date: '2026-01-14', active: true, remind_days: 1 }] });
    expect(r.map((x) => [x.title, x.fire_at, x.url])).toEqual([
      ['Luz', new Date(2026, 11, 10, 9, 0).toISOString(), '/dinheiro'],
      ['Revisão semanal', new Date(2026, 11, 13, 18, 0).toISOString(), '/caixa'],
      ['Netflix', new Date(2026, 11, 13, 9, 0).toISOString(), '/dinheiro'],
    ].sort((a, b) => a[1].localeCompare(b[1])));
    expect(r.find((x) => x.title === 'Luz')!.body).toBe('vence sáb 12');
  });

  it('evento de vários dias avisa só antes do primeiro dia', () => {
    const r = computeReminders(now, 10, { tasks: [], routines: [], exceptions: [], events: [
      { id: 'c', list_id: null, title: 'Congresso', date: '2026-12-10', end_date: '2026-12-12', time: null, yearly: false, category: 'geral', subject: null, remind_minutes: 1440 },
    ] });
    expect(r.filter((x) => x.title === 'Congresso').map((x) => x.fire_at)).toEqual([new Date(2026, 11, 9, 9, 0).toISOString()]);
  });
});
