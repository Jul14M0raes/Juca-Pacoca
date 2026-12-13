'use client';
import { useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useState } from 'react';
import { ArquivosHead } from '@/components/ArquivosHead';
import { NoteCard } from '@/components/NoteCard';
import { Pills } from '@/components/Pills';
import { listColor } from '@/lib/board';
import { deleteNote, listAllNotes, listLists, moveNote, saveNote } from '@/lib/db';
import type { List, Note } from '@/lib/types';

const norm = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const NONE = 'sem-lista';
const READS = 'leituras';

// Todas as anotações num lugar só: filtro por lista, busca e edição na hora.
export default function AnotacoesPage() {
  return <Suspense><Anotacoes /></Suspense>;
}

function Anotacoes() {
  const [notes, setNotes] = useState<Note[] | null>(null);
  const [lists, setLists] = useState<List[]>([]);
  const [filter, setFilter] = useState<string>('todas');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const [ns, ls] = await Promise.all([listAllNotes(), listLists()]);
      setNotes(ns); setLists(ls);
    } catch {
      setError('Sem conexão: não deu para carregar as anotações.');
    }
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- carrega do Supabase ao abrir
  useEffect(() => { load(); }, [load]);

  // Vindo do botão +: abre a anotação recém-criada.
  const abrir = useSearchParams().get('abrir');
  useEffect(() => {
    if (!abrir) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- o pedido vem do endereço
    setOpen(abrir); setFilter('todas'); setQ('');
    load();
  }, [abrir, load]);

  const run = async (fn: () => Promise<unknown>) => {
    setError('');
    try { await fn(); await load(); } catch { setError('Não salvou. Confira a conexão e tente de novo.'); }
  };

  const byId = Object.fromEntries(lists.map((l) => [l.id, l]));
  const term = norm(q.trim());
  const shown = (notes ?? []).filter((n) =>
    (filter === 'todas' || (filter === READS ? !!n.ref : filter === NONE ? !n.list_id : n.list_id === filter)) &&
    (!term || norm(`${n.title} ${n.body} ${Object.values(n.ref ?? {}).join(' ')}`).includes(term)));

  async function create(reading = false) {
    const list_id = filter === 'todas' || filter === NONE || filter === READS ? null : filter;
    setError('');
    try {
      const n = await saveNote({ list_id, title: reading ? 'Novo fichamento' : 'Nova anotação', body: '', ref: reading ? {} : null });
      await load();
      setOpen(n.id);
    } catch {
      setError('Não salvou. Confira a conexão e tente de novo.');
    }
  }

  return (
    <>
      <ArquivosHead on="/anotacoes" />
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <div className="row" style={{ gap: 8 }}>
          <button type="button" className="btn" onClick={() => create(true)}>+ Fichamento</button>
          <button type="button" className="btn btn-primary" onClick={() => create()}>+ Nova</button>
        </div>
      </div>
      {error && <p role="alert" style={{ color: 'var(--danger)' }}>{error}</p>}

      <label htmlFor="busca-notas" className="sr-only">Procurar nas anotações</label>
      <input id="busca-notas" className="input" type="search" placeholder="Procurar nas anotações…" value={q} onChange={(e) => setQ(e.target.value)} />
      <Pills<string> label="Lista" value={filter} onChange={setFilter} options={[
        { value: 'todas', label: 'Todas' },
        { value: READS, label: 'Leituras' },
        ...lists.map((l) => ({ value: l.id, label: <><span className="dot" style={{ '--c': listColor(l) } as React.CSSProperties} aria-hidden="true" />{l.name}</> })),
        { value: NONE, label: 'Sem lista' },
      ]} />

      {notes && shown.length === 0 && <p className="muted">{q ? `Nada encontrado para “${q.trim()}”.` : 'Nenhuma anotação aqui ainda.'}</p>}

      <div className="notes-grid">
        {shown.map((n) => {
          const list = n.list_id ? byId[n.list_id] : undefined;
          if (open === n.id) {
            return (
              <div key={n.id} className="note-open">
                <NoteCard note={n} onError={setError} onDelete={() => run(() => deleteNote(n.id))} />
                <div className="row" style={{ marginTop: 8 }}>
                  <label className="row muted" style={{ flex: 1 }}>
                    Lista
                    <select className="input" style={{ minHeight: 44 }} value={n.list_id ?? ''}
                      onChange={(e) => run(() => moveNote(n.id, e.target.value || null))}>
                      <option value="">Sem lista</option>
                      {lists.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                    </select>
                  </label>
                  <button type="button" className="btn" onClick={() => { setOpen(null); load(); }}>Fechar</button>
                </div>
              </div>
            );
          }
          return (
            <button key={n.id} type="button" className="note-tile" onClick={() => setOpen(n.id)} aria-label={`Abrir ${n.title}`}>
              {n.ref && <span className="note-kind">Leitura{n.ref.year ? ` · ${n.ref.year}` : ''}</span>}
              <strong>{n.title}</strong>
              {n.ref?.authors && <span className="muted">{n.ref.authors}</span>}
              {(n.ref?.use || n.body) && <span className="note-body">{n.ref?.use || n.body}</span>}
              <span className="note-foot">
                {list && <span className="tag list" style={{ '--c': listColor(list) } as React.CSSProperties}>{list.name}</span>}
                {n.created_at && <span className="muted">{new Date(n.created_at).toLocaleDateString('pt-BR')}</span>}
              </span>
            </button>
          );
        })}
      </div>
    </>
  );
}
