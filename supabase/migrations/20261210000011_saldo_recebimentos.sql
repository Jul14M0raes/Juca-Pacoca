-- "Hoje tenho": saldo atual da conta, atualizado à mão (✎) ou sozinho no Paguei/Recebi.
create table money_balance (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  amount numeric(12,2) not null,
  updated_at timestamptz not null default now()
);

-- Entrada marcada como recebida num mês (como bill_payments, para as contas).
alter table incomes add constraint incomes_id_user unique (id, user_id);
create table income_receipts (
  income_id uuid not null,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  month date not null check (extract(day from month) = 1),
  amount numeric(12,2),
  created_at timestamptz not null default now(),
  primary key (income_id, month),
  foreign key (income_id, user_id) references incomes (id, user_id) on delete cascade
);

alter table money_balance enable row level security;
alter table income_receipts enable row level security;
create policy "dona" on money_balance for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "dona" on income_receipts for all using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on money_balance, income_receipts to authenticated;

-- Soma ou tira do saldo numa conta só no banco (sem ler e regravar do aparelho).
-- Sem saldo informado ainda, não faz nada: o "hoje tenho" começa quando a dona digita.
create or replace function public.adjust_balance(delta numeric)
returns void language sql security invoker set search_path = '' as $$
  update public.money_balance set amount = amount + delta, updated_at = now() where user_id = auth.uid()
$$;
grant execute on function public.adjust_balance(numeric) to authenticated;
