'use client';
import { useState } from 'react';
import { Pills } from '@/components/Pills';
import { dayLabel, toISO } from '@/lib/dates';
import { visible } from '@/lib/opportunities';
import type { List, Opportunity, Profile, Region } from '@/lib/types';
import { OpportunityCard, REGION } from './OpportunityCard';
import { OpportunityDetail } from './OpportunityDetail';

const REGIONS: { value: Region | 'tudo'; label: string }[] = [
  { value: 'tudo', label: 'Tudo' }, ...(Object.keys(REGION) as Region[]).map((r) => ({ value: r, label: REGION[r] })),
];

function lastSearch(p: Profile | null, today: string): string | null {
  if (!p?.last_search_at) return null;
  const iso = toISO(new Date(p.last_search_at));
  const n = p.last_search_new ?? 0;
  return `Última busca: ${dayLabel(iso, today).toLowerCase()}, ${iso.slice(8, 10)}/${iso.slice(5, 7)} · ${n} ${n === 1 ? 'novo' : 'novos'}`;
}

export function Vitrine({ items, lists, profile, today, openId, onOpen, onClose, onInterest, onDiscard }: {
  items: Opportunity[]; lists: List[]; profile: Profile | null; today: string; openId: string | null;
  onOpen: (id: string) => void; onClose: () => void;
  onInterest: (o: Opportunity) => Promise<void>; onDiscard: (o: Opportunity, reason: string) => Promise<void>;
}) {
  const [region, setRegion] = useState<Region | 'tudo'>('tudo');
  const shown = visible(items, today, region);
  const project = (o: Opportunity) => lists.find((l) => l.id === o.list_id)?.name ?? null;
  const open = items.find((o) => o.id === openId) ?? null;
  const footer = lastSearch(profile, today);

  return (
    <div className={open ? 'vitrine open' : 'vitrine'}>
      <section className="opp-list">
        <Pills label="Região" options={REGIONS} value={region} onChange={setRegion} />
        {shown.map((o) => (
          <OpportunityCard key={o.id} o={o} project={project(o)} today={today} current={o.id === openId} onOpen={() => onOpen(o.id)} />
        ))}
        {items.length === 0 && <p className="muted">Nada por aqui ainda. Copie o pedido de busca no Perfil.</p>}
        {items.length > 0 && shown.length === 0 && <p className="muted">Nada nesta região.</p>}
        {footer && <span className="muted">{footer}</span>}
      </section>
      {open && (
        <section className="opp-detail">
          <OpportunityDetail o={open} project={project(open)} today={today} onBack={onClose}
            onInterest={() => onInterest(open)} onDiscard={(r) => onDiscard(open, r)} />
        </section>
      )}
    </div>
  );
}
