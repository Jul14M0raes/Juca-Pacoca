# Juca Paçoca — Fase 1 (Núcleo) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Construir o núcleo do Juca Paçoca: uma PWA pessoal para anotar rápido, organizar em listas/projetos, ver os próximos 3 dias, agenda com avisos no celular, busca única e inventário de contas.

**Architecture:** Next.js (App Router) com componentes de cliente falando direto com o Supabase via `supabase-js`; a segurança é feita por Row Level Security (uma usuária). Toda regra de datas (repetição, rotinas, próximos dias, lembretes) vive em funções puras em `src/lib/` testadas com Vitest. Os lembretes são pré-calculados pelo app numa tabela `reminders`; uma Edge Function chamada por `pg_cron` a cada minuto envia os vencidos por Web Push.

**Tech Stack:** Next.js 15 + React + TypeScript, CSS puro (variáveis), Supabase (Postgres, Auth link mágico, Edge Functions, pg_cron, pg_net, unaccent), `idb-keyval` (fila offline), `web-push` (na Edge Function), Vitest + `fake-indexeddb`.

**Spec:** `docs/superpowers/specs/2026-12-08-juca-pacoca-design.md` · Wireframe: https://claude.ai/artifact/515muXQ1uTAs1Xf8ztTZQZ

## Global Constraints

- Uma usuária só; sem cadastro público (signups desligados no Supabase depois do primeiro login).
- Textos da interface em português do Brasil; datas `08/12/2026`, dias "Hoje", "Amanhã", depois o nome do dia ("Quinta").
- **Datas sem hora são strings `YYYY-MM-DD` no calendário local** — nunca converter com `new Date('YYYY-MM-DD')` (isso é UTC). Horas são `HH:MM`.
- Dia da semana: `0 = domingo … 6 = sábado` em todo o código e no banco.
- Áreas de toque ≥ 44px; contraste de texto AA.
- Visual "Noturno": fundo escuro, cartões com borda fina, um roxo de destaque. **Sem** faixa colorida na lateral dos cartões. Tokens: fundo `#14151a`, cartão `#1c1e25`, borda `#2c2f3a`, texto `#e8e8ee`, texto secundário `#b4b6c4`, destaque `#6343e0` (texto branco sobre ele), etiqueta `#2a2440`/`#c9bbff`.
- **Nunca** existe campo de senha no inventário de contas.
- Anotar rápido nunca perde texto, com ou sem internet.
- Código simples e legível: a usuária vai mexer nele. Nada de camadas/abstrações sem uso.
- Busca: `unaccent` + `ilike` em todas as tabelas (achar "lattes" em "Atualizar Lattes", "calculo" em "cálculo").
- Fase 1 não tem Dinheiro, Certificados, compartilhar do Android nem revisão semanal; a navegação tem 4 itens: Início, Listas, Agenda, Buscar.

## Review Focus

1. **Virada do dia no fuso local:** às 23h30 de terça, uma tarefa com data de terça aparece em "Hoje", não em "Atrasadas" nem em "Amanhã". → teste em Task 4.
2. **Fila offline com falha no meio:** se o envio cai depois da 1ª de 3 anotações, nada se perde e nada duplica no reenvio. → teste em Task 5.
3. **Rotina "depois de N sessões" com sessão pulada:** pular uma sessão empurra a última data para frente e mantém "sessão X de N" certo. → teste em Task 3.
4. **Repetição mensal no dia 31:** depois de janeiro vem 28/02 (ou 29) e depois 31/03 de novo, sem "escorregar". → teste em Task 3.
5. **Aniversário em 29/02:** em ano não bissexto aparece em 28/02. → teste em Task 4.

---

## Estrutura de arquivos

```
src/
  app/
    layout.tsx            # tema, manifest, registro do service worker, <AppShell>
    globals.css           # tokens do tema Noturno + componentes base (.card, .tag, .pill…)
    login/page.tsx
    page.tsx              # Início
    caixa/page.tsx        # Sem lista ainda (triagem)
    rotinas/nova/page.tsx # formulário de rotina (também edita via ?id=)
    listas/page.tsx
    listas/[id]/page.tsx  # tarefas / links / anotações
    agenda/page.tsx
    buscar/page.tsx
    contas/page.tsx
  components/
    AppShell.tsx          # barra inferior (<768px) / menu lateral (≥768px) + guarda de login
    ItemRow.tsx           # linha de tarefa/evento/rotina usada no Início, lista e agenda
    TaskForm.tsx, EventForm.tsx
  lib/
    types.ts              # tipos do domínio
    dates.ts              # datas locais YYYY-MM-DD
    recurrence.ts         # próxima data de tarefa repetida
    routine.ts            # sessões de rotina
    agenda.ts             # próximos dias, atrasadas, ocorrências de evento, grade do mês
    reminders.ts          # cálculo dos lembretes
    capture.ts            # separar texto/link + fila offline
    supabase.ts           # cliente do navegador
    db.ts                 # funções de leitura/escrita (finas, sem lógica de datas)
    push.ts               # assinatura de Web Push
    *.test.ts
public/
  sw.js, manifest.webmanifest, icon-192.png, icon-512.png
supabase/
  migrations/0001_schema.sql, 0002_search.sql, 0003_cron.sql
  functions/send-reminders/index.ts
```

