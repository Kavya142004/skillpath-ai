// The service worker makes the app installable and lets it open on a bad connection.
// Answers of the API are never saved here, because they can hold personal data.
const CACHE = 'app-v1'

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.add('/')))
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
})

async function openPage(request) {
  const cache = await caches.open(CACHE)
  try {
    const page = await fetch(request)
    if (page.ok) cache.put('/', page.clone()) // every address is the same single page
    return page
  } catch {
    return cache.match('/')
  }
}

async function openFile(request) {
  const cache = await caches.open(CACHE)
  const saved = await cache.match(request)
  if (saved) return saved // the names have a hash, so a new version has a new name
  const file = await fetch(request)
  if (file.ok) cache.put(request, file.clone())
  return file
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return
  if (request.mode === 'navigate' && !url.pathname.startsWith('/api')) {
    event.respondWith(openPage(request))
  } else if (url.pathname.startsWith('/assets/')) {
    event.respondWith(openFile(request))
  }
})
