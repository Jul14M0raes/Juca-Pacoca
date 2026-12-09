'use client';
import { useState } from 'react';
import { importStatement, listExpenses, setBalance, type ImportRow } from '@/lib/db';
import { type CustomCategory, guessCategory } from '@/lib/expenses';
import { brl } from '@/lib/money';
import { matchSubscription } from '@/lib/projection';
import { parseStatement } from '@/lib/statement';
import type { Income, Subscription } from '@/lib/types';

// Nomes que você desmarcou numa importação (ex.: Pix entre contas suas) já vêm desmarcados na próxima.
const IGNORE_KEY = 'juca-extrato-ignorar';
const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

type Row = ImportRow & { on: boolean; dup: boolean };

export function StatementImport({ cats, subscriptions, incomes, categories, onDone }: {
  cats: CustomCategory[]; subscriptions: Subscription[]; incomes: Income[]; categories: [string, string][];
  onDone: () => Promise<void>;
}) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [finalBalance, setFinal] = useState<number | null>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  async function pick(file: File | undefined) {
    setMsg(''); setRows(null);
    if (!file) return;
    // Extratos de banco brasileiro costumam vir em Latin-1; se o UTF-8 der caractere quebrado, relê.
    const buf = await file.arrayBuffer();
    let text = new TextDecoder('utf-8').decode(buf);
    if (text.includes('�')) text = new TextDecoder('latin1').decode(buf);
    const s = parseStatement(text);
    if (!s.items.length) { setMsg('Não achei lançamentos nesse arquivo. Use o extrato em .txt da conta corrente.'); return; }
    const ignore: string[] = JSON.parse(localStorage.getItem(IGNORE_KEY) ?? '[]');
    // Já registrado à mão ou numa importação antiga: mesma data e valor.
    const first = s.items.reduce((a, i) => (i.date < a ? i.date : a), s.items[0].date);
    const have = await listExpenses(first).catch(() => []);
    const seen = new Set([
      ...have.map((e) => `out|${e.date}|${e.amount}`),
      ...incomes.map((i) => `in|${i.date}|${i.amount}`),
    ]);
    setRows(s.items.map((i) => {
      const dup = seen.has(`${i.kind}|${i.date}|${i.amount}`);
      return {
        ...i, dup, on: !dup && !ignore.includes(i.description),
        category: guessCategory(i.description, cats),
        subscription_id: i.kind === 'out' ? matchSubscription(i.description, subscriptions) : null,
      };
    }));
    setFinal(s.finalBalance);
  }

  const set = (k: number, patch: Partial<Row>) => setRows((rs) => rs!.map((r, i) => (i === k ? { ...r, ...patch } : r)));

  async function confirm() {
    if (!rows) return;
    setBusy(true); setMsg('');
    try {
      const chosen = rows.filter((r) => r.on);
      const n = await importStatement(chosen);
      const ignore = new Set<string>(JSON.parse(localStorage.getItem(IGNORE_KEY) ?? '[]'));
      for (const r of rows) if (!r.on && !r.dup) ignore.add(r.description); else if (r.on) ignore.delete(r.description);
      localStorage.setItem(IGNORE_KEY, JSON.stringify([...ignore]));
      if (finalBalance !== null && window.confirm(`Atualizar o "Hoje tenho" para ${brl(finalBalance)}, o saldo final do extrato?`)) await setBalance(finalBalance);
      setRows(null);
      setMsg(n ? `${n} lançamento${n > 1 ? 's' : ''} importado${n > 1 ? 's' : ''}.` : 'Nada novo: esses lançamentos já estavam no Juca.');
      await onDone();
    } catch {
      setMsg('Não deu para importar. Confira a conexão e tente de novo.');
    } finally { setBusy(false); }
  }

  const total = (kind: 'in' | 'out') => Math.round((rows ?? []).filter((r) => r.on && r.kind === kind).reduce((s, r) => s + r.amount, 0) * 100) / 100;

  return (
    <section className="proj" style={{ marginTop: 20 }}>
      <label className="btn btn-dashed" style={{ display: 'block', textAlign: 'center', cursor: 'pointer' }}>
        Importar extrato do banco (.txt)
        <input type="file" accept=".txt,text/plain" style={{ display: 'none' }} onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
      </label>
      {msg && <p className="muted" role="status">{msg}</p>}
      {rows && (
        <div style={{ display: 'grid', gap: 8, marginTop: 12 }}>
          <p className="muted" style={{ margin: 0 }}>
            Desmarque o que não é gasto nem entrada de verdade (ex.: Pix entre contas suas). O que já está no Juca vem desmarcado.
          </p>
          {rows.map((r, k) => (
            <div key={r.ref + k} className="card row flow" style={{ opacity: r.on ? 1 : 0.55 }}>
              <input type="checkbox" checked={r.on} onChange={(e) => set(k, { on: e.target.checked })} aria-label={`Importar ${r.description}`} style={{ width: 22, height: 22 }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <input className="input" value={r.description} onChange={(e) => set(k, { description: e.target.value })} aria-label="Nome" style={{ padding: '6px 10px' }} />
                <div className="sub" style={{ marginTop: 4 }}>
                  {ddmm(r.date)}{r.dup && ' · parece já registrado'}
                  {r.kind === 'out' && (
                    <> · <select className="cat-select" value={r.category} onChange={(e) => set(k, { category: e.target.value })} aria-label={`Categoria de ${r.description}`}>
                      {categories.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
                    </select></>
                  )}
                  {r.kind === 'out' && subscriptions.length > 0 && (
                    <> · <select className="cat-select" value={r.subscription_id ?? ''} onChange={(e) => set(k, { subscription_id: e.target.value || null })} aria-label="Assinatura">
                      <option value="">sem assinatura</option>
                      {subscriptions.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </select></>
                  )}
                </div>
              </div>
              <strong className={r.kind === 'in' ? 'in' : 'out'}>{r.kind === 'in' ? '+' : '−'} {brl(r.amount)}</strong>
            </div>
          ))}
          <p className="muted" style={{ margin: 0 }}>Vai entrar: {brl(total('in'))} em entradas e {brl(total('out'))} em gastos.</p>
          <div className="row">
            <button type="button" className="btn btn-primary" disabled={busy || !rows.some((r) => r.on)} onClick={confirm}>{busy ? 'Importando…' : 'Importar'}</button>
            <button type="button" className="btn" onClick={() => setRows(null)}>Cancelar</button>
          </div>
        </div>
      )}
    </section>
  );
}
