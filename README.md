# Juca Paçoca

Sistema pessoal de organização (PWA). Design: `docs/superpowers/specs/`, plano: `docs/superpowers/plans/`.

```
npm install
npm run dev     # http://localhost:3000
npm test        # testes das regras de datas
```

## Avisos (Web Push) — configurar uma vez

1. Troque `TROQUE-PELO-SEU-EMAIL` em `.env.functions.local` pelo seu e-mail (os serviços de push usam como contato).
2. `npx supabase secrets set --env-file .env.functions.local`
3. `npx supabase functions deploy send-reminders --no-verify-jwt`
4. No SQL Editor do Supabase, guarde no Vault a URL da função e o mesmo `CRON_SECRET`:
   ```sql
   select vault.create_secret('https://wyzuykyuzwohyuzjlsiy.supabase.co/functions/v1/send-reminders', 'send_reminders_url');
   select vault.create_secret('<CRON_SECRET do .env.functions.local>', 'cron_secret');
   ```
5. `npx supabase db push --remote` (aplica a busca e o agendamento a cada minuto).

## Fase 2 (dinheiro, certificados, compartilhar)

- `npx supabase db push --remote` também cria as tabelas da fase 2 e o bucket privado `certificados`.
- **Compartilhar do Android:** só aparece na lista de apps depois que o Juca estiver publicado (HTTPS, ex.: Vercel) e instalado na tela inicial.
- **Revisão semanal:** aviso todo domingo às 18:00 para esvaziar "Sem lista ainda".
