import { addDaysISO, daysInMonth, fromISO, toISO, weekdayOf } from './dates';
import type { Repeat } from './types';

// Próxima data de uma tarefa repetida, estritamente depois de max(current, today).
// Assim, concluir atrasada leva para depois de hoje, e concluir adiantada conta da data da tarefa.
export function nextDueDate(repeat: Repeat, current: string, today: string): string {
  const base = current > today ? current : today;

  switch (repeat.kind) {
    case 'daily':
      return addDaysISO(base, 1);

    case 'weekly': {
      if (repeat.days.length === 0) return addDaysISO(base, 7);
      let d = addDaysISO(base, 1);
      while (!repeat.days.includes(weekdayOf(d))) d = addDaysISO(d, 1);
      return d;
    }

    case 'every': {
      const step = Math.max(1, repeat.days);
      let d = current;
      while (d <= base) d = addDaysISO(d, step);
      return d;
    }

    case 'monthly': {
      // Ancorada no dia escolhido; em meses curtos usa o último dia (31 → 28/02 → 31/03).
      const b = fromISO(base);
      let y = b.getFullYear();
      let m = b.getMonth() + 1;
      for (;;) {
        const candidate = toISO(new Date(y, m - 1, Math.min(repeat.day, daysInMonth(y, m))));
        if (candidate > base) return candidate;
        m += 1;
        if (m > 12) { m = 1; y += 1; }
      }
    }
  }
}
