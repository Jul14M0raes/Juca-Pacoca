import type { QueuedCapture } from './capture';
import { type Column, movePatch } from './board';
import { hhmm } from './dates';
import { monthKey } from './money';
import type { CustomCategory } from './expenses';
import { interestTask } from './opportunities';
import { computeReminders } from './reminders';
import type { Account, AgendaData, Bill, Certificate, EventItem, Expense, Income, IncomeReceipt, InboxItem, LinkItem, List, Note, Opportunity, Profile, Routine, RoutineException, Subscription, Task } from './types';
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
  return check(await supabase.from('lists').select('id, name, color, cover_path, about').order('name')) ?? [];
}
export const saveList = (l: Partial<List>) => save<List>('lists', l);

// Projetos e vitrine de oportunidades.
export async function setListAbout(id: string, about: string | null): Promise<void> {
  check(await supabase.from('lists').update({ about: about?.trim() || null }).eq('id', id));
}
export async function listOpportunities(): Promise<Opportunity[]> {
  return check(await supabase.from('opportunities').select('*').neq('status', 'descartada').order('deadline', { nullsFirst: false })) ?? [];
}
// Tocar de novo não cria outra tarefa: com task_id, nada a fazer.
export async function markInterest(o: Opportunity, today: string): Promise<void> {
  if (o.task_id) return;
  const t = await saveTask(interestTask(o, today));
  check(await supabase.from('opportunities').update({ status: 'interesse', task_id: t.id }).eq('id', o.id));
}
export async function discardOpportunity(id: string, reason: string): Promise<void> {
  check(await supabase.from('opportunities').update({ status: 'descartada', discard_reason: reason.trim() || null }).eq('id', id));
}
export async function getProfile(): Promise<Profile | null> {
  return check(await supabase.from('profile').select('about, interests, region_order, avoid, last_search_at, last_search_new').maybeSingle());
}
export async function saveProfile(p: Partial<Profile>): Promise<void> {
  check(await supabase.from('profile').upsert(p));
}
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
const BILL = 'id, name, due_day, amount, remind_days, active, created_at';
const SUB = 'id, name, amount, yearly, start_date, active, remind_days';

// Tudo que a agenda precisa. Sem internet, devolve a última versão salva no aparelho.
export async function loadAgendaData(): Promise<AgendaData> {
  try {
    const [tasks, events, routines, exceptions, bills, subscriptions, payments] = await Promise.all([
      supabase.from('tasks').select('id, list_id, title, due_date, due_time, done_at, repeat, remind_minutes, status, checklist').is('done_at', null),
      supabase.from('events').select('id, list_id, title, date, end_date, time, yearly, category, subject, remind_minutes, deadline'),
      supabase.from('routines').select('id, list_id, title, weekdays, time, start_date, end_kind, end_date, session_count, remind_minutes'),
      supabase.from('routine_exceptions').select('routine_id, original_date, new_date'),
      supabase.from('bills').select(BILL).order('due_day'),
      supabase.from('subscriptions').select(SUB).order('name'),
      supabase.from('bill_payments').select('bill_id, month, amount'),
    ]).then((rs) => rs.map((r) => check<unknown[] | null>(r) ?? []));
    const data = {
      tasks: (tasks as Task[]).map((t) => ({ ...t, due_time: hhmm(t.due_time) })),
      events: (events as EventItem[]).map((e) => ({ ...e, time: hhmm(e.time) })),
      routines: (routines as Routine[]).map((r) => ({ ...r, time: hhmm(r.time) })),
      exceptions, bills, subscriptions, payments,
    } as AgendaData;
    localStorage.setItem(AGENDA_CACHE, JSON.stringify(data));
    return data;
  } catch (e) {
    const cached = localStorage.getItem(AGENDA_CACHE);
    if (cached) return JSON.parse(cached) as AgendaData;
    throw e;
  }
}

// Concluir = levar para Feito. Repetida pula para a próxima data em vez de terminar.
export const completeTask = (t: Task, today: string) => moveTask(t, 'done', today);

