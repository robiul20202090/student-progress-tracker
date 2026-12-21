/**
 * Native Capacitor Android Bridge:
 * - Zero overhead when running on web / localhost / GitHub Pages.
 * - Wires native File Export + Share Sheet, System Print, StatusBar palette sync,
 *   Hardware Back Button navigation, and native Google Sign-In adapter.
 */
import { getCapabilities } from './platform-adapter.js';
import { getPalette, getThemeMode } from './theme-controller.js';

function plugins() {
  return globalThis.Capacitor?.Plugins || {};
}

function syncStatusBar() {
  const { StatusBar } = plugins();
  if (!StatusBar) return;
  try {
    const pal = getPalette();
    const mode = getThemeMode();
    const dark = mode === 'dark' || (mode === 'auto' && globalThis.matchMedia?.('(prefers-color-scheme: dark)')?.matches);
    const bg = pal === 'cool-indigo'
      ? (dark ? '#0f1629' : '#f8faff')
      : (dark ? '#0e1a18' : '#fffdf7');
    StatusBar.setBackgroundColor?.({ color: bg }).catch?.(() => {});
    StatusBar.setStyle?.({ style: dark ? 'DARK' : 'LIGHT' }).catch?.(() => {});
  } catch { /* ignore status bar error */ }
}

function initExportBridge() {
  const { Filesystem, Share } = plugins();
  if (!Filesystem || !Share) return;
  globalThis.SPTNativeExport = async ({ filename, content }) => {
    const safeName = String(filename || 'export.txt').replace(/[^a-zA-Z0-9._-]+/g, '_');
    try {
      await Filesystem.writeFile({
        path: safeName,
        data: String(content ?? ''),
        directory: 'CACHE',
        encoding: 'utf8',
        recursive: true
      });
      const uriRes = await Filesystem.getUri({ path: safeName, directory: 'CACHE' });
      await Share.share({
        title: safeName,
        url: uriRes.uri,
        dialogTitle: 'ফাইল শেয়ার বা সংরক্ষণ করুন'
      });
      return { ok: true, filename: safeName };
    } catch (err) {
      if (String(err?.message || '').toLowerCase().includes('cancel')) {
        return { ok: false, cancelled: true };
      }
      console.error('Native share/export failed', err);
      return { ok: false, error: String(err?.message || err) };
    }
  };
}

function initPrintBridge() {
  if (typeof globalThis.SPTAndroidBridge?.printPage === 'function') {
    globalThis.print = () => {
      try {
        globalThis.SPTAndroidBridge.printPage(document.title || 'Student Progress');
      } catch (err) {
        console.warn('Native print failed', err);
      }
    };
  }
}

function isAuthCancellation(err) {
  const text = String(err?.message || err?.code || err || '').toLowerCase();
  return text.includes('cancel') || text.includes('dismissed') || text.includes('16:');
}

function initGoogleAuthBridge() {
  const { FirebaseAuthentication } = plugins();
  if (!FirebaseAuthentication?.signInWithGoogle) return;
  globalThis.SPTNativeGoogleAuth = async () => {
    let result;
    try {
      result = await FirebaseAuthentication.signInWithGoogle();
    } catch (err) {
      if (isAuthCancellation(err)) throw err;
      result = await FirebaseAuthentication.signInWithGoogle({ useCredentialManager: false });
    }
    return {
      idToken: result?.credential?.idToken || '',
      accessToken: result?.credential?.accessToken || '',
      user: result?.user || null
    };
  };
  globalThis.SPTNativeGoogleSignOut = async () => {
    if (typeof FirebaseAuthentication.signOut === 'function') {
      await FirebaseAuthentication.signOut();
    }
  };
  try {
    const nativeKey = String(globalThis.SPTAndroidBridge?.getGoogleApiKey?.() || '').trim();
    if (nativeKey) globalThis.SPTNativeFirebaseApiKey = nativeKey;
  } catch { /* ignore bridge lookup failure */ }
}

