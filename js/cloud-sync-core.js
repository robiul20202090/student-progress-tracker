/**
 * Shared Cloud Sync Core (Firebase config, full backup payload builder/restorer,
 * conflict-safe Firestore push/pull, Guardian snapshot sync, and status icon markup).
 * Works completely offline without static external Firebase imports.
 */
import { buildGuardianSnapshot } from './guardian-report-html.js';
import { CUSTOM_REMARKS_KEY, normalizeRemarksState } from './quick-remarks.js';
import { GRADING_CONFIG_KEY, normalizeGradingConfig } from './grading-config.js';
import { normalizeTeacherPrefs, TEACHER_PREFS_KEY } from './teacher-prefs.js';
import { SUMMARY_PREFS_KEY } from './summary-exporter.js';

export const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyD7Qg8QLnIIhmSAyJUQUkDkgjvVH0nfXbo',
  authDomain: 'educational-progress--v3.firebaseapp.com',
  projectId: 'educational-progress--v3',
  storageBucket: 'educational-progress--v3.firebasestorage.app',
  messagingSenderId: '968211421497',
  appId: '1:968211421497:web:32e1665aeb6c09b09170e8'
};

export const FIREBASE_SDK_URLS = {
  app: 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js',
  auth: 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js',
  firestore: 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js'
};

export const CLOUD_KEYS = {
  accessIndex: 'spt-guardian-access-index-v2',
  portalLocale: 'spt-guardian-locale-v2',
  lastInvite: 'spt-guardian-last-invite-v1',
  syncDirty: 'spt-cloud-local-dirty-v1',
  syncFingerprint: 'spt-cloud-last-fingerprint-v1',
  lastCloudSyncAt: 'spt-cloud-last-synced-at',
  lastCloudMeta: 'spt-cloud-status-meta-v1',
  dashboard: 'spt-dashboard-v5-data',
  relationalDb: 'scholastic-ledger.relational-db.v1',
  relationalForceMirror: 'scholastic-ledger.relational-db.force-mirror',
  workspaceChanged: 'spt-workspace-changed-v1',
  routinesV1: 'scholastic-ledger.teacher-routines.v1',
  routinesV2: 'scholastic-ledger.teacher-routines-next.v2',
  customRemarks: CUSTOM_REMARKS_KEY,
  teacherPrefs: TEACHER_PREFS_KEY,
  gradingRules: GRADING_CONFIG_KEY,
  summaryPrefs: SUMMARY_PREFS_KEY
};

export const workspaceKey = id => `scholastic-ledger.workspace.${id}.v1`;
export const workspaceNextKey = id => `scholastic-ledger.workspace-next.${id}.v2`;

export function safeHtml(value) {
  return String(value ?? '').replace(/[&<>'"]/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    "'": '&#39;',
    '"': '&quot;'
  }[char]));
}

export function safeSameOriginUrl(url) {
  if (!url) return '';
  try {
    const base = typeof location !== 'undefined' ? location.href : 'http://localhost/';
    const u = new URL(url, base);
    return typeof location === 'undefined' || u.origin === location.origin ? u.href : '';
  } catch {
    return '';
  }
}

export function extractRoutines(raw) {
  if (Array.isArray(raw)) return raw;
  if (Array.isArray(raw?.routines)) return raw.routines;
  return null;
}

const IGNORED_FP_KEYS = new Set([
  'exportedAt',
  'changedMarker',
  'lastCloudSyncAt',
  'syncDirty',
  'snoozedUntil'
]);

export function stableData(value) {
  if (Array.isArray(value)) return value.map(stableData);
  if (value && typeof value === 'object') {
    return Object.keys(value).sort().reduce((out, key) => {
      if (IGNORED_FP_KEYS.has(key)) return out;
      const v = value[key];
      if (v === undefined) return out;
      out[key] = stableData(v);
      return out;
    }, {});
  }
  return value;
}

