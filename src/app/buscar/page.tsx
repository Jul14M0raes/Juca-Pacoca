'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { search, type SearchResult } from '@/lib/db';

const GROUPS: { kind: SearchResult['kind']; label: string }[] = [
  { kind: 'conta', label: 'Contas' }, { kind: 'tarefa', label: 'Tarefas' }, { kind: 'evento', label: 'Eventos' },
  { kind: 'rotina', label: 'Rotinas' }, { kind: 'link', label: 'Links' }, { kind: 'anotacao', label: 'Anotações' },
  { kind: 'conta_pagar', label: 'Contas a pagar' }, { kind: 'assinatura', label: 'Assinaturas' }, { kind: 'certificado', label: 'Certificados' },
  { kind: 'lista', label: 'Listas' }, { kind: 'caixa', label: 'Sem lista ainda' },
];

// Para onde cada resultado leva.
function hrefOf(r: SearchResult): string {
  switch (r.kind) {
    case 'conta': return '/contas';
    case 'evento': return `/agenda?date=${r.subtitle}`;
    case 'rotina': return `/rotinas/nova?id=${r.id}`;
    case 'caixa': return '/caixa';
    case 'anotacao': return r.list_id ? `/listas/${r.list_id}` : '/anotacoes';
    case 'conta_pagar': case 'assinatura': return '/dinheiro';
    case 'certificado': return '/certificados';
    default: return r.list_id ? `/listas/${r.list_id}` : '/';
  }
}

export default function Buscar() {
  const [q, setQ] = useState('');
  const [results, setResults] = useState<SearchResult[] | null>(null);
  const [error, setError] = useState('');
  // Resultados de uma busca antiga não aparecem enquanto o termo tem menos de 2 letras.
  const shown = q.trim().length >= 2 ? results : null;

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) return;
    let stale = false;
    const t = setTimeout(() => {
      search(term)
        .then((r) => { if (!stale) { setResults(r); setError(''); } })
        .catch(() => { if (!stale) setError('A busca precisa de internet.'); });
    }, 250);
    return () => { stale = true; clearTimeout(t); };
  }, [q]);

  return (
    <>
      <h1>Buscar</h1>
      <label htmlFor="busca" className="sr-only">Buscar em tudo</label>
      <input id="busca" className="input" type="search" autoFocus placeholder="Buscar em tudo…" value={q} onChange={(e) => setQ(e.target.value)} style={{ margin: '12px 0' }} />
      {error && <p role="alert" style={{ color: 'var(--danger)' }}>{error}</p>}

      <div aria-live="polite">
        {shown && shown.length === 0 && <p className="muted">Nada encontrado para “{q.trim()}”</p>}
        {shown && shown.length > 0 && <p className="muted">{shown.length} {shown.length === 1 ? 'resultado' : 'resultados'}</p>}
      </div>

      {shown && GROUPS.map((g) => {
        const rs = shown.filter((r) => r.kind === g.kind);
        if (!rs.length) return null;
        return (
          <section key={g.kind} style={{ display: 'grid', gap: 8, marginTop: 16 }}>
            <h2 className="section-label">{g.label}</h2>
            {rs.map((r) => (
              <Link key={`${r.kind}:${r.id}`} href={hrefOf(r)} className="card">
                <div>{r.title}</div>
                {r.subtitle && <div className="sub">{r.subtitle}</div>}
              </Link>
            ))}
          </section>
        );
      })}
    </>
  );
}
