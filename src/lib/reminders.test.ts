import { describe, expect, it } from 'vitest';
import { computeReminders, SUMMARY_URL } from './reminders';

const noSummary = <T extends { url: string }>(r: T[]) => r.filter((x) => x.url !== SUMMARY_URL);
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
    expect(noSummary(r)).toEqual([{ fire_at: new Date(2026, 11, 9, 9, 0).toISOString(), title: 'Lixo', body: 'hoje', url: '/' }]);
  });

  it('conta não paga e renovação de assinatura avisam dias antes; revisão semanal no domingo 18:00', () => {
    const r = computeReminders(now, 7, { tasks: [], events: [], routines: [], exceptions: [],
      bills: [{ id: 'luz', name: 'Luz', due_day: 12, amount: null, remind_days: 2, active: true },
        { id: 'agua', name: 'Água', due_day: 11, amount: 80, remind_days: 1, active: true }],
      payments: [{ bill_id: 'agua', month: '2026-12-01', amount: 80 }],
      subscriptions: [{ id: 'n', name: 'Netflix', amount: 39.9, yearly: false, start_date: '2026-01-14', active: true, remind_days: 1 }] });
    expect(noSummary(r).map((x) => [x.title, x.fire_at, x.url])).toEqual([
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

describe('avisos de prazo', () => {
  it('prazo avisa 30, 7 e 1 dia antes, às 9h, dizendo quanto falta', () => {
    const qual = { id: 'q', list_id: null, title: 'Qualificação', date: '2027-01-08', time: null, yearly: false, category: 'escola' as const, subject: null, remind_minutes: null, deadline: true };
    const r = computeReminders(new Date(2026, 11, 1, 10, 0), 60, { tasks: [], exceptions: [], routines: [], events: [qual] })
      .filter((x) => x.title === 'Qualificação');
    expect(r.map((x) => [new Date(x.fire_at).toLocaleDateString('pt-BR'), x.body])).toEqual([
      ['09/12/2026', 'faltam 30 dias · 08/01'], ['01/01/2027', 'faltam 7 dias · 08/01'], ['07/01/2027', 'falta 1 dia · amanhã'],
    ]);
  });
});

describe('resumo do dia', () => {
  const base: AgendaData = {
    tasks: [
      { id: 't1', list_id: null, title: 'Enviar relatório', due_date: '2026-12-10', due_time: null, done_at: null, repeat: null, remind_minutes: null },
      { id: 't2', list_id: null, title: 'Ler cap. 3', due_date: null, due_time: null, done_at: null, repeat: null, remind_minutes: null, status: 'doing' },
    ],
    exceptions: [], routines: [],
    events: [{ id: 'e', list_id: null, title: 'Reunião', date: '2026-12-10', time: '14:00', yearly: false, category: 'geral', subject: null, remind_minutes: null }],
  };
  const resumos = (now: Date, data: AgendaData) => computeReminders(now, 3, data).filter((r) => r.url === SUMMARY_URL);

  it('chega às 7h com o que tem no dia e o que está em andamento', () => {
    const [r] = resumos(new Date(2026, 11, 10, 6, 0), base);
    expect(new Date(r.fire_at).getHours()).toBe(7);
    expect(r.title).toBe('Hoje: 2 compromissos');
    expect(r.body).toBe('14:00 Reunião · Enviar relatório · 1 em andamento');
  });

  it('dia sem nada e sem tarefa em andamento não manda resumo', () => {
    expect(resumos(new Date(2026, 11, 11, 6, 0), { ...base, tasks: [], events: [] })).toEqual([]);
  });
});
