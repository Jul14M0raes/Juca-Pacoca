// Chamada a cada minuto pelo pg_cron. Envia por Web Push os lembretes que venceram.
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3';

webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT')!, Deno.env.get('VAPID_PUBLIC_KEY')!, Deno.env.get('VAPID_PRIVATE_KEY')!);
// Só os serviços de push dos navegadores (Chrome/Android, Firefox, Edge, Safari).
// Lista fechada: assim a função nunca é usada para chamar outro endereço.
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/, /(^|\.)push\.apple\.com$/];
function safeEndpoint(endpoint: string): boolean {
  try {
    const u = new URL(endpoint);
    return u.protocol === 'https:' && !u.port && PUSH_HOSTS.some((h) => h.test(u.hostname));
  } catch {
    return false;
  }
}

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

Deno.serve(async (req) => {
  if (req.headers.get('Authorization') !== `Bearer ${Deno.env.get('CRON_SECRET')}`) {
    return new Response('forbidden', { status: 403 });
  }

  const { data: due, error } = await db.from('reminders')
    .select('id, user_id, title, body, url').is('sent_at', null).lte('fire_at', new Date().toISOString()).limit(100);
  if (error) return new Response(error.message, { status: 500 });

  let sent = 0;
  for (const r of due ?? []) {
    const { data: subs } = await db.from('push_subscriptions').select('id, endpoint, p256dh, auth').eq('user_id', r.user_id);
    for (const s of subs ?? []) {
      if (!safeEndpoint(s.endpoint)) continue;
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          JSON.stringify({ title: r.title, body: r.body, url: r.url }),
        );
        sent++;
      } catch (e) {
        // Assinatura que não existe mais (app desinstalado, permissão tirada): apaga.
        const status = (e as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) await db.from('push_subscriptions').delete().eq('id', s.id);
      }
    }
    // ponytail: marca como enviado mesmo se um aparelho falhou de forma passageira; sem nova tentativa.
    await db.from('reminders').update({ sent_at: new Date().toISOString() }).eq('id', r.id);
  }
  return Response.json({ due: due?.length ?? 0, sent });
});
