import { describe, expect, it } from 'vitest';
import { parseStatement } from './statement';

// Formato do extrato de conta corrente em .txt (colunas separadas por espaços).
const TXT = [
  'Data                Lançamento                         Detalhes                                          N° documento                  Valor                       Tipo Lançamento',
  '30/11/2026          Saldo Anterior                                                                                                     3.448,40                           ',
  '02/12/2026          Pix - Enviado                      02/12 11:31 GOOGLE BRASIL PAGAMENTOS              120201                        -13,90                      Saída  ',
  '02/12/2026          Saldo do dia                                                                                                       3.434,50                           ',
  '07/12/2026          Pix - Recebido                     05/12 13:44 02050778000130 COLUMBIA SE            51344380385961                682,41                      Entrada ',
  '07/12/2026          Pix Automatico - Envio             05/12 06:06 AMAZON.COM.BR                         120701                        -19,90                      Saída  ',
  '09/12/2026          Ordem Bancária                     ESTADO DE RONDONIA                                202612080016563               890,00                      Entrada ',
  '09/12/2026          S A L D O                                                                                                          3.858,50                           ',
].join('\r\n');

describe('extrato do banco', () => {
  it('separa saídas e entradas, com a data real do Pix e o nome limpo', () => {
    const s = parseStatement(TXT);
    expect(s.items).toEqual([
      { ref: '120201', date: '2026-12-02', description: 'Google Brasil Pagamentos', amount: 13.9, kind: 'out' },
      { ref: '51344380385961', date: '2026-12-05', description: 'Columbia Se', amount: 682.41, kind: 'in' },
      { ref: '120701', date: '2026-12-05', description: 'Amazon.com.br', amount: 19.9, kind: 'out' },
      { ref: '202612080016563', date: '2026-12-09', description: 'Estado De Rondonia', amount: 890, kind: 'in' },
    ]);
    expect(s.finalBalance).toBe(3858.5);
  });

  it('Pix de dezembro lançado em janeiro fica no ano certo', () => {
    const t = '02/01/2027          Pix - Enviado                      31/12 23:50 LOJA X                                 1                             -5,00                       Saída  ';
    expect(parseStatement(t).items[0].date).toBe('2026-12-31');
  });

  it('arquivo que não é extrato não vira nada', () => {
    expect(parseStatement('qualquer coisa\noutra linha')).toEqual({ items: [], finalBalance: null });
  });
});
