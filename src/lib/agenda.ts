import { addDaysISO, dayLabel, daysInMonth, fromISO, toISO, weekdayOf } from './dates';
import { holidayOn } from './holidays';
import { billDueDate, brl, paymentOf, subscriptionOccursOn } from './money';
import { routineSessions } from './routine';
import type { AgendaData, AgendaItem, Bill, Day, EventItem, Task } from './types';

// Em que dia do evento cai a data (0 = primeiro dia) e quantos dias ele tem; null = não cai.
export function eventDay(e: EventItem, date: string): { index: number; length: number } | null {
  const length = e.end_date && e.end_date > e.date ? Math.round((fromISO(e.end_date).getTime() - fromISO(e.date).getTime()) / 86_400_000) + 1 : 1;
  for (let k = 0; k < Math.min(length, 366); k++) {
    if (startsOn(e, addDaysISO(date, -k))) return { index: k, length };
  }
  return null;
}
export const eventOccursOn = (e: EventItem, date: string) => eventDay(e, date) !== null;

// O evento começa nesta data (anual: todo ano no mesmo dia e mês).
export function startsOn(e: EventItem, date: string): boolean {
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
    const d = eventDay(e, date);
    if (!d) continue;
    const span = d.length > 1 ? `dia ${d.index + 1} de ${d.length}` : null;
    items.push({ kind: 'event', id: e.id, title: e.title, time: d.index === 0 ? e.time : null, list_id: e.list_id,
      subtitle: [e.subject, span].filter(Boolean).join(' · ') || null, date });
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

// Contas vencidas e não pagas, do mês do cadastro (ou de até 12 meses atrás) até hoje. Mais antiga primeiro.
export function overdueBills(today: string, data: AgendaData): AgendaItem[] {
  const out: AgendaItem[] = [];
  for (const b of data.bills ?? []) {
    if (!b.active) continue;
    // Cadastrada depois do vencimento de um mês: só começa a contar no mês seguinte.
    const created = b.created_at ? toISO(new Date(b.created_at)) : '';
    for (let k = 11; k >= 0; k--) {
      const ref = new Date(+today.slice(0, 4), +today.slice(5, 7) - 1 - k, 1);
      const due = billDueDate(b, ref.getFullYear(), ref.getMonth() + 1);
      if (due < today && created <= due && !paymentOf(b, data.payments ?? [], due)) out.push(billItem(b, due, data));
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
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

// Próximos prazos (eventos marcados como prazo), do mais perto ao mais longe, com quantos dias faltam.
export type Deadline = { id: string; title: string; date: string; days: number; list_id: string | null };
export function upcomingDeadlines(today: string, data: AgendaData, maxDays = 366): Deadline[] {
  const out: Deadline[] = [];
  for (const e of data.events) {
    if (!e.deadline) continue;
    for (let k = 0; k <= maxDays; k++) {
      const d = addDaysISO(today, k);
      if (startsOn(e, d)) { out.push({ id: e.id, title: e.title, date: d, days: k, list_id: e.list_id }); break; }
    }
  }
  return out.sort((a, b) => a.days - b.days);
}
