// Solaira App: recebe as notificações mesmo com o app fechado
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))

self.addEventListener('push', (e) => {
  let d = {}
  try { d = e.data ? e.data.json() : {} } catch { d = { titulo: 'Solaira App', corpo: e.data && e.data.text() } }
  e.waitUntil(self.registration.showNotification(d.titulo || 'Solaira App', {
    body: d.corpo || '',
    icon: '/icone-192.png',
    badge: '/badge-96.png',
    tag: d.id || undefined,
    renotify: true,
    vibrate: [120, 60, 120],
    data: { url: d.url || '/' },
  }))
})

self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const url = new URL((e.notification.data && e.notification.data.url) || '/', self.location.origin).href
  e.waitUntil((async () => {
    const abertas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    for (const c of abertas) {
      if (c.url.startsWith(self.location.origin)) { await c.focus(); if ('navigate' in c) await c.navigate(url); return }
    }
    await self.clients.openWindow(url)
  })())
})
