const CACHE_NAME = 'student-progress-offline-v33-release3-data-safety';
const ROOT = './';
const APP_SHELL = [
  ROOT, './index.html', './manifest.json?v=mobile-final-2', './brand-logo.png', './pwa-icon-192-v2.png', './pwa-icon-512-v2.png', './pwa-icon-maskable-512-v2.png',
  './styles/approved.css', './styles/phone-fixes.css?v=release2-1', './styles/batch-workspace.css?v=batch-production-16', './styles/batch-correction.css?v=8', './styles/avatar-correction.css?v=2', './styles/form-correction.css?v=1', './styles/online-guardian.css?v=guardian-v3', './styles/guardian-donut-fix.css?v=guardian-production-1', './styles/mobile-corrections.css?v=1', './styles/contact-footer.css?v=mobile-final-2', './styles/mobile-header-correction.css?v=cloud-status-icon-1',
  './scripts/entry-pwa.js?v=guardian-invite-fix-1', './scripts/dashboard-v5.js?v=release3-data-safety-1', './scripts/backup-wire.js?v=5.1.0', './scripts/modal-close-fix.js?v=1', './scripts/batch-workspace.js?v=fee-redirect-fix-1', './scripts/locale.js?v=locale-production-3', './assets/avatars/catalog.js?v=avatar-catalog-3',
  './student-workspace/index.html', './student-workspace/manifest.json', './student-workspace/brand-logo.png', './student-workspace/icon.svg', './student-workspace/workspace-i18n.js', './student-workspace/assets/index-D2ANdwIU.js', './student-workspace/assets/index-D_Dn3Xft.css'
].concat(
  Array.from({ length: 33 }, (_, index) => `./assets/avatars/male-${String(index + 1).padStart(2, '0')}.webp`),
  Array.from({ length: 31 }, (_, index) => `./assets/avatars/female-${String(index + 1).padStart(2, '0')}.webp`)
);

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => Promise.all(APP_SHELL.map(url => cache.add(new Request(url, { cache: 'reload' }))))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(async keys => {
    const staleCacheNames = keys.filter(key => key !== CACHE_NAME);
    await Promise.all(staleCacheNames.map(key => caches.delete(key)));
    const cache = await caches.open(CACHE_NAME);
    const cachedRequests = await cache.keys();
    await Promise.all(cachedRequests
      .filter(request => new URL(request.url).pathname.endsWith('/scripts/online-firebase.js'))
      .map(request => cache.delete(request)));
    await self.clients.claim();
  }));
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const requestUrl = new URL(event.request.url);
  if (requestUrl.origin !== self.location.origin) return;
  if (requestUrl.pathname.includes('/student-workspace-next/')) {
    event.respondWith(fetch(event.request, { cache: 'no-store' }).catch(() => caches.match(event.request)));
    return;
  }
  if (requestUrl.pathname.endsWith('/scripts/online-firebase.js')) {
    event.respondWith(fetch(event.request, { cache: 'no-store' }));
    return;
  }
  event.respondWith(caches.match(event.request).then(cached => cached || fetch(event.request).then(response => {
    const copy = response.clone();
    caches.open(CACHE_NAME).then(cache => cache.put(event.request, copy));
    return response;
  }).catch(() => event.request.mode === 'navigate' ? caches.match('./index.html') : caches.match(event.request))));
});
