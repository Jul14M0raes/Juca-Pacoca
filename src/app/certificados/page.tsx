'use client';
import { ArquivosHead } from '@/components/ArquivosHead';
import { useCallback, useEffect, useState } from 'react';
import { Pills } from '@/components/Pills';
import { fromISO, todayISO } from '@/lib/dates';
import { compressImage, formatBytes, MAX_UPLOAD } from '@/lib/compress';
import { certificateUrl, deleteCertificate, listCertificates, saveCertificate } from '@/lib/db';
import type { Certificate } from '@/lib/types';

const year = (c: Certificate) => c.date?.slice(0, 4) ?? 'sem data';
const fmtHours = (h: number) => `${h.toLocaleString('pt-BR')} h`;
const brDate = (iso: string) => fromISO(iso).toLocaleDateString('pt-BR');

// Certificados com arquivo, filtro por ano e total de horas (para atualizar o Lattes).
export default function Certificados() {
  const [items, setItems] = useState<Certificate[] | null>(null);
  const [filter, setFilter] = useState<string>('todos');
  const [editing, setEditing] = useState<Partial<Certificate> | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(() => listCertificates().then(setItems).catch(() => setError('Sem conexão: não deu para carregar os certificados.')), []);
  useEffect(() => { load(); }, [load]);

  const run = async (fn: () => Promise<unknown>) => {
    setError('');
    try { await fn(); setEditing(null); await load(); } catch { setError('Não salvou. Confira a conexão e tente de novo.'); }
  };

  async function open(path: string) {
    // Abre a aba antes de esperar o link: depois de um await o celular bloqueia a janela nova.
    const w = window.open('', '_blank');
    try {
      const url = await certificateUrl(path);
      if (w) w.location.href = url; else window.location.assign(url);
    } catch {
      w?.close();
      setError('Não deu para abrir o arquivo. Confira a conexão.');
    }
  }

  const years = [...new Set((items ?? []).map(year))];
  const shown = (items ?? []).filter((c) => filter === 'todos' || year(c) === filter);
  const hours = shown.reduce((sum, c) => sum + (c.hours ?? 0), 0);

  return (
    <>
      <ArquivosHead on="/certificados" />
      {error && <p role="alert" style={{ color: 'var(--danger)' }}>{error}</p>}
      {years.length > 1 && (
        <Pills<string> label="Ano" value={filter} onChange={setFilter}
          options={[{ value: 'todos', label: 'Todos' }, ...years.map((y) => ({ value: y, label: y }))]} />
      )}
      <p className="card" style={{ margin: '12px 0' }}>
        <span>{shown.length} {shown.length === 1 ? 'certificado' : 'certificados'}</span>
        <strong>{fmtHours(hours)}</strong>
      </p>

      <div style={{ display: 'grid', gap: 8 }}>
        {shown.map((c) => (
          <div key={c.id} className="card row">
            <button type="button" className="plain" style={{ flex: 1, minWidth: 0 }} onClick={() => setEditing(c)} aria-label={`Editar ${c.name}`}>
              <div>{c.name}</div>
              <div className="sub">{[c.institution, c.date ? brDate(c.date) : 'sem data', c.hours !== null && fmtHours(c.hours)].filter(Boolean).join(' · ')}</div>
            </button>
            {c.file_path && <button type="button" className="btn" onClick={() => open(c.file_path!)} aria-label={`Abrir arquivo de ${c.name}`}>Abrir</button>}
          </div>
        ))}
        {!editing && <button type="button" className="btn btn-dashed" onClick={() => setEditing({})}>+ Novo certificado</button>}
      </div>

      {editing && <CertEditor key={editing.id ?? 'novo'} initial={editing} onCancel={() => setEditing(null)}
        onSave={(c, file) => run(() => saveCertificate(c, file))}
        onDelete={editing.id ? () => confirm(`Apagar ${editing.name} e o arquivo dele?`) && run(() => deleteCertificate(editing as Certificate)) : undefined} />}
    </>
  );
}

function CertEditor({ initial, onSave, onCancel, onDelete }: {
  initial: Partial<Certificate>; onSave: (c: Partial<Certificate>, file: File | null) => Promise<void>; onCancel: () => void; onDelete?: () => void;
}) {
  const [name, setName] = useState(initial.name ?? '');
  const [institution, setInstitution] = useState(initial.institution ?? '');
  const [date, setDate] = useState(initial.date ?? todayISO());
  const [hours, setHours] = useState(initial.hours == null ? '' : String(initial.hours).replace('.', ','));
  const [file, setFile] = useState<File | null>(null);
  const [fileInfo, setFileInfo] = useState('');
  const [busy, setBusy] = useState(false);

  // Compacta a foto na hora em que ela é escolhida e mostra quanto diminuiu.
  async function pick(f: File | null) {
    setFile(null); setFileInfo('');
    if (!f) return;
    setFileInfo('Compactando…');
    const small = await compressImage(f).catch(() => f);
    if (small.size > MAX_UPLOAD) { setFileInfo(`Arquivo muito grande (${formatBytes(small.size)}). O limite é ${formatBytes(MAX_UPLOAD)}.`); return; }
    setFile(small);
    setFileInfo(small === f ? `${formatBytes(f.size)}` : `Foto compactada: ${formatBytes(f.size)} → ${formatBytes(small.size)}`);
  }
  const h = parseFloat(hours.replace(',', '.'));
  return (
    <form className="card" style={{ display: 'grid', gap: 16, marginTop: 16 }}
      onSubmit={async (e) => {
        e.preventDefault();
        if (!name.trim()) return;
        setBusy(true);
        try {
          await onSave({ ...initial, name: name.trim(), institution: institution.trim() || null, date: date || null, hours: Number.isFinite(h) ? h : null }, file);
        } finally { setBusy(false); }
      }}>
      <label className="field"><span>Nome do curso ou evento</span><input className="input" value={name} onChange={(e) => setName(e.target.value)} required /></label>
      <label className="field"><span>Instituição</span><input className="input" value={institution} onChange={(e) => setInstitution(e.target.value)} /></label>
      <div className="row" style={{ alignItems: 'end' }}>
        <label className="field" style={{ flex: 1 }}><span>Data (opcional)</span><input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
        <label className="field" style={{ flex: 1 }}><span>Carga horária</span><input className="input" inputMode="decimal" placeholder="horas" value={hours} onChange={(e) => setHours(e.target.value)} /></label>
      </div>
      <label className="field">
        <span>{initial.file_path ? 'Trocar arquivo (PDF ou foto)' : 'Arquivo (PDF ou foto)'}</span>
        <input className="input" type="file" accept="application/pdf,image/*" onChange={(e) => pick(e.target.files?.[0] ?? null)} />
      </label>
      {fileInfo && <p className="muted" style={{ margin: 0 }}>{fileInfo}</p>}
      <div className="row">
        <button className="btn btn-primary" disabled={busy || fileInfo === 'Compactando…'}>{busy ? 'Salvando…' : 'Salvar'}</button>
        <button type="button" className="btn" onClick={onCancel}>Cancelar</button>
        {onDelete && <button type="button" className="btn" onClick={onDelete} style={{ marginLeft: 'auto' }}>Apagar</button>}
      </div>
    </form>
  );
}