export function normalizePayloadShape(payload) {
  if (!payload || typeof payload !== 'object') return payload;
  return {
    format: payload.format || 'student-progress-full-backup',
    version: payload.version || 2,
    dashboard: payload.dashboard || null,
    workspaces: payload.workspaces || {},
    workspacesNext: payload.workspacesNext || {},
    routines: payload.routines ?? null,
    routinesNext: payload.routinesNext ?? null,
    relationalDB: payload.relationalDB ?? null,
    ...(payload.customRemarks ? { customRemarks: payload.customRemarks } : {}),
    ...(payload.teacherPrefs ? { teacherPrefs: payload.teacherPrefs } : {}),
    ...(payload.gradingRules ? { gradingRules: payload.gradingRules } : {}),
    ...(payload.summaryPrefs ? { summaryPrefs: payload.summaryPrefs } : {})
  };
}

export function fingerprint(value) {
  return JSON.stringify(stableData(normalizePayloadShape(value || {})));
}

export function summarizePayload(payload) {
  const dash = payload?.dashboard || {};
  const students = Array.isArray(dash.students) ? dash.students.length : 0;
  const batches = Array.isArray(dash.batches) ? dash.batches.length : 0;
  const times = [
    dash.updatedAt,
    ...((dash.students || []).map(s => s?.updatedAt)),
    ...Object.values(payload?.workspacesNext || {}).map(w => (w?.updatedAt ? Date.parse(w.updatedAt) : 0)),
    ...Object.values(payload?.workspaces || {}).map(w => (w?.updatedAt ? Number(w.updatedAt) : 0))
  ].map(Number).filter(n => Number.isFinite(n) && n > 0);
  const latestAt = times.length ? Math.max(...times) : 0;
  return { students, batches, latestAt };
}

