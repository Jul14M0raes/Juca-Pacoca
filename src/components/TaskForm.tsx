'use client';
import { useState } from 'react';
import { todayISO, weekdayOf, WEEKDAYS_SHORT, fromISO } from '@/lib/dates';
import type { Repeat, Task } from '@/lib/types';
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
  const [busy, setBusy] = useState(false);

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
    setBusy(true);
    try {
      await onSave({ ...initial, title: title.trim(), list_id: listId, due_date: due, due_time: time || null, repeat, remind_minutes: remind });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} style={{ display: 'grid', gap: 16 }}>
      <label className="field"><span>Título</span><input className="input" value={title} onChange={(e) => setTitle(e.target.value)} required /></label>
      <ListPicker value={listId} onChange={setListId} />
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
