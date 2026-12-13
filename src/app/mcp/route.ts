import { createMcpHandler, withMcpAuth } from 'mcp-handler';
import { verifyToken } from '@/lib/mcp/client';
import { registerTools } from '@/lib/mcp/tools';

// Conector MCP do Juca Paçoca: https://<app>/mcp (Streamable HTTP, sem estado).
// Login: servidor OAuth 2.1 do Supabase Auth; ver README, seção "Conector do Claude".
const handler = createMcpHandler(registerTools, {
  serverInfo: { name: 'juca-pacoca', version: '0.1.0' },
  instructions: 'Sistema de organização pessoal da Julia (Juca Paçoca): listas, tarefas, agenda, anotações e dinheiro. '
    + 'Datas em AAAA-MM-DD no fuso de Porto Velho (UTC−4). Valores em reais. Para achar algo pelo nome, use buscar; para ids de listas, use listas.',
});

// Sem token válido: 401 com WWW-Authenticate apontando para os metadados abaixo, e o Claude abre o login.
const authed = withMcpAuth(handler, async (_req, token) => {
  if (!token) return undefined;
  const v = await verifyToken(token);
  if (!v) return undefined;
  return { token, clientId: v.clientId ?? 'juca-pacoca', scopes: v.scopes, expiresAt: v.expiresAt, extra: { userId: v.userId } };
}, { required: true, resourceMetadataPath: '/.well-known/oauth-protected-resource/mcp' });

export { authed as GET, authed as POST, authed as DELETE };
