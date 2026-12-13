'use client';
import { addDaysISO, toISO } from '@/lib/dates';
import { deadlineLabel } from '@/lib/opportunities';
import type { Opportunity, Region } from '@/lib/types';

export const KIND: Record<Opportunity['kind'], string> = { edital: 'Edital', competicao: 'Competição', premio: 'Prêmio', outro: 'Outro' };
export const REGION: Record<Region, string> = { ro: 'Rondônia', norte: 'Norte', brasil: 'Brasil', fora: 'Fora' };

const PIN = 'M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z';
const CAL = 'M4 5h16v15H4zM4 10h16M8 3v4M16 3v4';
const Icon = ({ d }: { d: string }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
);

// Local e data numa linha própria, cada um com seu ícone. Prazo em até 7 dias em vermelho.
export function PlaceAndDate({ o, today }: { o: Opportunity; today: string }) {
  const d = deadlineLabel(o.deadline, today);
  return (
    <div className="opp-meta">
      <span><Icon d={PIN} />{REGION[o.region]}</span>
      <span className={d.urgent ? 'urgent' : undefined}><Icon d={CAL} />{d.text}</span>
    </div>
  );
}

export function OpportunityCard({ o, project, today, current, onOpen }: {
  o: Opportunity; project: string | null; today: string; current: boolean; onOpen: () => void;
}) {
  const isNew = o.status === 'nova' && toISO(new Date(o.created_at)) >= addDaysISO(today, -7);
  return (
    <button type="button" className="opp" aria-current={current} onClick={onOpen}>
      <span className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
        {isNew && <span className="tag new">Novo</span>}
        <span className="tag">{KIND[o.kind]}</span>
        {o.status === 'interesse' && <span className="tag new">Com interesse</span>}
      </span>
      <strong>{o.title}</strong>
      {project && <span className="muted">Combina com: {project}</span>}
      <PlaceAndDate o={o} today={today} />
    </button>
  );
}
