import { get, update } from 'idb-keyval';
import type { Expense } from './types';

// Gasto feito sem internet fica no IndexedDB e sobe depois. O id nasce aqui,
// então reenviar o mesmo gasto não duplica (o envio ignora id repetido).
export type QueuedExpense = Expense;
const KEY = 'expenses';

export async function pendingExpenses(): Promise<QueuedExpense[]> {
  return (await get<QueuedExpense[]>(KEY)) ?? [];
}

export async function enqueueExpense(e: Omit<Expense, 'id'>): Promise<QueuedExpense> {
  const q: QueuedExpense = { id: crypto.randomUUID(), ...e };
  await update<QueuedExpense[]>(KEY, (list) => [...(list ?? []), q]);
  return q;
}

export async function flushExpenses(send: (e: QueuedExpense) => Promise<void>): Promise<number> {
  let sent = 0;
  for (const e of await pendingExpenses()) {
    try { await send(e); } catch { break; }
    await update<QueuedExpense[]>(KEY, (list) => (list ?? []).filter((p) => p.id !== e.id));
    sent++;
  }
  return sent;
}
