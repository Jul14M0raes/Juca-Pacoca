import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Opportunity } from './types';

// Banco falso: cada from(tabela) devolve uma corrente que anota os métodos chamados e responde { id: 'novo' }.
const calls: { table: string; ops: [string, unknown[]][] }[] = [];
vi.mock('./supabase', () => ({
  supabase: {
    from(table: string) {
      const entry = { table, ops: [] as [string, unknown[]][] };
      calls.push(entry);
      const chain: Record<string, unknown> = new Proxy({}, {
        get: (_t, k) => k === 'then'
          ? (ok: (v: unknown) => void) => ok({ data: { id: 'novo' }, error: null })
          : (...args: unknown[]) => { entry.ops.push([String(k), args]); return chain; },
      });
      return chain;
    },
  },
}));

const { markInterest } = await import('./db');

const o: Opportunity = {
  id: 'op1', list_id: 'l', title: 'Edital', kind: 'edital', org: null, region: 'ro', url: 'https://ex.org/e',
  deadline: '2027-01-30', value: null, requirements: ['Projeto'], why: '', status: 'nova', discard_reason: null,
  checked_on: '2026-12-13', task_id: null, created_at: '2026-12-13T00:00:00Z',
};
// Só o que a ação grava; a refeitura dos avisos em segundo plano lê outras tabelas.
const writes = () => calls.filter((c) => c.ops.some(([m]) => m === 'upsert' || m === 'update' || m === 'insert'));

describe('markInterest', () => {
  beforeEach(() => { calls.length = 0; });

  it('com tarefa já criada, não grava de novo', async () => {
    await markInterest({ ...o, task_id: 'x' }, '2026-12-13');
    expect(calls).toEqual([]);
  });

  it('cria a tarefa e marca a oportunidade com interesse', async () => {
    await markInterest(o, '2026-12-13');
    const w = writes();
    expect(w.map((c) => c.table)).toEqual(['tasks', 'opportunities']);
    expect(w[0].ops[0][1][0]).toMatchObject({ title: 'Inscrever: Edital', due_date: '2027-01-30' });
    expect(w[1].ops.find(([m]) => m === 'update')![1][0]).toEqual({ status: 'interesse', task_id: 'novo' });
    expect(w[1].ops).toContainEqual(['eq', ['id', 'op1']]);
  });
});
