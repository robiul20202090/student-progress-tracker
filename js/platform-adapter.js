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

export function isQuotaExceededError(err) {
  if (!err) return false;
  if (err.name === 'QuotaExceededError' || err.name === 'NS_ERROR_DOM_QUOTA_REACHED') return true;
  if (err.code === 22 || err.code === 1014) return true;
  return /quota|storage.*full|exceeded/i.test(String(err.message || err));
}

export function safeLocalStorageSet(key, value, { evictKeys = ['spt-sync-safety-backup-v1'] } = {}) {
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  MEMORY_FALLBACK.set(key, text);
  if (typeof globalThis.localStorage === 'undefined') {
    return { ok: false, recovered: false, quotaExceeded: false, error: 'localStorage unavailable' };
  }
  try {
    globalThis.localStorage.setItem(key, text);
    return { ok: true, recovered: false, quotaExceeded: false, error: null };
  } catch (firstErr) {
    const quota = isQuotaExceededError(firstErr);
    if (quota && Array.isArray(evictKeys) && evictKeys.length) {
      let freed = false;
      for (const evictKey of evictKeys) {
        if (!evictKey || evictKey === key) continue;
        try {
          if (globalThis.localStorage.getItem(evictKey) !== null) {
            globalThis.localStorage.removeItem(evictKey);
            freed = true;
          }
        } catch { /* ignore eviction errors */ }
      }
      if (freed) {
        try {
          globalThis.localStorage.setItem(key, text);
          return { ok: true, recovered: true, quotaExceeded: false, error: null };
        } catch (retryErr) {
          return {
            ok: false,
            recovered: false,
            quotaExceeded: isQuotaExceededError(retryErr),
            error: String(retryErr?.message || retryErr)
          };
        }
      }
    }
    return {
      ok: false,
      recovered: false,
      quotaExceeded: quota,
      error: String(firstErr?.message || firstErr)
    };
  }
}

export function measureLocalStorageUsage() {
  const quotaApproxKB = 5120;
  const breakdownBytes = { dashboard: 0, workspaces: 0, routines: 0, guardian: 0, cache: 0, other: 0 };
  let totalBytes = 0;
  let keyCount = 0;
  let hasLegacySafetyCache = false;
  try {
    const ls = globalThis.localStorage;
    if (ls) {
      keyCount = ls.length;
      for (let i = 0; i < ls.length; i++) {
        const k = ls.key(i);
        if (!k) continue;
        const v = ls.getItem(k) || '';
        const bytes = (k.length + v.length) * 2;
        totalBytes += bytes;
        if (k === 'spt-sync-safety-backup-v1') hasLegacySafetyCache = true;
        if (k === 'spt-dashboard-v5-data' || k.startsWith('spt-merge-demo-data')) breakdownBytes.dashboard += bytes;
        else if (k.startsWith('scholastic-ledger.workspace')) breakdownBytes.workspaces += bytes;
        else if (k.startsWith('scholastic-ledger.teacher-routines') || k.startsWith('scholastic-ledger.relational-db')) breakdownBytes.routines += bytes;
        else if (k.startsWith('spt-guardian-cache') || k.startsWith('spt-guardian-offline-reports')) breakdownBytes.cache += bytes;
        else if (k.startsWith('spt-guardian')) breakdownBytes.guardian += bytes;
        else if (k === 'spt-sync-safety-backup-v1') breakdownBytes.cache += bytes;
        else breakdownBytes.other += bytes;
      }
    }
  } catch { /* ignore inspection failure */ }
  const totalKB = Math.round(totalBytes / 1024);
  const pct = Math.min(100, Math.round((totalKB / quotaApproxKB) * 100));
  const breakdownKB = Object.fromEntries(
    Object.entries(breakdownBytes).map(([k, b]) => [k, Math.round(b / 1024)])
  );
  return { totalBytes, totalKB, quotaApproxKB, pct, breakdownKB, hasLegacySafetyCache, keyCount };
}

const SAFETY_DB_NAME = 'spt_safety_store_v1';
const SAFETY_STORE_NAME = 'kv';

function openSafetyStore() {
  return openIndexedDB(SAFETY_DB_NAME, 1, db => {
    if (!db.objectStoreNames.contains(SAFETY_STORE_NAME)) {
      db.createObjectStore(SAFETY_STORE_NAME, { keyPath: 'key' });
    }
  });
}

export async function saveIdbRecord(recordKey, value) {
  const db = await openSafetyStore();
  if (!db) return false;
  return new Promise(resolve => {
    try {
      const tx = db.transaction(SAFETY_STORE_NAME, 'readwrite');
      tx.objectStore(SAFETY_STORE_NAME).put({ key: String(recordKey), savedAt: Date.now(), value });
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function loadIdbRecord(recordKey) {
  const db = await openSafetyStore();
  if (!db) return null;
  return new Promise(resolve => {
    try {
      const tx = db.transaction(SAFETY_STORE_NAME, 'readonly');
      const req = tx.objectStore(SAFETY_STORE_NAME).get(String(recordKey));
      req.onsuccess = () => resolve(req.result?.value ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function removeIdbRecord(recordKey) {
  const db = await openSafetyStore();
  if (!db) return false;
  return new Promise(resolve => {
    try {
      const tx = db.transaction(SAFETY_STORE_NAME, 'readwrite');
      tx.objectStore(SAFETY_STORE_NAME).delete(String(recordKey));
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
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

