import { get, update } from 'idb-keyval';

// Fila de anotações no IndexedDB: o que foi anotado sem internet sobe depois, uma vez só
// (client_id é único na tabela inbox).
export type QueuedCapture = { client_id: string; text: string; url: string | null; created_at: string };

const KEY = 'captures';

export function splitCapture(raw: string): { text: string; url: string | null } {
  const url = raw.match(/https?:\/\/\S+/)?.[0] ?? null;
  const text = (url ? raw.replace(url, ' ') : raw).replace(/\s+/g, ' ').trim();
  return { text: text || url || '', url };
}

export async function pendingCaptures(): Promise<QueuedCapture[]> {
  return (await get<QueuedCapture[]>(KEY)) ?? [];
}

export async function enqueueCapture(raw: string): Promise<QueuedCapture> {
  const c: QueuedCapture = { client_id: crypto.randomUUID(), ...splitCapture(raw), created_at: new Date().toISOString() };
  // update() lê e grava numa transação só: anotar no meio de um envio não apaga nada.
  await update<QueuedCapture[]>(KEY, (q) => [...(q ?? []), c]);
  return c;
}

// Duas abas enviando juntas são seguras: o upsert ignora duplicatas.
export async function flushCaptures(send: (c: QueuedCapture) => Promise<void>): Promise<number> {
  let sent = 0;
  for (const c of await pendingCaptures()) {
    try {
      await send(c);
    } catch {
      break;
    }
    // Remove só depois de enviar.
    await update<QueuedCapture[]>(KEY, (q) => (q ?? []).filter((p) => p.client_id !== c.client_id));
    sent++;
  }
  return sent;
}

// Ao virar tarefa, evento ou rotina o link não tem campo próprio: vai junto no título.
export function titleWithUrl(item: { text: string; url: string | null }): string {
  return item.url && item.url !== item.text ? `${item.text} ${item.url}` : item.text;
}
