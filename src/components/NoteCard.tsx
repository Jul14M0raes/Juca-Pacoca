'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { abnt } from '@/lib/abnt';
import { todayISO } from '@/lib/dates';
import { saveNote } from '@/lib/db';
import type { Note, Ref } from '@/lib/types';

type Draft = { title: string; body: string; ref: Ref | null };
const same = (a: Draft, b: Draft) => JSON.stringify(a) === JSON.stringify(b);

const REF_FIELDS: { key: keyof Ref; label: string; type?: string; wide?: boolean }[] = [
  { key: 'authors', label: 'Autores', wide: true },
  { key: 'source', label: 'Revista, editora ou evento', wide: true },
  { key: 'year', label: 'Ano' },
  { key: 'doi', label: 'DOI' },
  { key: 'url', label: 'Link', type: 'url', wide: true },
];

// Salva sozinha: 800 ms depois de parar de digitar, ao sair do campo e quando o app vai para o fundo.
// Com `ref`, vira fichamento de leitura: autores, ano, DOI, link e o que usar no trabalho.
export function NoteCard({ note, onError, onDelete }: { note: Note; onError: (m: string) => void; onDelete: () => void }) {
  const start: Draft = { title: note.title, body: note.body, ref: note.ref ?? null };
  const [draft, setDraft] = useState(start);
  const [copied, setCopied] = useState(false);
  const latest = useRef(start);
  const saved = useRef(start);
  const queue = useRef(Promise.resolve());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const deleted = useRef(false);

  const persist = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    if (deleted.current) return; // apagada: nenhuma gravação pode recriá-la
    const next = latest.current;
    if (same(next, saved.current)) return;
    saved.current = next;
    // Uma gravação por vez, em ordem: a mais nova sempre vence.
    queue.current = queue.current.then(() =>
      saveNote({ id: note.id, list_id: note.list_id, title: next.title.trim() || 'Sem título', body: next.body, ref: next.ref }).then(
        () => {},
        () => { saved.current = { title: '', body: ' ', ref: null }; onError('A anotação não salvou. Confira a conexão.'); },
      ));
  }, [note.id, note.list_id, onError]);

  useEffect(() => {
    const hide = () => { if (document.visibilityState === 'hidden') persist(); };
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('pagehide', persist);
    return () => { document.removeEventListener('visibilitychange', hide); window.removeEventListener('pagehide', persist); persist(); };
  }, [persist]);

  const change = (patch: Partial<Draft>) => {
    latest.current = { ...latest.current, ...patch };
    setDraft(latest.current);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(persist, 800);
  };
  // Espera as gravações na fila terminarem antes de apagar; senão uma delas recria a anotação.
  async function remove() {
    if (!confirm(ref ? 'Apagar este fichamento?' : 'Apagar esta anotação?')) return;
    deleted.current = true;
    if (timer.current) clearTimeout(timer.current);
    await queue.current;
    onDelete();
  }
  const setRef = (key: keyof Ref, value: string) => change({ ref: { ...latest.current.ref, [key]: value } });
  const { title, body, ref } = draft;

  return (
    <div className="card" style={{ display: 'grid', gap: 8 }}>
      <div className="row">
        <input className="input" aria-label={ref ? 'Título do texto lido' : 'Título da anotação'} value={title} onChange={(e) => change({ title: e.target.value })} onBlur={persist} />
        <button type="button" className="btn" aria-label={`Apagar ${ref ? 'fichamento' : 'anotação'} ${title}`} onClick={remove}>Apagar</button>
      </div>
      {ref && (
        <div className="ref-grid">
          {REF_FIELDS.map((f) => (
            <label key={f.key} className="field" style={f.wide ? { gridColumn: '1 / -1' } : undefined}>
              <span>{f.label}</span>
              <input className="input" type={f.type ?? 'text'} value={ref[f.key] ?? ''} onChange={(e) => setRef(f.key, e.target.value)} onBlur={persist} />
            </label>
          ))}
          {ref.doi?.trim() && (
            <a className="muted" style={{ gridColumn: '1 / -1' }} href={`https://doi.org/${encodeURI(ref.doi.trim().replace(/^https?:\/\/(dx\.)?doi\.org\//, ''))}`} target="_blank" rel="noreferrer">Abrir pelo DOI ↗</a>
          )}
        </div>
      )}
      <label className="field">
        {ref && <span>Resumo e anotações</span>}
        <textarea className="input" aria-label={ref ? undefined : 'Texto da anotação'} value={body} onChange={(e) => change({ body: e.target.value })} onBlur={persist} />
      </label>
      {ref && (
        <div className="cite">
          <span className="muted">Referência ABNT</span>
          <p>{abnt(title || 'Sem título', ref, todayISO())}</p>
          <button type="button" className="btn" onClick={async () => {
            await navigator.clipboard.writeText(abnt(title || 'Sem título', ref, todayISO()));
            setCopied(true); setTimeout(() => setCopied(false), 2000);
          }}>{copied ? 'Copiada ✓' : 'Copiar referência'}</button>
        </div>
      )}
      {ref && (
        <label className="field">
          <span>O que usar no meu trabalho</span>
          <textarea className="input" value={ref.use ?? ''} onChange={(e) => setRef('use', e.target.value)} onBlur={persist} />
        </label>
      )}
    </div>
  );
}
