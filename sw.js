const version = '15.1'
const prefix = 'clair-' + self.registration.scope + '-',
  cacheName = prefix + 'v' + version
const files = [
  './',
  './index.html',
  './budget.enc',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './src/core/format.js',
  './src/core/state.js',
  './src/core/storage.js',
  './src/core/transactions.js',
  './src/domain/budget.js',
  './src/domain/categories.js',
  './src/domain/documents.js',
  './src/domain/loans.js',
  './src/domain/projects.js',
  './src/domain/receipts.js',
  './src/domain/scenarios.js',
  './src/domain/validation.js',
  './src/features/cards.css',
  './src/features/cards.js',
  './src/features/documents.css',
  './src/features/documents.js',
  './src/features/groceries.css',
  './src/features/groceries.js',
  './src/features/insights.js',
  './src/features/journal.js',
  './src/features/loans.js',
  './src/features/overview.js',
  './src/features/projects.js',
  './src/features/readers.js',
  './src/features/settings.js',
  './src/features/sharing.js',
  './src/features/simulations.js',
  './src/features/tables.css',
  './src/features/tables.js',
  './src/main.js',
  './src/pwa/refresh.css',
  './src/pwa/refresh.js',
  './src/ui/base.css',
  './src/ui/changes.js',
  './src/ui/components.js',
  './src/ui/icons.js',
  './src/ui/navigation.js',
  './src/ui/shell.js',
]
self.addEventListener('install', (event) =>
  event.waitUntil(
    caches
      .open(cacheName)
      .then((cache) =>
        cache.addAll(
          files.map((path) => {
            const url = new URL(path, self.registration.scope)
            url.searchParams.set('mapVersion', version)
            return new Request(url, { cache: 'reload' })
          }),
        ),
      )
      .then(() => self.skipWaiting()),
  ),
)
self.addEventListener('activate', (event) =>
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k.startsWith(prefix) && k !== cacheName).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  ),
)
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET' || !event.request.url.startsWith(self.registration.scope)) return
  if (event.request.url.startsWith(self.registration.scope + 'lecture/')) {
    event.respondWith(
      caches.open(cacheName).then(async (cache) => {
        const hit = await cache.match(event.request)
        if (hit) return hit
        const response = await fetch(event.request)
        if (response.ok && response.status === 200)
          try {
            await cache.put(event.request, response.clone())
          } catch {}
        return response
      }),
    )
    return
  }
  event.respondWith(
    caches
      .open(cacheName)
      .then(
        async (cache) => (await cache.match(event.request, { ignoreSearch: true })) || fetch(event.request),
      ),
  )
})
