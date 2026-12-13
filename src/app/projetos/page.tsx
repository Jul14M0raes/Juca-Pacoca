'use client';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useState } from 'react';
import { MyProjects } from '@/components/projetos/MyProjects';
import { ProfileForm } from '@/components/projetos/ProfileForm';
import { Vitrine } from '@/components/projetos/Vitrine';
import { todayISO } from '@/lib/dates';
import { discardOpportunity, getProfile, listLists, listOpportunities, markInterest, saveProfile, setListAbout } from '@/lib/db';
import type { List, Opportunity, Profile } from '@/lib/types';

const TABS = [{ id: 'vitrine', label: 'Vitrine' }, { id: 'projetos', label: 'Meus projetos' }, { id: 'perfil', label: 'Perfil' }] as const;
type Tab = (typeof TABS)[number]['id'];

export default function ProjetosPage() {
  return <Suspense><Projetos /></Suspense>;
}

// Aba e oportunidade aberta ficam no endereço (?aba=, ?id=): o voltar do Android fecha o detalhe.
function Projetos() {
  const router = useRouter();
  const params = useSearchParams();
  const tab: Tab = TABS.some((t) => t.id === params.get('aba')) ? params.get('aba') as Tab : 'vitrine';
  const openId = params.get('id');

  const [today, setToday] = useState<string | null>(null);
  const [items, setItems] = useState<Opportunity[] | null>(null);
  const [lists, setLists] = useState<List[]>([]);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const [o, l, p] = await Promise.all([listOpportunities(), listLists(), getProfile()]);
      setItems(o); setLists(l); setProfile(p); setError('');
    } catch {
      setError('Sem conexão: não deu para carregar a vitrine.');
    }
  }, []);

  useEffect(() => {
    // A data de hoje vem do aparelho, nunca do build.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setToday(todayISO());
    load();
  }, [load]);

  const go = (q: string) => router.push(q ? `/projetos?${q}` : '/projetos');

  return (
    <>
      <div><p className="eyebrow">vitrine de editais</p><h1>Projetos</h1></div>
      <div className="pills" role="tablist" aria-label="Seções de Projetos">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'pill on' : 'pill'}
            onClick={() => router.replace(t.id === 'vitrine' ? '/projetos' : `/projetos?aba=${t.id}`)}>{t.label}</button>
        ))}
      </div>
      {error && <p className="muted" role="alert">{error}</p>}
      {tab === 'vitrine' && items && today && (
        <Vitrine items={items} lists={lists} profile={profile} today={today} openId={openId}
          onOpen={(id) => go(`id=${id}`)} onClose={() => router.back()}
          onInterest={async (o) => { await markInterest(o, today); await load(); }}
          onDiscard={async (o, reason) => { await discardOpportunity(o.id, reason); router.replace('/projetos'); await load(); }} />
      )}
      {tab === 'projetos' && items && (
        <MyProjects lists={lists} onSave={async (id, about) => { await setListAbout(id, about); await load(); }} />
      )}
      {tab === 'perfil' && items && (
        <ProfileForm profile={profile} onSave={async (p) => { await saveProfile(p); await load(); }} />
      )}
    </>
  );
}
