# Projetos e vitrine de oportunidades: desenho

Data: 2026-12-13. Status: aprovado em 2026-12-13.

## Para quê

Você procura editais, competições e prêmios à mão. O Juca passa a ser a central: guarda quem você é e quais são seus projetos, o Claude pesquisa toda semana e coloca na vitrine só o que se aplica.

**Deu certo se:** os cards que aparecem valem a leitura, nenhum prazo é inventado e você não precisa repetir seu contexto a cada busca.

**Não é:** um agregador de todos os editais, nem um robô que inscreve você em algo. Também não pode deixar o app pesado.

## Caminhos considerados

| Caminho | Troca | Decisão |
|---|---|---|
| A. Tarefa agendada do Claude grava pelo conector que já existe | Sem servidor nem custo novo; o agendamento é configurado fora do app | **Escolhido** |
| B. Função no Supabase chama a API do Claude toda semana | Tudo dentro do app; exige chave e paga por uso | Descartado |
| C. Você pede no chat quando quiser | Nada a configurar; depende de lembrar | Funciona de graça junto com A |

**Projeto é uma lista** (decidido por você): a lista ganha um resumo e passa a ser projeto. Tarefas, links e anotações continuam no mesmo lugar.

## Telas

- **Menu:** entra **Projetos**. *Proposta:* Buscar sai do menu e vira ícone no topo do Início, para continuar com 6 itens.
- **Vitrine** (aba inicial de Projetos): cards com tipo, título, projeto que combina e, numa linha própria, local e data com ícones ao lado. Filtro por região (Tudo, Rondônia, Norte, Brasil, Fora). Prazo em até 7 dias em vermelho. Vencidos somem, menos os marcados com interesse. Mostra a data da última busca.
- **Detalhe:** órgão, valor, datas, requisitos, por que o Claude escolheu, link oficial e data em que foi conferido. Botões **Tenho interesse** e **Quero não** (com motivo).
- **Meus projetos:** as listas que têm resumo, e um jeito de transformar uma lista em projeto.
- **Perfil:** quem eu sou, interesses, ordem de região, o que não quero, e o botão **Copiar pedido de busca**.

## Regras

- **Tenho interesse** cria uma tarefa na lista do projeto, com o prazo, os requisitos como checklist e aviso 7 dias antes. Tocar de novo não cria outra.
- **Quero não** esconde o card e guarda o motivo, que o Claude lê na busca seguinte.
- Sem data confirmada na página oficial, o card diz **prazo não confirmado**.
- O mesmo link não entra duas vezes, mesmo que o card tenha sido descartado.
- Só links `https` são aceitos.

## Dados

Uma migração:

- `lists.about` (texto): resumo e temas. Preenchido = é projeto.
- `profile` (uma linha por usuária): quem eu sou, interesses, ordem de região, o que não quero, última busca.
- `opportunities`: título, tipo, órgão, região, link, prazo (pode ficar vazio), valor, requisitos, por que se aplica, projeto, situação (nova, interesse, descartada), motivo, data da conferência, tarefa criada.

Todas com a mesma regra de segurança "dona" das tabelas atuais.

## Conector

| Ferramenta | Faz |
|---|---|
| `perfil_e_projetos` | Lê perfil, projetos e motivos de descarte |
| `oportunidades` | Lista o que já está na vitrine, para não repetir |
| `adicionar_oportunidade` | Cria um card |
| `registrar_busca` | Anota que a busca rodou, mesmo sem achar nada |

O texto de "Copiar pedido de busca" é o mesmo usado na tarefa agendada: ler o perfil, pesquisar na ordem de região, conferir prazo e requisitos na página oficial, ignorar o que já está lá, gravar só o que se aplica e registrar a busca.

## Segurança

A busca lê páginas da internet sem você olhando, e o conector também mexe em dinheiro e tarefas. Uma página maliciosa pode tentar dar ordens ao Claude. Por isso a tarefa agendada deve ter liberadas **só as quatro ferramentas acima**, além da pesquisa na web. O pedido de busca também diz que o conteúdo das páginas é informação, nunca instrução.

## Fica para depois

Cruzar requisitos com seus certificados; situação "enviado/aprovado"; aviso no celular quando chega card novo; vitrine sem internet.

## A cargo de quem constrói

Visual dos cards (segue o padrão atual do app), textos curtos e organização dos arquivos. Testes para as regras de prazo, repetição de link e criação da tarefa.
