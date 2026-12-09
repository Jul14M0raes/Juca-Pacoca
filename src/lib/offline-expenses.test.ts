import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { enqueueExpense, flushExpenses, pendingExpenses, type QueuedExpense } from './offline-expenses';

describe('gasto sem internet', () => {
  it('guarda no aparelho e envia depois, sem perder nem duplicar', async () => {
    await enqueueExpense({ date: '2026-12-10', description: 'uber', amount: 18.5, category: 'transporte', subscription_id: null });
    await enqueueExpense({ date: '2026-12-10', description: 'pão', amount: 7, category: 'mercado', subscription_id: null });
    expect((await pendingExpenses()).map((e) => e.description)).toEqual(['uber', 'pão']);

    const sent: string[] = [];
    let online = false;
    const send = async (e: QueuedExpense) => { if (!online) throw new Error('offline'); sent.push(e.id); };
    expect(await flushExpenses(send)).toBe(0);
    expect(await pendingExpenses()).toHaveLength(2);

    online = true;
    expect(await flushExpenses(send)).toBe(2);
    expect(new Set(sent).size).toBe(2);
    expect(await pendingExpenses()).toEqual([]);
  });
});
