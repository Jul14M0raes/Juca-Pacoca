-- Busca única: um campo procura em tudo, sem diferenciar acento nem maiúscula ("calculo" acha "cálculo").
create extension if not exists unaccent with schema extensions;

-- unaccent não é immutable; esta casca com dicionário fixo é, e pode ser usada em índices no futuro.
create or replace function public.norm(t text) returns text
language sql immutable parallel safe
set search_path = ''
as $$ select lower(extensions.unaccent('extensions.unaccent'::regdictionary, coalesce(t, ''))) $$;

-- security invoker: roda com as permissões de quem chama, então o RLS "dona" continua valendo.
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
      from public.notes o join public.lists l on l.id = o.list_id, n
      where strpos(public.norm(o.title) || ' ' || public.norm(o.body), n.q) > 0
    union all
    select 'lista', l.id, l.name, null, l.id from public.lists l, n
      where strpos(public.norm(l.name), n.q) > 0
    union all
    select 'caixa', i.id, i.text, i.url, null from public.inbox i, n
      where strpos(public.norm(i.text) || ' ' || public.norm(i.url), n.q) > 0
  ) r
  limit 50
$$;
