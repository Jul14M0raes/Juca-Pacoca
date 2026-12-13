'use client';
import { ArquivosHead } from '@/components/ArquivosHead';
import { useCallback, useEffect, useState } from 'react';
import { deleteAccount, listAccounts, saveAccount } from '@/lib/db';
import type { Account } from '@/lib/types';

// Inventário: saber que a conta existe e com qual login. Nunca a senha.
export default function Contas() {
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [editing, setEditing] = useState<Partial<Account> | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(() => listAccounts().then(setAccounts).catch(() => setError('Sem conexão: não deu para carregar as contas.')), []);
  useEffect(() => { load(); }, [load]);

  const run = async (fn: () => Promise<unknown>) => {
    setError('');
    try { await fn(); setEditing(null); await load(); } catch { setError('Não salvou. Confira a conexão e tente de novo.'); }
  };

  return (
    <>
      <ArquivosHead on="/contas" />
      <p className="card" style={{ margin: '12px 0' }}>
        <strong>Sem senhas aqui.</strong> Elas ficam no gerenciador de senhas do Google ou no Bitwarden.
      </p>
      {error && <p role="alert" style={{ color: 'var(--danger)' }}>{error}</p>}

      <div style={{ display: 'grid', gap: 8 }}>
        {accounts?.map((a) => (
          <div key={a.id} className="card row">
            <button type="button" className="plain" style={{ flex: 1, minWidth: 0 }} onClick={() => setEditing(a)} aria-label={`Editar ${a.service}`}>
              <div>{a.service}</div>
              {(a.login || a.note) && <div className="sub">{[a.login, a.note].filter(Boolean).join(' · ')}</div>}
            </button>
            {a.url && <a className="btn row" href={a.url} target="_blank" rel="noopener noreferrer" aria-label={`Abrir ${a.service}`}>↗</a>}
          </div>
        ))}
        {!editing && <button type="button" className="btn btn-dashed" onClick={() => setEditing({})}>+ Nova conta</button>}
      </div>

      {editing && <AccountEditor key={editing.id ?? 'nova'} initial={editing} onCancel={() => setEditing(null)}
        onSave={(a) => run(() => saveAccount(a))}
        onDelete={editing.id ? () => confirm(`Apagar ${editing.service} da lista?`) && run(() => deleteAccount(editing.id!)) : undefined} />}
    </>
  );
}

function AccountEditor({ initial, onSave, onCancel, onDelete }: {
  initial: Partial<Account>; onSave: (a: Partial<Account>) => void; onCancel: () => void; onDelete?: () => void;
}) {
  const [service, setService] = useState(initial.service ?? '');
  const [url, setUrl] = useState(initial.url ?? '');
  const [login, setLogin] = useState(initial.login ?? '');
  const [note, setNote] = useState(initial.note ?? '');
  return (
    <form className="card" style={{ display: 'grid', gap: 16, marginTop: 16 }}
      onSubmit={(e) => { e.preventDefault(); if (service.trim()) onSave({ ...initial, service: service.trim(), url: url.trim() || null, login: login.trim() || null, note: note.trim() || null }); }}>
      <label className="field"><span>Serviço</span><input className="input" value={service} onChange={(e) => setService(e.target.value)} required /></label>
      <label className="field"><span>Link</span><input className="input" type="url" value={url} onChange={(e) => setUrl(e.target.value)} /></label>
      <label className="field"><span>Login usado</span><input className="input" value={login} onChange={(e) => setLogin(e.target.value)} autoComplete="off" /></label>
      <label className="field"><span>Observação</span><input className="input" value={note} onChange={(e) => setNote(e.target.value)} autoComplete="off" /></label>
      <div className="row">
        <button className="btn btn-primary">Salvar</button>
        <button type="button" className="btn" onClick={onCancel}>Cancelar</button>
        {onDelete && <button type="button" className="btn" onClick={onDelete} style={{ marginLeft: 'auto' }}>Apagar</button>}
      </div>
    </form>
  );
}
