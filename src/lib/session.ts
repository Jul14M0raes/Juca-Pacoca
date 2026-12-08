// Entra no app se há sessão, ou se não deu para confirmar por falta de rede:
// a sessão guardada pode estar vencida, mas anotar e ver a última versão funcionam offline.
export function canEnter(hasSession: boolean, refreshFailed: boolean, online: boolean): boolean {
  return hasSession || refreshFailed || !online;
}
