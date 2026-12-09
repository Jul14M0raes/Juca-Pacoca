import { parseBRL } from './money';

// Extrato de conta corrente em .txt: colunas separadas por 2+ espaços
// (Data, Lançamento, Detalhes, N° documento, Valor, Tipo). Linhas de saldo não são lançamentos.
export type StatementItem = { ref: string; date: string; description: string; amount: number; kind: 'in' | 'out' };

const title = (t: string) => t.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase());

export function parseStatement(text: string): { items: StatementItem[]; finalBalance: number | null } {
  const items: StatementItem[] = [];
  let finalBalance: number | null = null;
  for (const line of text.split(/\r?\n/)) {
    const cols = line.trim().split(/\s{2,}/);
    const m = cols[0]?.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (!m) continue;
    const [, dd, mm, yyyy] = m;
    if (cols.length <= 3) { // Saldo Anterior / Saldo do dia / S A L D O
      if (/^S\s?A\s?L\s?D\s?O$/i.test(cols[1] ?? '')) finalBalance = parseBRL(cols[2] ?? '');
      continue;
    }
    const [, , details, ref, value] = cols;
    const amount = parseBRL(value.replace('-', ''));
    if (!amount) continue;
    // Detalhes do Pix começam com a data real ("05/12 13:44"); o lançamento pode cair dias depois.
    let date = `${yyyy}-${mm}-${dd}`;
    let name = details;
    const real = details.match(/^(\d{2})\/(\d{2})\s+\d{2}:\d{2}\s+(.*)$/);
    if (real) {
      const year = Number(real[2]) > Number(mm) ? Number(yyyy) - 1 : Number(yyyy);
      date = `${year}-${real[2]}-${real[1]}`;
      name = real[3];
    }
    name = name.replace(/^\d{8,}\s+/, ''); // CPF/CNPJ na frente do nome
    items.push({ ref, date, description: title(name), amount, kind: value.trim().startsWith('-') ? 'out' : 'in' });
  }
  return { items, finalBalance };
}
