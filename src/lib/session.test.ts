import { describe, expect, it } from 'vitest';
import { canEnter, safeNext } from './session';

describe('canEnter', () => {
  it('sessão válida entra', () => expect(canEnter(true, false, true)).toBe(true));
  it('sem sessão e online vai para o login', () => expect(canEnter(false, false, true)).toBe(false));
  it('offline com sessão vencida continua dentro (anotar funciona sem internet)', () => expect(canEnter(false, true, false)).toBe(true));
  it('falha de rede ao renovar continua dentro', () => expect(canEnter(false, true, true)).toBe(true));
});

describe('safeNext', () => {
  it('volta para a tela de aprovação', () => expect(safeNext('/oauth/consent?authorization_id=abc')).toBe('/oauth/consent?authorization_id=abc'));
  it('sem destino vai para o início', () => expect(safeNext(null)).toBe('/'));
  it('recusa outro site', () => {
    expect(safeNext('//evil.example')).toBe('/');
    expect(safeNext('/\\evil.example')).toBe('/');
    expect(safeNext('https://evil.example')).toBe('/');
  });
});
