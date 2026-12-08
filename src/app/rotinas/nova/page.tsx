'use client';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { ListPicker } from '@/components/ListPicker';
import { Pills } from '@/components/Pills';
import { longDate, todayISO } from '@/lib/dates';
import { deleteInbox, deleteRoutine, getRoutine, saveRoutine } from '@/lib/db';
import { routineEndDate } from '@/lib/routine';
import type { Routine } from '@/lib/types';

const DAY_LETTERS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const DAY_NAMES = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

export default function NovaRotinaPage() {
  return <Suspense><NovaRotina /></Suspense>;
}

function NovaRotina() {
  const params = useSearchParams();
  const router = useRouter();
  const id = params.get('id');
  const inboxId = params.get('inbox');

  const [r, setR] = useState<Routine>({
    id: '', list_id: null, title: params.get('title') ?? '', weekdays: [], time: '08:00',
    start_date: todayISO(), end_kind: 'count', end_date: null, session_count: 10, remind_minutes: 60,
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (id) getRoutine(id).then((x) => x && setR(x)).catch(() => setError('Não deu para carregar a rotina.'));
  }, [id]);

  const set = (patch: Partial<Routine>) => setR((x) => ({ ...x, ...patch }));
  // ponytail: prévia ignora sessões já puladas/remarcadas desta rotina; a Agenda mostra a data certa.
  const last = routineEndDate(r, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!r.title.trim() || r.weekdays.length === 0) return setError('Dê um nome e escolha pelo menos um dia.');
    setBusy(true);
    try {
      const { id: rid, ...rest } = r;
      const saved = await saveRoutine(rid ? r : rest);
      // Se só o apagar da caixa falhar, tentar de novo atualiza esta rotina em vez de criar outra.
      set({ id: saved.id });
      if (inboxId) await deleteInbox(inboxId);
      router.push(inboxId ? '/caixa' : '/agenda');
    } catch {
      setError('Não salvou. Confira a conexão e tente de novo.');
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} style={{ display: 'grid', gap: 16 }}>
      <h1>{id ? 'Editar rotina' : 'Nova rotina'}</h1>
      <label className="field"><span>Nome</span><input className="input" value={r.title} onChange={(e) => set({ title: e.target.value })} required /></label>

      <div className="field">
        <span>Dias</span>
        <div className="row" role="group" aria-label="Dias da semana">
          {DAY_LETTERS.map((l, i) => {
            const on = r.weekdays.includes(i);
            return (
              <button key={i} type="button" aria-pressed={on} aria-label={DAY_NAMES[i]} className={on ? 'pill on' : 'pill'}
                style={{ width: 44, height: 44, borderRadius: '50%', padding: 0 }}
                onClick={() => set({ weekdays: on ? r.weekdays.filter((d) => d !== i) : [...r.weekdays, i].sort() })}>{l}</button>
            );
          })}
        </div>
      </div>

      <div className="row" style={{ alignItems: 'end' }}>
        <label className="field" style={{ flex: 1 }}><span>Horário</span><input className="input" type="time" value={r.time} onChange={(e) => set({ time: e.target.value })} required /></label>
        <label className="field" style={{ flex: 1 }}><span>Começa</span><input className="input" type="date" value={r.start_date} onChange={(e) => set({ start_date: e.target.value })} required /></label>
      </div>

      <Pills<Routine['end_kind']> label="Termina" value={r.end_kind} onChange={(end_kind) => set({ end_kind })} options={[
        { value: 'date', label: 'Numa data' }, { value: 'count', label: 'Depois de N sessões' }, { value: 'none', label: 'Sem fim' },
      ]} />
      {r.end_kind === 'date' && (
        <label className="field"><span>Até</span><input className="input" type="date" value={r.end_date ?? ''} onChange={(e) => set({ end_date: e.target.value || null })} required /></label>
      )}
      {r.end_kind === 'count' && (
        <label className="field"><span>Sessões</span><input className="input" type="number" min={1} value={r.session_count ?? ''} onChange={(e) => set({ session_count: Number(e.target.value) || null })} required /></label>
      )}
      {last && <p className="muted" aria-live="polite">Última sessão: {longDate(last)}</p>}

      <Pills label="Aviso" value={r.remind_minutes} onChange={(remind_minutes) => set({ remind_minutes })} options={[
        { value: 15, label: '15 min antes' }, { value: 60, label: '1 h antes' }, { value: 1440, label: 'Na véspera' },
      ]} />
      <ListPicker value={r.list_id} onChange={(list_id) => set({ list_id })} />

      {error && <p role="alert" style={{ color: 'var(--danger)' }}>{error}</p>}
      <button className="btn btn-primary" disabled={busy}>Salvar rotina</button>
      {id && (
        <button type="button" className="btn" onClick={async () => {
          if (!confirm('Apagar esta rotina e todas as sessões dela?')) return;
          try { await deleteRoutine(id); router.push('/agenda'); } catch { setError('Não deu para apagar. Confira a conexão.'); }
        }}>Apagar rotina</button>
      )}
    </form>
  );
}