export function mergeCloudAndLocalPayloads(local, remote) {
  if (!remote || !remote.dashboard) return local;
  if (!local || !local.dashboard) return remote;

  const ts = obj => {
    const raw = obj?.updatedAt || obj?.createdAt || obj?.migration?.at || 0;
    const num = typeof raw === 'number' ? raw : Date.parse(raw);
    return Number.isFinite(num) ? num : 0;
  };
  const mergeByNewerId = (arrA = [], arrB = []) => {
    const map = new Map();
    [...arrA, ...arrB].forEach(item => {
      if (!item?.id) return;
      const prev = map.get(item.id);
      if (!prev || ts(item) >= ts(prev)) map.set(item.id, item);
    });
    return [...map.values()];
  };

  const mergeProfiles = (locP = {}, remP = {}) => {
    const locNamed = Boolean(locP?.name && locP.name !== 'Guest শিক্ষক');
    const remNamed = Boolean(remP?.name && remP.name !== 'Guest শিক্ষক');
    if (!locNamed && remNamed) return { ...locP, ...remP };
    const primary = ts(remP) > ts(locP) && remNamed ? remP : locP;
    const secondary = primary === remP ? locP : remP;
    const pick = k => String(primary?.[k] || secondary?.[k] || '');
    return {
      ...(secondary || {}),
      ...(primary || {}),
      name: (primary?.name && primary.name !== 'Guest শিক্ষক') ? primary.name : (secondary?.name || primary?.name || 'Guest শিক্ষক'),
      coachingName: pick('coachingName'),
      phone: pick('phone'),
      address: pick('address'),
      signatureLabel: pick('signatureLabel'),
      defaultFee: pick('defaultFee'),
      updatedAt: Math.max(ts(locP), ts(remP))
    };
  };

  const mergedDash = {
    ...remote.dashboard,
    ...local.dashboard,
    profile: mergeProfiles(local.dashboard.profile, remote.dashboard.profile),
    students: mergeByNewerId(remote.dashboard.students, local.dashboard.students),
    batches: mergeByNewerId(remote.dashboard.batches, local.dashboard.batches),
    requests: mergeByNewerId(remote.dashboard.requests, local.dashboard.requests),
    trash: mergeByNewerId(remote.dashboard.trash, local.dashboard.trash),
    activities: mergeByNewerId(remote.dashboard.activities, local.dashboard.activities)
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
      .slice(0, 30)
  };

  const mergeWorkspaceMap = (mapA = {}, mapB = {}) => {
    const out = { ...mapA };
    Object.entries(mapB).forEach(([k, v]) => {
      if (!out[k] || ts(v) >= ts(out[k])) out[k] = v;
    });
    return out;
  };

  const r1 = mergeByNewerId(remote.routines || [], local.routines || []);
  const r2Remote = extractRoutines(remote.routinesNext) || [];
  const r2Local = extractRoutines(local.routinesNext) || [];
  const r2Merged = mergeByNewerId(r2Remote, r2Local);

  const crRemote = remote.customRemarks ? normalizeRemarksState(remote.customRemarks) : null;
  const crLocal = local.customRemarks ? normalizeRemarksState(local.customRemarks) : null;
  const pickNewerObj = (a, b, norm) => {
    const na = a ? norm(a) : null, nb = b ? norm(b) : null;
    if (!na) return nb;
    if (!nb) return na;
    return (Number(na.updatedAt) || 0) >= (Number(nb.updatedAt) || 0) ? na : nb;
  };
  const mergedTeacherPrefs = pickNewerObj(remote.teacherPrefs, local.teacherPrefs, normalizeTeacherPrefs);
  const mergedGradingRules = pickNewerObj(remote.gradingRules, local.gradingRules, normalizeGradingConfig);
  const mergedSummaryPrefs = pickNewerObj(remote.summaryPrefs, local.summaryPrefs, x => x);
  let mergedCustomRemarks = null;
  if (crRemote || crLocal) {
    const newerHidden = (crLocal?.updatedAt || 0) >= (crRemote?.updatedAt || 0)
      ? (crLocal?.hiddenDefaults || [])
      : (crRemote?.hiddenDefaults || []);
    mergedCustomRemarks = {
      version: 1,
      hiddenDefaults: [...new Set(newerHidden)],
      custom: mergeByNewerId(crRemote?.custom || [], crLocal?.custom || []).slice(0, 30),
      updatedAt: Math.max(crLocal?.updatedAt || 0, crRemote?.updatedAt || 0)
    };
  }

  return {
    format: 'student-progress-full-backup',
    version: 2,
    exportedAt: new Date().toISOString(),
    dashboard: mergedDash,
    workspaces: mergeWorkspaceMap(remote.workspaces, local.workspaces),
    workspacesNext: mergeWorkspaceMap(remote.workspacesNext, local.workspacesNext),
    routines: r1.length ? r1 : (local.routines ?? remote.routines ?? null),
    routinesNext: r2Merged.length
      ? { ...(remote.routinesNext && typeof remote.routinesNext === 'object' && !Array.isArray(remote.routinesNext) ? remote.routinesNext : {}), schemaVersion: 2, routines: r2Merged }
      : (local.routinesNext ?? remote.routinesNext ?? null),
    changedMarker: local.changedMarker || remote.changedMarker || null,
    relationalDB: local.relationalDB || remote.relationalDB || null,
    ...(mergedCustomRemarks ? { customRemarks: mergedCustomRemarks } : {}),
    ...(mergedTeacherPrefs ? { teacherPrefs: mergedTeacherPrefs } : {}),
    ...(mergedGradingRules ? { gradingRules: mergedGradingRules } : {}),
    ...(mergedSummaryPrefs ? { summaryPrefs: mergedSummaryPrefs } : {})
  };
}

export function hasTeacherData(payload) {
  return Boolean(
    (payload?.dashboard?.students || []).length ||
    (payload?.dashboard?.batches || []).length ||
    (payload?.dashboard?.trash || []).length ||
    Object.keys(payload?.workspaces || {}).length ||
    Object.keys(payload?.workspacesNext || {}).length ||
    (payload?.routines || []).length ||
    (extractRoutines(payload?.routinesNext) || []).length
  );
}

