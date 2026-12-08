# Juca Paçoca — Interface: kanban, cores e Aqua Splash

Data: 2026-12-08 · Aprovado pela usuária ("Isso ai, deixe a interface bem legal").

## Intenção
Deixar a interface mais agradável e útil: tarefas de cada projeto num quadro kanban, etiquetas com cor de verdade (sem cara de "gerado por IA") e o roxo trocado pela Cor do Ano Pantone anunciada este mês, **Aqua Splash** (14-4812, tela ≈ #85CED1).

## Abordagens
- **A · Etapas dentro de cada projeto (escolhida):** colunas *A fazer · Fazendo · Feito* na página de cada lista. Precisa de um campo de etapa na tarefa.
- B · Uma coluna por projeto: quadro único, arrastar entre listas. Descartada: não mostra em que pé cada tarefa está, e a separação por projeto já existe nas listas.

## Decisões
- **Etapa:** `tasks.status` = `todo` | `doing` (padrão `todo`). "Feito" continua sendo `done_at`. Tarefa repetida levada para Feito pula para a próxima data e volta para A fazer.
- **Mover:** botões ‹ › em cada cartão (funcionam no toque do Android) e arrastar com o mouse no notebook. Concluir pelo quadradinho continua igual.
- **Feito:** mostra as 15 concluídas mais recentes.
- **Layout:** celular — colunas lado a lado com rolagem horizontal e encaixe; abas Quadro · Links · Anotações. Tablet — quadro na largura toda, links e anotações embaixo em duas colunas.
- **Cor das listas:** `lists.color`, escolhida na página da lista entre 8 tons de paleta própria, terrosos e dessaturados (argila, ocre, sálvia, céu, lavanda, rosa, areia, grafite). Sem cor escolhida, a lista recebe uma fixa pelo id. Etiqueta = ponto + nome, fundo com 14% da cor, sem borda, sem degradê, sem brilho.
- **Tema:** neutros puxados para um cinza-azulado frio que combina com o aqua; destaque `#85CED1` com texto escuro (`#0d2e30`) nos botões, porque texto branco sobre ele não passa em contraste.
- **Onde aparecem as cores:** etiqueta de lista no Início e no quadro, ponto colorido na tela Listas e no seletor de lista.

## Fora do escopo
Etapas personalizadas, quadro único com todos os projetos, cor por etiqueta livre.
