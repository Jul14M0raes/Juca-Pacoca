// Datas sem hora são strings 'YYYY-MM-DD' no calendário LOCAL.
// Nunca use new Date('YYYY-MM-DD'): isso interpreta como UTC e pode cair no dia anterior.

const WEEKDAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
export const WEEKDAYS_SHORT = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

const pad = (n: number) => String(n).padStart(2, '0');

export function toISO(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function fromISO(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function todayISO(now: Date = new Date()): string {
  return toISO(now);
}

export function addDaysISO(iso: string, n: number): string {
  const d = fromISO(iso);
  d.setDate(d.getDate() + n);
  return toISO(d);
}

export function weekdayOf(iso: string): number {
  return fromISO(iso).getDay();
}

export function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate(); // month 1..12
}

export function dayLabel(iso: string, today: string): string {
  if (iso === today) return 'Hoje';
  if (iso === addDaysISO(today, 1)) return 'Amanhã';
  return WEEKDAYS[weekdayOf(iso)];
}

export function shortDate(iso: string): string {
  return `${WEEKDAYS_SHORT[weekdayOf(iso)]} ${fromISO(iso).getDate()}`;
}

export function longDate(iso: string): string {
  const d = fromISO(iso);
  return `${WEEKDAYS[d.getDay()].toLowerCase()} · ${d.getDate()} de ${MONTHS[d.getMonth()]}`;
}

export function monthName(month: number): string {
  return MONTHS[month - 1];
}

// O Postgres devolve colunas `time` como "07:00:00"; o app trabalha com "HH:MM".
export function hhmm<T extends string | null>(t: T): T {
  return (t === null ? null : t.slice(0, 5)) as T;
}
