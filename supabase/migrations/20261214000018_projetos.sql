-- Projetos e vitrine de oportunidades (editais, competições, prêmios).

-- Lista com resumo = projeto.
alter table lists add column about text;

-- Perfil: uma linha por usuária, lido pelo Claude antes de cada busca.
create table profile (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  about text not null default '',
  interests text not null default '',
  region_order text not null default 'Rondônia, Norte, Brasil, Fora',
  avoid text not null default '',
  last_search_at timestamptz,
  last_search_new int check (last_search_new is null or last_search_new >= 0)
);
alter table profile enable row level security;
create policy "dona" on profile for all using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on profile to authenticated;

-- Oportunidades. O mesmo link (já normalizado) não entra duas vezes, nem depois de descartado.
create table opportunities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  list_id uuid references lists on delete set null,
  title text not null,
  kind text not null check (kind in ('edital', 'competicao', 'premio', 'outro')),
  org text,
  region text not null check (region in ('ro', 'norte', 'brasil', 'fora')),
  url text not null check (url like 'https://%'),
  deadline date,
  value text,
  requirements jsonb not null default '[]' check (jsonb_typeof(requirements) = 'array'),
  why text not null default '',
  status text not null default 'nova' check (status in ('nova', 'interesse', 'descartada')),
  discard_reason text,
  checked_on date not null default current_date,
  task_id uuid references tasks on delete set null,
  unique (user_id, url)
);
alter table opportunities enable row level security;
create policy "dona" on opportunities for all using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on opportunities to authenticated;
