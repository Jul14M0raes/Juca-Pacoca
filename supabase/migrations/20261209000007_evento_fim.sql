-- Evento de vários dias: último dia (null = evento de um dia só).
alter table events add column end_date date check (end_date is null or end_date >= date);
