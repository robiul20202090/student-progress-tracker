/**
 * Platform & Storage Adapter
 * Abstracts browser PWA, Android Capacitor APK, and future Windows/macOS desktop wrappers
 * behind a single capability and persistence boundary.
 */

const MEMORY_FALLBACK = new Map();

/**
 * Detect the active host runtime without throwing in headless or restricted contexts.
 * @returns {'capacitor-android'|'capacitor-ios'|'tauri-desktop'|'electron-desktop'|'web-pwa'}
 */
export function detectPlatform() {
  try {
    const cap = globalThis.Capacitor;
    if (cap?.isNativePlatform?.()) {
      const p = String(cap.getPlatform?.() || '').toLowerCase();
      if (p === 'android') return 'capacitor-android';
      if (p === 'ios') return 'capacitor-ios';
    }
    if (globalThis.__TAURI_INTERNALS__ || globalThis.__TAURI__) return 'tauri-desktop';
    if (globalThis.SPTDesktop || /\bElectron\b/i.test(globalThis.navigator?.userAgent || '')) return 'electron-desktop';
  } catch { /* fallback to web */ }
  return 'web-pwa';
}

/**
 * Capability flags used by UI, auth, print, and export modules.
 * Future Android (Capacitor) and Desktop (Tauri/Electron) shells only plug drivers in here.
 */
export function getCapabilities() {
  const platform = detectPlatform();
  const isNativeApp = platform !== 'web-pwa';
  const hasIDB = typeof globalThis.indexedDB !== 'undefined';
  return {
    platform,
    isNativeApp,
    isAndroid: platform === 'capacitor-android',
    isDesktopWrapper: platform === 'tauri-desktop' || platform === 'electron-desktop',
    supportsPopupAuth: !isNativeApp,
    storageBackend: hasIDB ? 'indexeddb' : 'localstorage',
    supportsPrint: typeof globalThis.print === 'function',
    futureDrivers: ['capacitor-sqlite', 'tauri-sqlite', 'electron-sqlite']
  };
}

/**
 * Safe key-value access over localStorage with in-memory fallback.
 */
export const kvStore = {
  get(key, fallback = null) {
    try {
      const raw = globalThis.localStorage?.getItem(key);
      if (raw === null || raw === undefined) return MEMORY_FALLBACK.has(key) ? MEMORY_FALLBACK.get(key) : fallback;
      return raw;
    } catch {
      return MEMORY_FALLBACK.has(key) ? MEMORY_FALLBACK.get(key) : fallback;
    }
  },
  set(key, value) {
    const text = typeof value === 'string' ? value : JSON.stringify(value);
    MEMORY_FALLBACK.set(key, text);
    try {
      globalThis.localStorage?.setItem(key, text);
      return true;
    } catch {
      return false;
    }
  },
  remove(key) {
    MEMORY_FALLBACK.delete(key);
    try {
      globalThis.localStorage?.removeItem(key);
    } catch { /* ignore */ }
  }
};

/**
 * Open or upgrade an IndexedDB database with Promise ergonomics.
 * Returns null cleanly if IndexedDB is unavailable or blocked.
 */
export function openIndexedDB(dbName, version, onUpgrade) {
  if (typeof globalThis.indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise(resolve => {
    try {
      const req = globalThis.indexedDB.open(dbName, version);
      req.onupgradeneeded = event => {
        try {
          if (typeof onUpgrade === 'function') onUpgrade(req.result, event.oldVersion);
        } catch (err) {
          console.warn('IndexedDB upgrade warning:', err);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => {
        console.warn('IndexedDB open failed, falling back to localStorage/memory:', req.error);
        resolve(null);
      };
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

/**
 * Cross-platform file download / export helper.
 * Future Android Capacitor / Desktop wrappers can intercept via globalThis.SPTNativeExport.
 */
export async function saveExportFile(filename, content, mimeType = 'application/json') {
  const text = typeof content === 'string' ? content : JSON.stringify(content, null, 2);
  if (typeof globalThis.SPTNativeExport === 'function') {
    return globalThis.SPTNativeExport({ filename, content: text, mimeType });
  }
  const blob = new Blob([text], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1200);
  return { ok: true, filename };
}

