// FTP Builder · service worker : notifications seulement (aucune mise en cache, pour que les mises à jour arrivent tout de suite)
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('push', e => {
  let m = {}; try { m = e.data.json(); } catch (x) {}
  // iOS exige qu'une notification soit affichée à chaque message reçu
  e.waitUntil(self.registration.showNotification(m.title || 'FTP Builder', { body: m.body || '', tag: m.tag || undefined, icon: 'icon-192.png', data: { target: m.target === 'friends' ? 'friends' : 'chals' } }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close(); const target = e.notification.data?.target || 'chals';
  e.waitUntil((async () => {
    const w = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).find(c => c.url.startsWith(self.registration.scope));
    if (w) { w.postMessage({ open: target }); return w.focus(); }
    return self.clients.openWindow('./?notif=' + target);
  })());
});
