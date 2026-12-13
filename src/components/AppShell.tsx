'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Fragment, useEffect, useRef, useState } from 'react';
import { syncSoon } from '@/lib/db';
import { canEnter } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import { isAuthRetryableFetchError } from '@supabase/supabase-js';
import { Icon } from './Icon';
import { NewSheet } from './NewSheet';
import { ThemeToggle } from './ThemeToggle';

// `wide`: só no trilho (tablet/computador); no celular fica dentro de "Mais".
const ITEMS = [
  { href: '/', label: 'Início', icon: 'home' },
  { href: '/listas', label: 'Listas', icon: 'list' },
  { href: '/agenda', label: 'Agenda', icon: 'cal' },
  { href: '/dinheiro', label: 'Dinheiro', icon: 'money', wide: true },
  { href: '/projetos', label: 'Projetos', icon: 'star', wide: true },
  { href: '/anotacoes', label: 'Arquivos', icon: 'files', wide: true },
  { href: '/buscar', label: 'Buscar', icon: 'search', wide: true },
] as const;
const ARQUIVOS = ['/anotacoes', '/certificados', '/contas'];

export default function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [creating, setCreating] = useState(false);
  const [version, setVersion] = useState(0);
  const more = useRef<HTMLDialogElement>(null);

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

  const active = (href: string) =>
    href === '/' ? path === '/' : href === '/anotacoes' ? ARQUIVOS.some((p) => path.startsWith(p)) : path.startsWith(href);
  const inMore = ITEMS.some((it) => 'wide' in it && active(it.href));

  return (
    <div className="shell">
      <nav className="nav" aria-label="Navegação principal">
        <span className="brand">Juca Paçoca</span>
        {ITEMS.map((it) => (
          <Fragment key={it.href}>
            {/* O + fica no meio da barra; no trilho o CSS o leva para o topo. */}
            {it.href === '/agenda' && (
              <button type="button" className="fab" aria-label="Novo" onClick={() => setCreating(true)}>
                <Icon name="plus" size={26} /><span>Novo</span>
              </button>
            )}
            <Link href={it.href} className={'wide' in it ? 'wide' : undefined} aria-current={active(it.href) ? 'page' : undefined}>
              <Icon name={it.icon} />
              {it.label}
            </Link>
          </Fragment>
        ))}
        <button type="button" className={inMore ? 'tab on' : 'tab'} onClick={() => more.current?.showModal()}>
          <Icon name="more" />Mais
        </button>
        <ThemeToggle />
      </nav>
      {/* A chave recarrega a tela aberta depois de criar algo pelo +. */}
      <main key={version} className="main">{ready ? children : null}</main>

      <dialog ref={more} className="sheet" aria-label="Mais" onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
        <div className="sheet-head"><strong>Mais</strong><button type="button" className="btn" onClick={() => more.current?.close()}>Fechar</button></div>
        <div className="tiles-2">
          {ITEMS.filter((it) => 'wide' in it).map((it) => (
            <Link key={it.href} href={it.href} className="big-tile" onClick={() => more.current?.close()}>
              <Icon name={it.icon} size={26} />{it.label}
            </Link>
          ))}
        </div>
        <ThemeToggle />
      </dialog>

      {creating && <NewSheet onClose={() => setCreating(false)} onSaved={() => setVersion((v) => v + 1)} />}
    </div>
  );
}
