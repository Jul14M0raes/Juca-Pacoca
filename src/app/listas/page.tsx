'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { listColor } from '@/lib/board';
import { routineEndDate, routineSessions } from '@/lib/routine';
import { addDaysISO, todayISO } from '@/lib/dates';
import { countsByList, coverUrls, listLists, loadAgendaData, saveList } from '@/lib/db';
import type { AgendaData, List } from '@/lib/types';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export default function Listas() {
  const [lists, setLists] = useState<List[] | null>(null);
  const [counts, setCounts] = useState<Record<string, { tasks: number; links: number }>>({});
  const [agenda, setAgenda] = useState<AgendaData | null>(null);
  const [error, setError] = useState('');
  const [covers, setCovers] = useState<Record<string, string>>({});

  useEffect(() => {
    listLists().then((ls) => {
      setLists(ls);
      coverUrls(ls.flatMap((l) => (l.cover_path ? [l.cover_path] : []))).then(setCovers).catch(() => {});
    }).catch(() => setError('Sem conexão: não deu para carregar as listas.'));
    countsByList().then(setCounts).catch(() => {});
    loadAgendaData().then(setAgenda).catch(() => {});
  }, []);

  async function create() {
    const name = prompt('Nome da nova lista')?.trim();
    if (!name) return;
    const l = await saveList({ name });
    setLists((ls) => [...(ls ?? []), l].sort((a, b) => a.name.localeCompare(b.name)));
  }

  const today = todayISO();
  const active = (agenda?.routines ?? []).flatMap((r) => {
    const end = routineEndDate(r, agenda!.exceptions);
    if (end !== null && end < today) return [];
    const past = routineSessions(r, agenda!.exceptions, r.start_date, addDaysISO(today, -1));
    const done = past.length ? Math.max(...past.map((s) => s.number)) : 0;
    const total = r.end_kind === 'none' ? null : routineSessions(r, agenda!.exceptions, r.start_date, end!)[0]?.total ?? null;
    return [{ r, progress: total ? `${done}/${total}` : `${done} feitas` }];
  });

  return (
    <>
      <h1>Listas</h1>
      {error && <p role="alert" style={{ color: 'var(--danger)' }}>{error}</p>}
      <div className="tiles" style={{ margin: '12px 0' }}>
        {lists?.map((l) => {
          const c = counts[l.id] ?? { tasks: 0, links: 0 };
          return (
            <Link key={l.id} href={`/listas/${l.id}`} className="tile" style={{ '--c': listColor(l) } as React.CSSProperties}>
              {l.cover_path && covers[l.cover_path]
                // eslint-disable-next-line @next/next/no-img-element -- foto já compactada no envio; link assinado do Supabase
                ? <img className="tile-cover" src={covers[l.cover_path]} alt="" />
                : <span className="tile-cover tile-blank" aria-hidden="true">{l.name.slice(0, 1).toUpperCase()}</span>}
              <span className="tile-body">
                <span className="row" style={{ gap: 8 }}><span className="dot" aria-hidden="true" /><strong>{l.name}</strong></span>
                <span className="sub">{plural(c.tasks, 'tarefa', 'tarefas')} · {plural(c.links, 'link', 'links')}</span>
              </span>
            </Link>
          );
        })}
        <button type="button" className="btn btn-dashed tile-new" onClick={create}>+ Nova lista</button>
      </div>

      {active.length > 0 && (
        <>
          <h2 className="section-label">Rotinas ativas</h2>
          <div style={{ display: 'grid', gap: 8, marginBottom: 20 }}>
            {active.map(({ r, progress }) => (
              <Link key={r.id} href={`/rotinas/nova?id=${r.id}`} className="card row" style={{ justifyContent: 'space-between' }}>
                <span>{r.title}</span><span className="tag event">{progress}</span>
              </Link>
            ))}
          </div>
        </>
      )}

      <h2 className="section-label">Guardados</h2>
      <div style={{ display: 'grid', gap: 8 }}>
        <Link href="/contas" className="card" style={{ display: 'block' }}>Minhas contas</Link>
        <Link href="/certificados" className="card" style={{ display: 'block' }}>Certificados</Link>
      </div>
    </>
  );
}
