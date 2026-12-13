'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { ItemRow } from '@/components/ItemRow';
import { TaskForm } from '@/components/TaskForm';
import { buildDays, overdueBills, overdueTasks, upcomingDeadlines } from '@/lib/agenda';
import { enqueueCapture, flushCaptures, pendingCaptures } from '@/lib/capture';
import { longDate, shortDate, todayISO } from '@/lib/dates';
import { holidayOn } from '@/lib/holidays';
import { completeTask, countInbox, deleteTask, listLists, loadAgendaData, payBill, saveTask, sendCapture } from '@/lib/db';
import { askAmount, isPaid } from '@/lib/money';
import { enablePush, pushSupported } from '@/lib/push';
import type { AgendaData, AgendaItem, List, Task } from '@/lib/types';
import { ThemeToggle } from '@/components/ThemeToggle';

export default function Home() {
  const [today, setToday] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [inboxCount, setInboxCount] = useState(0);
  const [data, setData] = useState<AgendaData | null>(null);
  const [lists, setLists] = useState<Record<string, List>>({});
  const [error, setError] = useState('');
  const [askPush, setAskPush] = useState(false);
  const [editing, setEditing] = useState<Task | null>(null);


  const loadAgenda = useCallback(async () => {
    try {
      setData(await loadAgendaData());
    } catch {
      setError('Sem conexão e nada salvo no aparelho ainda.');
    }
    listLists().then((ls) => setLists(Object.fromEntries(ls.map((l) => [l.id, l])))).catch(() => {});
  }, []);

  const refreshCount = useCallback(async () => {
    const pending = (await pendingCaptures()).length;
    const remote = await countInbox().catch(() => 0);
    setInboxCount(remote + pending);
  }, []);

  const sync = useCallback(async () => {
    await flushCaptures(sendCapture);
    await refreshCount();
  }, [refreshCount]);

  useEffect(() => {
    // A data de hoje vem do aparelho, nunca do momento do build (a página é pré-renderizada).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setToday(todayISO());
    setAskPush(pushSupported() && Notification.permission !== 'granted');
    // Com permissão já dada, regrava a assinatura: o navegador pode ter trocado o endereço.
    if (pushSupported() && Notification.permission === 'granted') enablePush().catch(() => {});
    sync();
    loadAgenda();
    // O app volta do segundo plano no dia seguinte: recalcula "hoje" e recarrega.
    const resume = () => {
      if (document.visibilityState !== 'visible') return;
      setToday(todayISO());
      sync();
      loadAgenda();
    };
    window.addEventListener('online', sync);
    document.addEventListener('visibilitychange', resume);
    return () => {
      window.removeEventListener('online', sync);
      document.removeEventListener('visibilitychange', resume);
    };
  }, [sync, loadAgenda]);

  // Editar ou apagar uma tarefa; o formulário só fecha se gravou.
  async function change(fn: () => Promise<unknown>) {
    setError('');
    try { await fn(); setEditing(null); await loadAgenda(); } catch { setError('Não salvou. Confira a conexão e tente de novo.'); }
  }

  async function turnOnPush() {
    try {
      const r = await enablePush();
      if (r === 'ok') setAskPush(false);
      else if (r === 'denied') setError('Avisos bloqueados. Libere as notificações do Juca nas configurações do navegador.');
    } catch {
      setError('Não deu para ativar os avisos. Confira a conexão.');
    }
  }

  async function complete(t: Task) {
    try {
      await completeTask(t, todayISO());
      await loadAgenda();
    } catch {
      setError('Não deu para concluir. Confira a conexão.');
    }
  }

  async function pay(item: AgendaItem) {
    const b = data?.bills?.find((x) => x.id === item.id);
    const amount = b && askAmount(b);
    if (!b || amount === undefined) return;
    try {
      await payBill(b.id, item.date, amount);
      await loadAgenda();
    } catch {
      setError('Não deu para marcar como paga. Confira a conexão.');
    }
  }

  const row = (item: AgendaItem) => {
    const task = item.kind === 'task' ? data!.tasks.find((t) => t.id === item.id) : undefined;
    const bill = item.kind === 'bill' ? data!.bills?.find((b) => b.id === item.id) : undefined;
    return (
      <ItemRow key={`${item.kind}:${item.id}:${item.date}`} item={item}
        list={item.list_id ? lists[item.list_id] : undefined}
        onComplete={task ? () => complete(task) : undefined}
        onOpen={task ? () => setEditing(task) : undefined}
        onPay={bill && !isPaid(bill, data!.payments ?? [], item.date) ? () => pay(item) : undefined} />
    );
  };
  const overdue = today && data ? overdueTasks(today, data.tasks) : [];
  const lateBills = today && data ? overdueBills(today, data) : [];
  const days = today && data ? buildDays(today, 3, data) : [];
  const deadlines = today && data ? upcomingDeadlines(today, data).slice(0, 4) : [];

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    await enqueueCapture(text);
    setText('');
    await refreshCount();
    sync();
  }

  return (
    <>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <p className="muted" style={{ margin: 0 }}>{today ? longDate(today) : ' '}</p>
        <div className="row" style={{ gap: 4 }}>
          <Link href="/buscar" className="theme-btn" aria-label="Buscar">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M11 18a7 7 0 1 1 0-14 7 7 0 0 1 0 14zM21 21l-5-5" />
            </svg>
          </Link>
          <ThemeToggle className="only-sm" />
        </div>
      </div>
      <form className="row" onSubmit={add} style={{ gap: 8, margin: '12px 0' }}>
        <label htmlFor="anotar" className="sr-only">Anotar</label>
        <input id="anotar" className="input" placeholder="Anotar…" value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" />
        <button className="btn btn-primary" aria-label="Adicionar">+</button>
      </form>
      <Link href="/caixa" className="card row" style={{ justifyContent: 'space-between' }}>
        <span>Sem lista ainda</span>
        <span className="tag">{inboxCount}</span>
      </Link>

      {askPush && (
        <div className="card row" style={{ marginTop: 12, justifyContent: 'space-between' }}>
          <span>Receba avisos de provas, eventos e rotinas no celular.</span>
          <button type="button" className="btn btn-primary" onClick={turnOnPush}>Ativar avisos</button>
        </div>
      )}

      {error && <p role="alert" style={{ color: 'var(--danger)' }}>{error}</p>}

      {editing && (
        <div className="card" style={{ display: 'grid', gap: 12, marginTop: 16 }}>
          <TaskForm key={editing.id} initial={editing} onSave={(t) => change(() => saveTask(t))} />
          <div className="row">
            <button type="button" className="btn" onClick={() => setEditing(null)}>Cancelar</button>
            <button type="button" className="btn" style={{ marginLeft: 'auto' }}
              onClick={() => confirm('Apagar esta tarefa?') && change(() => deleteTask(editing.id))}>Apagar tarefa</button>
          </div>
        </div>
      )}

      {overdue.length + lateBills.length > 0 && (
        <section className="day" style={{ marginTop: 20 }}>
          <h2 className="section-label" style={{ color: 'var(--danger)' }}>Atrasadas</h2>
          {overdue.map((t) => row({
            kind: 'task', id: t.id, title: t.title, time: t.due_time, list_id: t.list_id,
            subtitle: shortDate(t.due_date!), date: t.due_date!,
          }))}
          {lateBills.map((b) => row({ ...b, subtitle: `venceu ${shortDate(b.date)} · ${b.subtitle}` }))}
        </section>
      )}

      {deadlines.length > 0 && (
        <section style={{ marginTop: 20 }}>
          <h2 className="section-label">Prazos</h2>
          <div className="countdowns">
            {deadlines.map((d) => (
              <Link key={d.id} href={`/agenda?date=${d.date}`} className={`countdown${d.days <= 2 ? ' urgent' : d.days <= 7 ? ' soon' : ''}`}>
                <span className="cd-num">{d.days === 0 ? 'hoje' : d.days}</span>
                <span className="cd-unit">{d.days === 0 ? '' : d.days === 1 ? 'dia' : 'dias'}</span>
                <span className="cd-title">{d.title}</span>
                <span className="cd-date">{longDate(d.date)}</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <div className="days" style={{ marginTop: 20 }}>
        {days.map((d) => (
          <section key={d.date} className="day">
            <h2 className="section-label">{d.label} · {shortDate(d.date)}{holidayOn(d.date) && <span className="holiday-chip">{holidayOn(d.date)!.name}</span>}</h2>
            {d.items.length ? d.items.map(row) : <p className="muted">Nada por aqui</p>}
          </section>
        ))}
      </div>
    </>
  );
}
