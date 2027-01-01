const CACHE_NAME = 'student-progress-offline-v81-v1.4.5';
const ROOT = './';
const APP_SHELL = [
  ROOT, './index.html', './data-explorer.html', './privacy.html', './manifest.json?v=mobile-final-2', './pwa-icon-192-v2.png', './pwa-icon-512-v2.png', './pwa-icon-maskable-512-v2.png',
  './styles/approved.css', './student-workspace-next/styles/curriculum-picker.css?v=stage2-2', './styles/phone-fixes.css?v=v34-3', './styles/app-guide.css?v=v1', './styles/app-modern.css?v=v43-batch-overhaul', './styles/batch-workspace.css?v=batch-production-16', './styles/batch-correction.css?v=9', './styles/avatar-correction.css?v=2', './styles/form-correction.css?v=1', './styles/online-guardian.css?v=v38-cal-settings', './styles/guardian-donut-fix.css?v=guardian-production-1', './styles/mobile-corrections.css?v=1', './styles/contact-footer.css?v=mobile-final-2', './styles/mobile-header-correction.css?v=v1.4.2-phase1', './styles/motion-pack.css?v=v1.4.3',
  './scripts/entry-pwa.js?v=v38-cal-settings', './scripts/dashboard-v5.js?v=v1.4.2-phase2', './scripts/backup-wire.js?v=5.1.0', './scripts/modal-close-fix.js?v=1', './scripts/batch-workspace.js?v=v1.4.2-phase2', './scripts/locale.js?v=v41-guide', './scripts/online-firebase.js?v=v1.4.2-phase2', './assets/avatars/catalog.js?v=avatar-catalog-3',
  './js/platform-adapter.js', './js/crash-guard.js', './js/theme-controller.js', './js/motion-utils.js?v=v1.4.2-phase2', './js/native-bridge.js', './js/app-support.js', './js/app-settings.js', './js/quick-remarks.js', './js/grading-config.js', './js/teacher-prefs.js', './js/summary-exporter.js', './js/app-guide.js?v=v1.4.2-phase2', './js/calendar-utils.js', './js/batch-utils.js', './js/curriculum-db.js', './js/guardian-report-html.js', './js/cloud-sync-core.js?v=v1.4.2-phase1', './js/data-explorer-page.js', './js/privacy-page.js', './data/curriculum/index.json',
  './assets/fonts/fonts.css',
  './student-workspace-next/index.html', './student-workspace-next/styles/tokens.css', './student-workspace-next/styles/tokens.css?v=stage2-3', './student-workspace-next/styles/shell.css?v=v1.4.3', './student-workspace-next/styles/weekly-report.css?v=v1.4.3', './student-workspace-next/styles/curriculum-picker.css?v=stage2-2', './student-workspace-next/styles/workspace-modules.css?v=stage2-4',
  './student-workspace-next/js/constants.js?v=stage1-1', './student-workspace-next/js/i18n.js?v=stage2-3', './student-workspace-next/js/logic.js?v=stage2-3', './student-workspace-next/js/model.js?v=stage2-4', './student-workspace-next/js/migration.js?v=stage2-4', './student-workspace-next/js/storage.js?v=stage2-4', './student-workspace-next/js/checklist-sync.js?v=stage2-4', './student-workspace-next/js/cloud-badge.js?v=v1.4.2-phase1', './student-workspace-next/js/routine-modal.js?v=stage2-4', './student-workspace-next/js/curriculum-picker.js?v=v1.4.2-phase2', './student-workspace-next/js/weekly-report.js?v=v1.4.2-phase2', './student-workspace-next/js/weekly-print.js?v=v1.4.2-phase2', './student-workspace-next/js/checklist-panel.js?v=v1.4.2-phase2',   './student-workspace-next/js/progress-panel.js?v=stage2-4', './student-workspace-next/js/exam-panel.js?v=stage2-4', './student-workspace-next/js/ui.js?v=v1.4.2-phase2', './student-workspace-next/js/main.js?v=v1.4.2-phase2',
  './data/curriculum/ibtedayee/class-1.json', './data/curriculum/ibtedayee/class-2.json', './data/curriculum/ibtedayee/class-3.json', './data/curriculum/ibtedayee/class-4.json', './data/curriculum/ibtedayee/class-5.json',
  './data/curriculum/dakhil/class-6.json', './data/curriculum/dakhil/class-7.json', './data/curriculum/dakhil/class-8.json', './data/curriculum/dakhil/class-9.json', './data/curriculum/dakhil/class-10.json'
].concat(
  Array.from({ length: 10 }, (_, index) => `./data/curriculum/general/class-${index + 1}.json`),
  Array.from({ length: 10 }, (_, index) => `./data/curriculum/english_version/class-${index + 1}.json`),
  Array.from({ length: 29 }, (_, index) => `./assets/fonts/font-${String(index + 1).padStart(2, '0')}.woff2`),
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
    await self.clients.claim();
  }));
});