## Tipos compartilhados (`src/lib/types.ts`, criados na Task 2)

```ts
export type Repeat =
  | { kind: 'daily' }
  | { kind: 'weekly'; days: number[] }        // 0=dom..6=sáb
  | { kind: 'monthly'; day: number }          // 1..31, ancorado
  | { kind: 'every'; days: number };          // a cada N dias
export type List = { id: string; name: string };
export type Task = { id: string; list_id: string | null; title: string; due_date: string | null; due_time: string | null; done_at: string | null; repeat: Repeat | null; remind_minutes: number | null };
export type EventCategory = 'geral' | 'escola' | 'aniversario';
export type EventItem = { id: string; list_id: string | null; title: string; date: string; time: string | null; yearly: boolean; category: EventCategory; subject: string | null; remind_minutes: number | null };
export type Routine = { id: string; list_id: string | null; title: string; weekdays: number[]; time: string; start_date: string; end_kind: 'date' | 'count' | 'none'; end_date: string | null; session_count: number | null; remind_minutes: number | null };
export type RoutineException = { routine_id: string; original_date: string; new_date: string | null }; // new_date null = pulada
export type InboxItem = { id: string; client_id: string; text: string; url: string | null; created_at: string };
export type LinkItem = { id: string; list_id: string; title: string; url: string };
export type Note = { id: string; list_id: string; title: string; body: string };
export type Account = { id: string; service: string; url: string | null; login: string | null; note: string | null };
export type Session = { routine_id: string; title: string; date: string; time: string; number: number; total: number | null; list_id: string | null };
export type AgendaItem = { kind: 'task' | 'event' | 'routine'; id: string; title: string; time: string | null; list_id: string | null; subtitle: string | null };
export type Day = { date: string; label: string; items: AgendaItem[] };
export type AgendaData = { tasks: Task[]; events: EventItem[]; routines: Routine[]; exceptions: RoutineException[] };
```

---

### Task 1: Projeto, tema e casca do app

**Files:**
- Create: projeto Next.js em `C:\JucaPacoca` (sem sobrescrever `docs/` e `.superpowers/`), `.gitignore` (inclui `.superpowers/`, `.env*.local`), `vitest.config.ts`, `src/app/globals.css`, `src/app/layout.tsx`, `src/components/AppShell.tsx`, `src/lib/dates.ts`
- Test: `src/lib/dates.test.ts`

**Interfaces:**
- Produces (`dates.ts`): `todayISO(now?: Date): string` · `addDaysISO(d: string, n: number): string` · `weekdayOf(d: string): number` · `dayLabel(d: string, today: string): string` ("Hoje" | "Amanhã" | "Segunda"…"Domingo") · `shortDate(d: string): string` ("qui 10") · `longDate(d: string): string` ("terça · 8 de dezembro")
- Produces: `<AppShell>` com os 4 itens de navegação; classes CSS `.card`, `.tag`, `.pill`, `.pill.on`, `.btn`, `.btn-primary`, `.section-label`.

- [ ] **Step 1:** `git init`; `npx create-next-app@latest . --ts --app --src-dir --eslint --no-tailwind --import-alias "@/*"` (se reclamar da pasta não vazia, gere numa pasta temporária e mova os arquivos). `npm i -D vitest fake-indexeddb`; script `"test": "vitest run"`.
- [ ] **Step 2: Teste que falha** — `src/lib/dates.test.ts`:
```ts
expect(todayISO(new Date(2026, 11, 8, 23, 30))).toBe('2026-12-08');
expect(addDaysISO('2026-12-31', 1)).toBe('2027-01-01');
expect(weekdayOf('2026-12-08')).toBe(2);              // terça
expect(dayLabel('2026-12-08', '2026-12-08')).toBe('Hoje');
expect(dayLabel('2026-12-09', '2026-12-08')).toBe('Amanhã');
expect(dayLabel('2026-12-10', '2026-12-08')).toBe('Quinta');
expect(shortDate('2026-12-10')).toBe('qui 10');
expect(longDate('2026-12-08')).toBe('terça · 8 de dezembro');
```
- [ ] **Step 3:** `npm test` → FAIL (módulo não existe).
- [ ] **Step 4:** Implementar `dates.ts` com `new Date(y, m-1, d)` (calendário local) — nunca `Date.parse` de string ISO curta.
- [ ] **Step 5:** `npm test` → PASS.
- [ ] **Step 6:** `globals.css` com os tokens das Global Constraints; `AppShell`: barra inferior fixa com 4 links (`/`, `/listas`, `/agenda`, `/buscar`) abaixo de 768px, menu lateral de 240px a partir de 768px (como T1 do wireframe), item ativo pelo `usePathname()`. `layout.tsx` usa `lang="pt-BR"`, `<meta name="theme-color" content="#14151a">`.
- [ ] **Step 7:** `npm run dev` e abrir `http://localhost:3000` → tela escura com a navegação; em largura 1280 aparece o menu lateral.
- [ ] **Step 8:** Commit `feat: projeto Next.js, tema Noturno e utilitários de data`.

