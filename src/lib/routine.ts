import { addDaysISO, weekdayOf } from './dates';
import type { Routine, RoutineException, Session } from './types';

// ponytail: rotina "sem fim" só é gerada até `until`; uma sessão que vem de depois de `to` e foi
// remarcada para dentro do intervalo não aparece. Raro; resolver se ela remarcar sessões futuras distantes.
const MAX_DAYS = 3 * 366; // trava de segurança contra laços infinitos

function allSessions(r: Routine, ex: RoutineException[], until: string): Session[] {
  if (r.weekdays.length === 0) return [];
  const byDate = new Map(ex.filter((e) => e.routine_id === r.id).map((e) => [e.original_date, e]));
  const out: Session[] = [];
  let d = r.start_date;

  for (let i = 0; i < MAX_DAYS; i++, d = addDaysISO(d, 1)) {
    if (r.end_kind === 'count' && out.length >= (r.session_count ?? 0)) break;
    if (r.end_kind === 'date' && r.end_date && d > r.end_date) break;
    if (r.end_kind !== 'count' && d > until) break;
    if (!r.weekdays.includes(weekdayOf(d))) continue;

    const e = byDate.get(d);
    if (e && e.new_date === null) continue; // pulada: não conta
    out.push({
      routine_id: r.id,
      title: r.title,
      date: e?.new_date ?? d,
      time: r.time,
      number: out.length + 1,
      total: null,
      list_id: r.list_id,
    });
  }

  const total = r.end_kind === 'none' ? null : out.length;
  return out.map((s) => ({ ...s, total }));
}

export function routineSessions(r: Routine, ex: RoutineException[], from: string, to: string): Session[] {
  return allSessions(r, ex, to)
    .filter((s) => s.date >= from && s.date <= to)
    .sort((a, b) => a.date.localeCompare(b.date));
}

export function routineEndDate(r: Routine, ex: RoutineException[]): string | null {
  if (r.end_kind === 'none') return null;
  const all = allSessions(r, ex, r.end_date ?? r.start_date);
  return all.reduce<string | null>((max, s) => (max === null || s.date > max ? s.date : max), null);
}
