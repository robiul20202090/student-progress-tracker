/* Online teacher sync and guardian portal: local-first data, teacher-approved device access, and no guardian edits. */
import {
  buildGuardianSnapshot,
  downloadOfflineGuardianHtml,
  guardianSafe as safe,
  parseOfflineGuardianHtml,
  partitionGuardianUpdates,
  renderChecklistHtml,
  renderExamsHtml,
  renderProgressHtml,
  renderScorecardHtml,
  renderWeeklyHtml
} from '../js/guardian-report-html.js';
import {
  formatMonthName,
  formatShortDayDate,
  formatWeekDateRange,
  resolveMonthWeekStarts
} from '../js/calendar-utils.js';
import {
  CLOUD_KEYS,
  FIREBASE_CONFIG,
  FIREBASE_SDK_URLS,
  applyCloudPayloadToStorage,
  buildFullPayloadFromStorage,
  cleanRedundantLocalCloudData,
  cloudIconSvgMarkup,
  cloudStatusCopy,
  estimateCompressedPayloadStats,
  fingerprint,
  hasTeacherData,
  inferOfflineCloudKind,
  measureCloudPayloadStats,
  mergeCloudAndLocalPayloads,
  pushTeacherAndGuardianSnapshots,
  readCloudMetaCache,
  readCloudStorageStatsCache,
  readTeacherCloudPayload,
  safeSameOriginUrl,
  saveCloudMetaCache,
  summarizePayload
} from '../js/cloud-sync-core.js?v=v1.4.2-phase1';
import { setButtonLoading } from '../js/motion-utils.js?v=v1.4.2-phase2';
import { saveExportFile, safeLocalStorageSet, saveIdbRecord, loadIdbRecord } from '../js/platform-adapter.js';

let app = null;
let auth = null;
let db = null;
let fbAuth = null;
let fbDb = null;
let sdkPromise = null;
let authSettledOnce = false;
let resolveFirstAuth = null;
const firstAuthPromise = new Promise(r => { resolveFirstAuth = r; });

let user = null;
let syncTimer = null;
let inFlightSync = null;
let managerSeq = 0;
let stopTeacherSnapshot = null;
let stopGuardianRequest = null;
let stopGuardianLive = null;
let activeCloudMenuCloser = null;

const ACCESS_INDEX_KEY = CLOUD_KEYS.accessIndex;
const PORTAL_LANGUAGE_KEY = CLOUD_KEYS.portalLocale;
const GUARDIAN_LAST_INVITE_KEY = CLOUD_KEYS.lastInvite;
const GUARDIAN_OFFLINE_REPORTS_KEY = 'spt-guardian-offline-reports-v1';
const GUARDIAN_CACHE_KEY = 'spt-guardian-access-cache-v1';
const SYNC_DIRTY_KEY = CLOUD_KEYS.syncDirty;
const SYNC_FINGERPRINT_KEY = CLOUD_KEYS.syncFingerprint;
const LAST_CLOUD_SYNC_AT_KEY = CLOUD_KEYS.lastCloudSyncAt;
const WORKSPACE_CHANGED_KEY = CLOUD_KEYS.workspaceChanged;

const cachedInitial = readCloudMetaCache();
let cloudState = {
  kind: inferOfflineCloudKind(),
  message: '',
  errorCode: cachedInitial.errorCode || ''
};

const randomId = prefix => {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  return `${prefix}${hex}`;
};
const dashboard = () => window.SPTDashboard;
const toast = (message, kind = 'success') => dashboard()?.toast?.(message, kind);
const teacherLocale = () => (window.SPTLocale?.get?.() === 'en' || localStorage.getItem('spt-language-v1') === 'en') ? 'en' : 'bn';
const full = () => buildFullPayloadFromStorage();

const DICT = {
  bn: {
    online: 'অনলাইন শিক্ষক', signin: 'Google দিয়ে সাইন-ইন', signout: 'লগ আউট করুন', synced: 'ক্লাউড সিঙ্ক হয়েছে', saving: 'ক্লাউডে সংরক্ষণ হচ্ছে…', failed: 'ক্লাউড সিঙ্ক হয়নি',
    room: 'অভিভাবক রুম', create: 'রুম তৈরি করুন', share: 'অভিভাবক HTML শেয়ার', request: 'অনুমতি অনুরোধ', waiting: 'শিক্ষকের অনুমোদনের অপেক্ষায়',
    latest: 'সর্বশেষ হালনাগাদ', viewOnly: 'শুধু দেখার জন্য', children: 'আমার শিক্ষার্থীরা', back: 'আমার শিক্ষার্থীদের কাছে ফিরুন',
    weekly: 'সাপ্তাহিক রিপোর্ট', routine: 'রুটিন', checklist: 'চেকলিস্ট', progress: 'সিলেবাস অগ্রগতি', exams: 'পরীক্ষার ফলাফল', updates: 'সাম্প্রতিক জানানো',
    noAccess: 'এই মুহূর্তে কোনো সক্রিয় শিক্ষার্থী-অ্যাক্সেস নেই। প্রয়োজন হলে শিক্ষকের সঙ্গে যোগাযোগ করুন বা নতুন অনুরোধ পাঠান।',
    pending: 'অনুরোধ পাঠানো হয়েছে। শিক্ষক অনুমোদন দিলে এই ব্রাউজারে শিক্ষার্থীর অগ্রগতি দেখা যাবে।',
    rejected: 'এই মুহূর্তে কোনো সক্রিয় শিক্ষার্থী-অ্যাক্সেস নেই। প্রয়োজন হলে শিক্ষকের সঙ্গে যোগাযোগ করুন বা নতুন অনুরোধ পাঠান।',
    name: 'অভিভাবকের নাম', help: 'এই অনুমতি শুধু বর্তমান ব্রাউজার ও ডিভাইসের জন্য। ব্রাউজার/ডিভাইস বদলালে বা ব্রাউজারের ডেটা মুছলে আবার অনুমতি চাইতে হবে।',
    week: 'সপ্তাহ', month: 'মাস', openReport: 'রিপোর্ট দেখুন', markRead: '✓ পড়েছি', markAllRead: '✓ সব পড়া হয়েছে', newUpdate: 'নতুন জানানো', older: 'পুরোনো জানানো', older30d: 'পড়া হয়েছে · শেষ ৩০ দিন', allCaughtUp: 'সব জানানো পড়া হয়েছে। নতুন কিছু এলে এখানে দেখা যাবে।', noData: 'এখনও কোনো তথ্য যোগ করা হয়নি।',
    privacy: 'এই তথ্যটি শুধু দেখার জন্য। কোনো তথ্য যোগ, পরিবর্তন, মুছা বা প্রিন্ট করার শিক্ষক-নিয়ন্ত্রণ এখানে নেই।',
    clear: 'নতুন কোনো সতর্কতা নেই', concern: 'অভিভাবকের জন্য সতর্কতা', teacherNote: 'শিক্ষকের মন্তব্য'
  },
  en: {
    online: 'Online teacher', signin: 'Sign in with Google', signout: 'Sign out', synced: 'Cloud synced', saving: 'Saving to cloud…', failed: 'Cloud sync failed',
    room: 'Guardian room', create: 'Create room', share: 'Share guardian HTML', request: 'Request access', waiting: 'Waiting for teacher approval',
    latest: 'Last updated', viewOnly: 'View only', children: 'My students', back: 'Back to my children',
    weekly: 'Weekly report', routine: 'Routine', checklist: 'Checklist', progress: 'Syllabus progress', exams: 'Exam results', updates: 'Recent updates',
    noAccess: 'There is no active student access on this device. Contact the teacher or submit a new request if needed.',
    pending: 'Your request was sent. This browser will show the student after teacher approval.',
    rejected: 'There is no active student access on this device. Contact the teacher or submit a new request if needed.',
    name: 'Guardian name', help: 'This permission belongs only to this browser and device. A new browser/device or cleared browser data requires another request.',
    week: 'Week', month: 'Month', openReport: 'Open report', markRead: '✓ Mark read', markAllRead: '✓ Mark all read', newUpdate: 'new update', older: 'Older updates', older30d: 'Read updates · Last 30 days', allCaughtUp: 'All updates caught up.', noData: 'No record has been added yet.',
    privacy: 'This is view-only. It has no teacher controls to add, edit, delete, apply, or print data.',
    clear: 'There are no new alerts', concern: 'Guardian attention notice', teacherNote: 'Teacher feedback note'
  }
};
const t = (lang, key) => (DICT[lang === 'en' ? 'en' : 'bn'] || DICT.bn)[key] || key;

const dateValue = value => {
  if (value?.toDate) return value.toDate();
  if (typeof value?.seconds === 'number') {
    return new Date(value.seconds * 1000 + Math.floor(Number(value.nanoseconds || 0) / 1e6));
  }
  const candidate = new Date(value || Date.now());
  return Number.isNaN(candidate.getTime()) ? new Date() : candidate;
};
const dateText = (value, lang) => new Intl.DateTimeFormat(lang === 'en' ? 'en-US' : 'bn-BD', { dateStyle: 'medium', timeStyle: 'short' }).format(dateValue(value));

const avatarUrl = student => student?.avatarId ? `assets/avatars/${student.avatarId}.webp` : '';
const displayBuiltIn = (value, lang) => {
  if (value && typeof value === 'object') return formatMonthName(value, lang);
  const raw = String(value ?? '');
  if (lang !== 'en') return formatMonthName(raw, 'bn');
  return ({ 'বাংলা':'Bangla','বাংলা ১ম পত্র':'Bangla Paper 1','বাংলা ২য় পত্র':'Bangla Paper 2','ইংরেজি':'English','ইংরেজি ১ম পত্র':'English Paper 1','ইংরেজি ২য় পত্র':'English Paper 2','গণিত':'Mathematics','উচ্চতর গণিত':'Higher Mathematics','বিজ্ঞান':'Science','পদার্থবিজ্ঞান':'Physics','রসায়ন':'Chemistry','জীববিজ্ঞান':'Biology','তথ্য ও যোগাযোগ প্রযুক্তি':'Information & Communication Technology','কম্পিউটার':'Computer','বাংলাদেশ ও বিশ্বপরিচয়':'Bangladesh & Global Studies','ইতিহাস':'History','ভূগোল':'Geography','অর্থনীতি':'Economics','হিসাববিজ্ঞান':'Accounting','ব্যবসায় উদ্যোগ':'Business Entrepreneurship','কৃষিশিক্ষা':'Agricultural Studies','গার্হস্থ্য বিজ্ঞান':'Home Science','চারু ও কারুকলা':'Arts & Crafts','শারীরিক শিক্ষা':'Physical Education','আরবি ১ম পত্র':'Arabic Paper 1','আরবি ২য় পত্র':'Arabic Paper 2','কুরআন মাজীদ ও তাজভীদ':'Quran Majid & Tajweed','ইসলাম ও নৈতিক শিক্ষা':'Islam & Moral Education','পুনরালোচনা':'Revision','শনিবার':'Saturday','রবিবার':'Sunday','সোমবার':'Monday','মঙ্গলবার':'Tuesday','বুধবার':'Wednesday','বৃহস্পতিবার':'Thursday','শুক্রবার':'Friday','জানুয়ারি':'January','ফেব্রুয়ারি':'February','মার্চ':'March','এপ্রিল':'April','মে':'May','জুন':'June','জুলাই':'July','আগস্ট':'August','সেপ্টেম্বর':'September','অক্টোবর':'October','নভেম্বর':'November','ডিসেম্বর':'December' })[raw] || formatMonthName(raw, 'en');
};
const concernLabels = (tags, lang) => {
  const labels = {
    'homework-not-done': ['হোমওয়ার্ক হয়নি', 'Homework not done'], 'homework-partial': ['হোমওয়ার্ক আংশিক', 'Homework partly done'],
    'attention-none': ['মনোযোগ নেই', 'No attention'], 'attention-partial': ['আংশিক মনোযোগ', 'Partial attention'],
    'progress-none': ['অগ্রগতি হয়নি', 'No progress'], 'progress-partial': ['আংশিক অগ্রগতি', 'Partial progress']
  };
  return (tags || []).filter(tag => tag !== 'homework-not-assigned').map(tag => labels[tag]?.[lang === 'en' ? 1 : 0] || tag);
};

function stopCloudListeners() {
  clearTimeout(syncTimer);
  syncTimer = null;
  stopTeacherSnapshot?.();
  stopTeacherSnapshot = null;
  stopGuardianLive?.();
  stopGuardianLive = null;
}

async function ensureFirebase() {
  if (auth && db) return { app, auth, db, fbAuth, fbDb };
  if (!sdkPromise) {
    sdkPromise = (async () => {
      try {
        const [appMod, authMod, dbMod] = await Promise.all([
          import(FIREBASE_SDK_URLS.app),
          import(FIREBASE_SDK_URLS.auth),
          import(FIREBASE_SDK_URLS.firestore)
        ]);
        app = appMod.getApps?.().length ? appMod.getApps()[0] : appMod.initializeApp(FIREBASE_CONFIG);
        auth = authMod.getAuth(app);
        db = dbMod.getFirestore(app);
        fbAuth = authMod;
        fbDb = dbMod;
        bindAuthListener();
        return { app, auth, db, fbAuth, fbDb };
      } catch (err) {
        sdkPromise = null;
        if (!authSettledOnce) {
          authSettledOnce = true;
          resolveFirstAuth?.(null);
        }
        throw err;
      }
    })();
  }
  return sdkPromise;
}