export function buildFullPayloadFromStorage() {
  if (typeof globalThis.window?.SPTDashboard?.fullExport === 'function') {
    return globalThis.window.SPTDashboard.fullExport();
  }
  const readJson = key => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  };
  const dashboard = readJson(CLOUD_KEYS.dashboard);
  if (!dashboard) return null;

  const workspaces = {};
  const workspacesNext = {};
  (dashboard.students || []).forEach(s => {
    if (!s?.id) return;
    const v1 = readJson(workspaceKey(s.id));
    if (v1) workspaces[s.id] = v1;
    const v2 = readJson(workspaceNextKey(s.id));
    if (v2) workspacesNext[s.id] = v2;
  });

  // Only scan keys matching real workspace prefixes (not .bak safety backups)
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i) || '';
      if (k.startsWith('scholastic-ledger.workspace.') && k.endsWith('.v1')) {
        const sid = k.slice('scholastic-ledger.workspace.'.length, -3);
        if (sid && !workspaces[sid]) {
          const v1 = readJson(k);
          if (v1) workspaces[sid] = v1;
        }
      } else if (k.startsWith('scholastic-ledger.workspace-next.') && k.endsWith('.v2')) {
        const sid = k.slice('scholastic-ledger.workspace-next.'.length, -3);
        if (sid && !workspacesNext[sid]) {
          const v2 = readJson(k);
          if (v2) workspacesNext[sid] = v2;
        }
      }
    }
  } catch { /* ignore */ }

  const customRemarks = readJson(CLOUD_KEYS.customRemarks);
  const teacherPrefs = readJson(CLOUD_KEYS.teacherPrefs);
  const gradingRules = readJson(CLOUD_KEYS.gradingRules);
  const summaryPrefs = readJson(CLOUD_KEYS.summaryPrefs);
  return {
    format: 'student-progress-full-backup',
    version: 2,
    exportedAt: new Date().toISOString(),
    dashboard,
    workspaces,
    workspacesNext,
    routines: readJson(CLOUD_KEYS.routinesV1),
    routinesNext: readJson(CLOUD_KEYS.routinesV2),
    changedMarker: readJson(CLOUD_KEYS.workspaceChanged),
    relationalDB: readJson(CLOUD_KEYS.relationalDb),
    ...(customRemarks ? { customRemarks } : {}),
    ...(teacherPrefs ? { teacherPrefs } : {}),
    ...(gradingRules ? { gradingRules } : {}),
    ...(summaryPrefs ? { summaryPrefs } : {})
  };
}

