'use client';
import { useCallback, useEffect, useState } from 'react';
import { Pills } from '@/components/Pills';
import { overdueBills } from '@/lib/agenda';
import { fromISO, monthName, todayISO } from '@/lib/dates';
import { deleteBill, deleteIncome, deleteSubscription, listIncomes, loadAgendaData, payBill, saveBill, saveIncome, saveSubscription, unpayBill } from '@/lib/db';
import { amountText, askAmount, billDueDate, billsSummary, brl, incomeInMonth, monthBalance, monthlyCost, parseBRL, paymentOf } from '@/lib/money';
import type { AgendaData, Bill, Income, Subscription } from '@/lib/types';

type Tab = 'contas' | 'assinaturas' | 'entradas';
const TAB_LABEL: Record<Tab, string> = { contas: 'Contas a pagar', assinaturas: 'Assinaturas', entradas: 'Entradas' };
const REMIND = [
  { value: null, label: 'Nenhum' }, { value: 0, label: 'No dia' },
  { value: 1, label: '1 dia antes' }, { value: 3, label: '3 dias antes' },
];

export default function Dinheiro() {
  // A data vem do aparelho, nunca do build (a página é pré-renderizada).
  const [today, setToday] = useState<string | null>(null);
  const [data, setData] = useState<AgendaData | null>(null);
  const [tab, setTab] = useState<Tab>('contas');
  const [bill, setBill] = useState<Partial<Bill> | null>(null);
  const [sub, setSub] = useState<Partial<Subscription> | null>(null);
  const [incomes, setIncomes] = useState<Income[]>([]);
  const [income, setIncome] = useState<Partial<Income> | null>(null);
  const [error, setError] = useState('');
  // Simulação: assinaturas "desligadas" e um valor mensal de "e se eu assinar…?". Nada disso é salvo.
  const [off, setOff] = useState<string[]>([]);
  const [whatIf, setWhatIf] = useState('');

  const load = useCallback(() => Promise.all([
    loadAgendaData().then(setData).catch(() => setError('Sem conexão e nada salvo no aparelho ainda.')),
    listIncomes().then(setIncomes).catch(() => {}),
  ]), []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- data do aparelho só existe no navegador
    setToday(todayISO());
    load();
    // Voltou do segundo plano noutro dia (ou noutro mês): recalcula.
    const resume = () => { if (document.visibilityState === 'visible') setToday(todayISO()); };
    document.addEventListener('visibilitychange', resume);
    return () => document.removeEventListener('visibilitychange', resume);
  }, [load]);

  const run = async (fn: () => Promise<unknown>) => {
    setError('');
    try { await fn(); setBill(null); setSub(null); setIncome(null); await load(); } catch { setError('Não salvou. Confira a conexão e tente de novo.'); }
  };

  if (!today) return <h1>Dinheiro</h1>;
  const y = fromISO(today).getFullYear(), m = fromISO(today).getMonth() + 1;
  const bills = data?.bills ?? [];
  const payments = data?.payments ?? [];
  const subs = data?.subscriptions ?? [];
  const sum = billsSummary(bills, payments, y, m);
  const bal = monthBalance(incomes, bills, payments, subs, y, m);
  const late = new Set(data ? overdueBills(today, data).map((b) => b.id) : []);

  const real = monthlyCost(subs);
  const simulated = monthlyCost(subs.filter((s) => !off.includes(s.id))) + (parseBRL(whatIf) ?? 0);
  const simulating = off.length > 0 || !!parseBRL(whatIf);

  function pay(b: Bill) {
    const amount = askAmount(b);
    if (amount !== undefined) run(() => payBill(b.id, today!, amount));
  }

  return (
    <>
      <h1>Dinheiro</h1>
      {error && <p role="alert" style={{ color: 'var(--danger)' }}>{error}</p>}

      <div className="tabs" role="tablist">
        {(['contas', 'assinaturas', 'entradas'] as Tab[]).map((t) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} className={tab === t ? 'pill on' : 'pill'} onClick={() => setTab(t)}>
            {TAB_LABEL[t]}
          </button>
        ))}
      </div>

      <section className="balance" aria-label={`Saldo de ${monthName(m)}`}>
        <div><span className="muted">Entrou</span><strong>{brl(bal.income)}</strong></div>
        <div><span className="muted">Contas e assinaturas</span><strong>{brl(bal.out)}</strong></div>
        <div className={bal.left < 0 ? 'neg' : 'pos'}><span className="muted">Sobra em {monthName(m)}</span><strong>{brl(bal.left)}</strong></div>
        {bal.unknown > 0 && <p className="muted" style={{ gridColumn: '1 / -1', margin: 0 }}>{bal.unknown === 1 ? '1 conta com valor que varia ficou' : `${bal.unknown} contas com valor que varia ficaram`} fora da conta.</p>}
      </section>

      <div className="cols two">
        <section className={tab === 'contas' ? 'on' : ''}>
          <h2 className="section-label">Contas a pagar · {monthName(m)}</h2>
          <div className="card" style={{ display: 'block' }}>
            <div>Falta pagar: <strong>{brl(sum.remaining)}</strong>{sum.unknown > 0 && ` + ${sum.unknown} com valor a ver`}</div>
            <div className="sub">{sum.paid} de {sum.count} pagas</div>
          </div>
          {bills.map((b) => {
            const due = billDueDate(b, y, m);
            const paid = paymentOf(b, payments, due);
            const isLate = late.has(b.id);
            const info = !b.active ? 'pausada'
              : paid ? `paga${paid.amount !== null ? ` · ${brl(paid.amount)}` : ''}`
              : `${isLate ? 'venceu' : 'vence'} dia ${fromISO(due).getDate()} · ${b.amount !== null ? brl(b.amount) : 'valor varia'}`;
            return (
              <div key={b.id} className="card row">
                <button type="button" className="plain" style={{ flex: 1, minWidth: 0 }} onClick={() => { setSub(null); setBill(b); }} aria-label={`Editar ${b.name}`}>
                  <div>{b.name}</div>
                  <div className="sub" style={isLate ? { color: 'var(--danger)' } : undefined}>{info}</div>
                </button>
                {b.active && (paid
                  ? <button type="button" className="btn" onClick={() => run(() => unpayBill(b.id, due))}>Desfazer</button>
                  : <button type="button" className="btn btn-primary" onClick={() => pay(b)}>Paguei</button>)}
              </div>
            );
          })}
          {!bill && <button type="button" className="btn btn-dashed" onClick={() => { setSub(null); setBill({}); }}>+ Nova conta</button>}
          {bill && <BillEditor key={bill.id ?? 'nova'} initial={bill} onCancel={() => setBill(null)}
            onSave={(b) => run(() => saveBill(b))}
            onDelete={bill.id ? () => confirm(`Apagar ${bill.name}? Os pagamentos dela somem junto.`) && run(() => deleteBill(bill.id!)) : undefined} />}
        </section>

        <section className={tab === 'assinaturas' ? 'on' : ''}>
          <h2 className="section-label">Assinaturas</h2>
          <div className="card" style={{ display: 'block' }}>
            <div>Por mês: <strong>{brl(simulated)}</strong> · por ano: {brl(simulated * 12)}</div>
            {simulating && <div className="sub">Hoje: {brl(real)}/mês · diferença {brl(simulated - real)}/mês</div>}
            <div className="sub">Em 6 meses {brl(simulated * 6)} · 12 meses {brl(simulated * 12)} · 24 meses {brl(simulated * 24)}</div>
          </div>
          <label className="field">
            <span>E se eu assinar…? (valor por mês)</span>
            <input className="input" inputMode="decimal" placeholder="0,00" value={whatIf} onChange={(e) => setWhatIf(e.target.value)} />
          </label>
          {subs.map((s) => {
            const a = fromISO(s.start_date);
            const when = s.yearly ? `renova ${String(a.getDate()).padStart(2, '0')}/${String(a.getMonth() + 1).padStart(2, '0')}` : `renova dia ${a.getDate()}`;
            return (
              <div key={s.id} className="card row">
                {s.active && (
                  <input type="checkbox" checked={!off.includes(s.id)} aria-label={`Contar ${s.name} na simulação`} style={{ width: 22, height: 22 }}
                    onChange={() => setOff((o) => (o.includes(s.id) ? o.filter((x) => x !== s.id) : [...o, s.id]))} />
                )}
                <button type="button" className="plain" style={{ flex: 1, minWidth: 0 }} onClick={() => { setBill(null); setSub(s); }} aria-label={`Editar ${s.name}`}>
                  <div style={off.includes(s.id) ? { textDecoration: 'line-through' } : undefined}>{s.name}</div>
                  <div className="sub">{brl(s.amount)}/{s.yearly ? 'ano' : 'mês'} · {s.active ? when : 'cancelada'}</div>
                </button>
              </div>
            );
          })}
          {subs.some((s) => s.active) && <p className="muted">Desmarque uma assinatura para simular o cancelamento.</p>}
          {!sub && <button type="button" className="btn btn-dashed" onClick={() => { setBill(null); setSub({}); }}>+ Nova assinatura</button>}
          {sub && <SubEditor key={sub.id ?? 'nova'} initial={sub} onCancel={() => setSub(null)}
            onSave={(s) => run(() => saveSubscription(s))}
            onDelete={sub.id ? () => confirm(`Apagar ${sub.name}?`) && run(() => deleteSubscription(sub.id!)) : undefined} />}
        </section>

        <section className={tab === 'entradas' ? 'on' : ''}>
          <h2 className="section-label">Entradas · {monthName(m)}</h2>
          {incomes.length === 0 && <p className="muted">Cadastre a bolsa, o salário ou um dinheiro avulso para ver quanto sobra no mês.</p>}
          {incomes.map((i) => {
            const now = incomeInMonth(i, y, m);
            const info = i.monthly
              ? `${brl(i.amount)}/mês · dia ${fromISO(i.date).getDate()}${i.end_date ? ` · até ${i.end_date.slice(5, 7)}/${i.end_date.slice(0, 4)}` : ''}`
              : `${brl(i.amount)} · ${i.date.slice(8, 10)}/${i.date.slice(5, 7)}/${i.date.slice(0, 4)}`;
            return (
              <div key={i.id} className="card row">
                <button type="button" className="plain" style={{ flex: 1, minWidth: 0 }} onClick={() => { setBill(null); setSub(null); setIncome(i); }} aria-label={`Editar ${i.name}`}>
                  <div style={now ? undefined : { color: 'var(--text-2)' }}>{i.name}</div>
                  <div className="sub">{info}{!now && ' · fora deste mês'}</div>
                </button>
              </div>
            );
          })}
          {!income && <button type="button" className="btn btn-dashed" onClick={() => { setBill(null); setSub(null); setIncome({}); }}>+ Nova entrada</button>}
          {income && <IncomeEditor key={income.id ?? 'nova'} initial={income} onCancel={() => setIncome(null)}
            onSave={(i) => run(() => saveIncome(i))}
            onDelete={income.id ? () => confirm(`Apagar ${income.name}?`) && run(() => deleteIncome(income.id!)) : undefined} />}
        </section>
      </div>
    </>
  );
}

