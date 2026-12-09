import { describe, expect, it } from 'vitest';
import { billDueDate, isPaid, monthKey, parseBRL, subscriptionOccursOn } from './money';
import type { Bill, BillPayment, Subscription } from './types';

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