export function applyCloudPayloadToStorage(remote) {
  if (!remote || !remote.dashboard) return { ok: false, failedKeys: [], quotaExceeded: false };

  const failedKeys = [];
  let quotaExceeded = false;
  const safeSet = (k, val) => {
    try {
      localStorage.setItem(k, val);
      return true;
    } catch (err) {
      failedKeys.push(k);
      if (err?.name === 'QuotaExceededError' || /quota/i.test(String(err?.message || ''))) {
        quotaExceeded = true;
      }
      return false;
    }
  };
  const safeRemove = k => {
    try { localStorage.removeItem(k); } catch { /* ignore */ }
  };

  const incomingV1Ids = new Set(Object.keys(remote.workspaces || {}));
  const incomingV2Ids = new Set(Object.keys(remote.workspacesNext || {}));

  // Remove orphaned workspace entries not present in the authoritative remote snapshot
  try {
    const toRemove = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i) || '';
      if (k.startsWith('scholastic-ledger.workspace.') && k.endsWith('.v1')) {
        const sid = k.slice('scholastic-ledger.workspace.'.length, -3);
        if (!incomingV1Ids.has(sid)) toRemove.push(k);
      } else if (k.startsWith('scholastic-ledger.workspace-next.') && k.endsWith('.v2')) {
        const sid = k.slice('scholastic-ledger.workspace-next.'.length, -3);
        if (!incomingV2Ids.has(sid)) toRemove.push(k);
      }
    }
    toRemove.forEach(k => localStorage.removeItem(k));
  } catch { /* ignore */ }

  Object.entries(remote.workspaces || {}).forEach(([id, data]) => {
    safeSet(workspaceKey(id), JSON.stringify(data));
  });
  Object.entries(remote.workspacesNext || {}).forEach(([id, data]) => {
    safeSet(workspaceNextKey(id), JSON.stringify(data));
  });

  if (remote.routines !== undefined && remote.routines !== null) {
    safeSet(CLOUD_KEYS.routinesV1, JSON.stringify(remote.routines));
  } else {
    safeRemove(CLOUD_KEYS.routinesV1);
  }

  if (remote.routinesNext !== undefined && remote.routinesNext !== null) {
    safeSet(CLOUD_KEYS.routinesV2, JSON.stringify(remote.routinesNext));
  } else {
    safeRemove(CLOUD_KEYS.routinesV2);
  }

  if (remote.relationalDB !== undefined && remote.relationalDB !== null) {
    safeSet(CLOUD_KEYS.relationalDb, JSON.stringify(remote.relationalDB));
    safeSet(CLOUD_KEYS.relationalForceMirror, '1');
    try { globalThis.SPTCurriculumDB?.importUserState?.(remote.relationalDB); } catch { /* ignore */ }
  } else {
    safeRemove(CLOUD_KEYS.relationalDb);
    try {
      globalThis.SPTCurriculumDB?.importUserState?.({
        editionsMeta: {},
        customAliases: {},
        customLibrary: [],
        patternLibrary: [],
        lessonRecords: []
      });
    } catch { /* ignore */ }
  }

  if (remote.changedMarker !== undefined && remote.changedMarker !== null) {
    safeSet(CLOUD_KEYS.workspaceChanged, JSON.stringify(remote.changedMarker));
  } else {
    safeRemove(CLOUD_KEYS.workspaceChanged);
  }

  if (remote.customRemarks && typeof remote.customRemarks === 'object') {
    safeSet(CLOUD_KEYS.customRemarks, JSON.stringify(normalizeRemarksState(remote.customRemarks)));
  }
  if (remote.teacherPrefs && typeof remote.teacherPrefs === 'object') {
    safeSet(CLOUD_KEYS.teacherPrefs, JSON.stringify(normalizeTeacherPrefs(remote.teacherPrefs)));
  }
  if (remote.gradingRules && typeof remote.gradingRules === 'object') {
    safeSet(CLOUD_KEYS.gradingRules, JSON.stringify(normalizeGradingConfig(remote.gradingRules)));
  }
  if (remote.summaryPrefs && typeof remote.summaryPrefs === 'object') {
    safeSet(CLOUD_KEYS.summaryPrefs, JSON.stringify(remote.summaryPrefs));
  }

  if (typeof globalThis.window?.SPTDashboard?.setState === 'function') {
    try { globalThis.window.SPTDashboard.setState(remote.dashboard); } catch { safeSet(CLOUD_KEYS.dashboard, JSON.stringify(remote.dashboard)); }
  } else {
    safeSet(CLOUD_KEYS.dashboard, JSON.stringify(remote.dashboard));
  }

  const normalizedAfterApply = buildFullPayloadFromStorage() || remote;
  safeSet(CLOUD_KEYS.syncFingerprint, fingerprint(normalizedAfterApply));
  safeSet(CLOUD_KEYS.lastCloudSyncAt, String(Date.now()));
  safeRemove(CLOUD_KEYS.syncDirty);
  return { ok: failedKeys.length === 0, failedKeys, quotaExceeded };
}

