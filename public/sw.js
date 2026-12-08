// Service worker do Juca: mostra os avisos e abre o app no lugar certo ao tocar.
self.addEventListener('push', (event) => {
  const { title, body, url } = event.data ? event.data.json() : { title: 'Juca Paçoca', body: '', url: '/' };
  event.waitUntil(self.registration.showNotification(title, { body, data: { url }, icon: '/icon-192.png', badge: '/icon-192.png' }));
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
