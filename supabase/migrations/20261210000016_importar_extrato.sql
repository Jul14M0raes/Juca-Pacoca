-- Lançamento importado do extrato guarda o N° do documento: importar de novo não duplica.
alter table expenses add column import_ref text;
alter table incomes add column import_ref text;
create unique index expenses_import_ref on expenses (user_id, import_ref);
create unique index incomes_import_ref on incomes (user_id, import_ref);
