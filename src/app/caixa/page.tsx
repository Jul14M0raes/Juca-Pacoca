'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { EventForm } from '@/components/EventForm';
import { ListPicker } from '@/components/ListPicker';
import { Pills } from '@/components/Pills';
import { TaskForm } from '@/components/TaskForm';
import { flushCaptures, titleWithUrl } from '@/lib/capture';
import { deleteInbox, listInbox, saveAccount, saveEvent, saveLink, saveNote, saveTask, sendCapture } from '@/lib/db';
import type { InboxItem } from '@/lib/types';

type Kind = 'tarefa' | 'evento' | 'rotina' | 'link' | 'anotacao' | 'conta';

export default function Caixa() {
  const [items, setItems] = useState<InboxItem[] | null>(null);
  const [kind, setKind] = useState<Kind>('tarefa');
  const [error, setError] = useState('');
  // Id do item já gravado como outra coisa mas ainda não tirado da caixa (falhou só o apagar).
  const [savedId, setSavedId] = useState<string | null>(null);

  const load = useCallback(async () => {
    await flushCaptures(sendCapture).catch(() => 0);
    setItems(await listInbox());
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- carrega do Supabase ao abrir
  useEffect(() => { load().catch(() => setError('Sem conexão: não deu para carregar a caixa.')); }, [load]);

  const item = items?.[0];

  // Grava o novo registro e só então tira o item da caixa.
  async function convert(save: () => Promise<unknown>) {
    if (!item) return;
    setError('');
    try {
      if (savedId !== item.id) await save();
      setSavedId(item.id);
      await deleteInbox(item.id);
      setSavedId(null);
      setItems((xs) => xs!.slice(1));
      setKind('tarefa');
    } catch {
      setError(savedId === item.id
        ? 'Já foi salvo, mas não saiu da caixa. Toque de novo para tirar daqui.'
        : 'Não salvou. Confira a conexão e tente de novo.');
    }
  }

  if (items === null) return <><h1>Sem lista ainda</h1><p className="muted">{error || 'Carregando…'}</p></>;
  if (!item) return <><h1>Sem lista ainda</h1><p className="muted">Tudo organizado. Nada esperando aqui.</p></>;

  return (
    <>
      <h1>Sem lista ainda</h1>
      <p className="muted">{items.length} {items.length === 1 ? 'item' : 'itens'} para organizar</p>

      <div className="card" style={{ margin: '16px 0' }}>
        <strong>{item.text}</strong>
        {item.url && item.url !== item.text && <div className="sub">{item.url}</div>}
      </div>

      <div style={{ display: 'grid', gap: 16 }} key={item.id}>
        <Pills<Kind> label="Virar" value={kind} onChange={setKind} options={[
          { value: 'tarefa', label: 'Tarefa' }, { value: 'evento', label: 'Evento' }, { value: 'rotina', label: 'Rotina' },
          { value: 'link', label: 'Link' }, { value: 'anotacao', label: 'Anotação' }, { value: 'conta', label: 'Conta' },
        ]} />

        {savedId === item.id && <button type="button" className="btn btn-primary" onClick={() => convert(async () => {})}>Tirar da caixa</button>}
        {kind === 'tarefa' && <TaskForm initial={{ title: titleWithUrl(item) }} onSave={(t) => convert(() => saveTask(t))} />}
        {kind === 'evento' && <EventForm initial={{ title: titleWithUrl(item) }} onSave={(e) => convert(() => saveEvent(e))} />}
        {kind === 'rotina' && (
          <Link className="btn btn-primary row" style={{ justifyContent: 'center' }}
            href={`/rotinas/nova?inbox=${item.id}&title=${encodeURIComponent(titleWithUrl(item))}`}>Montar rotina</Link>
        )}
        {kind === 'link' && <LinkForm item={item} onSave={(l) => convert(() => saveLink(l))} />}
        {kind === 'anotacao' && <NoteForm item={item} onSave={(n) => convert(() => saveNote(n))} />}
        {kind === 'conta' && <AccountForm item={item} onSave={(a) => convert(() => saveAccount(a))} />}

        {error && <p role="alert" style={{ color: 'var(--danger)' }}>{error}</p>}
        <button type="button" className="btn" onClick={() => convert(async () => {})}>Apagar</button>
      </div>

      {items.length > 1 && (
        <>
          <p className="section-label">Depois</p>
          {items.slice(1).map((x) => <div key={x.id} className="card" style={{ marginBottom: 8 }}>{x.text}</div>)}
        </>
      )}
    </>
  );
}

function LinkForm({ item, onSave }: { item: InboxItem; onSave: (l: { list_id: string; title: string; url: string }) => void }) {
  const [listId, setListId] = useState<string | null>(null);
  const [title, setTitle] = useState(item.url === item.text ? '' : item.text);
  const [url, setUrl] = useState(item.url ?? '');
  return (
    <form style={{ display: 'grid', gap: 16 }} onSubmit={(e) => { e.preventDefault(); if (listId && url) onSave({ list_id: listId, title: title.trim() || url, url }); }}>
      <label className="field"><span>Título</span><input className="input" value={title} onChange={(e) => setTitle(e.target.value)} /></label>
      <label className="field"><span>Link</span><input className="input" type="url" value={url} onChange={(e) => setUrl(e.target.value)} required /></label>
      <ListPicker value={listId} onChange={setListId} required />
      <button className="btn btn-primary" disabled={!listId}>Salvar link</button>
    </form>
  );
}

function NoteForm({ item, onSave }: { item: InboxItem; onSave: (n: { list_id: string; title: string; body: string }) => void }) {
  const [listId, setListId] = useState<string | null>(null);
  const [title, setTitle] = useState(item.text);
  const [body, setBody] = useState(item.url ?? '');
  return (
    <form style={{ display: 'grid', gap: 16 }} onSubmit={(e) => { e.preventDefault(); if (listId && title.trim()) onSave({ list_id: listId, title: title.trim(), body }); }}>
      <label className="field"><span>Título</span><input className="input" value={title} onChange={(e) => setTitle(e.target.value)} required /></label>
      <label className="field"><span>Texto</span><textarea className="input" value={body} onChange={(e) => setBody(e.target.value)} /></label>
      <ListPicker value={listId} onChange={setListId} required />
      <button className="btn btn-primary" disabled={!listId}>Salvar anotação</button>
    </form>
  );
}

// Inventário: só a existência da conta. Sem campo de senha, de propósito.
function AccountForm({ item, onSave }: { item: InboxItem; onSave: (a: { service: string; url: string | null; login: string | null; note: string | null }) => void }) {
  const [service, setService] = useState(item.url === item.text ? '' : item.text);
  const [url, setUrl] = useState(item.url ?? '');
  const [login, setLogin] = useState('');
  const [note, setNote] = useState('');
  return (
    <form style={{ display: 'grid', gap: 16 }} onSubmit={(e) => { e.preventDefault(); if (service.trim()) onSave({ service: service.trim(), url: url || null, login: login.trim() || null, note: note.trim() || null }); }}>
      <label className="field"><span>Serviço</span><input className="input" value={service} onChange={(e) => setService(e.target.value)} required /></label>
      <label className="field"><span>Site</span><input className="input" type="url" value={url} onChange={(e) => setUrl(e.target.value)} /></label>
      <label className="field"><span>E-mail ou usuário</span><input className="input" value={login} onChange={(e) => setLogin(e.target.value)} autoComplete="off" /></label>
      <label className="field"><span>Observação</span><input className="input" value={note} onChange={(e) => setNote(e.target.value)} /></label>
      <p className="muted">Senhas não ficam no Juca. Use um gerenciador de senhas.</p>
      <button className="btn btn-primary">Salvar conta</button>
    </form>
  );
}
