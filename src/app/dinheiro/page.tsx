'use client';
import { useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useState } from 'react';
import { get, set } from 'idb-keyval';
import { Pills } from '@/components/Pills';
import { StatementImport } from '@/components/StatementImport';
import { Swipe, type SwipeAction } from '@/components/Swipe';
import { fromISO, monthName, todayISO } from '@/lib/dates';
import {
  addExpense, deleteBill, deleteCategory, listCategories, saveCategory, updateExpense, deleteExpense, deleteIncome, deleteSubscription, getBalance, listExpenses, listIncomes, listReceipts, loadAgendaData, payBill,
  receiveIncome, saveBill, saveIncome, saveSubscription, setBalance, unpayBill, unreceiveIncome,
} from '@/lib/db';
import { byCategory, type Category, CATEGORIES, categoryLabel, type CustomCategory, guessCategory, parseExpense } from '@/lib/expenses';
import { amountText, askAmount, billDueDate, brl, parseBRL, paymentOf } from '@/lib/money';
import { type Flow, incomeDate, matchSubscription, type MoneyData, type MonthProjection, projectMonths, simulate } from '@/lib/projection';
import { enqueueExpense, flushExpenses, pendingExpenses, type QueuedExpense } from '@/lib/offline-expenses';
import type { Bill, Expense, Income, Subscription } from '@/lib/types';

type Tab = 'mes' | 'simular' | 'cadastros';
type Reg = 'contas' | 'assinaturas' | 'entradas' | 'categorias';
const REMIND = [
  { value: null, label: 'Nenhum' }, { value: 0, label: 'No dia' },
  { value: 1, label: '1 dia antes' }, { value: 3, label: '3 dias antes' },
];
const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const signed = (n: number) => `${n < 0 ? '−' : '+'} ${brl(Math.abs(n))}`;

export default function DinheiroPage() {
  return <Suspense><Dinheiro /></Suspense>;
}