function Buttons({ onCancel, onDelete }: { onCancel: () => void; onDelete?: () => void }) {
  return (
    <div className="row">
      <button className="btn btn-primary">Salvar</button>
      <button type="button" className="btn" onClick={onCancel}>Cancelar</button>
      {onDelete && <button type="button" className="btn" onClick={onDelete} style={{ marginLeft: 'auto' }}>Apagar</button>}
    </div>
  );
}

function BillEditor({ initial, onSave, onCancel, onDelete }: {
  initial: Partial<Bill>; onSave: (b: Partial<Bill>) => void; onCancel: () => void; onDelete?: () => void;
}) {
  const [name, setName] = useState(initial.name ?? '');
  const [day, setDay] = useState(String(initial.due_day ?? ''));
  const [amount, setAmount] = useState(amountText(initial.amount));
  const [remind, setRemind] = useState<number | null>(initial.id ? initial.remind_days ?? null : 1);
  const [active, setActive] = useState(initial.active ?? true);
  const dueDay = Number(day);
  return (
    <form className="card" style={{ display: 'grid', gap: 16 }}
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim() && dueDay >= 1 && dueDay <= 31) onSave({ ...initial, name: name.trim(), due_day: dueDay, amount: parseBRL(amount), remind_days: remind, active });
      }}>
      <label className="field"><span>Conta</span><input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Luz, aluguel, internet…" required /></label>
      <div className="row" style={{ alignItems: 'end' }}>
        <label className="field" style={{ flex: 1 }}><span>Vence todo dia</span>
          <input className="input" type="number" min={1} max={31} inputMode="numeric" value={day} onChange={(e) => setDay(e.target.value)} required /></label>
        <label className="field" style={{ flex: 1 }}><span>Valor (vazio = varia)</span>
          <input className="input" inputMode="decimal" placeholder="0,00" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
      </div>
      <Pills<number | null> label="Avisar" value={remind} onChange={setRemind} options={REMIND} />
      <label className="row"><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} style={{ width: 22, height: 22 }} /> Ativa (desmarque para pausar)</label>
      <Buttons onCancel={onCancel} onDelete={onDelete} />
    </form>
  );
}

