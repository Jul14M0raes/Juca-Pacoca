import { describe, expect, it } from 'vitest';
import { fitWithin, formatBytes } from './compress';

describe('compactar fotos', () => {
  it('reduz o lado maior para o limite, mantendo a proporção', () => {
    expect(fitWithin(4000, 3000, 1600)).toEqual({ width: 1600, height: 1200 });
    expect(fitWithin(3000, 4000, 1600)).toEqual({ width: 1200, height: 1600 });
  });

  it('foto menor que o limite fica como está', () => {
    expect(fitWithin(800, 600, 1600)).toEqual({ width: 800, height: 600 });
  });

  it('mostra tamanhos de um jeito legível', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(380 * 1024)).toBe('380 KB');
    expect(formatBytes(4.2 * 1024 * 1024)).toBe('4,2 MB');
  });
});
