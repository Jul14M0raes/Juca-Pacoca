// Leituras e escritas do conector. Mesmas regras do app (db.ts), mas com o cliente da requisição
// em vez do cliente do navegador, e sem cache no aparelho.
import { movePatch, type Column } from '../board';
import { hhmm } from '../dates';
import { monthKey } from '../money';
import { computeReminders } from '../reminders';
import type { AgendaData, Bill, EventItem, Routine, Subscription, Task } from '../types';
import type { Db } from './client';

export function check<T>({ data, error }: { data: T; error: unknown }): T {
  if (error) throw error instanceof Error ? error : new Error((error as { message?: string }).message ?? 'Erro no Supabase');
  return data;
}

export const TASK = 'id, list_id, title, due_date, due_time, done_at, repeat, remind_minutes, status, checklist';
export const EVENT = 'id, list_id, title, date, end_date, time, yearly, category, subject, remind_minutes, deadline';
const ROUTINE = 'id, list_id, title, weekdays, time, start_date, end_kind, end_date, session_count, remind_minutes';
export const BILL = 'id, name, due_day, amount, remind_days, active, created_at';
export const SUB = 'id, name, amount, yearly, start_date, active, remind_days';

const num = <T extends { amount: unknown }>(r: T) => ({ ...r, amount: r.amount === null ? null : Number(r.amount) });

export async function loadAgenda(db: Db): Promise<AgendaData> {
  const [tasks, events, routines, exceptions, bills, subscriptions, payments] = await Promise.all([
    db.from('tasks').select(TASK).is('done_at', null),
    db.from('events').select(EVENT),
    db.from('routines').select(ROUTINE),
    db.from('routine_exceptions').select('routine_id, original_date, new_date'),
    db.from('bills').select(BILL).order('due_day'),
    db.from('subscriptions').select(SUB).order('name'),
    db.from('bill_payments').select('bill_id, month, amount'),
  ]).then((rs) => rs.map((r) => check<unknown[] | null>(r) ?? []));
  return {
    tasks: (tasks as Task[]).map((t) => ({ ...t, due_time: hhmm(t.due_time) })),
    events: (events as EventItem[]).map((e) => ({ ...e, time: hhmm(e.time) })),
    routines: (routines as Routine[]).map((r) => ({ ...r, time: hhmm(r.time) })),
    exceptions: exceptions as AgendaData['exceptions'],
    bills: (bills as Bill[]).map(num) as Bill[],
    subscriptions: (subscriptions as Subscription[]).map(num) as Subscription[],
    payments: (payments as { bill_id: string; month: string; amount: unknown }[]).map(num) as AgendaData['payments'],
  };
}

// No app, os avisos são refeitos no aparelho depois de cada gravação com data (syncReminders).
// Aqui é a mesma conta, feita no servidor logo depois da escrita.
export async function syncReminders(db: Db, now = new Date()): Promise<void> {
  const drafts = computeReminders(now, 60, await loadAgenda(db));
  check(await db.from('reminders').delete().is('sent_at', null).gt('fire_at', now.toISOString()));
  if (drafts.length) check(await db.from('reminders').insert(drafts));
}

// Soma ou tira do "hoje tenho" direto no banco. Sem saldo informado, não faz nada (igual ao app).
export async function adjustBalance(db: Db, delta: number): Promise<void> {
  const d = Math.round(delta * 100) / 100;
  if (d) check(await db.rpc('adjust_balance', { delta: d }));
}

export async function moveTask(db: Db, id: string, to: Column, today: string): Promise<Task> {
  const t = check(await db.from('tasks').select(TASK).eq('id', id).maybeSingle()) as Task | null;
  if (!t) throw new Error('Tarefa não encontrada.');
  const saved = check(await db.from('tasks').update(movePatch(t, to, today)).eq('id', id).select(TASK).single()) as Task;
  await syncReminders(db);
  return saved;
}

// "Paguei": vale para o mês da data; pagar de novo o mesmo mês só troca o valor (o saldo muda a diferença).
export async function payBill(db: Db, billId: string, date: string, amount: number | null): Promise<void> {
  const month = monthKey(date);
  const prev = check(await db.from('bill_payments').select('amount').eq('bill_id', billId).eq('month', month).maybeSingle()) as { amount: unknown } | null;
  check(await db.from('bill_payments').upsert({ bill_id: billId, month, amount }, { onConflict: 'bill_id,month' }));
  await adjustBalance(db, Number(prev?.amount ?? 0) - (amount ?? 0));
  await syncReminders(db);
}
