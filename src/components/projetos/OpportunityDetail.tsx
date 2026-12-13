'use client';
import Link from 'next/link';
import { useState } from 'react';
import { fromISO } from '@/lib/dates';
import { deadlineLabel } from '@/lib/opportunities';
import type { Opportunity } from '@/lib/types';
import { PlaceAndDate } from './OpportunityCard';

const ddmm = (iso: string) => fromISO(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });

export function OpportunityDetail({ o, project, today, onBack, onInterest, onDiscard }: {
  o: Opportunity; project: string | null; today: string;
  onBack: () => void; onInterest: () => Promise<void>; onDiscard: (reason: string) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async (f: () => Promise<void>) => {
    setBusy(true); setError('');
    try { await f(); } catch { setError('Não deu para salvar. Confira a conexão.'); }
    setBusy(false);
  };
  const discard = () => {
    const reason = prompt('Por que não? (o Claude lê isso na próxima busca)');
    if (reason === null) return; // cancelou: não descarta
    run(() => onDiscard(reason));
  };
  const d = deadlineLabel(o.deadline, today);

  return (
    <>
      <button type="button" className="btn" style={{ justifySelf: 'start', border: 0, paddingLeft: 0, background: 'transparent' }} onClick={onBack}>‹ Vitrine</button>
      <h2 style={{ margin: 0, fontSize: 18 }}>{o.title}</h2>
      {(o.org || o.value) && <span className="muted">{[o.org, o.value].filter(Boolean).join(' · ')}</span>}
      <PlaceAndDate o={o} today={today} />
      <div className="box">
        <span className="section-label" style={{ margin: 0 }}>Prazo</span>
        <span className={d.urgent ? 'urgent' : undefined}>{o.deadline ? d.text : 'Prazo não confirmado na página oficial'}</span>
      </div>
      {o.requirements.length > 0 && (
        <div className="box">
          <span className="section-label" style={{ margin: 0 }}>Requisitos</span>
          {o.requirements.map((r, i) => <span key={i}>{r}</span>)}
        </div>
      )}
      {o.why && (
        <div className="box">
          <span className="section-label" style={{ margin: 0 }}>Por que o Claude escolheu</span>
          <span>{o.why}</span>
        </div>
      )}
      <div className="box">
        <a href={o.url} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent)' }}>Abrir página oficial ↗</a>
        <span className="muted">Conferida em {ddmm(o.checked_on)}</span>
      </div>
      <div className="row" style={{ gap: 8 }}>
        {o.task_id
          ? <Link className="btn btn-primary" style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }} href={o.list_id ? `/listas/${o.list_id}` : '/'}>Ver a tarefa</Link>
          : <button type="button" className="btn btn-primary" style={{ flex: 1 }} disabled={busy} onClick={() => run(onInterest)}>Tenho interesse</button>}
        <button type="button" className="btn" style={{ flex: 1 }} disabled={busy} onClick={discard}>Quero não</button>
      </div>
      {!o.task_id && <span className="muted">Tenho interesse cria a tarefa{project ? ` em ${project}` : ''}, com os requisitos como checklist e aviso antes do prazo.</span>}
      {error && <p className="muted" role="alert">{error}</p>}
    </>
  );
}
