import type { QueuedCapture } from './capture';
import { hhmm } from './dates';
import { nextDueDate } from './recurrence';
import { computeReminders } from './reminders';
import type { Account, AgendaData, EventItem, InboxItem, LinkItem, List, Note, Routine, RoutineException, Task } from './types';
import { supabase } from './supabase';

// Funções finas de leitura e escrita no Supabase. Lógica de datas fica em agenda/routine/recurrence.

function check<T>({ data, error }: { data: T; error: unknown }): T {
  if (error) throw error;
  return data;
}

export async function sendCapture(c: QueuedCapture): Promise<void> {
  check(await supabase.from('inbox').upsert(c, { onConflict: 'client_id', ignoreDuplicates: true }));
}

export async function countInbox(): Promise<number> {
  const { count, error } = await supabase.from('inbox').select('id', { count: 'exact', head: true });
  if (error) throw error;
  return count ?? 0;
}

// upsert devolve a linha gravada (com id gerado quando é nova).
async function save<T>(table: string, row: Partial<T>): Promise<T> {
  return check(await supabase.from(table).upsert(row as Record<string, unknown>).select().single()) as T;
}
async function remove(table: string, id: string): Promise<void> {
  check(await supabase.from(table).delete().eq('id', id));
}

export async function listInbox(): Promise<InboxItem[]> {
  return check(await supabase.from('inbox').select('id, client_id, text, url, created_at').order('created_at')) ?? [];
}
export const deleteInbox = (id: string) => remove('inbox', id);

export async function listLists(): Promise<List[]> {
  return check(await supabase.from('lists').select('id, name').order('name')) ?? [];
}
export const saveList = (l: Partial<List>) => save<List>('lists', l);
export const saveTask = (t: Partial<Task>) => changed(save<Task>('tasks', t));
export const saveEvent = (e: Partial<EventItem>) => changed(save<EventItem>('events', e));
export const saveRoutine = (r: Partial<Routine>) => changed(save<Routine>('routines', r));
export const saveLink = (l: Partial<LinkItem>) => save<LinkItem>('links', l);
export const saveNote = (n: Partial<Note>) => save<Note>('notes', n);
export const saveAccount = (a: Partial<Account>) => save<Account>('accounts', a);

export async function getRoutine(id: string): Promise<Routine | null> {
  const r = check(await supabase.from('routines').select('id, list_id, title, weekdays, time, start_date, end_kind, end_date, session_count, remind_minutes').eq('id', id).maybeSingle()) as Routine | null;
  return r && { ...r, time: hhmm(r.time) };
}

const AGENDA_CACHE = 'juca:agenda';

// Tudo que a agenda precisa. Sem internet, devolve a última versão salva no aparelho.
export async function loadAgendaData(): Promise<AgendaData> {
  try {
    const [tasks, events, routines, exceptions] = await Promise.all([
      supabase.from('tasks').select('id, list_id, title, due_date, due_time, done_at, repeat, remind_minutes').is('done_at', null),
      supabase.from('events').select('id, list_id, title, date, time, yearly, category, subject, remind_minutes'),
      supabase.from('routines').select('id, list_id, title, weekdays, time, start_date, end_kind, end_date, session_count, remind_minutes'),
      supabase.from('routine_exceptions').select('routine_id, original_date, new_date'),
    ]).then((rs) => rs.map((r) => check<unknown[] | null>(r) ?? []));
    const data = {
      tasks: (tasks as Task[]).map((t) => ({ ...t, due_time: hhmm(t.due_time) })),
      events: (events as EventItem[]).map((e) => ({ ...e, time: hhmm(e.time) })),
      routines: (routines as Routine[]).map((r) => ({ ...r, time: hhmm(r.time) })),
      exceptions,
    } as AgendaData;
    localStorage.setItem(AGENDA_CACHE, JSON.stringify(data));
    return data;
  } catch (e) {
    const cached = localStorage.getItem(AGENDA_CACHE);
    if (cached) return JSON.parse(cached) as AgendaData;
    throw e;
  }
}

