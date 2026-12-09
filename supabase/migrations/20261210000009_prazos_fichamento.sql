-- Prazos importantes nos eventos e fichamento de leitura nas anotações.

-- Prazo: contagem regressiva no Início e avisos 30, 7 e 1 dia antes.
alter table events add column deadline boolean not null default false;

-- Fichamento: dados da referência ({authors, year, doi, url, use}); null = anotação comum.
alter table notes add column ref jsonb check (ref is null or jsonb_typeof(ref) = 'object');

-- Busca: o fichamento também é procurado pelos autores, DOI e "o que usar".
create or replace function public.search_all(q text)
returns table(kind text, id uuid, title text, subtitle text, list_id uuid)
language sql stable security invoker
set search_path = ''
as $$
  with n as (select public.norm(q) as q)
  select * from (
    select 'conta', a.id, a.service, a.login, null::uuid from public.accounts a, n
      where strpos(public.norm(a.service) || ' ' || public.norm(a.login) || ' ' || public.norm(a.note), n.q) > 0
    union all
    select 'tarefa', t.id, t.title, coalesce(l.name, to_char(t.due_date, 'DD/MM/YYYY')), t.list_id
      from public.tasks t left join public.lists l on l.id = t.list_id, n
      where t.done_at is null and strpos(public.norm(t.title), n.q) > 0
    union all
    select 'evento', e.id, e.title, to_char(e.date, 'YYYY-MM-DD'), e.list_id from public.events e, n
      where strpos(public.norm(e.title) || ' ' || public.norm(e.subject), n.q) > 0
    union all
    select 'rotina', r.id, r.title, l.name, r.list_id
      from public.routines r left join public.lists l on l.id = r.list_id, n
      where strpos(public.norm(r.title), n.q) > 0
    union all
    select 'link', k.id, k.title, k.url, k.list_id from public.links k, n
      where strpos(public.norm(k.title) || ' ' || public.norm(k.url), n.q) > 0
    union all
    select 'anotacao', o.id, o.title, l.name, o.list_id
      from public.notes o left join public.lists l on l.id = o.list_id, n
      where strpos(public.norm(o.title) || ' ' || public.norm(o.body) || ' ' || public.norm(coalesce(o.ref::text, '')), n.q) > 0
    union all
    select 'lista', l.id, l.name, null, l.id from public.lists l, n
      where strpos(public.norm(l.name), n.q) > 0
    union all
    select 'caixa', i.id, i.text, i.url, null from public.inbox i, n
      where strpos(public.norm(i.text) || ' ' || public.norm(i.url), n.q) > 0
    union all
    select 'conta_pagar', b.id, b.name, 'vence dia ' || b.due_day, null from public.bills b, n
      where strpos(public.norm(b.name), n.q) > 0
    union all
    select 'assinatura', s.id, s.name, case when s.active then 'ativa' else 'cancelada' end, null from public.subscriptions s, n
      where strpos(public.norm(s.name), n.q) > 0
    union all
    select 'certificado', c.id, c.name, coalesce(c.institution || ' · ', '') || to_char(c.date, 'YYYY'), null from public.certificates c, n
      where strpos(public.norm(c.name) || ' ' || public.norm(c.institution), n.q) > 0
  ) r
  limit 50
$$;
