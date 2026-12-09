'use client';
import { useEffect, useState } from 'react';

// Tema: automático (segue o aparelho), claro ou escuro. Fica guardado no aparelho.
// O script em layout.tsx aplica a escolha antes da tela aparecer, sem piscar.
export type Theme = 'auto' | 'light' | 'dark';
export const THEME_KEY = 'juca-tema';
const NEXT: Record<Theme, Theme> = { auto: 'light', light: 'dark', dark: 'auto' };
const LABEL: Record<Theme, string> = { auto: 'Tema automático', light: 'Tema claro', dark: 'Tema escuro' };
const ICON: Record<Theme, string> = {
  auto: 'M12 3a9 9 0 1 0 0 18zM12 3a9 9 0 0 1 0 18',
  light: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  dark: 'M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z',
};

export function applyTheme(t: Theme) {
  if (t === 'auto') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = t;
  // Barra do sistema na cor do fundo
  const dark = t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#111416' : '#f3f4f1');
}

export function ThemeToggle({ className = '' }: { className?: string }) {
  const [theme, setTheme] = useState<Theme>('auto');
  useEffect(() => {
    const saved = localStorage.getItem(THEME_KEY) as Theme | null;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- escolha guardada só existe no navegador
    if (saved && saved in NEXT) setTheme(saved);
  }, []);
  const change = () => {
    const t = NEXT[theme];
    setTheme(t);
    localStorage.setItem(THEME_KEY, t);
    applyTheme(t);
  };
  return (
    <button type="button" className={`theme-btn ${className}`} onClick={change} aria-label={`${LABEL[theme]}. Tocar para trocar`}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={ICON[theme]} />
      </svg>
      {LABEL[theme].replace('Tema ', '').replace(/^./, (c) => c.toUpperCase())}
    </button>
  );
}
