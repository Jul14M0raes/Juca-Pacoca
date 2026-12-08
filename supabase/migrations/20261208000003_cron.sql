-- A cada minuto, o banco chama a Edge Function send-reminders.
-- A URL e o segredo ficam no Vault (nunca neste arquivo). Antes de aplicar, rode uma vez no SQL Editor:
--   select vault.create_secret('https://<projeto>.supabase.co/functions/v1/send-reminders', 'send_reminders_url');
--   select vault.create_secret('<o mesmo CRON_SECRET da função>', 'cron_secret');
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

select cron.schedule('send-reminders', '* * * * *', $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'send_reminders_url'),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')
    ),
    body := '{}'::jsonb
  )
$$);

-- Lembretes enviados há mais de 30 dias não servem para nada.
select cron.schedule('limpa-lembretes', '0 4 * * *', $$
  delete from public.reminders where sent_at < now() - interval '30 days'
$$);
