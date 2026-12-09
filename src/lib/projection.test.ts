import { describe, expect, it } from 'vitest';
import { matchSubscription, projectMonths, simulate } from './projection';
import type { Bill, Income, Subscription } from './types';

const bill = (o: Partial<Bill>): Bill => ({ id: 'b', name: 'Conta', due_day: 1, amount: null, remind_days: null, active: true, created_at: '2026-12-01T12:00:00Z', ...o });
const sub = (o: Partial<Subscription>): Subscription => ({ id: 's', name: 'Assinatura', amount: 0, yearly: false, start_date: '2026-01-01', active: true, remind_days: null, ...o });

const money = {
  bills: [
    bill({ id: 'luz', name: 'Luz', due_day: 20, amount: 150 }),
    bill({ id: 'agua', name: 'Água', due_day: 5, amount: 80 }),
    bill({ id: 'gas', name: 'Gás', due_day: 8, amount: 60 }),
  ],
  payments: [{ bill_id: 'agua', month: '2026-12-01', amount: 80 }],
  subscriptions: [
    sub({ id: 'net', name: 'Netflix', amount: 39.9, start_date: '2026-01-14' }),
    sub({ id: 'spo', name: 'Spotify', amount: 21.9, start_date: '2026-01-05' }),
  ],
  incomes: [
    { id: 'bolsa', name: 'Bolsa', amount: 2100, monthly: true, date: '2026-03-05', end_date: null },
    { id: 'freela', name: 'Freela', amount: 400, monthly: false, date: '2026-12-22', end_date: null },
  ] as Income[],
  receipts: [{ income_id: 'bolsa', month: '2026-12-01', amount: 2100 }],
};

describe('projeção do dinheiro', () => {
  const [dez, jan] = projectMonths('2026-12-10', 1230, money);

  it('este mês: só o que ainda vai sair ou entrar, em ordem de data; atrasada primeiro', () => {
    expect(dez.items.map((i) => [i.name, i.date, i.sign * (i.amount ?? 0)])).toEqual([
      ['Gás', '2026-12-08', -60], ['Netflix', '2026-12-14', -39.9], ['Luz', '2026-12-20', -150], ['Freela', '2026-12-22', 400],
    ]);
    expect(dez.items[0].late).toBe(true);
    expect(dez.start).toBe(1230);
    expect(dez.end).toBe(1380.1);
  });

  it('mês que vem: começa do fim deste e conta tudo do mês', () => {
    expect(jan.start).toBe(1380.1);
    expect(jan.items.map((i) => i.name)).toEqual(['Bolsa', 'Água', 'Spotify', 'Gás', 'Netflix', 'Luz']);
    expect(jan.end).toBe(3128.3);
  });

  it('conta com valor que varia fica fora da soma e é contada à parte', () => {
    const [d] = projectMonths('2026-12-10', 100, { ...money, bills: [bill({ id: 'x', due_day: 28, amount: null })], subscriptions: [], incomes: [] });
    expect(d.end).toBe(100);
    expect(d.unknown).toBe(1);
  });

  it('simulação: cancelar assinatura, assinar algo novo e um gasto único, sem mexer no real', () => {
    const real = projectMonths('2026-12-10', 1230, money);
    const sim = simulate('2026-12-10', 1230, money, { off: ['net'], monthly: 50, once: 300 });
    expect(real[1].end).toBe(3128.3); // o real continua igual
    // dez: +39,90 (sem Netflix) −50 −300 ; jan: +39,90 −50
    expect(sim[0].end).toBe(1070);
    expect(sim[1].end).toBe(2808.1);
  });

  it('assinatura já paga no mês (gasto ligado a ela) não é descontada de novo', () => {
    const pago = { ...money, expenses: [{ subscription_id: 'net', date: '2026-12-09' }] };
    const [d, j] = projectMonths('2026-12-10', 1230, pago);
    expect(d.items.map((i) => i.name)).not.toContain('Netflix');
    expect(d.end).toBe(1420);
    expect(j.items.map((i) => i.name)).toContain('Netflix'); // o mês que vem continua cobrando
  });

  it('gasto com o nome da assinatura é ligado a ela sozinho', () => {
    expect(matchSubscription('netflix dezembro', money.subscriptions)).toBe('net');
    expect(matchSubscription('mercado', money.subscriptions)).toBeNull();
  });
});

