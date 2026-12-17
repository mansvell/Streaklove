self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('push', (e) => {
  const d = e.data?.json() || {};
  e.waitUntil(
    self.registration.showNotification('StreakLove', {
      body: d.body || 'Une nouveauté vous attend.',
      icon: '/icon.png',
      tag: d.ref || d.type,
      data: d.type,
    }),
  );
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const target =
    { radio: 'radio', chat: 'chat', invite: 'touch', calendar: 'calendar', signal: 'home' }[
      e.notification.data
    ] || 'home';
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      if (list[0]) {
        list[0].postMessage(target);
        return list[0].focus();
      }
      return self.clients.openWindow('/#' + target);
    }),
  );
});
