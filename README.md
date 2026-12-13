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

## Conector do Claude (MCP)

O app serve um servidor MCP em `/mcp`. O Claude lê e atualiza listas, tarefas, agenda, anotações e dinheiro
agindo como você: o login é o do próprio Juca, pelo servidor OAuth 2.1 do Supabase Auth, e o RLS "dona" vale
para tudo. O servidor não guarda chave de serviço. Nada apaga dados, e o inventário de contas e os endereços de
push ficam bloqueados para tokens do conector (migração `..._conector_mcp.sql`).

Ferramentas: `agenda`, `buscar`, `listas`, `ver_lista`, `anotacoes`, `caixa_de_entrada`, `dinheiro`, `gastos`,
`capturar`, `criar_lista`, `criar_tarefa`, `atualizar_tarefa`, `mover_tarefa`, `criar_evento`, `criar_anotacao`,
`acrescentar_na_anotacao`, `registrar_gasto`, `marcar_conta_paga`, e as quatro da vitrine (abaixo).

Configurar uma vez:

1. No painel do Supabase, **Authentication > OAuth Server**: ligue o servidor OAuth, ponha `/oauth/consent` como
   caminho de autorização (o Site URL tem que ser o endereço publicado do Juca) e ligue o registro dinâmico de clientes.
2. Opcional, recomendado: chaves de assinatura assimétricas (**Settings > JWT Keys**), para o `/mcp` conferir o token
   sem chamar o Auth a cada requisição.
3. `npx supabase db push --remote` (aplica a política "fora do conector").
4. Publique o app. No Claude: **Configurações > Conectores > Adicionar conector personalizado**, com a URL
   `https://<endereço do Juca>/mcp`. Entre com usuário e senha do Juca e aprove na tela "Conectar ao Juca Paçoca?".

Notas:

- As regras de datas usam a hora local; o servidor fixa `America/Porto_Velho` (`src/lib/mcp/tz.ts`).
- Depois de gravar algo com data, o servidor refaz os avisos dos próximos 60 dias, como o app faz no aparelho.
  Gasto e "Paguei" mexem no "hoje tenho" pelo mesmo `adjust_balance`.
- Testar local: `npx @modelcontextprotocol/inspector` apontando para `http://localhost:3000/mcp`.

### Busca semanal de oportunidades (aba Projetos)

O Claude preenche a vitrine de editais, competições e prêmios com quatro ferramentas: `perfil_e_projetos`,
`oportunidades`, `adicionar_oportunidade` e `registrar_busca`. Elas estão no `/mcp` e também **sozinhas** em
`/mcp/busca`, para a busca, que lê páginas da internet sem você olhando, não alcançar dinheiro nem tarefas.

1. `npx supabase db push --remote` (migração `..._projetos.sql`: perfil, oportunidades e o resumo das listas).
   Aplique **antes** de publicar o app: as telas já pedem a coluna `lists.about`.
2. No Claude, adicione outro conector personalizado, "Juca Busca", com a URL `https://<endereço do Juca>/mcp/busca`
   (mesmo login).
3. No app, preencha **Projetos > Perfil** e toque em **Copiar pedido de busca**.
4. No Claude, crie uma tarefa agendada semanal com esse pedido, liberando **só** o conector Juca Busca e a
   pesquisa na web (o conector Juca Paçoca completo fica desligado nela).
