/**
 * Compact Live Cloud Status Indicator + Conflict-Safe Background Sync for student-workspace-next.
 * Shares exact Firebase session, conflict guards, and Guardian snapshot updates with Dashboard
 * via js/cloud-sync-core.js. Never crashes or blocks local editing when offline.
 */
import {
  CLOUD_KEYS,
  FIREBASE_CONFIG,
  FIREBASE_SDK_URLS,
  applyCloudPayloadToStorage,
  buildFullPayloadFromStorage,
  cloudIconSvgMarkup,
  cloudStatusCopy,
  fingerprint,
  hasTeacherData,
  inferOfflineCloudKind,
  pushWithConflictGuard,
  readCloudMetaCache,
  safeHtml,
  saveCloudMetaCache
} from '../../js/cloud-sync-core.js?v=v1.4.2-phase1';
import { getLang } from './i18n.js?v=stage2-3';

let sdk = null;
let sdkLoading = null;
let authResolvedOnce = false;
let resolveFirstAuth = null;
const firstAuthPromise = new Promise(r => { resolveFirstAuth = r; });

let currentUser = null;
let currentKind = inferOfflineCloudKind();
let currentErr = readCloudMetaCache().errorCode || '';
let pushTimer = null;
let syncInFlight = null;
let listenersBound = false;

async function ensureSdk() {
  if (sdk) return sdk;
  if (!sdkLoading) {
    sdkLoading = (async () => {
      try {
        const [appMod, authMod, dbMod] = await Promise.all([
          import(FIREBASE_SDK_URLS.app),
          import(FIREBASE_SDK_URLS.auth),
          import(FIREBASE_SDK_URLS.firestore)
        ]);
        const app = appMod.getApps?.().length ? appMod.getApps()[0] : appMod.initializeApp(FIREBASE_CONFIG);
        const auth = authMod.getAuth(app);
        const db = dbMod.getFirestore(app);
        sdk = { auth, db, fbAuth: authMod, fbDb: dbMod };
        authMod.onAuthStateChanged(auth, next => {
          currentUser = next;
          if (!authResolvedOnce) {
            authResolvedOnce = true;
            resolveFirstAuth?.(next);
          }
          if (!next) {
            currentKind = 'offline';
            currentErr = '';
            saveCloudMetaCache({ signedIn: false, email: '', uid: '', kind: 'offline' });
          } else {
            currentErr = '';
            const dirty = localStorage.getItem(CLOUD_KEYS.syncDirty) === '1';
            currentKind = !navigator.onLine ? 'err' : (dirty ? 'wait' : 'ok');
            saveCloudMetaCache({ signedIn: true, email: next.email || '', uid: next.uid || '', kind: currentKind });
            if (navigator.onLine) queuePush(500);
          }
          renderBadge();
        });
        return sdk;
      } catch {
        sdkLoading = null;
        if (!authResolvedOnce) {
          authResolvedOnce = true;
          resolveFirstAuth?.(null);
        }
        return null;
      }
    })();
  }
  return sdkLoading;
}

