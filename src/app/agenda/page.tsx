'use client';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useState } from 'react';
import { EventForm } from '@/components/EventForm';
import { ItemRow } from '@/components/ItemRow';
import { Pills } from '@/components/Pills';
import { itemsOn, monthCells } from '@/lib/agenda';
import { fromISO, longDate, monthName, todayISO, WEEKDAYS_SHORT } from '@/lib/dates';
import { holidayOn } from '@/lib/holidays';
import { deleteEvent, loadAgendaData, saveEvent, saveRoutineException } from '@/lib/db';
import type { AgendaData, AgendaItem, EventItem } from '@/lib/types';

// Cor da faixa de cada tipo nos títulos do mês (tablet/computador).
const CHIP: Record<AgendaItem['kind'], string> = {
  holiday: 'var(--holiday)', event: 'var(--accent)', routine: '#b7a8e0', task: '#a4adb3', bill: '#d9bc72', subscription: '#d9bc72',
};

type Filter = 'tudo' | 'escola' | 'rotinas' | 'aniversarios' | 'dinheiro';

// Recorta os dados conforme o filtro antes de montar mês e dia.
function filtered(d: AgendaData, f: Filter): AgendaData {
  if (f === 'tudo') return d;
  const money = f === 'dinheiro';
  return {
    tasks: [],
    events: f === 'rotinas' || money ? [] : d.events.filter((e) => e.category === (f === 'escola' ? 'escola' : 'aniversario')),
    routines: f === 'rotinas' ? d.routines : [],
    exceptions: d.exceptions,
    bills: money ? d.bills : [],
    subscriptions: money ? d.subscriptions : [],
    payments: d.payments,
  };
}

export default function AgendaPage() {
  return <Suspense><Agenda /></Suspense>;
}