function publicSnapshot(studentId) {
  return buildGuardianSnapshot(studentId, full());
}

function contactFooter(lang = portalLocale(), profile = null) {
  const brand = [profile?.coachingName || profile?.name, profile?.phone, profile?.address].filter(Boolean).map(safe).join(' · ');
  return `<footer class="guardian-contact-note">${brand ? `<div style="font-weight:700;color:var(--teal);margin-bottom:3px">${brand}</div>` : ''}${lang === 'en' ? 'The latest information is shown from the teacher’s saved online update.' : 'সর্বশেষ তথ্য শিক্ষকের সংরক্ষিত অনলাইন আপডেট থেকে দেখানো হচ্ছে।'}</footer>`;
}
function checklistHtml(snapshot, lang) { return renderChecklistHtml(snapshot, lang, t(lang, 'noData')); }
function progressHtml(snapshot, lang) { return renderProgressHtml(snapshot, lang, t(lang, 'noData')); }
function routineHtml(snapshot, lang) {
  const space = snapshot.workspace || {}, routine = (space.routines || []).find(item => item.id === space.activeRoutineId) || (space.routines || [])[0];
  if (!routine) return `<p class="guardian-empty">${t(lang, 'noData')}</p>`;
  return `<article class="guardian-routine-card"><h3>${safe(routine.name)}</h3><div class="guardian-routine-grid">${Object.entries(routine.days || {}).map(([day, subjects]) => `<div><b>${safe(displayBuiltIn(day, lang))}</b><span>${(subjects || []).map(subject => safe(displayBuiltIn(subject, lang))).join(' · ') || '—'}</span></div>`).join('')}</div></article>`;
}
function examsHtml(snapshot, lang) { return renderExamsHtml(snapshot, lang, t(lang, 'noData')); }
function weeklyHtml(snapshot, monthId, weekKey, lang) { return renderWeeklyHtml(snapshot, monthId, weekKey, lang, t(lang, 'week'), t(lang, 'noData')); }
function buildUpdateCardHtml(update, isSeen, lang) {
  const tags = concernLabels(update.tags, lang);
  const isNote = update.kind === 'note' || !tags.length;
  const dateBadge = update.dateIso ? ` (${safe(formatShortDayDate(update.dateIso, lang))})` : '';
  return `<article class="guardian-alert ${isNote ? 'is-note' : ''} ${isSeen ? 'seen' : 'unseen'}" data-update-id="${safe(update.id)}" data-month="${safe(update.monthId)}" data-week="${safe(update.weekKey)}"><div><p>${safe(displayBuiltIn(update.day, lang))}${dateBadge} · ${safe(displayBuiltIn(update.subject, lang))}</p><h3>${isNote ? t(lang, 'teacherNote') : t(lang, 'concern')}</h3>${tags.length ? `<div class="guardian-alert-tags">${tags.map(label => `<span>${safe(label)}</span>`).join('')}</div>` : ''}${update.note ? `<p class="guardian-alert-note">${safe(update.note)}</p>` : ''}</div><div class="guardian-alert-actions">${isSeen ? '' : `<button type="button" class="guardian-mark-seen-btn" data-mark-seen="${safe(update.id)}">${t(lang, 'markRead')}</button>`}<button type="button" data-open-week="${safe(update.id)}">${t(lang, 'openReport')}</button></div></article>`;
}
function updateCards(snapshot, token, seen, lang, { persistPruned = false } = {}) {
  const { unread, readRecent, prunedSeenIds } = partitionGuardianUpdates(snapshot.updates || [], seen, { maxReadAgeDays: 30, maxReadItems: 25 });
  if (persistPruned && token && prunedSeenIds.length !== seen.length && seen.every(id => !unread.some(u => u.id === id))) {
    saveSeen(token, prunedSeenIds);
  }
  if (!unread.length && !readRecent.length) return { html: `<p class="guardian-update-clear">${t(lang, 'clear')}</p>`, unreadCount: 0 };
  const unreadHtml = unread.length
    ? unread.map(u => buildUpdateCardHtml(u, false, lang)).join('')
    : `<p class="guardian-update-clear">${t(lang, 'allCaughtUp')}</p>`;
  const readDrawer = readRecent.length
    ? `<details class="guardian-read-history"><summary><span>🕒 ${t(lang, 'older30d')}</span><b>${readRecent.length}</b></summary><div class="guardian-read-history-list">${readRecent.map(u => buildUpdateCardHtml(u, true, lang)).join('')}</div></details>`
    : '';
  return { html: `${unreadHtml}${readDrawer}`, unreadCount: unread.length };
}
function syncNativeGuardianBridgeState() {
  try {
    if (typeof globalThis.SPTNativeSyncGuardianState !== 'function') return;
    const index = accessIndex();
    const cache = readGuardianCache();
    let totalUnread = 0;
    let latestUnread = null;
    const rooms = [];
    for (const item of index) {
      const rec = cache[item.token];
      const snap = rec?.snapshot;
      const seen = seenUpdates(item.token);
      const updates = snap?.updates || [];
      const { unread } = partitionGuardianUpdates(updates, seen, { maxReadAgeDays: 30, maxReadItems: 25 });
      totalUnread += unread.length;
      if (!latestUnread && unread.length) {
        const u = unread[0];
        latestUnread = {
          studentName: snap?.student?.name || '',
          day: u.day || '',
          subject: u.subject || '',
          note: u.note || '',
          id: u.id || ''
        };
      }
      rooms.push({
        token: item.token,
        studentName: snap?.student?.name || '',
        seenIds: seen.slice(0, 60),
        latestUpdateId: updates[0]?.id || ''
      });
    }
    const lang = portalLocale();
    const en = lang === 'en';
    const title = totalUnread > 0
      ? (en ? `${totalUnread} guardian update${totalUnread > 1 ? 's' : ''}` : `${totalUnread}টি অভিভাবক আপডেট`)
      : (rooms.length ? (en ? 'Guardian status: All clear' : 'অভিভাবক অবস্থা: সব স্বাভাবিক') : (en ? 'Student Progress' : 'শিক্ষার্থীর অগ্রগতি'));
    const body = latestUnread
      ? `${latestUnread.studentName ? `${latestUnread.studentName} · ` : ''}${displayBuiltIn(latestUnread.day, lang)} · ${displayBuiltIn(latestUnread.subject, lang)}${latestUnread.note ? ` — ${latestUnread.note}` : ''}`
      : (rooms.length ? (en ? `${rooms.length} linked student${rooms.length > 1 ? 's' : ''} · No unread alerts` : `${rooms.length} জন শিক্ষার্থী সংযুক্ত · নতুন সতর্কতা নেই`) : (en ? 'Tap to open workspace' : 'কর্মক্ষেত্র খুলতে ট্যাপ করুন'));
    const refreshToken = String(auth?.currentUser?.refreshToken || '').trim();
    globalThis.SPTNativeSyncGuardianState({
      projectId: FIREBASE_CONFIG.projectId,
      rooms,
      unreadCount: totalUnread,
      title,
      body,
      refreshToken,
      updatedAt: Date.now()
    });
  } catch { /* ignore native bridge sync failure */ }
}
function accessIndex() { try { return JSON.parse(localStorage.getItem(ACCESS_INDEX_KEY) || '[]'); } catch { return []; } }
function saveAccessIndex(items) { safeLocalStorageSet(ACCESS_INDEX_KEY, JSON.stringify(items)); syncNativeGuardianBridgeState(); }
function seenUpdates(token) { try { return JSON.parse(localStorage.getItem(`spt-guardian-seen-${token}`) || '[]'); } catch { return []; } }
function saveSeen(token, updates) { safeLocalStorageSet(`spt-guardian-seen-${token}`, JSON.stringify([...new Set(updates)])); syncNativeGuardianBridgeState(); }
function portalLocale() { return localStorage.getItem(PORTAL_LANGUAGE_KEY) === 'en' ? 'en' : 'bn'; }
function setPortalLocale(next) { safeLocalStorageSet(PORTAL_LANGUAGE_KEY, next); }

function readGuardianCache() {
  try { return JSON.parse(localStorage.getItem(GUARDIAN_CACHE_KEY) || '{}') || {}; } catch { return {}; }
}
function saveGuardianCacheEntry(token, entryData) {
  if (!token || !entryData?.snapshot) return;
  try {
    const cache = readGuardianCache();
    cache[token] = { updatedAt: entryData.updatedAt || entryData.snapshot.updatedAt || Date.now(), snapshot: entryData.snapshot, inviteId: entryData.inviteId || '' };
    safeLocalStorageSet(GUARDIAN_CACHE_KEY, JSON.stringify(cache));
    syncNativeGuardianBridgeState();
  } catch { /* ignore quota */ }
}
function readImportedReports() {
  try { return JSON.parse(localStorage.getItem(GUARDIAN_OFFLINE_REPORTS_KEY) || '[]'); } catch { return []; }
}
function saveImportedReports(items) {
  safeLocalStorageSet(GUARDIAN_OFFLINE_REPORTS_KEY, JSON.stringify(items.slice(0, 20)));
}
export function extractInviteIdFromInput(raw) {
  const txt = String(raw || '').trim();
  if (!txt) return '';
  const matchParam = txt.match(/[?&]guardianInvite=([A-Za-z0-9_-]+)/);
  if (matchParam) return matchParam[1];
  try {
    if (txt.includes('://')) {
      const u = new URL(txt);
      const qp = u.searchParams.get('guardianInvite');
      if (qp) return qp.trim();
    }
  } catch { /* ignore non-url */ }
  return /^[A-Za-z0-9_-]{4,64}$/.test(txt) ? txt : '';
}

async function ensureGuardianSession(sdk) {
  await firstAuthPromise.catch(() => null);
  if (sdk.auth.currentUser?.uid) return sdk.auth.currentUser;
  const cred = await sdk.fbAuth.signInAnonymously(sdk.auth);
  return cred.user;
}