export async function pushGuardianSnapshotsForPayload({ sdk, uid, payload }) {
  if (!sdk || !uid || !payload) return;
  const access = await sdk.fbDb.getDocs(
    sdk.fbDb.query(sdk.fbDb.collection(sdk.db, 'guardianAccess'), sdk.fbDb.where('ownerUid', '==', uid))
  );
  if (access.empty) return;
  const batch = sdk.fbDb.writeBatch(sdk.db);
  let updates = 0;
  access.docs.forEach(item => {
    const current = item.data();
    const snapshot = buildGuardianSnapshot(current.studentId, payload);
    if (snapshot) {
      batch.update(item.ref, { snapshot, updatedAt: sdk.fbDb.serverTimestamp() });
      updates++;
    }
  });
  if (updates > 0) await batch.commit();
}

export const MAX_FIRESTORE_PAYLOAD_BYTES = 950 * 1024;

export function estimateUtf8Bytes(value) {
  const txt = typeof value === 'string' ? value : JSON.stringify(value ?? '');
  if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(txt).length;
  return txt.length * 2;
}

export async function pushTeacherAndGuardianSnapshots({ sdk, uid, payload }) {
  const nowIso = new Date().toISOString();
  const docBody = { ownerUid: uid, savedAt: nowIso, updatedAt: nowIso, payload };
  const byteSize = estimateUtf8Bytes(docBody);
  if (byteSize > MAX_FIRESTORE_PAYLOAD_BYTES) {
    const err = new Error(`Cloud backup size (${Math.round(byteSize / 1024)} KB) exceeds safe Firestore 1 MB limit`);
    err.code = 'payload-too-large';
    err.bytes = byteSize;
    throw err;
  }
  await sdk.fbDb.setDoc(
    sdk.fbDb.doc(sdk.db, 'teachers', uid, 'snapshots', 'current'),
    docBody
  );
  await pushGuardianSnapshotsForPayload({ sdk, uid, payload });
  try {
    localStorage.setItem(CLOUD_KEYS.syncFingerprint, fingerprint(payload));
    localStorage.setItem(CLOUD_KEYS.lastCloudSyncAt, String(Date.now()));
    localStorage.removeItem(CLOUD_KEYS.syncDirty);
  } catch { /* ignore */ }
}

/**
 * Conflict-guarded push for background/sub-page editors: checks whether cloud changed
 * since last synced fingerprint before writing, and updates both teacher & guardian snapshots.
 */
export async function pushWithConflictGuard({ sdk, uid, payload }) {
  if (!sdk || !uid || !payload) return { ok: false, reason: 'missing' };
  const ref = sdk.fbDb.doc(sdk.db, 'teachers', uid, 'snapshots', 'current');
  const remoteSnap = await sdk.fbDb.getDoc(ref);
  const remote = remoteSnap.exists() ? remoteSnap.data()?.payload : null;
  if (remote && hasTeacherData(remote)) {
    const remoteFp = fingerprint(remote);
    const localFp = fingerprint(payload);
    const baseFp = localStorage.getItem(CLOUD_KEYS.syncFingerprint) || '';
    if (remoteFp === localFp) {
      await pushGuardianSnapshotsForPayload({ sdk, uid, payload });
      try {
        localStorage.setItem(CLOUD_KEYS.syncFingerprint, localFp);
        localStorage.setItem(CLOUD_KEYS.lastCloudSyncAt, String(Date.now()));
        localStorage.removeItem(CLOUD_KEYS.syncDirty);
      } catch { /* ignore */ }
      return { ok: true, reason: 'already-synced' };
    }
    if (!baseFp || remoteFp !== baseFp) {
      return { ok: false, reason: 'conflict', remote };
    }
  }
  await pushTeacherAndGuardianSnapshots({ sdk, uid, payload });
  return { ok: true, reason: 'pushed' };
}

export function saveCloudMetaCache(meta) {
  try {
    localStorage.setItem(CLOUD_KEYS.lastCloudMeta, JSON.stringify({
      signedIn: Boolean(meta?.signedIn),
      email: String(meta?.email || ''),
      uid: String(meta?.uid || ''),
      kind: meta?.kind || 'offline',
      errorCode: String(meta?.errorCode || ''),
      at: Date.now()
    }));
  } catch { /* ignore */ }
}

