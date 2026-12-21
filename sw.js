// Store only this app's shell. Class schedules are handled separately by the app.
const CACHE = 'newtab-original-shell-clock-4'
const files = ['./', './index.html', './app.js?v=4', './style.css?v=4', './icon.svg', './assets/inter.woff2']
const urls = new Set(files.map(file => new URL(file, self.location.href).href))

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(store => store.addAll(files)).then(() => self.skipWaiting()))
})
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith('newtab-original-shell-') && name !== CACHE) await caches.delete(name)
    }
    await self.clients.claim()
  })())
})
self.addEventListener('fetch', event => {
  const { request } = event
  if (request.method !== 'GET' || !urls.has(request.url)) return
  event.respondWith(fetch(request, { cache: 'no-cache' }).catch(async () =>
    (await caches.open(CACHE)).match(request)))
})
