import { eventOccursOn } from './agenda';
import { addDaysISO, fromISO, shortDate, toISO, todayISO } from './dates';
import { routineSessions } from './routine';
import type { AgendaData } from './types';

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

  const add = (title: string, date: string, time: string | null, minutes: number | null, url: string) => {
    if (minutes === null) return;
    const fire = new Date(at(date, time ?? DEFAULT_TIME).getTime() - minutes * 60_000);
    if (fire <= now) return;
    out.push({ fire_at: fire.toISOString(), title, body: describe(fire, date, time), url });
  };

  for (const t of data.tasks) {
    if (!t.done_at && t.due_date && t.due_date >= today && t.due_date <= last) {
      add(t.title, t.due_date, t.due_time, t.remind_minutes, t.list_id ? `/listas/${t.list_id}` : '/');
    }
  }
  for (let d = today; d <= last; d = addDaysISO(d, 1)) {
    for (const e of data.events) {
      if (eventOccursOn(e, d)) add(e.title, d, e.time, e.remind_minutes, `/agenda?date=${d}`);
    }
  }
  for (const r of data.routines) {
    for (const s of routineSessions(r, data.exceptions, today, last)) {
      add(s.title, s.date, s.time, r.remind_minutes, `/agenda?date=${s.date}`);
    }
  }
  return out.sort((a, b) => a.fire_at.localeCompare(b.fire_at));
}