async function markUpdateSeen(token, updateId) {
  const current = seenUpdates(token); if (current.includes(updateId)) return;
  saveSeen(token, [...current, updateId]);
  if (String(token || '').startsWith('offline-')) return;
  try {
    const sdk = await ensureFirebase();
    await ensureGuardianSession(sdk);
    await sdk.fbDb.addDoc(sdk.fbDb.collection(sdk.db, 'guardianViews', token, 'items'), { openedAt: sdk.fbDb.serverTimestamp(), updateId });
  } catch (error) { console.error(error); }
}
async function markAllUpdatesSeen(token, updateIds = []) {
  const nextIds = (updateIds || []).filter(Boolean);
  if (!nextIds.length) return;
  const current = seenUpdates(token);
  const adding = nextIds.filter(id => !current.includes(id));
  if (!adding.length) return;
  saveSeen(token, [...current, ...adding]);
  if (String(token || '').startsWith('offline-')) return;
  try {
    const sdk = await ensureFirebase();
    await ensureGuardianSession(sdk);
    await Promise.all(adding.slice(0, 15).map(updateId =>
      sdk.fbDb.addDoc(sdk.fbDb.collection(sdk.db, 'guardianViews', token, 'items'), { openedAt: sdk.fbDb.serverTimestamp(), updateId })
    ));
  } catch (error) { console.error(error); }
}
async function loadDeviceAccess() {
  const index = accessIndex(); const valid = [];
  const cache = readGuardianCache();
  if (!index.length) return valid;
  let onlineOk = false;
  try {
    const sdk = await ensureFirebase();
    await ensureGuardianSession(sdk);
    onlineOk = true;
    for (const item of index) {
      try {
        const snap = await sdk.fbDb.getDoc(sdk.fbDb.doc(sdk.db, 'guardianAccess', item.token));
        if (snap.exists()) {
          const rec = snap.data();
          saveGuardianCacheEntry(item.token, rec);
          valid.push({ ...item, record: rec });
        }
      } catch (_) {
        if (cache[item.token]) valid.push({ ...item, record: cache[item.token], cachedOffline: true });
      }
    }
    if (onlineOk && valid.length !== index.length && navigator.onLine) {
      saveAccessIndex(valid.map(({ inviteId, token }) => ({ inviteId, token })));
    }
  } catch (_) {
    index.forEach(item => {
      if (cache[item.token]) valid.push({ ...item, record: cache[item.token], cachedOffline: true });
    });
  }
  return valid;
}
function portalShell() {
  document.querySelector('.guardian-portal')?.remove();
  const shell = document.createElement('main'); shell.className = 'guardian-portal'; document.body.append(shell); return shell;
}
function updateBottomNavGuardianBadge(count) {
  const btn = document.querySelector('#appBottomNav [data-view="guardians"]');
  if (!btn) return;
  let badge = btn.querySelector('.bottom-nav-badge');
  if (count > 0) {
    if (!badge) {
      badge = document.createElement('b');
      badge.className = 'bottom-nav-badge';
      btn.append(badge);
    }
    badge.textContent = String(count);
  } else {
    badge?.remove();
  }
}
async function renderGuardianHub() {
  const shell = portalShell(), lang = portalLocale(), en = lang === 'en';
  const access = await loadDeviceAccess();
  const imported = readImportedReports();
  const onlineCards = access.map(({ token, record, cachedOffline }) => {
    const student = record.snapshot?.student || {};
    const unseen = partitionGuardianUpdates(record.snapshot?.updates || [], seenUpdates(token), { maxReadAgeDays: 30, maxReadItems: 25 }).unread.length;
    const subs = Array.isArray(student.subjects) ? student.subjects : [];
    return `<button class="guardian-child-card" data-open-child="${safe(token)}">${avatarUrl(student) ? `<img src="${safe(avatarUrl(student))}" alt="" data-avatar-img>` : '<div class="guardian-avatar-fallback">👤</div>'}<div><p>${safe([student.school, student.grade, student.group].filter(Boolean).join(' · '))}</p><h2>${safe(student.name || '—')}</h2><div class="guardian-subject-tags">${subs.slice(0, 3).map(subject => `<span>${safe(displayBuiltIn(subject, lang))}</span>`).join('')}${subs.length > 3 ? `<span>+${subs.length - 3}</span>` : ''}</div><small>${cachedOffline ? (en ? 'Offline cache · ' : 'অফলাইন ক্যাশ · ') : ''}${t(lang, 'latest')}: ${safe(dateText(record.updatedAt || record.snapshot?.updatedAt, lang))}</small></div>${unseen ? `<b class="guardian-unread-badge">${unseen} ${t(lang, 'newUpdate')}</b>` : ''}</button>`;
  }).join('');
  const offlineCards = imported.map(rep => {
    const student = rep.snapshot?.student || {};
    return `<div class="guardian-child-card is-imported"><button type="button" class="guardian-child-open" data-open-imported="${safe(rep.id)}"><div><p>${safe([student.school, student.grade, en ? 'Offline HTML' : 'অফলাইন HTML'].filter(Boolean).join(' · '))}</p><h2>${safe(student.name || '—')}</h2><small>${t(lang, 'latest')}: ${safe(dateText(rep.snapshot?.updatedAt || rep.importedAt, lang))}</small></div></button><button type="button" class="mini-add danger-lite" data-remove-imported="${safe(rep.id)}" aria-label="${en ? 'Remove' : 'মুছুন'}">✕</button></div>`;
  }).join('');

  shell.innerHTML = `<section class="guardian-portal-card guardian-entry-hub">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
      <button type="button" class="guardian-back" data-switch-role>← ${en ? 'Switch to Teacher Mode' : 'শিক্ষক মোডে ফিরুন'}</button>
      <div style="display:flex;align-items:center;gap:8px">
        <div class="language-choice-wrap"><button class="language-choice ${lang === 'bn' ? 'active' : ''}" data-portal-language="bn">বাংলা</button><button class="language-choice ${lang === 'en' ? 'active' : ''}" data-portal-language="en">EN</button></div>
      </div>
    </div>
    <header class="guardian-portal-top"><div><p class="portal-kicker">${en ? 'Guardian / Student (Read-Only)' : 'অভিভাবক ও শিক্ষার্থী মোড (শুধু দেখার জন্য)'}</p><h1>${t(lang, 'children')}</h1><p>${t(lang, 'privacy')}</p></div></header>
    <section class="guardian-entry-hero">
      <div><strong>${en ? 'Open teacher invite link or Room ID' : 'শিক্ষকের শেয়ার করা লিংক বা রুম আইডি দিয়ে খুলুন'}</strong><p class="guardian-empty" style="margin:3px 0 0">${en ? 'Paste the WhatsApp invite URL or Room ID (starts with i...)' : 'WhatsApp-এ পাওয়া লিংক অথবা রুম আইডি (i দিয়ে শুরু) এখানে পেস্ট করুন।'}</p></div>
      <div class="guardian-paste-row">
        <input id="guardianInviteInput" type="text" placeholder="${en ? 'Paste invite link or Room ID...' : 'লিংক বা রুম আইডি পেস্ট করুন...'}" />
        <button type="button" class="btn teal" data-open-invite-input>${en ? 'Open' : 'খুলুন'}</button>
      </div>
      <div class="guardian-import-row">
        <input type="file" id="guardianHtmlFileInput" accept=".html,.htm,text/html" hidden />
        <button type="button" class="mini-add" data-import-guardian-html>📄 ${en ? 'Import offline HTML report' : 'অফলাইন HTML রিপোর্ট ইমপোর্ট'}</button>
        <span class="guardian-empty">${en ? 'Works completely offline if the teacher sent you an .html file.' : 'শিক্ষক .html ফাইল পাঠালে ইন্টারনেট ছাড়াই ইমপোর্ট করে দেখা যাবে।'}</span>
      </div>
    </section>
    <section class="guardian-child-grid">${onlineCards}${offlineCards}${(!onlineCards && !offlineCards) ? `<p class="guardian-empty">${t(lang, 'noAccess')}</p>` : ''}</section>
    ${typeof globalThis.SPTNativePinWidget === 'function' ? `<div class="guardian-widget-pin-bar"><span>📌 ${en ? 'Keep unread student alerts right on your phone home screen' : 'হোম স্ক্রিনে সরাসরি অভিভাবক আপডেট উইজেট রাখুন'}</span><button type="button" data-pin-widget>${en ? 'Add Home Widget' : 'উইজেট যোগ করুন'}</button></div>` : ''}
    ${contactFooter(lang)}
  </section>`;

  syncNativeGuardianBridgeState();
  shell.querySelectorAll('img[data-avatar-img]').forEach(img => img.addEventListener('error', () => img.remove()));
  globalThis.SPTNativeRequestNotifyPermission?.();
  shell.querySelector('[data-pin-widget]')?.addEventListener('click', async () => {
    try {
      const ok = await globalThis.SPTNativePinWidget?.();
      toast(ok
        ? (en ? 'Confirm widget placement on your home screen.' : 'হোম স্ক্রিনে উইজেট বসানোর অনুরোধ পাঠানো হয়েছে।')
        : (en ? 'Long-press your home screen → Widgets → Student Progress.' : 'হোম স্ক্রিনে চেপে ধরে Widgets থেকে শিক্ষার্থীর অগ্রগতি যোগ করুন।'));
    } catch (_) {}
  });
  shell.querySelector('[data-switch-role]').onclick = () => {
    document.querySelector('.guardian-portal')?.remove();
    if (window.SPTEntry?.showRoleGate) window.SPTEntry.showRoleGate();
    else { localStorage.removeItem('spt-teacher-entry-mode-v1'); location.reload(); }
  };
  shell.querySelectorAll('[data-portal-language]').forEach(button => button.onclick = () => { setPortalLocale(button.dataset.portalLanguage); renderGuardianHub(); });
  shell.querySelector('[data-open-invite-input]').onclick = () => {
    const raw = shell.querySelector('#guardianInviteInput')?.value || '';
    const id = extractInviteIdFromInput(raw);
    if (!id) {
      alert(en ? 'Please paste a valid teacher invite link or Room ID.' : 'সঠিক শিক্ষকের ইনভাইট লিংক বা রুম আইডি দিন।');
      return;
    }
    guardianPortal(id);
  };
  const fileInput = shell.querySelector('#guardianHtmlFileInput');
  shell.querySelector('[data-import-guardian-html]').onclick = () => fileInput?.click();
  fileInput?.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const snap = parseOfflineGuardianHtml(text);
      if (!snap) {
        alert(en ? 'This HTML file is not a valid offline guardian report.' : 'এই HTML ফাইলটি সঠিক অফলাইন অভিভাবক রিপোর্ট নয়।');
        return;
      }
      const existing = readImportedReports().filter(r => r.snapshot?.student?.id !== snap.student?.id);
      const rec = { id: `offline-${snap.student?.id || Date.now()}`, importedAt: Date.now(), fileName: file.name, snapshot: snap };
      saveImportedReports([rec, ...existing]);
      renderGuardianWorkspace(rec.id, { updatedAt: snap.updatedAt || rec.importedAt, snapshot: snap }, { offlineImported: true });
    } catch (err) {
      console.error(err);
      alert(en ? 'Could not read that HTML file.' : 'HTML ফাইলটি পড়া যায়নি।');
    } finally {
      fileInput.value = '';
    }
  });
  shell.querySelectorAll('[data-open-child]').forEach(button => button.onclick = async () => { const entry = access.find(item => item.token === button.dataset.openChild); if (entry) renderGuardianWorkspace(entry.token, entry.record); });
  shell.querySelectorAll('[data-open-imported]').forEach(button => button.onclick = () => { const rec = imported.find(item => item.id === button.dataset.openImported); if (rec) renderGuardianWorkspace(rec.id, { updatedAt: rec.snapshot?.updatedAt || rec.importedAt, snapshot: rec.snapshot }, { offlineImported: true }); });
  shell.querySelectorAll('[data-remove-imported]').forEach(button => button.onclick = () => {
    saveImportedReports(readImportedReports().filter(item => item.id !== button.dataset.removeImported));
    renderGuardianHub();
  });
}
function renderGuardianWorkspace(token, initialRecord, options = {}) {
  const shell = document.querySelector('.guardian-portal'); if (!shell) return;
  stopGuardianLive?.();
  stopGuardianLive = null;
  let record = initialRecord;
  const previewMode = Boolean(options.previewMode);
  const previewStudentId = options.studentId || record?.snapshot?.student?.id || '';
  const safeReturnUrl = safeSameOriginUrl(options.backUrl || '');
  const lang = portalLocale();
  let view = 'weekly';
  const initSnap = record.snapshot || {}, initMonths = initSnap.workspace?.months || [];
  const selected = { month: initSnap.workspace?.activeMonthId || initMonths[initMonths.length - 1]?.id || '', week: '' };
  const initialMonth = initMonths.find(item => item.id === selected.month) || initMonths[initMonths.length - 1]; selected.month = initialMonth?.id || ''; selected.week = initialMonth?.weeks?.[initialMonth.weeks.length - 1] || '';

  const draw = () => {
    if (!document.body.contains(shell)) { stopGuardianLive?.(); stopGuardianLive = null; return; }
    const snapshot = record.snapshot || {};
    const months = snapshot.workspace?.months || [];
    const student = snapshot.student || {}, month = months.find(item => item.id === selected.month) || months[0], seen = seenUpdates(token), updates = snapshot.updates || [];
    if (month && (!selected.week || !(month.weeks || []).includes(selected.week))) {
      selected.month = month.id;
      selected.week = month.weeks?.[month.weeks.length - 1] || '';
    }
    const monthStarts = resolveMonthWeekStarts(month);
    const panels = { weekly: weeklyHtml(snapshot, selected.month, selected.week, lang), routine: routineHtml(snapshot, lang), checklist: checklistHtml(snapshot, lang), progress: progressHtml(snapshot, lang), exams: examsHtml(snapshot, lang) };
    const verText = safe(snapshot.sourceVersion || (lang === 'en' ? 'local' : 'স্থানীয়'));
    const previewBanner = previewMode ? `<div class="guardian-preview-ribbon"><span>🧪 ${lang === 'en' ? `Guardian Preview (${verText}) — read-only parent view` : `অভিভাবক ভিউ প্রিভিউ (${verText}) — পিতামাতা ঠিক এই স্ক্রিনটি দেখতে পাবেন`}</span><div style="display:flex;gap:6px;flex-wrap:wrap"><button type="button" class="mini-add" data-preview-download="${safe(previewStudentId)}">${lang === 'en' ? '📄 Download HTML' : '📄 HTML ডাউনলোড'}</button><button type="button" class="btn teal" data-preview-exit>${lang === 'en' ? '← Back to teacher dashboard' : '← শিক্ষক ড্যাশবোর্ডে ফিরুন'}</button></div></div>` : '';
    const gradeText = student.grade ? (lang === 'en' ? `Class ${student.grade}` : `শ্রেণি ${student.grade}`) : '';
    const scorecardBlock = renderScorecardHtml(snapshot, lang);
    const updatesView = updateCards(snapshot, token, seen, lang, { persistPruned: !previewMode });
    const unreadIds = partitionGuardianUpdates(updates, seen, { maxReadAgeDays: 30, maxReadItems: 25 }).unread.map(u => u.id);
    const prof = snapshot.profile || {};
    const brandText = [prof.coachingName, prof.name && prof.coachingName !== prof.name ? prof.name : (!prof.coachingName ? prof.name : ''), prof.phone].filter(Boolean).join(' · ');
    const brandChip = brandText ? `<small class="guardian-brand-chip" style="display:block;color:var(--teal);font-weight:700;margin-top:2px;">🏫 ${safe(brandText)}</small>` : '';
    shell.innerHTML = `<section class="guardian-portal-card guardian-workspace">${previewBanner}<header class="guardian-workspace-head"><button class="guardian-back" type="button" data-back-children>← ${previewMode ? (lang === 'en' ? 'Exit guardian preview' : 'প্রিভিউ বন্ধ করুন') : t(lang, 'back')}</button><div class="guardian-portal-top"><div class="guardian-identity">${avatarUrl(student) ? `<img src="${safe(avatarUrl(student))}" alt="">` : ''}<div><p class="portal-kicker">${t(lang, 'viewOnly')}</p><h1>${safe(student.name || '—')}</h1>${brandChip}<p>${safe([student.school, gradeText, student.group].filter(Boolean).join(' · '))}</p><small>${t(lang, 'latest')}: ${safe(dateText(record.updatedAt || snapshot.updatedAt, lang))}</small></div></div><div class="language-choice-wrap"><button class="language-choice ${lang === 'bn' ? 'active' : ''}" data-portal-language="bn">বাংলা</button><button class="language-choice ${lang === 'en' ? 'active' : ''}" data-portal-language="en">EN</button></div></div><p class="guardian-readonly-chip">${t(lang, 'privacy')}</p></header>${scorecardBlock}<section class="guardian-update-section"><header><div><p>${t(lang, 'updates')}</p><h2>${t(lang, 'concern')}</h2></div><div class="guardian-alert-head-meta"><small>${updatesView.unreadCount} ${t(lang, 'newUpdate')}</small>${updatesView.unreadCount > 1 ? `<button type="button" class="guardian-mark-all-btn" data-mark-all-seen>${t(lang, 'markAllRead')}</button>` : ''}</div></header>${updatesView.html}</section><nav class="guardian-report-tabs" aria-label="Guardian report sections">${[['weekly', t(lang, 'weekly')], ['routine', t(lang, 'routine')], ['checklist', t(lang, 'checklist')], ['progress', t(lang, 'progress')], ['exams', t(lang, 'exams')]].map(([id, label]) => `<button class="${view === id ? 'active' : ''}" data-guardian-view="${id}">${label}</button>`).join('')}</nav><section class="guardian-workspace-panel">${view === 'weekly' ? `<div class="guardian-history-controls"><label>${t(lang, 'month')}<select data-guardian-month>${months.map(item => `<option value="${safe(item.id)}" ${item.id === month?.id ? 'selected' : ''}>${safe(displayBuiltIn(item, lang))}</option>`).join('')}</select></label><label>${t(lang, 'week')}<select data-guardian-week>${(month?.weeks || []).map((key, index) => { const wr = monthStarts?.[index] ? ` (${formatWeekDateRange(monthStarts[index], lang)})` : ''; return `<option value="${safe(key)}" ${key === selected.week ? 'selected' : ''}>${t(lang, 'week')} ${index + 1}${safe(wr)}</option>`; }).join('')}</select></label></div>` : ''}${panels[view]}</section>${contactFooter(lang, prof)}</section>`;
    const exitPreview = () => {
      stopGuardianLive?.();
      stopGuardianLive = null;
      if (safeReturnUrl) { location.href = safeReturnUrl; return; }
      shell.remove();
      const u = new URL(location.href);
      u.searchParams.delete('previewGuardian');
      history.replaceState(null, '', u);
      if (!document.querySelector('#appMain')?.children.length) dashboard()?.render?.();
    };
    shell.querySelector('[data-preview-exit]')?.addEventListener('click', exitPreview);
    shell.querySelector('[data-preview-download]')?.addEventListener('click', () => {
      if (previewStudentId) downloadOfflineGuardianHtml(previewStudentId, lang);
    });
    shell.querySelector('[data-back-children]').onclick = () => { stopGuardianLive?.(); stopGuardianLive = null; previewMode ? exitPreview() : renderGuardianHub(); };
    shell.querySelectorAll('[data-portal-language]').forEach(button => button.onclick = () => { setPortalLocale(button.dataset.portalLanguage); renderGuardianWorkspace(token, record, options); });
    shell.querySelectorAll('[data-guardian-view]').forEach(button => button.onclick = () => { view = button.dataset.guardianView; draw(); });
    shell.querySelector('[data-guardian-month]')?.addEventListener('change', event => { selected.month = event.target.value; const found = months.find(item => item.id === selected.month); selected.week = found?.weeks?.[found.weeks.length - 1] || ''; draw(); });
    shell.querySelector('[data-guardian-week]')?.addEventListener('change', event => { selected.week = event.target.value; draw(); });
    shell.querySelector('[data-mark-all-seen]')?.addEventListener('click', async () => {
      await markAllUpdatesSeen(token, unreadIds);
      draw();
    });
    shell.querySelectorAll('[data-mark-seen]').forEach(button => button.onclick = async () => {
      const uid = button.dataset.markSeen;
      if (!uid) return;
      await markUpdateSeen(token, uid);
      draw();
    });
    shell.querySelectorAll('[data-open-week]').forEach(button => button.onclick = async () => { const update = updates.find(item => item.id === button.dataset.openWeek); if (!update) return; if (!previewMode) await markUpdateSeen(token, update.id); selected.month = update.monthId; selected.week = update.weekKey; view = 'weekly'; draw(); });
  };
  draw();
  syncNativeGuardianBridgeState();
  shell.querySelectorAll('img[data-avatar-img]').forEach(img => img.addEventListener('error', () => img.remove()));
  if (!previewMode) globalThis.SPTNativeRequestNotifyPermission?.();

  if (!previewMode && !options.offlineImported && token && !String(token).startsWith('offline-') && navigator.onLine) {
    ensureFirebase().then(async sdk => {
      if (!document.body.contains(shell)) return;
      await ensureGuardianSession(sdk);
      if (!document.body.contains(shell)) return;
      stopGuardianLive = sdk.fbDb.onSnapshot(sdk.fbDb.doc(sdk.db, 'guardianAccess', token), snap => {
        if (!snap.exists()) return;
        const fresh = snap.data();
        const prevSeen = seenUpdates(token);
        const oldIds = new Set((record?.snapshot?.updates || []).map(u => u.id));
        const arriving = (fresh?.snapshot?.updates || []).filter(u => !oldIds.has(u.id) && !prevSeen.includes(u.id));
        record = fresh;
        saveGuardianCacheEntry(token, fresh);
        draw();
        if (arriving.length) {
          const newest = arriving[0];
          const msg = `${fresh.snapshot?.student?.name || ''}: ${newest.day} · ${newest.subject}`;
          toast(portalLocale() === 'en' ? `🔔 New update: ${msg}` : `🔔 নতুন আপডেট: ${msg}`);
          globalThis.SPTNativeNotify?.({
            title: fresh.snapshot?.student?.name || 'অভিভাবক আপডেট',
            body: `${newest.day} · ${newest.subject}${newest.note ? ` — ${newest.note}` : ''}`
          });
        }
      }, () => {});
    }).catch(() => {});
  }
}