function Dinheiro() {
  // A data vem do aparelho, nunca do build (a página é pré-renderizada).
  const [today, setToday] = useState<string | null>(null);
  const [money, setMoney] = useState<MoneyData | null>(null);
  const [balance, setBal] = useState<{ amount: number; updated_at: string } | null | undefined>(undefined);
  const [tab, setTab] = useState<Tab>('mes');
  const [reg, setReg] = useState<Reg>('contas');
  const [editingBalance, setEditingBalance] = useState(false);
  const [balanceText, setBalanceText] = useState('');
  const [bill, setBill] = useState<Partial<Bill> | null>(null);
  const [sub, setSub] = useState<Partial<Subscription> | null>(null);
  const [income, setIncome] = useState<Partial<Income> | null>(null);
  const [error, setError] = useState('');
  const [offlineSince, setOfflineSince] = useState<string | null>(null); // mostrando a última cópia salva no aparelho
  const [queued, setQueued] = useState<QueuedExpense[]>([]); // gastos esperando internet
  // Simulação: nada disso é salvo nem mexe nos números reais.
  const [off, setOff] = useState<string[]>([]);
  const [whatIf, setWhatIf] = useState('');
  const [once, setOnce] = useState('');
  // Gasto rápido
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [spent, setSpent] = useState('');
  const [category, setCategory] = useState<string | null>(null); // null = adivinhar pelo texto
  const [unlinkSub, setUnlinkSub] = useState(false);
  const [cats, setCats] = useState<CustomCategory[]>([]);
  const [editingExpense, setEditingExpense] = useState<string | null>(null);
  const [cat, setCatEdit] = useState<Partial<CustomCategory> | null>(null);

  const load = useCallback(async () => {
    // Antes de tudo, sobe o que foi anotado sem internet.
    await flushExpenses((e) => addExpense(e)).catch(() => 0);
    setQueued(await pendingExpenses());
    try {
      const [agenda, incomes, receipts, bal, exps, myCats] = await Promise.all([loadAgendaData(), listIncomes(), listReceipts(), getBalance(), listExpenses(`${todayISO().slice(0, 7)}-01`), listCategories()]);
      setExpenses(exps); setCats(myCats);
      setMoney({ bills: agenda.bills ?? [], payments: agenda.payments ?? [], subscriptions: agenda.subscriptions ?? [], incomes, receipts, expenses: exps });
      setBal(bal); setOfflineSince(null);
      const snapshot = { agenda, incomes, receipts, bal, exps, myCats, at: new Date().toISOString() };
      set('dinheiro', snapshot).catch(() => {});
    } catch {
      // Sem internet: mostra a última cópia guardada no aparelho (dá para anotar gastos mesmo assim).
      const c = await get('dinheiro').catch(() => null);
      if (!c) { setError('Sem conexão: não deu para carregar o dinheiro.'); return; }
      setExpenses(c.exps); setCats(c.myCats); setBal(c.bal);
      setMoney({ bills: c.agenda.bills ?? [], payments: c.agenda.payments ?? [], subscriptions: c.agenda.subscriptions ?? [], incomes: c.incomes, receipts: c.receipts, expenses: c.exps });
      setOfflineSince(c.at);
    }
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- data do aparelho só existe no navegador
    setToday(todayISO());
    load();
    window.addEventListener('online', load);
    // Voltou do segundo plano noutro dia (ou noutro mês): recalcula.
    const resume = () => { if (document.visibilityState === 'visible') setToday(todayISO()); };
    document.addEventListener('visibilitychange', resume);
    return () => { document.removeEventListener('visibilitychange', resume); window.removeEventListener('online', load); };
  }, [load]);

  const run = async (fn: () => Promise<unknown>) => {
    setError('');
    try { await fn(); setBill(null); setSub(null); setIncome(null); setEditingBalance(false); setEditingExpense(null); setCatEdit(null); await load(); }
    catch { setError('Não salvou. Confira a conexão e tente de novo.'); }
  };

  // Vindo do botão +: volta para "Mês" e põe o cursor no campo de gasto.
  const gasto = useSearchParams().get('gasto');
  const loaded = !!(today && money);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- o pedido vem do endereço
    if (gasto) setTab('mes');
  }, [gasto]);
  useEffect(() => {
    if (gasto && loaded && tab === 'mes') document.getElementById('gastei')?.focus();
  }, [gasto, loaded, tab]);

  if (!today || !money) return <><h1>Dinheiro</h1>{error && <p role="alert" style={{ color: 'var(--danger)' }}>{error}</p>}</>;
  const start = balance?.amount ?? 0;
  const real = projectMonths(today, start, money);
  const sim = simulate(today, start, money, { off, monthly: parseBRL(whatIf) ?? 0, once: parseBRL(once) ?? 0 });
  const simulating = off.length > 0 || !!parseBRL(whatIf) || !!parseBRL(once);

  function pay(f: Flow) {
    const b = money!.bills.find((x) => x.id === f.id);
    const amount = b && askAmount(b);
    if (b && amount !== undefined) run(() => payBill(b.id, f.date, amount));
  }
  function receive(f: Flow) {
    const typed = prompt(`Quanto entrou de ${f.name}?`, amountText(f.amount));
    if (typed === null) return;
    const amount = parseBRL(typed);
    if (amount !== null) run(() => receiveIncome(f.id, f.date, amount));
  }
  const parsed = parseExpense(spent);
  // Gasto com o nome de uma assinatura vira o pagamento dela (dá para desligar antes de salvar).
  const matchedSub = parsed ? matchSubscription(parsed.description, money.subscriptions) : null;
  const autoSub = unlinkSub ? null : matchedSub;
  function paySubscription(f: Flow) {
    const typed = prompt(`Quanto foi cobrado de ${f.name}?`, amountText(f.amount));
    if (typed === null) return;
    const amount = parseBRL(typed);
    if (amount) run(() => addExpense({ date: today!, description: f.name, amount, category: guessCategory(f.name, cats), subscription_id: f.id }));
  }
  const guessed = category ?? (parsed ? guessCategory(parsed.description, cats) : 'outros');
  // Todas as categorias: as do app e as minhas.
  const allCats: [string, string][] = [...(Object.keys(CATEGORIES) as Category[]).map((c): [string, string] => [c, CATEGORIES[c]]), ...cats.map((c): [string, string] => [c.id, c.name])];
  async function quickCategory() {
    const name = prompt('Nome da nova categoria')?.trim();
    if (!name) return;
    try { const c = await saveCategory({ name, keywords: '' }); setCats((cs) => [...cs, c]); setCategory(c.id); }
    catch { setError('Não deu para criar a categoria (já existe uma com esse nome?).'); }
  }
  function saveExpense(e: React.FormEvent) {
    e.preventDefault();
    if (!parsed) return;
    const item = { id: crypto.randomUUID(), date: today!, description: parsed.description, amount: parsed.amount, category: guessed, subscription_id: autoSub };
    setUnlinkSub(false); setSpent(''); setCategory(null);
    (async () => {
      try {
        if (!navigator.onLine) throw new Error('offline');
        await addExpense(item);
        await load();
      } catch {
        // Sem internet (ou caiu no meio): guarda no aparelho; sobe sozinho quando a conexão voltar.
        await enqueueExpense(item);
        setQueued(await pendingExpenses());
      }
    })();
  }
  const monthSpent = Math.round(expenses.reduce((s, x) => s + x.amount, 0) * 100) / 100;

  function saveBalanceText(e: React.FormEvent) {
    e.preventDefault();
    const v = parseBRL(balanceText.replace(/^-\s*/, ''));
    if (v === null) return;
    run(() => setBalance(balanceText.trim().startsWith('-') ? -v : v));
  }

  const monthBlock = (p: MonthProjection, current: boolean) => (
    <section key={`${p.y}-${p.m}`} className="proj">
      <h2 className="section-label">{monthName(p.m)}{current ? ' · até o fim do mês' : ''}</h2>
      {p.items.length === 0 && <p className="muted">Nada {current ? 'mais ' : ''}para entrar ou sair.</p>}
      {p.items.map((f) => {
        // Arrastar para a direita = Paguei / Recebi (só no mês atual).
        const act: SwipeAction | undefined = !current ? undefined
          : f.kind === 'bill' ? { label: '✓ Paguei', run: () => pay(f) }
          : f.kind === 'income' ? { label: '✓ Recebi', run: () => receive(f) }
          : { label: '✓ Paguei', run: () => paySubscription(f) };
        return (
        <Swipe key={`${f.kind}:${f.id}:${f.date}`} right={act} title={f.name}>
        <div className="card row flow">
          <div style={{ flex: 1, minWidth: 0 }}>
            <div>{f.name}</div>
            <div className="sub" style={f.late ? { color: 'var(--danger)' } : undefined}>
              {f.late ? `atrasada · venceu ${ddmm(f.date)}` : `dia ${+f.date.slice(8, 10)}`}{f.kind === 'subscription' ? ' · assinatura' : ''}
            </div>
          </div>
          <strong className={f.sign > 0 ? 'in' : 'out'}>{f.amount === null ? 'valor varia' : signed(f.sign * f.amount)}</strong>
          {current && f.kind === 'bill' && <button type="button" className="btn" onClick={() => pay(f)}>Paguei</button>}
          {current && f.kind === 'income' && <button type="button" className="btn" onClick={() => receive(f)}>Recebi</button>}
          {current && f.kind === 'subscription' && <button type="button" className="btn" onClick={() => paySubscription(f)}>Paguei</button>}
        </div>
        </Swipe>
        );
      })}
      <div className={`proj-end ${p.end < 0 ? 'neg' : ''}`}>
        <span>Fim de {monthName(p.m)}</span><strong>{brl(p.end)}</strong>
      </div>
      {p.unknown > 0 && <p className="muted" style={{ margin: 0 }}>{p.unknown === 1 ? '1 conta com valor que varia ficou' : `${p.unknown} contas com valor que varia ficaram`} fora da soma.</p>}
    </section>
  );

  // Entradas recebidas neste mês aparecem nos cadastros com "Desfazer".
  const y = fromISO(today).getFullYear(), m = fromISO(today).getMonth() + 1;

  return (
    <>
      <div><p className="eyebrow">saldo e contas</p><h1>Dinheiro</h1></div>
      {error && <p role="alert" style={{ color: 'var(--danger)' }}>{error}</p>}
      {offlineSince && <p className="muted" role="status">Sem internet: mostrando os números de {new Date(offlineSince).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}. Os gastos que você anotar sobem quando a conexão voltar.</p>}

      <div className="pills" role="tablist" aria-label="Parte do Dinheiro">
        {([['mes', 'Mês'], ['simular', 'Simular'], ['cadastros', 'Cadastros']] as [Tab, string][]).map(([t, label]) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} className={tab === t ? 'pill on' : 'pill'} onClick={() => setTab(t)}>{label}</button>
        ))}
      </div>

      {tab === 'mes' && (
        <>
          <section className="today-money">
            {balance && !editingBalance ? (
              <>
                <span className="muted">Hoje tenho</span>
                <strong className={balance.amount < 0 ? 'neg' : undefined}>{brl(balance.amount)}</strong>
                <span className="muted">atualizado {new Date(balance.updated_at).toLocaleDateString('pt-BR')} · muda sozinho no Paguei e no Recebi</span>
                <button type="button" className="btn" onClick={() => { setBalanceText(amountText(balance.amount)); setEditingBalance(true); }}>✎ Corrigir</button>
              </>
            ) : (
              <form onSubmit={saveBalanceText} style={{ display: 'grid', gap: 10 }}>
                <label className="field">
                  <span>Quanto você tem na conta hoje?</span>
                  <input className="input" inputMode="decimal" placeholder="0,00" value={balanceText} onChange={(e) => setBalanceText(e.target.value)} autoFocus={!!balance} required />
                </label>
                <div className="row">
                  <button className="btn btn-primary">Salvar</button>
                  {balance && <button type="button" className="btn" onClick={() => setEditingBalance(false)}>Cancelar</button>}
                </div>
              </form>
            )}
          </section>
          <form className="spend" onSubmit={saveExpense}>
            <label htmlFor="gastei" className="sr-only">Gastei</label>
            <div className="row">
              <input id="gastei" className="input" placeholder="Gastei… ex.: uber 18,50" value={spent} autoComplete="off"
                onChange={(e) => setSpent(e.target.value)} enterKeyHint="done" />
              <button className="btn btn-primary" disabled={!parsed}>Gastei</button>
            </div>
            {spent && (
              parsed
                ? <div className="spend-preview">
                    <span>{parsed.description} · <strong>{brl(parsed.amount)}</strong></span>
                    {matchedSub && (
                      <label className="row muted" style={{ gap: 8 }}>
                        <input type="checkbox" checked={!unlinkSub} onChange={(e) => setUnlinkSub(!e.target.checked)} style={{ width: 20, height: 20 }} />
                        Pagamento da assinatura {money.subscriptions.find((x) => x.id === matchedSub)?.name}
                      </label>
                    )}
                    <div className="cats" role="radiogroup" aria-label="Categoria">
                      {allCats.map(([c, label]) => (
                        <button key={c} type="button" role="radio" aria-checked={guessed === c} className={guessed === c ? 'pill on' : 'pill'} onClick={() => setCategory(c)}>{label}</button>
                      ))}
                      <button type="button" className="pill pill-add" onClick={quickCategory}>+ Nova</button>
                    </div>
                  </div>
                : <span className="muted">Coloque o valor, ex.: “mercado 45,90”.</span>
            )}
          </form>
          {balance === null && <p className="muted">Comece dizendo quanto tem hoje. A partir daí o app projeta este mês e o próximo.</p>}
          {balance && <div className="proj-grid">{monthBlock(real[0], true)}{monthBlock(real[1], false)}</div>}

          {(() => {
            // Entradas já recebidas neste mês (a projeção só mostra as que faltam).
            const got = money.receipts.filter((r) => r.month === `${today.slice(0, 7)}-01`)
              .map((r) => ({ r, i: money.incomes.find((x) => x.id === r.income_id) }))
              .filter((x): x is { r: typeof x.r; i: Income } => !!x.i)
              .map(({ r, i }) => ({ i, amount: r.amount ?? i.amount, date: incomeDate(i, y, m) ?? r.month }))
              .sort((a, b) => b.date.localeCompare(a.date));
            if (!got.length) return null;
            const total = Math.round(got.reduce((s, g) => s + g.amount, 0) * 100) / 100;
            return (
              <section className="proj" style={{ marginTop: 20 }}>
                <h2 className="section-label">Entradas de {monthName(m)} <span>{brl(total)}</span></h2>
                {got.map(({ i, amount, date }) => (
                  <div key={i.id} className="card row flow">
                    <button type="button" className="plain" style={{ flex: 1, minWidth: 0, textAlign: 'left' }}
                      onClick={() => { setTab('cadastros'); setReg('entradas'); setIncome(i); }} aria-label={`Editar ${i.name}`}>
                      <div>{i.name}</div>
                      <div className="sub">{ddmm(date)} · recebida</div>
                    </button>
                    <strong className="in">+ {brl(amount)}</strong>
                    <button type="button" className="btn" onClick={() => confirm(`Desfazer o recebimento de ${i.name}? O valor sai do seu saldo.`) && run(() => unreceiveIncome(i.id, date))}>Desfazer</button>
                  </div>
                ))}
              </section>
            );
          })()}

          {queued.length > 0 && (
            <section className="proj" style={{ marginTop: 20 }}>
              <h2 className="section-label">Esperando internet <span>{brl(queued.reduce((s, q) => s + q.amount, 0))}</span></h2>
              <p className="muted" style={{ margin: 0 }}>Ainda não saíram do “Hoje tenho”. Sobem sozinhos quando a conexão voltar.</p>
              {queued.map((q) => (
                <div key={q.id} className="card row flow" style={{ opacity: 0.75 }}>
                  <div style={{ flex: 1, minWidth: 0 }}><div>⏳ {q.description}</div><div className="sub">{ddmm(q.date)} · {categoryLabel(q.category, cats)}</div></div>
                  <strong className="out">− {brl(q.amount)}</strong>
                </div>
              ))}
            </section>
          )}

          {!offlineSince && <StatementImport cats={cats} subscriptions={money.subscriptions} incomes={money.incomes} categories={allCats} onDone={load} />}

          {expenses.length > 0 && (
            <section className="proj" style={{ marginTop: 20 }}>
              <h2 className="section-label">Gastos de {monthName(fromISO(today).getMonth() + 1)} <span>{brl(monthSpent)}</span></h2>
              <div className="cat-sums">
                {byCategory(expenses).map(([c, v]) => (
                  <span key={c} className="cat-sum">
                    <span className="cat-bar" style={{ width: `${Math.max(6, (v / monthSpent) * 100)}%` }} />
                    <span>{categoryLabel(c, cats)}</span><strong>{brl(v)}</strong>
                  </span>
                ))}
              </div>
              {expenses.map((x) => editingExpense === x.id ? (
                <ExpenseEditor key={x.id} initial={x} categories={allCats} subscriptions={money.subscriptions} onCancel={() => setEditingExpense(null)}
                  onSave={(next) => run(() => updateExpense(x, next))}
                  onDelete={() => confirm(`Apagar “${x.description}”? O valor volta para o seu saldo.`) && run(() => deleteExpense(x))} />
              ) : (
                <Swipe key={x.id} title={x.description}
                  left={{ label: 'Apagar', danger: true, run: () => confirm(`Apagar “${x.description}”? O valor volta para o seu saldo.`) && run(() => deleteExpense(x)) }}
                  menu={[{ label: 'Editar', run: () => setEditingExpense(x.id) },
                    { label: 'Apagar', danger: true, run: () => confirm(`Apagar “${x.description}”? O valor volta para o seu saldo.`) && run(() => deleteExpense(x)) }]}>
                <div className="card row flow">
                  <button type="button" className="plain" style={{ flex: 1, minWidth: 0, textAlign: 'left' }} onClick={() => setEditingExpense(x.id)} aria-label={`Editar ${x.description}`}>
                    <div>{x.description}</div>
                    <div className="sub">{ddmm(x.date)} · {categoryLabel(x.category, cats)}{x.subscription_id && ` · assinatura ${money.subscriptions.find((sub) => sub.id === x.subscription_id)?.name ?? ''}`}</div>
                  </button>
                  <strong className="out">− {brl(x.amount)}</strong>
                </div>
                </Swipe>
              ))}
            </section>
          )}
        </>
      )}

      {tab === 'simular' && (
        <>
          <p className="sim-note">Simulação: nada aqui muda seus números de verdade.</p>
          <div className="cols two">
            <section style={{ display: 'grid', gap: 12, alignContent: 'start' }}>
              {money.subscriptions.some((s) => s.active) && <h2 className="section-label">Assinaturas (desmarque para simular o cancelamento)</h2>}
              {money.subscriptions.filter((s) => s.active).map((s) => (
                <label key={s.id} className="card row" style={{ justifyContent: 'flex-start' }}>
                  <input type="checkbox" checked={!off.includes(s.id)} style={{ width: 22, height: 22 }}
                    onChange={() => setOff((o) => (o.includes(s.id) ? o.filter((x) => x !== s.id) : [...o, s.id]))} />
                  <span style={off.includes(s.id) ? { textDecoration: 'line-through', color: 'var(--text-2)' } : undefined}>{s.name} · {brl(s.amount)}/{s.yearly ? 'ano' : 'mês'}</span>
                </label>
              ))}
              <label className="field"><span>E se eu assinar algo por mês?</span>
                <input className="input" inputMode="decimal" placeholder="0,00" value={whatIf} onChange={(e) => setWhatIf(e.target.value)} /></label>
              <label className="field"><span>E se eu gastar uma vez, este mês?</span>
                <input className="input" inputMode="decimal" placeholder="0,00" value={once} onChange={(e) => setOnce(e.target.value)} /></label>
              {simulating && <button type="button" className="btn" onClick={() => { setOff([]); setWhatIf(''); setOnce(''); }}>Limpar simulação</button>}
            </section>
            <section style={{ display: 'grid', gap: 10, alignContent: 'start' }}>
              <h2 className="section-label">Resultado</h2>
              {[0, 1].map((k) => {
                const diff = Math.round((sim[k].end - real[k].end) * 100) / 100;
                return (
                  <div key={k} className="card" style={{ display: 'grid', gap: 4 }}>
                    <span className="muted">Fim de {monthName(real[k].m)}</span>
                    <div>Real: <strong>{brl(real[k].end)}</strong></div>
                    <div>Simulado: <strong className={sim[k].end < 0 ? 'neg-text' : undefined}>{brl(sim[k].end)}</strong>{diff !== 0 && <span className="muted"> ({signed(diff)})</span>}</div>
                  </div>
                );
              })}
              {!balance && <p className="muted">Sem o “hoje tenho”, a simulação parte de zero.</p>}
            </section>
          </div>
        </>
      )}

      {tab === 'cadastros' && (
        <>
          <Pills<Reg> label="Cadastro" value={reg} onChange={setReg} options={[
            { value: 'contas', label: 'Contas fixas' }, { value: 'assinaturas', label: 'Assinaturas' }, { value: 'entradas', label: 'Entradas' }, { value: 'categorias', label: 'Categorias' },
          ]} />
          {reg === 'contas' && (
            <section style={{ display: 'grid', gap: 8 }}>
              {money.bills.map((b) => {
                const due = billDueDate(b, y, m);
                const paid = paymentOf(b, money.payments, due);
                return (
                  <div key={b.id} className="card row">
                    <button type="button" className="plain" style={{ flex: 1, minWidth: 0, textAlign: 'left' }} onClick={() => setBill(b)} aria-label={`Editar ${b.name}`}>
                      <div>{b.name}</div>
                      <div className="sub">vence dia {b.due_day} · {b.amount !== null ? brl(b.amount) : 'valor varia'}{!b.active ? ' · pausada' : paid ? ` · paga este mês${paid.amount !== null ? ` (${brl(paid.amount)})` : ''}` : ''}</div>
                    </button>
                    {paid && <button type="button" className="btn" onClick={() => run(() => unpayBill(b.id, due))}>Desfazer</button>}
                  </div>
                );
              })}
              {!bill && <button type="button" className="btn btn-dashed" onClick={() => setBill({})}>+ Nova conta fixa</button>}
              {bill && <BillEditor key={bill.id ?? 'nova'} initial={bill} onCancel={() => setBill(null)}
                onSave={(b) => run(() => saveBill(b))}
                onDelete={bill.id ? () => confirm(`Apagar ${bill.name}? Os pagamentos dela somem junto.`) && run(() => deleteBill(bill.id!)) : undefined} />}
            </section>
          )}
          {reg === 'assinaturas' && (
            <section style={{ display: 'grid', gap: 8 }}>
              {money.subscriptions.map((s) => {
                const a = fromISO(s.start_date);
                const when = s.yearly ? `renova ${ddmm(s.start_date)}` : `renova dia ${a.getDate()}`;
                return (
                  <button key={s.id} type="button" className="card plain" onClick={() => setSub(s)} aria-label={`Editar ${s.name}`}>
                    <span style={{ textAlign: 'left' }}><div>{s.name}</div>
                      <div className="sub">{brl(s.amount)}/{s.yearly ? 'ano' : 'mês'} · {s.active ? when : 'cancelada'}</div></span>
                  </button>
                );
              })}
              {!sub && <button type="button" className="btn btn-dashed" onClick={() => setSub({})}>+ Nova assinatura</button>}
              {sub && <SubEditor key={sub.id ?? 'nova'} initial={sub} onCancel={() => setSub(null)}
                onSave={(s) => run(() => saveSubscription(s))}
                onDelete={sub.id ? () => confirm(`Apagar ${sub.name}?`) && run(() => deleteSubscription(sub.id!)) : undefined} />}
            </section>
          )}
          {reg === 'categorias' && (
            <section style={{ display: 'grid', gap: 8 }}>
              <p className="muted" style={{ margin: 0 }}>As do app: {Object.values(CATEGORIES).join(', ')}. Abaixo, as suas. As palavras-chave fazem o app adivinhar a categoria quando você digita o gasto.</p>
              {cats.map((c) => cat?.id === c.id ? null : (
                <button key={c.id} type="button" className="card plain" onClick={() => setCatEdit(c)} aria-label={`Editar ${c.name}`}>
                  <span style={{ textAlign: 'left' }}><div>{c.name}</div><div className="sub">{c.keywords.trim() ? `palavras: ${c.keywords}` : 'sem palavras-chave'}</div></span>
                </button>
              ))}
              {!cat && <button type="button" className="btn btn-dashed" onClick={() => setCatEdit({})}>+ Nova categoria</button>}
              {cat && <CategoryEditor key={cat.id ?? 'nova'} initial={cat} onCancel={() => setCatEdit(null)}
                onSave={(c) => run(() => saveCategory(c))}
                onDelete={cat.id ? () => confirm(`Apagar a categoria ${cat.name}? Os gastos dela vão para “Outros”.`) && run(() => deleteCategory(cat.id!)) : undefined} />}
            </section>
          )}
          {reg === 'entradas' && (
            <section style={{ display: 'grid', gap: 8 }}>
              {money.incomes.map((i) => {
                const date = incomeDate(i, y, m);
                const got = date && money.receipts.find((r) => r.income_id === i.id && r.month === `${date.slice(0, 7)}-01`);
                const info = i.monthly
                  ? `${brl(i.amount)}/mês · dia ${+i.date.slice(8, 10)}${i.end_date ? ` · até ${i.end_date.slice(5, 7)}/${i.end_date.slice(0, 4)}` : ''}`
                  : `${brl(i.amount)} · ${ddmm(i.date)}/${i.date.slice(0, 4)}`;
                return (
                  <div key={i.id} className="card row">
                    <button type="button" className="plain" style={{ flex: 1, minWidth: 0, textAlign: 'left' }} onClick={() => setIncome(i)} aria-label={`Editar ${i.name}`}>
                      <div>{i.name}</div>
                      <div className="sub">{info}{got ? ' · recebida este mês' : !date ? ' · fora deste mês' : ''}</div>
                    </button>
                    {got && date && <button type="button" className="btn" onClick={() => run(() => unreceiveIncome(i.id, date))}>Desfazer</button>}
                  </div>
                );
              })}
              {!income && <button type="button" className="btn btn-dashed" onClick={() => setIncome({})}>+ Nova entrada</button>}
              {income && <IncomeEditor key={income.id ?? 'nova'} initial={income} onCancel={() => setIncome(null)}
                onSave={(i) => run(() => saveIncome(i))}
                onDelete={income.id ? () => confirm(`Apagar ${income.name}?`) && run(() => deleteIncome(income.id!)) : undefined} />}
            </section>
          )}
        </>
      )}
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

