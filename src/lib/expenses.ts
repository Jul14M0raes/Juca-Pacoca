// Gasto rápido: "uber 18,50" vira { descrição, valor } e ganha uma categoria pelo nome.
import { parseBRL } from './money';

export const CATEGORIES = {
  mercado: 'Mercado', comida: 'Comida fora', transporte: 'Transporte', casa: 'Casa',
  saude: 'Saúde', estudo: 'Estudo', lazer: 'Lazer', outros: 'Outros',
} as const;
export type Category = keyof typeof CATEGORIES;

// ponytail: palavras-chave fixas; a categoria sempre pode ser trocada na hora.
const KEYWORDS: [Category, string[]][] = [
  ['transporte', ['uber', '99', 'onibus', 'taxi', 'gasolina', 'combustivel', 'moto', 'passagem', 'estacionamento']],
  ['comida', ['ifood', 'almoco', 'jantar', 'lanche', 'restaurante', 'cafe', 'pizza', 'acai', 'ru', 'delivery']],
  ['mercado', ['mercado', 'supermercado', 'feira', 'atacadao', 'padaria', 'acougue']],
  ['saude', ['farmacia', 'remedio', 'consulta', 'medico', 'dentista', 'fisio', 'exame']],
  ['casa', ['gas', 'limpeza', 'aluguel', 'conserto', 'material']],
  ['estudo', ['livro', 'xerox', 'impressao', 'curso', 'inscricao', 'congresso', 'artigo']],
  ['lazer', ['cinema', 'show', 'bar', 'passeio', 'jogo', 'viagem']],
];
const norm = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

// Categoria criada por mim: o nome dela e as palavras-chave (separadas por vírgula) também adivinham.
export type CustomCategory = { id: string; name: string; keywords: string };

export function guessCategory(description: string, mine: CustomCategory[] = []): string {
  const words = norm(description).split(/[^a-z0-9]+/).filter(Boolean);
  const text = ` ${words.join(' ')} `;
  // As minhas vêm primeiro; aceitam expressão de mais de uma palavra ("conta de luz").
  for (const c of mine) {
    const keys = [c.name, ...c.keywords.split(',')].map((k) => norm(k).split(/[^a-z0-9]+/).filter(Boolean).join(' ')).filter(Boolean);
    if (keys.some((k) => text.includes(` ${k} `))) return c.id;
  }
  return KEYWORDS.find(([, keys]) => keys.some((k) => words.includes(k)))?.[0] ?? 'outros';
}

export function categoryLabel(key: string, mine: CustomCategory[] = []): string {
  return CATEGORIES[key as Category] ?? mine.find((c) => c.id === key)?.name ?? CATEGORIES.outros;
}

// O último número do texto é o valor; o resto é a descrição.
export function parseExpense(text: string): { description: string; amount: number } | null {
  const nums = [...text.matchAll(/\d[\d.,]*/g)];
  const last = nums.at(-1);
  if (!last) return null;
  const amount = parseBRL(last[0]);
  if (!amount) return null;
  const description = (text.slice(0, last.index) + text.slice(last.index! + last[0].length)).replace(/R\$/gi, '').replace(/\s+/g, ' ').trim();
  return { description: description || 'Gasto', amount };
}

export function byCategory(items: { amount: number; category: string }[]): [string, number][] {
  const sums = new Map<string, number>();
  for (const i of items) sums.set(i.category, Math.round(((sums.get(i.category) ?? 0) + i.amount) * 100) / 100);
  return [...sums].sort((a, b) => b[1] - a[1]);
}
