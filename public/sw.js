// Service worker do Juca: guarda o app para abrir sem internet, mostra os avisos
// e abre o app no lugar certo ao tocar.
const CACHE = 'juca-v7';

// Na instalação, guarda as telas de entrada e os arquivos do build que elas usam:
// a primeira visita carrega antes do service worker existir, então nada dela ficou em cache.
const SHELL = ['/', '/login', '/compartilhar', '/dinheiro'];
self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const assets = new Set(['/manifest.webmanifest', '/icon-192.png']);
    for (const path of SHELL) {
      const res = await fetch(path);
      if (!res.ok) continue;
      const html = await res.clone().text();
      for (const m of html.matchAll(/\/_next\/static\/[^"'\s)\\]+/g)) assets.add(m[0]);
      await cache.put(path, res);
    }
    // Um arquivo que falhar não pode impedir a instalação.
    await Promise.all([...assets].map((a) => cache.add(a).catch(() => {})));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Supabase e afins: direto na rede

  // Páginas: rede primeiro; sem internet, a última cópia (ou o Início).
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const res = await fetch(req);
        // Endereço com ?… (ex.: texto compartilhado) não vai para o cache.
        if (!url.search) (await caches.open(CACHE)).put(req, res.clone());
        return res;
      } catch {
        // Sem internet, /compartilhar?text=… abre a cópia de /compartilhar, que lê o texto do endereço.
        return (await caches.match(req, { ignoreSearch: true })) || (await caches.match('/')) || Response.error();
      }
    })());
    return;
  }

  // Arquivos do build têm nome com hash: cache primeiro. Ícones e manifest também.
  if (url.pathname.startsWith('/_next/static/') || /\.(png|webmanifest)$/.test(url.pathname)) {
    event.respondWith((async () => {
      const hit = await caches.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) (await caches.open(CACHE)).put(req, res.clone());
      return res;
    })());
  }
});

self.addEventListener('push', (event) => {
  const { title, body, url } = event.data ? event.data.json() : { title: 'Juca Paçoca', body: '', url: '/' };
  // Resumo do dia: fica fixo até ser tocado ou dispensado, e o de hoje substitui o de ontem.
  const summary = url === '/?resumo=1';
  event.waitUntil(self.registration.showNotification(title, {
    body, data: { url }, icon: '/icon-192.png', badge: '/icon-192.png',
    ...(summary ? { tag: 'resumo-do-dia', renotify: true, requireInteraction: true } : {}),
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || '/', self.location.origin).href;
  event.waitUntil((async () => {
    const wins = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    const open = wins.find((w) => new URL(w.url).origin === self.location.origin);
    if (open) { await open.focus(); return open.navigate(url); }
    return clients.openWindow(url);
  })());
});