function ExpenseEditor({ initial, categories, subscriptions, onSave, onCancel, onDelete }: {
  initial: Expense; categories: [string, string][]; subscriptions: Subscription[]; onSave: (e: Omit<Expense, 'id'>) => void; onCancel: () => void; onDelete: () => void;
}) {
  const [description, setDescription] = useState(initial.description);
  const [amount, setAmount] = useState(amountText(initial.amount));
  const [date, setDate] = useState(initial.date);
  const [category, setCategory] = useState(initial.category);
  const [subId, setSubId] = useState(initial.subscription_id ?? '');
  const value = parseBRL(amount);
  return (
    <form className="card" style={{ display: 'grid', gap: 14 }}
      onSubmit={(e) => { e.preventDefault(); if (description.trim() && value && date) onSave({ description: description.trim(), amount: value, date, category, subscription_id: subId || null }); }}>
      <label className="field"><span>Nome do gasto</span><input className="input" value={description} onChange={(e) => setDescription(e.target.value)} required autoFocus /></label>
      <div className="row" style={{ alignItems: 'end' }}>
        <label className="field" style={{ flex: 1 }}><span>Valor</span><input className="input" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} required /></label>
        <label className="field" style={{ flex: 1 }}><span>Data</span><input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} required /></label>
      </div>
      <label className="field"><span>Categoria</span>
        <select className="input" value={category} onChange={(e) => setCategory(e.target.value)}>
          {!categories.some(([k]) => k === category) && <option value={category}>Outros</option>}
          {categories.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
        </select>
      </label>
      {subscriptions.length > 0 && (
        <label className="field"><span>É pagamento de uma assinatura?</span>
          <select className="input" value={subId} onChange={(e) => setSubId(e.target.value)}>
            <option value="">Não</option>
            {subscriptions.map((sub) => <option key={sub.id} value={sub.id}>{sub.name}{sub.active ? '' : ' (cancelada)'}</option>)}
          </select>
        </label>
      )}
      <Buttons onCancel={onCancel} onDelete={onDelete} />
    </form>
  );
}

function CategoryEditor({ initial, onSave, onCancel, onDelete }: {
  initial: Partial<CustomCategory>; onSave: (c: Partial<CustomCategory>) => void; onCancel: () => void; onDelete?: () => void;
}) {
  const [name, setName] = useState(initial.name ?? '');
  const [keywords, setKeywords] = useState(initial.keywords ?? '');
  return (
    <form className="card" style={{ display: 'grid', gap: 14 }}
      onSubmit={(e) => { e.preventDefault(); if (name.trim()) onSave({ ...initial, name: name.trim(), keywords: keywords.trim() }); }}>
      <label className="field"><span>Nome da categoria</span><input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Dízimo, pets, presentes…" required autoFocus /></label>
      <label className="field"><span>Palavras-chave (separadas por vírgula, opcional)</span>
        <input className="input" value={keywords} onChange={(e) => setKeywords(e.target.value)} placeholder="igreja, oferta" /></label>
      <Buttons onCancel={onCancel} onDelete={onDelete} />
    </form>
  );
}
