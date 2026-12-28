/**
 * Teacher Workflow Defaults & Pinned Favorite Subjects
 * Stores default curriculum, default class/grade, and favorite (★) subjects.
 */
import { safeLocalStorageSet } from './platform-adapter.js';

export const TEACHER_PREFS_KEY = 'spt-teacher-prefs-v1';

export const COMMON_SUBJECT_CATALOG = [
  'কুরআন মাজীদ ও তাজভীদ', 'আরবি ১ম পত্র', 'আরবি ২য় পত্র', 'আকাইদ ও ফিকহ',
  'বাংলা', 'বাংলা ১ম পত্র', 'বাংলা ২য় পত্র',
  'ইংরেজি', 'ইংরেজি ১ম পত্র', 'ইংরেজি ২য় পত্র',
  'গণিত', 'উচ্চতর গণিত', 'বিজ্ঞান', 'পদার্থবিজ্ঞান', 'রসায়ন', 'জীববিজ্ঞান',
  'তথ্য ও যোগাযোগ প্রযুক্তি', 'বাংলাদেশ ও বিশ্বপরিচয়',
  'ইতিহাস ও বাংলাদেশের অভ্যুদয়', 'পৌরনীতি ও নাগরিকতা', 'ভূগোল ও পরিবেশ',
  'হিসাববিজ্ঞান', 'ফিন্যান্স ও ব্যাংকিং', 'ব্যবসায় উদ্যোগ', 'অর্থনীতি',
  'ইসলাম ও নৈতিক শিক্ষা', 'হিন্দুধর্ম ও নৈতিক শিক্ষা', 'কৃষিশিক্ষা', 'গার্হস্থ্য বিজ্ঞান'
];

const SUBJECT_EN_LABELS = {
  'কুরআন মাজীদ ও তাজভীদ': 'Quran Majid & Tajweed',
  'আরবি ১ম পত্র': 'Arabic Paper 1',
  'আরবি ২য় পত্র': 'Arabic Paper 2',
  'আকাইদ ও ফিকহ': 'Aqaid & Fiqh',
  'বাংলা': 'Bangla',
  'বাংলা ১ম পত্র': 'Bangla Paper 1',
  'বাংলা ২য় পত্র': 'Bangla Paper 2',
  'ইংরেজি': 'English',
  'ইংরেজি ১ম পত্র': 'English Paper 1',
  'ইংরেজি ২য় পত্র': 'English Paper 2',
  'গণিত': 'Mathematics',
  'উচ্চতর গণিত': 'Higher Mathematics',
  'বিজ্ঞান': 'Science',
  'পদার্থবিজ্ঞান': 'Physics',
  'রসায়ন': 'Chemistry',
  'জীববিজ্ঞান': 'Biology',
  'তথ্য ও যোগাযোগ প্রযুক্তি': 'ICT',
  'বাংলাদেশ ও বিশ্বপরিচয়': 'BGS',
  'ইতিহাস ও বাংলাদেশের অভ্যুদয়': 'History',
  'পৌরনীতি ও নাগরিকতা': 'Civics',
  'ভূগোল ও পরিবেশ': 'Geography',
  'হিসাববিজ্ঞান': 'Accounting',
  'ফিন্যান্স ও ব্যাংকিং': 'Finance & Banking',
  'ব্যবসায় উদ্যোগ': 'Business Ent.',
  'অর্থনীতি': 'Economics',
  'ইসলাম ও নৈতিক শিক্ষা': 'Islam & Moral Ed.',
  'হিন্দুধর্ম ও নৈতিক শিক্ষা': 'Hinduism & Moral Ed.',
  'কৃষিশিক্ষা': 'Agriculture',
  'গার্হস্থ্য বিজ্ঞান': 'Home Science'
};

export function subjectNormKey(name) {
  return String(name || '')
    .normalize('NFKC')
    .replace(/\u09af\u09bc|\u09df/g, 'য়')
    .replace(/\u09a4\u09be\u099c\u09ad\u09c0\u09a6|\u09a4\u09be\u099c\u09ad\u09bf\u09a6/g, 'তাজভীদ')
    .trim()
    .toLowerCase();
}

export function subjectLabel(name, lang = 'bn') {
  const nKey = subjectNormKey(name);
  if (lang === 'en') {
    for (const [bn, en] of Object.entries(SUBJECT_EN_LABELS)) {
      if (subjectNormKey(bn) === nKey) return en;
    }
  }
  return String(name || '');
}

function defaultPrefs() {
  return {
    defaultCurriculum: 'madrasa',
    defaultGrade: '',
    favoriteSubjects: [],
    updatedAt: 0
  };
}

