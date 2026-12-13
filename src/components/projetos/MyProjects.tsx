'use client';
import { useState } from 'react';
import type { List } from '@/lib/types';

// Projeto = lista com resumo. Salvar o resumo vazio volta a ser só lista.
export function MyProjects({ lists, onSave }: { lists: List[]; onSave: (id: string, about: string) => Promise<void> }) {
  const projects = lists.filter((l) => l.about);
  const [listId, setListId] = useState<string | null>(null);
  const [about, setAbout] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const edit = (l: List | null) => { setListId(l?.id ?? lists.find((x) => !x.about)?.id ?? ''); setAbout(l?.about ?? ''); setError(''); };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!listId) return;
    setBusy(true);
    try { await onSave(listId, about); setListId(null); } catch { setError('Não deu para salvar. Confira a conexão.'); }
    setBusy(false);
  };

  return (
    <>
      {projects.map((l) => (
        <button key={l.id} type="button" className="opp" onClick={() => edit(l)}>
          <strong>{l.name}</strong>
          <span className="muted" style={{ whiteSpace: 'pre-line' }}>{l.about}</span>
        </button>
      ))}
      {projects.length === 0 && listId === null && <p className="muted">Nenhum projeto ainda. Uma lista com resumo vira projeto, e o Claude busca editais para ela.</p>}
      {listId === null
        ? <button type="button" className="btn btn-dashed" onClick={() => edit(null)}>+ Transformar lista em projeto</button>
        : (
          <form className="box" onSubmit={save} style={{ gap: 12 }}>
            <label className="field"><span>Lista</span>
              <select className="input" value={listId} onChange={(e) => setListId(e.target.value)}>
                {lists.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
              </select>
            </label>
            <label className="field"><span>Resumo e temas</span>
              <textarea className="input" value={about} onChange={(e) => setAbout(e.target.value)} placeholder="Do que se trata, temas, o que você busca para ele" />
            </label>
            <span className="muted">Salvar vazio desfaz o projeto (a lista continua).</span>
            <div className="row" style={{ gap: 8 }}>
              <button className="btn btn-primary" disabled={busy}>Salvar</button>
              <button type="button" className="btn" onClick={() => setListId(null)}>Cancelar</button>
            </div>
            {error && <p className="muted" role="alert">{error}</p>}
          </form>
        )}
    </>
  );
}
