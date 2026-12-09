-- Categorias de gasto criadas pela dona. O gasto guarda o id dela em expenses.category
-- (as categorias do app continuam com as chaves fixas: mercado, comida, ...).
create table expense_categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  name text not null check (length(trim(name)) > 0),
  keywords text not null default ''
);
create unique index expense_categories_nome on expense_categories (user_id, lower(name));
alter table expense_categories enable row level security;
create policy "dona" on expense_categories for all using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on expense_categories to authenticated;
