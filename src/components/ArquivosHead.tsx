import Link from 'next/link';

const TABS = [['/anotacoes', 'Anotações'], ['/certificados', 'Certificados'], ['/contas', 'Contas']] as const;

// Cabeçalho comum das três telas guardadas em "Arquivos".
export function ArquivosHead({ on }: { on: (typeof TABS)[number][0] }) {
  return (
    <>
      <div>
        <p className="eyebrow">o que fica guardado</p>
        <h1>Arquivos</h1>
      </div>
      <nav className="pills" aria-label="Partes de Arquivos">
        {TABS.map(([href, label]) => (
          <Link key={href} href={href} className={on === href ? 'pill on' : 'pill'} aria-current={on === href ? 'page' : undefined}>{label}</Link>
        ))}
      </nav>
    </>
  );
}
