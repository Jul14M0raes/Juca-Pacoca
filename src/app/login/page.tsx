'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { safeNext } from '@/lib/session';
import { supabase } from '@/lib/supabase';

// O Supabase exige e-mail; o usuário vira um e-mail interno (julita → julita@juca.app).
const toEmail = (user: string) => `${user.trim().toLowerCase()}@juca.app`;

export default function Login() {
  const router = useRouter();
  const [user, setUser] = useState('');
  const [password, setPassword] = useState('');
  const [status, setStatus] = useState<'idle' | 'sending' | 'error'>('idle');

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setStatus('sending');
    const { error } = await supabase.auth.signInWithPassword({ email: toEmail(user), password });
    if (error) setStatus('error');
    else router.replace(safeNext(new URLSearchParams(window.location.search).get('next')));
  }

  return (
    <form onSubmit={send} style={{ maxWidth: 380, margin: '15vh auto 0', display: 'flex', flexDirection: 'column', gap: 12 }}>
      <h1>Juca Paçoca</h1>
      <label className="field">
        <span>Usuário</span>
        <input className="input" required value={user} onChange={(e) => setUser(e.target.value)} autoComplete="username" autoCapitalize="none" />
      </label>
      <label className="field">
        <span>Senha</span>
        <input className="input" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
      </label>
      <button className="btn btn-primary" disabled={status === 'sending'}>Entrar</button>
      {status === 'error' && <p style={{ color: 'var(--danger)' }}>Usuário ou senha incorretos.</p>}
    </form>
  );
}
