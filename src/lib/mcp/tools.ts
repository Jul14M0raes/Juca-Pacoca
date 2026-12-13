// Ferramentas do conector do Juca Paçoca. Cada chamada usa o token de quem está conectada,
// então o RLS "dona" vale para tudo. Nada aqui apaga dados (primeira versão).
import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { splitCapture } from '../capture';
import { hhmm, todayISO } from '../dates';
import { CATEGORIES, categoryLabel, guessCategory, type CustomCategory } from '../expenses';
import { monthKey } from '../money';
import { matchSubscription, type MoneyData } from '../projection';
import type { Bill, EventItem, Expense, Income, IncomeReceipt, Note, Subscription, Task } from '../types';
import { userClient, type Db } from './client';
import { adjustBalance, BILL, check, EVENT, loadAgenda, moveTask, payBill, SUB, syncReminders, TASK } from './data';
import { setServerTimeZone } from './tz';
import { agendaView, boardView, moneyView, taskView } from './views';

setServerTimeZone();

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use AAAA-MM-DD');
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM (24h)');
const id = z.string().uuid();
const money = z.number().positive().max(10_000_000);
const repeat = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('daily') }),
  z.object({ kind: z.literal('weekly'), days: z.array(z.number().int().min(0).max(6)).describe('0 = domingo ... 6 = sábado') }),
  z.object({ kind: z.literal('monthly'), day: z.number().int().min(1).max(31) }),
  z.object({ kind: z.literal('every'), days: z.number().int().min(1).max(365) }),
]);
const checklist = z.array(z.object({ text: z.string().min(1), done: z.boolean().default(false) }));

const READ = { readOnlyHint: true, openWorldHint: false } as const;
const WRITE = { readOnlyHint: false, destructiveHint: false, openWorldHint: false } as const;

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
function run<A>(fn: (db: Db, args: A, today: string) => Promise<unknown>) {
  return async (args: A, ctx: Ctx) => {
    try {
      return ok(await fn(dbOf(ctx), args, todayISO()));
    } catch (e) {
      return fail(e instanceof Error ? e.message : 'Não deu certo.');
    }
  };
}

async function categories(db: Db): Promise<CustomCategory[]> {
  return (check(await db.from('expense_categories').select('id, name, keywords').order('name')) ?? []) as CustomCategory[];
}

