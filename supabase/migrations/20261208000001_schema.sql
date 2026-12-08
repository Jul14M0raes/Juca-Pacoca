-- Juca Paçoca: esquema da fase 1.
-- Toda tabela pertence a uma usuária (user_id) e só ela enxerga as próprias linhas (RLS).

create table lists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  name text not null
);

create table inbox (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  client_id uuid not null unique, -- gerado no aparelho: reenviar não duplica
  text text not null,
  url text
);

create table tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  list_id uuid references lists on delete set null,
  title text not null,
  due_date date,
  due_time time,
  done_at timestamptz,
  repeat jsonb, -- {kind:'daily'} | {kind:'weekly',days:[..]} | {kind:'monthly',day:n} | {kind:'every',days:n}
  remind_minutes int
);

create table events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  list_id uuid references lists on delete set null,
  title text not null,
  date date not null,
  time time,
  yearly boolean not null default false,
  category text not null default 'geral' check (category in ('geral', 'escola', 'aniversario')),
  subject text,
  remind_minutes int
);

create table routines (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  list_id uuid references lists on delete set null,
  title text not null,
  weekdays int[] not null, -- 0 = domingo ... 6 = sábado
  time time not null,
  start_date date not null,
  end_kind text not null check (end_kind in ('date', 'count', 'none')),
  end_date date,
  session_count int,
  remind_minutes int
);

create table routine_exceptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  routine_id uuid not null references routines on delete cascade,
  original_date date not null,
  new_date date, -- null = sessão pulada
  unique (routine_id, original_date)
);

create table links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  list_id uuid not null references lists on delete cascade,
  title text not null,
  url text not null
);

create table notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  list_id uuid not null references lists on delete cascade,
  title text not null,
  body text not null default ''
);

-- Inventário de contas: de propósito, NÃO existe coluna de senha.
create table accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  service text not null,
  url text,
  login text,
  note text
);

create table push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  endpoint text not null unique,
  p256dh text not null,
  auth text not null
);

create table reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  fire_at timestamptz not null,
  title text not null,
  body text not null,
  url text not null default '/',
  sent_at timestamptz
);
create index reminders_pending on reminders (fire_at) where sent_at is null;

-- Segurança: cada usuária só vê e mexe no que é dela.
do $$
declare t text;
begin
  foreach t in array array['lists','inbox','tasks','events','routines','routine_exceptions','links','notes','accounts','push_subscriptions','reminders']
  loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy "dona" on %I for all using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
  end loop;
end $$;