// Leva a tarefa para outra coluna do quadro.
export async function moveTask(t: Task, to: Column, today: string): Promise<void> {
  check(await supabase.from('tasks').update(movePatch(t, to, today)).eq('id', t.id));
  syncSoon();
}
export async function setListColor(id: string, color: string | null): Promise<void> {
  check(await supabase.from('lists').update({ color }).eq('id', id));
}

export async function listTasksByList(listId: string): Promise<Task[]> {
  const rows = check(await supabase.from('tasks').select('id, list_id, title, due_date, due_time, done_at, repeat, remind_minutes, status, checklist')
    .eq('list_id', listId).order('due_date', { nullsFirst: false }).order('created_at')) as Task[] | null;
  return (rows ?? []).map((t) => ({ ...t, due_time: hhmm(t.due_time) }));
}
export async function listLinks(listId: string): Promise<LinkItem[]> {
  return check(await supabase.from('links').select('id, list_id, title, url').eq('list_id', listId).order('created_at')) ?? [];
}
// Todas as anotações, das mais novas para as mais antigas (tela Anotações).
export async function listAllNotes(): Promise<Note[]> {
  return check(await supabase.from('notes').select('id, list_id, title, body, created_at, ref').order('created_at', { ascending: false })) ?? [];
}
export async function listNotes(listId: string): Promise<Note[]> {
  return check(await supabase.from('notes').select('id, list_id, title, body, ref').eq('list_id', listId).order('created_at')) ?? [];
}
export async function renameList(id: string, name: string): Promise<void> {
  check(await supabase.from('lists').update({ name }).eq('id', id));
}
export const deleteList = (id: string) => remove('lists', id);
export const deleteTask = (id: string) => changed(remove('tasks', id));
export const deleteLink = (id: string) => remove('links', id);
export const deleteNote = (id: string) => remove('notes', id);
// Troca só a lista (upsert com colunas faltando esbarraria no "not null" do título).
export async function moveNote(id: string, listId: string | null): Promise<void> {
  check(await supabase.from('notes').update({ list_id: listId }).eq('id', id));
}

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
  kind: 'conta' | 'tarefa' | 'evento' | 'rotina' | 'link' | 'anotacao' | 'lista' | 'caixa' | 'conta_pagar' | 'assinatura' | 'certificado';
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

// Dinheiro: contas fixas e assinaturas entram na agenda e nos avisos.
export const saveBill = (b: Partial<Bill>) => changed(save<Bill>('bills', b));
export const deleteBill = (id: string) => changed(remove('bills', id));
export const saveSubscription = (s: Partial<Subscription>) => changed(save<Subscription>('subscriptions', s));
export const deleteSubscription = (id: string) => changed(remove('subscriptions', id));

// Entradas: não geram avisos, então não precisam do changed().
export async function listIncomes(): Promise<Income[]> {
  const rows = check(await supabase.from('incomes').select('id, name, amount, monthly, date, end_date').order('date', { ascending: false })) ?? [];
  return rows.map((r) => ({ ...r, amount: Number(r.amount) }));
}
export const saveIncome = (i: Partial<Income>) => save<Income>('incomes', i);
export const deleteIncome = (id: string) => remove('incomes', id);

// "Hoje tenho": saldo atual. Paguei e Recebi mexem nele sozinhos; o ✎ corrige.
export async function getBalance(): Promise<{ amount: number; updated_at: string } | null> {
  const row = check(await supabase.from('money_balance').select('amount, updated_at').maybeSingle());
  return row ? { amount: Number(row.amount), updated_at: row.updated_at } : null;
}
export async function setBalance(amount: number): Promise<void> {
  check(await supabase.from('money_balance').upsert({ amount, updated_at: new Date().toISOString() }));
}
async function adjustBalance(delta: number): Promise<void> {
  if (delta) check(await supabase.rpc('adjust_balance', { delta: Math.round(delta * 100) / 100 }));
}