export function normalizeTeacherPrefs(raw) {
  const base = defaultPrefs();
  if (!raw || typeof raw !== 'object') return base;
  const cur = ['madrasa', 'general', 'english_version'].includes(raw.defaultCurriculum)
    ? raw.defaultCurriculum
    : base.defaultCurriculum;
  const gNum = Number(raw.defaultGrade);
  const defaultGrade = (Number.isInteger(gNum) && gNum >= 1 && gNum <= 12) ? String(gNum) : '';
  const favs = Array.isArray(raw.favoriteSubjects)
    ? [...new Set(raw.favoriteSubjects.map(s => String(s || '').trim()).filter(Boolean))].slice(0, 12)
    : [];
  return {
    defaultCurriculum: cur,
    defaultGrade,
    favoriteSubjects: favs,
    updatedAt: Number(raw.updatedAt || 0) || 0
  };
}

export function loadTeacherPrefs() {
  try {
    const raw = localStorage.getItem(TEACHER_PREFS_KEY);
    return normalizeTeacherPrefs(raw ? JSON.parse(raw) : null);
  } catch {
    return defaultPrefs();
  }
}

export function saveTeacherPrefs(nextOrPatch, { silentSync = false } = {}) {
  const cur = loadTeacherPrefs();
  const merged = typeof nextOrPatch === 'function' ? nextOrPatch(cur) : { ...cur, ...nextOrPatch };
  const normalized = normalizeTeacherPrefs({ ...merged, updatedAt: Date.now() });
  const res = safeLocalStorageSet(TEACHER_PREFS_KEY, JSON.stringify(normalized));
  if (!res.ok) {
    try { localStorage.setItem(TEACHER_PREFS_KEY, JSON.stringify(normalized)); } catch { /* ignore */ }
  }
  if (!silentSync) {
    safeLocalStorageSet('spt-cloud-local-dirty-v1', '1');
    try { globalThis.SPTOnline?.queue?.(); } catch { /* ignore */ }
  }
  try {
    globalThis.dispatchEvent?.(new CustomEvent('spt-prefs-changed', { detail: normalized }));
  } catch { /* ignore */ }
  return normalized;
}

export function toggleFavoriteSubject(subject) {
  const clean = String(subject || '').trim();
  if (!clean) return loadTeacherPrefs();
  const normTarget = subjectNormKey(clean);
  return saveTeacherPrefs(cur => {
    const has = cur.favoriteSubjects.some(s => subjectNormKey(s) === normTarget);
    const nextFavs = has
      ? cur.favoriteSubjects.filter(s => subjectNormKey(s) !== normTarget)
      : [clean, ...cur.favoriteSubjects].slice(0, 12);
    return { ...cur, favoriteSubjects: nextFavs };
  });
}

/**
 * Returns subjects with pinned favorites first, preserving original order inside each tier.
 */
export function sortSubjectsWithFavorites(subjectList = [], prefs = loadTeacherPrefs()) {
  const favKeys = new Set((prefs?.favoriteSubjects || []).map(subjectNormKey));
  const pinned = [];
  const rest = [];
  const seen = new Set();
  (subjectList || []).forEach(s => {
    const name = String(s || '').trim();
    const key = subjectNormKey(name);
    if (!name || seen.has(key)) return;
    seen.add(key);
    if (favKeys.has(key)) pinned.push(name);
    else rest.push(name);
  });
  return [...pinned, ...rest];
}

function safeHtml(v) {
  return String(v ?? '').replace(/[&<>'"]/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
  }[c]));
}

/**
 * Renders <option> / <optgroup> markup prioritizing starred favorite subjects.
 */
export function buildPrioritizedSubjectOptionsHtml(subjectList, labelFn = null, lang = 'bn', selectedValue = '') {
  const prefs = loadTeacherPrefs();
  const favKeys = new Set((prefs.favoriteSubjects || []).map(subjectNormKey));
  const ordered = sortSubjectsWithFavorites([...(prefs.favoriteSubjects || []), ...(subjectList || [])], prefs);
  const pinned = ordered.filter(s => favKeys.has(subjectNormKey(s)));
  const others = ordered.filter(s => !favKeys.has(subjectNormKey(s)));
  const lbl = s => (typeof labelFn === 'function' ? labelFn(s) : subjectLabel(s, lang));
  const opt = (s, prefix = '') => `<option value="${safeHtml(s)}" ${selectedValue === s ? 'selected' : ''}>${prefix}${safeHtml(lbl(s))}</option>`;
  if (!pinned.length) {
    return others.map(s => opt(s)).join('');
  }
  const pinGrp = lang === 'en' ? '★ Pinned Favorite Subjects' : '★ পিন করা প্রিয় বিষয়';
  const allGrp = lang === 'en' ? 'All Subjects' : 'সব বিষয়';
  return `<optgroup label="${safeHtml(pinGrp)}">${pinned.map(s => opt(s, '★ ')).join('')}</optgroup><optgroup label="${safeHtml(allGrp)}">${others.map(s => opt(s)).join('')}</optgroup>`;
}

