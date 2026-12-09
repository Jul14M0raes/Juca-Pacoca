-- Checklist dentro da tarefa e entradas de dinheiro (bolsa, salário, avulsos).

-- Checklist: lista de {text, done}; null = sem checklist.
alter table tasks add column checklist jsonb check (checklist is null or jsonb_typeof(checklist) = 'array');

-- Entrada: mensal (do mês de "date" até o de "end_date", se houver) ou avulsa (só no mês de "date").
create table incomes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  name text not null,
  amount numeric(12,2) not null check (amount >= 0),
  monthly boolean not null default true,
  date date not null,
  end_date date check (end_date is null or end_date >= date)
);
alter table incomes enable row level security;
create policy "dona" on incomes for all using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on incomes to authenticated;
