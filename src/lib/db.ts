import type { QueuedCapture } from './capture';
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
