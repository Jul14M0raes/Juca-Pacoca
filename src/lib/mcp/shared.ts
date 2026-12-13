// Auxiliares comuns às ferramentas do conector (/mcp e /mcp/busca).
import { todayISO } from '../dates';
import { userClient, type Db } from './client';

export const READ = { readOnlyHint: true, openWorldHint: false } as const;
export const WRITE = { readOnlyHint: false, destructiveHint: false, openWorldHint: false } as const;

const ok = (value: unknown) => ({ content: [{ type: 'text' as const, text: JSON.stringify(value) }] });
const fail = (message: string) => ({ content: [{ type: 'text' as const, text: message }], isError: true });

type Ctx = { http?: { authInfo?: { token?: string } } };
// Token já conferido pelo withMcpAuth na rota; sem ele, nenhuma ferramenta roda.
function dbOf(ctx: Ctx): Db {
  const token = ctx.http?.authInfo?.token;
  if (!token) throw new Error('Sem login.');
  return userClient(token);
}

// Erros viram resposta de ferramenta (o Claude lê e explica), em vez de derrubar a requisição.
export function run<A>(fn: (db: Db, args: A, today: string) => Promise<unknown>) {
  return async (args: A, ctx: Ctx) => {
    try {
      return ok(await fn(dbOf(ctx), args, todayISO()));
    } catch (e) {
      return fail(e instanceof Error ? e.message : 'Não deu certo.');
    }
  };
}
