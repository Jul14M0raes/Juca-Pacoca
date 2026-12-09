'use client';
import { useState } from 'react';
import { todayISO } from '@/lib/dates';
import type { EventCategory, EventItem } from '@/lib/types';
import { ListPicker } from './ListPicker';
import { Pills } from './Pills';

export function EventForm({ initial, onSave }: { initial: Partial<EventItem>; onSave: (e: Partial<EventItem>) => Promise<void> }) {
  const [title, setTitle] = useState(initial.title ?? '');
  const [listId, setListId] = useState(initial.list_id ?? null);
  const [date, setDate] = useState(initial.date ?? todayISO());
  const [endDate, setEndDate] = useState(initial.end_date ?? '');
  const [time, setTime] = useState(initial.time ?? '');
  const [category, setCategory] = useState<EventCategory>(initial.category ?? 'geral');
  const [subject, setSubject] = useState(initial.subject ?? '');
  const [yearly, setYearly] = useState(initial.yearly ?? false);
  const [deadline, setDeadline] = useState(initial.deadline ?? false);
  const [remind, setRemind] = useState<number | null>(initial.remind_minutes ?? null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !date || (endDate && endDate < date)) return;
    setBusy(true);
    try {
      await onSave({
        ...initial, title: title.trim(), list_id: listId, date, end_date: endDate && endDate > date ? endDate : null, time: time || null, category,
        subject: category === 'escola' ? subject.trim() || null : null, yearly, remind_minutes: remind, deadline,
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} style={{ display: 'grid', gap: 16 }}>
      <label className="field"><span>Título</span><input className="input" value={title} onChange={(e) => setTitle(e.target.value)} required /></label>
      <ListPicker value={listId} onChange={setListId} />
      <div className="row" style={{ alignItems: 'end' }}>
        <label className="field" style={{ flex: 1 }}><span>Começa</span><input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} required /></label>
        <label className="field" style={{ flex: 1 }}><span>Hora</span><input className="input" type="time" value={time} onChange={(e) => setTime(e.target.value)} /></label>
      </div>
      <label className="field">
        <span>Termina (deixe vazio se for um dia só)</span>
        <input className="input" type="date" min={date} value={endDate} onChange={(e) => setEndDate(e.target.value)} />
      </label>
      {endDate && endDate < date && <p role="alert" style={{ color: 'var(--danger)', margin: 0 }}>O fim precisa ser no mesmo dia ou depois do começo.</p>}
      <Pills<EventCategory> label="Categoria" value={category} onChange={(c) => { setCategory(c); if (c === 'aniversario') setYearly(true); }} options={[
        { value: 'geral', label: 'Geral' }, { value: 'escola', label: 'Escola' }, { value: 'aniversario', label: 'Aniversário' },
      ]} />
      {category === 'escola' && (
        <label className="field"><span>Matéria</span><input className="input" value={subject} onChange={(e) => setSubject(e.target.value)} /></label>
      )}
      <label className="row"><input type="checkbox" checked={yearly} onChange={(e) => setYearly(e.target.checked)} /> Repetir todo ano</label>
      <label className="row" style={{ alignItems: 'start' }}>
        <input type="checkbox" checked={deadline} onChange={(e) => setDeadline(e.target.checked)} style={{ marginTop: 3 }} />
        <span>É um prazo importante<span className="muted" style={{ display: 'block' }}>Contagem regressiva no Início e avisos 30, 7 e 1 dia antes</span></span>
      </label>
      <Pills label="Aviso" value={remind} onChange={setRemind} options={[
        { value: null, label: 'Nenhum' }, { value: 0, label: 'Na hora' }, { value: 60, label: '1 h antes' },
        { value: 1440, label: '1 dia antes' }, { value: 4320, label: '3 dias antes' },
      ]} />
      <button className="btn btn-primary" disabled={busy}>Salvar evento</button>
    </form>
  );
}