// Repetida: pula para a próxima data. Simples: marca como feita.
export async function completeTask(t: Task, today: string): Promise<void> {
  const patch = t.repeat && t.due_date
    ? { due_date: nextDueDate(t.repeat, t.due_date, today) }
    : { done_at: new Date().toISOString() };
  check(await supabase.from('tasks').update(patch).eq('id', t.id));
  syncSoon();
}

export async function listTasksByList(listId: string): Promise<Task[]> {
  const rows = check(await supabase.from('tasks').select('id, list_id, title, due_date, due_time, done_at, repeat, remind_minutes')
    .eq('list_id', listId).order('due_date', { nullsFirst: false }).order('created_at')) as Task[] | null;
  return (rows ?? []).map((t) => ({ ...t, due_time: hhmm(t.due_time) }));
}
export async function listLinks(listId: string): Promise<LinkItem[]> {
  return check(await supabase.from('links').select('id, list_id, title, url').eq('list_id', listId).order('created_at')) ?? [];
}
export async function listNotes(listId: string): Promise<Note[]> {
  return check(await supabase.from('notes').select('id, list_id, title, body').eq('list_id', listId).order('created_at')) ?? [];
}
export async function renameList(id: string, name: string): Promise<void> {
  check(await supabase.from('lists').update({ name }).eq('id', id));
}
export const deleteList = (id: string) => remove('lists', id);
export const deleteTask = (id: string) => changed(remove('tasks', id));
export const deleteLink = (id: string) => remove('links', id);
export const deleteNote = (id: string) => remove('notes', id);

// Contagem por lista para a tela Listas: tarefas em aberto e links.
export async function countsByList(): Promise<Record<string, { tasks: number; links: number }>> {
  const [tasks, links] = await Promise.all([
    supabase.from('tasks').select('list_id').is('done_at', null).not('list_id', 'is', null),
    supabase.from('links').select('list_id'),
  ]);
  const out: Record<string, { tasks: number; links: number }> = {};
  for (const t of (check(tasks) ?? []) as { list_id: string }[]) (out[t.list_id] ??= { tasks: 0, links: 0 }).tasks++;
  for (const l of (check(links) ?? []) as { list_id: string }[]) (out[l.list_id] ??= { tasks: 0, links: 0 }).links++;
  return out;
}

// Pular (new_date null) ou remarcar uma sessão; regravar a mesma sessão substitui a exceção.
export async function saveRoutineException(e: RoutineException): Promise<void> {
  check(await supabase.from('routine_exceptions').upsert(e, { onConflict: 'routine_id,original_date' }));
  syncSoon();
}
export const deleteEvent = (id: string) => changed(remove('events', id));
export const deleteRoutine = (id: string) => changed(remove('routines', id));

export type SearchResult = {
  kind: 'conta' | 'tarefa' | 'evento' | 'rotina' | 'link' | 'anotacao' | 'lista' | 'caixa';
  id: string;
  title: string;
  subtitle: string | null;
  list_id: string | null;
};
export async function search(q: string): Promise<SearchResult[]> {
  return (check(await supabase.rpc('search_all', { q })) as SearchResult[] | null) ?? [];
}

export async function listAccounts(): Promise<Account[]> {
  return check(await supabase.from('accounts').select('id, service, url, login, note').order('service')) ?? [];
}
export const deleteAccount = (id: string) => remove('accounts', id);

// Avisos: a lista de lembretes dos próximos 60 dias é refeita no aparelho e gravada no banco;
// a Edge Function send-reminders só envia o que venceu.
export async function syncReminders(): Promise<void> {
  const drafts = computeReminders(new Date(), 60, await loadAgendaData());
  check(await supabase.from('reminders').delete().is('sent_at', null).gt('fire_at', new Date().toISOString()));
  if (drafts.length) check(await supabase.from('reminders').insert(drafts));
}

// Uma sincronização por vez; mudanças no meio do caminho pedem só mais uma rodada.
let syncing: Promise<void> | null = null;
let again = false;
export function syncSoon(): void {
  if (syncing) { again = true; return; }
  syncing = syncReminders().catch(() => {}).finally(() => {
    syncing = null;
    if (again) { again = false; syncSoon(); }
  });
}

// Depois de gravar algo que tem data, refaz os avisos em segundo plano.
async function changed<T>(p: Promise<T>): Promise<T> {
  const r = await p;
  syncSoon();
  return r;
}
