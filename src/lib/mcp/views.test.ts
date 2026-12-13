import { describe, expect, it } from 'vitest';
import type { AgendaData } from '../types';
import { agendaView, moneyView } from './views';

const empty: AgendaData = { tasks: [], events: [], routines: [], exceptions: [], bills: [], subscriptions: [], payments: [] };

describe('agendaView', () => {
  const data: AgendaData = {
    ...empty,
    tasks: [
      { id: 't1', list_id: null, title: 'Entregar fichamento', due_date: '2026-12-14', due_time: '10:00', done_at: null, repeat: null, remind_minutes: null },
      { id: 't2', list_id: null, title: 'Atrasada', due_date: '2026-12-10', due_time: null, done_at: null, repeat: null, remind_minutes: null },
    ],
    events: [{ id: 'e1', list_id: null, title: 'Vestibular', date: '2026-12-20', time: null, yearly: false, category: 'escola', subject: null, remind_minutes: null, deadline: true }],
  };

  it('mostra os dias pedidos, com rótulo e itens', () => {
    const v = agendaView(data, '2026-12-13', 3, '2026-12-13');
    expect(v.dias.map((d) => d.rotulo)).toEqual(['Hoje', 'Amanhã', 'Terça']);
    expect(v.dias[1].itens).toEqual([{ tipo: 'tarefa', id: 't1', titulo: 'Entregar fichamento', hora: '10:00', detalhe: null, lista_id: null }]);
  });

  it('começando hoje, traz atrasadas e prazos', () => {
    const v = agendaView(data, '2026-12-13', 1, '2026-12-13');
    expect('atrasadas' in v && v.atrasadas.map((t) => t.id)).toEqual(['t2']);
    expect('prazos' in v && v.prazos).toEqual([{ id: 'e1', titulo: 'Vestibular', data: '2026-12-20', faltam_dias: 7 }]);
  });

  it('no futuro, só os dias', () => {
    expect(Object.keys(agendaView(data, '2026-12-20', 1, '2026-12-13'))).toEqual(['dias']);
  });
});

describe('moneyView', () => {
  const d = {
    bills: [{ id: 'b1', name: 'Internet', due_day: 10, amount: 100, remind_days: null, active: true, created_at: '2026-12-01T00:00:00Z' }],
    payments: [{ bill_id: 'b1', month: '2026-12-01', amount: 100 }], subscriptions: [], incomes: [], receipts: [],
  };
  it('marca a conta paga do mês e projeta a partir do saldo', () => {
    const v = moneyView('2026-12-13', { amount: 500, updated_at: '2026-12-13T12:00:00Z' }, d, [{ id: 'x', date: '2026-12-02', description: 'uber', amount: 18.5, category: 'transporte' }], []);
    expect(v.contas_do_mes).toEqual([{ id: 'b1', nome: 'Internet', vence: '2026-12-10', valor: 100, paga: true, valor_pago: 100 }]);
    expect(v.gastos_do_mes).toEqual({ total: 18.5, por_categoria: [{ categoria: 'Transporte', total: 18.5 }] });
    expect(v.projecao?.[0].comeca_com).toBe(500);
    expect(v.projecao?.[1].termina_com).toBe(400); // janeiro: internet de novo
  });
  it('sem saldo informado, não projeta e avisa', () => {
    const v = moneyView('2026-12-13', null, d, [], []);
    expect(v.projecao).toBeNull();
    expect(v.aviso).toBeTruthy();
  });
});
