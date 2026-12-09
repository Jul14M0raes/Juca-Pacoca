import { describe, expect, it } from 'vitest';
import { boardColumns, checklistProgress, listColor, movePatch, PALETTE } from './board';
import type { Task } from './types';

const task = (o: Partial<Task>): Task => ({ id: 't', list_id: 'l', title: 'x', due_date: null, due_time: null, done_at: null, repeat: null, remind_minutes: null, ...o });

describe('board', () => {
  it('separa em A fazer, Fazendo e Feito (concluídas mais recentes primeiro, até 15)', () => {
    const done = Array.from({ length: 17 }, (_, i) => task({ id: `d${i}`, done_at: new Date(2026, 11, 1 + i).toISOString() }));
    const cols = boardColumns([task({ id: 'a' }), task({ id: 'b', status: 'doing' }), ...done]);
    expect(cols.todo.map((t) => t.id)).toEqual(['a']);
    expect(cols.doing.map((t) => t.id)).toEqual(['b']);
    expect(cols.done.length).toBe(15);
    expect(cols.done[0].id).toBe('d16');
  });

  it('mover: Fazendo muda a etapa; Feito conclui; repetida pula a data e volta para A fazer; sair de Feito reabre', () => {
    expect(movePatch(task({}), 'doing', '2026-12-08')).toEqual({ status: 'doing', done_at: null });
    const p = movePatch(task({}), 'done', '2026-12-08');
    expect(p.status).toBe('todo');
    expect(typeof p.done_at).toBe('string');
    expect(movePatch(task({ repeat: { kind: 'daily' }, due_date: '2026-12-08' }), 'done', '2026-12-08'))
      .toEqual({ status: 'todo', due_date: '2026-12-09' });
    expect(movePatch(task({ done_at: '2026-12-01T10:00:00Z' }), 'todo', '2026-12-08')).toEqual({ status: 'todo', done_at: null });
  });

  it('repetida com checklist recomeça com os itens desmarcados; o progresso conta os feitos', () => {
    const t = task({ repeat: { kind: 'daily' }, due_date: '2026-12-08', checklist: [{ text: 'a', done: true }, { text: 'b', done: false }] });
    expect(movePatch(t, 'done', '2026-12-08').checklist).toEqual([{ text: 'a', done: false }, { text: 'b', done: false }]);
    expect(checklistProgress(t)).toBe('1/2');
    expect(checklistProgress(task({}))).toBeNull();
  });

  it('cor da lista: a escolhida, ou uma fixa pelo id', () => {
    expect(listColor({ id: 'x', name: 'A', color: 'salvia' })).toBe(PALETTE.salvia);
    expect(listColor({ id: 'abc', name: 'A' })).toBe(listColor({ id: 'abc', name: 'B', color: null }));
    expect(Object.values(PALETTE)).toContain(listColor({ id: 'qualquer', name: 'A' }));
  });
});
