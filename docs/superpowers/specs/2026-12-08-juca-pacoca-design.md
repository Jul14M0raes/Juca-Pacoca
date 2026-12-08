# Juca Paçoca — Documento de design

Data: 2026-12-08 · Status: aguardando aprovação

Wireframe de referência (telas de celular e tablet/notebook, em cinza):
https://claude.ai/artifact/515muXQ1uTAs1Xf8ztTZQZ

Rascunhos de estilo visual (fase de descoberta): `.superpowers/brainstorm/` nesta pasta.

---

## 1. Intenção: por que existe

A dona do sistema usa hoje várias ferramentas ao mesmo tempo: Google Tarefas (tarefas de projetos, escola e vida), Google Agenda (provas, eventos, aniversários), uma planilha (gastos), além de Obsidian e Notion. Com tudo espalhado, ela esquece onde anotou algo, ou se chegou a anotar, e perde coisas.

O Juca Paçoca é **o único lugar** onde ela anota e consulta a vida pessoal. Sucesso é nunca mais pensar "onde foi que eu coloquei isso?": bateu a dúvida, abriu o Juca, achou.

É um sistema **pessoal**: uma usuária só, feito sob medida para ela, da interface às funções. Não é produto e não terá outros usuários.

## 2. Objetivos, não-objetivos e anti-objetivos

**Objetivos**
- Anotar algo em menos de 5 segundos no celular, sem precisar decidir onde vai.
- Ver num relance o que vem nos próximos 3 dias: tarefas, eventos, rotinas e contas.
- Receber aviso no celular antes de datas importantes, mesmo com o app fechado.
- Achar qualquer coisa já registrada com uma busca só.
- Substituir de vez o Google Tarefas e o Google Agenda. O Juca começa do zero: **não há importação** (decisão da usuária).

**Não-objetivos (por enquanto)**
- Controle financeiro completo (orçamento, categorias de gasto, saldo). Na parte financeira entram só **contas fixas** e **assinaturas**.
- Colaboração, compartilhamento ou múltiplos usuários.
- App nas lojas (Play Store/App Store).
- Notas ricas estilo Obsidian/Notion na fase 1.

**Anti-objetivos (fracasso mesmo que "funcione")**
- O Juca ficar pesado ou burocrático de usar. Se anotar exigir mais passos que o Google Tarefas, ela volta para lá.
- Virar mais uma ferramenta **ao lado** das outras em vez de substituí-las. Por isso não há sincronização nem importação do Google.
- **Guardar senhas.** O inventário de contas registra só o serviço e o login usado. Senhas ficam num gerenciador de verdade (Google Password Manager ou Bitwarden).
- Perder uma anotação por falta de internet.

## 3. Restrições

- **Aparelhos:** celular e tablet Android. Uso principal no celular, depois no tablet; notebook ocasional. Navegador de referência: Chrome Android.
- **Formato:** PWA instalável ("adicionar à tela inicial"), sem loja.
- **Sincronia:** o que se anota num aparelho aparece no outro.
- **Custo:** perto de zero por mês. Planos gratuitos sempre que possível.
- **Idioma:** português do Brasil, datas e moeda em formato brasileiro (R$ 1.234,56; 08/12/2026).
- **Fuso horário:** os lembretes têm que disparar na hora local dela. O fuso é guardado no perfil, a partir do aparelho.

## 4. Abordagens consideradas

| Abordagem | Prós | Contras |
|---|---|---|
| **A · PWA + Supabase** *(escolhida)* | Um serviço cobre dados (Postgres), login, arquivos e tarefas agendadas. Busca textual nativa do Postgres. IA da fase 3 (pgvector) no mesmo lugar. Plano gratuito sobra para uma pessoa. | Projeto gratuito "dorme" após 7 dias sem uso (uso diário evita). Funcionamento sem internet precisa ser programado. |
| B · PWA + Firebase | Offline pronto; notificações fortes no Android. | Lembretes agendados exigem plano pago (cartão obrigatório). Busca textual fraca, e busca é o problema nº 1. |
| C · Servidor próprio (PocketBase em VPS) | Controle total. | R$ 25–40/mês; backup, atualização e queda do servidor por conta dela. |

**Escolha da usuária: A (Supabase).** Motivo: busca, lembretes e IA futura num só serviço, de graça, sem manter servidor.

## 5. O que foi decidido

