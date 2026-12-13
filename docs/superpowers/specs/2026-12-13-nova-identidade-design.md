# Nova identidade e navegação

Só interface. Desenho: artefato de telas, fileira N0–N6
(https://claude.ai/artifact/515muXQ1uTAs1Xf8ztTZQZ).

## Por quê

Dar mais identidade ao app, deixar o celular mais moderno e separar o que fica guardado.

## O que muda

**Cores** (só os valores das variáveis em `globals.css`, mais `themeColor` e o manifest)

| | Claro | Escuro |
|---|---|---|
| Fundo | #F5F7FA | #111821 |
| Superfície | #FFFFFF | #192330 |
| Secundária | #E9EEF5 | #253346 |
| Primária | #315FAD | #82A9EE |
| Texto | #202B3C | #E8EDF5 |

As cores de aviso (atraso, dinheiro que entra, feriado, leitura) e as cores das listas não mudam.

**Letra:** Geist no texto, Geist Mono em números, datas, horas e valores (via `next/font`).
Títulos de tela em 32px, com a data ou uma linha curta acima.

**Celular (barra A):** barra flutuante com Início · Listas · ＋ · Agenda · Mais.
"Mais" abre uma folha com Arquivos, Dinheiro, Projetos, Buscar e Tema.

**Botão ＋:** folha "Novo" com o campo "Anotar…" já focado (Enter guarda em "Sem lista ainda") e:

- Tarefa e Evento: o formulário que já existe, dentro da folha.
- Gasto: abre Dinheiro com o campo de gasto focado.
- Anotação: cria a anotação e abre em Arquivos.

O campo "Anotar…" sai do topo do Início.

**Arquivos:** Anotações, Certificados e Minhas contas, com três abas no topo para alternar.
"Guardados" sai de Listas e "Anotações" sai do menu.

**Tablet e notebook:** o menu lateral continua, com botão "+ Novo" no topo e itens
Início, Listas, Agenda, Dinheiro, Projetos, Arquivos.

## Fora

Banco de dados, conectores, fluxos das telas além dos listados e as opções de barra B e C.

## Caminhos considerados

- **A (escolhida):** ＋ no meio; nada aperta, mas Dinheiro fica a dois toques.
- **B:** cinco abas e ＋ no canto; o botão cobre parte da lista.
- **C:** dock com Arquivos; Dinheiro e Projetos sem lugar fixo.

## A cargo de quem implementa

Arquivos não ganha rota nova: as três telas atuais ficam onde estão e dividem o mesmo
cabeçalho de abas. A folha usa o `<dialog class="sheet">` que o app já tem.