function previewGuardian(studentId, backUrl = '') {
  const snap = buildGuardianSnapshot(studentId, full());
  if (!snap) {
    toast(teacherLocale() === 'en' ? 'Open or add a weekly/checklist record first to preview Guardian view.' : 'অভিভাবক ভিউ দেখতে আগে এই শিক্ষার্থীর কর্মক্ষেত্র খুলুন বা অন্তত একটি পাঠ লিখুন।', 'error');
    return false;
  }
  portalShell();
  renderGuardianWorkspace(`preview-${studentId}`, { updatedAt: snap.updatedAt, snapshot: snap }, { previewMode: true, studentId, backUrl: safeSameOriginUrl(backUrl) });
  return true;
}

const roomUrl = inviteIdVal => {
  const base = (globalThis.Capacitor?.isNativePlatform?.() && location.hostname === 'localhost')
    ? 'https://robiul20202090.github.io/student-progress-tracker/'
    : new URL('./index.html', location.href).href;
  return `${base}?guardianInvite=${encodeURIComponent(inviteIdVal)}`;
};
async function createOrGetRoom(studentId) {
  if (!user) throw new Error('sign-in-required');
  const sdk = await ensureFirebase();
  const dash = dashboard();
  const state = dash?.getState?.();
  const st = (state?.students || []).find(s => s.id === studentId);
  if (!st) throw new Error('student-not-found');
  if (st.room?.inviteId) return roomUrl(st.room.inviteId);
  const newInviteId = randomId('i');
  const code = String(Math.floor(1e5 + Math.random() * 9e5));
  await sdk.fbDb.setDoc(sdk.fbDb.doc(sdk.db, 'guardianInvites', newInviteId), { ownerUid: user.uid, studentId, active: true, createdAt: sdk.fbDb.serverTimestamp() });
  st.room = { inviteId: newInviteId, code, active: true, createdAt: Date.now() };
  dash.setState(state);
  await push();
  return roomUrl(newInviteId);
}
async function guardianPortal(inviteId) {
  const shell = portalShell();
  const direct = accessIndex().find(item => item.inviteId === inviteId);
  const lang = portalLocale(), en = lang === 'en';
  const backHubBtn = `<button class="guardian-back" type="button" data-back-hub>← ${en ? 'Back to Guardian Hub' : 'অভিভাবক হাব-এ ফিরুন'}</button>`;
  const wireBackHub = () => shell.querySelector('[data-back-hub]')?.addEventListener('click', () => {
    localStorage.removeItem(GUARDIAN_LAST_INVITE_KEY);
    renderGuardianHub();
  });
  let sdk;
  let guardianUser = null;
  try {
    sdk = await ensureFirebase();
    guardianUser = await ensureGuardianSession(sdk);
    localStorage.setItem(GUARDIAN_LAST_INVITE_KEY, inviteId);
  } catch (error) {
    console.error(error);
    const anonBlocked = String(error?.code || '').includes('admin-restricted-operation') || String(error?.code || '').includes('operation-not-allowed');
    if (anonBlocked) localStorage.removeItem(GUARDIAN_LAST_INVITE_KEY);
    shell.innerHTML = `<section class="guardian-portal-card">${backHubBtn}<h1>${t(lang, 'room')}</h1><p class="guardian-warning">${anonBlocked ? (en ? 'Anonymous guardian sign-in is not enabled in Firebase Console yet.' : 'Firebase Console-এ Anonymous অ্যাক্সেস এখনো চালু করা হয়নি।') : (en ? 'Please connect to the internet once to open the online guardian room.' : 'অনলাইন অভিভাবক রুম খুলতে একবার ইন্টারনেট সংযোগ চালু করুন।')}</p></section>`;
    wireBackHub();
    return;
  }
  if (direct) {
    try {
      const access = await sdk.fbDb.getDoc(sdk.fbDb.doc(sdk.db, 'guardianAccess', direct.token));
      if (access.exists() && access.data()?.inviteId === inviteId) {
        saveGuardianCacheEntry(direct.token, access.data());
        return renderGuardianWorkspace(direct.token, access.data());
      }
    } catch (_) {}
  }
  shell.innerHTML = `<section class="guardian-portal-card">${backHubBtn}<header class="guardian-portal-top"><div><p class="portal-kicker">${t(lang, 'room')}</p><h1>${en ? 'Student guardian access' : 'শিক্ষার্থী অভিভাবক প্রবেশ'}</h1></div><div class="language-choice-wrap"><button class="language-choice ${lang === 'bn' ? 'active' : ''}" data-portal-language="bn">বাংলা</button><button class="language-choice ${lang === 'en' ? 'active' : ''}" data-portal-language="en">EN</button></div></header><div id="guardianPortalContent"></div>${contactFooter(lang)}</section>`;
  wireBackHub();
  shell.querySelectorAll('[data-portal-language]').forEach(button => button.onclick = () => { setPortalLocale(button.dataset.portalLanguage); guardianPortal(inviteId); });
  const outlet = shell.querySelector('#guardianPortalContent'); let invite;
  try { const snap = await sdk.fbDb.getDoc(sdk.fbDb.doc(sdk.db, 'guardianInvites', inviteId)); invite = snap.exists() ? snap.data() : null; } catch (error) { console.error(error); }
  if (!invite?.active) { localStorage.removeItem(GUARDIAN_LAST_INVITE_KEY); outlet.innerHTML = `<p class="guardian-warning">${t(lang, 'noAccess')}</p>`; return; }
  const requestKey = `spt-guardian-request-${inviteId}`;
  const requestId = localStorage.getItem(requestKey);
  if (!requestId) {
    outlet.innerHTML = `<p>${lang === 'en' ? 'Request access to this read-only student workspace.' : 'এই শুধুমাত্র দেখার শিক্ষার্থী কর্মক্ষেত্রের অনুমতি চান।'}</p><p class="guardian-warning">${t(lang, 'help')}</p><label>${t(lang, 'name')}<input id="guardianName" maxlength="80" autocomplete="name"></label><label>${lang === 'en' ? 'Relationship (optional)' : 'সম্পর্ক (ঐচ্ছিক)'}<select id="guardianRelationship"><option value="">${lang === 'en' ? 'Not specified' : 'উল্লেখ নেই'}</option><option value="mother">${lang === 'en' ? 'Mother' : 'মা'}</option><option value="father">${lang === 'en' ? 'Father' : 'বাবা'}</option><option value="guardian">${lang === 'en' ? 'Guardian' : 'অভিভাবক'}</option><option value="other">${lang === 'en' ? 'Other' : 'অন্যান্য'}</option></select></label><button class="btn teal" id="guardianRequest">${t(lang, 'request')}</button>`;
    outlet.querySelector('#guardianRequest').onclick = async () => { try { const guardianName = outlet.querySelector('#guardianName').value.trim(), relationship = outlet.querySelector('#guardianRelationship').value; if (!guardianName) return; const activeUser = await ensureGuardianSession(sdk); const ref = await sdk.fbDb.addDoc(sdk.fbDb.collection(sdk.db, 'guardianRequests', inviteId, 'items'), { guardianName, relationship, requesterUid: activeUser.uid, state: 'pending', requestedAt: sdk.fbDb.serverTimestamp() }); localStorage.setItem(requestKey, ref.id); guardianPortal(inviteId); } catch (error) { console.error(error); alert(lang === 'en' ? 'Could not send request. Please try again.' : 'অনুরোধ পাঠানো যায়নি। আবার চেষ্টা করুন।'); } };
    return;
  }
  outlet.innerHTML = `<p class="guardian-warning">${t(lang, 'pending')}</p>`;
  stopGuardianRequest?.();
  stopGuardianRequest = sdk.fbDb.onSnapshot(sdk.fbDb.doc(sdk.db, 'guardianRequests', inviteId, 'items', requestId), async snap => {
    try {
      const request = snap.data(); if (!request) return;
      if (request.state === 'rejected' || request.state === 'revoked') { outlet.innerHTML = `<p class="guardian-warning">${t(lang, 'rejected')}</p>`; return; }
      if (request.state === 'approved' && request.accessToken) {
        const access = await sdk.fbDb.getDoc(sdk.fbDb.doc(sdk.db, 'guardianAccess', request.accessToken));
        if (!access.exists()) return;
        const all = accessIndex().filter(item => item.inviteId !== inviteId);
        saveAccessIndex([...all, { inviteId, token: request.accessToken }]);
        stopGuardianRequest?.();
        renderGuardianWorkspace(request.accessToken, access.data());
      }
    } catch (error) { console.error(error); }
  }, error => console.error(error));
}