// "Paguei" vale para o mês da data; pagar de novo o mesmo mês só troca o valor (e o saldo muda só a diferença).
export async function payBill(billId: string, date: string, amount: number | null): Promise<void> {
  const prev = check(await supabase.from('bill_payments').select('amount').eq('bill_id', billId).eq('month', monthKey(date)).maybeSingle());
  check(await supabase.from('bill_payments').upsert({ bill_id: billId, month: monthKey(date), amount }, { onConflict: 'bill_id,month' }));
  await adjustBalance(Number(prev?.amount ?? 0) - (amount ?? 0));
  syncSoon();
}
export async function unpayBill(billId: string, date: string): Promise<void> {
  const prev = check(await supabase.from('bill_payments').delete().eq('bill_id', billId).eq('month', monthKey(date)).select('amount').maybeSingle());
  await adjustBalance(Number(prev?.amount ?? 0));
  syncSoon();
}

// Gastos avulsos do mês: registrar tira do "hoje tenho"; apagar devolve.
export async function listExpenses(fromDate: string): Promise<Expense[]> {
  const rows = check(await supabase.from('expenses').select('id, date, description, amount, category, subscription_id').gte('date', fromDate).order('date', { ascending: false }).order('created_at', { ascending: false })) ?? [];
  return rows.map((r) => ({ ...r, amount: Number(r.amount) }));
}
// Com id (gasto que veio da fila sem internet): enviar de novo não duplica nem desconta duas vezes.
export async function addExpense(e: Omit<Expense, 'id'> & { id?: string }): Promise<void> {
  const rows = check(await supabase.from('expenses').upsert(e, { onConflict: 'id', ignoreDuplicates: true }).select('id')) ?? [];
  if (rows.length) await adjustBalance(-e.amount);
}
// Importar extrato: grava saídas como gastos e entradas como recebidas, sem mexer no saldo
// (o extrato já traz o saldo final; quem decide usar é a tela). N° do documento evita duplicar.
export type ImportRow = { ref: string; date: string; description: string; amount: number; kind: 'in' | 'out'; category: string; subscription_id: string | null };
export async function importStatement(rows: ImportRow[]): Promise<number> {
  const { data } = await supabase.auth.getSession();
  const user_id = data.session!.user.id;
  const outs = rows.filter((r) => r.kind === 'out').map((r) => ({
    user_id, import_ref: r.ref, date: r.date, description: r.description, amount: r.amount, category: r.category, subscription_id: r.subscription_id,
  }));
  const ins = rows.filter((r) => r.kind === 'in').map((r) => ({ user_id, import_ref: r.ref, name: r.description, amount: r.amount, monthly: false, date: r.date }));
  const savedOut = outs.length ? check(await supabase.from('expenses').upsert(outs, { onConflict: 'user_id,import_ref', ignoreDuplicates: true }).select('id')) ?? [] : [];
  const savedIn = ins.length ? check(await supabase.from('incomes').upsert(ins, { onConflict: 'user_id,import_ref', ignoreDuplicates: true }).select('id, amount, date')) ?? [] : [];
  if (savedIn.length) check(await supabase.from('income_receipts').insert(savedIn.map((i) => ({ income_id: i.id, month: monthKey(i.date), amount: i.amount }))));
  return savedOut.length + savedIn.length;
}

// Editar: o saldo muda só a diferença de valor.
export async function updateExpense(prev: Expense, next: Omit<Expense, 'id'>): Promise<void> {
  check(await supabase.from('expenses').update(next).eq('id', prev.id));
  await adjustBalance(prev.amount - next.amount);
}

// Categorias criadas pela dona. Apagar uma manda os gastos dela para "Outros".
export async function listCategories(): Promise<CustomCategory[]> {
  return check(await supabase.from('expense_categories').select('id, name, keywords').order('name')) ?? [];
}
export const saveCategory = (c: Partial<CustomCategory>) => save<CustomCategory>('expense_categories', c);
export async function deleteCategory(id: string): Promise<void> {
  check(await supabase.from('expenses').update({ category: 'outros' }).eq('category', id));
  check(await supabase.from('expense_categories').delete().eq('id', id));
}
export async function deleteExpense(e: Expense): Promise<void> {
  check(await supabase.from('expenses').delete().eq('id', e.id));
  await adjustBalance(e.amount);
}