const NETWORK_TIMEOUT_MS = 1800;

async function fetchWithTimeout(request, timeoutMs = NETWORK_TIMEOUT_MS) {
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    return await fetch(request, controller ? { cache: 'no-store', signal: controller.signal } : { cache: 'no-store' });
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function networkFirstWithFallback(request, fallbackUrl = null, timeoutMs = NETWORK_TIMEOUT_MS) {
  try {
    const response = await fetchWithTimeout(request, timeoutMs);
    if (!response || response.status >= 500) throw new Error('upstream-error');
    if (response.ok) {
      const copy = response.clone();
      caches.open(CACHE_NAME).then(cache => cache.put(request, copy)).catch(() => {});
    }
    return response;
  } catch {
    const exact = await caches.match(request);
    if (exact) return exact;
    const loose = await caches.match(request, { ignoreSearch: true });
    if (loose) return loose;
    if (fallbackUrl && request.mode === 'navigate') {
      const navFallback = await caches.match(fallbackUrl);
      if (navFallback) return navFallback;
    }
    return Response.error();
  }
}

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const requestUrl = new URL(event.request.url);
  if (requestUrl.origin !== self.location.origin) return;
  if (requestUrl.pathname.includes('/student-workspace-next/')) {
    event.respondWith(networkFirstWithFallback(event.request, './student-workspace-next/index.html'));
    return;
  }
  if (
    requestUrl.pathname.endsWith('/scripts/online-firebase.js') ||
    requestUrl.pathname.endsWith('/scripts/entry-pwa.js') ||
    requestUrl.pathname.endsWith('/scripts/dashboard-v5.js') ||
    requestUrl.pathname.endsWith('/scripts/batch-workspace.js') ||
    requestUrl.pathname.endsWith('/js/batch-utils.js') ||
    requestUrl.pathname.endsWith('/js/guardian-report-html.js') ||
    requestUrl.pathname.endsWith('/js/cloud-sync-core.js') ||
    requestUrl.pathname.endsWith('/js/theme-controller.js') ||
    requestUrl.pathname.endsWith('/js/app-settings.js') ||
    requestUrl.pathname.endsWith('/js/app-guide.js') ||
    requestUrl.pathname.endsWith('/js/native-bridge.js') ||
    requestUrl.pathname.endsWith('/js/app-support.js') ||
    requestUrl.pathname.endsWith('/js/motion-utils.js') ||
    requestUrl.pathname.includes('/data/curriculum/')
  ) {
    event.respondWith(networkFirstWithFallback(event.request));
    return;
  }
  event.respondWith(caches.match(event.request).then(cached => cached || fetch(event.request).then(response => {
    const copy = response.clone();
    caches.open(CACHE_NAME).then(cache => cache.put(event.request, copy));
    return response;
  }).catch(() => event.request.mode === 'navigate' ? caches.match('./index.html') : caches.match(event.request))));
});
