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

const parseRecordTimestamp = obj => {
  const raw = obj?.updatedAt || obj?.createdAt || obj?.migration?.at || 0;
  const num = typeof raw === 'number' ? raw : Date.parse(raw);
  return Number.isFinite(num) ? num : 0;
};

const isActiveTrashEntry = (entry, now = Date.now()) => Boolean(
  entry && typeof entry === 'object' && (!entry.purgeAt || Number(entry.purgeAt) > now)
);

const getWorkspaceChecklist = ws => (
  Array.isArray(ws?.data?.checklist) ? ws.data.checklist
    : Array.isArray(ws?.checklist) ? ws.checklist
      : null
);

const setWorkspaceChecklist = (ws, nextChecklist) => {
  if (!ws || typeof ws !== 'object' || !Array.isArray(nextChecklist)) return ws;
  if (Array.isArray(ws?.data?.checklist)) {
    return { ...ws, data: { ...ws.data, checklist: nextChecklist } };
  }
  if (Array.isArray(ws?.checklist)) {
    return { ...ws, checklist: nextChecklist };
  }
  return ws;
};

/**
 * Strips ONLY the default empty arrays at each exact checklist depth (topic vs subtopic/node)
 * that rehydrateChecklist() restores unconditionally, preventing shape drift or false conflicts.
 */
function stripEmptyChecklistArrays(checklist) {
  if (!Array.isArray(checklist)) return checklist;
  const stripNode = node => {
    if (!node || typeof node !== 'object') return node;
    const out = { ...node };
    if (Array.isArray(out.boxes) && out.boxes.length === 0) delete out.boxes;
    if (Array.isArray(out.children)) {
      if (out.children.length === 0) delete out.children;
      else out.children = out.children.map(stripNode);
    }
    return out;
  };
  const stripTopic = topic => {
    if (!topic || typeof topic !== 'object') return topic;
    const out = { ...topic };
    if (Array.isArray(out.boxes) && out.boxes.length === 0) delete out.boxes;
    if (Array.isArray(out.tasks) && out.tasks.length === 0) delete out.tasks;
    if (Array.isArray(out.subtopics)) {
      if (out.subtopics.length === 0) delete out.subtopics;
      else out.subtopics = out.subtopics.map(stripNode);
    }
    return out;
  };
  return checklist.map(subj => {
    if (!subj || typeof subj !== 'object' || !Array.isArray(subj.topics)) return subj;
    return { ...subj, topics: subj.topics.map(stripTopic) };
  });
}

function rehydrateChecklist(checklist) {
  if (!Array.isArray(checklist)) return checklist;
  const walkNode = n => {
    if (!n || typeof n !== 'object') return n;
    return {
      ...n,
      boxes: Array.isArray(n.boxes) ? n.boxes : [],
      children: Array.isArray(n.children) ? n.children.map(walkNode) : []
    };
  };
  return checklist.map(s => {
    if (!s || typeof s !== 'object') return s;
    const topics = Array.isArray(s.topics) ? s.topics.map(t => {
      if (!t || typeof t !== 'object') return t;
      return {
        ...t,
        boxes: Array.isArray(t.boxes) ? t.boxes : [],
        tasks: Array.isArray(t.tasks) ? t.tasks : [],
        subtopics: Array.isArray(t.subtopics) ? t.subtopics.map(walkNode) : []
      };
    }) : s.topics;
    return topics !== undefined ? { ...s, topics } : s;
  });
}

/**
 * Removes redundant v1 workspace mirrors when a migrated/active v2 workspace exists,
 * prunes orphan workspaces outside known student IDs (when dashboard students/trash exist),
 * drops expired trash items, and drops duplicate workspaceV1 inside trash entries holding workspaceV2.
 */