// "Recebi": marca a entrada no mês e soma no saldo; desfazer tira.
export async function listReceipts(): Promise<IncomeReceipt[]> {
  const rows = check(await supabase.from('income_receipts').select('income_id, month, amount')) ?? [];
  return rows.map((r) => ({ ...r, amount: r.amount === null ? null : Number(r.amount) }));
}
export async function receiveIncome(incomeId: string, date: string, amount: number): Promise<void> {
  const prev = check(await supabase.from('income_receipts').select('amount').eq('income_id', incomeId).eq('month', monthKey(date)).maybeSingle());
  check(await supabase.from('income_receipts').upsert({ income_id: incomeId, month: monthKey(date), amount }, { onConflict: 'income_id,month' }));
  await adjustBalance(amount - Number(prev?.amount ?? 0));
}
export async function unreceiveIncome(incomeId: string, date: string): Promise<void> {
  const prev = check(await supabase.from('income_receipts').delete().eq('income_id', incomeId).eq('month', monthKey(date)).select('amount').maybeSingle());
  await adjustBalance(-Number(prev?.amount ?? 0));
}

// Certificados: o arquivo vai para o bucket privado "certificados", na pasta da usuária.
export async function listCertificates(): Promise<Certificate[]> {
  return check(await supabase.from('certificates').select('id, name, institution, date, hours, file_path').order('date', { ascending: false, nullsFirst: false })) ?? [];
}
export async function saveCertificate(c: Partial<Certificate>, file: File | null): Promise<Certificate> {
  let file_path = c.file_path ?? null;
  if (file) {
    const { data } = await supabase.auth.getSession();
    const safe = file.name.normalize('NFD').replace(/[^\w.-]+/g, '_');
    file_path = `${data.session!.user.id}/${crypto.randomUUID()}-${safe}`;
    check(await supabase.storage.from('certificados').upload(file_path, file));
  }
  let saved: Certificate;
  try {
    saved = await save<Certificate>('certificates', { ...c, file_path });
  } catch (e) {
    // Sem a linha, o arquivo novo ficaria perdido no Storage.
    if (file) await supabase.storage.from('certificados').remove([file_path!]);
    throw e;
  }
  // Arquivo trocado: o antigo sai depois que o novo foi gravado.
  if (file && c.file_path) await supabase.storage.from('certificados').remove([c.file_path]);
  return saved;
}
export async function deleteCertificate(c: Certificate): Promise<void> {
  await remove('certificates', c.id);
  if (c.file_path) check(await supabase.storage.from('certificados').remove([c.file_path]));
}
// Link temporário (1 hora) para abrir o arquivo privado.
export async function certificateUrl(path: string): Promise<string> {
  return check(await supabase.storage.from('certificados').createSignedUrl(path, 3600))!.signedUrl;
}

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

// Capa da lista: foto (já compactada) no bucket privado "anexos", pasta da usuária.
async function userId(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  return data.session!.user.id;
}
export async function setListCover(list: List, file: File): Promise<void> {
  const path = `${await userId()}/capas/${crypto.randomUUID()}.${file.type === 'image/webp' ? 'webp' : 'jpg'}`;
  check(await supabase.storage.from('anexos').upload(path, file, { contentType: file.type }));
  try {
    check(await supabase.from('lists').update({ cover_path: path }).eq('id', list.id));
  } catch (e) {
    await supabase.storage.from('anexos').remove([path]);
    throw e;
  }
  if (list.cover_path) await supabase.storage.from('anexos').remove([list.cover_path]);
}
export async function removeListCover(list: List): Promise<void> {
  check(await supabase.from('lists').update({ cover_path: null }).eq('id', list.id));
  if (list.cover_path) await supabase.storage.from('anexos').remove([list.cover_path]);
}
// Links temporários (1 hora) das capas, por caminho.
export async function coverUrls(paths: string[]): Promise<Record<string, string>> {
  if (!paths.length) return {};
  const rows = check(await supabase.storage.from('anexos').createSignedUrls(paths, 3600)) ?? [];
  return Object.fromEntries(rows.filter((r) => r.signedUrl && r.path).map((r) => [r.path!, r.signedUrl!]));
}
