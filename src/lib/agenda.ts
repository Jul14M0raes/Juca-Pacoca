import { addDaysISO, dayLabel, daysInMonth, toISO, weekdayOf } from './dates';
import { holidayOn } from './holidays';
import { billDueDate, brl, paymentOf, subscriptionOccursOn } from './money';
import { routineSessions } from './routine';
import type { AgendaData, AgendaItem, Bill, Day, EventItem, Task } from './types';

export function eventOccursOn(e: EventItem, date: string): boolean {
  if (e.date === date) return true;
  if (!e.yearly || date < e.date) return false;
  const [y, m, d] = date.split('-').map(Number);
  const md = e.date.slice(5);
  if (date.slice(5) === md) return true;
  // 29/02 em ano não bissexto é lembrado em 28/02.
  return md === '02-29' && m === 2 && d === 28 && daysInMonth(y, 2) === 28;
}

export function itemsOn(date: string, data: AgendaData): AgendaItem[] {
  const items: AgendaItem[] = [];
  for (const t of data.tasks) {
    if (!t.done_at && t.due_date === date) {
      items.push({ kind: 'task', id: t.id, title: t.title, time: t.due_time, list_id: t.list_id, subtitle: null, date });
    }
  }
  for (const e of data.events) {
    if (eventOccursOn(e, date)) {
      items.push({ kind: 'event', id: e.id, title: e.title, time: e.time, list_id: e.list_id, subtitle: e.subject, date });
    }
  }
  for (const r of data.routines) {
    for (const s of routineSessions(r, data.exceptions, date, date)) {
      const subtitle = s.total ? `rotina · sessão ${s.number} de ${s.total}` : 'rotina';
      items.push({ kind: 'routine', id: r.id, title: s.title, time: s.time, list_id: s.list_id, subtitle, date });
    }
  }
  for (const b of data.bills ?? []) {
    if (!b.active || billDueDate(b, +date.slice(0, 4), +date.slice(5, 7)) !== date) continue;
    items.push(billItem(b, date, data));
  }
  for (const s of data.subscriptions ?? []) {
    if (subscriptionOccursOn(s, date)) {
      items.push({ kind: 'subscription', id: s.id, title: s.name, time: null, list_id: null, subtitle: `${brl(s.amount)} · renovação`, date });
    }
  }
  // Com hora primeiro, em ordem de hora; sem hora no fim (sort é estável). Feriado abre o dia.
  items.sort((a, b) => (a.time ?? '99:99').localeCompare(b.time ?? '99:99'));
  const h = holidayOn(date);
  if (h) items.unshift({ kind: 'holiday', id: `feriado-${date}`, title: h.name, time: null, list_id: null, subtitle: h.optional ? 'ponto facultativo' : `feriado ${h.scope ?? 'nacional'}`, date });
  return items;
}

function billItem(b: Bill, date: string, data: AgendaData): AgendaItem {
  const paid = paymentOf(b, data.payments ?? [], date);
  const subtitle = paid ? `paga${paid.amount !== null ? ` · ${brl(paid.amount)}` : ''}` : b.amount !== null ? brl(b.amount) : 'valor varia';
  return { kind: 'bill', id: b.id, title: b.name, time: null, list_id: null, subtitle, date };
}

// Próximos dias do Início: assinatura só aparece na Agenda.
export function buildDays(today: string, n: number, data: AgendaData): Day[] {
  return Array.from({ length: n }, (_, i) => {
    const date = addDaysISO(today, i);
    return { date, label: dayLabel(date, today), items: itemsOn(date, data).filter((it) => it.kind !== 'subscription') };
  });
}

// Contas deste mês que já venceram e não foram pagas.
// ponytail: só o mês atual; meses anteriores esquecidos não voltam como atrasados.
export function overdueBills(today: string, data: AgendaData): AgendaItem[] {
  const y = +today.slice(0, 4), m = +today.slice(5, 7);
  return (data.bills ?? [])
    .filter((b) => {
      const due = billDueDate(b, y, m);
      // Cadastrada depois do vencimento deste mês: começa a contar no mês que vem.
      const created = b.created_at ? toISO(new Date(b.created_at)) : '';
      return b.active && due < today && created <= due && !paymentOf(b, data.payments ?? [], today);
    })
    .map((b) => billItem(b, billDueDate(b, y, m), data));
}

export function overdueTasks(today: string, tasks: Task[]): Task[] {
  return tasks
    .filter((t) => !t.done_at && t.due_date !== null && t.due_date < today)
    .sort((a, b) => a.due_date!.localeCompare(b.due_date!));
}

export function monthCells(year: number, month: number): { date: string; inMonth: boolean }[] {
  const first = toISO(new Date(year, month - 1, 1));
  const last = toISO(new Date(year, month - 1, daysInMonth(year, month)));
  let d = addDaysISO(first, -weekdayOf(first));
  const end = addDaysISO(last, 6 - weekdayOf(last));
  const cells: { date: string; inMonth: boolean }[] = [];
  for (; d <= end; d = addDaysISO(d, 1)) cells.push({ date: d, inMonth: d >= first && d <= last });
  return cells;
}
