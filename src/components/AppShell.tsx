'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { syncSoon } from '@/lib/db';
import { canEnter } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import { isAuthRetryableFetchError } from '@supabase/supabase-js';
import { ThemeToggle } from './ThemeToggle';

const ITEMS = [
  { href: '/', label: 'Início', icon: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z' },
  { href: '/listas', label: 'Listas', icon: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01' },
  { href: '/agenda', label: 'Agenda', icon: 'M4 5h16v16H4zM4 10h16M9 3v4M15 3v4' },
  { href: '/anotacoes', label: 'Anotações', icon: 'M6 3h9l4 4v14H6zM9.5 10h6M9.5 14h6M9.5 18h3.5' },
  { href: '/dinheiro', label: 'Dinheiro', icon: 'M12 3v18M17 7H9.5a3 3 0 0 0 0 6h5a3 3 0 0 1 0 6H6' },
  { href: '/projetos', label: 'Projetos', icon: 'M12 3l2.7 5.5 6 .9-4.4 4.2 1 6-5.3-2.8-5.3 2.8 1-6-4.4-4.2 6-.9z' },
];

export default function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [ready, setReady] = useState(false);

  // Sem sessão, vai para /login. A sessão fica guardada no aparelho (funciona sem internet).
  useEffect(() => {
    if (path === '/login') return;
    supabase.auth.getSession().then(({ data, error }) => {
      if (canEnter(!!data.session, isAuthRetryableFetchError(error), navigator.onLine)) setReady(true);
      // Vindo da aprovação do conector, volta para lá depois do login.
      else router.replace(path.startsWith('/oauth') ? `/login?next=${encodeURIComponent(path + window.location.search)}` : '/login');
    });
  }, [path, router]);

  // Service worker em qualquer tela (o app abre sem internet); avisos só com sessão.
  useEffect(() => {
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  }, []);
  useEffect(() => { if (ready) syncSoon(); }, [ready]);

  if (path === '/login') return <main className="main">{children}</main>;
  // Tela de aprovação do conector: sem menu, só depois de confirmar a sessão.
  if (path.startsWith('/oauth')) return <main className="main">{ready ? children : null}</main>;

  const active = (href: string) => (href === '/' ? path === '/' : path.startsWith(href));

  return (
    <div className="shell">
      <nav className="nav" aria-label="Navegação principal">
        <span className="brand">Juca Paçoca</span>
        {ITEMS.map((it) => (
          <Link key={it.href} href={it.href} aria-current={active(it.href) ? 'page' : undefined}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d={it.icon} />
            </svg>
            {it.label}
          </Link>
        ))}
        <ThemeToggle />
      </nav>
      <main className="main">{ready ? children : null}</main>
    </div>
  );
}