function SubEditor({ initial, onSave, onCancel, onDelete }: {
  initial: Partial<Subscription>; onSave: (s: Partial<Subscription>) => void; onCancel: () => void; onDelete?: () => void;
}) {
  const [name, setName] = useState(initial.name ?? '');
  const [amount, setAmount] = useState(amountText(initial.amount));
  const [yearly, setYearly] = useState(initial.yearly ?? false);
  const [start, setStart] = useState(initial.start_date ?? todayISO());
  const [remind, setRemind] = useState<number | null>(initial.id ? initial.remind_days ?? null : 1);
  const [active, setActive] = useState(initial.active ?? true);
  const value = parseBRL(amount);
  return (
    <form className="card" style={{ display: 'grid', gap: 16 }}
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim() && value !== null && start) onSave({ ...initial, name: name.trim(), amount: value, yearly, start_date: start, remind_days: remind, active });
      }}>
      <label className="field"><span>Assinatura</span><input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Netflix, Spotify…" required /></label>
      <label className="field"><span>Valor</span><input className="input" inputMode="decimal" placeholder="0,00" value={amount} onChange={(e) => setAmount(e.target.value)} required /></label>
      <Pills<boolean> label="Cobrança" value={yearly} onChange={setYearly} options={[{ value: false, label: 'Mensal' }, { value: true, label: 'Anual' }]} />
      <label className="field"><span>{yearly ? 'Data da cobrança (dia e mês)' : 'Uma data de cobrança (o dia se repete todo mês)'}</span>
        <input className="input" type="date" value={start} onChange={(e) => setStart(e.target.value)} required /></label>
      <Pills<number | null> label="Avisar antes de cobrar" value={remind} onChange={setRemind} options={REMIND} />
      <label className="row"><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} style={{ width: 22, height: 22 }} /> Ativa (desmarque se cancelou)</label>
      <Buttons onCancel={onCancel} onDelete={onDelete} />
    </form>
  );
}

