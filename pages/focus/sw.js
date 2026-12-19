const scope = self.registration.scope;
const prefix = 'stilltime:' + scope + ':';
const cacheName = prefix + 'blog-1';
const files = [
  'blog.css', 'blog.js', 'assets/night-window.svg', 'cool-vibes.mp3', 'assets/green-valley.webp', 'assets/palm-dusk.webp', 'assets/golden-larches.webp', 'assets/misty-forest.webp',
  'music.js', 'playlist.js', 'week.js', 'board.js', 'gallery.js', 'extras.css',
  ...['inter','eb-garamond','cormorant-garamond','space-grotesk','jetbrains-mono'].map(name=>'fonts/'+name+'.woff2'),
  'index.html', 'app.js', 'timer.js', 'photos.js', 'style.css', 'manifest.webmanifest',
  'assets/icon.png', 'assets/icon-512.png',
].map(file => new URL(file, scope).href);
const shell = new URL('index.html', scope).href;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll(files.map(url => new Request(url, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith(prefix) && name !== cacheName) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  url.search = '';
  const key = url.href === scope ? shell : url.href;
  if (!files.includes(key)) return;
  if (request.headers.has('Range') && key.endsWith('/cool-vibes.mp3')) {
    event.respondWith((async () => {
      const cached = await (await caches.open(cacheName)).match(key);
      return cached || fetch(request);
    })());
    return;
  }
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    try {
      const response = await fetch(request);
      if (response.ok) {
        try { await cache.put(key, response.clone()); } catch { /* storage may be full */ }
      }
      return response;
    } catch (error) {
      const offline = await cache.match(key);
      if (offline) return offline;
      throw error;
    }
  })());
});