export function canonicalizePayload(payload, { now = Date.now() } = {}) {
  if (!payload || typeof payload !== 'object') return payload;
  const dash = payload.dashboard && typeof payload.dashboard === 'object' ? payload.dashboard : null;
  const students = Array.isArray(dash?.students) ? dash.students : [];
  const rawTrash = Array.isArray(dash?.trash) ? dash.trash : [];
  const activeTrash = rawTrash.filter(t => isActiveTrashEntry(t, now));
  const hasScopedStudentList = Array.isArray(dash?.students) && (students.length > 0 || rawTrash.length > 0);
  const activeIds = new Set(students.map(s => s?.id).filter(Boolean));

  const rawV1 = payload.workspaces && typeof payload.workspaces === 'object' ? payload.workspaces : {};
  const rawV2 = payload.workspacesNext && typeof payload.workspacesNext === 'object' ? payload.workspacesNext : {};

  const workspacesNext = {};
  Object.entries(rawV2).forEach(([sid, ws]) => {
    if (!ws || typeof ws !== 'object') return;
    if (hasScopedStudentList && !activeIds.has(sid)) return;
    workspacesNext[sid] = ws;
  });

  const workspaces = {};
  Object.entries(rawV1).forEach(([sid, ws]) => {
    if (!ws || typeof ws !== 'object') return;
    if (hasScopedStudentList && !activeIds.has(sid)) return;
    const v2 = workspacesNext[sid];
    if (v2 && typeof v2 === 'object') {
      const v1Ts = parseRecordTimestamp(ws);
      const v2Ts = parseRecordTimestamp(v2);
      // Keep v1 only if strictly newer (>5s) than v2; otherwise v2 is authoritative
      if (!(v1Ts > v2Ts + 5000)) return;
    }
    workspaces[sid] = ws;
  });

  let cleanDash = dash;
  if (dash && Array.isArray(dash.trash)) {
    const cleanTrash = activeTrash.map(entry => {
      if (entry.workspaceV1 && entry.workspaceV2) {
        const { workspaceV1: _dropped, ...rest } = entry;
        return rest;
      }
      return entry;
    });
    cleanDash = { ...dash, trash: cleanTrash };
  }

  return {
    format: payload.format || 'student-progress-full-backup',
    version: payload.version || 2,
    dashboard: cleanDash,
    workspaces,
    workspacesNext,
    routines: payload.routines ?? null,
    routinesNext: payload.routinesNext ?? null,
    relationalDB: payload.relationalDB ?? null,
    ...(payload.customRemarks ? { customRemarks: payload.customRemarks } : {}),
    ...(payload.teacherPrefs ? { teacherPrefs: payload.teacherPrefs } : {}),
    ...(payload.gradingRules ? { gradingRules: payload.gradingRules } : {}),
    ...(payload.summaryPrefs ? { summaryPrefs: payload.summaryPrefs } : {})
  };
}

export function compactCloudPayload(payload, { now = Date.now() } = {}) {
  const canonical = canonicalizePayload(payload, { now });
  if (!canonical || typeof canonical !== 'object') return canonical;
  const slimDash = canonical.dashboard ? {
    ...canonical.dashboard,
    trash: Array.isArray(canonical.dashboard.trash)
      ? canonical.dashboard.trash.map(t => {
          const list = getWorkspaceChecklist(t?.workspaceV2);
          return list ? { ...t, workspaceV2: setWorkspaceChecklist(t.workspaceV2, stripEmptyChecklistArrays(list)) } : t;
        })
      : []
  } : null;

  const compactWsMap = map => {
    const out = {};
    Object.entries(map || {}).forEach(([sid, ws]) => {
      if (!ws || typeof ws !== 'object') return;
      const list = getWorkspaceChecklist(ws);
      out[sid] = list ? setWorkspaceChecklist(ws, stripEmptyChecklistArrays(list)) : ws;
    });
    return out;
  };

  return {
    ...canonical,
    ...(payload?.exportedAt ? { exportedAt: payload.exportedAt } : {}),
    dashboard: slimDash,
    workspacesNext: compactWsMap(canonical.workspacesNext)
  };
}

