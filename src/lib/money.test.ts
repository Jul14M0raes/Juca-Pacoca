import { describe, expect, it } from 'vitest';
import { billDueDate, billsSummary, incomeInMonth, isPaid, monthBalance, monthKey, monthlyCost, parseBRL, subscriptionOccursOn } from './money';
import type { Bill, BillPayment, Income, Subscription } from './types';

const bill = (o: Partial<Bill>): Bill => ({ id: 'b', name: 'Luz', due_day: 10, amount: null, remind_days: 2, active: true, ...o });
const sub = (o: Partial<Subscription>): Subscription => ({ id: 's', name: 'Spotify', amount: 21.9, yearly: false, start_date: '2026-01-31', active: true, remind_days: 1, ...o });

describe('money', () => {
  it('vencimento no dia 31 cai no último dia de meses curtos', () => {
    expect(billDueDate(bill({ due_day: 31 }), 2027, 2)).toBe('2027-02-28');
    expect(billDueDate(bill({ due_day: 31 }), 2026, 12)).toBe('2026-12-31');
  });

  it('pagamento vale para o mês da data', () => {
    const p: BillPayment[] = [{ bill_id: 'b', month: monthKey('2026-12-10'), amount: 120 }];
    expect(p[0].month).toBe('2026-12-01');
    expect(isPaid(bill({}), p, '2026-12-28')).toBe(true);
    expect(isPaid(bill({}), p, '2027-01-10')).toBe(false);
  });

  it('assinatura mensal cobra no dia da âncora, ajustado ao fim do mês, e nunca antes dela', () => {
    expect(subscriptionOccursOn(sub({}), '2026-02-28')).toBe(true);
    expect(subscriptionOccursOn(sub({}), '2026-03-31')).toBe(true);
    expect(subscriptionOccursOn(sub({}), '2026-03-30')).toBe(false);
    expect(subscriptionOccursOn(sub({}), '2025-12-31')).toBe(false);
    expect(subscriptionOccursOn(sub({ active: false }), '2026-03-31')).toBe(false);
  });

  it('assinatura anual cobra só no mesmo dia e mês', () => {
    const s = sub({ yearly: true, start_date: '2026-05-15' });
    expect(subscriptionOccursOn(s, '2027-05-15')).toBe(true);
    expect(subscriptionOccursOn(s, '2026-06-15')).toBe(false);
  });

  it('custo por mês soma mensais e anuais/12, só das ativas', () => {
    expect(monthlyCost([sub({ amount: 20 }), sub({ amount: 120, yearly: true }), sub({ amount: 50, active: false })])).toBe(30);
  });

  it('resumo do mês: total, pagas e quanto falta (valor que varia usa o que foi pago)', () => {
    const bills = [bill({ id: 'a', amount: 100 }), bill({ id: 'b', amount: null }), bill({ id: 'c', amount: 50 }), bill({ id: 'd', amount: 70, active: false })];
    const pays: BillPayment[] = [{ bill_id: 'b', month: '2026-12-01', amount: 80 }, { bill_id: 'a', month: '2026-11-01', amount: 100 }];
    expect(billsSummary(bills, pays, 2026, 12)).toEqual({ count: 3, paid: 1, remaining: 150, unknown: 0 });
    expect(billsSummary([bill({ amount: null })], [], 2026, 12)).toEqual({ count: 1, paid: 0, remaining: 0, unknown: 1 });
  });

  it('lê valor digitado no jeito brasileiro', () => {
    expect(parseBRL('1.234,56')).toBe(1234.56);
    expect(parseBRL('R$ 89,9')).toBe(89.9);
    expect(parseBRL('120')).toBe(120);
    expect(parseBRL('1.500')).toBe(1500);
    expect(parseBRL('2.350.000')).toBe(2350000);
    expect(parseBRL('89.90')).toBe(89.9);
    expect(parseBRL('abc')).toBeNull();
    expect(parseBRL('')).toBeNull();
  });
});

describe('entradas e saldo do mês', () => {
  const bolsa: Income = { id: 'b', name: 'Bolsa CAPES', amount: 2100, monthly: true, date: '2026-03-05', end_date: '2028-02-29' };
  const freela: Income = { id: 'f', name: 'Freela', amount: 400, monthly: false, date: '2026-12-15', end_date: null };

  it('entrada mensal vale do mês de início até o mês do fim; a única, só no mês dela', () => {
    expect(incomeInMonth(bolsa, 2026, 2)).toBe(0);
    expect(incomeInMonth(bolsa, 2026, 12)).toBe(2100);
    expect(incomeInMonth(bolsa, 2028, 2)).toBe(2100);
    expect(incomeInMonth(bolsa, 2028, 3)).toBe(0);
    expect(incomeInMonth(freela, 2026, 12)).toBe(400);
    expect(incomeInMonth(freela, 2027, 1)).toBe(0);
  });

  it('saldo: entradas menos contas (o valor pago, se pagou) e assinaturas cobradas no mês', () => {
    const luz: Bill = { id: 'luz', name: 'Luz', due_day: 5, amount: 150, remind_days: null, active: true };
    const agua: Bill = { id: 'agua', name: 'Água', due_day: 10, amount: null, remind_days: null, active: true };
    const net: Subscription = { id: 'n', name: 'Netflix', amount: 40, yearly: false, start_date: '2026-01-14', active: true, remind_days: null };
    const anual: Subscription = { id: 'a', name: 'Anual', amount: 120, yearly: true, start_date: '2026-06-01', active: true, remind_days: null };
    const b = monthBalance([bolsa, freela], [luz, agua], [{ bill_id: 'luz', month: '2026-12-01', amount: 162.5 }], [net, anual], 2026, 12);
    expect(b).toEqual({ income: 2500, out: 202.5, left: 2297.5, unknown: 1 });
  });
});
