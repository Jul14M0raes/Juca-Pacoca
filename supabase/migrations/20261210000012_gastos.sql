-- Gastos avulsos: registro rápido ("uber 18,50"); cada um sai do "hoje tenho".
create table expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  date date not null default current_date,
  description text not null,
  amount numeric(12,2) not null check (amount > 0),
  category text not null default 'outros'
);
create index expenses_user_date on expenses (user_id, date desc);
alter table expenses enable row level security;
create policy "dona" on expenses for all using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on expenses to authenticated;
