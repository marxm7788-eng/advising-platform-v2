/* Service worker — PWA app-shell cache (same-origin static files only). */
/* Round 8: cache v2 — the bundled Supabase SDK + DB layer are now core shell files. */
/* Round 9: cache v3 — 64-advising-ext.js holds the staff inbox + dean dashboard
   renderers; it was missing from CORE, so returning browsers kept serving the
   old local-only copy via the cache-first fetch handler. Added here (with
   65-advising-ext2.js) so the new cache version forces a fresh fetch. */
const CACHE = 'fos-v2-shell-v3';
const CORE = [
  './', 'index.html', '62-manifest.webmanifest', 'runtime-config.js',
  'css/17-design-system.css', 'css/18-landing.css', 'css/23-theme.css', 'css/27-hubs.css',
  'js/vendor/26-app.js', 'js/vendor/33-portal-shell.js', 'js/vendor/66-hub-ia.js',
  'js/vendor/54-supabase.min.js', 'js/vendor/28-db.js', 'js/vendor/37-supabase-config.js', 'js/vendor/63-student-services.js',
  'js/vendor/64-advising-ext.js', 'js/vendor/65-advising-ext2.js',
  'assets/11-icon-192.png', 'assets/12-icon-512.png',
  'assets/8-faculty-logo.png', 'assets/13-university-logo.png'
];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).catch(() => {}));
  self.skipWaiting();
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return;
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).then(r => {
      const copy = r.clone();
      caches.open(CACHE).then(c => c.put('./index.html', copy)).catch(() => {});
      return r;
    }).catch(() => caches.match('./index.html')));
    return;
  }
  e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(r => {
    if (r && r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)).catch(() => {}); }
    return r;
  }).catch(() => hit)));
});
