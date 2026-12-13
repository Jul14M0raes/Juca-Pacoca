'use client';

import { useEffect, useState } from 'react';
import type { OAuthAuthorizationDetails } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';

// Tela de aprovação do servidor OAuth 2.1 do Supabase Auth (Authentication > OAuth Server >
// "Authorization path" = /oauth/consent). O Supabase manda para cá com ?authorization_id=...
// depois que o Claude (ou outro app) pede acesso. Só chega aqui com sessão: o AppShell manda
// para o login e volta.

const host = (uri: string) => { try { return new URL(uri).host; } catch { return uri; } };
const isLoopback = (uri: string) => /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host(uri));

export default function Consent() {
  const [details, setDetails] = useState<OAuthAuthorizationDetails | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'sending' | 'error'>('loading');
  const [error, setError] = useState('');

  useEffect(() => {
    async function load() {
      const authId = new URLSearchParams(window.location.search).get('authorization_id');
      if (!authId) throw new Error('Pedido de acesso sem identificação.');
      const { data, error: e } = await supabase.auth.oauth.getAuthorizationDetails(authId);
      if (e || !data) throw new Error(e?.message ?? 'Pedido de acesso não encontrado ou vencido.');
      // Já aprovado antes com os mesmos escopos: o Supabase devolve direto para o app.
      if ('redirect_url' in data) { window.location.href = data.redirect_url; return; }
      setDetails(data);
      setState('ready');
    }
    load().catch((e: Error) => { setError(e.message); setState('error'); });
  }, []);

  async function decide(approve: boolean) {
    if (!details) return;
    const id = details.authorization_id;
    setState('sending');
    const { data, error: e } = approve
      ? await supabase.auth.oauth.approveAuthorization(id, { skipBrowserRedirect: true })
      : await supabase.auth.oauth.denyAuthorization(id, { skipBrowserRedirect: true });
    if (e || !data) { setState('error'); setError(e?.message ?? 'Não deu certo. Tente conectar de novo.'); return; }
    window.location.href = data.redirect_url;
  }

  if (state === 'loading') return <p className="muted" style={{ margin: '15vh auto 0', maxWidth: 420 }}>Carregando pedido de acesso…</p>;
  if (state === 'error') return <p style={{ margin: '15vh auto 0', maxWidth: 420, color: 'var(--danger)' }}>{error}</p>;

  const d = details!;
  const name = d.client.name || 'Um aplicativo';
  return (
    <div style={{ maxWidth: 420, margin: '10vh auto 0', display: 'flex', flexDirection: 'column', gap: 14 }}>
      <h1>Conectar ao Juca Paçoca?</h1>
      <p><strong>{name}</strong> quer acessar o Juca Paçoca como <strong>{d.user.email}</strong>.</p>
      <p className="muted">Depois de aprovar, você volta para <strong>{host(d.redirect_uri)}</strong>.</p>
      {isLoopback(d.redirect_uri) && (
        <p style={{ color: 'var(--danger)' }}>Atenção: o retorno é para este computador ({host(d.redirect_uri)}). Só aprove se foi você quem acabou de conectar, por exemplo pelo Claude Code.</p>
      )}
      <div className="card" style={{ display: 'block' }}>
        <p style={{ margin: '0 0 6px' }}>Ele vai poder:</p>
        <ul style={{ margin: 0, paddingLeft: 18 }}>
          <li>ver suas listas, tarefas, agenda, anotações e dinheiro;</li>
          <li>criar e editar tarefas, eventos, anotações e listas, registrar gastos e marcar contas como pagas.</li>
        </ul>
        <p className="muted" style={{ margin: '8px 0 0' }}>Ele não apaga nada e não vê o inventário de contas (logins).</p>
      </div>
      {d.scope && <p className="muted">Escopos pedidos: {d.scope}</p>}
      <div style={{ display: 'flex', gap: 10 }}>
        <button className="btn btn-primary" disabled={state === 'sending'} onClick={() => decide(true)}>Aprovar</button>
        <button className="btn" disabled={state === 'sending'} onClick={() => decide(false)}>Recusar</button>
      </div>
      <p className="muted">Para desconectar depois, remova o conector no Claude.</p>
    </div>
  );
}
