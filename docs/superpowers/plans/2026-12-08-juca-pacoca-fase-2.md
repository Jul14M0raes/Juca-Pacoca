# Juca Paçoca — Fase 2 (Guardar e controlar)

**Spec:** `docs/superpowers/specs/2026-12-08-juca-pacoca-design.md` (5.1, 5.2, 5.4, 5.9, 5.12).
Pedido da usuária: "coloca todas as funções" da fase 2. Fase 3 (RAG) fica de fora: precisa escolher um provedor de IA pago.

## Dados — `supabase/migrations/20261208000004_fase2.sql`
- `bills` (conta fixa): name, due_day 1..31, amount (null = varia), remind_days (null = sem aviso), active.
- `bill_payments`: bill_id, month (1º dia do mês), amount, paid_at; único por (bill_id, month).
- `subscriptions`: name, amount, yearly (false = mensal), start_date (âncora do dia de cobrança), active, remind_days.
- `certificates`: name, institution, date, hours, file_path (Storage, bucket privado `certificados`, pasta = user_id).
- RLS "dona" em todas; `search_all` passa a achar contas a pagar, assinaturas e certificados.

## Lógica — `src/lib/money.ts` (+ `money.test.ts`)
- `billDueDate(bill, y, m)`: dia 31 vira o último dia do mês.
- `monthKey(date)` → `YYYY-MM-01`; `isPaid(bill, payments, date)`.
- `subscriptionOccursOn(sub, date)`: mensal no dia da âncora (ajustado ao fim do mês), anual no mesmo dia/mês; nunca antes da âncora; só ativas.
- `monthlyCost(subs)`: mensal + anual/12. Projeção = mensal × 6/12/24.
- `billsSummary(bills, payments, y, m)`: total, pagas, falta pagar.

## Integrações
- `AgendaData` ganha `bills`, `subscriptions`, `payments` (opcionais: cache antigo continua valendo).
- `itemsOn`: contas no dia do vencimento (subtítulo "paga" ou valor); assinaturas no dia da cobrança. Início esconde assinaturas (5.2).
- Início: conta do mês vencida e não paga aparece em "Atrasadas"; botão "Paguei" pergunta o valor quando ele varia.
- `computeReminders`: conta não paga e renovação de assinatura avisam `remind_days` antes, às 09:00; revisão semanal todo domingo 18:00 → `/caixa`.
- Agenda: filtro "Dinheiro", marca própria no mês; tocar em conta/assinatura abre `/dinheiro`.
- Telas: `/dinheiro` (contas a pagar + assinaturas com simulação), `/certificados` (arquivo, filtro por ano, total de horas), `/compartilhar` (Web Share Target → caixa).
- Navegação: Início, Listas, Agenda, Dinheiro, Buscar. Certificados dentro de Listas.

## Verificação
`npm test`, `npx tsc --noEmit`, `npx eslint`, `npm run build`; revisão final por um revisor novo.
