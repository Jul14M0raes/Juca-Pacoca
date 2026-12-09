-- Certificado pode não ter data (alguns só dizem o ano, ou nada).
alter table certificates alter column date drop not null;