export function normalizePayloadShape(payload) {
  if (!payload || typeof payload !== 'object') return payload;
  const canonical = canonicalizePayload(payload);
  const normWsMap = map => {
    const out = {};
    Object.entries(map || {}).forEach(([sid, ws]) => {
      const list = getWorkspaceChecklist(ws);
      out[sid] = list ? setWorkspaceChecklist(ws, rehydrateChecklist(list)) : ws;
    });
    return out;
  };
  const normDash = canonical.dashboard && Array.isArray(canonical.dashboard.trash)
    ? {
        ...canonical.dashboard,
        trash: canonical.dashboard.trash.map(t => {
          const list = getWorkspaceChecklist(t?.workspaceV2);
          return list ? { ...t, workspaceV2: setWorkspaceChecklist(t.workspaceV2, rehydrateChecklist(list)) } : t;
        })
      }
    : canonical.dashboard;
  return {
    ...canonical,
    dashboard: normDash,
    workspacesNext: normWsMap(canonical.workspacesNext)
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

  const mergeByNewerId = (arrA = [], arrB = []) => {
    const map = new Map();
    [...arrA, ...arrB].forEach(item => {
      if (!item?.id) return;
      const prev = map.get(item.id);
      if (!prev || parseRecordTimestamp(item) >= parseRecordTimestamp(prev)) map.set(item.id, item);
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
export const SAFE_SINGLE_DOC_B64_BYTES = 650 * 1024;
export const CHUNK_B64_SLICE_BYTES = 600 * 1024;
export const CLOUD_ENVELOPE_CODEC = 'gzip-b64-v1';
export const CLOUD_STORAGE_STATS_KEY = 'spt-cloud-storage-stats-v1';

export function estimateUtf8Bytes(value) {
  const txt = typeof value === 'string' ? value : JSON.stringify(value ?? '');
  if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(txt).length;
  return txt.length * 2;
}

function uint8ToBase64(bytes) {
  let binary = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(binary);
}

function base64ToUint8(b64) {
  const binary = atob(String(b64 || ''));
  const len = binary.length;
  const out = new Uint8Array(len);
  for (let i = 0; i < len; i++) out[i] = binary.charCodeAt(i);
  return out;
}

export function hasGzipStreamSupport() {
  return typeof CompressionStream === 'function' && typeof DecompressionStream === 'function';
}

export async function compressStringGzipB64(text) {
  const rawBytes = new TextEncoder().encode(String(text ?? ''));
  const stream = new Blob([rawBytes]).stream().pipeThrough(new CompressionStream('gzip'));
  const ab = await new Response(stream).arrayBuffer();
  return { b64: uint8ToBase64(new Uint8Array(ab)), gzBytes: ab.byteLength, rawBytes: rawBytes.byteLength };
}

export async function decompressStringGzipB64(b64) {
  const compressed = base64ToUint8(b64);
  const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip'));
  return await new Response(stream).text();
}

function sliceStringByUtf8Limit(str, maxBytes) {
  if (estimateUtf8Bytes(str) <= maxBytes) return [str];
  const encoder = new TextEncoder();
  const chunks = [];
  let start = 0;
  while (start < str.length) {
    // Take conservative char guess and expand/trim safely without splitting surrogate pairs
    let end = Math.min(str.length, start + Math.max(1000, Math.floor(maxBytes / 2)));
    if (end > start && end < str.length) {
      const code = str.charCodeAt(end - 1);
      if (code >= 0xd800 && code <= 0xdbff) end--;
    }
    while (end < str.length) {
      let next = Math.min(str.length, end + 8192);
      if (next > end && next < str.length) {
        const code = str.charCodeAt(next - 1);
        if (code >= 0xd800 && code <= 0xdbff) next++;
      }
      if (encoder.encode(str.slice(start, next)).length <= maxBytes) end = next;
      else break;
    }
    while (end > start && encoder.encode(str.slice(start, end)).length > maxBytes) {
      end = start + Math.floor((end - start) * 0.85);
      if (end > start && end < str.length) {
        const code = str.charCodeAt(end - 1);
        if (code >= 0xd800 && code <= 0xdbff) end--;
      }
    }
    if (end <= start) end = Math.min(str.length, start + 1);
    chunks.push(str.slice(start, end));
    start = end;
  }
  return chunks;
}

export function saveCloudStorageStatsCache(stats) {
  try {
    localStorage.setItem(CLOUD_STORAGE_STATS_KEY, JSON.stringify({ ...stats, at: Date.now() }));
  } catch { /* ignore */ }
}

export function readCloudStorageStatsCache() {
  try {
    const raw = JSON.parse(localStorage.getItem(CLOUD_STORAGE_STATS_KEY) || 'null');
    return raw && typeof raw === 'object' ? raw : null;
  } catch {
    return null;
  }
}

function hydrateNormalizedPayload(decoded) {
  if (!decoded || typeof decoded !== 'object') return null;
  return normalizePayloadShape(decoded);
}

/**
 * Reads teachers/{uid}/snapshots/current, transparently supporting:
 * 1) legacy uncompressed object payload,
 * 2) single-doc gzip-b64 envelope,
 * 3) multi-doc chunked envelope (chunk_0 .. chunk_{N-1}).
 */
export async function readTeacherCloudPayload({ sdk, uid }) {
  if (!sdk || !uid) return { payload: null, chunkCount: 0, meta: null };
  const currentRef = sdk.fbDb.doc(sdk.db, 'teachers', uid, 'snapshots', 'current');
  const currentSnap = await sdk.fbDb.getDoc(currentRef);
  if (!currentSnap.exists()) return { payload: null, chunkCount: 0, meta: null };

  const docData = currentSnap.data() || {};
  const raw = docData.payload;
  if (!raw || typeof raw !== 'object') return { payload: null, chunkCount: 0, meta: null };

  const codec = raw.__sptCodec;
  if (!codec) {
    const rawBytes = estimateUtf8Bytes(raw);
    const meta = { codec: 'raw-legacy', chunked: false, chunkCount: 0, rawBytes, compressedBytes: rawBytes };
    saveCloudStorageStatsCache(meta);
    return {
      payload: hydrateNormalizedPayload(raw),
      chunkCount: 0,
      meta
    };
  }

  const chunked = Boolean(raw.chunked && Number(raw.chunkCount) > 0);
  const chunkCount = chunked ? Number(raw.chunkCount) : 0;
  let encodedStr = '';

  if (chunked) {
    const chunkSnaps = await Promise.all(
      Array.from({ length: chunkCount }, (_, i) =>
        sdk.fbDb.getDoc(sdk.fbDb.doc(sdk.db, 'teachers', uid, 'snapshots', `chunk_${i}`))
      )
    );
    const parts = [];
    for (let i = 0; i < chunkCount; i++) {
      const snap = chunkSnaps[i];
      const part = snap?.exists() ? snap.data()?.data : '';
      if (typeof part !== 'string' || !part.length) {
        const err = new Error(`Missing cloud snapshot chunk_${i}`);
        err.code = 'incomplete-chunks';
        throw err;
      }
      parts.push(part);
    }
    encodedStr = parts.join('');
  } else {
    encodedStr = String(raw.data || '');
  }

  let parsed = null;
  if (codec === CLOUD_ENVELOPE_CODEC) {
    const jsonStr = await decompressStringGzipB64(encodedStr);
    parsed = JSON.parse(jsonStr);
  } else if (codec === 'utf8-raw-v1') {
    parsed = JSON.parse(encodedStr);
  } else {
    const err = new Error(`Unsupported cloud backup codec: ${codec}`);
    err.code = 'unsupported-codec';
    throw err;
  }

  const meta = {
    codec,
    chunked,
    chunkCount,
    rawBytes: Number(raw.rawBytes || estimateUtf8Bytes(parsed)),
    compressedBytes: Number(raw.compressedBytes || estimateUtf8Bytes(encodedStr))
  };
  saveCloudStorageStatsCache(meta);
  return { payload: hydrateNormalizedPayload(parsed), chunkCount, meta };
}

/**
 * Compresses & writes teacher snapshot to Firestore (1 compressed doc up to ~5 MB raw,
 * automatically fanning out to chunk_0..chunk_{N-1} via atomic batch if larger).
 */
export async function writeTeacherCloudPayload({ sdk, uid, payload, prevChunkCount = undefined }) {
  const slimmed = compactCloudPayload(payload);
  const jsonStr = JSON.stringify(slimmed);
  const rawBytes = estimateUtf8Bytes(jsonStr);
  const nowIso = new Date().toISOString();

  let knownOldChunks = Number.isInteger(prevChunkCount) ? prevChunkCount : null;
  if (knownOldChunks === null) {
    try {
      const cur = await sdk.fbDb.getDoc(sdk.fbDb.doc(sdk.db, 'teachers', uid, 'snapshots', 'current'));
      const curPayload = cur.exists() ? cur.data()?.payload : null;
      knownOldChunks = curPayload?.chunked ? Number(curPayload.chunkCount || 0) : 0;
    } catch {
      knownOldChunks = 0;
    }
  }

  let codec = 'utf8-raw-v1';
  let encodedStr = jsonStr;
  let compressedBytes = rawBytes;

  if (hasGzipStreamSupport()) {
    const gz = await compressStringGzipB64(jsonStr);
    codec = CLOUD_ENVELOPE_CODEC;
    encodedStr = gz.b64;
    compressedBytes = estimateUtf8Bytes(encodedStr);
  }

  const currentRef = sdk.fbDb.doc(sdk.db, 'teachers', uid, 'snapshots', 'current');
  const chunkRef = idx => sdk.fbDb.doc(sdk.db, 'teachers', uid, 'snapshots', `chunk_${idx}`);
  const needsChunking = compressedBytes > SAFE_SINGLE_DOC_B64_BYTES;

  if (!needsChunking && codec === 'utf8-raw-v1' && rawBytes <= MAX_FIRESTORE_PAYLOAD_BYTES) {
    // Legacy ultra-old browser without CompressionStream & small dataset
    const batch = sdk.fbDb.writeBatch(sdk.db);
    batch.set(currentRef, { ownerUid: uid, savedAt: nowIso, updatedAt: nowIso, payload: slimmed });
    for (let i = 0; i < knownOldChunks; i++) batch.delete(chunkRef(i));
    await batch.commit();
    const meta = { codec: 'utf8-raw-v1', chunked: false, chunkCount: 0, rawBytes, compressedBytes: rawBytes };
    saveCloudStorageStatsCache(meta);
    return meta;
  }

  if (!needsChunking) {
    const envelope = {
      __sptCodec: codec,
      chunked: false,
      chunkCount: 0,
      rawBytes,
      compressedBytes,
      data: encodedStr
    };
    if (knownOldChunks > 0) {
      const batch = sdk.fbDb.writeBatch(sdk.db);
      batch.set(currentRef, { ownerUid: uid, savedAt: nowIso, updatedAt: nowIso, payload: envelope });
      for (let i = 0; i < knownOldChunks; i++) batch.delete(chunkRef(i));
      await batch.commit();
    } else {
      await sdk.fbDb.setDoc(currentRef, { ownerUid: uid, savedAt: nowIso, updatedAt: nowIso, payload: envelope });
    }
    const meta = { codec, chunked: false, chunkCount: 0, rawBytes, compressedBytes };
    saveCloudStorageStatsCache(meta);
    return meta;
  }

  const slices = codec === CLOUD_ENVELOPE_CODEC
    ? Array.from({ length: Math.ceil(encodedStr.length / CHUNK_B64_SLICE_BYTES) }, (_, i) =>
        encodedStr.slice(i * CHUNK_B64_SLICE_BYTES, (i + 1) * CHUNK_B64_SLICE_BYTES)
      )
    : sliceStringByUtf8Limit(encodedStr, CHUNK_B64_SLICE_BYTES);

  if (slices.length >= 200) {
    const err = new Error(`Cloud backup (${Math.round(compressedBytes / 1024)} KB compressed) exceeds 200-chunk ceiling`);
    err.code = 'payload-too-large';
    err.bytes = compressedBytes;
    throw err;
  }

  const manifestDoc = {
    ownerUid: uid,
    savedAt: nowIso,
    updatedAt: nowIso,
    payload: {
      __sptCodec: codec,
      chunked: true,
      chunkCount: slices.length,
      rawBytes,
      compressedBytes
    }
  };

  try {
    const batch = sdk.fbDb.writeBatch(sdk.db);
    batch.set(currentRef, manifestDoc);
    slices.forEach((slice, idx) => {
      batch.set(chunkRef(idx), { ownerUid: uid, index: idx, data: slice, updatedAt: nowIso });
    });
    for (let i = slices.length; i < knownOldChunks; i++) {
      batch.delete(chunkRef(i));
    }
    await batch.commit();
  } catch (err) {
    const code = String(err?.code || '').replace(/^firestore\//, '');
    if (code === 'permission-denied') {
      err.chunkRulesNeeded = true;
    }
    throw err;
  }

  const meta = { codec, chunked: true, chunkCount: slices.length, rawBytes, compressedBytes };
  saveCloudStorageStatsCache(meta);
  return meta;
}

export async function pushTeacherAndGuardianSnapshots({ sdk, uid, payload, prevChunkCount = undefined }) {
  const writeMeta = await writeTeacherCloudPayload({ sdk, uid, payload, prevChunkCount });
  await pushGuardianSnapshotsForPayload({ sdk, uid, payload });
  try {
    localStorage.setItem(CLOUD_KEYS.syncFingerprint, fingerprint(payload));
    localStorage.setItem(CLOUD_KEYS.lastCloudSyncAt, String(Date.now()));
    localStorage.removeItem(CLOUD_KEYS.syncDirty);
  } catch { /* ignore */ }
  return writeMeta;
}

/**
 * Conflict-guarded push for background/sub-page editors: checks whether cloud changed
 * since last synced fingerprint before writing, and updates both teacher & guardian snapshots.
 */
export async function pushWithConflictGuard({ sdk, uid, payload }) {
  if (!sdk || !uid || !payload) return { ok: false, reason: 'missing' };
  const { payload: remote, chunkCount: remoteChunks } = await readTeacherCloudPayload({ sdk, uid });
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
  await pushTeacherAndGuardianSnapshots({ sdk, uid, payload, prevChunkCount: remoteChunks });
  return { ok: true, reason: 'pushed' };
}

/**
 * Breaks down local & cloud payload size by section for diagnostics in the Cloud Menu.
 */
export function measureCloudPayloadStats(payload) {
  const base = payload || {};
  const dash = base.dashboard || {};
  const canonical = canonicalizePayload(base) || {};
  const slimmed = compactCloudPayload(base) || {};

  const students = Array.isArray(dash.students) ? dash.students : [];
  const trash = Array.isArray(dash.trash) ? dash.trash : [];
  const activeIds = new Set(students.map(s => s?.id).filter(Boolean));

  let duplicateV1Bytes = 0;
  let duplicateV1Count = 0;
  let orphanBytes = 0;
  let orphanCount = 0;

  // Inspect actual localStorage too if running in browser (catches orphans excluded by SPTDashboard.fullExport)
  const rawV1 = base.workspaces || {};
  const rawV2 = base.workspacesNext || {};
  Object.entries(rawV1).forEach(([sid, ws]) => {
    const sz = estimateUtf8Bytes(ws);
    if (activeIds.size && !activeIds.has(sid)) {
      orphanBytes += sz;
      orphanCount++;
    } else if (rawV2[sid] && !(parseRecordTimestamp(ws) > parseRecordTimestamp(rawV2[sid]) + 5000)) {
      duplicateV1Bytes += sz;
      duplicateV1Count++;
    }
  });
  Object.entries(rawV2).forEach(([sid, ws]) => {
    if (activeIds.size && !activeIds.has(sid)) {
      orphanBytes += estimateUtf8Bytes(ws);
      orphanCount++;
    }
  });

  if (typeof localStorage !== 'undefined') {
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i) || '';
        const val = localStorage.getItem(k) || '';
        if (k.startsWith('scholastic-ledger.workspace.') && k.endsWith('.v1')) {
          const sid = k.slice('scholastic-ledger.workspace.'.length, -3);
          if (!rawV1[sid]) {
            if (activeIds.size && !activeIds.has(sid)) {
              orphanBytes += estimateUtf8Bytes(val);
              orphanCount++;
            } else if (rawV2[sid] || localStorage.getItem(workspaceNextKey(sid))) {
              duplicateV1Bytes += estimateUtf8Bytes(val);
              duplicateV1Count++;
            }
          }
        } else if (k.startsWith('scholastic-ledger.workspace-next.') && k.endsWith('.v2')) {
          const sid = k.slice('scholastic-ledger.workspace-next.'.length, -3);
          if (!rawV2[sid] && activeIds.size && !activeIds.has(sid)) {
            orphanBytes += estimateUtf8Bytes(val);
            orphanCount++;
          }
        }
      }
    } catch { /* ignore */ }
  }

  const rawBytes = estimateUtf8Bytes(base);
  const canonicalBytes = estimateUtf8Bytes(canonical);
  const slimBytes = estimateUtf8Bytes(slimmed);
  const trashBytes = estimateUtf8Bytes(trash);
  const batchesBytes = estimateUtf8Bytes(dash.batches || []);
  const relationalBytes = estimateUtf8Bytes(base.relationalDB || null);
  const workspacesBytes = estimateUtf8Bytes(slimmed.workspacesNext || {}) + estimateUtf8Bytes(slimmed.workspaces || {});

  return {
    rawBytes,
    canonicalBytes,
    slimBytes,
    workspacesBytes,
    batchesBytes,
    trashBytes,
    trashCount: trash.length,
    relationalBytes,
    duplicateV1Bytes,
    duplicateV1Count,
    orphanBytes,
    orphanCount,
    reclaimableBytes: duplicateV1Bytes + orphanBytes + trashBytes,
    lastSyncedMeta: readCloudStorageStatsCache()
  };
}

export async function estimateCompressedPayloadStats(payload) {
  const stats = measureCloudPayloadStats(payload);
  const slimmed = compactCloudPayload(payload);
  const jsonStr = JSON.stringify(slimmed);
  let compressedBytes = estimateUtf8Bytes(jsonStr);
  let codec = 'utf8-raw-v1';
  if (hasGzipStreamSupport()) {
    try {
      const gz = await compressStringGzipB64(jsonStr);
      compressedBytes = estimateUtf8Bytes(gz.b64);
      codec = CLOUD_ENVELOPE_CODEC;
    } catch { /* ignore */ }
  }
  const chunkCount = compressedBytes > SAFE_SINGLE_DOC_B64_BYTES
    ? Math.ceil(compressedBytes / CHUNK_B64_SLICE_BYTES)
    : 1;
  return { ...stats, compressedBytes, codec, estimatedDocs: chunkCount };
}

/**
 * Safely purges duplicate v1 workspace copies (when migrated/active v2 exists),
 * orphaned workspace keys, temp sync caches, expired trash (and optionally all trash).
 */
export function cleanRedundantLocalCloudData({ clearTrash = false } = {}) {
  const readJson = key => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  };
  const dash = typeof globalThis.window?.SPTDashboard?.getState === 'function'
    ? globalThis.window.SPTDashboard.getState()
    : readJson(CLOUD_KEYS.dashboard);
  const students = Array.isArray(dash?.students) ? dash.students : [];
  const trash = Array.isArray(dash?.trash) ? dash.trash : [];
  const hasScopedList = Array.isArray(dash?.students) && (students.length > 0 || trash.length > 0);
  const activeIds = new Set(students.map(s => s?.id).filter(Boolean));

  let removedV1Count = 0;
  let removedOrphanCount = 0;
  let removedTrashCount = 0;
  let freedBytes = 0;
  const toRemove = [];

  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i) || '';
      if (k.startsWith('scholastic-ledger.workspace.') && k.endsWith('.v1')) {
        const sid = k.slice('scholastic-ledger.workspace.'.length, -3);
        const v2 = readJson(workspaceNextKey(sid));
        if (hasScopedList && !activeIds.has(sid)) {
          freedBytes += estimateUtf8Bytes(localStorage.getItem(k) || '');
          toRemove.push(k);
          removedOrphanCount++;
        } else if (v2 && typeof v2 === 'object') {
          const v1 = readJson(k);
          if (!v1 || !(parseRecordTimestamp(v1) > parseRecordTimestamp(v2) + 5000)) {
            freedBytes += estimateUtf8Bytes(localStorage.getItem(k) || '');
            toRemove.push(k);
            removedV1Count++;
          }
        }
      } else if (k.startsWith('scholastic-ledger.workspace-next.') && k.endsWith('.v2')) {
        const sid = k.slice('scholastic-ledger.workspace-next.'.length, -3);
        if (hasScopedList && !activeIds.has(sid)) {
          freedBytes += estimateUtf8Bytes(localStorage.getItem(k) || '');
          toRemove.push(k);
          removedOrphanCount++;
        }
      }
    }
    toRemove.forEach(k => localStorage.removeItem(k));
  } catch { /* ignore */ }

  ['spt-sync-safety-backup-v1', 'spt-guardian-cache-v1'].forEach(tempKey => {
    try {
      const val = localStorage.getItem(tempKey);
      if (val) {
        freedBytes += estimateUtf8Bytes(val);
        localStorage.removeItem(tempKey);
      }
    } catch { /* ignore */ }
  });

  if (dash && Array.isArray(dash.trash)) {
    const now = Date.now();
    let trimmedV1InTrash = false;
    const keptTrash = clearTrash
      ? []
      : dash.trash
          .filter(t => t && (!t.purgeAt || Number(t.purgeAt) > now))
          .map(t => {
            if (t.workspaceV1 && t.workspaceV2) {
              trimmedV1InTrash = true;
              const { workspaceV1: _dropped, ...rest } = t;
              return rest;
            }
            return t;
          });
    removedTrashCount = Math.max(0, dash.trash.length - keptTrash.length);
    if (removedTrashCount > 0 || trimmedV1InTrash) {
      const beforeTrashBytes = estimateUtf8Bytes(dash.trash);
      const afterTrashBytes = estimateUtf8Bytes(keptTrash);
      freedBytes += Math.max(0, beforeTrashBytes - afterTrashBytes);
      const nextDash = { ...dash, trash: keptTrash };
      if (typeof globalThis.window?.SPTDashboard?.setState === 'function') {
        try { globalThis.window.SPTDashboard.setState(nextDash); } catch { localStorage.setItem(CLOUD_KEYS.dashboard, JSON.stringify(nextDash)); }
      } else {
        try { localStorage.setItem(CLOUD_KEYS.dashboard, JSON.stringify(nextDash)); } catch { /* ignore */ }
      }
    }
  }

  try { localStorage.setItem(CLOUD_KEYS.syncDirty, '1'); } catch { /* ignore */ }
  return {
    removedV1Count,
    removedOrphanCount,
    removedTrashCount,
    freedBytes,
    remainingTrashCount: clearTrash ? 0 : (Array.isArray(dash?.trash) ? dash.trash.filter(t => !t?.purgeAt || Number(t.purgeAt) > Date.now()).length : 0)
  };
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
  if (errorCode === 'chunk-rules-required') {
    return {
      title: en ? 'Update Firestore Rules for chunked sync' : 'ক্লাউড Rules আপডেট প্রয়োজন',
      detail: email || (en ? 'Large dataset needs chunk rules published' : 'বড় ডেটা খণ্ডে সেভ করতে Rules আপডেট দিন')
    };
  }
  if (errorCode === 'incomplete-chunks') {
    return {
      title: en ? 'Cloud snapshot chunks incomplete' : 'ক্লাউডের খণ্ডিত অংশ অসম্পূর্ণ',
      detail: email || (en ? 'Re-upload from device or retry sync' : 'ডিভাইস থেকে আবার সিঙ্ক করুন')
    };
  }
  if (errorCode === 'payload-too-large') {
    return {
      title: en ? 'Cloud backup exceeded max chunks' : 'ক্লাউড ডেটা সর্বোচ্চ সীমা ছাড়িয়েছে',
      detail: email || (en ? 'Export JSON backup & clean old Trash' : 'JSON ব্যাকআপ নিয়ে ট্র্যাশ ও ডুপ্লিকেট পরিষ্কার করুন')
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
