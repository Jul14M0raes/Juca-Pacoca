import { itemsOn, startsOn } from './agenda';
import { addDaysISO, fromISO, shortDate, toISO, todayISO, weekdayOf } from './dates';

const DEADLINE_DAYS = [30, 7, 1]; // avisos extras de prazo
const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
import { billDueDate, isPaid, subscriptionOccursOn } from './money';
import { routineSessions } from './routine';
import type { AgendaData } from './types';

const SUMMARY_TIME = '07:00';
export const SUMMARY_URL = '/?resumo=1'; // o service worker deixa esta notificação fixa
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export type ReminderDraft = { fire_at: string; title: string; body: string; url: string };

const DEFAULT_TIME = '09:00'; // item sem hora avisa de manhã

function at(date: string, time: string): Date {
  const [h, m] = time.split(':').map(Number);
  const d = fromISO(date);
  d.setHours(h, m, 0, 0);
  return d;
}

// "hoje às 07:00" do ponto de vista de quem lê o aviso, isto é, no dia em que ele chega.
function describe(fire: Date, date: string, time: string | null): string {
  const fireDay = toISO(fire);
  const day = date === fireDay ? 'hoje' : date === addDaysISO(fireDay, 1) ? 'amanhã' : shortDate(date);
  return time ? `${day} às ${time}` : day;
}

export function computeReminders(now: Date, horizonDays: number, data: AgendaData): ReminderDraft[] {
  const today = todayISO(now);
  const last = addDaysISO(today, horizonDays);
  const out: ReminderDraft[] = [];

  const add = (title: string, date: string, time: string | null, minutes: number | null, url: string, prefix = '') => {
    if (minutes === null) return;
    const fire = new Date(at(date, time ?? DEFAULT_TIME).getTime() - minutes * 60_000);
    if (fire <= now) return;
    out.push({ fire_at: fire.toISOString(), title, body: prefix + describe(fire, date, time), url });
  };
  const days = (n: number | null) => (n === null ? null : n * 24 * 60);

  for (const t of data.tasks) {
    if (!t.done_at && t.due_date && t.due_date >= today && t.due_date <= last) {
      add(t.title, t.due_date, t.due_time, t.remind_minutes, t.list_id ? `/listas/${t.list_id}` : '/');
    }
  }
  for (let d = today; d <= last; d = addDaysISO(d, 1)) {
    for (const e of data.events) {
      if (startsOn(e, d)) add(e.title, d, e.time, e.remind_minutes, `/agenda?date=${d}`);
    }
  }
  // Prazos: avisos extras 30, 7 e 1 dia antes, às 9h. Olha 30 dias além do horizonte: o aviso cai dentro dele.
  for (let d = today; d <= addDaysISO(last, 30); d = addDaysISO(d, 1)) {
    for (const e of data.events) {
      if (!e.deadline || !startsOn(e, d)) continue;
      for (const n of DEADLINE_DAYS) {
        const fire = at(addDaysISO(d, -n), DEFAULT_TIME);
        if (fire <= now) continue;
        out.push({ fire_at: fire.toISOString(), title: e.title, body: n === 1 ? 'falta 1 dia · amanhã' : `faltam ${n} dias · ${ddmm(d)}`, url: `/agenda?date=${d}` });
      }
    }
  }
  for (const r of data.routines) {
    for (const s of routineSessions(r, data.exceptions, today, last)) {
      add(s.title, s.date, s.time, r.remind_minutes, `/agenda?date=${s.date}`);
    }
  }
  for (let d = today; d <= last; d = addDaysISO(d, 1)) {
    for (const b of data.bills ?? []) {
      if (b.active && billDueDate(b, +d.slice(0, 4), +d.slice(5, 7)) === d && !isPaid(b, data.payments ?? [], d)) {
        add(b.name, d, null, days(b.remind_days), '/dinheiro', 'vence ');
      }
    }
    for (const s of data.subscriptions ?? []) {
      if (subscriptionOccursOn(s, d)) add(s.name, d, null, days(s.remind_days), '/dinheiro', 'renova ');
    }
    // Resumo do dia às 7h: compromissos do dia e tarefas em andamento no quadro.
    const items = itemsOn(d, data).filter((i) => i.kind !== 'holiday');
    const doing = data.tasks.filter((t) => !t.done_at && t.status === 'doing').length;
    if (items.length || doing) {
      const parts = items.slice(0, 5).map((i) => (i.kind === 'bill' ? `vence ${i.title}` : i.kind === 'subscription' ? `renova ${i.title}` : i.time ? `${i.time} ${i.title}` : i.title));
      if (items.length > 5) parts.push(`+${items.length - 5}`);
      if (doing) parts.push(`${doing} em andamento`);
      const title = items.length ? `Hoje: ${plural(items.length, 'compromisso', 'compromissos')}` : 'Hoje: nada marcado';
      const fire = at(d, SUMMARY_TIME);
      if (fire > now) out.push({ fire_at: fire.toISOString(), title, body: parts.join(' · '), url: SUMMARY_URL });
    }
    // Revisão semanal: domingo no fim da tarde, para esvaziar a caixa e olhar a semana.
    if (weekdayOf(d) === 0) add('Revisão semanal', d, '18:00', 0, '/caixa');
  }
  return out.sort((a, b) => a.fire_at.localeCompare(b.fire_at));
}
