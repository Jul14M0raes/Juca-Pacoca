'use client';

import { useState } from 'react';
import { supabase } from '@/lib/supabase';

export default function Login() {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setStatus('sending');
    const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin } });
    setStatus(error ? 'error' : 'sent');
  }

  return (
    <form onSubmit={send} style={{ maxWidth: 380, margin: '15vh auto 0', display: 'flex', flexDirection: 'column', gap: 12 }}>
      <h1>Juca Paçoca</h1>
      <label className="field">
        <span>Seu e-mail</span>
        <input className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
      </label>
      <button className="btn btn-primary" disabled={status === 'sending'}>Entrar com link no e-mail</button>
      {status === 'sent' && <p className="muted">Confira seu e-mail e toque no link para entrar.</p>}
      {status === 'error' && <p style={{ color: 'var(--danger)' }}>Não deu para enviar o link. Tente de novo em instantes.</p>}
    </form>
  );
}