async function pushGuardianSnapshots() {
  if (!user) return;
  const sdk = await ensureFirebase();
  const payload = full();
  if (!payload) return;
  const access = await sdk.fbDb.getDocs(sdk.fbDb.query(sdk.fbDb.collection(sdk.db, 'guardianAccess'), sdk.fbDb.where('ownerUid', '==', user.uid)));
  if (access.empty) return;
  const batch = sdk.fbDb.writeBatch(sdk.db);
  access.docs.forEach(item => {
    const current = item.data(), snapshot = buildGuardianSnapshot(current.studentId, payload);
    if (snapshot) batch.update(item.ref, { snapshot, updatedAt: sdk.fbDb.serverTimestamp() });
  });
  await batch.commit();
}
async function approveGuardianRequest(inviteId, requestId) {
  if (!user) return;
  try {
    const sdk = await ensureFirebase();
    const inviteSnap = await sdk.fbDb.getDoc(sdk.fbDb.doc(sdk.db, 'guardianInvites', inviteId)), invite = inviteSnap.data();
    if (!invite || invite.ownerUid !== user.uid) return;
    const token = randomId('g'), batch = sdk.fbDb.writeBatch(sdk.db), requestRef = sdk.fbDb.doc(sdk.db, 'guardianRequests', inviteId, 'items', requestId);
    const reqSnap = await sdk.fbDb.getDoc(requestRef);
    const requesterUid = String(reqSnap.data()?.requesterUid || '').trim();
    const accessDoc = { ownerUid: user.uid, studentId: invite.studentId, inviteId, requestId, snapshot: publicSnapshot(invite.studentId), createdAt: sdk.fbDb.serverTimestamp(), updatedAt: sdk.fbDb.serverTimestamp() };
    if (requesterUid) accessDoc.guardianUid = requesterUid;
    batch.set(sdk.fbDb.doc(sdk.db, 'guardianAccess', token), accessDoc);
    batch.update(requestRef, { state: 'approved', accessToken: token, approvedAt: sdk.fbDb.serverTimestamp() }); await batch.commit();
    toast(teacherLocale() === 'en' ? 'Guardian request approved.' : 'অভিভাবকের অনুরোধ অনুমোদন হয়েছে।');
    guardianManager();
  } catch (error) { console.error(error); toast(teacherLocale() === 'en' ? 'Could not approve request.' : 'অনুরোধ অনুমোদন করা যায়নি।', 'error'); }
}
async function rejectGuardianRequest(inviteId, requestId) {
  if (!user) return;
  try {
    const sdk = await ensureFirebase();
    await sdk.fbDb.updateDoc(sdk.fbDb.doc(sdk.db, 'guardianRequests', inviteId, 'items', requestId), { state: 'rejected', rejectedAt: sdk.fbDb.serverTimestamp() });
    guardianManager();
  } catch (error) { console.error(error); toast(teacherLocale() === 'en' ? 'Action failed.' : 'কাজটি সম্পন্ন হয়নি।', 'error'); }
}
async function revokeGuardianAccess(inviteId, requestId, token) {
  if (!user) return;
  try {
    const sdk = await ensureFirebase();
    const batch = sdk.fbDb.writeBatch(sdk.db);
    if (token) batch.delete(sdk.fbDb.doc(sdk.db, 'guardianAccess', token));
    batch.update(sdk.fbDb.doc(sdk.db, 'guardianRequests', inviteId, 'items', requestId), { state: 'revoked', revokedAt: sdk.fbDb.serverTimestamp(), accessToken: null });
    await batch.commit();
    guardianManager();
  } catch (error) { console.error(error); toast(teacherLocale() === 'en' ? 'Could not revoke device.' : 'ডিভাইস বাতিল করা যায়নি।', 'error'); }
}
async function endGuardianRoom(inviteId, studentId) {
  if (!user || !confirm(teacherLocale() === 'en' ? 'End this guardian room and remove all approved devices?' : 'এই অভিভাবক রুম শেষ করে সব অনুমোদিত ডিভাইস বাতিল করবেন?')) return;
  try {
    const sdk = await ensureFirebase();
    const access = await sdk.fbDb.getDocs(sdk.fbDb.query(sdk.fbDb.collection(sdk.db, 'guardianAccess'), sdk.fbDb.where('ownerUid', '==', user.uid))), batch = sdk.fbDb.writeBatch(sdk.db);
    batch.update(sdk.fbDb.doc(sdk.db, 'guardianInvites', inviteId), { active: false, endedAt: sdk.fbDb.serverTimestamp() });
    access.docs.filter(item => item.data().inviteId === inviteId).forEach(item => batch.delete(item.ref));
    await batch.commit();
    const state = dashboard()?.getState?.(), student = state?.students?.find(item => item.id === studentId);
    if (student) { student.room = null; dashboard().setState(state); }
    guardianManager();
  } catch (error) { console.error(error); toast(teacherLocale() === 'en' ? 'Could not end guardian room.' : 'অভিভাবক রুম শেষ করা যায়নি।', 'error'); }
}
async function guardianManager() {
  const seq = ++managerSeq;
  const target = document.querySelector('#appMain'); if (!target || !user) return;
  const state = dashboard()?.getState?.(), rooms = (state?.students || []).filter(student => student.room?.inviteId);
  if (!rooms.length) {
    target.querySelector('#onlineGuardianManager')?.remove();
    const localPending = (state?.requests || []).filter(r => r.status === 'pending').length;
    const card = target.querySelector('[data-guardian-pending-count]') || target.querySelector('.launch-card.ochre .launch-top strong');
    if (card) card.textContent = String(localPending);
    updateBottomNavGuardianBadge(localPending);
    return;
  }
  const lang = teacherLocale(), en = lang === 'en';
  let sdk;
  try { sdk = await ensureFirebase(); } catch { return; }
  if (seq !== managerSeq) return;
  const chunks = [], pending = [];
  for (const student of rooms) {
    const inviteId = student.room.inviteId;
    try {
      const requestSnap = await sdk.fbDb.getDocs(sdk.fbDb.collection(sdk.db, 'guardianRequests', inviteId, 'items'));
      if (seq !== managerSeq) return;
      const rows = requestSnap.docs.map(item => ({ id: item.id, ...item.data() }));
      pending.push(...rows.filter(row => row.state === 'pending').map(row => ({ ...row, inviteId, studentName: student.name, roomCode: student.room.code || '' })));
      const activeRows = rows.filter(row => row.state === 'approved');
      const archivedRows = rows.filter(row => row.state === 'rejected' || row.state === 'revoked');
      const roomPendingCount = rows.filter(row => row.state === 'pending').length;
      const archivedHtml = archivedRows.length
        ? `<details class="guardian-rejected-history"><summary>${en ? `Previous rejected/revoked (${archivedRows.length})` : `পুরোনো বাতিল অনুরোধ (${archivedRows.length})`}</summary>${archivedRows.map(row => `<div class="request-row"><span>${safe((row.guardianName || '?').slice(0, 2))}</span><div><strong>${safe(row.guardianName || '—')}</strong><small>${safe([row.relationship, row.state].filter(Boolean).join(' · '))}</small></div></div>`).join('')}</details>`
        : '';
      chunks.push(`<article class="guardian-report-row"><strong>${safe(student.name)}</strong><small> · ${safe(student.room.code || '')}${roomPendingCount ? ` · ${en ? `${roomPendingCount} pending` : `${roomPendingCount}টি অপেক্ষমান`}` : ''}</small><div class="guardian-card-actions"><button class="mini-add" data-end-room="${safe(inviteId)}" data-student="${safe(student.id)}">${en ? 'End room' : 'রুম শেষ করুন'}</button></div>${activeRows.length ? activeRows.map(row => `<div class="request-row"><span>${safe((row.guardianName || '?').slice(0, 2))}</span><div><strong>${safe(row.guardianName || '—')}</strong><small>${safe([row.relationship, en ? 'approved' : 'অনুমোদিত'].filter(Boolean).join(' · '))}</small></div><button class="mini-add" data-revoke="${safe(inviteId)}" data-request="${safe(row.id)}" data-token="${safe(row.accessToken || '')}">${en ? 'Revoke device' : 'ডিভাইস বাতিল'}</button></div>`).join('') : `<p class="guardian-empty">${en ? 'No approved devices in this room yet.' : 'এই রুমে এখনও কোনো অনুমোদিত ডিভাইস নেই।'}</p>`}${archivedHtml}</article>`);
    } catch (error) { console.error(error); }
  }
  if (seq !== managerSeq) return;
  updateBottomNavGuardianBadge(pending.length);
  if (target.classList.contains('view-dashboard')) {
    const card = target.querySelector('[data-guardian-pending-count]') || target.querySelector('.launch-card.ochre .launch-top strong'); if (card) card.textContent = String(pending.length);
    const copyEl = target.querySelector('.launch-card.ochre p');
    if (copyEl) copyEl.textContent = pending.length ? (en ? `${pending.length} requests pending` : `${pending.length} টি অনুরোধ অপেক্ষায়`) : (en ? 'Review requests and shared rooms here' : 'অনুরোধ ও শেয়ার করা রুম এখানে দেখুন');
    const summary = target.querySelector('[data-guardian-pending-panel]') || target.querySelector('.dashboard-columns > .surface-panel:last-child');
    if (summary) summary.innerHTML = `<header><div><p>${en ? 'Guardians' : 'অভিভাবক'}</p><h2>${en ? 'Pending requests' : 'অপেক্ষমান অনুরোধ'}</h2></div><button class="text-button" data-view="guardians">${en ? 'View all →' : 'সব দেখুন →'}</button></header>${pending.length ? `<div class="request-list">${pending.slice(0, 3).map(row => `<article class="request-row"><span>${safe((row.guardianName || '?').slice(0, 2))}</span><div><strong>${safe(row.guardianName || '—')}</strong><small>${safe(row.studentName || '')}</small></div></article>`).join('')}</div>` : `<div class="empty-state"><strong>${en ? 'No pending requests' : 'কোনো অপেক্ষমান অনুরোধ নেই'}</strong><p>${en ? 'New requests will appear here.' : 'নতুন অনুরোধ এলে এখানে দেখা যাবে।'}</p></div>`}`;
  }
  target.querySelector('#onlineGuardianManager')?.remove();
  if (!target.classList.contains('view-guardians')) return;
  const pendingCard = target.querySelector('[data-guardian-pending-card]');
  if (pendingCard) {
    pendingCard.innerHTML = `<header><div><p>${en ? 'Online approvals' : 'অনলাইন অনুমোদন'}</p><h2>${en ? `Pending requests (${pending.length})` : `অপেক্ষমান অনুরোধ (${pending.length})`}</h2></div></header>${pending.length ? `<div class="request-list">${pending.map(row => `<article class="request-row"><span>${safe((row.guardianName || '?').slice(0, 2))}</span><div><strong>${safe(row.guardianName || '—')}</strong><small>${safe([row.relationship, row.studentName, row.roomCode].filter(Boolean).join(' · '))}</small></div><button class="mini-add" data-approve="${safe(row.inviteId)}" data-request="${safe(row.id)}">${en ? 'Approve' : 'অনুমোদন'}</button><button class="mini-add" data-reject="${safe(row.inviteId)}" data-request="${safe(row.id)}">${en ? 'Reject' : 'বাতিল'}</button></article>`).join('')}</div>` : `<div class="empty-state"><strong>${en ? 'No pending requests' : 'কোনো অপেক্ষমান অনুরোধ নেই'}</strong><p>${en ? 'New guardian requests will appear right here.' : 'অভিভাবকের নতুন অনুরোধ এলে এখানেই দেখা যাবে।'}</p></div>`}`;
  }
  const panel = document.createElement('section');
  panel.id = 'onlineGuardianManager';
  panel.className = 'surface-panel online-guardian-manager';
  panel.innerHTML = `<header><div><p>${en ? 'Online guardian permissions' : 'অনলাইন অভিভাবক অনুমতি'}</p><h2>${en ? `Rooms & Approved Devices (${rooms.length})` : `রুম ও অনুমোদিত ডিভাইস (${rooms.length})`}</h2></div></header>${chunks.join('')}`;
  target.querySelector('.dashboard-contact')?.before(panel);
  target.querySelectorAll('[data-approve]').forEach(button => button.onclick = async () => {
    setButtonLoading(button, true);
    try { await approveGuardianRequest(button.dataset.approve, button.dataset.request); } finally { setButtonLoading(button, false); }
  });
  target.querySelectorAll('[data-reject]').forEach(button => button.onclick = async () => {
    setButtonLoading(button, true);
    try { await rejectGuardianRequest(button.dataset.reject, button.dataset.request); } finally { setButtonLoading(button, false); }
  });
  target.querySelectorAll('[data-revoke]').forEach(button => button.onclick = async () => {
    setButtonLoading(button, true);
    try { await revokeGuardianAccess(button.dataset.revoke, button.dataset.request, button.dataset.token); } finally { setButtonLoading(button, false); }
  });
  target.querySelectorAll('[data-end-room]').forEach(button => button.onclick = async () => {
    setButtonLoading(button, true);
    try { await endGuardianRoom(button.dataset.endRoom, button.dataset.student); } finally { setButtonLoading(button, false); }
  });
}

