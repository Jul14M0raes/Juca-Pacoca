import { nextDueDate } from './recurrence';
import type { List, Task } from './types';

// Quadro kanban de um projeto: A fazer · Fazendo · Feito. "Feito" é done_at; as outras duas, status.
export type Column = 'todo' | 'doing' | 'done';
export const COLUMNS: { id: Column; label: string }[] = [
  { id: 'todo', label: 'A fazer' }, { id: 'doing', label: 'Fazendo' }, { id: 'done', label: 'Feito' },
];
const DONE_SHOWN = 15;

export function boardColumns(tasks: Task[]): Record<Column, Task[]> {
  const open = tasks.filter((t) => !t.done_at);
  return {
    todo: open.filter((t) => t.status !== 'doing'),
    doing: open.filter((t) => t.status === 'doing'),
    done: tasks.filter((t) => t.done_at).sort((a, b) => b.done_at!.localeCompare(a.done_at!)).slice(0, DONE_SHOWN),
  };
}

// O que gravar ao levar a tarefa para outra coluna.
export function movePatch(t: Task, to: Column, today: string): Partial<Task> {
  if (to !== 'done') return { status: to, done_at: null };
  // Repetida não termina: pula para a próxima data e recomeça em A fazer.
  if (t.repeat && t.due_date) {
    const checklist = t.checklist?.length ? t.checklist.map((i) => ({ ...i, done: false })) : undefined;
    return { status: 'todo', due_date: nextDueDate(t.repeat, t.due_date, today), ...(checklist && { checklist }) };
  }
  return { status: 'todo', done_at: new Date().toISOString() };
}

// "2/5" para o cartão; null sem checklist.
export function checklistProgress(t: Task): string | null {
  const c = t.checklist ?? [];
  return c.length ? `${c.filter((i) => i.done).length}/${c.length}` : null;
}

// Paleta das listas: tons terrosos e dessaturados, legíveis no fundo escuro. O aqua fica só para o destaque.
export const PALETTE = {
  argila: '#e0a387', ocre: '#d9bc72', salvia: '#a7c49a', ceu: '#8fb4e3',
  lavanda: '#b7a8e0', rosa: '#e3a3b8', areia: '#c9b79c', grafite: '#a4adb3',
} as const;
export type ColorName = keyof typeof PALETTE;
export const COLOR_LABELS: Record<ColorName, string> = {
  argila: 'Argila', ocre: 'Ocre', salvia: 'Sálvia', ceu: 'Céu', lavanda: 'Lavanda', rosa: 'Rosa', areia: 'Areia', grafite: 'Grafite',
};

// Sem cor escolhida, cada lista ganha sempre a mesma, tirada do id.
export function listColor(l: List): string {
  if (l.color && l.color in PALETTE) return PALETTE[l.color as ColorName];
  const names = Object.keys(PALETTE) as ColorName[];
  let h = 0;
  for (const ch of l.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PALETTE[names[h % names.length]];
}
