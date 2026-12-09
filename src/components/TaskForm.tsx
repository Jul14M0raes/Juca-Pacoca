'use client';
import { useState } from 'react';
import { todayISO, weekdayOf, WEEKDAYS_SHORT, fromISO } from '@/lib/dates';
import type { ChecklistItem, Repeat, Task } from '@/lib/types';
import { ListPicker } from './ListPicker';
import { Pills } from './Pills';

type RepeatKind = Repeat['kind'] | 'none';

export function TaskForm({ initial, onSave }: { initial: Partial<Task>; onSave: (t: Partial<Task>) => Promise<void> }) {
  const [title, setTitle] = useState(initial.title ?? '');
  const [listId, setListId] = useState(initial.list_id ?? null);
  const [date, setDate] = useState(initial.due_date ?? '');
  const [time, setTime] = useState(initial.due_time ?? '');
  const [kind, setKind] = useState<RepeatKind>(initial.repeat?.kind ?? 'none');
  const [weekdays, setWeekdays] = useState<number[]>(initial.repeat?.kind === 'weekly' ? initial.repeat.days : []);
  const [everyN, setEveryN] = useState(initial.repeat?.kind === 'every' ? initial.repeat.days : 2);
  const [remind, setRemind] = useState<number | null>(initial.remind_minutes ?? null);
  const [items, setItems] = useState<ChecklistItem[]>(initial.checklist ?? []);
  const [newItem, setNewItem] = useState('');
  const [busy, setBusy] = useState(false);

  const addItem = () => {
    if (!newItem.trim()) return;
    setItems((xs) => [...xs, { text: newItem.trim(), done: false }]);
    setNewItem('');
  };
  const patchItem = (i: number, patch: Partial<ChecklistItem>) => setItems((xs) => xs.map((x, k) => (k === i ? { ...x, ...patch } : x)));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    // Tarefa repetida precisa de uma data de partida; sem data, começa hoje.
    const due = date || (kind !== 'none' ? todayISO() : null);
    const repeat: Repeat | null =
      kind === 'none' ? null
      : kind === 'daily' ? { kind }
      : kind === 'weekly' ? { kind, days: weekdays.length ? weekdays : [weekdayOf(due!)] }
      : kind === 'monthly' ? { kind, day: fromISO(due!).getDate() }
      : { kind, days: Math.max(1, everyN) };
    // Item digitado e não adicionado também entra.
    const checklist = [...items, ...(newItem.trim() ? [{ text: newItem.trim(), done: false }] : [])].filter((x) => x.text.trim());
    setBusy(true);
    try {
      await onSave({ ...initial, title: title.trim(), list_id: listId, due_date: due, due_time: time || null, repeat, remind_minutes: remind, checklist: checklist.length ? checklist : null });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} style={{ display: 'grid', gap: 16 }}>
      <label className="field"><span>Título</span><input className="input" value={title} onChange={(e) => setTitle(e.target.value)} required /></label>
      <ListPicker value={listId} onChange={setListId} />
      <fieldset className="checklist">
        <legend>Checklist{items.length > 0 && ` · ${items.filter((x) => x.done).length} de ${items.length}`}</legend>
        {items.map((it, i) => (
          <div key={i} className="row check-item">
            <input type="checkbox" checked={it.done} aria-label={`Feito: ${it.text}`} onChange={(e) => patchItem(i, { done: e.target.checked })} />
            <input className="input" value={it.text} aria-label={`Item ${i + 1}`} onChange={(e) => patchItem(i, { text: e.target.value })} style={it.done ? { textDecoration: 'line-through', color: 'var(--text-2)' } : undefined} />
            <button type="button" className="btn" aria-label={`Tirar ${it.text}`} onClick={() => setItems((xs) => xs.filter((_, k) => k !== i))}>×</button>
          </div>
        ))}
        <div className="row">
          <input className="input" placeholder="Adicionar item…" aria-label="Novo item do checklist" value={newItem}
            onChange={(e) => setNewItem(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addItem(); } }} />
          <button type="button" className="btn" onClick={addItem}>+</button>
        </div>
      </fieldset>
      <div className="row" style={{ alignItems: 'end' }}>
        <label className="field" style={{ flex: 1 }}><span>Data</span><input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
        <label className="field" style={{ flex: 1 }}><span>Hora</span><input className="input" type="time" value={time} onChange={(e) => setTime(e.target.value)} /></label>
      </div>
      <Pills<RepeatKind> label="Repetir" value={kind} onChange={setKind} options={[
        { value: 'none', label: 'Não' }, { value: 'daily', label: 'Todo dia' }, { value: 'weekly', label: 'Dias da semana' },
        { value: 'monthly', label: 'Todo mês' }, { value: 'every', label: 'A cada N dias' },
      ]} />
      {kind === 'weekly' && (
        <div className="pills" role="group" aria-label="Dias da semana">
          {WEEKDAYS_SHORT.map((d, i) => (
            <button key={d} type="button" aria-pressed={weekdays.includes(i)} className={weekdays.includes(i) ? 'pill on' : 'pill'}
              onClick={() => setWeekdays((w) => (w.includes(i) ? w.filter((x) => x !== i) : [...w, i].sort()))}>{d}</button>
          ))}
        </div>
      )}
      {kind === 'every' && (
        <label className="field"><span>A cada quantos dias</span><input className="input" type="number" min={1} value={everyN} onChange={(e) => setEveryN(Number(e.target.value))} /></label>
      )}
      <Pills label="Aviso" value={remind} onChange={setRemind} options={[
        { value: null, label: 'Nenhum' }, { value: 0, label: 'Na hora' }, { value: 15, label: '15 min antes' },
        { value: 60, label: '1 h antes' }, { value: 1440, label: '1 dia antes' },
      ]} />
      <button className="btn btn-primary" disabled={busy}>Salvar tarefa</button>
    </form>
  );
}
