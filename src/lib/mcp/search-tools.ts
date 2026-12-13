// Ferramentas da vitrine de oportunidades. Servidas junto com as outras em /mcp e sozinhas em /mcp/busca,
// para a busca agendada (que lê páginas da internet) não alcançar dinheiro nem tarefas.
import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { normalizeUrl } from '../opportunities';
import { check } from './data';
import { READ, run, WRITE } from './shared';

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use AAAA-MM-DD');
const link = z.string().max(2000).refine((u) => normalizeUrl(u) !== null, 'O link precisa ser https.');
const short = (max: number) => z.string().trim().min(1).max(max);

type AddArgs = {
  titulo: string; tipo: 'edital' | 'competicao' | 'premio' | 'outro'; orgao?: string; regiao: 'ro' | 'norte' | 'brasil' | 'fora';
  link: string; prazo?: string; valor?: string; requisitos: string[]; porque: string; lista_id?: string;
};

export function registerSearchTools(server: McpServer): void {
  server.registerTool('perfil_e_projetos', {
    title: 'Ler perfil e projetos',
    description: 'Quem é a usuária, interesses, ordem de região para pesquisar, o que ela não quer, os projetos (listas com resumo) e os motivos dos cards descartados. Leia antes de buscar oportunidades.',
    inputSchema: z.object({}),
    annotations: READ,
  }, run(async (db) => {
    const [perfil, projetos, descartados] = await Promise.all([
      db.from('profile').select('about, interests, region_order, avoid, last_search_at').maybeSingle(),
      db.from('lists').select('id, name, about').not('about', 'is', null).order('name'),
      db.from('opportunities').select('title, discard_reason').eq('status', 'descartada').order('created_at', { ascending: false }).limit(100),
    ]);
    const p = check(perfil) as { about: string; interests: string; region_order: string; avoid: string; last_search_at: string | null } | null;
    return {
      perfil: p && { quem_sou: p.about, interesses: p.interests, ordem_de_regiao: p.region_order, nao_quero: p.avoid, ultima_busca: p.last_search_at },
      projetos: ((check(projetos) ?? []) as { id: string; name: string; about: string }[]).map((l) => ({ id: l.id, nome: l.name, resumo: l.about })),
      descartados: ((check(descartados) ?? []) as { title: string; discard_reason: string | null }[]).map((o) => ({ titulo: o.title, motivo: o.discard_reason })),
    };
  }));

  server.registerTool('oportunidades', {
    title: 'Ver a vitrine',
    description: 'Tudo o que já foi gravado na vitrine, inclusive descartados, para não repetir. Situação: nova, interesse ou descartada.',
    inputSchema: z.object({}),
    annotations: READ,
  }, run(async (db) => {
    const rows = (check(await db.from('opportunities').select('title, url, deadline, status').order('created_at', { ascending: false })) ?? []) as
      { title: string; url: string; deadline: string | null; status: string }[];
    return rows.map((o) => ({ titulo: o.title, link: o.url, prazo: o.deadline, situacao: o.status }));
  }));

  server.registerTool('adicionar_oportunidade', {
    title: 'Adicionar oportunidade à vitrine',
    description: 'Grava um edital, competição ou prêmio conferido na página oficial. Prazo só se estiver confirmado na página oficial (senão, deixe vazio). '
      + 'O mesmo link não entra duas vezes: se já existia, responde ja_existia.',
    inputSchema: z.object({
      titulo: short(300),
      tipo: z.enum(['edital', 'competicao', 'premio', 'outro']),
      orgao: short(200).optional(),
      regiao: z.enum(['ro', 'norte', 'brasil', 'fora']).describe('ro = Rondônia; norte = outros estados do Norte; brasil = resto do país ou nacional; fora = exterior.'),
      link: link.describe('Página oficial, https.'),
      prazo: date.optional().describe('Último dia de inscrição (AAAA-MM-DD), só se confirmado na página oficial.'),
      valor: short(200).optional(),
      requisitos: z.array(short(300)).max(30),
      porque: short(1000).describe('Por que se aplica ao perfil e a qual projeto.'),
      lista_id: z.string().uuid().optional().describe('Id do projeto (lista) que combina, de perfil_e_projetos.'),
    }),
    annotations: WRITE,
  }, run(async (db, a: AddArgs, today) => {
    const row = {
      title: a.titulo, kind: a.tipo, org: a.orgao ?? null, region: a.regiao, url: normalizeUrl(a.link)!, deadline: a.prazo ?? null,
      value: a.valor ?? null, requirements: a.requisitos, why: a.porque, list_id: a.lista_id ?? null, checked_on: today,
    };
    const saved = check(await db.from('opportunities').upsert(row, { onConflict: 'user_id,url', ignoreDuplicates: true }).select('id').maybeSingle()) as { id: string } | null;
    return saved ? { id: saved.id } : { ja_existia: true };
  }));

  server.registerTool('registrar_busca', {
    title: 'Registrar que a busca rodou',
    description: 'Chame ao terminar uma busca, mesmo sem achar nada, com quantas oportunidades novas foram gravadas.',
    inputSchema: z.object({ novos: z.number().int().min(0).max(1000) }),
    annotations: WRITE,
  }, run(async (db, { novos }: { novos: number }) => {
    check(await db.from('profile').upsert({ last_search_at: new Date().toISOString(), last_search_new: novos }));
    return { ok: true };
  }));
}
