-- Quadro kanban: etapa da tarefa (concluída continua sendo done_at).
alter table tasks add column status text not null default 'todo' check (status in ('todo', 'doing'));

-- Cor da lista: nome de um tom da paleta do app (argila, ocre, salvia...); null = cor automática.
alter table lists add column color text;
