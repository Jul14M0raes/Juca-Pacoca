import type { QueuedCapture } from './capture';
import type { Account, EventItem, InboxItem, LinkItem, List, Note, Routine, Task } from './types';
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
export const saveTask = (t: Partial<Task>) => save<Task>('tasks', t);
export const saveEvent = (e: Partial<EventItem>) => save<EventItem>('events', e);
export const saveRoutine = (r: Partial<Routine>) => save<Routine>('routines', r);
export const saveLink = (l: Partial<LinkItem>) => save<LinkItem>('links', l);
export const saveNote = (n: Partial<Note>) => save<Note>('notes', n);
export const saveAccount = (a: Partial<Account>) => save<Account>('accounts', a);

export async function getRoutine(id: string): Promise<Routine | null> {
  return check(await supabase.from('routines').select('id, list_id, title, weekdays, time, start_date, end_kind, end_date, session_count, remind_minutes').eq('id', id).maybeSingle());
}
