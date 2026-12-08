-- Projetos novos do Supabase não liberam tabelas para a API automaticamente.
-- Libera só para quem está logada (authenticated); o RLS "dona" continua decidindo quais linhas.
-- Visitante sem login (anon) segue sem acesso nenhum.
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant execute on function public.search_all(text) to authenticated;
grant execute on function public.norm(text) to authenticated;

-- Tabelas criadas em migrações futuras já nascem liberadas do mesmo jeito.
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