export function readCloudMetaCache() {
  try {
    const raw = JSON.parse(localStorage.getItem(CLOUD_KEYS.lastCloudMeta) || 'null');
    if (raw && typeof raw === 'object') return raw;
  } catch { /* ignore */ }
  return { signedIn: false, email: '', uid: '', kind: 'offline', errorCode: '', at: 0 };
}

export function inferOfflineCloudKind() {
  const cached = readCloudMetaCache();
  const dirty = localStorage.getItem(CLOUD_KEYS.syncDirty) === '1';
  if (!cached.signedIn) return 'offline';
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'err';
  if (cached.kind === 'err') return 'err';
  if (dirty) return 'wait';
  return cached.kind || 'ok';
}

export function cloudStatusCopy(kind, { signedIn = false, email = '', lang = 'bn', errorCode = '' } = {}) {
  const en = lang === 'en';
  if (!signedIn || kind === 'offline') {
    return {
      title: en ? 'Cloud not connected' : 'ক্লাউড সংযুক্ত নয়',
      detail: en ? 'Sign in with Google' : 'Google দিয়ে সাইন-ইন'
    };
  }
  if (kind === 'ok') {
    return {
      title: en ? 'Cloud synced' : 'ক্লাউড সিঙ্ক হয়েছে',
      detail: email || (en ? 'Up to date' : 'সর্বশেষ তথ্য সংরক্ষিত')
    };
  }
  if (kind === 'wait') {
    return {
      title: en ? 'Saving to cloud…' : 'ক্লাউডে সংরক্ষণ হচ্ছে…',
      detail: email || (en ? 'Syncing changes' : 'পরিবর্তন পাঠানো হচ্ছে')
    };
  }
  if (errorCode === 'permission-denied') {
    return {
      title: en ? 'Cloud permission problem' : 'ক্লাউড অনুমতি সমস্যা',
      detail: email || (en ? 'Local data remains available' : 'স্থানীয় তথ্য ব্যবহার করা যাবে')
    };
  }
  if (errorCode === 'payload-too-large') {
    return {
      title: en ? 'Cloud size limit reached (~1 MB)' : 'ক্লাউড ডেটা সীমা পূর্ণ (~১ MB)',
      detail: en ? 'Export JSON backup & clean old Trash' : 'JSON ব্যাকআপ নিয়ে পুরোনো ট্র্যাশ পরিষ্কার করুন'
    };
  }
  if (errorCode === 'conflict' || errorCode === 'conflict-skipped') {
    return {
      title: en ? 'Cloud conflict — resolve on Dashboard' : 'ক্লাউড দ্বন্দ্ব — ড্যাশবোর্ডে মিলিয়ে নিন',
      detail: email || (en ? 'Open Dashboard to sync safely' : 'নিরাপদ সিঙ্কের জন্য ড্যাশবোর্ড খুলুন')
    };
  }
  return {
    title: en ? 'Cloud offline / sync failed' : 'অফলাইন / ক্লাউড সিঙ্ক হয়নি',
    detail: email || (en ? 'Local data remains available' : 'স্থানীয় তথ্য ব্যবহার করা যাবে')
  };
}

export function cloudIconSvgMarkup(kind = 'offline') {
  const safeKind = kind === 'ok' || kind === 'wait' || kind === 'err' ? kind : 'offline';
  return `<span class="cloud-icon-status ${safeKind}" aria-hidden="true"><svg viewBox="0 0 48 36" focusable="false"><path d="M14.5 29.5h20.3a8.2 8.2 0 0 0 1.2-16.3A12.5 12.5 0 0 0 12.2 16a6.8 6.8 0 0 0 2.3 13.5Z"/></svg><i class="cloud-dot"></i></span>`;
}