function Agenda() {
  const router = useRouter();
  const today = todayISO();
  // ?date=AAAA-MM-DD abre o mês e o dia daquele item (vem da Busca).
  const start = useSearchParams().get('date')?.match(/^\d{4}-\d{2}-\d{2}$/)?.[0] ?? today;
  const [data, setData] = useState<AgendaData | null>(null);
  const [month, setMonth] = useState(() => ({ y: fromISO(start).getFullYear(), m: fromISO(start).getMonth() + 1 }));
  const [selected, setSelected] = useState(start);
  const [filter, setFilter] = useState<Filter>('tudo');
  const [editing, setEditing] = useState<Partial<EventItem> | null>(null);
  const [session, setSession] = useState<AgendaItem | null>(null);
  const [moveTo, setMoveTo] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(() => loadAgendaData().then(setData).catch(() => setError('Sem conexão e nada salvo no aparelho ainda.')), []);
  useEffect(() => { load(); }, [load]);

  const run = async (fn: () => Promise<unknown>) => {
    setError('');
    try { await fn(); setEditing(null); setSession(null); await load(); } catch { setError('Não salvou. Confira a conexão e tente de novo.'); }
  };

  const shift = (delta: number) => setMonth(({ y, m }) => {
    const n = m + delta;
    return n < 1 ? { y: y - 1, m: 12 } : n > 12 ? { y: y + 1, m: 1 } : { y, m: n };
  });

  const view = data ? filtered(data, filter) : null;
  const dayItems = view ? itemsOn(selected, view) : [];

  // A data original da sessão: se ela já foi remarcada para este dia, vem da exceção.
  const originalDate = (s: AgendaItem) =>
    data!.exceptions.find((e) => e.routine_id === s.id && e.new_date === s.date)?.original_date ?? s.date;

  function tap(item: AgendaItem) {
    setSession(null); setEditing(null); setMoveTo('');
    if (item.kind === 'routine') setSession(item);
    if (item.kind === 'event') setEditing(data!.events.find((e) => e.id === item.id) ?? null);
    if (item.kind === 'bill' || item.kind === 'subscription') router.push('/dinheiro');
  }

  return (
    <>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <div><p className="eyebrow">dias e prazos</p><h1>Agenda</h1></div>
        <div className="row">
          <button type="button" className="btn" onClick={() => { setSession(null); setEditing({ date: selected }); }}>+ Evento</button>
          <Link className="btn row" href="/rotinas/nova">+ Rotina</Link>
        </div>
      </div>
      {error && <p role="alert" style={{ color: 'var(--danger)' }}>{error}</p>}

      <Pills<Filter> label="Mostrar" value={filter} onChange={setFilter} options={[
        { value: 'tudo', label: 'Tudo' }, { value: 'escola', label: 'Escola' },
        { value: 'rotinas', label: 'Rotinas' }, { value: 'dinheiro', label: 'Dinheiro' }, { value: 'aniversarios', label: 'Aniversários' },
      ]} />

      <div className="agenda" style={{ marginTop: 16 }}>
        <div className="card" style={{ display: 'block' }}>
          <div className="cal-head">
            <div className="cal-title" aria-live="polite"><h2>{monthName(month.m)}</h2><span>{month.y}</span></div>
            <div className="cal-nav">
              <button type="button" className="btn" aria-label="Mês anterior" onClick={() => shift(-1)}>‹</button>
              <button type="button" className="btn" onClick={() => {
                setMonth({ y: fromISO(today).getFullYear(), m: fromISO(today).getMonth() + 1 }); setSelected(today);
              }}>Hoje</button>
              <button type="button" className="btn" aria-label="Próximo mês" onClick={() => shift(1)}>›</button>
            </div>
          </div>
          <div className="month">
            {WEEKDAYS_SHORT.map((w) => <div key={w} className="wd">{w}</div>)}
            {monthCells(month.y, month.m).map((c) => {
              const items = view ? itemsOn(c.date, view) : [];
              const hasEvent = items.some((i) => i.kind === 'event');
              const hasRoutine = items.some((i) => i.kind === 'routine');
              const hasMoney = items.some((i) => i.kind === 'bill' || i.kind === 'subscription');
              const holiday = holidayOn(c.date);
              const marks = [hasEvent && 'evento', hasRoutine && 'rotina', hasMoney && 'conta'].filter(Boolean).join(', ');
              return (
                <button key={c.date} type="button" aria-pressed={c.date === selected}
                  aria-label={`${longDate(c.date)}${holiday ? `, ${holiday.name}` : ''}${marks ? `, tem ${marks}` : ''}`}
                  title={holiday?.name}
                  className={[c.inMonth ? '' : 'out', c.date === today ? 'today' : '', holiday ? (holiday.optional ? 'holiday optional' : 'holiday') : ''].join(' ')}
                  onClick={() => setSelected(c.date)}>
                  <span className="num">{fromISO(c.date).getDate()}</span>
                  <span className="chips" aria-hidden="true">
                    {items.slice(0, 3).map((i) => (
                      <span key={`${i.kind}:${i.id}`} className="chip" style={{ '--c': CHIP[i.kind] } as React.CSSProperties}>{i.title}</span>
                    ))}
                    {items.length > 3 && <span className="chip more">+{items.length - 3}</span>}
                  </span>
                  <span className="marks" aria-hidden="true">
                    {hasEvent && <span className="mark-event" />}
                    {hasRoutine && <span className="mark-routine" />}
                    {hasMoney && <span className="mark-money" />}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="legend" aria-hidden="true">
            <span><i className="lg-holiday" />feriado</span>
            <span><i className="lg-optional" />ponto facultativo</span>
            <span><i className="mark-event" />evento</span>
            <span><i className="mark-routine" />rotina</span>
            <span><i className="mark-money" />conta</span>
          </div>
        </div>

        <section className="day" style={{ display: 'grid', gap: 8 }}>
          <h2 className="section-label">{longDate(selected)}</h2>
          {dayItems.length === 0 && <p className="muted">Nada por aqui</p>}
          {dayItems.map((item) => (
            <button key={`${item.kind}:${item.id}`} type="button" onClick={() => tap(item)}
              className="plain">
              <ItemRow item={item} />
            </button>
          ))}

          {session && (
            <div className="card" style={{ display: 'grid', gap: 8 }}>
              <strong>{session.title} · {session.subtitle}</strong>
              <button type="button" className="btn" onClick={() => run(() =>
                saveRoutineException({ routine_id: session.id, original_date: originalDate(session), new_date: null }))}>
                Pular esta sessão
              </button>
              <label className="field">
                <span>Remarcar para</span>
                <input className="input" type="date" min={today} value={moveTo} onChange={(e) => setMoveTo(e.target.value)} />
              </label>
              {/* Só grava no botão: digitar o ano passa por datas como 0002-12-10. */}
              <button type="button" className="btn btn-primary" disabled={!moveTo || moveTo < today} onClick={() => run(() =>
                saveRoutineException({ routine_id: session.id, original_date: originalDate(session), new_date: moveTo }))}>
                Remarcar
              </button>
              <Link className="btn row" href={`/rotinas/nova?id=${session.id}`}>Editar rotina</Link>
            </div>
          )}

          {editing && (
            <div className="card" style={{ display: 'grid', gap: 12 }}>
              <EventForm key={editing.id ?? 'novo'} initial={editing} onSave={(e) => run(() => saveEvent(e))} />
              {editing.id && (
                <button type="button" className="btn" onClick={() => confirm('Apagar este evento?') && run(() => deleteEvent(editing.id!))}>
                  Apagar evento
                </button>
              )}
            </div>
          )}
        </section>
      </div>
    </>
  );
}
