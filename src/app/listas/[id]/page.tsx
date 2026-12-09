'use client';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Board } from '@/components/Board';
import { NoteCard } from '@/components/NoteCard';
import { TaskForm } from '@/components/TaskForm';
import { COLOR_LABELS, type ColorName, listColor, PALETTE } from '@/lib/board';
import { todayISO } from '@/lib/dates';
import {
  deleteLink, deleteList, deleteNote, deleteTask, listLinks, listLists, listNotes, listTasksByList,
  coverUrls, moveTask, removeListCover, renameList, saveLink, saveNote, saveTask, setListColor, setListCover,
} from '@/lib/db';
import { compressImage } from '@/lib/compress';
import type { LinkItem, List, Note, Task } from '@/lib/types';
import { Swipe } from '@/components/Swipe';

type Tab = 'quadro' | 'links' | 'notas';

export default function ListaPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [list, setList] = useState<List | null>(null);
  const [picking, setPicking] = useState(false);
  const [cover, setCover] = useState<string | null>(null);
  const coverInput = useRef<HTMLInputElement>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [links, setLinks] = useState<LinkItem[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [tab, setTab] = useState<Tab>('quadro');
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Task | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const [ls, ts, lk, ns] = await Promise.all([listLists(), listTasksByList(id), listLinks(id), listNotes(id)]);
      const l = ls.find((x) => x.id === id) ?? null;
      setList(l);
      setCover(l?.cover_path ? (await coverUrls([l.cover_path]))[l.cover_path] ?? null : null);
      setTasks(ts); setLinks(lk); setNotes(ns);
    } catch {
      setError('Sem conexão: não deu para carregar a lista.');
    }
  }, [id]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- carrega do Supabase ao abrir
  useEffect(() => { load(); }, [load]);

  // Envolve qualquer gravação: mostra erro em vez de falhar calada, e recarrega.
  // Devolve se deu certo, para o formulário só fechar quando salvou.
  const run = (fn: () => Promise<unknown>) => async (): Promise<boolean> => {
    setError('');
    try { await fn(); await load(); return true; } catch { setError('Não salvou. Confira a conexão e tente de novo.'); return false; }
  };

  const name = list?.name ?? '';
  const color = listColor(list ?? { id, name: '' });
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

  const today = todayISO();
  const editor = (t: Task) => (
    <div className="kcard" style={{ gap: 12 }}>
      <TaskForm initial={t} onSave={async (x) => { if (await run(() => saveTask(x))()) setEditing(null); }} />
      <div className="row">
        <button type="button" className="btn" onClick={() => setEditing(null)}>Cancelar</button>
        <button type="button" className="btn" style={{ marginLeft: 'auto' }}
          onClick={async () => { if (confirm('Apagar esta tarefa?') && await run(() => deleteTask(t.id))()) setEditing(null); }}>Apagar</button>
      </div>
    </div>
  );

  async function pickCover(f: File | undefined) {
    if (!f || !list) return;
    const small = await compressImage(f, 1600, 0.8).catch(() => f);
    await run(() => setListCover(list, small))();
  }

  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element -- foto já compactada no envio; link assinado do Supabase */}
      {cover && <img className="cover" src={cover} alt="" />}
      <input ref={coverInput} type="file" accept="image/*" hidden onChange={(e) => { pickCover(e.target.files?.[0]); e.target.value = ''; }} />
      <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
        <div className="row">
          <span className="dot" style={{ '--c': color, width: 14, height: 14 } as React.CSSProperties} aria-hidden="true" />
          <h1>{name || 'Lista'}</h1>
        </div>
        <div className="row">
          <button type="button" className="btn" aria-expanded={picking} onClick={() => setPicking((p) => !p)}>Cor</button>
          <button type="button" className="btn" onClick={() => coverInput.current?.click()}>{list?.cover_path ? 'Trocar capa' : 'Capa'}</button>
          {list?.cover_path && <button type="button" className="btn" onClick={() => confirm('Tirar a foto de capa?') && run(() => removeListCover(list))()}>Tirar capa</button>}
          <button type="button" className="btn" onClick={rename}>Renomear</button>
          <button type="button" className="btn" onClick={remove}>Apagar</button>
        </div>
      </div>
      {picking && (
        <div className="swatches" role="radiogroup" aria-label="Cor da lista">
          {(Object.keys(PALETTE) as ColorName[]).map((c) => (
            <button key={c} type="button" role="radio" className="swatch" aria-checked={PALETTE[c] === color} aria-label={COLOR_LABELS[c]}
              style={{ '--c': PALETTE[c] } as React.CSSProperties}
              onClick={async () => { if (await run(() => setListColor(id, c))()) setPicking(false); }}>
              <span />
            </button>
          ))}
        </div>
      )}
      {error && <p role="alert" style={{ color: 'var(--danger)' }}>{error}</p>}

      <div className="tabs" role="tablist">
        {(['quadro', 'links', 'notas'] as Tab[]).map((t) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} className={tab === t ? 'pill on' : 'pill'} onClick={() => setTab(t)}>
            {t === 'quadro' ? 'Quadro' : t === 'links' ? 'Links' : 'Anotações'}
          </button>
        ))}
      </div>

      <div className={tab === 'quadro' ? '' : 'hide-sm'}>
        <Board tasks={tasks} today={today} editingId={editing?.id ?? null} renderEditor={editor}
          onOpen={setEditing} onMove={(t, to) => run(() => moveTask(t, to, today))()}
          footer={adding
            ? <div className="kcard"><TaskForm initial={{ list_id: id }} onSave={async (t) => { if (await run(() => saveTask(t))()) setAdding(false); }} />
                <button type="button" className="btn" onClick={() => setAdding(false)}>Cancelar</button></div>
            : <button type="button" className="btn btn-dashed" onClick={() => setAdding(true)}>+ Nova tarefa</button>} />
      </div>

      <div className="cols two" style={{ marginTop: 8 }}>
        <section className={tab === 'links' ? 'on' : ''}>
          <h2 className="section-label">Links</h2>
          {links.map((l) => (
            <Swipe key={l.id} title={l.title} left={{ label: 'Apagar', danger: true, run: run(() => deleteLink(l.id)) }}
              menu={[{ label: 'Abrir', run: () => window.open(l.url, '_blank', 'noopener') }, { label: 'Apagar', danger: true, run: run(() => deleteLink(l.id)) }]}>
            <div className="card row">
              <a href={l.url} target="_blank" rel="noopener noreferrer" style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>{l.title}</a>
              <button type="button" className="btn" aria-label={`Apagar link ${l.title}`} onClick={run(() => deleteLink(l.id))}>×</button>
            </div>
            </Swipe>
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
