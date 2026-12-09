import { describe, expect, it } from 'vitest';
import { byCategory, guessCategory, parseExpense } from './expenses';

describe('gasto rápido', () => {
  it('lê descrição e valor em qualquer ordem, no jeito brasileiro', () => {
    expect(parseExpense('uber 18,50')).toEqual({ description: 'uber', amount: 18.5 });
    expect(parseExpense('32 almoço no RU')).toEqual({ description: 'almoço no RU', amount: 32 });
    expect(parseExpense('R$ 1.200,00 notebook')).toEqual({ description: 'notebook', amount: 1200 });
    expect(parseExpense('mercado')).toBeNull(); // sem valor
    expect(parseExpense('25')).toEqual({ description: 'Gasto', amount: 25 });
  });

  it('adivinha a categoria pelo nome, sem ligar para acento e maiúscula', () => {
    expect(guessCategory('Uber pro campus')).toBe('transporte');
    expect(guessCategory('Farmácia')).toBe('saude');
    expect(guessCategory('ifood')).toBe('comida');
    expect(guessCategory('feira do sábado')).toBe('mercado');
    expect(guessCategory('presente da mãe')).toBe('outros');
  });

  it('soma por categoria, a maior primeiro', () => {
    expect(byCategory([
      { amount: 10, category: 'comida' }, { amount: 50, category: 'mercado' }, { amount: 15, category: 'comida' },
    ])).toEqual([['mercado', 50], ['comida', 25]]);
  });
});
