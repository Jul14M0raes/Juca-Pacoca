# Nova identidade e navegação — plano

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Execução nesta sessão, sem commits (só quando a Julia pedir).

**Goal:** aplicar no app as cores, a Geist, a barra A, o botão ＋ e Arquivos.
**Architecture:** só interface; reaproveita TaskForm, EventForm, `dialog.sheet` e as rotas atuais.
**Tech Stack:** Next 16.5 (ler `node_modules/next/dist/docs/`), CSS em `globals.css`.
**Spec:** `docs/superpowers/specs/2026-12-13-nova-identidade-design.md`

## Global Constraints

- Cores exatamente as da tabela do spec; avisos e cores de lista não mudam.
- Sem dependência nova, sem rota nova, sem mudança de banco.
- Área de toque mínima de 44px.

## Review Focus

- Sem internet: "Anotar…" no ＋ continua guardando; Tarefa/Evento mostram erro sem perder o texto.
- Salvar pelo ＋ atualiza a tela que está aberta.
- "Gasto" estando já em Dinheiro, em outra aba: volta para Mês e foca o campo.
- "Anotação" estando já em Anotações: abre a nota nova.
- Celular deitado e tablet: o trilho rola e o ＋ aparece.

## Tarefas

1. **Cores e letra** — `globals.css` (tokens, h1 32px, Geist Mono em números), `layout.tsx` (`next/font/google` Geist e Geist_Mono; `themeColor`), `ThemeToggle.tsx`, `public/manifest.webmanifest`.
2. **Casca** — `AppShell.tsx` (barra A, folha "Mais", trilho com "+ Novo"), `NewSheet.tsx` (criar), `?abrir=` em Anotações e `?gasto=` em Dinheiro.
3. **Telas** — `ArquivosHead.tsx` nas três páginas; tirar "Guardados" de Listas e o campo "Anotar…" do Início; linha acima dos títulos.
4. **Conferir** — `npm test`, `npx tsc --noEmit`, `npm run lint`, `npm run build`, e olhar no navegador em 375px e 1280px.