export function renderTeacherPrefsSettingsSection(prefs, subjectCatalog = COMMON_SUBJECT_CATALOG, labelFn = null, en = false) {
  const p = normalizeTeacherPrefs(prefs);
  const curOpts = [
    ['madrasa', en ? 'Madrasa (Ebtedayi & Dakhil)' : 'মাদরাসা (ইবতেদায়ী ও দাখিল)'],
    ['general', en ? 'General (Bangla Medium)' : 'সাধারণ (বাংলা মাধ্যম)'],
    ['english_version', en ? 'English Version' : 'ইংলিশ ভার্সন']
  ];
  const favKeys = new Set((p.favoriteSubjects || []).map(subjectNormKey));
  const lbl = s => (typeof labelFn === 'function' ? labelFn(s) : subjectLabel(s, en ? 'en' : 'bn'));
  return `<div class="app-settings-section" style="padding:12px;border:1px solid var(--line);border-radius:12px;background:var(--surface);min-width:0;">
    <strong style="display:block;font-size:13px;color:var(--teal);margin-bottom:4px;">📌 ${en ? 'Default Class, Curriculum & Favorite Subjects' : 'ডিফল্ট শ্রেণি, পাঠ্যক্রম ও প্রিয় বিষয়'}</strong>
    <p style="margin:0 0 8px;font-size:11.5px;color:var(--muted);">${en ? 'Pre-filled automatically when adding a new student or batch. Starred (★) subjects appear first.' : 'নতুন শিক্ষার্থী বা ব্যাচ যোগ করার সময় স্বয়ংক্রিয়ভাবে নির্বাচিত থাকবে; প্রিয় (★) বিষয় সবার আগে দেখাবে।'}</p>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:8px;margin-bottom:8px;">
      <label style="display:grid;gap:3px;font-size:11px;font-weight:700;color:var(--muted);min-width:0;">${en ? 'Default Curriculum' : 'ডিফল্ট পাঠ্যক্রম'}
        <select id="setPrefCur" style="width:100%;min-width:0;box-sizing:border-box;padding:7px 8px;border:1px solid var(--line);border-radius:8px;background:var(--paper);color:var(--ink);font:inherit;">
          ${curOpts.map(([k, lb]) => `<option value="${k}" ${p.defaultCurriculum === k ? 'selected' : ''}>${safeHtml(lb)}</option>`).join('')}
        </select>
      </label>
      <label style="display:grid;gap:3px;font-size:11px;font-weight:700;color:var(--muted);min-width:0;">${en ? 'Default Class' : 'ডিফল্ট শ্রেণি'}
        <select id="setPrefGrade" style="width:100%;min-width:0;box-sizing:border-box;padding:7px 8px;border:1px solid var(--line);border-radius:8px;background:var(--paper);color:var(--ink);font:inherit;">
          <option value="">${en ? 'Not set' : 'নির্ধারিত নয়'}</option>
          ${Array.from({ length: 12 }, (_, i) => `<option value="${i + 1}" ${p.defaultGrade === String(i + 1) ? 'selected' : ''}>${en ? `Class ${i + 1}` : `শ্রেণি ${i + 1}`}</option>`).join('')}
        </select>
      </label>
    </div>
    <div style="font-size:11px;font-weight:700;color:var(--muted);margin-bottom:5px;">★ ${en ? 'Pin Frequently Taught Subjects (up to 12)' : 'প্রিয় / নিয়মিত পড়ানো বিষয় পিন করুন (সর্বোচ্চ ১২টি)'}</div>
    <div style="display:flex;flex-wrap:wrap;gap:5px;max-height:112px;overflow-y:auto;padding:2px 0;">
      ${subjectCatalog.map(subj => {
        const on = favKeys.has(subjectNormKey(subj));
        return `<button type="button" data-toggle-fav-subj="${safeHtml(subj)}" style="padding:4px 9px;border-radius:999px;border:1px solid ${on ? 'var(--teal)' : 'var(--line)'};background:${on ? 'var(--accent-soft)' : 'var(--paper)'};color:${on ? 'var(--teal)' : 'var(--muted)'};font:700 11px/1.25 var(--font-body);cursor:pointer;">${on ? '★ ' : '☆ '}${safeHtml(lbl(subj))}</button>`;
      }).join('')}
    </div>
  </div>`;
}

export function bindTeacherPrefsSettingsEvents(body, { renderModal, onChanged }) {
  body.querySelector('#setPrefCur')?.addEventListener('change', e => {
    saveTeacherPrefs({ defaultCurriculum: e.target.value });
    onChanged?.();
  });
  body.querySelector('#setPrefGrade')?.addEventListener('change', e => {
    saveTeacherPrefs({ defaultGrade: e.target.value });
    onChanged?.();
  });
  body.querySelectorAll('[data-toggle-fav-subj]').forEach(btn => {
    btn.addEventListener('click', () => {
      toggleFavoriteSubject(btn.getAttribute('data-toggle-fav-subj'));
      renderModal();
      onChanged?.();
    });
  });
}
