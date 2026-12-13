// As regras de datas do app (dates.ts, agenda.ts, reminders.ts) usam a hora LOCAL do aparelho.
// O servidor do conector roda em UTC na Vercel; sem isto, "hoje" viraria amanhã depois das 20h
// e os avisos sairiam 4 horas adiantados. O Node respeita a troca de TZ em tempo de execução
// (a Vercel não deixa definir TZ como variável de ambiente).
export const TIME_ZONE = 'America/Porto_Velho';

export function setServerTimeZone(): void {
  if (process.env.TZ !== TIME_ZONE) process.env.TZ = TIME_ZONE;
}
