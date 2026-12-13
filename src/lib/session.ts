// Entra no app se há sessão, ou se não deu para confirmar por falta de rede:
// a sessão guardada pode estar vencida, mas anotar e ver a última versão funcionam offline.
export function canEnter(hasSession: boolean, refreshFailed: boolean, online: boolean): boolean {
  return hasSession || refreshFailed || !online;
}

// Para onde voltar depois do login (ex.: a tela de aprovação do conector).
// Só caminhos do próprio app: "/algo", nunca "//outro-site" nem "/\outro-site".
export function safeNext(next: string | null): string {
  return next && /^\/(?![/\\])/.test(next) ? next : '/';
}