async function syncWorkspaceSnapshot({ interactive = false } = {}) {
  if (syncInFlight) return syncInFlight;
  syncInFlight = (async () => {
    const cached = readCloudMetaCache();
    if (!navigator.onLine) {
      if (currentUser || cached.signedIn) {
        currentKind = 'err';
        currentErr = 'unavailable';
        saveCloudMetaCache({ signedIn: true, email: currentUser?.email || cached.email, uid: currentUser?.uid || cached.uid, kind: 'err', errorCode: 'unavailable' });
        renderBadge();
      }
      return false;
    }

    const active = await ensureSdk();
    if (!active) {
      if (currentUser || cached.signedIn) {
        currentKind = 'err';
        currentErr = 'unavailable';
        saveCloudMetaCache({ signedIn: true, email: currentUser?.email || cached.email, uid: currentUser?.uid || cached.uid, kind: 'err', errorCode: 'unavailable' });
      }
      renderBadge();
      return false;
    }

    await firstAuthPromise;
    if (!currentUser) {
      renderBadge();
      return false;
    }

    const payload = buildFullPayloadFromStorage();
    if (!payload) {
      // e.g. compare.html demo mode without dashboard record in localStorage
      currentKind = 'ok';
      currentErr = '';
      renderBadge();
      return false;
    }

    currentKind = 'wait';
    currentErr = '';
    renderBadge();

    try {
      const res = await pushWithConflictGuard({ sdk: active, uid: currentUser.uid, payload });
      if (res.ok) {
        currentKind = 'ok';
        currentErr = '';
        saveCloudMetaCache({ signedIn: true, email: currentUser.email || '', uid: currentUser.uid || '', kind: 'ok' });
        renderBadge();
        return true;
      }
      if (res.reason === 'conflict') {
        const localEmpty = !hasTeacherData(payload);
        if (localEmpty && res.remote && hasTeacherData(res.remote)) {
          applyCloudPayloadToStorage(res.remote);
          currentKind = 'ok';
          currentErr = '';
          saveCloudMetaCache({ signedIn: true, email: currentUser.email || '', uid: currentUser.uid || '', kind: 'ok' });
          renderBadge();
          location.reload();
          return true;
        }
        currentKind = 'err';
        currentErr = 'conflict';
        saveCloudMetaCache({ signedIn: true, email: currentUser.email || '', uid: currentUser.uid || '', kind: 'err', errorCode: 'conflict' });
        renderBadge();
        if (interactive) {
          const en = getLang() === 'en';
          if (confirm(en
            ? 'Cloud and this device have different edits. Open the Dashboard to review backups and sync safely?'
            : 'ক্লাউড ও এই ডিভাইসে আলাদা পরিবর্তন আছে। নিরাপদে সিঙ্ক ও ব্যাকআপ দেখতে ড্যাশবোর্ডে যাবেন?')) {
            location.href = '../index.html';
          }
        }
        return false;
      }
      return false;
    } catch (err) {
      currentKind = 'err';
      if (err?.chunkRulesNeeded) {
        currentErr = 'chunk-rules-required';
      } else {
        const rawCode = String(err?.code || '');
        currentErr = (rawCode === 'payload-too-large' || rawCode === 'incomplete-chunks')
          ? rawCode
          : (rawCode.replace(/^firestore\//, '') || 'sync-failed');
      }
      saveCloudMetaCache({ signedIn: true, email: currentUser.email || '', uid: currentUser.uid || '', kind: 'err', errorCode: currentErr });
      renderBadge();
      return false;
    }
  })().finally(() => { syncInFlight = null; });
  return syncInFlight;
}

function queuePush(delay = 1400) {
  try { localStorage.setItem(CLOUD_KEYS.syncDirty, '1'); } catch { /* ignore */ }
  const cached = readCloudMetaCache();
  if (!currentUser && !cached.signedIn) return;
  if (!navigator.onLine) {
    currentKind = 'err';
    currentErr = 'unavailable';
    saveCloudMetaCache({ signedIn: true, email: currentUser?.email || cached.email, uid: currentUser?.uid || cached.uid, kind: 'err', errorCode: 'unavailable' });
    renderBadge();
    return;
  }
  if (!buildFullPayloadFromStorage()) return;
  currentKind = 'wait';
  currentErr = '';
  renderBadge();
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => { syncWorkspaceSnapshot({ interactive: false }); }, delay);
}

export function renderBadge(mountEl) {
  const mount = mountEl || document.getElementById('wsCloudSlot');
  if (!mount) return;
  const cached = readCloudMetaCache();
  if (!currentUser) {
    currentKind = inferOfflineCloudKind();
    currentErr = cached.errorCode || '';
  } else if (!navigator.onLine) {
    currentKind = 'err';
    currentErr = 'unavailable';
  }
  const signedIn = Boolean(currentUser || cached.signedIn);
  const lang = getLang();
  const email = currentUser?.email || cached.email || '';
  const copy = cloudStatusCopy(currentKind, { signedIn, email, lang, errorCode: currentErr });

  mount.innerHTML = `<button type="button" class="ws-cloud-btn cloud-status-${currentKind}" title="${safeHtml(`${copy.title}${copy.detail ? ' · ' + copy.detail : ''}`)}" aria-label="${safeHtml(`${copy.title}. ${copy.detail}`)}">${cloudIconSvgMarkup(currentKind)}<span class="ws-cloud-text">${safeHtml(copy.title)}</span></button>`;
  mount.querySelector('button').onclick = async () => {
    const en = getLang() === 'en';
    if (!navigator.onLine) {
      currentKind = signedIn ? 'err' : 'offline';
      currentErr = signedIn ? 'unavailable' : '';
      renderBadge();
      alert(en ? 'No internet connection. Your changes are saved locally and will sync when back online.' : 'ইন্টারনেট সংযোগ নেই। আপনার তথ্য নিরাপদে স্থানীয়ভাবে সংরক্ষিত হয়েছে; অনলাইন হলে সিঙ্ক হবে।');
      return;
    }
    const loaded = await ensureSdk();
    if (!loaded) {
      currentKind = signedIn ? 'err' : 'offline';
      currentErr = signedIn ? 'unavailable' : '';
      renderBadge();
      alert(en ? 'Could not reach cloud service right now. Local edits remain safe.' : 'ক্লাউড সংযোগ এখন পাওয়া যায়নি। স্থানীয় তথ্য নিরাপদ আছে।');
      return;
    }
    await firstAuthPromise;
    if (!currentUser) {
      try {
        await loaded.fbAuth.signInWithPopup(loaded.auth, new loaded.fbAuth.GoogleAuthProvider());
      } catch (_) {}
      return;
    }
    await syncWorkspaceSnapshot({ interactive: true });
  };
}

export function mountWorkspaceCloudBadge(mountEl) {
  if (!listenersBound) {
    listenersBound = true;
    window.addEventListener('spt-workspace-saved', () => queuePush(1400));
    window.addEventListener('online', () => {
      if (currentUser || readCloudMetaCache().signedIn) {
        ensureSdk().then(() => syncWorkspaceSnapshot({ interactive: false }));
      } else {
        renderBadge();
      }
    });
    window.addEventListener('offline', () => {
      if (currentUser || readCloudMetaCache().signedIn) {
        currentKind = 'err';
        currentErr = 'unavailable';
      }
      renderBadge();
    });
  }
  renderBadge(mountEl);
  if (navigator.onLine) ensureSdk();
}
