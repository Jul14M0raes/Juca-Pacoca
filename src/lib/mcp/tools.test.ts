import { createMcpHandler } from 'mcp-handler';
import { describe, expect, it } from 'vitest';
import { registerSearchTools } from './search-tools';
import { registerTools } from './tools';

// Sem o withMcpAuth: confere a lista de ferramentas e que nada roda sem token.
const handler = createMcpHandler(registerTools, { serverInfo: { name: 'juca-pacoca', version: 'teste' } });
const HEADERS = { 'content-type': 'application/json', accept: 'application/json, text/event-stream' };

async function rpc(method: string, params: unknown, h = handler) {
  const init = { jsonrpc: '2.0', id: 0, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } } };
  await h(new Request('http://x/mcp', { method: 'POST', headers: HEADERS, body: JSON.stringify(init) }));
  const res = await h(new Request('http://x/mcp', { method: 'POST', headers: { ...HEADERS, 'mcp-protocol-version': '2025-06-18' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) }));
  const text = await res.text();
  const json = text.startsWith('{') ? text : text.split('\n').find((l) => l.startsWith('data:'))!.slice(5);
  return JSON.parse(json).result;
}

describe('conector MCP', () => {
  it('lista as ferramentas, com as de leitura marcadas como só leitura', async () => {
    const { tools } = await rpc('tools/list', {});
    const names = tools.map((t: { name: string }) => t.name).sort();
    expect(names).toEqual([
      'acrescentar_na_anotacao', 'adicionar_oportunidade', 'agenda', 'anotacoes', 'atualizar_tarefa', 'buscar', 'caixa_de_entrada', 'capturar', 'criar_anotacao',
      'criar_evento', 'criar_lista', 'criar_tarefa', 'dinheiro', 'gastos', 'listas', 'marcar_conta_paga', 'mover_tarefa', 'oportunidades', 'perfil_e_projetos',
      'registrar_busca', 'registrar_gasto', 'ver_lista',
    ]);
    const readOnly = tools.filter((t: { annotations?: { readOnlyHint?: boolean } }) => t.annotations?.readOnlyHint).map((t: { name: string }) => t.name).sort();
    expect(readOnly).toEqual(['agenda', 'anotacoes', 'buscar', 'caixa_de_entrada', 'dinheiro', 'gastos', 'listas', 'oportunidades', 'perfil_e_projetos', 'ver_lista']);
    expect(names.some((n: string) => /apagar|excluir|delete/.test(n))).toBe(false);
  });

  it('sem token, a ferramenta responde erro e não toca no banco', async () => {
    const r = await rpc('tools/call', { name: 'agenda', arguments: {} });
    expect(r.isError).toBe(true);
    expect(r.content[0].text).toBe('Sem login.');
  });

  it('recusa data em formato errado antes de chegar no banco', async () => {
    const r = await rpc('tools/call', { name: 'criar_evento', arguments: { titulo: 'Prova', data: '13/12/2026' } });
    expect(r.isError).toBe(true);
  });

  // /mcp/busca: a tarefa agendada só enxerga a vitrine, nunca dinheiro nem tarefas.
  const busca = createMcpHandler(registerSearchTools, { serverInfo: { name: 'juca-busca', version: 'teste' } });

  it('a busca expõe só as quatro ferramentas da vitrine', async () => {
    const { tools } = await rpc('tools/list', {}, busca);
    expect(tools.map((t: { name: string }) => t.name).sort()).toEqual(['adicionar_oportunidade', 'oportunidades', 'perfil_e_projetos', 'registrar_busca']);
  });

  it('recusa link que não é https', async () => {
    const r = await rpc('tools/call', { name: 'adicionar_oportunidade', arguments: { titulo: 'E', tipo: 'edital', regiao: 'ro', link: 'http://ex.org', requisitos: [], porque: 'x' } }, busca);
    expect(r.isError).toBe(true);
    expect(r.content[0].text).toContain('https'); // barrado antes do login, não por falta dele
  });
});