### 5.1 Fases

| Fase | Conteúdo |
|---|---|
| **1 · Núcleo** | Anotar rápido + caixa "Sem lista ainda"; tarefas, eventos e rotinas; listas/projetos com links e anotações; Início com próximos 3 dias; Agenda com avisos; calendário escolar; busca única; inventário de contas; PWA instalável com notificações. |
| **2 · Guardar e controlar** | Assinaturas + simulação; contas a pagar (contas fixas com vencimento); certificados; compartilhar do Android para o Juca; revisão semanal. |
| **3 · Cérebro** | Notas + perguntas em linguagem natural sobre tudo que foi guardado (RAG). |

O plano de implementação cobre a **fase 1**. As fases 2 e 3 estão descritas para que o modelo de dados não as impeça.

### 5.2 Os tipos de coisa que existem

O sistema separa claramente quatro tipos de anotação com tempo:

- **Tarefa:** algo para fazer. Tem caixinha de concluir. Data opcional; lista opcional. Sem data, não aparece nos próximos 3 dias, só na lista dela.
  - **Tarefa que se repete (fase 1):** ex.: "tirar o lixo do banheiro". Repetição todo dia, em certos dias da semana, todo mês ou a cada N dias. Ao concluir, a próxima ocorrência aparece com a nova data. Diferença para rotina: tarefa repetida **se conclui** e não tem fim definido nem contagem de sessões.
- **Evento:** acontece numa data (e opcionalmente hora). Sem caixinha. Tem aviso configurável (ex.: 3 dias antes). Pode repetir **todo ano** (aniversários).
- **Rotina:** algo que se repete por um período, como fisioterapia seg/qua/sex às 7h. Tem dias da semana, horário, início, fim (numa data, após N sessões, ou sem fim), aviso e lista. Cada ocorrência aparece no dia certo, mostra "sessão 4 de 18", e a rotina some da agenda quando termina. Não é tarefa (não se "conclui") nem evento (não é uma data só).
- **Conta fixa (fase 2):** vence todo mês num dia; valor pode variar (fica em branco e é perguntado ao marcar "Paguei"). Aparece no Início e na Agenda.
- **Assinatura (fase 2):** valor mensal, dia de renovação, ativa/inativa. Renovação aparece na Agenda (não no Início).

**Decisões do Claude após a revisão (a usuária pode corrigir):**
- **Tarefa atrasada não some.** Tarefa com data passada e não concluída aparece numa seção **"Atrasadas"** no topo do Início até ser concluída ou remarcada.
- **Rotina pode pular ou remarcar uma sessão.** Cada exceção (pulada ou movida para outra data) é guardada. "Depois de N sessões" conta só as sessões que acontecem; se ela pula uma, a última data anda para frente e o "sessão X de N" se ajusta.

### 5.3 Listas e projetos

- Listas são da usuária: ela cria, renomeia e apaga. Nenhuma vem pronta. Exemplos reais: Samaúma e Leduc (projetos), Vida (área).
- **Projeto = lista de tarefas + links + anotações.** Sem etapas, sem gráfico de progresso. Qualquer lista pode ter links e anotações; não há tipo separado "projeto".
- A caixa **"Sem lista ainda"** recebe tudo que foi anotado rápido. Depois, uma anotação por vez, ela escolhe o tipo (tarefa, evento, rotina), a lista e, se quiser, a data.
- **Decisões do Claude após a revisão:**
  - O campo do Início ("Anotar…") **sempre** joga o texto na caixa "Sem lista ainda", como texto cru (mais um link, se houver). Na fase 1 não há leitura automática de datas no texto ("dentista amanhã 15h"); isso mantém a captura offline simples e à prova de falha.
  - Ao organizar um item da caixa, além de tarefa, evento e rotina, ele pode virar **link** ou **anotação** de uma lista, ou uma **conta** no inventário. Assim a caixa já serve para o "compartilhar do Android" da fase 2, que vai mandar links para lá.

### 5.4 Telas (ver wireframe)

Celular: C1 Início · C2 Sem lista ainda · C3 Nova rotina · C4 Listas · C5 Projeto · C6 Agenda · C7 Busca · C8 Minhas contas · C9 Assinaturas · C10 Certificados · C11 Contas a pagar.
Tablet deitado / notebook: T1 Início · T2 Listas e projeto · T3 Agenda · T4 Dinheiro.

