// Projeção do dinheiro a partir do "hoje tenho": o que ainda sai e entra neste mês e no próximo.
// O que já aconteceu está dentro do saldo; por isso este mês só conta o que falta.
import { overdueBills } from './agenda';
import { addDaysISO, daysInMonth } from './dates';
import { billDueDate, paymentOf, subscriptionOccursOn } from './money';
import type { Bill, BillPayment, Income, IncomeReceipt, Subscription } from './types';

// expenses: só os gastos ligados a uma assinatura importam aqui (marcam a cobrança do mês como paga).
export type MoneyData = {
  bills: Bill[]; payments: BillPayment[]; subscriptions: Subscription[]; incomes: Income[]; receipts: IncomeReceipt[];
  expenses?: { subscription_id?: string | null; date: string }[];
};
export type Flow = { kind: 'income' | 'bill' | 'subscription'; id: string; name: string; date: string; amount: number | null; sign: 1 | -1; late?: boolean };
export type MonthProjection = { y: number; m: number; items: Flow[]; start: number; end: number; unknown: number };
export type Simulation = { off: string[]; monthly: number; once: number };

const pad = (n: number) => String(n).padStart(2, '0');
const round = (n: number) => Math.round(n * 100) / 100;
const ORDER = { income: 0, bill: 1, subscription: 2 };

// Dia em que a entrada cai no mês (mensal: o dia de "date", do início ao fim; avulsa: a própria data).
export function incomeDate(i: Income, y: number, m: number): string | null {
  const key = `${y}-${pad(m)}`;
  if (!i.monthly) return i.date.slice(0, 7) === key ? i.date : null;
  if (key < i.date.slice(0, 7) || (i.end_date && key > i.end_date.slice(0, 7))) return null;
  return `${key}-${pad(Math.min(+i.date.slice(8, 10), daysInMonth(y, m)))}`;
}
export const receiptOf = (i: Income, receipts: IncomeReceipt[], date: string) =>
  receipts.find((r) => r.income_id === i.id && r.month === `${date.slice(0, 7)}-01`);

function monthFlows(y: number, m: number, d: MoneyData, today: string | null): Flow[] {
  const first = `${y}-${pad(m)}-01`, last = `${y}-${pad(m)}-${pad(daysInMonth(y, m))}`;
  const out: Flow[] = [];
  for (const i of d.incomes) {
    const date = incomeDate(i, y, m);
    if (date && !(today && receiptOf(i, d.receipts, date))) out.push({ kind: 'income', id: i.id, name: i.name, date, amount: i.amount, sign: 1 });
  }
  if (today) {
    // Este mês: contas não pagas, inclusive as atrasadas de meses anteriores.
    const late = new Set(overdueBills(today, { tasks: [], events: [], routines: [], exceptions: [], bills: d.bills, payments: d.payments }).map((x) => `${x.id}:${x.date}`));
    for (const x of late) {
      const [id, date] = x.split(':');
      const b = d.bills.find((bb) => bb.id === id)!;
      out.push({ kind: 'bill', id, name: b.name, date, amount: b.amount, sign: -1, late: true });
    }
    for (const b of d.bills) {
      const due = billDueDate(b, y, m);
      if (b.active && due >= today && !paymentOf(b, d.payments, due)) out.push({ kind: 'bill', id: b.id, name: b.name, date: due, amount: b.amount, sign: -1 });
    }
  } else {
    for (const b of d.bills) if (b.active) out.push({ kind: 'bill', id: b.id, name: b.name, date: billDueDate(b, y, m), amount: b.amount, sign: -1 });
  }
  // Assinatura cobrada até hoje já saiu da conta; conta só as que ainda vêm.
  // Paga neste mês (gasto ligado a ela): também já saiu.
  const paidSubs = new Set((d.expenses ?? []).filter((e) => e.subscription_id && e.date.slice(0, 7) === first.slice(0, 7)).map((e) => e.subscription_id));
  for (let day = today ? addDaysISO(today, 1) : first; day <= last; day = addDaysISO(day, 1)) {
    for (const s of d.subscriptions) if (!paidSubs.has(s.id) && subscriptionOccursOn(s, day)) out.push({ kind: 'subscription', id: s.id, name: s.name, date: day, amount: s.amount, sign: -1 });
  }
  return out.sort((a, b) => (a.late === b.late ? 0 : a.late ? -1 : 1) || a.date.localeCompare(b.date) || ORDER[a.kind] - ORDER[b.kind]);
}

function finish(y: number, m: number, items: Flow[], start: number): MonthProjection {
  const sum = items.reduce((s, i) => s + (i.amount === null ? 0 : i.sign * i.amount), 0);
  return { y, m, items, start: round(start), end: round(start + sum), unknown: items.filter((i) => i.amount === null).length };
}

export function projectMonths(today: string, balance: number, d: MoneyData): [MonthProjection, MonthProjection] {
  const y = +today.slice(0, 4), m = +today.slice(5, 7);
  const ny = m === 12 ? y + 1 : y, nm = m === 12 ? 1 : m + 1;
  const now = finish(y, m, monthFlows(y, m, d, today), balance);
  return [now, finish(ny, nm, monthFlows(ny, nm, d, null), now.end)];
}

// "E se…?": cancelar assinaturas, assinar algo por mês e um gasto único neste mês. Não mexe nos dados reais.
export function simulate(today: string, balance: number, d: MoneyData, s: Simulation): [MonthProjection, MonthProjection] {
  const extra = (label: string, amount: number, date: string): Flow => ({ kind: 'subscription', id: `sim-${label}`, name: label, date, amount, sign: -1 });
  const base = { ...d, subscriptions: d.subscriptions.filter((x) => !s.off.includes(x.id)) };
  const [now, next] = projectMonths(today, balance, base);
  const add = (p: MonthProjection, flows: Flow[], start: number) => finish(p.y, p.m, [...p.items, ...flows], start);
  const nowSim = add(now, [...(s.monthly ? [extra('Nova assinatura', s.monthly, today)] : []), ...(s.once ? [extra('Gasto único', s.once, today)] : [])], balance);
  const nextSim = add(next, s.monthly ? [extra('Nova assinatura', s.monthly, `${next.y}-${pad(next.m)}-01`)] : [], nowSim.end);
  return [nowSim, nextSim];
}

// Gasto cujo nome contém o nome de uma assinatura ativa ("netflix dezembro" → Netflix).
const normName = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
export function matchSubscription(description: string, subs: Subscription[]): string | null {
  const text = normName(description);
  return subs.find((s) => s.active && normName(s.name) && text.includes(normName(s.name)))?.id ?? null;
}