function IncomeEditor({ initial, onSave, onCancel, onDelete }: {
  initial: Partial<Income>; onSave: (i: Partial<Income>) => void; onCancel: () => void; onDelete?: () => void;
}) {
  const [name, setName] = useState(initial.name ?? '');
  const [amount, setAmount] = useState(amountText(initial.amount));
  const [monthly, setMonthly] = useState(initial.monthly ?? true);
  const [date, setDate] = useState(initial.date ?? todayISO());
  const [end, setEnd] = useState(initial.end_date ?? '');
  const value = parseBRL(amount);
  return (
    <form className="card" style={{ display: 'grid', gap: 16 }}
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim() && value !== null && date && (!end || end >= date)) {
          onSave({ ...initial, name: name.trim(), amount: value, monthly, date, end_date: monthly && end ? end : null });
        }
      }}>
      <label className="field"><span>Entrada</span><input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Bolsa, salário, freela…" required /></label>
      <label className="field"><span>Valor</span><input className="input" inputMode="decimal" placeholder="0,00" value={amount} onChange={(e) => setAmount(e.target.value)} required /></label>
      <Pills<boolean> label="Recebe" value={monthly} onChange={setMonthly} options={[{ value: true, label: 'Todo mês' }, { value: false, label: 'Uma vez' }]} />
      <label className="field"><span>{monthly ? 'Primeiro recebimento (o dia se repete todo mês)' : 'Data'}</span>
        <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} required /></label>
      {monthly && (
        <label className="field"><span>Último mês (vazio = sem fim; ex.: fim da bolsa)</span>
          <input className="input" type="date" min={date} value={end} onChange={(e) => setEnd(e.target.value)} /></label>
      )}
      {end && end < date && <p role="alert" style={{ color: 'var(--danger)', margin: 0 }}>O fim precisa ser depois do primeiro recebimento.</p>}
      <Buttons onCancel={onCancel} onDelete={onDelete} />
    </form>
  );
}
