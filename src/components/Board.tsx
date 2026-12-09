'use client';
import { useState, useSyncExternalStore } from 'react';
import { boardColumns, checklistProgress, type Column, COLUMNS } from '@/lib/board';
import { shortDate } from '@/lib/dates';
import type { Task } from '@/lib/types';
import { Swipe } from './Swipe';

// Arrastar com o mouse só onde há mouse: no celular o toque longo abre o menu e o arrasto conclui.
const fineQuery = '(pointer: fine)';
const subscribeFine = (cb: () => void) => { const m = matchMedia(fineQuery); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb); };
const useFinePointer = () => useSyncExternalStore(subscribeFine, () => matchMedia(fineQuery).matches, () => true);

const BAR: Record<Column, string> = { todo: 'var(--text-2)', doing: 'var(--accent)', done: 'var(--positive)' };

// Quadro kanban de um projeto. Mover: botões ‹ › (toque) ou arrastar (mouse).
export function Board({ tasks, today, onMove, onOpen, editingId, renderEditor, footer }: {
  tasks: Task[];
  today: string;
  onMove: (t: Task, to: Column) => void;
  onOpen: (t: Task) => void;
  editingId: string | null;
  renderEditor: (t: Task) => React.ReactNode;
  footer: React.ReactNode; // "+ Nova tarefa", no fim de A fazer
}) {
  const cols = boardColumns(tasks);
  const [dragId, setDragId] = useState<string | null>(null);
  const [over, setOver] = useState<Column | null>(null);
  const byId = (id: string) => tasks.find((t) => t.id === id);
  const fine = useFinePointer();

  return (
    <div className="board">
      {COLUMNS.map((col, ci) => (
        <section key={col.id} aria-label={col.label} className={over === col.id ? 'board-col over' : 'board-col'}
          onDragOver={(e) => { if (dragId) { e.preventDefault(); setOver(col.id); } }}
          onDragLeave={() => setOver((o) => (o === col.id ? null : o))}
          onDrop={(e) => {
            e.preventDefault();
            const t = byId(e.dataTransfer.getData('text/plain'));
            setOver(null); setDragId(null);
            if (t && columnOf(t) !== col.id) onMove(t, col.id);
          }}>
          <h2><span className="bar" style={{ '--c': BAR[col.id] } as React.CSSProperties} />{col.label}<span className="count">{cols[col.id].length}</span></h2>

          {cols[col.id].map((t) => editingId === t.id ? <div key={t.id}>{renderEditor(t)}</div> : (
            <Swipe key={t.id} title={t.title}
              right={col.id !== 'done' ? { label: '✓ Concluir', run: () => onMove(t, 'done') } : undefined}
              menu={[
                { label: 'Editar', run: () => onOpen(t) },
                ...COLUMNS.filter((c) => c.id !== col.id).map((c) => ({ label: c.id === 'done' ? '✓ Concluir' : `Mover para ${c.label}`, run: () => onMove(t, c.id) })),
              ]}>
            <article className={['kcard', col.id === 'done' && 'is-done', dragId === t.id && 'dragging'].filter(Boolean).join(' ')}
              draggable={fine} onDragStart={(e) => { e.dataTransfer.setData('text/plain', t.id); setDragId(t.id); }}
              onDragEnd={() => { setDragId(null); setOver(null); }}>
              <div className="row" style={{ alignItems: 'flex-start' }}>
                {col.id !== 'done' && <button type="button" className="check" aria-label={`Concluir ${t.title}`} onClick={() => onMove(t, 'done')} style={{ marginTop: 1 }} />}
                <button type="button" className="plain title" style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }} onClick={() => onOpen(t)} aria-label={`Editar ${t.title}`}>
                  {t.title}
                </button>
              </div>
              <div className="meta">
                {t.due_date && <span className={col.id !== 'done' && t.due_date < today ? 'late' : undefined}>{shortDate(t.due_date)}{t.due_time && ` · ${t.due_time}`}</span>}
                {t.repeat && <span title="Repete">↻</span>}
                {checklistProgress(t) && <span className={t.checklist!.every((i) => i.done) ? 'cl-done' : undefined} title="Checklist">☑ {checklistProgress(t)}</span>}
                <span className="moves">
                  {ci > 0 && <button type="button" aria-label={`Mover ${t.title} para ${COLUMNS[ci - 1].label}`} onClick={() => onMove(t, COLUMNS[ci - 1].id)}>‹</button>}
                  {ci < COLUMNS.length - 1 && <button type="button" aria-label={`Mover ${t.title} para ${COLUMNS[ci + 1].label}`} onClick={() => onMove(t, COLUMNS[ci + 1].id)}>›</button>}
                </span>
              </div>
            </article>
            </Swipe>
          ))}

          {col.id === 'todo' && footer}
          {cols[col.id].length === 0 && col.id !== 'todo' && <p className="muted" style={{ margin: '4px' }}>{col.id === 'doing' ? 'Arraste ou use › para começar uma tarefa' : 'Nada concluído ainda'}</p>}
        </section>
      ))}
    </div>
  );
}

const columnOf = (t: Task): Column => (t.done_at ? 'done' : t.status === 'doing' ? 'doing' : 'todo');
