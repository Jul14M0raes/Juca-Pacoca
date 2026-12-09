import { addDaysISO } from './dates';

// Feriados do Brasil, de Rondônia e de Porto Velho, calculados para qualquer ano (nada para cadastrar).
// optional = ponto facultativo; scope ausente = nacional.
export type Holiday = { date: string; name: string; optional?: boolean; scope?: 'estadual' | 'municipal' };

const FIXED: [string, string, Holiday['scope']?][] = [
  ['01-01', 'Confraternização Universal'], ['04-21', 'Tiradentes'], ['05-01', 'Dia do Trabalho'],
  ['09-07', 'Independência'], ['10-12', 'Nossa Senhora Aparecida'], ['11-02', 'Finados'],
  ['11-15', 'Proclamação da República'], ['11-20', 'Consciência Negra'], ['12-25', 'Natal'],
  // Rondônia (Lei estadual 2.291/2010). O Dia do Evangélico (18/06) não é mais estadual: os decretos recentes o listam só para alguns municípios.
  ['01-04', 'Criação do Estado de Rondônia', 'estadual'],
  // Porto Velho (Lei municipal 190/1980).
  ['01-24', 'Instalação de Porto Velho', 'municipal'],
  ['05-24', 'Nossa Senhora Auxiliadora', 'municipal'],
  ['10-02', 'Aniversário de Porto Velho', 'municipal'],
];

// Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher, calendário gregoriano).
export function easter(y: number): string {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

const cache = new Map<number, Holiday[]>();
export function holidaysOf(y: number): Holiday[] {
  let list = cache.get(y);
  if (!list) {
    const p = easter(y);
    list = [
      ...FIXED.map(([md, name, scope]) => ({ date: `${y}-${md}`, name, ...(scope && { scope }) })),
      { date: addDaysISO(p, -48), name: 'Carnaval', optional: true },
      { date: addDaysISO(p, -47), name: 'Carnaval', optional: true },
      { date: addDaysISO(p, -2), name: 'Sexta-feira Santa' },
      { date: addDaysISO(p, 60), name: 'Corpus Christi', optional: true },
    ].sort((a, b) => a.date.localeCompare(b.date));
    cache.set(y, list);
  }
  return list;
}

export const holidayOn = (date: string) => holidaysOf(+date.slice(0, 4)).find((h) => h.date === date);
