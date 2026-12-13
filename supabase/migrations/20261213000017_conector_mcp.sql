-- Conector do Claude (MCP): tokens emitidos pelo servidor OAuth 2.1 do Supabase Auth trazem o claim
-- client_id; os do próprio app (login com senha) não. Política restritiva: soma-se ao "dona" com E,
-- então um app conectado por OAuth não lê nem mexe nestas tabelas, mesmo agindo como a dona.
--   accounts: inventário de logins.
--   push_subscriptions: endereços de push dos aparelhos.
create policy "fora do conector" on accounts as restrictive for all
  using ((auth.jwt() ->> 'client_id') is null) with check ((auth.jwt() ->> 'client_id') is null);
create policy "fora do conector" on push_subscriptions as restrictive for all
  using ((auth.jwt() ->> 'client_id') is null) with check ((auth.jwt() ->> 'client_id') is null);
