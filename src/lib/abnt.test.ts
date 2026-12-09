import { describe, expect, it } from 'vitest';
import { abnt, abntAuthors } from './abnt';

describe('citação ABNT', () => {
  it('sobrenome em maiúsculas, nos dois jeitos de escrever o nome', () => {
    expect(abntAuthors('Bastos, W. R.; Lacerda, L. D.')).toBe('BASTOS, W. R.; LACERDA, L. D.');
    expect(abntAuthors('Wanderley Rodrigues Bastos')).toBe('BASTOS, Wanderley Rodrigues');
  });

  it('mais de três autores: o primeiro e "et al."', () => {
    expect(abntAuthors('Silva, A.; Souza, B.; Lima, C.; Costa, D.')).toBe('SILVA, A. et al.');
  });

  it('artigo com revista e DOI', () => {
    expect(abnt('Mercúrio em peixes do rio Madeira', {
      authors: 'Bastos, W. R.; Lacerda, L. D.', year: '2015', source: 'Environmental Research', doi: 'https://doi.org/10.1016/j.envres.2015.01.001',
    }, '2026-12-10')).toBe('BASTOS, W. R.; LACERDA, L. D. Mercúrio em peixes do rio Madeira. Environmental Research, 2015. DOI: 10.1016/j.envres.2015.01.001.');
  });

  it('só com link: "Disponível em" e "Acesso em"', () => {
    expect(abnt('Relatório anual', { authors: 'Ana Souza', year: '2024', url: 'https://exemplo.org/r.pdf' }, '2026-12-10'))
      .toBe('SOUZA, Ana. Relatório anual. 2024. Disponível em: https://exemplo.org/r.pdf. Acesso em: 10 dez. 2026.');
  });

  it('sem autor nem ano', () => {
    expect(abnt('Texto qualquer', {}, '2026-12-10')).toBe('TEXTO qualquer. [s. d.].'); // sem autor, a ABNT entra pelo título
  });
});
