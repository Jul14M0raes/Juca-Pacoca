import { describe, expect, it } from 'vitest';
import { canEnter } from './session';

describe('canEnter', () => {
  it('sessão válida entra', () => expect(canEnter(true, false, true)).toBe(true));
  it('sem sessão e online vai para o login', () => expect(canEnter(false, false, true)).toBe(false));
  it('offline com sessão vencida continua dentro (anotar funciona sem internet)', () => expect(canEnter(false, true, false)).toBe(true));
  it('falha de rede ao renovar continua dentro', () => expect(canEnter(false, true, true)).toBe(true));
});
