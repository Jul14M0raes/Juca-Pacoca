'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { enqueueCapture, flushCaptures, pendingCaptures } from '@/lib/capture';
import { longDate, todayISO } from '@/lib/dates';
import { countInbox, sendCapture } from '@/lib/db';

export default function Home() {
  const [today, setToday] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [inboxCount, setInboxCount] = useState(0);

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
    setToday(todayISO());
    sync();
    window.addEventListener('online', sync);
    return () => window.removeEventListener('online', sync);
  }, [sync]);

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
      <p className="muted">{today ? longDate(today) : ' '}</p>
      <form className="row" onSubmit={add} style={{ gap: 8, margin: '12px 0' }}>
        <label htmlFor="anotar" className="sr-only">Anotar</label>
        <input id="anotar" className="input" placeholder="Anotar…" value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" />
        <button className="btn btn-primary" aria-label="Adicionar">+</button>
      </form>
      <Link href="/caixa" className="card row" style={{ justifyContent: 'space-between' }}>
        <span>Sem lista ainda</span>
        <span className="tag">{inboxCount}</span>
      </Link>
    </>
  );
}
