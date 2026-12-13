// Formas de resposta do conector: o que o Claude recebe, em português e sem campos internos.
import { itemsOn, overdueBills, overdueTasks, upcomingDeadlines } from '../agenda';
import { boardColumns } from '../board';
import { addDaysISO, dayLabel } from '../dates';
import { byCategory, categoryLabel, type CustomCategory } from '../expenses';
import { billDueDate, paymentOf } from '../money';
import { projectMonths, type MoneyData, type MonthProjection } from '../projection';
import type { AgendaData, AgendaItem, Expense, Task } from '../types';

const TIPO: Record<AgendaItem['kind'], string> = {
  task: 'tarefa', event: 'evento', routine: 'rotina', bill: 'conta', subscription: 'assinatura', holiday: 'feriado',
};
const item = (i: AgendaItem) => ({ tipo: TIPO[i.kind], id: i.id, titulo: i.title, hora: i.time, detalhe: i.subtitle, lista_id: i.list_id });

export function agendaView(data: AgendaData, from: string, days: number, today: string) {
  const out = {
    dias: Array.from({ length: days }, (_, k) => {
      const date = addDaysISO(from, k);
      return { data: date, rotulo: dayLabel(date, today), itens: itemsOn(date, data).map(item) };
    }),
  };
  if (from > today) return out;
  return {
    ...out,
    atrasadas: overdueTasks(today, data.tasks).map((t) => ({ id: t.id, titulo: t.title, data: t.due_date, lista_id: t.list_id })),
    contas_vencidas: overdueBills(today, data).map((b) => ({ id: b.id, nome: b.title, venceu: b.date, detalhe: b.subtitle })),
    prazos: upcomingDeadlines(today, data, 90).map((d) => ({ id: d.id, titulo: d.title, data: d.date, faltam_dias: d.days })),
  };
}

export const taskView = (t: Task) => ({
  id: t.id, titulo: t.title, lista_id: t.list_id, data: t.due_date, hora: t.due_time,
  etapa: t.done_at ? 'feito' : t.status === 'doing' ? 'fazendo' : 'a fazer',
  concluida_em: t.done_at, repetir: t.repeat, aviso_minutos: t.remind_minutes, checklist: t.checklist ?? null,
});

export function boardView(tasks: Task[]) {
  const c = boardColumns(tasks);
  return { a_fazer: c.todo.map(taskView), fazendo: c.doing.map(taskView), feito_recentes: c.done.map(taskView) };
}

const month = (p: MonthProjection) => ({
  mes: `${p.y}-${String(p.m).padStart(2, '0')}`, comeca_com: p.start, termina_com: p.end, valores_desconhecidos: p.unknown,
  movimentos: p.items.map((f) => ({
    tipo: f.kind === 'income' ? 'entrada' : f.kind === 'bill' ? 'conta' : 'assinatura',
    id: f.id, nome: f.name, data: f.date, valor: f.amount === null ? null : f.sign * f.amount, atrasada: f.late ?? false,
  })),
});

export function moneyView(today: string, balance: { amount: number; updated_at: string } | null, d: MoneyData, monthExpenses: Expense[], cats: CustomCategory[]) {
  const y = +today.slice(0, 4), m = +today.slice(5, 7);
  const contas = d.bills.filter((b) => b.active).map((b) => {
    const due = billDueDate(b, y, m);
    const paid = paymentOf(b, d.payments, due);
    return { id: b.id, nome: b.name, vence: due, valor: b.amount, paga: !!paid, valor_pago: paid?.amount ?? null };
  });
  const projecao = balance ? projectMonths(today, balance.amount, d).map(month) : null;
  return {
    hoje: today,
    hoje_tenho: balance ? { valor: balance.amount, atualizado_em: balance.updated_at } : null,
    contas_do_mes: contas,
    assinaturas_ativas: d.subscriptions.filter((s) => s.active).map((s) => ({ id: s.id, nome: s.name, valor: s.amount, anual: s.yearly, desde: s.start_date })),
    gastos_do_mes: {
      total: Math.round(monthExpenses.reduce((s, e) => s + e.amount, 0) * 100) / 100,
      por_categoria: byCategory(monthExpenses).map(([k, v]) => ({ categoria: categoryLabel(k, cats), total: v })),
    },
    projecao,
    ...(projecao ? {} : { aviso: 'Sem "hoje tenho" informado no app, não dá para projetar o saldo.' }),
  };
}