### Task 2: Supabase — esquema, segurança e login

**Files:**
- Create: `supabase/migrations/0001_schema.sql`, `src/lib/types.ts` (conteúdo da seção "Tipos compartilhados"), `src/lib/supabase.ts`, `src/lib/db.ts`, `src/app/login/page.tsx`, `.env.local.example`
- Modify: `src/components/AppShell.tsx` (redireciona para `/login` sem sessão)

**Interfaces:**
- Produces: tabelas abaixo; `supabase` (cliente do navegador, `createBrowserClient` de `@supabase/ssr`); em `db.ts` o padrão `async function listX(): Promise<X[]>` / `saveX(x: Partial<X>): Promise<X>` / `deleteX(id: string)` para cada tabela — as tasks seguintes adicionam as que usam.

- [ ] **Step 1 (manual, a usuária):** criar um projeto gratuito em supabase.com (região São Paulo), copiar URL e anon key para `.env.local` (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`). Em Auth → URL Configuration, adicionar `http://localhost:3000`.
- [ ] **Step 2:** `npm i @supabase/supabase-js @supabase/ssr`; `npx supabase init`; `npx supabase link --project-ref <ref>`.
- [ ] **Step 3:** Escrever `0001_schema.sql`. Toda tabela tem `id uuid primary key default gen_random_uuid()`, `user_id uuid not null default auth.uid() references auth.users on delete cascade`, `created_at timestamptz default now()`, RLS ligada e **uma** política `for all using (user_id = auth.uid()) with check (user_id = auth.uid())`. Colunas:
  - `lists(name text not null)`
  - `inbox(client_id uuid not null unique, text text not null, url text)`
  - `tasks(list_id uuid references lists on delete set null, title text not null, due_date date, due_time time, done_at timestamptz, repeat jsonb, remind_minutes int)`
  - `events(list_id uuid references lists on delete set null, title text not null, date date not null, time time, yearly boolean not null default false, category text not null default 'geral' check (category in ('geral','escola','aniversario')), subject text, remind_minutes int)`
  - `routines(list_id uuid references lists on delete set null, title text not null, weekdays int[] not null, time time not null, start_date date not null, end_kind text not null check (end_kind in ('date','count','none')), end_date date, session_count int, remind_minutes int)`
  - `routine_exceptions(routine_id uuid not null references routines on delete cascade, original_date date not null, new_date date, unique(routine_id, original_date))`
  - `links(list_id uuid not null references lists on delete cascade, title text not null, url text not null)`
  - `notes(list_id uuid not null references lists on delete cascade, title text not null, body text not null default '')`
  - `accounts(service text not null, url text, login text, note text)` — **sem coluna de senha**
  - `push_subscriptions(endpoint text not null unique, p256dh text not null, auth text not null)`
  - `reminders(fire_at timestamptz not null, title text not null, body text not null, url text not null default '/', sent_at timestamptz)` + índice `(fire_at) where sent_at is null`
- [ ] **Step 4:** `npx supabase db push` → migração aplicada sem erro.
- [ ] **Step 5:** `login/page.tsx`: campo de e-mail + botão "Entrar com link no e-mail" (`supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin } })`), mensagem "Confira seu e-mail". `AppShell` checa `supabase.auth.getSession()` e manda para `/login` sem sessão.
- [ ] **Step 6:** Entrar pelo link no navegador → cai no Início vazio. Depois, no painel: Auth → desligar "Allow new users to sign up".
- [ ] **Step 7:** Commit `feat: esquema Supabase com RLS e login por link mágico`.

### Task 3: Regras de repetição e rotinas

**Files:**
- Create: `src/lib/recurrence.ts`, `src/lib/routine.ts`
- Test: `src/lib/recurrence.test.ts`, `src/lib/routine.test.ts`

**Interfaces:**
- Consumes: `dates.ts`, `types.ts`
- Produces: `nextDueDate(repeat: Repeat, current: string, today: string): string` — primeira ocorrência **estritamente depois** de `max(current, today)`. · `routineSessions(r: Routine, ex: RoutineException[], from: string, to: string): Session[]` — sessões com data em `[from, to]`, ordenadas por data. · `routineEndDate(r: Routine, ex: RoutineException[]): string | null` — data da última sessão (`null` se `end_kind = 'none'`).

- [ ] **Step 1: Testes que falham** — `recurrence.test.ts`:
```ts
expect(nextDueDate({ kind: 'daily' }, '2026-12-05', '2026-12-08')).toBe('2026-12-09');      // atrasada concluída hoje
expect(nextDueDate({ kind: 'weekly', days: [1, 4] }, '2026-12-08', '2026-12-08')).toBe('2026-12-10'); // ter → qui
expect(nextDueDate({ kind: 'every', days: 3 }, '2026-12-10', '2026-12-08')).toBe('2026-12-13'); // concluída adiantada
expect(nextDueDate({ kind: 'monthly', day: 31 }, '2027-01-31', '2027-01-31')).toBe('2027-02-28');
expect(nextDueDate({ kind: 'monthly', day: 31 }, '2027-02-28', '2027-02-28')).toBe('2027-03-31'); // não escorrega
```
`routine.test.ts` (fisioterapia seg/qua/sex 07:00 desde 2026-12-01, 18 sessões):
```ts
const fisio: Routine = { id: 'r1', list_id: null, title: 'Fisioterapia', weekdays: [1, 3, 5], time: '07:00', start_date: '2026-12-01', end_kind: 'count', end_date: null, session_count: 18, remind_minutes: 60 };
const s = routineSessions(fisio, [], '2026-12-01', '2026-12-11');
expect(s.map(x => [x.date, x.number])).toEqual([['2026-12-02', 1], ['2026-12-04', 2], ['2026-12-07', 3], ['2026-12-09', 4], ['2026-12-11', 5]]);
expect(s[3].total).toBe(18);
expect(routineEndDate(fisio, [])).toBe('2027-01-11');   // 13 sessões em dez + 01, 04, 06, 08, 11/jan
// pular 09/12 empurra o fim e renumera
const skip = [{ routine_id: 'r1', original_date: '2026-12-09', new_date: null }];
expect(routineSessions(fisio, skip, '2026-12-09', '2026-12-11').map(x => [x.date, x.number])).toEqual([['2026-12-11', 4]]);
expect(routineEndDate(fisio, skip)).toBe('2027-01-13');
// remarcar 09/12 para 10/12 mantém a contagem
const move = [{ routine_id: 'r1', original_date: '2026-12-09', new_date: '2026-12-10' }];
expect(routineSessions(fisio, move, '2026-12-09', '2026-12-10').map(x => [x.date, x.number])).toEqual([['2026-12-10', 4]]);
// fim por data e sem fim
expect(routineEndDate({ ...fisio, end_kind: 'date', end_date: '2026-12-20', session_count: null }, [])).toBe('2026-12-18');
expect(routineEndDate({ ...fisio, end_kind: 'none', session_count: null }, [])).toBeNull();
expect(routineSessions({ ...fisio, end_kind: 'none', session_count: null }, [], '2027-06-01', '2027-06-02')[0].total).toBeNull();
```
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implementar. `routineSessions`: percorre dias de `start_date` em diante; cada dia cujo `weekdayOf` está em `weekdays` é uma sessão original; exceção com `new_date null` a descarta (não conta), com `new_date` a move (conta, na data nova); numera na ordem das datas originais; para quando atingir `session_count` (`count`), passar de `end_date` (`date`) ou passar de `to` (`none`). Devolve só as de `[from, to]`. `total` = `session_count` se `count`, senão `null` (para `date` calcule o total contando as sessões até `end_date`).
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `feat: regras de tarefas repetidas e sessões de rotina`.

### Task 4: Próximos dias, atrasadas e grade do mês

**Files:**
- Create: `src/lib/agenda.ts`
- Test: `src/lib/agenda.test.ts`

**Interfaces:**
- Consumes: `dates.ts`, `routine.ts`, `types.ts`
- Produces: `eventOccursOn(e: EventItem, date: string): boolean` · `itemsOn(date: string, data: AgendaData): AgendaItem[]` (tarefas não concluídas com `due_date = date`, eventos, sessões; com hora primeiro em ordem de hora, depois sem hora; sessão tem `subtitle` "rotina · sessão 4 de 18" ou "rotina") · `buildDays(today: string, n: number, data: AgendaData): Day[]` · `overdueTasks(today: string, tasks: Task[]): Task[]` (não concluídas com `due_date < today`, mais antigas primeiro) · `monthCells(year: number, month: number): { date: string; inMonth: boolean }[]` (semanas completas, começando no domingo).

- [ ] **Step 1: Testes que falham:**
```ts
const task = (o: Partial<Task>): Task => ({ id: 't', list_id: null, title: 'x', due_date: null, due_time: null, done_at: null, repeat: null, remind_minutes: null, ...o });
const today = todayISO(new Date(2026, 11, 8, 23, 30));                 // Review Focus 1
const data = { tasks: [task({ id: 'a', due_date: '2026-12-08' }), task({ id: 'b', due_date: '2026-12-07' })], events: [], routines: [], exceptions: [] };
const days = buildDays(today, 3, data);
expect(days.map(d => d.label)).toEqual(['Hoje', 'Amanhã', 'Quinta']);
expect(days[0].items.map(i => i.id)).toEqual(['a']);
expect(overdueTasks(today, data.tasks).map(t => t.id)).toEqual(['b']);
const niver = { id: 'e', list_id: null, title: 'Aniv.', date: '2024-02-29', time: null, yearly: true, category: 'aniversario', subject: null, remind_minutes: null } as EventItem;
expect(eventOccursOn(niver, '2027-02-28')).toBe(true);                // Review Focus 5
expect(eventOccursOn(niver, '2028-02-29')).toBe(true);
expect(eventOccursOn(niver, '2028-02-28')).toBe(false);
expect(eventOccursOn({ ...niver, yearly: false }, '2027-02-28')).toBe(false);
const cells = monthCells(2026, 12);
expect(cells.length).toBe(35);
expect(cells[0]).toEqual({ date: '2026-11-29', inMonth: false });
expect(cells[2]).toEqual({ date: '2026-12-01', inMonth: true });
```
E um teste de `itemsOn` com evento 08:00, sessão de rotina 07:00 e tarefa sem hora no mesmo dia → ordem `[rotina, evento, tarefa]`.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `feat: próximos dias, atrasadas e grade do mês`.

### Task 5: Anotar rápido com fila offline

**Files:**
- Create: `src/lib/capture.ts`, `src/app/page.tsx` (só o topo por enquanto: data, campo, atalho da caixa)
- Modify: `src/lib/db.ts`
- Test: `src/lib/capture.test.ts`

**Interfaces:**
- Produces: `splitCapture(raw: string): { text: string; url: string | null }` (primeiro `http(s)://…`; texto sem espaços extras; se só havia link, `text` = o link) · `type QueuedCapture = { client_id: string; text: string; url: string | null; created_at: string }` · `enqueueCapture(raw: string): Promise<QueuedCapture>` · `pendingCaptures(): Promise<QueuedCapture[]>` · `flushCaptures(send: (c: QueuedCapture) => Promise<void>): Promise<number>` (envia em ordem, remove cada uma **só depois** de `send` resolver, para no primeiro erro, devolve quantas enviou) · em `db.ts`: `sendCapture(c: QueuedCapture): Promise<void>` (`upsert` em `inbox` com `onConflict: 'client_id', ignoreDuplicates: true`), `countInbox(): Promise<number>`.

- [ ] **Step 1: Testes que falham** (com `import 'fake-indexeddb/auto'`):
```ts
expect(splitCapture('  ver edital https://ex.com/a  ')).toEqual({ text: 'ver edital', url: 'https://ex.com/a' });
expect(splitCapture('https://ex.com')).toEqual({ text: 'https://ex.com', url: 'https://ex.com' });
// Review Focus 2: falha no meio não perde nem duplica
await enqueueCapture('a'); await enqueueCapture('b'); await enqueueCapture('c');
const sent: string[] = [];
let fail = true;
const send = async (c: QueuedCapture) => { if (c.text === 'b' && fail) throw new Error('offline'); sent.push(c.client_id); };
expect(await flushCaptures(send)).toBe(1);
expect((await pendingCaptures()).map(c => c.text)).toEqual(['b', 'c']);
fail = false;
expect(await flushCaptures(send)).toBe(2);
expect(new Set(sent).size).toBe(3);
expect(await pendingCaptures()).toEqual([]);
```
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** `npm i idb-keyval`; implementar (uma chave `captures` com o array; `client_id = crypto.randomUUID()`).
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Início (topo): `longDate(todayISO())`, campo "Anotar…" + botão "+" (`aria-label="Adicionar"`). Ao enviar: `enqueueCapture` → limpa o campo na hora → `flushCaptures(sendCapture)` em segundo plano. Também chama `flushCaptures` ao abrir o app e no evento `online`. Atalho "Sem lista ainda" com contador = `countInbox()` + `pendingCaptures().length`.
- [ ] **Step 6:** No navegador, DevTools → Network → Offline, anotar 2 coisas, voltar Online → as 2 aparecem na tabela `inbox` (painel do Supabase), uma vez cada.
- [ ] **Step 7:** Commit `feat: anotar rápido com fila offline`.

### Task 6: Caixa "Sem lista ainda" e formulários

**Files:**
- Create: `src/app/caixa/page.tsx`, `src/components/TaskForm.tsx`, `src/components/EventForm.tsx`, `src/app/rotinas/nova/page.tsx`
- Modify: `src/lib/db.ts`

**Interfaces:**
- Consumes: `routineEndDate` (Task 3), `nextDueDate` não é usado aqui.
- Produces (`db.ts`): `listInbox()`, `deleteInbox(id)`, `listLists()`, `saveList(l)`, `saveTask(t)`, `saveEvent(e)`, `saveRoutine(r)`, `saveLink(l)`, `saveNote(n)`, `saveAccount(a)`. `<TaskForm initial onSave>` (título, lista, data opcional, hora opcional, repetição: nenhuma / todo dia / dias da semana / todo mês / a cada N dias, aviso: nenhum / na hora / 15 min / 1 h / 1 dia antes). `<EventForm initial onSave>` (título, lista, data, hora opcional, categoria Geral/Escola/Aniversário, matéria quando Escola, "repetir todo ano", aviso: nenhum / na hora / 1 h / 1 dia / 3 dias antes).

- [ ] **Step 1:** Caixa como C2 do wireframe: mostra **um** item por vez (o mais antigo) em destaque e os próximos embaixo. Escolha do tipo em pílulas: **Tarefa, Evento, Rotina, Link, Anotação, Conta**. Escolha da lista em pílulas (+ "nova" cria lista na hora). O texto do item pré-preenche o título; o link pré-preenche a URL.
  - Tarefa/Evento → `TaskForm`/`EventForm` ali mesmo.
  - Rotina → `/rotinas/nova?inbox=<id>` (o formulário apaga o item ao salvar).
  - Link/Anotação → exige lista; Conta → serviço = texto, URL = link.
  - Ao salvar: grava o novo registro e `deleteInbox(id)`; passa para o próximo. Botão "Apagar" descarta.
- [ ] **Step 2:** `rotinas/nova` como C3: nome, dias (7 botões redondos D S T Q Q S S), horário, começa, termina (Numa data / Depois de N sessões / Sem fim), aviso (15 min / 1 h antes / Na véspera), lista. Mostra "Última sessão: <longDate>" ao vivo com `routineEndDate`. `?id=` carrega para editar.
- [ ] **Step 3:** No navegador: anotar "Fisioterapia seg/qua/sex", transformar em rotina com 18 sessões a partir de 01/12 → aparece "Última sessão: segunda · 11 de janeiro"; anotar um link e transformar em link da lista "Samaúma" → a caixa esvazia.
- [ ] **Step 4:** Commit `feat: caixa Sem lista ainda e formulários de tarefa, evento e rotina`.

### Task 7: Início completo

**Files:**
- Modify: `src/app/page.tsx`, `src/lib/db.ts`
- Create: `src/components/ItemRow.tsx`

**Interfaces:**
- Consumes: `buildDays`, `overdueTasks` (Task 4), `nextDueDate` (Task 3)
- Produces: `loadAgendaData(): Promise<AgendaData>` em `db.ts` (com cache: grava o resultado em `localStorage['juca:agenda']`; se a busca falhar, devolve o cache — atende "sem internet mostra a última versão"). `completeTask(t: Task, today: string): Promise<void>` — com `repeat`: atualiza `due_date = nextDueDate(...)`; sem `repeat`: `done_at = now()`. `<ItemRow item onComplete?>` — tarefa com caixinha (`<button aria-label="Concluir">`), evento/rotina com horário em etiqueta, nome da lista em etiqueta.

- [ ] **Step 1:** Início como C1/T1: seção **Atrasadas** (só se houver), depois `buildDays(todayISO(), 3, data)`; no tablet (≥768px) os 3 dias em colunas lado a lado. Dia vazio mostra "Nada por aqui".
- [ ] **Step 2:** No navegador: tarefa repetida "Tirar o lixo do banheiro" a cada 2 dias com data de hoje → concluir → ela sai de Hoje e aparece daqui a 2 dias. Tarefa com data de ontem aparece em Atrasadas.
- [ ] **Step 3:** Commit `feat: Início com atrasadas e próximos 3 dias`.

### Task 8: Listas e projeto

**Files:**
- Create: `src/app/listas/page.tsx`, `src/app/listas/[id]/page.tsx`
- Modify: `src/lib/db.ts`

**Interfaces:**
- Produces (`db.ts`): `listTasksByList(listId)`, `listLinks(listId)`, `listNotes(listId)`, `renameList(id, name)`, `deleteList(id)`, `deleteTask/deleteLink/deleteNote(id)`.

- [ ] **Step 1:** `/listas` como C4: listas com contagem ("6 tarefas · 4 links"), "+ Nova lista", seção **Rotinas ativas** (rotinas cuja `routineEndDate` ≥ hoje ou sem fim, com "4/18" = número da última sessão já passada / total), seção Guardados → "Minhas contas".
- [ ] **Step 2:** `/listas/[id]` como C5/T2: abas Tarefas / Links / Anotações no celular; três colunas no tablet. Tarefas mostram também as sem data e as concluídas recolhidas ("Concluídas (3)"). Links abrem em nova aba. Anotação: título + texto livre, salvar ao sair do campo. Menu da lista: renomear / apagar (confirmação "Apagar a lista e os links e anotações dela? As tarefas ficam sem lista.").
- [ ] **Step 3:** No navegador: criar Samaúma, adicionar tarefa, link e anotação; renomear; recarregar → tudo continua lá.
- [ ] **Step 4:** Commit `feat: listas e página de projeto`.

### Task 9: Agenda

**Files:**
- Create: `src/app/agenda/page.tsx`
- Modify: `src/lib/db.ts`

**Interfaces:**
- Consumes: `monthCells`, `itemsOn`, `eventOccursOn` (Task 4), `routineSessions` (Task 3), `loadAgendaData` (Task 7)
- Produces (`db.ts`): `saveRoutineException(e: RoutineException)`, `deleteEvent(id)`, `deleteRoutine(id)`.

- [ ] **Step 1:** Agenda como C6/T3: mês com setas ‹ ›, hoje destacado, marcas por dia — evento = quadrado cheio, rotina = círculo vazado (formas diferentes, não só cor). Filtros: Tudo / Escola / Rotinas / Aniversários. Tocar no dia lista `itemsOn(date)` embaixo (celular) ou ao lado (tablet). Botão "+ Novo" abre escolha Evento / Rotina.
- [ ] **Step 2:** Tocar numa sessão de rotina oferece **Pular esta sessão** / **Remarcar** (escolhe data) → `saveRoutineException`. Tocar num evento abre `EventForm` para editar/apagar.
- [ ] **Step 3:** No navegador: pular a sessão de 09/12 da fisioterapia → 09/12 perde a marca e a rotina em Listas passa a terminar em 13/01.
- [ ] **Step 4:** Commit `feat: agenda do mês com filtros e exceções de rotina`.

### Task 10: Busca e Minhas contas

**Files:**
- Create: `supabase/migrations/0002_search.sql`, `src/app/buscar/page.tsx`, `src/app/contas/page.tsx`
- Modify: `src/lib/db.ts`

**Interfaces:**
- Produces: função SQL `search_all(q text) returns table(kind text, id uuid, title text, subtitle text, list_id uuid)` (`security invoker`, então RLS vale) · `search(q: string): Promise<SearchResult[]>` em `db.ts` com `type SearchResult = { kind: 'conta' | 'tarefa' | 'evento' | 'rotina' | 'link' | 'anotacao' | 'lista' | 'caixa'; id: string; title: string; subtitle: string | null; list_id: string | null }` · `listAccounts()`, `deleteAccount(id)`.

- [ ] **Step 1:** `0002_search.sql`: `create extension if not exists unaccent;` função `immutable` `norm(t text) = lower(unaccent(coalesce(t,'')))`; `search_all` faz `union all` das tabelas comparando `norm(campo) like '%' || norm(q) || '%'` em: contas (service, login, note), tarefas (title), eventos (title, subject), rotinas (title), links (title, url), anotações (title, body), listas (name), caixa (text, url). `subtitle`: login da conta, nome da lista, data, URL. Limite 50. `npx supabase db push`.
- [ ] **Step 2:** `/buscar` como C7: campo com foco automático, busca 250 ms depois de parar de digitar (mínimo 2 letras), resultados agrupados por tipo com o nome do grupo ("Contas", "Tarefas"…), "4 resultados". Tocar abre o lugar do item (lista, agenda no dia, contas). Sem resultado: "Nada encontrado para “x”".
- [ ] **Step 3:** `/contas` como C8: aviso fixo "**Sem senhas aqui.** Elas ficam no gerenciador de senhas do Google ou no Bitwarden."; linhas com serviço, login e observação, botão ↗ (`aria-label="Abrir <serviço>"`) quando há URL; adicionar/editar/apagar com campos Serviço, Link, Login usado, Observação — nenhum outro.
- [ ] **Step 4:** No navegador: cadastrar conta "Lattes" (login "CPF"), tarefa "Atualizar Lattes" e anotação com "calculo" → buscar "lattes" acha as duas primeiras; buscar "cálculo" acha a anotação.
- [ ] **Step 5:** Commit `feat: busca única e inventário de contas`.

### Task 11: Avisos no celular

**Files:**
- Create: `src/lib/reminders.ts`, `src/lib/push.ts`, `public/sw.js`, `supabase/functions/send-reminders/index.ts`, `supabase/migrations/0003_cron.sql`
- Modify: `src/lib/db.ts`, `src/app/layout.tsx` (registra `/sw.js`), `src/app/page.tsx` (cartão "Ativar avisos" enquanto não houver permissão)
- Test: `src/lib/reminders.test.ts`

**Interfaces:**
- Consumes: `routineSessions` (Task 3), `eventOccursOn` (Task 4)
- Produces: `type ReminderDraft = { fire_at: string; title: string; body: string; url: string }` · `computeReminders(now: Date, horizonDays: number, data: AgendaData): ReminderDraft[]` — para cada tarefa não concluída com data, cada ocorrência de evento e cada sessão de rotina dentro de `[hoje, hoje + horizonDays]` **que tenha `remind_minutes`**: momento = data + hora local (sem hora → 09:00) − `remind_minutes`; descarta os que já passaram de `now`; `fire_at` em ISO UTC; `body` = "hoje às 07:00" / "amanhã às 08:00" / "qui 10 às 08:00" / "hoje" (sem hora). · `syncReminders(): Promise<void>` em `db.ts` (apaga lembretes não enviados com `fire_at > now()` e insere `computeReminders(new Date(), 60, await loadAgendaData())`) — chamado ao abrir o app e depois de qualquer save/delete de tarefa, evento, rotina ou exceção. · `enablePush(): Promise<'ok' | 'denied' | 'unsupported'>` em `push.ts`.

- [ ] **Step 1: Testes que falham:**
```ts
const now = new Date(2026, 11, 8, 10, 0);
const data: AgendaData = {
  tasks: [], exceptions: [],
  events: [{ id: 'p', list_id: null, title: 'Prova de cálculo', date: '2026-12-10', time: '08:00', yearly: false, category: 'escola', subject: 'Cálculo', remind_minutes: 3 * 24 * 60 }],
  routines: [{ id: 'r1', list_id: null, title: 'Fisioterapia', weekdays: [1, 3, 5], time: '07:00', start_date: '2026-12-01', end_kind: 'count', end_date: null, session_count: 18, remind_minutes: 60 }],
};
const r = computeReminders(now, 3, data);
expect(r.find(x => x.title === 'Prova de cálculo')).toBeUndefined();      // 07/12 08:00 já passou
expect(r.filter(x => x.title === 'Fisioterapia').map(x => x.fire_at)).toEqual([new Date(2026, 11, 9, 6, 0).toISOString(), new Date(2026, 11, 11, 6, 0).toISOString()]);
expect(r.find(x => x.title === 'Fisioterapia')!.body).toBe('amanhã às 07:00');
```
e um caso de tarefa sem hora com `remind_minutes: 0` → `fire_at` às 09:00 locais.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implementar `computeReminders` e `syncReminders`.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Chaves VAPID: `npx web-push generate-vapid-keys`; pública em `.env.local` (`NEXT_PUBLIC_VAPID_PUBLIC_KEY`); privada e pública como secrets da função (`npx supabase secrets set VAPID_PUBLIC_KEY=… VAPID_PRIVATE_KEY=… VAPID_SUBJECT=mailto:<e-mail dela>`).
- [ ] **Step 6:** `push.ts`: `Notification.requestPermission()`, `registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey })`, grava em `push_subscriptions` (upsert por `endpoint`). `sw.js`: `push` → `showNotification(title, { body, data: { url }, icon: '/icon-192.png' })`; `notificationclick` → foca janela aberta ou abre `data.url`.
- [ ] **Step 7:** Edge Function `send-reminders` (Deno, `npm:web-push`, cliente com service role): seleciona `reminders` com `sent_at is null and fire_at <= now()`, envia para todas as `push_subscriptions` da usuária, marca `sent_at = now()`; resposta 404/410 do push apaga a assinatura. Exige header `Authorization: Bearer <CRON_SECRET>` (secret). Deploy: `npx supabase functions deploy send-reminders --no-verify-jwt`.
- [ ] **Step 8:** `0003_cron.sql`: `create extension if not exists pg_cron; create extension if not exists pg_net;` e `cron.schedule('send-reminders', '* * * * *', $$ select net.http_post(url := '<URL da função>', headers := jsonb_build_object('Authorization', 'Bearer <CRON_SECRET>')) $$);` — a URL e o segredo entram pelo Vault do Supabase (`vault.decrypted_secrets`), não escritos no arquivo. `npx supabase db push`.
- [ ] **Step 9:** No Chrome do computador: ativar avisos, criar evento daqui a 3 minutos com aviso "na hora", fechar a aba → notificação chega em até 1 minuto da hora; clicar abre o Juca.
- [ ] **Step 10:** Commit `feat: avisos por Web Push com lembretes agendados`.

### Task 12: Instalável e no ar

**Files:**
- Create: `public/manifest.webmanifest`, `public/icon-192.png`, `public/icon-512.png` (provisórios: "JP" em branco sobre `#6343e0`)
- Modify: `public/sw.js` (cache), `src/app/layout.tsx` (`<link rel="manifest">`)

- [ ] **Step 1:** Manifest: `name` "Juca Paçoca", `short_name` "Juca", `start_url` "/", `display` "standalone", `background_color`/`theme_color` `#14151a`, `lang` "pt-BR", ícones 192 e 512 (`purpose: "any maskable"`).
- [ ] **Step 2:** `sw.js`: navegações com rede primeiro e cópia em cache como reserva; arquivos estáticos de `/_next/static/` com cache primeiro. (Os dados já têm a reserva do `localStorage` da Task 7.)
- [ ] **Step 3:** `npm run build && npm start` → Lighthouse (aba Application) mostra o app como instalável; modo Offline → o Início abre com os dados da última visita e anotar continua funcionando.
- [ ] **Step 4:** Commit `feat: PWA instalável com reserva offline`.
- [ ] **Step 5 (manual, a usuária, depois de revisar):** publicar na Vercel (importar o repositório, colar as variáveis do `.env.local`), adicionar a URL da Vercel em Auth → URL Configuration do Supabase, abrir no Chrome do celular e do tablet → "Adicionar à tela inicial" → "Ativar avisos".
