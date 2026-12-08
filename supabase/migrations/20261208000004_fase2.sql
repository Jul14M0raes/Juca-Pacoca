-- Juca Paçoca: fase 2 — contas a pagar, assinaturas e certificados.

-- Conta fixa: vence todo mês no dia due_day (31 vira o último dia em meses curtos).
create table bills (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  name text not null,
  due_day int not null check (due_day between 1 and 31),
  amount numeric(12,2), -- null = valor varia; é perguntado ao marcar "Paguei"
  remind_days int, -- avisar N dias antes; null = sem aviso
  active boolean not null default true,
  unique (id, user_id) -- alvo da chave composta de bill_payments
);

create table bill_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  bill_id uuid not null,
  month date not null, -- primeiro dia do mês pago
  amount numeric(12,2),
  unique (bill_id, month),
  -- Chave composta: um pagamento só aponta para conta da mesma usuária.
  foreign key (bill_id, user_id) references bills (id, user_id) on delete cascade
);

-- Assinatura: start_date marca o dia (e o mês, se anual) da cobrança.
create table subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  name text not null,
  amount numeric(12,2) not null,
  yearly boolean not null default false,
  start_date date not null,
  active boolean not null default true,
  remind_days int
);

create table certificates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  name text not null,
  institution text,
  date date not null,
  hours numeric(6,2),
  file_path text -- caminho no bucket "certificados": <user_id>/<arquivo>
);

do $$
declare t text;
begin
  foreach t in array array['bills','bill_payments','subscriptions','certificates']
  loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy "dona" on %I for all using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
  end loop;
end $$;

-- Arquivos dos certificados: bucket privado, cada usuária só mexe na própria pasta.
insert into storage.buckets (id, name, public) values ('certificados', 'certificados', false) on conflict (id) do nothing;
create policy "certificados da dona" on storage.objects for all to authenticated
  using (bucket_id = 'certificados' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'certificados' and (storage.foldername(name))[1] = auth.uid()::text);

-- Busca única passa a achar contas a pagar, assinaturas e certificados.
create or replace function public.search_all(q text)
returns table(kind text, id uuid, title text, subtitle text, list_id uuid)
language sql stable security invoker
set search_path = ''
as $$
  with n as (select public.norm(q) as q)
  select * from (
    select 'conta', a.id, a.service, a.login, null::uuid from public.accounts a, n
      where strpos(public.norm(a.service) || ' ' || public.norm(a.login) || ' ' || public.norm(a.note), n.q) > 0
    union all
    select 'tarefa', t.id, t.title, coalesce(l.name, to_char(t.due_date, 'DD/MM/YYYY')), t.list_id
      from public.tasks t left join public.lists l on l.id = t.list_id, n
      where t.done_at is null and strpos(public.norm(t.title), n.q) > 0
    union all
    select 'evento', e.id, e.title, to_char(e.date, 'YYYY-MM-DD'), e.list_id from public.events e, n
      where strpos(public.norm(e.title) || ' ' || public.norm(e.subject), n.q) > 0
    union all
    select 'rotina', r.id, r.title, l.name, r.list_id
      from public.routines r left join public.lists l on l.id = r.list_id, n
      where strpos(public.norm(r.title), n.q) > 0
    union all
    select 'link', k.id, k.title, k.url, k.list_id from public.links k, n
      where strpos(public.norm(k.title) || ' ' || public.norm(k.url), n.q) > 0
    union all
    select 'anotacao', o.id, o.title, l.name, o.list_id
      from public.notes o join public.lists l on l.id = o.list_id, n
      where strpos(public.norm(o.title) || ' ' || public.norm(o.body), n.q) > 0
    union all
    select 'lista', l.id, l.name, null, l.id from public.lists l, n
      where strpos(public.norm(l.name), n.q) > 0
    union all
    select 'caixa', i.id, i.text, i.url, null from public.inbox i, n
      where strpos(public.norm(i.text) || ' ' || public.norm(i.url), n.q) > 0
    union all
    select 'conta_pagar', b.id, b.name, 'vence dia ' || b.due_day, null from public.bills b, n
      where strpos(public.norm(b.name), n.q) > 0
    union all
    select 'assinatura', s.id, s.name, case when s.active then 'ativa' else 'cancelada' end, null from public.subscriptions s, n
      where strpos(public.norm(s.name), n.q) > 0
    union all
    select 'certificado', c.id, c.name, coalesce(c.institution || ' · ', '') || to_char(c.date, 'YYYY'), null from public.certificates c, n
      where strpos(public.norm(c.name) || ' ' || public.norm(c.institution), n.q) > 0
  ) r
  limit 50
$$;