function closeCloudPopover() {
  document.getElementById('cloudActionMenu')?.remove();
  if (activeCloudMenuCloser) {
    document.removeEventListener('click', activeCloudMenuCloser, true);
    activeCloudMenuCloser = null;
  }
}

function cloudCopy() {
  const lang = teacherLocale();
  const cached = readCloudMetaCache();
  const signedIn = Boolean(user || cached.signedIn);
  const email = user?.email || cached.email || '';
  return cloudStatusCopy(cloudState.kind, { signedIn, email, lang, errorCode: cloudState.errorCode });
}

function renderCloudControl() {
  const mount = document.querySelector('#headerCloudSlot');
  if (!mount) return;
  const copy = cloudCopy();
  const kind = cloudState.kind;
  const icon = cloudIconSvgMarkup(kind);
  mount.innerHTML = `<button class="profile-chip cloud-status-button cloud-status-${kind}" type="button" data-online-auth title="${safe(copy.title)}" aria-label="${safe(`${copy.title}. ${copy.detail}`)}">${icon}<div class="cloud-status-copy"><strong>${safe(copy.title)}</strong><small class="cloud-email">${safe(copy.detail)}</small></div></button>`;
  mount.querySelector('[data-online-auth]').onclick = async e => {
    e.stopPropagation();
    const lang = teacherLocale(), en = lang === 'en';
    const cached = readCloudMetaCache();
    if (!user && !cached.signedIn) {
      signIn();
      return;
    }
    if (cloudState.kind === 'err' && !user && navigator.onLine) {
      setStatus('wait', t(lang, 'saving'));
      try {
        await ensureFirebase();
        await firstAuthPromise;
        if (user) { await syncOnLogin(); return; }
      } catch {
        setStatus('err', t(lang, 'failed'), 'unavailable');
        return;
      }
      if (!user) { signIn(); return; }
    }
    if (document.getElementById('cloudActionMenu')) { closeCloudPopover(); return; }

    closeCloudPopover();
    const menu = document.createElement('div');
    menu.id = 'cloudActionMenu';
    menu.className = 'header-overflow-menu cloud-action-menu';
    const lastAt = Number(localStorage.getItem(LAST_CLOUD_SYNC_AT_KEY) || 0);
    const lastLine = lastAt ? dateText(lastAt, lang) : (en ? 'Not synced yet' : 'এখনও সিঙ্ক হয়নি');
    const formatSize = bytes => {
      const b = Math.max(0, Number(bytes) || 0);
      if (b < 1024) return `${b} B`;
      if (b < 1024 * 1024) return `${Math.max(1, Math.round(b / 1024))} KB`;
      return `${(b / (1024 * 1024)).toFixed(2)} MB`;
    };
    const currentPayload = full();
    const sizeStats = measureCloudPayloadStats(currentPayload || {});
    const cachedCloudStats = sizeStats.lastSyncedMeta || readCloudStorageStatsCache();
    const cachedCompLabel = cachedCloudStats?.compressedBytes
      ? `${formatSize(cachedCloudStats.compressedBytes)} (${cachedCloudStats.chunked ? `${cachedCloudStats.chunkCount} ${en ? 'chunks' : 'খণ্ড'}` : (en ? '1 doc' : '১ ডক')})`
      : (currentPayload ? (en ? 'Calculating…' : 'হিসাব হচ্ছে…') : '0 B');
    const cleanSubtitle = sizeStats.reclaimableBytes > 0
      ? (en
        ? `Free ~${formatSize(sizeStats.reclaimableBytes)} (${sizeStats.trashCount} trash, ${sizeStats.duplicateV1Count} duplicate v1)`
        : `~${formatSize(sizeStats.reclaimableBytes)} খালি করুন (ট্র্যাশ ${sizeStats.trashCount}টি, ডুপ্লিকেট ${sizeStats.duplicateV1Count}টি)`)
      : (en ? 'Clean expired cache & duplicate copies' : 'ডুপ্লিকেট ও অপ্রয়োজনীয় ক্যাশ পরিষ্কার রাখুন');
    menu.innerHTML = `
      <div class="cloud-menu-summary">
        <strong>${safe(copy.title)}</strong>
        <small>${safe(user?.email || cached.email || '')}</small>
        <small>${safe(en ? 'Last sync:' : 'শেষ সিঙ্ক:')} ${safe(lastLine)}</small>
        <div class="cloud-size-box">
          <div class="cloud-size-row"><span>${en ? 'Local raw data:' : 'মোট মূল ডেটা:'}</span><b>${safe(formatSize(sizeStats.rawBytes))}</b></div>
          <div class="cloud-size-row"><span>${en ? 'Compressed cloud:' : 'সংকুচিত ক্লাউড:'}</span><b id="cloudCompressedSizeLabel">${safe(cachedCompLabel)}</b></div>
          <div class="cloud-size-pills">
            <span>${en ? 'Students' : 'শিক্ষার্থী'}: ${safe(formatSize(sizeStats.workspacesBytes))}</span>
            <span>${en ? 'Trash' : 'ট্র্যাশ'}: ${safe(formatSize(sizeStats.trashBytes))}</span>
            ${sizeStats.duplicateV1Bytes > 0 ? `<span>v1 ${en ? 'dup' : 'ডুপ্লিকেট'}: ${safe(formatSize(sizeStats.duplicateV1Bytes))}</span>` : ''}
          </div>
        </div>
      </div>
      <button type="button" class="overflow-menu-item" data-cloud-sync-now><span>↻</span><div><b>${en ? 'Sync now / Fetch saved data' : 'এখনই সিঙ্ক করুন / ডেটা আনুন'}</b><small>${en ? 'Check cloud & merge updates' : 'ক্লাউডের সংরক্ষিত ডেটা যাচাই করুন'}</small></div></button>
      <button type="button" class="overflow-menu-item clean-action" data-cloud-clean><span>🧹</span><div><b>${en ? '1-Tap Clean Duplicate & Trash' : '১-ট্যাপ ডুপ্লিকেট ও ট্র্যাশ ক্লিন'}</b><small>${safe(cleanSubtitle)}</small></div></button>
      <button type="button" class="overflow-menu-item" data-cloud-backup><span>📤</span><div><b>${en ? 'Export JSON Backup' : 'JSON ব্যাকআপ ডাউনলোড'}</b><small>${en ? 'Keep an offline copy on device' : 'ডিভাইসে সম্পূর্ণ অফলাইন কপি রাখুন'}</small></div></button>
      <button type="button" class="overflow-menu-item" data-cloud-signout><span>⎋</span><div><b>${en ? 'Sign out of cloud' : 'ক্লাউড থেকে লগ আউট'}</b><small>${en ? 'Keep local data on device' : 'স্থানীয় তথ্য এই ডিভাইসে থাকবে'}</small></div></button>
    `;
    const actionsBox = mount.closest('.header-actions') || mount.parentElement;
    actionsBox?.appendChild(menu);

    if (currentPayload) {
      estimateCompressedPayloadStats(currentPayload).then(est => {
        const el = menu.querySelector('#cloudCompressedSizeLabel');
        if (!el || !menu.isConnected) return;
        const docText = est.estimatedDocs > 1
          ? `${est.estimatedDocs} ${en ? 'chunks' : 'খণ্ড'}`
          : (en ? '1 doc' : '১ ডক');
        el.textContent = `${formatSize(est.compressedBytes)} · ${docText}`;
      }).catch(() => {});
    }

    menu.querySelector('[data-cloud-sync-now]').onclick = async () => {
      closeCloudPopover();
      try { sessionStorage.removeItem('spt-cloud-conflict-snoozed'); } catch { /* ignore */ }
      if (!navigator.onLine) {
        setStatus('err', t(lang, 'failed'), 'unavailable');
        toast(en ? 'No internet connection. Local data is safe.' : 'ইন্টারনেট সংযোগ নেই। স্থানীয় তথ্য নিরাপদ আছে।', 'error');
        return;
      }
      await ensureFirebase().catch(() => null);
      await firstAuthPromise;
      if (user) await syncOnLogin();
      else await signIn();
    };
    menu.querySelector('[data-cloud-clean]').onclick = async () => {
      const latestPayload = full();
      const latestStats = measureCloudPayloadStats(latestPayload || {});
      const hasTrash = latestStats.trashCount > 0;
      const msg = hasTrash
        ? (en
          ? `Remove ${latestStats.duplicateV1Count} duplicate v1 copies, ${latestStats.orphanCount} orphan keys, and ${latestStats.trashCount} deleted Trash items (~${formatSize(latestStats.reclaimableBytes)})?\n\nActive student workspaces remain untouched.`
          : `${latestStats.duplicateV1Count}টি ডুপ্লিকেট v1 কপি, ${latestStats.orphanCount}টি অনাথ কী এবং ট্র্যাশের ${latestStats.trashCount}টি মুছে ফেলা আইটেম (~${formatSize(latestStats.reclaimableBytes)}) পরিষ্কার করবেন?\n\nসক্রিয় শিক্ষার্থীদের কোনো তথ্য মুছবে না।`)
        : (en
          ? `Clean ${latestStats.duplicateV1Count} duplicate v1 copies, ${latestStats.orphanCount} orphan keys, and temporary caches?\n\nActive student workspaces remain untouched.`
          : `${latestStats.duplicateV1Count}টি ডুপ্লিকেট v1 কপি, ${latestStats.orphanCount}টি অনাথ কী ও অস্থায়ী ক্যাশ পরিষ্কার করবেন?\n\nসক্রিয় শিক্ষার্থীদের কোনো তথ্য মুছবে না।`);
      if (!confirm(msg)) return;
      closeCloudPopover();
      if (latestPayload) saveSilentSafetyBackup('before-cloud-clean', latestPayload);
      const res = cleanRedundantLocalCloudData({ clearTrash: hasTrash });
      toast(en
        ? `Cleaned ${res.removedV1Count} duplicates, ${res.removedOrphanCount} orphans, ${res.removedTrashCount} trash (~${formatSize(res.freedBytes)} freed).`
        : `পরিষ্কার সম্পন্ন: ডুপ্লিকেট ${res.removedV1Count}টি, অনাথ ${res.removedOrphanCount}টি, ট্র্যাশ ${res.removedTrashCount}টি (~${formatSize(res.freedBytes)} খালি)।`);
      renderCloudControl();
      if (user && navigator.onLine) {
        setStatus('wait', t(teacherLocale(), 'saving'));
        await push();
      }
    };
    menu.querySelector('[data-cloud-backup]').onclick = () => {
      closeCloudPopover();
      if (!downloadLocalBackup()) {
        toast(en ? 'No data available to export yet.' : 'ব্যাকআপ নেওয়ার মতো কোনো ডেটা পাওয়া যায়নি।', 'error');
      }
    };
    menu.querySelector('[data-cloud-signout]').onclick = async () => {
      closeCloudPopover();
      if (!confirm(en ? 'Do you want to log out from cloud sync?' : 'আপনি কি ক্লাউড সিঙ্ক থেকে লগ আউট করতে চান?')) return;
      stopCloudListeners();
      user = null;
      lastKnownRemoteChunks = undefined;
      saveCloudMetaCache({ signedIn: false, email: '', uid: '', kind: 'offline' });
      try {
        await globalThis.SPTNativeGoogleSignOut?.().catch?.(() => {});
        const sdk = await ensureFirebase();
        await sdk.fbAuth.signOut(sdk.auth);
      } catch (_) {}
      setStatus('offline');
    };

    activeCloudMenuCloser = ev => {
      if (!menu.contains(ev.target) && !mount.contains(ev.target)) closeCloudPopover();
    };
    setTimeout(() => { if (activeCloudMenuCloser) document.addEventListener('click', activeCloudMenuCloser, true); }, 0);
  };
}
function refreshGuardianRoomButtons() {
  const ready = Boolean(user && cloudState.kind === 'ok');
  const en = teacherLocale() === 'en';
  document.querySelectorAll('[data-guardian-room]').forEach(button => {
    button.disabled = !ready;
    button.textContent = ready ? t(teacherLocale(), 'room') : (en ? 'Cloud sync required' : 'ক্লাউড সিঙ্ক প্রয়োজন');
    button.title = ready ? '' : (en ? 'Sign in with Google and complete cloud sync first' : 'আগে Google সাইন-ইন ও ক্লাউড সিঙ্ক সম্পন্ন করুন');
  });
}
function decorate() { renderCloudControl(); refreshGuardianRoomButtons(); }
function setStatus(kind, text = '', errorCode = '') {
  cloudState = { kind, message: text, errorCode };
  saveCloudMetaCache({
    signedIn: Boolean(user || (kind !== 'offline' && readCloudMetaCache().signedIn)),
    email: user?.email || readCloudMetaCache().email || '',
    uid: user?.uid || readCloudMetaCache().uid || '',
    kind,
    errorCode
  });
  document.querySelectorAll('.online-status').forEach(element => {
    element.className = `online-status ${kind}`;
    element.textContent = text || cloudCopy().title;
  });
  renderCloudControl();
  refreshGuardianRoomButtons();
}
let lastKnownRemoteChunks = undefined;