export function registerTools(server: McpServer): void {
  // ---------- Leitura ----------

  server.registerTool('agenda', {
    title: 'Ver a agenda',
    description: 'Compromissos dia a dia (tarefas com data, eventos, sessões de rotina, contas que vencem, assinaturas que renovam e feriados). '
      + 'Começando hoje, também traz tarefas atrasadas, contas vencidas e os próximos prazos. Datas no fuso de Porto Velho.',
    inputSchema: z.object({
      de: date.optional().describe('Primeiro dia (AAAA-MM-DD). Padrão: hoje.'),
      dias: z.number().int().min(1).max(31).default(7).describe('Quantos dias mostrar.'),
    }),
    annotations: READ,
  }, run(async (db, { de, dias }: { de?: string; dias: number }, today) => agendaView(await loadAgenda(db), de ?? today, dias, today)));

  server.registerTool('buscar', {
    title: 'Buscar em tudo',
    description: 'Busca por texto em tarefas abertas, eventos, rotinas, links, anotações, listas, caixa de entrada, contas a pagar, assinaturas e certificados. Não diferencia acento nem maiúscula.',
    inputSchema: z.object({ texto: z.string().min(1).max(200) }),
    annotations: READ,
  }, run(async (db, { texto }: { texto: string }) => {
    const rows = (check(await db.rpc('search_all', { q: texto })) ?? []) as { kind: string; id: string; title: string; subtitle: string | null; list_id: string | null }[];
    // "conta" é o inventário de logins: fica fora do conector.
    return rows.filter((r) => r.kind !== 'conta').map((r) => ({ tipo: r.kind, id: r.id, titulo: r.title, detalhe: r.subtitle, lista_id: r.list_id }));
  }));

  server.registerTool('listas', {
    title: 'Ver as listas',
    description: 'Todas as listas (projetos) com quantas tarefas abertas e links cada uma tem. Use o id em ver_lista, criar_tarefa e criar_anotacao.',
    inputSchema: z.object({}),
    annotations: READ,
  }, run(async (db) => {
    const [lists, tasks, links] = await Promise.all([
      db.from('lists').select('id, name').order('name'),
      db.from('tasks').select('list_id').is('done_at', null).not('list_id', 'is', null),
      db.from('links').select('list_id'),
    ]);
    const count = (rows: { list_id: string }[], lid: string) => rows.filter((r) => r.list_id === lid).length;
    const t = (check(tasks) ?? []) as { list_id: string }[], l = (check(links) ?? []) as { list_id: string }[];
    return ((check(lists) ?? []) as { id: string; name: string }[]).map((x) => ({ id: x.id, nome: x.name, tarefas_abertas: count(t, x.id), links: count(l, x.id) }));
  }));

  server.registerTool('ver_lista', {
    title: 'Abrir uma lista',
    description: 'Quadro da lista (A fazer, Fazendo, Feito recentes), links e anotações dela.',
    inputSchema: z.object({ lista_id: id }),
    annotations: READ,
  }, run(async (db, { lista_id }: { lista_id: string }) => {
    const [list, tasks, links, notes] = await Promise.all([
      db.from('lists').select('id, name').eq('id', lista_id).maybeSingle(),
      db.from('tasks').select(TASK).eq('list_id', lista_id).order('due_date', { nullsFirst: false }).order('created_at'),
      db.from('links').select('id, title, url').eq('list_id', lista_id).order('created_at'),
      db.from('notes').select('id, title, body, ref').eq('list_id', lista_id).order('created_at'),
    ]);
    const l = check(list) as { id: string; name: string } | null;
    if (!l) throw new Error('Lista não encontrada.');
    const ts = ((check(tasks) ?? []) as Task[]).map((x) => ({ ...x, due_time: hhmm(x.due_time) }));
    return {
      id: l.id, nome: l.name, quadro: boardView(ts),
      links: (check(links) ?? []).map((k: { id: string; title: string; url: string }) => ({ id: k.id, titulo: k.title, url: k.url })),
      anotacoes: ((check(notes) ?? []) as Note[]).map((n) => ({ id: n.id, titulo: n.title, texto: n.body, fichamento: n.ref ?? null })),
    };
  }));

  server.registerTool('anotacoes', {
    title: 'Ver anotações',
    description: 'Anotações, das mais novas para as mais antigas, de todas as listas ou de uma só.',
    inputSchema: z.object({ lista_id: id.optional(), limite: z.number().int().min(1).max(100).default(30) }),
    annotations: READ,
  }, run(async (db, { lista_id, limite }: { lista_id?: string; limite: number }) => {
    let q = db.from('notes').select('id, list_id, title, body, ref, created_at').order('created_at', { ascending: false }).limit(limite);
    if (lista_id) q = q.eq('list_id', lista_id);
    return ((check(await q) ?? []) as Note[]).map((n) => ({ id: n.id, lista_id: n.list_id, titulo: n.title, texto: n.body, fichamento: n.ref ?? null, criada_em: n.created_at }));
  }));

  server.registerTool('caixa_de_entrada', {
    title: 'Ver a caixa de entrada',
    description: 'O que foi capturado e ainda não foi organizado em uma lista ("Sem lista ainda").',
    inputSchema: z.object({}),
    annotations: READ,
  }, run(async (db) => ((check(await db.from('inbox').select('id, text, url, created_at').order('created_at')) ?? []) as { id: string; text: string; url: string | null; created_at: string }[])
    .map((i) => ({ id: i.id, texto: i.text, url: i.url, criado_em: i.created_at }))));

  server.registerTool('dinheiro', {
    title: 'Resumo do dinheiro',
    description: 'Saldo "hoje tenho", contas do mês (pagas ou não), assinaturas ativas, gastos do mês por categoria e a projeção deste mês e do próximo. Valores em reais.',
    inputSchema: z.object({}),
    annotations: READ,
  }, run(async (db, _args: Record<string, never>, today) => {
    const [bills, payments, subs, incomes, receipts, bal, exps, cats] = await Promise.all([
      db.from('bills').select(BILL), db.from('bill_payments').select('bill_id, month, amount'), db.from('subscriptions').select(SUB),
      db.from('incomes').select('id, name, amount, monthly, date, end_date'), db.from('income_receipts').select('income_id, month, amount'),
      db.from('money_balance').select('amount, updated_at').maybeSingle(),
      db.from('expenses').select('id, date, description, amount, category, subscription_id').gte('date', monthKey(today)),
      categories(db),
    ]);
    const n = <T>(rows: unknown) => ((rows ?? []) as Record<string, unknown>[]).map((r) => ({ ...r, amount: r.amount === null ? null : Number(r.amount) })) as T[];
    const monthExpenses = n<Expense>(check(exps));
    const d: MoneyData = {
      bills: n<Bill>(check(bills)), payments: n(check(payments)), subscriptions: n<Subscription>(check(subs)),
      incomes: n<Income>(check(incomes)), receipts: n<IncomeReceipt>(check(receipts)), expenses: monthExpenses,
    };
    const b = check(bal) as { amount: unknown; updated_at: string } | null;
    return moneyView(today, b && { amount: Number(b.amount), updated_at: b.updated_at }, d, monthExpenses, cats);
  }));

  server.registerTool('gastos', {
    title: 'Ver gastos',
    description: 'Gastos avulsos registrados num período, do mais novo para o mais antigo.',
    inputSchema: z.object({ de: date.optional().describe('Padrão: primeiro dia do mês atual.'), ate: date.optional() }),
    annotations: READ,
  }, run(async (db, { de, ate }: { de?: string; ate?: string }, today) => {
    let q = db.from('expenses').select('id, date, description, amount, category').gte('date', de ?? monthKey(today)).order('date', { ascending: false });
    if (ate) q = q.lte('date', ate);
    const [rows, cats] = await Promise.all([q, categories(db)]);
    return ((check(rows) ?? []) as Expense[]).map((e) => ({ id: e.id, data: e.date, descricao: e.description, valor: Number(e.amount), categoria: categoryLabel(e.category, cats) }));
  }));

  // ---------- Escrita ----------

  server.registerTool('capturar', {
    title: 'Capturar na caixa de entrada',
    description: 'Joga uma ideia, link ou lembrete solto na caixa de entrada, para organizar depois no app.',
    inputSchema: z.object({ texto: z.string().min(1).max(2000) }),
    annotations: WRITE,
  }, run(async (db, { texto }: { texto: string }) => {
    const row = { client_id: crypto.randomUUID(), ...splitCapture(texto) };
    const saved = check(await db.from('inbox').insert(row).select('id, text, url').single()) as { id: string; text: string; url: string | null };
    return { id: saved.id, texto: saved.text, url: saved.url };
  }));

  server.registerTool('criar_lista', {
    title: 'Criar lista',
    description: 'Cria uma lista (projeto) nova.',
    inputSchema: z.object({ nome: z.string().min(1).max(120) }),
    annotations: WRITE,
  }, run(async (db, { nome }: { nome: string }) => {
    const l = check(await db.from('lists').insert({ name: nome.trim() }).select('id, name').single()) as { id: string; name: string };
    return { id: l.id, nome: l.name };
  }));

  server.registerTool('criar_tarefa', {
    title: 'Criar tarefa',
    description: 'Cria uma tarefa. Sem lista_id, ela fica fora das listas. Com data e aviso_minutos, o app avisa no celular.',
    inputSchema: z.object({
      titulo: z.string().min(1).max(300),
      lista_id: id.optional(),
      data: date.optional(),
      hora: time.optional(),
      aviso_minutos: z.number().int().min(0).max(60 * 24 * 30).optional().describe('Avisar N minutos antes (0 = na hora). Sem hora, conta a partir das 09:00.'),
      repetir: repeat.optional(),
      checklist: checklist.optional(),
      fazendo: z.boolean().optional().describe('true = já começa em "Fazendo".'),
    }),
    annotations: WRITE,
  }, run(async (db, a: { titulo: string; lista_id?: string; data?: string; hora?: string; aviso_minutos?: number; repetir?: Task['repeat']; checklist?: Task['checklist']; fazendo?: boolean }) => {
    if ((a.hora || a.repetir) && !a.data) throw new Error('Para hora ou repetição, informe a data.');
    const t = check(await db.from('tasks').insert({
      title: a.titulo.trim(), list_id: a.lista_id ?? null, due_date: a.data ?? null, due_time: a.hora ?? null,
      remind_minutes: a.aviso_minutos ?? null, repeat: a.repetir ?? null, checklist: a.checklist?.length ? a.checklist : null,
      status: a.fazendo ? 'doing' : 'todo',
    }).select(TASK).single()) as Task;
    if (t.due_date) await syncReminders(db);
    return taskView({ ...t, due_time: hhmm(t.due_time) });
  }));

  server.registerTool('atualizar_tarefa', {
    title: 'Editar tarefa',
    description: 'Muda título, lista, data, hora, aviso, repetição ou checklist de uma tarefa. Mande só o que muda; null apaga o campo. Para concluir, use mover_tarefa.',
    inputSchema: z.object({
      id,
      titulo: z.string().min(1).max(300).optional(),
      lista_id: id.nullable().optional(),
      data: date.nullable().optional(),
      hora: time.nullable().optional(),
      aviso_minutos: z.number().int().min(0).max(60 * 24 * 30).nullable().optional(),
      repetir: repeat.nullable().optional(),
      checklist: checklist.nullable().optional(),
    }),
    annotations: { ...WRITE, idempotentHint: true },
  }, run(async (db, a: { id: string; titulo?: string; lista_id?: string | null; data?: string | null; hora?: string | null; aviso_minutos?: number | null; repetir?: Task['repeat']; checklist?: Task['checklist'] }) => {
    const patch: Record<string, unknown> = {};
    if (a.titulo !== undefined) patch.title = a.titulo.trim();
    if (a.lista_id !== undefined) patch.list_id = a.lista_id;
    if (a.data !== undefined) patch.due_date = a.data;
    if (a.hora !== undefined) patch.due_time = a.hora;
    if (a.aviso_minutos !== undefined) patch.remind_minutes = a.aviso_minutos;
    if (a.repetir !== undefined) patch.repeat = a.repetir;
    if (a.checklist !== undefined) patch.checklist = a.checklist?.length ? a.checklist : null;
    if (!Object.keys(patch).length) throw new Error('Nada para mudar.');
    const t = check(await db.from('tasks').update(patch).eq('id', a.id).select(TASK).maybeSingle()) as Task | null;
    if (!t) throw new Error('Tarefa não encontrada.');
    await syncReminders(db);
    return taskView({ ...t, due_time: hhmm(t.due_time) });
  }));

  server.registerTool('mover_tarefa', {
    title: 'Mover ou concluir tarefa',
    description: 'Leva a tarefa para "a_fazer", "fazendo" ou "feito". Tarefa repetida não termina: ao concluir, pula para a próxima data.',
    inputSchema: z.object({ id, para: z.enum(['a_fazer', 'fazendo', 'feito']) }),
    annotations: WRITE,
  }, run(async (db, { id: tid, para }: { id: string; para: 'a_fazer' | 'fazendo' | 'feito' }, today) => {
    const to = para === 'a_fazer' ? 'todo' : para === 'fazendo' ? 'doing' : 'done';
    const t = await moveTask(db, tid, to, today);
    return taskView({ ...t, due_time: hhmm(t.due_time) });
  }));

  server.registerTool('criar_evento', {
    title: 'Criar evento',
    description: 'Marca um evento na agenda: compromisso, prova, aniversário (anual) ou prazo importante (contagem regressiva e avisos 30, 7 e 1 dia antes).',
    inputSchema: z.object({
      titulo: z.string().min(1).max(300),
      data: date,
      hora: time.optional(),
      fim: date.optional().describe('Último dia, para evento de vários dias.'),
      anual: z.boolean().optional(),
      categoria: z.enum(['geral', 'escola', 'aniversario']).optional(),
      materia: z.string().max(120).optional().describe('Matéria, para eventos da escola.'),
      prazo: z.boolean().optional(),
      aviso_minutos: z.number().int().min(0).max(60 * 24 * 30).optional(),
      lista_id: id.optional(),
    }),
    annotations: WRITE,
  }, run(async (db, a: { titulo: string; data: string; hora?: string; fim?: string; anual?: boolean; categoria?: EventItem['category']; materia?: string; prazo?: boolean; aviso_minutos?: number; lista_id?: string }) => {
    if (a.fim && a.fim < a.data) throw new Error('O fim não pode ser antes do início.');
    const e = check(await db.from('events').insert({
      title: a.titulo.trim(), date: a.data, time: a.hora ?? null, end_date: a.fim && a.fim > a.data ? a.fim : null, yearly: a.anual ?? false,
      category: a.categoria ?? 'geral', subject: a.materia ?? null, deadline: a.prazo ?? false, remind_minutes: a.aviso_minutos ?? null, list_id: a.lista_id ?? null,
    }).select(EVENT).single()) as EventItem;
    await syncReminders(db);
    return { id: e.id, titulo: e.title, data: e.date, hora: hhmm(e.time), fim: e.end_date ?? null, prazo: e.deadline ?? false };
  }));

  server.registerTool('criar_anotacao', {
    title: 'Criar anotação',
    description: 'Cria uma anotação, solta ou dentro de uma lista.',
    inputSchema: z.object({ titulo: z.string().min(1).max(300), texto: z.string().max(50_000).default(''), lista_id: id.optional() }),
    annotations: WRITE,
  }, run(async (db, a: { titulo: string; texto: string; lista_id?: string }) => {
    const n = check(await db.from('notes').insert({ title: a.titulo.trim(), body: a.texto, list_id: a.lista_id ?? null }).select('id, list_id, title').single()) as Note;
    return { id: n.id, titulo: n.title, lista_id: n.list_id };
  }));

  server.registerTool('acrescentar_na_anotacao', {
    title: 'Acrescentar em anotação',
    description: 'Acrescenta texto no fim de uma anotação que já existe, sem apagar o que já está lá.',
    inputSchema: z.object({ id, texto: z.string().min(1).max(20_000) }),
    annotations: WRITE,
  }, run(async (db, a: { id: string; texto: string }) => {
    const n = check(await db.from('notes').select('id, body').eq('id', a.id).maybeSingle()) as { id: string; body: string } | null;
    if (!n) throw new Error('Anotação não encontrada.');
    const body = n.body ? `${n.body.replace(/\s+$/, '')}\n\n${a.texto}` : a.texto;
    check(await db.from('notes').update({ body }).eq('id', a.id));
    return { id: n.id, tamanho: body.length };
  }));

  server.registerTool('registrar_gasto', {
    title: 'Registrar gasto',
    description: 'Registra um gasto avulso (como "uber 18,50" no app). Sai do "hoje tenho". Sem categoria, ela é adivinhada pela descrição; se o nome bater com uma assinatura ativa, conta como o pagamento dela no mês.',
    inputSchema: z.object({
      descricao: z.string().min(1).max(200),
      valor: money.describe('Em reais, ex.: 18.5'),
      data: date.optional().describe('Padrão: hoje.'),
      categoria: z.string().max(60).optional().describe('mercado, comida, transporte, casa, saude, estudo, lazer, outros, ou o nome de uma categoria criada no app.'),
    }),
    annotations: WRITE,
  }, run(async (db, a: { descricao: string; valor: number; data?: string; categoria?: string }, today) => {
    const [cats, subs] = await Promise.all([categories(db), db.from('subscriptions').select(SUB)]);
    const wanted = a.categoria?.trim().toLowerCase();
    const category = !wanted ? guessCategory(a.descricao, cats)
      : wanted in CATEGORIES ? wanted
      : cats.find((c) => c.name.toLowerCase() === wanted)?.id ?? guessCategory(`${a.categoria} ${a.descricao}`, cats);
    const amount = Math.round(a.valor * 100) / 100;
    const row = {
      date: a.data ?? today, description: a.descricao.trim(), amount, category,
      subscription_id: matchSubscription(a.descricao, ((check(subs) ?? []) as Subscription[])),
    };
    const e = check(await db.from('expenses').insert(row).select('id').single()) as { id: string };
    await adjustBalance(db, -amount);
    return { id: e.id, data: row.date, descricao: row.description, valor: amount, categoria: categoryLabel(category, cats), assinatura_id: row.subscription_id };
  }));

  server.registerTool('marcar_conta_paga', {
    title: 'Marcar conta como paga',
    description: 'O "Paguei" de uma conta fixa no mês da data. Sai do "hoje tenho". Marcar de novo o mesmo mês só troca o valor.',
    inputSchema: z.object({
      conta_id: id,
      data: date.optional().describe('Qualquer dia do mês pago. Padrão: hoje.'),
      valor: money.optional().describe('Obrigatório quando a conta tem valor variável.'),
    }),
    annotations: { ...WRITE, idempotentHint: true },
  }, run(async (db, a: { conta_id: string; data?: string; valor?: number }, today) => {
    const b = check(await db.from('bills').select(BILL).eq('id', a.conta_id).maybeSingle()) as Bill | null;
    if (!b) throw new Error('Conta não encontrada.');
    const amount = a.valor ?? (b.amount === null ? null : Number(b.amount));
    if (amount === null) throw new Error(`${b.name} tem valor variável: informe o valor pago.`);
    const when = a.data ?? today;
    await payBill(db, b.id, when, amount);
    return { conta: b.name, mes: monthKey(when).slice(0, 7), valor: amount };
  }));
}

