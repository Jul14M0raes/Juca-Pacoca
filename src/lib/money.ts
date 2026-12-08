import { daysInMonth, fromISO } from './dates';
import type { Bill, BillPayment, Subscription } from './types';

const pad = (n: number) => String(n).padStart(2, '0');

export const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

// Dia 31 (ou 29/30) em mês mais curto vira o último dia do mês.
function clampDay(y: number, m: number, day: number): string {
  return `${y}-${pad(m)}-${pad(Math.min(day, daysInMonth(y, m)))}`;
}

export function billDueDate(b: Bill, y: number, m: number): string {
  return clampDay(y, m, b.due_day);
}

export const monthKey = (date: string) => `${date.slice(0, 7)}-01`;

export function paymentOf(b: Bill, payments: BillPayment[], date: string): BillPayment | undefined {
  const key = monthKey(date);
  return payments.find((p) => p.bill_id === b.id && p.month === key);
}
export const isPaid = (b: Bill, payments: BillPayment[], date: string) => !!paymentOf(b, payments, date);

export function subscriptionOccursOn(s: Subscription, date: string): boolean {
  if (!s.active || date < s.start_date) return false;
  const a = fromISO(s.start_date);
  const d = fromISO(date);
  if (s.yearly && d.getMonth() !== a.getMonth()) return false;
  return date === clampDay(d.getFullYear(), d.getMonth() + 1, a.getDate());
}

export function monthlyCost(subs: Subscription[]): number {
  const total = subs.filter((s) => s.active).reduce((sum, s) => sum + (s.yearly ? s.amount / 12 : s.amount), 0);
  return Math.round(total * 100) / 100;
}

// Contas ativas do mês: quantas, quantas pagas, quanto falta pagar e quantas não pagas têm valor que varia.
export function billsSummary(bills: Bill[], payments: BillPayment[], y: number, m: number) {
  const date = `${y}-${pad(m)}-01`;
  const active = bills.filter((b) => b.active);
  const open = active.filter((b) => !isPaid(b, payments, date));
  return {
    count: active.length,
    paid: active.length - open.length,
    remaining: open.reduce((sum, b) => sum + (b.amount ?? 0), 0),
    unknown: open.filter((b) => b.amount === null).length,
  };
}

// "1.234,56", "R$ 89,9" ou "120" → número; vazio ou sem número → null.
export function parseBRL(text: string): number | null {
  let t = text.replace(/[^\d.,]/g, '');
  // Vírgula é decimal; sem vírgula, pontos em grupos de 3 ("1.500") são milhar.
  if (t.includes(',') || /^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '').replace(',', '.');
  const n = parseFloat(t);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
}

// Valor editável num campo de texto: 89.9 → "89,90".
export const amountText = (n: number | null | undefined) => (n == null ? '' : n.toFixed(2).replace('.', ','));

// Valor do "Paguei": o fixo da conta, ou perguntado quando varia. undefined = desistiu.
export function askAmount(b: Bill): number | null | undefined {
  if (b.amount !== null) return b.amount;
  const typed = prompt(`Quanto foi ${b.name}? (pode deixar em branco)`);
  return typed === null ? undefined : parseBRL(typed);
}
