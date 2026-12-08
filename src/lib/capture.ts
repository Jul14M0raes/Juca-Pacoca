import { get, set } from 'idb-keyval';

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
  await set(KEY, [...(await pendingCaptures()), c]);
  return c;
}

// ponytail: sem trava entre abas; duas abas enviando juntas são seguras porque o upsert ignora duplicatas.
export async function flushCaptures(send: (c: QueuedCapture) => Promise<void>): Promise<number> {
  let sent = 0;
  for (const c of await pendingCaptures()) {
    try {
      await send(c);
    } catch {
      break;
    }
    // Remove só depois de enviar; relê a fila para não apagar o que entrou no meio tempo.
    await set(KEY, (await pendingCaptures()).filter((p) => p.client_id !== c.client_id));
    sent++;
  }
  return sent;
}
