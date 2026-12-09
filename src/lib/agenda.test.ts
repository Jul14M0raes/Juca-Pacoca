import { describe, expect, it } from 'vitest';
import { buildDays, eventOccursOn, itemsOn, monthCells, overdueBills, overdueTasks, upcomingDeadlines } from './agenda';
import { todayISO } from './dates';
import type { Bill, EventItem, Routine, Subscription, Task } from './types';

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

  it('contas e assinaturas: no dia certo, paga ou não; o Início não mostra assinatura', () => {
    const luz: Bill = { id: 'luz', name: 'Luz', due_day: 9, amount: null, remind_days: 2, active: true };
    const net: Subscription = { id: 'net', name: 'Netflix', amount: 39.9, yearly: false, start_date: '2026-01-09', active: true, remind_days: null };
    const data = { tasks: [], events: [], routines: [], exceptions: [], bills: [luz], subscriptions: [net], payments: [] };
    const items = itemsOn('2026-12-09', data);
    expect(items.map((i) => [i.kind, i.subtitle])).toEqual([['bill', 'valor varia'], ['subscription', 'R$ 39,90 · renovação']]);
    const paid = itemsOn('2026-12-09', { ...data, payments: [{ bill_id: 'luz', month: '2026-12-01', amount: 120 }] });
    expect(paid[0].subtitle).toBe('paga · R$ 120,00');
    expect(buildDays('2026-12-09', 1, data)[0].items.map((i) => i.kind)).toEqual(['bill']);
  });

  it('conta do mês vencida e não paga fica atrasada', () => {
    const luz: Bill = { id: 'luz', name: 'Luz', due_day: 5, amount: 100, remind_days: null, active: true, created_at: new Date(2026, 11, 1).toISOString() };
    const data = { tasks: [], events: [], routines: [], exceptions: [], bills: [luz], payments: [] };
    expect(overdueBills('2026-12-08', data).map((i) => [i.id, i.date])).toEqual([['luz', '2026-12-05']]);
    expect(overdueBills('2026-12-04', data)).toEqual([]);
    // Cadastrada no dia 8 com vencimento no dia 5: este mês já passou, não está atrasada.
    expect(overdueBills('2026-12-08', { ...data, bills: [{ ...luz, created_at: new Date(2026, 11, 8, 10).toISOString() }] })).toEqual([]);
    expect(overdueBills('2026-12-08', { ...data, payments: [{ bill_id: 'luz', month: '2026-12-01', amount: 100 }] })).toEqual([]);
  });

  it('conta não paga de meses anteriores continua atrasada até ser paga', () => {
    const luz: Bill = { id: 'luz', name: 'Luz', due_day: 5, amount: 100, remind_days: null, active: true, created_at: new Date(2026, 8, 1).toISOString() };
    const data = { tasks: [], events: [], routines: [], exceptions: [], bills: [luz], payments: [
      { bill_id: 'luz', month: '2026-09-01', amount: 100 }, { bill_id: 'luz', month: '2026-11-01', amount: 100 },
    ] };
    // Setembro e novembro pagos; outubro e dezembro não. Mais antiga primeiro.
    expect(overdueBills('2026-12-08', data).map((i) => i.date)).toEqual(['2026-10-05', '2026-12-05']);
    // Conta desativada não cobra nada.
    expect(overdueBills('2026-12-08', { ...data, bills: [{ ...luz, active: false }] })).toEqual([]);
    // Sem data de cadastro: olha no máximo 12 meses para trás.
    expect(overdueBills('2026-12-08', { ...data, bills: [{ ...luz, created_at: undefined }], payments: [] })).toHaveLength(12);
  });

  it('feriado nacional aparece primeiro no dia, inclusive no Início', () => {
    const empty = { tasks: [task({ id: 'x', due_date: '2027-04-21', due_time: '08:00' })], events: [], routines: [], exceptions: [] };
    expect(itemsOn('2027-04-21', empty).map((i) => [i.kind, i.title, i.subtitle])).toEqual([
      ['holiday', 'Tiradentes', 'feriado nacional'], ['task', 'x', null],
    ]);
    expect(itemsOn('2027-02-09', empty)[0].subtitle).toBe('ponto facultativo');
    expect(buildDays('2027-04-21', 1, empty)[0].items[0].kind).toBe('holiday');
  });

  it('evento de vários dias: aparece em todos, com "dia X de N" e hora só no primeiro', () => {
    const cong = { ...niver, id: 'c', title: 'Congresso', date: '2026-12-10', end_date: '2026-12-12', yearly: false, time: '08:00', category: 'geral' } as EventItem;
    const data = { tasks: [], events: [cong], routines: [], exceptions: [] };
    expect(eventOccursOn(cong, '2026-12-11')).toBe(true);
    expect(eventOccursOn(cong, '2026-12-13')).toBe(false);
    expect(itemsOn('2026-12-10', data)[0]).toMatchObject({ time: '08:00', subtitle: 'dia 1 de 3' });
    expect(itemsOn('2026-12-12', data)[0]).toMatchObject({ time: null, subtitle: 'dia 3 de 3' });
    // Anual que atravessa o ano novo.
    const ferias = { ...cong, date: '2026-12-30', end_date: '2027-01-02', yearly: true, time: null };
    expect(eventOccursOn(ferias, '2028-01-01')).toBe(true);
    expect(eventOccursOn(ferias, '2028-01-03')).toBe(false);
  });
});

describe('prazos', () => {
  const qual = { id: 'q', list_id: null, title: 'Qualificação', date: '2027-01-08', time: null, yearly: false, category: 'escola', subject: null, remind_minutes: null, deadline: true } as EventItem;
  it('mostra os próximos prazos com quantos dias faltam, o mais perto primeiro', () => {
    const artigo = { ...qual, id: 'a', title: 'Artigo', date: '2026-12-20' };
    const passado = { ...qual, id: 'p', title: 'Velho', date: '2026-11-01' };
    const comum = { ...qual, id: 'c', title: 'Comum', deadline: false };
    const data = { tasks: [], events: [qual, artigo, passado, comum], routines: [], exceptions: [] };
    expect(upcomingDeadlines('2026-12-09', data).map((d) => [d.title, d.date, d.days])).toEqual([
      ['Artigo', '2026-12-20', 11], ['Qualificação', '2027-01-08', 30],
    ]);
  });
  it('prazo de hoje ainda aparece, com 0 dias', () => {
    const data = { tasks: [], events: [qual], routines: [], exceptions: [] };
    expect(upcomingDeadlines('2027-01-08', data)[0].days).toBe(0);
  });
});
