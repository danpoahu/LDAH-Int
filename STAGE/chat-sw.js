/* LDAH Chat notifications (2026-12-03). Shows each push from onChatMessagePush and opens the
   chat when the notification is tapped. iOS revokes push for an app that receives a push and
   shows nothing, so every push shows a notification. */
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });
self.addEventListener('push', function (e) {
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = { body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'LDAH Chat', {
    body: d.body || 'New message',
    tag: d.tag || 'ldah-chat',
    renotify: true,
    icon: new URL('../img/app-icon-192.png', self.location).href,
    badge: new URL('../img/app-icon-192.png', self.location).href,
    data: { url: d.url || new URL('chat.html', self.location).href }
  }));
});
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var url = (e.notification.data && e.notification.data.url) || new URL('chat.html', self.location).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) { if (list[i].url.indexOf('chat.html') > -1 && 'focus' in list[i]) return list[i].focus(); }
    return self.clients.openWindow(url);
  }));
});
