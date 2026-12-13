'use client';
import { useState } from 'react';
import { SEARCH_PROMPT } from '@/lib/opportunities';
import type { Profile } from '@/lib/types';

type Fields = Pick<Profile, 'about' | 'interests' | 'region_order' | 'avoid'>;
const FIELDS: { key: keyof Fields; label: string; hint: string }[] = [
  { key: 'about', label: 'Quem eu sou', hint: 'Curso, período, cidade, o que já fez' },
  { key: 'interests', label: 'Interesses', hint: 'Temas e tipos de oportunidade' },
  { key: 'region_order', label: 'Ordem de região', hint: 'Rondônia, Norte, Brasil, Fora' },
  { key: 'avoid', label: 'O que não quero', hint: 'Ex.: nada que exija mudar de cidade' },
];

export function ProfileForm({ profile, onSave }: { profile: Profile | null; onSave: (p: Fields) => Promise<void> }) {
  const [f, setF] = useState<Fields>({
    about: profile?.about ?? '', interests: profile?.interests ?? '',
    region_order: profile?.region_order ?? 'Rondônia, Norte, Brasil, Fora', avoid: profile?.avoid ?? '',
  });
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setMsg('');
    try { await onSave(f); setMsg('Salvo.'); } catch { setMsg('Não deu para salvar. Confira a conexão.'); }
    setBusy(false);
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(SEARCH_PROMPT); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { setMsg('Não deu para copiar.'); }
  };

  return (
    <form onSubmit={save} style={{ display: 'grid', gap: 12 }}>
      {FIELDS.map(({ key, label, hint }) => (
        <label key={key} className="field"><span>{label}</span>
          {key === 'region_order'
            ? <input className="input" value={f[key]} placeholder={hint} onChange={(e) => setF({ ...f, [key]: e.target.value })} />
            : <textarea className="input" value={f[key]} placeholder={hint} onChange={(e) => setF({ ...f, [key]: e.target.value })} />}
        </label>
      ))}
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <button className="btn btn-primary" disabled={busy}>Salvar</button>
        <button type="button" className="btn" onClick={copy}>{copied ? 'Copiado' : 'Copiar pedido de busca'}</button>
      </div>
      <span className="muted">Cole o pedido numa conversa com o Claude, ou numa tarefa agendada que tenha só o conector Juca Busca e a pesquisa na web.</span>
      {msg && <p className="muted" role="status">{msg}</p>}
    </form>
  );
}
