'use client';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { ItemRow } from '@/components/ItemRow';
import { TaskForm } from '@/components/TaskForm';
import { shortDate, todayISO } from '@/lib/dates';
import {
  completeTask, deleteLink, deleteList, deleteNote, listLinks, listLists, listNotes, listTasksByList,
  renameList, saveLink, saveNote, saveTask,
} from '@/lib/db';
import type { LinkItem, Note, Task } from '@/lib/types';

type Tab = 'tarefas' | 'links' | 'notas';

export default function ListaPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [name, setName] = useState('');
  const [tasks, setTasks] = useState<Task[]>([]);
  const [links, setLinks] = useState<LinkItem[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [tab, setTab] = useState<Tab>('tarefas');
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const [ls, ts, lk, ns] = await Promise.all([listLists(), listTasksByList(id), listLinks(id), listNotes(id)]);
      setName(ls.find((l) => l.id === id)?.name ?? '');
      setTasks(ts); setLinks(lk); setNotes(ns);
    } catch {
      setError('Sem conexão: não deu para carregar a lista.');
    }
  }, [id]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- carrega do Supabase ao abrir
  useEffect(() => { load(); }, [load]);

  // Envolve qualquer gravação: mostra erro em vez de falhar calada, e recarrega.
  const run = (fn: () => Promise<unknown>) => async () => {
    setError('');
    try { await fn(); await load(); } catch { setError('Não salvou. Confira a conexão e tente de novo.'); }
  };

  const rename = run(async () => {
    const n = prompt('Novo nome da lista', name)?.trim();
    if (n) await renameList(id, n);
  });
  async function remove() {
    if (!confirm('Apagar a lista e os links e anotações dela? As tarefas ficam sem lista.')) return;
    try { await deleteList(id); router.push('/listas'); } catch { setError('Não deu para apagar.'); }
  }
  const addLink = run(async () => {
    const url = prompt('Endereço do link')?.trim();
    if (!url) return;
    await saveLink({ list_id: id, url, title: prompt('Título (opcional)')?.trim() || url });
  });

  const open = tasks.filter((t) => !t.done_at);
  const done = tasks.filter((t) => t.done_at);

  return (
    <>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h1>{name || 'Lista'}</h1>
        <div className="row">
          <button type="button" className="btn" onClick={rename}>Renomear</button>
          <button type="button" className="btn" onClick={remove}>Apagar</button>
        </div>
      </div>
      {error && <p role="alert" style={{ color: 'var(--danger)' }}>{error}</p>}

      <div className="tabs" role="tablist">
        {(['tarefas', 'links', 'notas'] as Tab[]).map((t) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} className={tab === t ? 'pill on' : 'pill'} onClick={() => setTab(t)}>
            {t === 'tarefas' ? 'Tarefas' : t === 'links' ? 'Links' : 'Anotações'}
          </button>
        ))}
      </div>

      <div className="cols">
        <section className={tab === 'tarefas' ? 'on' : ''}>
          <h2 className="section-label">Tarefas</h2>
          {open.map((t) => (
            <ItemRow key={t.id} onComplete={run(() => completeTask(t, todayISO()))}
              item={{ kind: 'task', id: t.id, title: t.title, time: t.due_time, list_id: t.list_id, subtitle: t.due_date ? shortDate(t.due_date) : null, date: t.due_date ?? '' }} />
          ))}
          {adding
            ? <TaskForm initial={{ list_id: id }} onSave={async (t) => { await run(() => saveTask(t))(); setAdding(false); }} />
            : <button type="button" className="btn btn-dashed" onClick={() => setAdding(true)}>+ Nova tarefa</button>}
          {done.length > 0 && (
            <details>
              <summary className="muted" style={{ minHeight: 44, display: 'flex', alignItems: 'center' }}>Concluídas ({done.length})</summary>
              {done.map((t) => <div key={t.id} className="card muted" style={{ textDecoration: 'line-through', marginTop: 8 }}>{t.title}</div>)}
            </details>
          )}
        </section>

        <section className={tab === 'links' ? 'on' : ''}>
          <h2 className="section-label">Links</h2>
          {links.map((l) => (
            <div key={l.id} className="card row">
              <a href={l.url} target="_blank" rel="noopener noreferrer" style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>{l.title}</a>
              <button type="button" className="btn" aria-label={`Apagar link ${l.title}`} onClick={run(() => deleteLink(l.id))}>×</button>
            </div>
          ))}
          <button type="button" className="btn btn-dashed" onClick={addLink}>+ Novo link</button>
        </section>

        <section className={tab === 'notas' ? 'on' : ''}>
          <h2 className="section-label">Anotações</h2>
          {notes.map((n) => <NoteCard key={n.id} note={n} onError={setError} onDelete={run(() => deleteNote(n.id))} />)}
          <button type="button" className="btn btn-dashed" onClick={run(() => saveNote({ list_id: id, title: 'Nova anotação', body: '' }))}>+ Nova anotação</button>
        </section>
      </div>
    </>
  );
}

// Salva ao sair do campo.
function NoteCard({ note, onError, onDelete }: { note: Note; onError: (m: string) => void; onDelete: () => void }) {
  const [title, setTitle] = useState(note.title);
  const [body, setBody] = useState(note.body);
  const persist = () => {
    if (title === note.title && body === note.body) return;
    saveNote({ ...note, title: title.trim() || 'Sem título', body }).catch(() => onError('A anotação não salvou. Confira a conexão.'));
  };
  return (
    <div className="card" style={{ display: 'grid', gap: 8 }}>
      <div className="row">
        <input className="input" aria-label="Título da anotação" value={title} onChange={(e) => setTitle(e.target.value)} onBlur={persist} />
        <button type="button" className="btn" aria-label={`Apagar anotação ${title}`} onClick={() => confirm('Apagar esta anotação?') && onDelete()}>×</button>
      </div>
      <textarea className="input" aria-label="Texto da anotação" value={body} onChange={(e) => setBody(e.target.value)} onBlur={persist} />
    </div>
  );
}
