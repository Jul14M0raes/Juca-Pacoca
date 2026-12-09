// Referência no padrão ABNT (NBR 6023), a partir do fichamento. Texto simples, para copiar e colar.
import type { Ref } from './types';

const MONTHS = ['jan.', 'fev.', 'mar.', 'abr.', 'maio', 'jun.', 'jul.', 'ago.', 'set.', 'out.', 'nov.', 'dez.'];
const end = (s: string) => s.replace(/[\s.]+$/, '');

// "Bastos, W. R." fica "BASTOS, W. R."; "Wanderley Bastos" fica "BASTOS, Wanderley". Mais de 3: o primeiro e "et al.".
export function abntAuthors(text: string): string {
  const names = text.split(';').map((n) => n.trim()).filter(Boolean).map((n) => {
    if (n.includes(',')) {
      const [last, ...rest] = n.split(',');
      return `${last.trim().toUpperCase()}, ${rest.join(',').trim()}`;
    }
    const parts = n.split(/\s+/);
    const last = parts.pop()!;
    return parts.length ? `${last.toUpperCase()}, ${parts.join(' ')}` : last.toUpperCase();
  });
  return names.length > 3 ? `${end(names[0])}. et al.` : names.join('; ');
}

export function abnt(title: string, ref: Ref, today: string): string {
  const out: string[] = [];
  const authors = ref.authors?.trim() ? abntAuthors(ref.authors) : '';
  const t = end(title.trim());
  if (authors) out.push(`${end(authors)}. ${t}.`);
  else { const [first, ...rest] = t.split(' '); out.push(`${[first.toUpperCase(), ...rest].join(' ')}.`); }
  const year = ref.year?.trim() || '[s. d.]';
  out.push(ref.source?.trim() ? `${end(ref.source.trim())}, ${year}.` : `${year}.`);
  const doi = ref.doi?.trim().replace(/^https?:\/\/(dx\.)?doi\.org\//, '');
  if (doi) out.push(`DOI: ${doi}.`);
  else if (ref.url?.trim()) {
    const [y, m, d] = today.split('-');
    out.push(`Disponível em: ${ref.url.trim()}. Acesso em: ${+d} ${MONTHS[+m - 1]} ${y}.`);
  }
  return out.join(' ');
}