function syncError(error) {
  if (error?.chunkRulesNeeded) return 'chunk-rules-required';
  const raw = String(error?.code || '');
  if (raw === 'incomplete-chunks' || raw === 'unsupported-codec') return raw;
  if (raw === 'payload-too-large' || /exceeds 200-chunk ceiling|exceeds safe Firestore/i.test(String(error?.message || ''))) return 'payload-too-large';
  const code = raw.replace(/^firestore\//, '');
  if (!navigator.onLine || code === 'unavailable') return 'unavailable';
  return code === 'permission-denied' ? 'permission-denied' : code;
}

const markLocalDirty = () => safeLocalStorageSet(SYNC_DIRTY_KEY, '1');
const clearLocalDirty = () => localStorage.removeItem(SYNC_DIRTY_KEY);
const saveSilentSafetyBackup = (kind, payload) => {
  try {
    if (!payload) return;
    // Remove legacy localStorage duplicate so limited 5MB localStorage stays free for student/batch data.
    try { localStorage.removeItem('spt-sync-safety-backup-v1'); } catch { /* ignore */ }
    void saveIdbRecord('sync-safety-backup-v1', { kind, savedAt: Date.now(), payload });
  } catch { /* ignore quota */ }
};
export const loadLatestSafetyBackup = () => loadIdbRecord('sync-safety-backup-v1');
const downloadCloudBackup = remote => {
  if (!remote) return false;
  saveExportFile(
    `student-progress-cloud-backup-${new Date().toISOString().slice(0, 10)}.json`,
    JSON.stringify(remote, null, 2),
    'application/json'
  );
  return true;
};
const downloadLocalBackup = () => {
  const payload = full();
  if (!payload) return false;
  saveExportFile(
    `student-progress-local-before-cloud-replace-${new Date().toISOString().slice(0, 10)}.json`,
    JSON.stringify(payload, null, 2),
    'application/json'
  );
  return true;
};
function promptCloudConflictDecision({ local, remote, localChanged, en }) {
  const modal = document.getElementById('appModal');
  const body = document.getElementById('modalBody');
  const ls = summarizePayload(local);
  const rs = summarizePayload(remote);
  if (!modal || !body) return Promise.resolve({ choice: 'later', exportFile: false });

  const timeFmt = ms => (ms ? dateText(ms, en ? 'en' : 'bn') : (en ? 'Unknown' : 'অজানা'));
  return new Promise(resolve => {
    let settled = false;
    const done = choice => {
      if (settled) return;
      settled = true;
      const exportFile = Boolean(body.querySelector('#syncExportBackupCheck')?.checked);
      modal.removeEventListener('close', onClose);
      if (modal.open) modal.close();
      body.innerHTML = '';
      resolve({ choice, exportFile });
    };
    const onClose = () => done('later');
    modal.addEventListener('close', onClose);

    body.innerHTML = `<section class="modal-card wide">
      <header>
        <div><p>${en ? 'Cloud Sync Review' : 'ক্লাউড সিঙ্ক যাচাই'}</p><h2>${localChanged ? (en ? 'Both device & cloud have updates' : 'এই ডিভাইস ও ক্লাউডে আলাদা তথ্য রয়েছে') : (en ? 'Cloud has newer saved data' : 'ক্লাউডে ভিন্ন তথ্য পাওয়া গেছে')}</h2></div>
        <button class="close-button" type="button" data-sync-choice="later">×</button>
      </header>
      <p class="data-note">${en ? 'Nothing is erased unless you choose replace. Recommended: Merge & Keep Newer combines students, batches, and latest lessons safely.' : 'আপনি না চাইলে কোনো তথ্য মুছবে না। পরামর্শ: "উভয় দিক মিলিয়ে সংরক্ষণ" বেছে নিলে দুই জায়গার শিক্ষার্থী, ব্যাচ ও সাম্প্রতিক পাঠ নিরাপদে যুক্ত হবে।'}</p>
      <div class="guardian-scorecard" style="grid-template-columns:repeat(auto-fit,minmax(200px,1fr));margin:12px 0">
        <article class="guardian-scorecard-item"><small>${en ? '📱 This Device' : '📱 এই ডিভাইস'}</small><strong>${ls.students} ${en ? 'students' : 'শিক্ষার্থী'} · ${ls.batches} ${en ? 'batches' : 'ব্যাচ'}</strong><span>${en ? 'Latest edit:' : 'শেষ পরিবর্তন:'} ${safe(timeFmt(ls.latestAt))}</span></article>
        <article class="guardian-scorecard-item"><small>${en ? '☁️ Cloud Copy' : '☁️ ক্লাউড কপি'}</small><strong>${rs.students} ${en ? 'students' : 'শিক্ষার্থী'} · ${rs.batches} ${en ? 'batches' : 'ব্যাচ'}</strong><span>${en ? 'Latest edit:' : 'শেষ পরিবর্তন:'} ${safe(timeFmt(rs.latestAt))}</span></article>
      </div>
      <div style="display:grid;gap:8px">
        <button type="button" class="btn teal" data-sync-choice="merge">🤝 ${en ? 'Merge Both & Keep Newer (Recommended)' : 'উভয় দিক মিলিয়ে সংরক্ষণ করুন (সাজেস্টেড)'}</button>
        <button type="button" class="btn outline" data-sync-choice="local">📱 ${en ? 'Keep This Device & Upload to Cloud' : 'এই ডিভাইসের তথ্য রাখুন ও ক্লাউডে আপলোড করুন'}</button>
        <button type="button" class="btn outline" data-sync-choice="cloud">☁️ ${en ? 'Replace Device with Cloud Copy' : 'ক্লাউডের কপি এই ডিভাইসে আনুন'}</button>
      </div>
      <label style="display:flex;align-items:center;gap:8px;margin-top:12px;font-size:12.5px;color:var(--muted);cursor:pointer"><input type="checkbox" id="syncExportBackupCheck"><span>${en ? 'Also export a JSON backup file before syncing (optional)' : 'সিঙ্কের আগে JSON ব্যাকআপ ফাইল শেয়ার/ডাউনলোড করুন (ঐচ্ছিক)'}</span></label>
      <footer style="display:flex;justify-content:flex-end;margin-top:10px">
        <button type="button" class="mini-add" data-sync-choice="later">${en ? 'Decide Later' : 'পরে সিদ্ধান্ত নেব'}</button>
      </footer>
    </section>`;

    if (!modal.open) modal.showModal();
    body.onclick = e => {
      const btn = e.target.closest('[data-sync-choice]');
      if (btn) done(btn.dataset.syncChoice);
    };
  });
}

async function push() {
  if (!user || !dashboard()) return;
  if (!navigator.onLine) {
    markLocalDirty();
    setStatus('err', t(teacherLocale(), 'failed'), 'unavailable');
    return;
  }
  const payload = full();
  if (!payload) return;
  try {
    const sdk = await ensureFirebase();
    const meta = await pushTeacherAndGuardianSnapshots({ sdk, uid: user.uid, payload, prevChunkCount: lastKnownRemoteChunks });
    lastKnownRemoteChunks = Number(meta?.chunkCount || 0);
    setStatus('ok', t(teacherLocale(), 'synced'));
  } catch (error) {
    console.error(error);
    lastKnownRemoteChunks = undefined;
    markLocalDirty();
    const code = syncError(error);
    setStatus('err', t(teacherLocale(), 'failed'), code);
    toast(
      code === 'chunk-rules-required'
        ? (teacherLocale() === 'en' ? 'Your dataset is very large and needs updated Firestore Rules for multi-chunk sync.' : 'বড় ডেটা একাধিক খণ্ডে ক্লাউডে পাঠাতে Firebase Console-এ নতুন Firestore Rules প্রকাশ করুন।')
        : code === 'payload-too-large'
          ? (teacherLocale() === 'en' ? 'Cloud backup exceeded max limit even after compression. Export JSON backup & clean Trash.' : 'সংকোচনের পরও ক্লাউড ডেটা সর্বোচ্চ সীমা ছাড়িয়েছে। JSON ব্যাকআপ নিয়ে ট্র্যাশ পরিষ্কার করুন।')
          : code === 'permission-denied'
            ? (teacherLocale() === 'en' ? 'Cloud permission was denied. Local data is still safe on this device.' : 'ক্লাউড অনুমতি পাওয়া যায়নি। স্থানীয় তথ্য এই ডিভাইসে নিরাপদে আছে।')
            : (teacherLocale() === 'en' ? 'Cloud sync failed. Local data is still available.' : 'ক্লাউড সিঙ্ক হয়নি। স্থানীয় তথ্য ব্যবহার করা যাবে।'),
      'error'
    );
  }
}
function queue() {
  markLocalDirty();
  if (!user && !readCloudMetaCache().signedIn) return;
  if (!navigator.onLine) { setStatus('err', t(teacherLocale(), 'failed'), 'unavailable'); return; }
  clearTimeout(syncTimer);
  setStatus('wait', t(teacherLocale(), 'saving'));
  syncTimer = setTimeout(push, 1200);
}
function checkCrossPageWorkspaceChange() {
  try {
    const marker = JSON.parse(localStorage.getItem(WORKSPACE_CHANGED_KEY) || 'null');
    const lastSyncAt = Number(localStorage.getItem(LAST_CLOUD_SYNC_AT_KEY) || 0);
    if (marker?.at && Number(marker.at) > lastSyncAt) markLocalDirty();
  } catch { /* ignore */ }
}
async function syncOnLogin() {
  if (!user) return;
  if (inFlightSync) return inFlightSync;
  inFlightSync = (async () => {
    if (!navigator.onLine) {
      setStatus('err', t(teacherLocale(), 'failed'), 'unavailable');
      return;
    }
    checkCrossPageWorkspaceChange();
    let sdk;
    try {
      sdk = await ensureFirebase();
    } catch {
      setStatus('err', t(teacherLocale(), 'failed'), 'unavailable');
      return;
    }
    if (!user) return;
    const reference = sdk.fbDb.doc(sdk.db, 'teachers', user.uid, 'snapshots', 'current');
    setStatus('wait', t(teacherLocale(), 'saving'));
    let conflictSkipped = false;
    try {
      const { payload: remote, chunkCount } = await readTeacherCloudPayload({ sdk, uid: user.uid });
      lastKnownRemoteChunks = Number(chunkCount || 0);
      const local = full();
      if (remote && hasTeacherData(remote) && local && hasTeacherData(local)) {
        const localFingerprint = fingerprint(local);
        const remoteFingerprint = fingerprint(remote);
        const baseFingerprint = localStorage.getItem(SYNC_FINGERPRINT_KEY) || '';
        if (localFingerprint === remoteFingerprint) {
          localStorage.setItem(SYNC_FINGERPRINT_KEY, localFingerprint);
          localStorage.setItem(LAST_CLOUD_SYNC_AT_KEY, String(Date.now()));
          clearLocalDirty();
        } else if (baseFingerprint && remoteFingerprint === baseFingerprint) {
          await push();
        } else if (sessionStorage.getItem('spt-cloud-conflict-snoozed') === '1') {
          conflictSkipped = true;
        } else {
          const localChanged = !baseFingerprint || localFingerprint !== baseFingerprint;
          const en = teacherLocale() === 'en';
          const { choice, exportFile } = await promptCloudConflictDecision({ local, remote, localChanged, en });
          const warnStorageIfFull = res => {
            if (res && !res.ok) {
              toast(en
                ? `Storage limit warning: failed to save ${res.failedKeys.length} item(s). Export JSON backup & clear Trash.`
                : `স্টোরেজ পূর্ণ! ${res.failedKeys.length}টি তথ্য সংরক্ষণ করা যায়নি — JSON ব্যাকআপ নিয়ে ট্র্যাশ পরিষ্কার করুন।`, 'error');
            }
          };
          if (choice === 'merge') {
            saveSilentSafetyBackup('before-merge-local', local);
            if (exportFile) downloadLocalBackup();
            const merged = mergeCloudAndLocalPayloads(local, remote);
            warnStorageIfFull(applyCloudPayloadToStorage(merged));
            await push();
            if (cloudState.kind === 'ok') toast(en ? 'Merged device & cloud data safely.' : 'এই ডিভাইস ও ক্লাউডের তথ্য নিরাপদে মার্জ হয়েছে।');
          } else if (choice === 'cloud') {
            saveSilentSafetyBackup('before-cloud-replace-local', local);
            if (exportFile) downloadLocalBackup();
            warnStorageIfFull(applyCloudPayloadToStorage(remote));
            try {
              localStorage.setItem(SYNC_FINGERPRINT_KEY, remoteFingerprint);
              localStorage.setItem(LAST_CLOUD_SYNC_AT_KEY, String(Date.now()));
              clearLocalDirty();
            } catch { /* ignore */ }
            toast(en ? 'Cloud backup restored to this device.' : 'ক্লাউড ব্যাকআপ এই ডিভাইসে পুনরুদ্ধার হয়েছে।');
          } else if (choice === 'local') {
            saveSilentSafetyBackup('before-local-overwrite-cloud', remote);
            if (exportFile) downloadCloudBackup(remote);
            await push();
            if (cloudState.kind === 'ok') toast(en ? 'Kept this device data and uploaded to cloud.' : 'এই ডিভাইসের তথ্য রেখে ক্লাউডে আপলোড হয়েছে।');
          } else {
            try { sessionStorage.setItem('spt-cloud-conflict-snoozed', '1'); } catch { /* ignore */ }
            conflictSkipped = true;
          }
        }
      } else if (remote && hasTeacherData(remote) && (!local || !hasTeacherData(local))) {
        const res = applyCloudPayloadToStorage(remote);
        if (res && !res.ok) {
          toast(teacherLocale() === 'en'
            ? 'Device storage limit reached while restoring cloud backup. Free browser storage and retry.'
            : 'ডিভাইসের স্টোরেজ সীমা পূর্ণ হওয়ায় ক্লাউড তথ্য পুরোটা সেভ হয়নি।', 'error');
        } else {
          toast(teacherLocale() === 'en' ? 'Cloud backup restored to this browser.' : 'ক্লাউড ব্যাকআপ এই ব্রাউজারে পুনরুদ্ধার হয়েছে।');
        }
      } else if ((!remote || !hasTeacherData(remote)) && local && hasTeacherData(local)) {
        await push();
      } else {
        clearLocalDirty();
        localStorage.setItem(LAST_CLOUD_SYNC_AT_KEY, String(Date.now()));
      }
      stopTeacherSnapshot?.();
      stopTeacherSnapshot = sdk.fbDb.onSnapshot(reference, () => {}, error => {
        if (!user) return;
        console.error(error);
        setStatus('err', t(teacherLocale(), 'failed'), syncError(error));
      });
      if (conflictSkipped) setStatus('err', t(teacherLocale(), 'failed'), 'conflict-skipped');
      else if (cloudState.kind !== 'err') setStatus('ok', t(teacherLocale(), 'synced'));
    } catch (error) {
      lastKnownRemoteChunks = undefined;
      if (!user) return;
      console.error(error);
      const code = syncError(error);
      setStatus('err', t(teacherLocale(), 'failed'), code);
      toast(code === 'permission-denied' ? (teacherLocale() === 'en' ? 'Firebase denied this account’s cloud access. Check the published Firestore rules and project.' : 'Firebase এই অ্যাকাউন্টের ক্লাউড অনুমতি দেয়নি। Firestore Rules ও প্রকল্প যাচাই করুন।') : (teacherLocale() === 'en' ? 'Cloud sync could not start.' : 'ক্লাউড সিঙ্ক শুরু করা যায়নি।'), 'error');
    }
  })().finally(() => { inFlightSync = null; });
  return inFlightSync;
}

async function signIn() {
  const isNative = Boolean(globalThis.Capacitor?.isNativePlatform?.() || globalThis.__TAURI_INTERNALS__ || globalThis.__TAURI__);
  if (!navigator.onLine) {
    setStatus('err', t(teacherLocale(), 'failed'), 'unavailable');
    toast(teacherLocale() === 'en' ? 'No internet connection. Connect to sign in with Google.' : 'ইন্টারনেট সংযোগ নেই। Google সাইন-ইন করতে ইন্টারনেট চালু করুন।', 'error');
    return;
  }
  if (isNative) {
    if (typeof globalThis.SPTNativeGoogleAuth !== 'function') {
      toast(teacherLocale() === 'en' ? 'Offline local mode is active. Native Google Sign-In requires google-services.json setup.' : 'অফলাইন স্থানীয় মোড চালু আছে; নেটিভ Google সাইন-ইনের জন্য Firebase SHA-1 সেটআপ প্রয়োজন।', 'error');
      return;
    }
    let authStep = 'init';
    try {
      setStatus('wait', t(teacherLocale(), 'saving'));
      authStep = 'firebase-sdk';
      const sdk = await ensureFirebase();
      if (sdk.auth.currentUser?.isAnonymous) await sdk.fbAuth.signOut(sdk.auth).catch(() => {});
      authStep = 'native-google';
      const res = await globalThis.SPTNativeGoogleAuth();
      authStep = 'token';
      if (!res?.idToken) throw new Error('missing-id-token');
      authStep = 'web-credential';
      const cred = sdk.fbAuth.GoogleAuthProvider.credential(res.idToken);
      await sdk.fbAuth.signInWithCredential(sdk.auth, cred);
    } catch (error) {
      console.error('Native Google sign-in failed at', authStep, error);
      setStatus(user ? cloudState.kind : 'offline');
      const code = String(error?.code || '').trim();
      const msg = String(error?.message || error || '').trim();
      const detail = [authStep, code || msg.slice(0, 90)].filter(Boolean).join(': ');
      const needsConfig = /DEVELOPER_ERROR|10|no\s+google|missing/i.test(`${code} ${msg}`);
      toast(needsConfig
        ? (teacherLocale() === 'en' ? `Add this APK SHA-1 & google-services.json in Firebase Console (${detail}). Local mode & Guardian rooms remain active.` : `অ্যাপে Google সাইন-ইন চালু করতে Firebase Console-এ APK-এর SHA-1 ও google-services.json যুক্ত করুন (${detail})। স্থানীয় মোড ও অভিভাবক রুম চালু আছে।`)
        : (teacherLocale() === 'en' ? `Google Sign-In failed (${detail}). Local data is safe.` : `Google সাইন-ইন সম্পন্ন হয়নি (${detail})। স্থানীয় তথ্য নিরাপদে আছে।`), 'error');
    }
    return;
  }
  try {
    const sdk = await ensureFirebase();
    if (sdk.auth.currentUser?.isAnonymous) await sdk.fbAuth.signOut(sdk.auth).catch(() => {});
    await sdk.fbAuth.signInWithPopup(sdk.auth, new sdk.fbAuth.GoogleAuthProvider());
  } catch (error) {
    console.error('Google sign-in failed', error);
    const code = String(error?.code || '').replace(/^auth\//, '');
    if (code === 'popup-closed-by-user' || code === 'cancelled-popup-request' || code === 'user-cancelled') {
      setStatus(user ? cloudState.kind : 'offline');
      return;
    }
    setStatus('err', t(teacherLocale(), 'failed'), code);
    toast(code === 'unauthorized-domain' ? (teacherLocale() === 'en' ? 'This site address is not authorised in Firebase Authentication.' : 'এই সাইট ঠিকানাটি Firebase Authentication-এ অনুমোদিত নয়।') : code === 'popup-blocked' ? (teacherLocale() === 'en' ? 'The browser blocked the Google sign-in window. Allow pop-ups and try again.' : 'ব্রাউজার Google সাইন-ইন উইন্ডো আটকে দিয়েছে। পপ-আপ অনুমতি দিয়ে আবার চেষ্টা করুন।') : (teacherLocale() === 'en' ? 'Google sign-in could not be completed. Local data is still safe on this device.' : 'Google সাইন-ইন সম্পন্ন হয়নি। স্থানীয় তথ্য এই ডিভাইসে নিরাপদে আছে।'), 'error');
  }
}

const urlParams = new URLSearchParams(location.search);
const inviteId = urlParams.get('guardianInvite');
const previewStudentId = urlParams.get('previewGuardian');
const previewBackUrl = safeSameOriginUrl(urlParams.get('from') || '');

const resumeGuardian = async () => {
  if (user || inviteId || previewStudentId) return;
  const teacherMode = localStorage.getItem('spt-teacher-entry-mode-v1');
  if (teacherMode === 'offline' || teacherMode === 'online') return;
  if (document.querySelector('.guardian-portal')) return;
  const rememberedInvite = localStorage.getItem(GUARDIAN_LAST_INVITE_KEY);
  if (rememberedInvite) return guardianPortal(rememberedInvite);
  const access = await loadDeviceAccess();
  if (access.length === 1) renderGuardianWorkspace(access[0].token, access[0].record);
  else if (access.length > 1) renderGuardianHub();
};

window.SPTGuardianWorkspace = {
  createOrGetRoom,
  roomUrl,
  signedIn: () => Boolean(user)
};

window.SPTOnline = {
  queue,
  push,
  syncOnLogin,
  signIn,
  signedIn: () => Boolean(user),
  createOrGetRoom,
  previewGuardian,
  openGuardianEntryHub: renderGuardianHub,
  extractInviteIdFromInput,
  downloadOfflineGuardianHtml,
  approveGuardianRequest,
  rejectGuardianRequest,
  revokeGuardianAccess,
  endGuardianRoom
};

if (previewStudentId) {
  setTimeout(() => {
    const ok = previewGuardian(previewStudentId, previewBackUrl);
    if (!ok) {
      const shell = portalShell();
      shell.innerHTML = '<section class="guardian-portal-card"><h1>প্রিভিউ তৈরি করা যায়নি</h1><p>প্রথমে শিক্ষার্থীর কর্মক্ষেত্র একবার খুলুন বা একটি সাপ্তাহিক/চেকলিস্ট তথ্য যোগ করুন।</p><p><button type="button" class="btn teal" data-preview-error-back>ফিরে যান</button></p></section>';
      shell.querySelector('[data-preview-error-back]')?.addEventListener('click', () => history.back());
    }
  }, 50);
} else if (inviteId) {
  Promise.resolve(guardianPortal(inviteId)).catch(error => {
    console.error('Guardian entry failed', error);
    const shell = document.querySelector('.guardian-portal');
    if (shell) shell.innerHTML = '<section class="guardian-portal-card"><h1>Guardian access could not open</h1><p>Please open the complete invitation link again.</p></section>';
  });
}

let authBound = false;
function bindAuthListener() {
  if (authBound || !auth || !fbAuth) return;
  authBound = true;
  fbAuth.onAuthStateChanged(auth, next => {
    try {
      const teacherUser = (next && !next.isAnonymous) ? next : null;
      user = teacherUser;
      if (!authSettledOnce) {
        authSettledOnce = true;
        resolveFirstAuth?.(teacherUser);
      }
      if (next?.isAnonymous) syncNativeGuardianBridgeState();
      if (inviteId || previewStudentId) return;
      if (!user) {
        stopCloudListeners();
        cloudState = { kind: 'offline', message: '', errorCode: '' };
        saveCloudMetaCache({ signedIn: false, email: '', uid: '', kind: 'offline' });
      } else {
        saveCloudMetaCache({ signedIn: true, email: user.email || '', uid: user.uid || '', kind: navigator.onLine ? 'wait' : 'err' });
      }
      setTimeout(() => {
        decorate();
        if (user) syncOnLogin();
        else Promise.resolve(resumeGuardian()).catch(error => console.error('Resume guardian failed', error));
        guardianManager();
      }, 0);
    } catch (error) {
      console.error('Cloud startup callback failed', error);
      setStatus('err', t(teacherLocale(), 'failed'), 'startup-error');
    }
  });
}

if (!inviteId && !previewStudentId) {
  decorate();
  if (navigator.onLine) {
    ensureFirebase().catch(() => {
      if (readCloudMetaCache().signedIn) setStatus('err', t(teacherLocale(), 'failed'), 'unavailable');
      else decorate();
    });
  } else if (readCloudMetaCache().signedIn) {
    setStatus('err', t(teacherLocale(), 'failed'), 'unavailable');
  }
}

window.addEventListener('online', () => {
  if (inviteId || previewStudentId) return;
  ensureFirebase().then(async () => {
    await firstAuthPromise;
    if (user) syncOnLogin();
  }).catch(() => {});
});
window.addEventListener('offline', () => {
  if (inviteId || previewStudentId) return;
  if (user || readCloudMetaCache().signedIn) setStatus('err', t(teacherLocale(), 'failed'), 'unavailable');
});
window.addEventListener('spt-render', e => {
  setTimeout(() => {
    closeCloudPopover();
    if (!inviteId && !previewStudentId) {
      decorate();
      if (!e?.detail?.themeOnly) guardianManager();
    }
  }, 0);
});
window.addEventListener('spt-workspace-saved', () => {
  if (!inviteId && !previewStudentId) queue();
});
window.addEventListener('beforeunload', closeCloudPopover);