function initNotificationAndWidgetBridge() {
  const bridge = globalThis.SPTAndroidBridge;
  if (!bridge) return;

  globalThis.SPTNativeNotify = ({ channel = 'guardian_alerts', id = 1001, title = '', body = '', action = 'guardian' } = {}) => {
    try {
      bridge.notify?.(String(channel), Number(id) || 1001, String(title || ''), String(body || ''), String(action || ''));
    } catch { /* ignore notification bridge failure */ }
  };

  globalThis.SPTNativeSyncGuardianState = payload => {
    try {
      bridge.syncGuardianBridgeState?.(JSON.stringify(payload || {}));
    } catch { /* ignore widget state sync failure */ }
  };

  globalThis.SPTNativeRequestNotifyPermission = () => {
    try {
      bridge.requestNotificationPermission?.();
    } catch { /* ignore permission prompt error */ }
  };

  globalThis.SPTNativePinWidget = async () => {
    try {
      return Boolean(bridge.requestPinWidget?.());
    } catch {
      return false;
    }
  };

  const dispatchLaunchAction = () => {
    try {
      const action = String(bridge.consumePendingLaunchAction?.() || '').trim();
      if (!action) return;
      const run = () => {
        if (action === 'guardian') {
          if (globalThis.SPTOnline?.openGuardianEntryHub) {
            globalThis.SPTOnline.openGuardianEntryHub();
            return true;
          }
          return false;
        }
        if (action === 'update') {
          if (globalThis.SPTAppSupport?.checkForAppUpdate) {
            globalThis.SPTAppSupport.checkForAppUpdate({ manual: true });
            return true;
          }
          return false;
        }
        return true;
      };
      if (!run()) {
        let tries = 0;
        const t = setInterval(() => {
          tries++;
          if (run() || tries >= 25) clearInterval(t);
        }, 180);
      }
    } catch { /* ignore launch action error */ }
  };

  globalThis.addEventListener('spt-native-action', dispatchLaunchAction);
  setTimeout(dispatchLaunchAction, 750);
}

function initBackButton() {
  const { App } = plugins();
  if (!App?.addListener) return;
  let lastBackAt = 0;
  App.addListener('backButton', ({ canGoBack }) => {
    const pickerModal = document.querySelector('[data-spt-curriculum-modal]');
    if (pickerModal) {
      pickerModal.querySelector('.spt-curriculum-close')?.click();
      return;
    }
    const openDialog = document.querySelector('dialog[open]');
    if (openDialog) {
      openDialog.close?.();
      return;
    }
    const moreMenu = document.getElementById('headerMoreMenu');
    if (moreMenu && !moreMenu.hidden) {
      moreMenu.hidden = true;
      return;
    }
    const portalBack = document.querySelector('.guardian-portal [data-back-children], .guardian-portal [data-back-hub]');
    if (portalBack) {
      portalBack.click();
      return;
    }
    if (location.pathname.includes('/student-workspace-next/')) {
      const backBtn = document.getElementById('back');
      if (backBtn) { backBtn.click(); return; }
      if (canGoBack) { history.back(); return; }
      location.href = '../index.html';
      return;
    }
    const batchBack = document.querySelector('[data-batch-action="back"]');
    if (batchBack) {
      batchBack.click();
      return;
    }
    const mainEl = document.getElementById('appMain');
    if (mainEl && !mainEl.classList.contains('view-dashboard')) {
      const dashBtn = document.querySelector('[data-view="dashboard"]');
      if (dashBtn) { dashBtn.click(); return; }
    }
    const now = Date.now();
    if (now - lastBackAt < 1800) {
      App.exitApp?.();
    } else {
      lastBackAt = now;
      globalThis.SPTDashboard?.toast?.('অ্যাপ বন্ধ করতে আরেকবার ব্যাক চাপুন।');
    }
  });
}

if (typeof document !== 'undefined') {
  const caps = getCapabilities();
  if (caps.isNativeApp) {
    document.documentElement.setAttribute('data-native-app', 'true');
    syncStatusBar();
    initExportBridge();
    initPrintBridge();
    initGoogleAuthBridge();
    initNotificationAndWidgetBridge();
    initBackButton();
    globalThis.addEventListener('spt-theme-changed', syncStatusBar);
    globalThis.Capacitor?.Plugins?.SplashScreen?.hide?.().catch?.(() => {});
  }
}

