'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { enqueueCapture, flushCaptures } from '@/lib/capture';
import { saveEvent, saveNote, saveTask, sendCapture } from '@/lib/db';
import { EventForm } from './EventForm';
import { Icon } from './Icon';
import { TaskForm } from './TaskForm';

// Folha do botão +: anotar rápido ou escolher o que criar.
export function NewSheet({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [kind, setKind] = useState<'tarefa' | 'evento' | null>(null);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  useEffect(() => { if (!dialog.current?.open) dialog.current?.showModal(); }, []);

  // Só fecha se gravou: sem conexão, o que foi digitado continua na tela.
  async function save(fn: () => Promise<unknown>) {
    setError('');
    try { await fn(); onSaved(); onClose(); } catch { setError('Não salvou. Confira a conexão e tente de novo.'); }
  }

  async function capture(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    await save(async () => {
      await enqueueCapture(text); // fica no aparelho; sobe quando houver internet
      await flushCaptures(sendCapture).catch(() => {});
    });
  }

  async function note() {
    setError('');
    try {
      const n = await saveNote({ list_id: null, title: 'Nova anotação', body: '' });
      onClose();
      router.push(`/anotacoes?abrir=${n.id}`);
    } catch {
      setError('Não salvou. Confira a conexão e tente de novo.');
    }
  }

  function money() {
    onClose();
    router.push(`/dinheiro?gasto=${Date.now()}`);
  }

  return (
    <dialog ref={dialog} className="sheet" aria-label="Novo" onClose={onClose}
      onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
      {!kind && (
        <form onSubmit={capture}>
          <label htmlFor="anotar" className="sr-only">Anotar</label>
          <input id="anotar" className="input" placeholder="Anotar…" value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" enterKeyHint="done" />
        </form>
      )}
      <div className="sheet-head">
        <strong>{kind === 'tarefa' ? 'Nova tarefa' : kind === 'evento' ? 'Novo evento' : 'Novo'}</strong>
        <button type="button" className="btn" onClick={() => (kind ? setKind(null) : onClose())}>{kind ? 'Voltar' : 'Fechar'}</button>
      </div>
      {error && <p role="alert" style={{ color: 'var(--danger)', margin: 0 }}>{error}</p>}
      {!kind && (
        <>
          <span className="muted">Enter guarda em “Sem lista ainda”. Ou escolha o tipo:</span>
          <div className="quick">
            <button type="button" className="big-tile" onClick={() => setKind('tarefa')}><Icon name="check" />Tarefa</button>
            <button type="button" className="big-tile" onClick={() => setKind('evento')}><Icon name="cal" />Evento</button>
            <button type="button" className="big-tile" onClick={money}><Icon name="money" />Gasto</button>
            <button type="button" className="big-tile" onClick={note}><Icon name="note" />Anotação</button>
          </div>
        </>
      )}
      {kind === 'tarefa' && <TaskForm initial={{ title: text }} onSave={(t) => save(() => saveTask(t))} />}
      {kind === 'evento' && <EventForm initial={{ title: text }} onSave={(e) => save(() => saveEvent(e))} />}
    </dialog>
  );
}