- Navegação do celular: barra inferior com **Início, Listas, Agenda, Dinheiro, Buscar**. Minhas contas e Certificados ficam dentro de Listas.
- Tablet/notebook: menu lateral com as mesmas seções e as listas embaixo; os 3 dias aparecem lado a lado em colunas.
- **Início:** campo "Nova tarefa…" + botão "+" no topo; atalho para a caixa "Sem lista ainda" com contador; próximos 3 dias (Hoje, Amanhã, depois o nome do dia), misturando tarefas (com caixinha), eventos e rotinas (com horário) e contas a vencer.
- **Agenda:** mês com marcações distintas para evento, rotina e conta/assinatura vencendo; filtros (Tudo, Escola, Rotinas, Dinheiro, Aniversários); toque num dia lista o que há nele.
- **Busca:** um campo; resultados agrupados por tipo (contas, tarefas, links, eventos, certificados…).

### 5.5 Visual

- Direção escolhida: **"Noturno"** — fundo escuro, cartões discretos com borda fina, **um** roxo de destaque. Sem faixa colorida na lateral dos cartões.
- O wireframe em cinza define estrutura, não cores.
- Áreas de toque ≥ 44px; contraste de texto AA.

### 5.6 Calendário escolar

Na fase 1, é o recurso de eventos com uma **etiqueta de matéria** e o filtro "Escola" na Agenda (provas, entregas de trabalho). Grade de aulas semanal fica fora até ela pedir.

### 5.7 Inventário de contas

Cada item: nome do serviço, link, login usado (e-mail, CPF, usuário, "entra com Google"), observação. **Nunca senha** — nem campo para isso. Tela mostra o aviso "Sem senhas aqui".

### 5.8 Importação do Google

Fora do escopo (decisão da usuária). O Juca começa vazio.

### 5.9 Avisos (notificações)

- Web Push via service worker da PWA, com chaves VAPID.
- Uma tarefa agendada no Supabase (pg_cron) chama uma função (Edge Function) a cada minuto, que envia os avisos vencidos.
- Fase 1: avisos de eventos, rotinas e tarefas com data. Fase 2: contas a pagar e renovação de assinaturas.

### 5.10 Sem internet

- Anotar rápido funciona sem internet: a anotação fica numa fila no aparelho e sobe quando a conexão volta. **Nenhuma anotação pode se perder.**
- O Início e a Agenda mostram a última versão carregada quando não há conexão.
- Edição completa sem internet (mexer em listas, concluir tarefas offline) fica a critério do construtor, desde que a captura nunca falhe.

### 5.11 Stack

- **Interface:** React com Next.js, PWA (confirmado pela usuária; ela pode mexer no código depois, então o código deve ser simples e legível, sem abstrações desnecessárias).
- **Dados, login, arquivos, agendamento:** Supabase (Postgres + Auth + Storage + pg_cron + Edge Functions). Row Level Security por usuária.
- **Busca:** busca textual do Postgres com configuração em português e sem diferença de acentos.
- **Hospedagem da interface:** plano gratuito (ex.: Vercel).

### 5.12 Fase 2 e 3 (resumo para não fechar portas)

- **Assinaturas:** total por mês e por ano; liga/desliga por assinatura para simular cancelamento; projeção de 6, 12 e 24 meses; "e se eu assinar…?"; aviso antes da cobrança.
- **Contas a pagar:** ver 5.2; resumo "falta pagar no mês" e "X de Y pagas".
- **Certificados:** arquivo (PDF ou foto), nome, instituição, data, carga horária; filtro por ano; total de horas (para atualizar o Lattes).
- **Compartilhar do Android:** Web Share Target — texto/link compartilhado de outro app cai em "Sem lista ainda".
- **Revisão semanal:** um lembrete semanal para esvaziar a caixa e olhar a semana.
- **Fase 3:** anotações e links entram num índice semântico (pgvector) para perguntas em linguagem natural.

## 6. Deixado para o construtor

- Estrutura exata das tabelas, nomes e migrações.
- Como representar ocorrências de rotinas (gerar na hora ou materializar).
- Estratégia de cache/offline além da regra "captura nunca falha".
- Bibliotecas de UI, de datas e de PWA.
- Método de login (link mágico por e-mail ou Google), desde que só ela entre.
- Formato exato das notificações e o que acontece ao tocar nelas.
