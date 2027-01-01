/**
 * Batch Workspace: crash-safe autosave, lazy week accordions, icon & color hierarchy,
 * All-5 Grid tab bar, 1-tap fees + MFS + reminders,
 * holidays/extra classes, and Class Test (CT) merit tracker.
 */
import {
  FEE_METHOD_LIST,
  buildAbsentReminderText,
  buildAllDuesSummaryText,
  buildDueReminderText,
  computeExamStats,
  computeFeeTotals,
  computeMemberAttendanceStats,
  computeMemberExpectedFee,
  feeMethodLabel,
  moneyValue as money
} from '../js/batch-utils.js';
import { safeLocalStorageSet } from '../js/platform-adapter.js';
import { getActiveQuickRemarks, openQuickRemarksModal, textContainsPhrase, togglePhraseInText } from '../js/quick-remarks.js';
import { classifyScore, loadGradingConfig } from '../js/grading-config.js';
import { buildPrioritizedSubjectOptionsHtml, loadTeacherPrefs } from '../js/teacher-prefs.js';
import { downloadBatchCsv, openGuardianSummaryComposer } from '../js/summary-exporter.js';
import { bindImeInput, syncTabGlideIndicator } from '../js/motion-utils.js?v=v1.4.2-phase2';

const KEY = 'spt-dashboard-v5-data';
const $ = (s, root = document) => root.querySelector(s);
const modal = $('#appModal');
const modalBody = $('#modalBody');
const main = $('#appMain');

const DAYS = [
  { key: 'sat', label: 'শনিবার', short: 'শনি', js: 6 },
  { key: 'sun', label: 'রবিবার', short: 'রবি', js: 0 },
  { key: 'mon', label: 'সোমবার', short: 'সোম', js: 1 },
  { key: 'tue', label: 'মঙ্গলবার', short: 'মঙ্গল', js: 2 },
  { key: 'wed', label: 'বুধবার', short: 'বুধ', js: 3 },
  { key: 'thu', label: 'বৃহস্পতিবার', short: 'বৃহ', js: 4 },
  { key: 'fri', label: 'শুক্রবার', short: 'শুক্র', js: 5 }
];
const MONTHS = ['জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'];
const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const isEnglish = () => localStorage.getItem('spt-language-v1') === 'en';
const langCode = () => (isEnglish() ? 'en' : 'bn');
const text = (bn, en) => (isEnglish() ? en : bn);

const subjectNames = {
  'বাংলা': 'Bangla', 'বাংলা ১ম পত্র': 'Bangla Paper 1', 'বাংলা ২য় পত্র': 'Bangla Paper 2',
  'ইংরেজি': 'English', 'ইংরেজি ১ম পত্র': 'English Paper 1', 'ইংরেজি ২য় পত্র': 'English Paper 2',
  'গণিত': 'Mathematics', 'উচ্চতর গণিত': 'Higher Mathematics', 'বিজ্ঞান': 'Science',
  'পদার্থবিজ্ঞান': 'Physics', 'রসায়ন': 'Chemistry', 'জীববিজ্ঞান': 'Biology',
  'তথ্য ও যোগাযোগ প্রযুক্তি': 'Information & Communication Technology', 'কম্পিউটার': 'Computer',
  'বাংলাদেশ ও বিশ্বপরিচয়': 'Bangladesh & Global Studies', 'ইতিহাস': 'History',
  'ভূগোল': 'Geography', 'অর্থনীতি': 'Economics', 'হিসাববিজ্ঞান': 'Accounting',
  'ব্যবসায় উদ্যোগ': 'Business Entrepreneurship', 'কৃষিশিক্ষা': 'Agricultural Studies',
  'গার্হস্থ্য বিজ্ঞান': 'Home Science', 'চারু ও কারুকলা': 'Arts & Crafts',
  'শারীরিক শিক্ষা': 'Physical Education', 'আরবি ১ম পত্র': 'Arabic Paper 1',
  'আরবি ২য় পত্র': 'Arabic Paper 2', 'কুরআন মাজীদ ও তাজভীদ': 'Quran Majid & Tajweed',
  'ইসলাম ও নৈতিক শিক্ষা': 'Islam & Moral Education', 'হিন্দুধর্ম ও নৈতিক শিক্ষা': 'Hindu Religion & Moral Education',
  'বৌদ্ধধর্ম ও নৈতিক শিক্ষা': 'Buddhist Religion & Moral Education', 'খ্রিস্টধর্ম ও নৈতিক শিক্ষা': 'Christian Religion & Moral Education',
  'পুনরালোচনা': 'Revision'
};
const subjectText = subject => (isEnglish() && subjectNames[subject] ? subjectNames[subject] : subject);
const routineText = name => {
  if (!isEnglish()) return name;
  if (name === 'নিয়মিত রুটিন') return 'Regular routine';
  const matched = String(name || '').match(/^রুটিন (\d+)$/);
  return matched ? `Routine ${matched[1]}` : name;
};
const SUBJECTS = [
  'বাংলা', 'বাংলা ১ম পত্র', 'বাংলা ২য় পত্র', 'ইংরেজি', 'ইংরেজি ১ম পত্র', 'ইংরেজি ২য় পত্র',
  'গণিত', 'উচ্চতর গণিত', 'বিজ্ঞান', 'পদার্থবিজ্ঞান', 'রসায়ন', 'জীববিজ্ঞান',
  'তথ্য ও যোগাযোগ প্রযুক্তি', 'কম্পিউটার', 'বাংলাদেশ ও বিশ্বপরিচয়', 'ইতিহাস',
  'ভূগোল', 'অর্থনীতি', 'হিসাববিজ্ঞান', 'ব্যবসায় উদ্যোগ', 'কৃষিশিক্ষা', 'গার্হস্থ্য বিজ্ঞান',
  'চারু ও কারুকলা', 'শারীরিক শিক্ষা', 'আরবি ১ম পত্র', 'আরবি ২য় পত্র', 'কুরআন মাজীদ ও তাজভীদ',
  'ইসলাম ও নৈতিক শিক্ষা', 'হিন্দুধর্ম ও নৈতিক শিক্ষা', 'বৌদ্ধধর্ম ও নৈতিক শিক্ষা',
  'খ্রিস্টধর্ম ও নৈতিক শিক্ষা', 'পুনরালোচনা'
];

let activeBatch = null;
let activeTab = 'sheet';
if (typeof window !== 'undefined') {
  window.addEventListener('spt-grading-changed', () => {
    if (activeBatch && $('#batchPanel')) renderWorkspace();
  });
}
let batchDraftSubjects = [];
let stateCache = null;
let lastRawJson = null;
let inputDebounceTimer = null;
let feeFilter = 'all';
let selectedExamId = null;
let openRemarkRowKey = '';
const expandedWeeksByMonth = new Map();
const expandedFeeAdjust = new Set();

const id = p => `${p}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const esc = v => String(v ?? '').replace(/[&<>'"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[c]));
const bnDate = date => new Intl.DateTimeFormat(isEnglish() ? 'en-GB' : 'bn-BD', { day: 'numeric', month: 'short', year: 'numeric' }).format(date);
const paymentDateTime = value => value ? new Intl.DateTimeFormat(isEnglish() ? 'en-GB' : 'bn-BD', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(value)) : '';
const monthKey = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
const localDateKey = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const timeParts = value => {
  const raw = String(value || '').trim().toUpperCase();
  const match = raw.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/);
  if (!match) return { hour: '12', minute: '00', period: 'AM' };
  let h = Number(match[1]);
  if (match[3]) h = (h % 12) + (match[3] === 'PM' ? 12 : 0);
  return { hour: String(h % 12 || 12), minute: match[2], period: h < 12 ? 'AM' : 'PM' };
};
const scheduleTime = value => {
  const raw = String(value || '').trim().toUpperCase();
  const match = raw.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/);
  if (!match) return raw;
  let h = Number(match[1]);
  if (match[3]) h = (h % 12) + (match[3] === 'PM' ? 12 : 0);
  const minute = match[2];
  if (h > 23 || Number(minute) > 59) return raw;
  const bn = h < 5 ? 'রাত' : h < 12 ? 'সকাল' : h < 16 ? 'দুপুর' : h < 18 ? 'বিকেল' : h < 20 ? 'সন্ধ্যা' : 'রাত';
  const en = h < 5 ? 'Night' : h < 12 ? 'Morning' : h < 16 ? 'Afternoon' : h < 18 ? 'Evening' : h < 20 ? 'Evening' : 'Night';
  const clock = `${h % 12 || 12}:${minute}`;
  const suffix = h < 12 ? 'AM' : 'PM';
  return isEnglish() ? `${en} ${clock} ${suffix}` : `${bn} ${clock} বাজে`;
};

const parseMonth = key => { const [y, m] = key.split('-').map(Number); return new Date(y, m - 1, 1); };
const stepMonthKey = (key, delta) => {
  const d = parseMonth(key);
  d.setMonth(d.getMonth() + delta);
  return monthKey(d);
};
const monthLabel = key => {
  const d = parseMonth(key);
  return `${(isEnglish() ? MONTHS_EN : MONTHS)[d.getMonth()]} ${d.getFullYear()}`;
};
const moneyText = value => new Intl.NumberFormat(isEnglish() ? 'en-US' : 'bn-BD', { maximumFractionDigits: 2 }).format(Number(value) || 0);
const clone = value => JSON.parse(JSON.stringify(value));
const toast = (message, type = '') => {
  const box = document.createElement('div');
  box.className = `toast ${type}`;
  box.textContent = message;
  $('#toastRegion')?.append(box);
  setTimeout(() => box.remove(), 3600);
};

const copyTextMessage = async (msg, title = 'বার্তা') => {
  if (!msg) return;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(msg);
      toast(text('বার্তা কপি হয়েছে — WhatsApp/SMS-এ পেস্ট করুন।', 'Message copied — paste into WhatsApp/SMS.'));
      return;
    }
  } catch { /* fallback below */ }
  openModal(`<section class="modal-card batch-modal"><header><div><p>${text('কপি বা শেয়ার', 'Copy or share')}</p><h2>${esc(title)}</h2></div><button class="close-button" data-batch-action="close">×</button></header><textarea id="copyFallbackArea" rows="6" readonly>${esc(msg)}</textarea><footer><button class="btn teal" data-batch-action="close">${text('ঠিক আছে', 'OK')}</button></footer></section>`);
  const area = $('#copyFallbackArea');
  area?.select?.();
};

const loadRaw = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } };
let lastBatchQuotaToastAt = 0;
const save = (state, opts = {}) => {
  const serialized = JSON.stringify(state);
  lastRawJson = serialized;
  stateCache = state;
  const writeRes = safeLocalStorageSet(KEY, serialized);
  if (!writeRes.ok && writeRes.quotaExceeded && Date.now() - lastBatchQuotaToastAt > 9000) {
    lastBatchQuotaToastAt = Date.now();
    toast(text('ডিভাইস স্টোরেজ পূর্ণ! অনুগ্রহ করে ড্যাশবোর্ড থেকে ব্যাকআপ নিয়ে ক্যাশ/ট্র্যাশ খালি করুন।', 'Device storage is full! Please export a backup and clear cache/trash.'), 'error');
  }
  window.SPTOnline?.queue?.();
  window.dispatchEvent(new CustomEvent('spt-dashboard-state-changed', { detail: { source: 'batch-workspace', keepView: !!opts.keepView } }));
};
const getState = () => {
  const raw = localStorage.getItem(KEY) || '{}';
  if (stateCache && raw === lastRawJson) return stateCache;
  lastRawJson = raw;
  try {
    const state = JSON.parse(raw);
    state.batches ||= [];
    state.students ||= [];
    stateCache = state;
  } catch {
    stateCache = { batches: [], students: [] };
  }
  return stateCache;
};
const findBatch = batchId => getState().batches.find(x => x.id === batchId);

const closeModal = () => { if (modal?.open) modal.close(); if (modalBody) modalBody.innerHTML = ''; };
const openModal = html => { if (!modal || !modalBody) return; modalBody.innerHTML = html; if (!modal.open) modal.showModal(); };
const studentLabel = member => (member.source === 'full' ? text('পূর্ণ শিক্ষার্থী', 'Full student') : text('শুধু ব্যাচে', 'Batch only'));
const curriculumNames = { madrasa: ['মাদরাসা', 'Madrasa'], general: ['সাধারণ', 'General'], english_version: ['ইংলিশ ভার্সন', 'English Version'] };
const curriculumLabel = key => (curriculumNames[key] || curriculumNames.madrasa)[isEnglish() ? 1 : 0];

const batchTopicKey = row => {
  const subj = String(row?.subject || '').trim().toLowerCase();
  if (row?.nodeId) return `${subj}::node::${row.nodeId}`;
  if (row?.patternId) return `${subj}::pat::${row.patternId}`;
  return `${subj}::txt::${String(row?.topic || '').trim().toLowerCase()}`;
};
const isBatchTopicDone = (w, row) => Boolean(String(row?.topic || '').trim() && w?.syllabusCompleted?.[batchTopicKey(row)]);

const ensureWorkspace = batch => {
  batch.curriculum ||= 'madrasa';
  batch.workspace ||= {};
  const w = batch.workspace;
  w.members ||= [];
  w.routines ||= [];
  w.months ||= {};
  w.syllabusCompleted ||= {};
  w.selectedMonth ||= monthKey(new Date());
  if (!w.routines.length) {
    const subjects = (batch.subjects || []).slice(0, 5);
    const selected = batch.teachingDays?.length ? batch.teachingDays : ['sat', 'mon', 'wed'];
    const days = Object.fromEntries(DAYS.map(day => [day.key, []]));
    selected.forEach((dayKey, index) => { days[dayKey] = [subjects[index % subjects.length] || 'গণিত']; });
    w.routines.push({ id: id('routine'), name: 'নিয়মিত রুটিন', days });
  }
  w.activeRoutineId ||= w.routines[0].id;
  return w;
};

const commit = mutate => {
  const state = getState();
  const batch = state.batches.find(x => x.id === activeBatch);
  if (!batch) return;
  ensureWorkspace(batch);
  batch.updatedAt = Date.now();
  mutate(batch, state);
  save(state, { keepView: true });
};

const routineFor = batch => ensureWorkspace(batch).routines.find(x => x.id === ensureWorkspace(batch).activeRoutineId) || ensureWorkspace(batch).routines[0];
const dayDates = key => {
  const d = parseMonth(key), year = d.getFullYear(), month = d.getMonth(), days = [];
  for (let date = 1; new Date(year, month, date).getMonth() === month; date++) days.push(new Date(year, month, date));
  return days;
};
const subjectOptions = batch => [...new Set([...(batch.subjects || []), ...SUBJECTS])];
const routineRows = (routine, key) => {
  const rows = {};
  dayDates(key).forEach(date => {
    const day = DAYS.find(x => x.js === date.getDay());
    (routine.days[day.key] || []).forEach((subject, index) => {
      const iso = localDateKey(date);
      rows[`${iso}|${subject}|${index}`] = { date: iso, subject, topic: '', homework: '', nextTask: '' };
    });
  });
  return rows;
};
const isWrittenRow = row => Boolean(String(row.topic || '').trim() || String(row.homework || '').trim() || String(row.nextTask || '').trim());

const makeMonth = (batch, key) => {
  const w = ensureWorkspace(batch);
  const routine = routineFor(batch);
  if (w.months[key]) {
    const record = w.months[key];
    record.routineSnapshot ||= clone(routine);
    record.rows ||= {};
    record.attendance ||= {};
    record.attendanceSnapshots ||= {};
    record.holidays ||= {};
    record.extraDates ||= [];
    record.exams ||= [];
    record.fees ||= {};
    record.fees.expected ??= '';
    record.fees.records ||= {};
    record.fees.memberSnapshots ||= {};
    return record;
  }
  const snapshot = clone(routine);
  const defFee = String(getState()?.profile?.defaultFee || '').trim();
  const record = {
    routineSnapshot: snapshot,
    rows: routineRows(snapshot, key),
    attendance: {},
    attendanceSnapshots: {},
    holidays: {},
    extraDates: [],
    exams: [],
    fees: { expected: defFee, records: {}, memberSnapshots: {} }
  };
  w.months[key] = record;
  return record;
};

const active = () => {
  const batch = findBatch(activeBatch);
  if (!batch) return null;
  const w = ensureWorkspace(batch);
  return { batch, w, month: makeMonth(batch, w.selectedMonth) };
};

const feeRecord = (month, memberId) => month.fees.records[memberId] || { status: 'notRecorded', amount: '', note: '', method: 'cash', discount: '', customExpected: '' };
const feeRoster = (workspace, month) => {
  const visible = workspace.members.map(member => ({ ...member }));
  Object.keys(month.fees.records).forEach(memberId => {
    if (!visible.some(member => member.id === memberId)) {
      const snapshot = month.fees.memberSnapshots?.[memberId] || {};
      visible.push({ id: memberId, name: snapshot.name || 'সাবেক শিক্ষার্থী', source: snapshot.source || 'batch', historical: true });
    }
  });
  return visible;
};
const feeText = status => ({
  paid: text('পরিশোধিত', 'Paid'),
  due: text('বাকি', 'Due'),
  partial: text('আংশিক', 'Partially paid'),
  notRecorded: text('রেকর্ড হয়নি', 'Not recorded')
}[status] || text('রেকর্ড হয়নি', 'Not recorded'));
const attendanceRoster = (workspace, month) => {
  const roster = workspace.members.map(member => ({ ...member }));
  const snapshots = month.attendanceSnapshots || {};
  Object.keys(snapshots).forEach(memberId => {
    if (!roster.some(member => member.id === memberId)) roster.push({ id: memberId, name: snapshots[memberId].name || 'সাবেক শিক্ষার্থী', source: snapshots[memberId].source || 'batch', historical: true });
  });
  Object.values(month.attendance || {}).forEach(record => Object.keys(record.statuses || {}).forEach(memberId => {
    if (!roster.some(member => member.id === memberId)) roster.push({ id: memberId, name: snapshots[memberId]?.name || 'সাবেক শিক্ষার্থী', source: snapshots[memberId]?.source || 'batch', historical: true });
  }));
  return roster;
};
const attendanceSummary = record => {
  const vals = Object.values(record.statuses || {});
  return { present: vals.filter(x => x === 'present').length, absent: vals.filter(x => x === 'absent').length, late: vals.filter(x => x === 'late').length };
};

/**
 * Synchronously flushes any typed input values currently sitting in the Batch workspace DOM
 * into localStorage before navigation, tab changes, modals, or Android app pause/exit.
 */
function flushPendingInputs({ syncAutoLibrary = true } = {}) {
  clearTimeout(inputDebounceTimer);
  inputDebounceTimer = null;
  const panel = $('#batchPanel');
  if (!panel || !activeBatch) return;

  const rowInputs = [...panel.querySelectorAll('[data-row][data-field]')];
  const expectedEl = $('#expectedFee', panel);
  const feeAmountEls = [...panel.querySelectorAll('[data-fee-amount]')];
  const feeNoteEls = [...panel.querySelectorAll('[data-fee-note]')];
  const feeCustomEls = [...panel.querySelectorAll('[data-fee-custom]')];
  const feeDiscountEls = [...panel.querySelectorAll('[data-fee-discount]')];
  const examScoreEls = [...panel.querySelectorAll('[data-exam-score]')];

  if (!rowInputs.length && !expectedEl && !feeAmountEls.length && !feeNoteEls.length && !feeCustomEls.length && !feeDiscountEls.length && !examScoreEls.length) {
    return;
  }

  const state = getState();
  const bt = state.batches.find(x => x.id === activeBatch);
  if (!bt) return;
  ensureWorkspace(bt);
  const w = bt.workspace;
  const m = makeMonth(bt, w.selectedMonth);
  let dirty = false;

  rowInputs.forEach(el => {
    const rKey = el.dataset.row;
    const field = el.dataset.field;
    if (!m.rows[rKey]) return;
    if (m.rows[rKey][field] !== el.value) {
      if (field === 'topic' && m.rows[rKey].nodeId) m.rows[rKey].nodeId = null;
      m.rows[rKey][field] = el.value;
      dirty = true;
    }
    if (syncAutoLibrary && field === 'topic' && el.value.trim() && !m.rows[rKey].nodeId && !m.rows[rKey].patternId) {
      window.SPTCurriculumDB?.upsertCustomTopic?.({
        curriculum: bt.curriculum || 'madrasa',
        classNo: bt.level || 1,
        subjectKey: m.rows[rKey].subject,
        title: el.value.trim(),
        subtopics: m.rows[rKey].subtopics || []
      });
    }
  });

  if (expectedEl && m.fees.expected !== expectedEl.value) {
    m.fees.expected = expectedEl.value;
    Object.entries(m.fees.records).forEach(([, rec]) => {
      if (rec.status === 'paid') {
        rec.amount = String(computeMemberExpectedFee(expectedEl.value, rec));
      }
    });
    dirty = true;
  }

  const touchFeeRec = memberId => {
    const r = (m.fees.records[memberId] ||= { status: 'notRecorded', amount: '', note: '', method: 'cash', discount: '', customExpected: '' });
    const member = w.members.find(item => item.id === memberId);
    if (member) m.fees.memberSnapshots[memberId] = { name: member.name, source: member.source };
    return r;
  };

  feeAmountEls.forEach(el => {
    const mid = el.dataset.feeAmount;
    if (el.disabled) return;
    const r = m.fees.records[mid];
    if (!r && !el.value) return;
    const rec = touchFeeRec(mid);
    if (rec.amount !== el.value) {
      rec.amount = el.value;
      rec.updatedAt = Date.now();
      rec.amountChangedAt = Date.now();
      dirty = true;
    }
  });

  feeNoteEls.forEach(el => {
    const mid = el.dataset.feeNote;
    const r = m.fees.records[mid];
    if (!r && !el.value) return;
    const rec = touchFeeRec(mid);
    if ((rec.note || '') !== el.value) {
      rec.note = el.value;
      dirty = true;
    }
  });

  feeCustomEls.forEach(el => {
    const mid = el.dataset.feeCustom;
    const r = m.fees.records[mid];
    if (!r && !el.value) return;
    const rec = touchFeeRec(mid);
    if ((rec.customExpected ?? '') !== el.value) {
      rec.customExpected = el.value;
      rec.updatedAt = Date.now();
      dirty = true;
    }
  });

  feeDiscountEls.forEach(el => {
    const mid = el.dataset.feeDiscount;
    const r = m.fees.records[mid];
    if (!r && !el.value) return;
    const rec = touchFeeRec(mid);
    if ((rec.discount ?? '') !== el.value) {
      rec.discount = el.value;
      rec.updatedAt = Date.now();
      dirty = true;
    }
  });

  examScoreEls.forEach(el => {
    const exam = (m.exams || []).find(item => item.id === el.dataset.examId);
    const mid = el.dataset.examScore;
    if (!exam || !mid) return;
    exam.scores ||= {};
    if (exam.scores[mid] === 'ABSENT') return;
    const nextVal = el.value.trim();
    const curVal = exam.scores[mid] === undefined || exam.scores[mid] === null ? '' : String(exam.scores[mid]);
    if (curVal !== nextVal) {
      if (nextVal === '') delete exam.scores[mid];
      else exam.scores[mid] = Number(nextVal);
      dirty = true;
    }
  });

  if (dirty) {
    bt.updatedAt = Date.now();
    save(state, { keepView: true });
  }
}

function scheduleFieldAutosave() {
  clearTimeout(inputDebounceTimer);
  inputDebounceTimer = setTimeout(() => {
    flushPendingInputs({ syncAutoLibrary: false });
  }, 320);
}

const getOpenWeeks = (monthKeyVal, byWeekKeys) => {
  if (!expandedWeeksByMonth.has(monthKeyVal)) {
    const today = new Date();
    const currentKey = monthKey(today);
    const defaultWeek = monthKeyVal === currentKey
      ? Math.min(5, Math.floor((today.getDate() - 1) / 7) + 1)
      : (byWeekKeys[0] || 1);
    const initSet = new Set([byWeekKeys.includes(defaultWeek) ? defaultWeek : (byWeekKeys[0] || 1)]);
    expandedWeeksByMonth.set(monthKeyVal, initSet);
  }
  return expandedWeeksByMonth.get(monthKeyVal);
};

const renderBatchCard = batch => {
  const w = ensureWorkspace(batch);
  const m = w.months?.[w.selectedMonth];
  const dueCount = m ? Object.values(m.fees?.records || {}).filter(r => r.status === 'due' || r.status === 'partial').length : 0;
  return `<article class="batch-card batch-launch" data-batch-open="${esc(batch.id)}"><span>▦</span><div><h2>${esc(batch.name || text('নামহীন ব্যাচ', 'Untitled batch'))}</h2><p>${esc((batch.subjects || []).map(subjectText).join(' · ') || text('বিষয় নির্বাচন করা হয়নি', 'No subjects selected'))}</p><small>📚 ${esc(curriculumLabel(batch.curriculum))}${batch.level ? ` · 🏫 ${text(`শ্রেণি ${esc(batch.level)}`, `Class ${esc(batch.level)}`)}` : ''} · 👥 ${w.members.length} ${text('শিক্ষার্থী', 'learners')}${dueCount ? ` · 🔴 ${dueCount} ${text('বাকি/আংশিক', 'due')}` : ''} · 🕒 ${esc(batch.time ? scheduleTime(batch.time) : batch.schedule || text('সময়সূচি যোগ করুন', 'Add schedule'))}</small></div><b>${text('খুলুন →', 'Open →')}</b></article>`;
};

const renderBatchList = () => {
  flushPendingInputs();
  activeBatch = null;
  const state = getState();
  window.SPTDashboard?.syncView?.('batches');
  main.innerHTML = `<section class="page-intro compact"><div><p>📚 ${text('ব্যাচ', 'Batches')}</p><h1>${text('ব্যাচের মাসিক ক্লাস, উপস্থিতি, পরীক্ষা ও ফি', 'Monthly classes, attendance, tests & fees')}</h1><span>${text('একটি ব্যাচে ১–৫টি বিষয়, ১-ট্যাপ উপস্থিতি ও ফি হিসাব এবং সহজ ক্লাস টেস্ট রেকর্ড।', 'Up to 5 subjects, 1-tap attendance & fee records, and quick class test scores.')}</span></div><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn outline" data-batch-action="open-guide">📖 ${text('গাইড ও উদাহরণ', 'Guide & Examples')}</button><button class="btn teal" data-batch-action="new-batch">➕ ${text('ব্যাচ যোগ করুন', 'Add batch')}</button></div></section><section class="data-toolbar"><label class="search-field"><span>⌕</span><input id="batchSearch" type="text" placeholder="${text('ব্যাচের নাম দিয়ে খুঁজুন', 'Search batch by name')}"></label></section><section class="batch-grid" id="batchGrid">${state.batches.length ? state.batches.map(renderBatchCard).join('') : `<div class="empty-state"><strong>${text('এখনও কোনো ব্যাচ নেই', 'No batches yet')}</strong><p>${text('প্রথম ব্যাচ যোগ করে মাসিক ক্লাস শিট শুরু করুন।', 'Add a first batch to start the monthly class sheet.')}</p><button class="btn teal" data-batch-action="new-batch">➕ ${text('ব্যাচ যোগ করুন', 'Add batch')}</button></div>`}</section><footer class="dashboard-contact" aria-label="সহায়তা ও মতামত"><span>${text('সহায়তা বা মতামতের জন্য:', 'For help or feedback:')}</span><a href="mailto:robiul20202090@proton.me">robiul20202090@proton.me</a> · <a href="privacy.html">🔒 ${text('গোপনীয়তা নীতি', 'Privacy')}</a> · <button type="button" class="text-button" data-action="report-bug">🐞 ${text('সমস্যা জানান', 'Report issue')}</button></footer>`;
  bindImeInput($('#batchSearch'), val => {
    const q = val.trim().toLowerCase();
    $('#batchGrid').innerHTML = getState().batches.filter(b => !q || [b.name, b.schedule, b.note, curriculumLabel(b.curriculum), b.level, ...(b.subjects || [])].filter(Boolean).join(' ').toLowerCase().includes(q)).map(renderBatchCard).join('') || `<div class="empty-state"><strong>${text('কোনো ব্যাচ পাওয়া যায়নি', 'No matching batch found')}</strong></div>`;
  }, { inputmode: 'search', enterkeyhint: 'search', autocapitalize: 'none' });
  window.dispatchEvent(new CustomEvent('spt-render', { detail: { themeOnly: true } }));
  window.SPTAppGuide?.scheduleAutoTour?.('dash-batches', 560);
};

const batchTabsConfig = (w, month) => {
  const unpaid = Object.values(month.fees?.records || {}).filter(r => r.status === 'due' || r.status === 'partial').length;
  const ctCount = (month.exams || []).length;
  return [
    { key: 'sheet', icon: '📅', tone: 'teal', label: text('মাসিক ক্লাস শিট', 'Class sheet'), short: text('ক্লাস শিট', 'Sheet'), badge: '' },
    { key: 'students', icon: '👥', tone: 'blue', label: text('শিক্ষার্থী ও উপস্থিতি', 'Learners & attendance'), short: text('শিক্ষার্থী', 'Learners'), badge: w.members.length ? String(w.members.length) : '' },
    { key: 'fees', icon: '💳', tone: 'amber', label: text('মাসিক ফি', 'Monthly fee'), short: text('মাসিক ফি', 'Fees'), badge: unpaid ? String(unpaid) : '' },
    { key: 'exams', icon: '📝', tone: 'indigo', label: text('ক্লাস টেস্ট (CT)', 'Class tests (CT)'), short: text('পরীক্ষা/CT', 'Tests/CT'), badge: ctCount ? String(ctCount) : '' },
    { key: 'summary', icon: '📊', tone: 'leaf', label: text('মাসিক হাইলাইট', 'Monthly highlight'), short: text('হাইলাইট', 'Highlight'), badge: '' }
  ];
};

const renderWorkspace = () => {
  const x = active();
  if (!x) return renderBatchList();
  const { batch, w, month } = x;
  const routine = routineFor(batch);
  const classLabel = batch.level ? text(`শ্রেণি ${batch.level}`, `Class ${batch.level}`) : text('শ্রেণি উল্লেখ নেই', 'Class not specified');
  const subjects = (batch.subjects || []).map(subjectText).join(' · ') || text('বিষয় নেই', 'No subjects');
  const tabs = batchTabsConfig(w, month);

  main.innerHTML = `<section class="batch-hero"><button class="text-button batch-back-btn" data-batch-action="back">← ${text('ব্যাচে ফিরুন', 'Back to batches')}</button><div class="batch-hero-row"><div><p>▦ ${text('ব্যাচ কর্মক্ষেত্র', 'Batch workspace')}</p><h1>${esc(batch.name)}</h1><span>📚 ${esc(curriculumLabel(batch.curriculum))} · 🏫 ${esc(classLabel)} · 📖 ${esc(subjects)} · 👥 ${w.members.length} ${text('শিক্ষার্থী', 'learners')}</span><small>🕒 ${esc(batch.time ? scheduleTime(batch.time) : batch.schedule || text('সময়সূচি যোগ করা হয়নি', 'Schedule not added'))}${batch.note ? ` · 📝 ${esc(batch.note)}` : ''}</small></div><div class="batch-hero-actions"><button class="btn outline" data-batch-action="open-guide">📖 ${text('গাইড', 'Guide')}</button><button class="btn outline" data-batch-action="edit-batch">✏️ ${text('সম্পাদনা', 'Edit')}</button><button class="btn outline danger-lite" data-batch-action="delete-batch">🗑 ${text('ট্র্যাশে সরান', 'Trash')}</button></div></div></section><nav class="batch-tabs batch-tabs-grid" aria-label="${text('ব্যাচ কর্মক্ষেত্র', 'Batch workspace')}">${tabs.map(tb => `<button class="batch-tab tone-${tb.tone} ${activeTab === tb.key ? 'active' : ''}" data-batch-tab="${tb.key}"><span class="batch-tab-ico" aria-hidden="true">${tb.icon}</span><span class="batch-tab-txt">${tb.short}</span>${tb.badge ? `<b class="batch-tab-badge">${esc(tb.badge)}</b>` : ''}</button>`).join('')}</nav><section id="batchPanel">${activeTab === 'sheet' ? sheetView(batch, w, routine, month) : activeTab === 'students' ? studentsView(batch, w, month) : activeTab === 'fees' ? feesView(batch, w, month) : activeTab === 'exams' ? examsView(batch, w, month) : summaryView(batch, w, month)}</section>`;
  requestAnimationFrame(() => syncTabGlideIndicator(main.querySelector('.batch-tabs'), '.batch-tab.active', 'batch-tabs'));
  window.SPTAppGuide?.scheduleAutoTour?.('batch-workspace', 560);
};

const monthNav = (w, title = text('মাস নির্বাচন', 'Select month')) => `<div class="batch-toolbar"><label>📅 ${title}<div class="month-stepper"><button type="button" class="mini-add month-step-btn" data-batch-action="prev-month" aria-label="${text('আগের মাস', 'Previous month')}">◀</button><select data-batch-month>${Array.from({ length: 15 }, (_, i) => { const d = new Date(); d.setMonth(d.getMonth() + i - 5); const k = monthKey(d); return `<option value="${k}" ${w.selectedMonth === k ? 'selected' : ''}>${monthLabel(k)}</option>`; }).join('')}</select><button type="button" class="mini-add month-step-btn" data-batch-action="next-month" aria-label="${text('পরের মাস', 'Next month')}">▶</button></div></label></div>`;

const routineControls = (w, routine) => `<div class="batch-routine-controls"><label>🗓️ ${text('সক্রিয় রুটিন', 'Active routine')}<select data-active-routine>${w.routines.map(item => `<option value="${item.id}" ${item.id === routine.id ? 'selected' : ''}>${esc(routineText(item.name))}</option>`).join('')}</select></label><button class="btn outline" data-batch-action="apply-routine">⚡ ${text('প্রয়োগ করুন', 'Apply')}</button><button class="btn outline" data-batch-action="routine">⚙️ ${text('রুটিন সম্পাদনা', 'Edit routine')}</button></div>`;

const buildTodayFocusBanner = (batch, w, month) => {
  const today = new Date();
  const todayKey = localDateKey(today);
  if (w.selectedMonth !== monthKey(today)) return '';
  const todayRows = Object.values(month.rows || {}).filter(r => r.date === todayKey);
  if (!todayRows.length) return '';
  const isHoliday = Boolean(month.holidays?.[todayKey]);
  const a = month.attendance?.[todayKey];
  const sum = a ? attendanceSummary(a) : null;
  const subjectsLine = [...new Set(todayRows.map(r => subjectText(r.subject)))].join(' · ');
  const weekNo = Math.min(5, Math.floor((today.getDate() - 1) / 7) + 1);
  return `<section class="batch-today-focus ${isHoliday ? 'is-holiday' : ''}"><div><small>🎯 ${text('আজকের নির্ধারিত ক্লাস', 'Today’s scheduled class')} · ${DAYS.find(d => d.js === today.getDay())?.label || ''} (${bnDate(today)})</small><strong>${esc(subjectsLine)}${isHoliday ? ` · 🚫 ${text('ছুটি চিহ্নিত', 'Marked holiday')}` : ''}</strong><span>${sum ? `✓ ${sum.present} ${text('উপস্থিত', 'present')} · ${sum.absent} ${text('অনুপস্থিত', 'absent')} · ${sum.late} ${text('দেরি', 'late')}` : text('আজকের উপস্থিতি এখনও নেওয়া হয়নি', 'Today’s attendance not recorded yet')}</span></div><div class="batch-today-focus-actions">${!isHoliday ? `<button type="button" class="quick-att-all-btn" data-batch-action="quick-all-present" data-date="${todayKey}">✓ ${text('সবাই উপস্থিত', 'All Present')}</button><button type="button" class="btn outline" data-batch-action="attendance" data-date="${todayKey}">✋ ${text('হাজিরা নিন', 'Attendance')}</button>` : ''}<button type="button" class="btn teal" data-batch-action="jump-date" data-date="${todayKey}" data-week="${weekNo}">⬇️ ${text('আজকের পাঠে যান', 'Jump to today')}</button></div></section>`;
};

const sheetView = (batch, w, routine, month) => {
  const byWeek = {};
  Object.entries(month.rows).forEach(([key, row]) => {
    const d = new Date(`${row.date}T12:00:00`);
    const week = Math.min(5, Math.floor((d.getDate() - 1) / 7) + 1);
    (byWeek[week] ||= []).push([key, row]);
  });
  const weekNums = Object.keys(byWeek).map(Number).sort((a, b) => a - b);
  const openWeeks = getOpenWeeks(w.selectedMonth, weekNums);
  return `${buildTodayFocusBanner(batch, w, month)}<section class="batch-sheet-head"><div><p>📅 ${text('মাসিক ক্লাস রেকর্ড', 'Monthly class record')}</p><h2>${monthLabel(w.selectedMonth)}</h2><small>🗓️ ${text('এই মাসে প্রয়োগ', 'Applied this month')}: ${esc(routineText(month.routineSnapshot.name))}</small></div>${monthNav(w)}${routineControls(w, routine)}<div class="batch-print-actions"><button class="btn teal" data-batch-action="extra-class-modal">➕ ${text('অতিরিক্ত ক্লাস যোগ', 'Add extra class')}</button><button class="btn outline" data-batch-action="print-blank">🖨️ ${text('ফাঁকা শিট প্রিন্ট', 'Print blank sheet')}</button><button class="btn outline" data-batch-action="print-complete">📄 ${text('সম্পন্ন শিট প্রিন্ট', 'Print completed sheet')}</button></div><p class="batch-paper-note">💡 ${text('ডাটা স্বয়ংক্রিয়ভাবে সংরক্ষিত হয়। কম র‍্যাম খরচে দ্রুত চালানোর জন্য শুধু সক্রিয় সপ্তাহ খোলা রাখা হয়েছে — যেকোনো সপ্তাহে চাপ দিলেই খুলে যাবে।', 'Edits auto-save safely. Only the active week stays expanded for smooth mobile speed — tap any week header to open or collapse it.')}</p></section><div class="month-weeks">${weekNums.length ? weekNums.map(wk => weekBlock(wk, byWeek[wk], month, batch, openWeeks.has(wk))).join('') : `<div class="empty-state"><strong>${text('এই মাসে রুটিনের কোনো ক্লাস নেই', 'No scheduled class this month')}</strong><p>${text('রুটিন থেকে ক্লাসের দিন ও বিষয় যোগ করুন অথবা অতিরিক্ত ক্লাস যোগ করুন।', 'Add class days in the routine or add an extra class.')}</p></div>`}</div>`;
};

const weekBlock = (week, rows, month, batch, isOpen) => {
  const w = ensureWorkspace(batch);
  const dates = {};
  rows.forEach(([k, row]) => { (dates[row.date] ||= []).push([k, row]); });
  const dateKeys = Object.keys(dates).sort();
  const writtenCount = rows.filter(([, r]) => isWrittenRow(r)).length;
  const attCount = dateKeys.filter(d => month.attendance?.[d]).length;

  const headerHtml = `<header class="week-block-trigger" role="button" tabindex="0" aria-expanded="${isOpen ? 'true' : 'false'}" data-batch-action="toggle-week" data-week="${week}"><div><span>${isOpen ? '▾' : '▸'} 📅 ${text(`সপ্তাহ ${week}`, `Week ${week}`)}</span><small>${dateKeys.map(d => bnDate(new Date(`${d}T12:00:00`))).join(' · ')}</small></div><div class="week-meta-badges"><span class="week-meta-pill">${dateKeys.length} ${text('দিন', 'days')}</span>${attCount ? `<span class="week-meta-pill is-done">✓ ${attCount} ${text('হাজিরা', 'att')}</span>` : ''}${writtenCount ? `<span class="week-meta-pill is-topic">📖 ${writtenCount} ${text('পাঠ', 'topics')}</span>` : ''}</div></header>`;

  if (!isOpen) return `<article class="week-block is-collapsed" data-week-card="${week}">${headerHtml}</article>`;

  const dateCardsHtml = dateKeys.map(date => {
    const items = dates[date];
    const isHoliday = Boolean(month.holidays?.[date]);
    const a = month.attendance[date];
    const sum = a ? attendanceSummary(a) : null;
    const isExtra = (month.extraDates || []).includes(date);
    return `<section class="class-date ${isHoliday ? 'is-holiday-date' : ''}" data-class-date="${date}"><div class="class-date-head"><div><strong>${DAYS.find(day => day.js === new Date(`${date}T12:00:00`).getDay())?.label || ''} · ${bnDate(new Date(`${date}T12:00:00`))}</strong>${isExtra ? ` <span class="badge-extra-day">✨ ${text('অতিরিক্ত', 'Extra')}</span>` : ''}${isHoliday ? ` <span class="badge-holiday-day">🚫 ${text('ছুটি / বন্ধ', 'Holiday / Off')}</span>` : ''}</div><div class="class-date-actions">${!isHoliday ? `<button type="button" class="quick-att-all-btn" data-batch-action="quick-all-present" data-date="${date}" title="${text('১ ট্যাপে সবাই উপস্থিত সংরক্ষণ', 'Save everyone present in 1 tap')}">${text('✓ সবাই উপস্থিত', '✓ All Present')}</button><button class="attendance-summary ${sum ? 'saved' : ''}" data-batch-action="attendance" data-date="${date}">✋ ${sum ? `${sum.present} ${text('উপস্থিত', 'present')} · ${sum.absent} ${text('অনুপস্থিত', 'absent')} · ${sum.late} ${text('দেরি', 'late')}` : text('উপস্থিতি নিন', 'Record attendance')}</button>${sum && sum.absent > 0 ? `<button type="button" class="mini-add share-absent-chip" data-batch-action="copy-absent-alert" data-date="${date}" title="${text('অনুপস্থিত অভিভাবক বার্তা কপি', 'Copy absent parent alert')}">📲 ${text('অনুপস্থিত বার্তা', 'Absent alert')}</button>` : ''}` : ''}<button type="button" class="mini-add holiday-toggle-btn ${isHoliday ? 'active' : ''}" data-batch-action="toggle-holiday" data-date="${date}">${isHoliday ? `↩️ ${text('ক্লাস চালু', 'Restore day')}` : `🚫 ${text('ছুটি', 'Holiday')}`}</button></div></div>${isHoliday ? `<p class="holiday-note-banner">🚫 ${text('এই দিনটি ছুটি বা বন্ধ হিসেবে চিহ্নিত — উপস্থিতি হারে প্রভাব ফেলবে না।', 'Marked as Holiday / Off — excluded from attendance rate calculations.')}</p>` : `<div class="batch-row-table"><div class="batch-row-labels"><span>📖 ${text('বিষয়', 'Subject')}</span><span>📚 ${text('আজকের টপিক ও বই', 'Today’s topic & Book')}</span><span>✏️ ${text('গ্রুপ হোমওয়ার্ক', 'Group homework')}</span><span>➡️ ${text('পরের ক্লাস', 'Next class')}</span></div>${items.map(([key, row]) => {
      const done = isBatchTopicDone(w, row);
      const remarksOpen = openRemarkRowKey === key;
      const subs = Array.isArray(row.subtopics) && row.subtopics.length ? `<div class="batch-subtopic-chips">${row.subtopics.map(st => `<span>${esc(st)}</span>`).join('')}</div>` : '';
      const activeRemarks = remarksOpen ? getActiveQuickRemarks(langCode()) : [];
      const remarkTray = remarksOpen ? `<div class="batch-row-remark-tray" data-remark-tray="${esc(key)}">${activeRemarks.map(r => {
        const on = textContainsPhrase(row.homework || '', r.label, r.altLabel);
        return `<button type="button" class="batch-remark-chip tone-${r.tone} ${on ? 'active' : ''}" data-batch-action="apply-row-remark" data-row="${esc(key)}" data-phrase="${esc(r.label)}" data-alt="${esc(r.altLabel || '')}">${on ? '✓ ' : (r.tone === 'pos' ? '+ ' : '• ')}${esc(r.label)}</button>`;
      }).join('')}<button type="button" class="batch-remark-chip is-manage" data-batch-action="manage-quick-remarks">⚙ ${text('নিজস্ব ট্যাগ', 'Custom Tags')}</button></div>` : '';
      return `<div class="batch-class-row"><strong>${esc(subjectText(row.subject))}${row.track === 'pattern' ? ' <small class="batch-pat-tag">🎯</small>' : ''}${row.isExtra ? ' <small class="badge-extra-row">✨</small>' : ''}</strong><div class="batch-topic-cell"><input type="text" autocomplete="on" autocorrect="on" autocapitalize="sentences" spellcheck="true" data-row="${esc(key)}" data-field="topic" value="${esc(row.topic)}" placeholder="${text('টপিক লিখুন', 'Write topic')}"><div class="batch-topic-actions"><button type="button" class="mini-add" data-batch-action="pick-topic" data-row="${esc(key)}">${text('📚 বই/ধাঁচ', '📚 Book/Pat')}</button><button type="button" class="mini-add batch-done-btn ${done ? 'done' : ''}" data-batch-action="toggle-topic-done" data-row="${esc(key)}">${done ? text('✓ সম্পন্ন', '✓ Done') : text('☐ চলমান', '☐ Ongoing')}</button><button type="button" class="mini-add ${remarksOpen ? 'active' : ''}" data-batch-action="toggle-row-remarks" data-row="${esc(key)}">💬 ${text('ট্যাগ', 'Tags')}</button></div>${subs}</div><input type="text" autocomplete="on" autocorrect="on" autocapitalize="sentences" spellcheck="true" data-row="${esc(key)}" data-field="homework" value="${esc(row.homework)}" placeholder="${text('হোমওয়ার্ক', 'Homework')}"><input type="text" autocomplete="on" autocorrect="on" autocapitalize="sentences" spellcheck="true" data-row="${esc(key)}" data-field="nextTask" value="${esc(row.nextTask)}" placeholder="${text('পরের কাজ', 'Next task')}">${remarkTray}</div>`;
    }).join('')}</div>`}</section>`;
  }).join('');

  return `<article class="week-block is-open" data-week-card="${week}">${headerHtml}${dateCardsHtml}</article>`;
};

const studentsView = (batch, w, month) => `<section class="batch-panel-head"><div><p>👥 ${text('শিক্ষার্থী ও উপস্থিতি', 'Learners & attendance')}</p><h2>${w.members.length} ${text('জন শিক্ষার্থী', 'learners')}</h2><span>${text('পূর্ণ শিক্ষার্থী ও শুধু ব্যাচের নাম একই তালিকায় রাখা যায়; মাসের হাজিরা ও ফি সংকেত পাশেই দেখা যাবে।', 'Keep dashboard & batch-only learners together with live attendance and fee badges.')}</span></div><div class="batch-add-actions"><button class="btn outline" data-batch-action="add-existing">🏫 ${text('ড্যাশবোর্ড থেকে যোগ করুন', 'Add from dashboard')}</button><button class="btn teal" data-batch-action="add-name">➕ ${text('নাম যোগ করুন', 'Add name')}</button><button class="mini-add" data-batch-action="paste-names">📋 ${text('অনেক নাম একসাথে', 'Add many names at once')}</button></div></section><section class="roster-toolbar"><label class="search-field"><span>⌕</span><input id="memberSearch" type="text" inputmode="search" enterkeyhint="search" autocomplete="on" autocorrect="on" spellcheck="true" placeholder="${text('শিক্ষার্থীর নাম খুঁজুন', 'Search learner name')}"></label></section><section id="memberList" class="member-list">${w.members.length ? w.members.map((m, idx) => memberRow(w, month, m, idx + 1)).join('') : `<div class="empty-state"><strong>${text('এখনও কোনো শিক্ষার্থী নেই', 'No learners yet')}</strong><p>${text('নাম লিখে অথবা ড্যাশবোর্ড থেকে শিক্ষার্থী যোগ করুন।', 'Add a name or select a learner from the dashboard.')}</p></div>`}</section>`;

const memberRow = (w, month, m, serial) => {
  const fee = feeRecord(month, m.id);
  const att = computeMemberAttendanceStats(month.attendance, m.id, month.holidays);
  const attTone = !att.total ? 'is-none' : att.percent >= 75 ? 'is-good' : att.percent >= 50 ? 'is-mid' : 'is-low';
  const feeTone = fee.status === 'paid' ? 'is-good' : fee.status === 'partial' ? 'is-mid' : fee.status === 'due' ? 'is-low' : 'is-none';
  return `<article class="member-row"><span class="member-no">${String(serial).padStart(2, '0')}</span><div><strong>${esc(m.name)}</strong><div class="member-badges-row"><span class="member-type">${m.source === 'full' ? `🎓 ${text('পূর্ণ', 'Full')}` : `📋 ${text('শুধু ব্যাচে', 'Batch only')}`}</span><span class="member-chip ${attTone}">✋ ${att.total ? `${att.present}/${att.total} (${att.percent}%)` : text('হাজিরা নেই', 'No att')}</span><span class="member-chip ${feeTone}">💳 ${feeText(fee.status)}</span>${att.consecutiveAbsences >= 2 ? `<span class="member-chip is-warn">⚠️ ${text(`টানা ${att.consecutiveAbsences} অনুপস্থিত`, `${att.consecutiveAbsences} missed in a row`)}</span>` : ''}</div></div><div class="member-actions"><button class="mini-add" data-batch-action="member-wa-summary" data-member="${esc(m.id)}">💬 ${text('সারাংশ', 'Share')}</button>${m.source === 'full' ? `<button class="mini-add btn-member-open" data-batch-action="open-student-next" data-student="${esc(m.studentId)}">📖 ${text('খুলুন →', 'Open →')}</button>` : ''}<button class="mini-add danger-lite" data-batch-action="remove-member" data-member="${esc(m.id)}">🗑 ${text('সরান', 'Remove')}</button></div></article>`;
};

const renderFeeOverviewHtml = (month, records, totals) => {
  const methodChips = FEE_METHOD_LIST
    .filter(m => totals.methodTotals[m.id] > 0)
    .map(m => `<span class="fee-method-chip">💰 ${feeMethodLabel(m.id, langCode())}: <b>৳${moneyText(totals.methodTotals[m.id])}</b></span>`)
    .join('');

  return `<section class="fee-kpi-grid"><article class="fee-kpi-card is-paid"><small>💰 ${text('এই মাসে প্রাপ্ত', 'Received')}</small><strong>৳${moneyText(totals.received)}</strong></article><article class="fee-kpi-card"><small>🎯 ${text('প্রত্যাশিত', 'Expected')}</small><strong>৳${moneyText(totals.expected)}</strong></article><article class="fee-kpi-card is-partial"><small>✅ ${text('পরিশোধিত / আংশিক', 'Paid / Partial')}</small><strong>${totals.paid} / ${totals.partial}</strong></article><article class="fee-kpi-card is-due"><small>⏳ ${text('বাকি / অলিখিত', 'Due / Unrecorded')}</small><strong>${totals.due} / ${totals.notRecorded}</strong></article></section><section class="fee-summary fee-summary-rich"><span class="received-total"><b>${text('এই মাসে প্রাপ্ত', 'Received this month')}</b><strong>৳${moneyText(totals.received)}</strong></span><span class="expected-total">${text('প্রত্যাশিত', 'Expected')} ৳${moneyText(totals.expected)}</span><span class="paid">${text('পরিশোধিত', 'Paid')} ${totals.paid}</span><span class="partial">${text('আংশিক', 'Partially paid')} ${totals.partial}</span><span class="due">${text('বাকি', 'Due')} ${totals.due}</span><span>${text('রেকর্ড হয়নি', 'Not recorded')} ${totals.notRecorded}</span>${methodChips}</section>`;
};

const feesView = (batch, w, month) => {
  const records = feeRoster(w, month);
  const totals = computeFeeTotals(month, records);
  const visible = records.filter(m => {
    const st = feeRecord(month, m.id).status;
    if (feeFilter === 'unpaid') return st === 'due' || st === 'partial';
    if (feeFilter === 'paid') return st === 'paid';
    if (feeFilter === 'notRecorded') return st === 'notRecorded';
    return true;
  });

  return `<section class="batch-panel-head fee-head"><div><p>💳 ${text('মাসিক ফি', 'Monthly fee')}</p><h2>${monthLabel(w.selectedMonth)}</h2><span>${text('শুধু শিক্ষক-ব্যবহারের ব্যক্তিগত রেকর্ড; ১-ট্যাপে অবস্থা, মাধ্যম (bKash/নগদ) ও বকেয়া রিমাইন্ডার কপি করা যাবে।', 'Private teacher ledger only; 1-tap status pills, payment methods, and due reminders.')}</span></div>${monthNav(w, text('ফি মাস', 'Fee month'))}</section><section class="fee-setting"><label>🏷️ ${text('প্রত্যাশিত মাসিক ফি (৳)', 'Expected monthly fee (৳)')}<input id="expectedFee" inputmode="decimal" value="${esc(month.fees.expected)}" placeholder="${text('যেমন: 1000', 'e.g. 1000')}"></label><span>${text('একবার লিখলে সব শিক্ষার্থীর জন্য প্রয়োগ হবে। কারো ছাড়/নিজস্ব ফি থাকলে সারি থেকে ⚙️ চাপুন।', 'Applies to all learners; tap ⚙️ on any learner card to set a custom fee or discount.')}</span></section><div id="feeOverviewHost">${renderFeeOverviewHtml(month, records, totals)}</div><section class="fee-filter-bar"><div class="fee-filter-pills">${[['all', `📋 ${text('সব', 'All')} (${records.length})`], ['unpaid', `🔴 ${text('বাকি ও আংশিক', 'Due & Partial')} (${totals.due + totals.partial})`], ['paid', `🟢 ${text('পরিশোধিত', 'Paid')} (${totals.paid})`], ['notRecorded', `⚪ ${text('অলিখিত', 'Unrecorded')} (${totals.notRecorded})`]].map(([k, lbl]) => `<button type="button" class="mini-add ${feeFilter === k ? 'active' : ''}" data-batch-action="set-fee-filter" data-filter="${k}">${lbl}</button>`).join('')}</div><div style="display:flex;gap:6px;flex-wrap:wrap"><button type="button" class="btn outline" data-batch-action="copy-all-dues">📲 ${text('বকেয়া তালিকা কপি', 'Copy due list')}</button><button type="button" class="btn outline" data-batch-action="export-batch-csv">📊 ${text('CSV / Excel ডাউনলোড', 'Export CSV')}</button></div></section><section id="feeListHost" class="fee-list">${visible.length ? visible.map(m => feeRow(month, m)).join('') : `<div class="empty-state"><strong>${records.length ? text('এই ফিল্টারে কোনো শিক্ষার্থী নেই', 'No learners match this filter') : text('ফি রেকর্ডের জন্য শিক্ষার্থী যোগ করুন', 'Add learners to begin fee records')}</strong></div>`}</section>`;
};

const feeRow = (month, m) => {
  const r = feeRecord(month, m.id);
  const memberExpected = computeMemberExpectedFee(month.fees.expected, r);
  const shownAmount = r.status === 'paid' ? String(memberExpected) : r.amount;
  const hasCustomOrDiscount = (r.customExpected !== undefined && r.customExpected !== '' && r.customExpected !== null) || money(r.discount) > 0;
  const showAdjust = expandedFeeAdjust.has(m.id);
  const changeText = r.updatedAt ? `${text('আপডেট', 'Updated')}: ${paymentDateTime(r.updatedAt)}` : text('এখনও তারিখ নেই', 'No date yet');
  const cardTone = r.status === 'paid' ? 'tone-paid' : r.status === 'partial' ? 'tone-partial' : r.status === 'due' ? 'tone-due' : '';

  return `<article class="fee-row fee-row-v2 ${cardTone}" data-fee-card="${esc(m.id)}"><div class="fee-card-top"><div class="fee-student"><strong>${esc(m.name)}</strong><small class="fee-expected-line" data-fee-expected-line="${esc(m.id)}">${studentLabel(m)} · ${text('প্রত্যাশিত', 'Expected')}: ${memberExpected || month.fees.expected ? `৳${moneyText(memberExpected)}` : text('নির্ধারণ নেই', 'Not set')}${hasCustomOrDiscount ? ` <span class="fee-custom-tag">✨ ${text('নিজস্ব/ছাড়', 'Custom')}</span>` : ''}</small><em class="fee-change-date" data-fee-updated-line="${esc(m.id)}">${esc(changeText)}</em></div><div class="fee-quick-pills" role="group" aria-label="${text('ফি অবস্থা', 'Fee status')}"><button type="button" class="fee-pill is-paid ${r.status === 'paid' ? 'active' : ''}" data-batch-action="set-fee-status" data-member="${esc(m.id)}" data-status="paid">✓ ${text('দিয়েছে', 'Paid')}</button><button type="button" class="fee-pill is-partial ${r.status === 'partial' ? 'active' : ''}" data-batch-action="set-fee-status" data-member="${esc(m.id)}" data-status="partial">◐ ${text('আংশিক', 'Partial')}</button><button type="button" class="fee-pill is-due ${r.status === 'due' ? 'active' : ''}" data-batch-action="set-fee-status" data-member="${esc(m.id)}" data-status="due">✕ ${text('বাকি', 'Due')}</button>${r.status !== 'notRecorded' ? `<button type="button" class="fee-pill is-reset" data-batch-action="set-fee-status" data-member="${esc(m.id)}" data-status="notRecorded" title="${text('রিসেট', 'Reset')}">↺</button>` : ''}</div></div><div class="fee-card-inputs"><label><span>৳ ${text('প্রাপ্ত', 'Amount')}</span><input data-fee-amount="${esc(m.id)}" inputmode="decimal" value="${esc(shownAmount)}" placeholder="${text('প্রাপ্ত টাকা', 'Amount')}" ${r.status === 'partial' ? '' : 'disabled'}></label><label><span>🏦 ${text('মাধ্যম', 'Method')}</span><select data-fee-method="${esc(m.id)}">${FEE_METHOD_LIST.map(mt => `<option value="${mt.id}" ${(r.method || 'cash') === mt.id ? 'selected' : ''}>${feeMethodLabel(mt.id, langCode())}</option>`).join('')}</select></label><label class="fee-note-col"><span>📝 ${text('নোট', 'Note')}</span><input data-fee-note="${esc(m.id)}" value="${esc(r.note || '')}" placeholder="${text('যেমন: ২য় কিস্তি / bKash নং', 'e.g. Installment / Tx note')}"></label><div class="fee-card-tools"><button type="button" class="mini-add ${showAdjust || hasCustomOrDiscount ? 'active' : ''}" data-batch-action="toggle-fee-adjust" data-member="${esc(m.id)}">⚙️ ${text('ছাড়/ফি', 'Custom')}</button>${(r.status === 'due' || r.status === 'partial') ? `<button type="button" class="mini-add fee-remind-btn" data-batch-action="copy-member-due" data-member="${esc(m.id)}">💬 ${text('রিমাইন্ডার', 'Remind')}</button>` : ''}</div></div>${showAdjust ? `<div class="fee-adjust-tray"><label>${text('নিজস্ব মাসিক ফি (ঐচ্ছিক ৳)', 'Custom monthly fee (optional ৳)')}<input data-fee-custom="${esc(m.id)}" inputmode="decimal" value="${esc(r.customExpected ?? '')}" placeholder="${text('যেমন: 800 (মূল ফি বদলাতে)', 'Leave blank for default')}"></label><label>${text('ছাড় / মওকুফ (৳)', 'Discount / Waiver (৳)')}<input data-fee-discount="${esc(m.id)}" inputmode="decimal" value="${esc(r.discount ?? '')}" placeholder="${text('যেমন: 200', 'e.g. 200')}"></label></div>` : ''}</article>`;
};

/**
 * Updates fee KPI overview and card text/values without detaching live inputs or buttons on blur.
 */
function refreshFeeTextAndOverviewInPlace(memberId = '') {
  const x = active();
  if (!x) return;
  const { w, month } = x;
  const records = feeRoster(w, month);
  const totals = computeFeeTotals(month, records);
  const ov = $('#feeOverviewHost');
  if (ov) ov.innerHTML = renderFeeOverviewHtml(month, records, totals);

  const unpaid = totals.due + totals.partial;
  const feeTab = document.querySelector('[data-batch-tab="fees"] .batch-tab-badge');
  if (feeTab) feeTab.textContent = unpaid ? String(unpaid) : '';

  const targets = memberId ? records.filter(it => it.id === memberId) : records;
  targets.forEach(m => {
    const r = feeRecord(month, m.id);
    const memberExpected = computeMemberExpectedFee(month.fees.expected, r);
    const hasCustomOrDiscount = (r.customExpected !== undefined && r.customExpected !== '' && r.customExpected !== null) || money(r.discount) > 0;
    const expEl = document.querySelector(`[data-fee-expected-line="${CSS.escape(m.id)}"]`);
    if (expEl) {
      expEl.innerHTML = `${studentLabel(m)} · ${text('প্রত্যাশিত', 'Expected')}: ${memberExpected || month.fees.expected ? `৳${moneyText(memberExpected)}` : text('নির্ধারণ নেই', 'Not set')}${hasCustomOrDiscount ? ` <span class="fee-custom-tag">✨ ${text('নিজস্ব/ছাড়', 'Custom')}</span>` : ''}`;
    }
    const updEl = document.querySelector(`[data-fee-updated-line="${CSS.escape(m.id)}"]`);
    if (updEl) updEl.textContent = r.updatedAt ? `${text('আপডেট', 'Updated')}: ${paymentDateTime(r.updatedAt)}` : text('এখনও তারিখ নেই', 'No date yet');
    if (r.status === 'paid') {
      const amtEl = document.querySelector(`[data-fee-amount="${CSS.escape(m.id)}"]`);
      if (amtEl) amtEl.value = String(memberExpected);
    }
  });
}

function updateFeeCardAndOverviewInPlace(memberId) {
  const x = active();
  if (!x) return;
  const { w, month } = x;
  const records = feeRoster(w, month);
  const totals = computeFeeTotals(month, records);
  const ov = $('#feeOverviewHost');
  if (ov) ov.innerHTML = renderFeeOverviewHtml(month, records, totals);

  // Update tab badge without rebuilding whole workspace
  const unpaid = totals.due + totals.partial;
  const feeTab = document.querySelector('[data-batch-tab="fees"] .batch-tab-badge');
  if (feeTab) feeTab.textContent = unpaid ? String(unpaid) : '';

  const m = records.find(item => item.id === memberId);
  const existing = document.querySelector(`[data-fee-card="${CSS.escape(memberId)}"]`);
  if (m && existing) {
    existing.outerHTML = feeRow(month, m);
  } else {
    renderWorkspace();
  }
}

const renderExamAnalyticsHtml = (current, stats) => `<article class="fee-kpi-card"><small>📖 ${text('বিষয় ও তারিখ', 'Subject & Date')}</small><strong>${esc(subjectText(current.subject))}</strong><span>${current.date ? bnDate(new Date(`${current.date}T12:00:00`)) : ''} · ${text('পূর্ণমান', 'Full')}: ${stats.fullMarks}</span></article><article class="fee-kpi-card is-paid"><small>📊 ${text('ব্যাচ গড়', 'Batch average')}</small><strong>${stats.enteredCount ? `${stats.average} / ${stats.fullMarks}` : '—'}</strong><span>${stats.enteredCount ? `${stats.avgPct}% · ${stats.enteredCount} ${text('জন দিয়েছে', 'scored')}` : text('নম্বর লেখা হয়নি', 'No scores yet')}</span></article><article class="fee-kpi-card is-partial"><small>🏆 ${text('সর্বোচ্চ ও শীর্ষ ৩', 'Highest & Top 3')}</small><strong>${stats.enteredCount ? `${stats.highest}` : '—'}</strong><span>${stats.scoredRows.slice(0, 3).map((r, i) => `${['🥇', '🥈', '🥉'][i] || `#${r.rank}`} ${esc(r.member.name)} (${r.mark})`).join(' · ') || text('নম্বর দিন', 'Enter marks')}</span></article>`;

function refreshExamAnalyticsAndRanksInPlace(examId) {
  const x = active();
  if (!x) return;
  const current = (x.month.exams || []).find(e => e.id === examId);
  if (!current) return;
  const roster = feeRoster(x.w, x.month);
  const stats = computeExamStats(current, roster);
  const host = $('#examAnalyticsHost');
  if (host) host.innerHTML = renderExamAnalyticsHtml(current, stats);
  const rankMap = new Map(stats.scoredRows.map(r => [r.member.id, r]));
  roster.forEach(m => {
    const rawScore = current.scores?.[m.id];
    const isAbs = rawScore === 'ABSENT';
    const rankRow = rankMap.get(m.id);
    const card = document.querySelector(`[data-exam-row="${CSS.escape(m.id)}"]`);
    if (card) {
      card.classList.toggle('is-absent', isAbs);
      card.classList.toggle('is-scored', Boolean(!isAbs && rankRow));
    }
    const line = document.querySelector(`[data-exam-rank-line="${CSS.escape(m.id)}"]`);
    if (line) {
      const cls = rankRow ? classifyScore(rankRow.pct, true, langCode(), loadGradingConfig()) : null;
      line.textContent = rankRow ? `🏅 ${text('মেধাক্রম', 'Rank')} #${rankRow.rank} · ${rankRow.pct}% (${cls.grade} · ${cls.label})` : isAbs ? `🚫 ${text('অনুপস্থিত', 'Absent')}` : text('নম্বর দেওয়া হয়নি', 'Not entered');
    }
  });
}

const examsView = (batch, w, month) => {
  const exams = month.exams || [];
  if (!exams.length) {
    return `<section class="batch-panel-head"><div><p>📝 ${text('ক্লাস টেস্ট ও মূল্যায়ন (CT)', 'Batch Class Tests (CT)')}</p><h2>${monthLabel(w.selectedMonth)}</h2><span>${text('দ্রুত সাপ্তাহিক বা অধ্যায়ভিত্তিক কুইজ/মডেল টেস্টের নম্বর, গড় ও মেধাক্রম রাখুন।', 'Log fast batch CT/quiz marks with automatic ranks, average, and shareable results.')}</span></div>${monthNav(w)}</section><div class="empty-state exam-empty-state"><strong>📝 ${text('এই মাসে এখনও কোনো ক্লাস টেস্ট যোগ হয়নি', 'No class tests added this month')}</strong><p>${text('নতুন ক্লাস টেস্ট তৈরি করলে এক ক্লিকেই সব শিক্ষার্থীর নম্বর ও মেধাক্রম তৈরি হবে।', 'Create a class test to record marks for all batch learners in seconds.')}</p><button type="button" class="btn teal" data-batch-action="new-exam-modal">➕ ${text('নতুন ক্লাস টেস্ট যোগ করুন', 'New Class Test')}</button></div>`;
  }
  const current = exams.find(e => e.id === selectedExamId) || exams[0];
  selectedExamId = current.id;
  const roster = feeRoster(w, month);
  const stats = computeExamStats(current, roster);
  const rankMap = new Map(stats.scoredRows.map(r => [r.member.id, r]));

  const gCfg = loadGradingConfig();
  return `<section class="batch-panel-head"><div><p>📝 ${text('ক্লাস টেস্ট ও মূল্যায়ন (CT)', 'Batch Class Tests (CT)')}</p><h2>${monthLabel(w.selectedMonth)} · ${exams.length} ${text('টি টেস্ট', 'tests')}</h2><span>${text(`একবার নম্বর লিখলেই গড়, মেধাক্রম ও পাস মান (${gCfg.passMarkPct}%) হিসাব হয়।`, `Marks auto-save with rank and grading (${gCfg.passMarkPct}% pass rule).`)}</span></div>${monthNav(w)}</section><section class="exam-selector-bar"><div class="exam-chip-strip">${exams.map(ex => `<button type="button" class="mini-add exam-pick-chip ${ex.id === current.id ? 'active' : ''}" data-batch-action="select-exam" data-exam-id="${esc(ex.id)}">📝 ${esc(ex.title)} (${ex.fullMarks})</button>`).join('')}</div><div class="exam-toolbar-actions"><button type="button" class="btn teal" data-batch-action="new-exam-modal">➕ ${text('নতুন টেস্ট', 'New CT')}</button><button type="button" class="btn outline" data-batch-action="share-exam-result" data-exam-id="${esc(current.id)}">📋 ${text('ফলাফল কপি', 'Copy result')}</button><button type="button" class="btn outline danger-lite" data-batch-action="delete-exam" data-exam-id="${esc(current.id)}">🗑 ${text('মুছুন', 'Delete')}</button></div></section><section id="examAnalyticsHost" class="exam-analytics-grid">${renderExamAnalyticsHtml(current, stats)}</section><section class="exam-marks-list">${roster.length ? roster.map((m, idx) => {
    const rawScore = current.scores?.[m.id];
    const isAbs = rawScore === 'ABSENT';
    const rankRow = rankMap.get(m.id);
    const cls = rankRow ? classifyScore(rankRow.pct, true, langCode(), gCfg) : null;
    const numVal = (!isAbs && rawScore !== undefined && rawScore !== null) ? String(rawScore) : '';
    return `<article class="exam-score-row ${isAbs ? 'is-absent' : rankRow ? 'is-scored' : ''}" data-exam-row="${esc(m.id)}"><span class="member-no">${String(idx + 1).padStart(2, '0')}</span><div class="exam-score-learner"><strong>${esc(m.name)}</strong><small data-exam-rank-line="${esc(m.id)}">${rankRow ? `🏅 ${text('মেধাক্রম', 'Rank')} #${rankRow.rank} · ${rankRow.pct}% (${esc(cls.grade)} · ${esc(cls.label)})` : isAbs ? `🚫 ${text('অনুপস্থিত', 'Absent')}` : text('নম্বর দেওয়া হয়নি', 'Not entered')}</small></div><div class="exam-score-inputs"><input type="number" inputmode="decimal" min="0" max="${stats.fullMarks}" step="0.5" data-exam-id="${esc(current.id)}" data-exam-score="${esc(m.id)}" value="${esc(numVal)}" placeholder="/ ${stats.fullMarks}" ${isAbs ? 'disabled' : ''}><button type="button" class="mini-add exam-abs-btn ${isAbs ? 'active' : ''}" data-batch-action="toggle-exam-absent" data-exam-id="${esc(current.id)}" data-member="${esc(m.id)}">${text('অনু', 'Abs')}</button></div></article>`;
  }).join('') : `<div class="empty-state"><strong>${text('আগে ব্যাচে শিক্ষার্থী যোগ করুন', 'Add learners to record test scores')}</strong></div>`}</section>`;
};

const summaryView = (batch, w, month) => {
  const attendanceMembers = attendanceRoster(w, month);
  const feeMembers = feeRoster(w, month);
  const fee = computeFeeTotals(month, feeMembers);
  const dates = Object.keys(month.attendance || {}).filter(d => !month.holidays?.[d]).sort();
  const attendance = attendanceMembers.map(member => {
    const st = computeMemberAttendanceStats(month.attendance, member.id, month.holidays);
    return { ...member, ...st };
  });
  const attendanceRecorded = attendance.filter(item => item.total > 0);
  const average = attendanceRecorded.length ? Math.round(attendanceRecorded.reduce((sum, item) => sum + item.percent, 0) / attendanceRecorded.length) : 0;
  const receivedPercent = fee.expected ? Math.min(100, Math.round((fee.received / fee.expected) * 100)) : 0;

  const monthTaughtRows = Object.values(month.rows || {}).filter(r => String(r.topic || '').trim());
  const completedItems = Object.entries(w.syllabusCompleted || {});
  const bookDoneCount = completedItems.filter(([, v]) => v.track !== 'pattern').length;
  const patDoneCount = completedItems.filter(([, v]) => v.track === 'pattern').length;

  const attentionItems = [];
  attendance.forEach(a => {
    if (a.consecutiveAbsences >= 2) {
      attentionItems.push(`⚠️ <b>${esc(a.name)}</b>: ${text(`টানা ${a.consecutiveAbsences} ক্লাস অনুপস্থিত`, `${a.consecutiveAbsences} consecutive absences`)}`);
    } else if (a.total >= 3 && a.percent < 65) {
      attentionItems.push(`📉 <b>${esc(a.name)}</b>: ${text(`উপস্থিতি কম (${a.percent}%)`, `Low attendance (${a.percent}%)`)}`);
    }
  });
  const dueMembers = feeMembers.filter(m => {
    const st = feeRecord(month, m.id).status;
    return st === 'due' || st === 'partial';
  });

  const exams = month.exams || [];
  const examSummaries = exams.map(ex => ({ ex, stats: computeExamStats(ex, feeMembers) }));

  const attentionCard = `<article class="summary-card batch-attention-card"><header><p>🎯 ${text('শিক্ষকের মনোযোগ প্রয়োজন', 'Attention radar')}</p><h3>${text('জরুরি ফলো-আপ ও পদক্ষেপ', 'Priority follow-ups')}</h3></header>${attentionItems.length || dueMembers.length ? `<ul class="attention-list">${attentionItems.slice(0, 6).map(h => `<li>${h}</li>`).join('')}${dueMembers.length ? `<li>💳 ${text(`<b>${dueMembers.length} জন</b> শিক্ষার্থীর ফি বাকি বা আংশিক রয়েছে`, `<b>${dueMembers.length} learner(s)</b> have due or partial fees`)} <button type="button" class="mini-add" data-batch-action="jump-due-fees">${text('বকেয়া দেখুন →', 'View dues →')}</button></li>` : ''}</ul>` : `<div class="chart-empty is-happy">✅ ${text('এই মাসে গুরুতর অনুপস্থিতি বা ফলো-আপ সতর্কতা নেই!', 'No critical attendance or follow-up alerts this month!')}</div>`}</article>`;

  const ctCard = `<article class="summary-card batch-ct-summary-card"><header><p>📝 ${text('ক্লাস টেস্ট (CT) সারসংক্ষেপ', 'Class Test (CT) Highlights')}</p><h3>${exams.length} ${text('টি টেস্ট অনুষ্ঠিত', 'tests conducted')}</h3></header>${examSummaries.length ? `<div class="ct-mini-list">${examSummaries.map(({ ex, stats }) => `<div class="ct-mini-row"><div><strong>${esc(ex.title)}</strong><small>${esc(subjectText(ex.subject))} · ${text('পূর্ণমান', 'Full')} ${stats.fullMarks}</small></div><div><b>${stats.enteredCount ? `${text('গড়', 'Avg')} ${stats.average}` : text('নম্বর নেই', 'Pending')}</b><small>${stats.scoredRows[0] ? `🥇 ${esc(stats.scoredRows[0].member.name)} (${stats.scoredRows[0].mark})` : ''}</small></div></div>`).join('')}</div><button type="button" class="btn outline" style="margin-top:10px" data-batch-action="go-tab" data-tab="exams">📝 ${text('সব টেস্ট দেখুন →', 'Open all tests →')}</button>` : `<div class="chart-empty">${text('এখনও কোনো ক্লাস টেস্ট যোগ করা হয়নি। "পরীক্ষা/CT" ট্যাব থেকে শুরু করুন।', 'No class tests added yet. Add one from the Tests/CT tab.')}</div>`}</article>`;

  const syllabusCard = `<article class="summary-card batch-syllabus-card"><header><p>📖 ${text('ব্যাচ সিলেবাস অগ্রগতি', 'Batch syllabus progress')}</p><h3>${text('বই ও প্রশ্নের ধরন সম্পন্নতা', 'Book & Question Pattern tracker')}</h3><strong>${completedItems.length}${text('টি', '')}</strong><small>${text(`এই মাসে ক্লাস শিট লেখা হয়েছে: ${monthTaughtRows.length}টি ক্লাসে`, `Topics logged this month: ${monthTaughtRows.length}`)}${completedItems.length ? ` · 📖 ${text('বই', 'Book')} ${bookDoneCount} · 🎯 ${text('ধরন', 'Pattern')} ${patDoneCount}` : ''}</small></header>${completedItems.length ? `<div class="batch-syllabus-pills">${completedItems.slice(0, 24).map(([k, item]) => `<span class="batch-done-pill">${item.track === 'pattern' ? '🎯' : '📖'} <b>${esc(subjectText(item.subject))}</b>: ${esc(item.title)}<button type="button" data-batch-action="unmark-syllabus" data-skey="${esc(k)}" title="বাতিল">×</button></span>`).join('')}</div>` : `<div class="chart-empty">${text('মাসিক ক্লাস শিটে "✓ সম্পন্ন" বাটনে চাপ দিলে ব্যাচের সিলেবাস অগ্রগতি এখানে দেখাবে।', 'Mark "✓ Done" on Monthly class sheet topics to track batch completion here.')}</div>`}</article>`;

  return `<section class="batch-panel-head summary-head"><div><p>📊 ${text('মাসিক হাইলাইট', 'Monthly highlight')}</p><h2>${monthLabel(w.selectedMonth)}</h2><span>${text('উপস্থিতি, ফি, ক্লাস টেস্ট ও সিলেবাস—সবই নির্বাচিত মাসের বাস্তব ব্যাচ রেকর্ড থেকে হিসাব করা হয়েছে।', 'Attendance, fees, class tests, and syllabus calculated live from this month’s records.')}</span></div><div class="summary-head-actions">${monthNav(w, text('সারসংক্ষেপ মাস', 'Summary month'))}<button type="button" class="btn outline" data-batch-action="copy-month-highlight">📋 ${text('মাসিক রিপোর্ট কপি', 'Copy summary')}</button><button type="button" class="btn teal" data-batch-action="export-batch-csv">📊 ${text('CSV / Excel', 'Export CSV')}</button></div></section><div class="summary-chart-grid"><article class="summary-card attendance-card"><header><p>✋ ${text('উপস্থিতি চার্ট', 'Attendance chart')}</p><h3>${text('শিক্ষার্থীভিত্তিক মাসিক উপস্থিতি', 'Monthly attendance by learner')}</h3><strong>${attendanceRecorded.length ? `${average}%` : '—'}</strong><small>${attendanceRecorded.length ? `${attendanceRecorded.length} ${text('জনের উপস্থিত দিনের গড়', 'learners average attendance')} (${dates.length} ${text('কার্যদিবস', 'sessions')})` : text('এই মাসে এখনও উপস্থিতি নেওয়া হয়নি', 'No attendance recorded this month')}</small></header><p class="attendance-key"><span class="present-key">${text('উপস্থিত', 'Present')}</span><span class="late-key">${text('দেরি', 'Late')}</span><span class="absent-key">${text('অনুপস্থিত', 'Absent')}</span><em>${text('শুধু যে ক্লাসগুলোর উপস্থিতি নেওয়া হয়েছে, সেগুলোই দেখা যাচ্ছে।', 'Only classes with recorded attendance are shown.')}</em></p><div class="attendance-chart">${attendance.length ? attendance.map(item => `<div class="attendance-chart-row"><div><b>${esc(item.name)}</b><span>${item.total ? `${item.present} ${text('উপস্থিত', 'present')} · ${item.late} ${text('দেরি', 'late')} · ${item.absent} ${text('অনুপস্থিত', 'absent')}` : text('রেকর্ড হয়নি', 'Not recorded')}</span></div>${item.total ? `<div class="attendance-segments" aria-label="${item.present} উপস্থিত">${item.sessions.map(session => `<i class="attendance-segment ${session.status}" style="width:${100 / item.total}%" title="${session.status}"></i>`).join('')}</div><strong>${item.present}/${item.total}</strong>` : `<div class="attendance-blank">${text('রেকর্ড হয়নি', 'None')}</div><strong>—</strong>`}</div>`).join('') : `<div class="chart-empty">${text('আগে শিক্ষার্থী ও উপস্থিতি রেকর্ড যোগ করুন।', 'Add learners and attendance first.')}</div>`}</div></article><article class="summary-card payment-card"><header><p>💳 ${text('ফি চার্ট', 'Fee chart')}</p><h3>${text('প্রত্যাশিত ও প্রাপ্ত টাকা', 'Expected and received fees')}</h3><strong>৳${moneyText(fee.received)}</strong><small>${text('প্রত্যাশিত', 'Expected')} ৳${moneyText(fee.expected)} · ${text('বাকি', 'Remaining')} ৳${moneyText(fee.remaining)}</small></header><div class="payment-meter"><div class="chart-track large"><i class="payment-fill" style="width:${receivedPercent}%"></i></div><div class="meter-key"><span><i class="paid-dot"></i>${text('প্রাপ্ত', 'Received')} ${receivedPercent}%</span><b>৳${moneyText(fee.received)}</b></div></div><div class="payment-breakdown"><div><span>${text('পরিশোধিত', 'Paid')}</span><strong>${fee.paid} ${text('জন', '')}</strong></div><div><span>${text('আংশিক', 'Partial')}</span><strong>${fee.partial} ${text('জন', '')}</strong></div><div><span>${text('বাকি', 'Due')}</span><strong>${fee.due} ${text('জন', '')}</strong></div><div><span>${text('রেকর্ড হয়নি', 'Unrecorded')}</span><strong>${fee.notRecorded} ${text('জন', '')}</strong></div></div>${fee.due + fee.partial > 0 ? `<button type="button" class="btn outline" style="margin-top:12px;width:100%" data-batch-action="jump-due-fees">🔴 ${text('বকেয়া তালিকা দেখুন ও রিমাইন্ডার দিন →', 'Inspect due list & remind →')}</button>` : ''}</article>${attentionCard}${ctCard}${syllabusCard}</div>`;
};

const renderRoutineModal = () => {
  const x = active();
  if (!x) return;
  const { batch, w } = x;
  const r = routineFor(batch);
  const options = subjectOptions(batch);
  openModal(`<section class="modal-card wide batch-modal routine-library-modal"><header><div><p>🗓️ ${text('ব্যাচ রুটিন', 'Batch routine')}</p><h2>${text('সংরক্ষিত রুটিন, দিন ও বিষয়', 'Saved routines, days & subjects')}</h2></div><button class="close-button" data-batch-action="close">×</button></header><p class="data-note">${text('এটি সংরক্ষিত রুটিন লাইব্রেরি। রুটিন বদলালে আগে লেখা মাসের তথ্য বদলাবে না; প্রয়োজন হলে ক্লাস শিট থেকে "প্রয়োগ করুন" চাপুন।', 'Changing routines keeps written months safe; tap Apply in Class Sheet to update blank future rows.')}</p><div class="routine-library-top"><label>${text('সংরক্ষিত রুটিন', 'Saved routine')}<select data-routine-editor-select>${w.routines.map(item => `<option value="${item.id}" ${item.id === r.id ? 'selected' : ''}>${esc(routineText(item.name))}</option>`).join('')}</select></label><button class="btn outline" data-batch-action="new-routine">➕ ${text('নতুন রুটিন', 'New routine')}</button></div><label>${text('রুটিনের নাম', 'Routine name')}<input id="routineName" value="${esc(r.name)}"></label><div class="routine-days-editor routine-chip-editor">${DAYS.map(d => `<section><label class="routine-day-toggle"><input type="checkbox" data-routine-day="${d.key}" ${(r.days[d.key] || []).length ? 'checked' : ''}> ${d.label}</label><div class="routine-subject-chips">${(r.days[d.key] || []).map((subject, index) => `<span>${esc(subjectText(subject))}<button type="button" data-batch-action="remove-routine-subject" data-day="${d.key}" data-index="${index}" aria-label="Remove ${esc(subject)}">×</button></span>`).join('') || `<em>${text('এখনও কোনো বিষয় নেই', 'No subject yet')}</em>`}</div><div class="routine-subject-add"><select data-routine-subject-picker="${d.key}"><option value="">${text('বিষয় যোগ করুন', 'Add subject')}</option>${options.map(subject => `<option value="${esc(subject)}">${esc(subjectText(subject))}</option>`).join('')}</select><input data-routine-custom="${d.key}" placeholder="${text('নিজের বিষয়', 'Custom subject')}"><button class="mini-add" type="button" data-batch-action="add-routine-subject" data-day="${d.key}">➕</button></div></section>`).join('')}</div><footer><button class="btn outline" data-batch-action="close">${text('বাতিল', 'Cancel')}</button><button class="btn teal" data-batch-action="save-routine">💾 ${text('রুটিন সংরক্ষণ', 'Save routine')}</button></footer></section>`);
};

const renderBatchSubjectChips = () => {
  const target = $('#batchChosenSubjects');
  if (!target) return;
  target.innerHTML = batchDraftSubjects.length
    ? batchDraftSubjects.map((subject, index) => `<span>${esc(subjectText(subject))}<button type="button" data-batch-action="drop-batch-subject" data-index="${index}">×</button></span>`).join('')
    : `<em>${text('কমপক্ষে একটি বিষয় নির্বাচন করুন', 'Select at least one subject')}</em>`;
};

const newBatchModal = () => {
  batchDraftSubjects = [];
  const prefs = loadTeacherPrefs();
  const defCur = prefs.defaultCurriculum || 'madrasa';
  const defGrade = prefs.defaultGrade || '';
  const subjHtml = buildPrioritizedSubjectOptionsHtml(SUBJECTS, subjectText, langCode());
  openModal(`<section class="modal-card wide batch-modal"><header><div><p>➕ ${text('নতুন ব্যাচ', 'New batch')}</p><h2>${text('ব্যাচের পরিচয় দিয়ে শুরু করুন', 'Start with batch details')}</h2></div><button class="close-button" data-batch-action="close">×</button></header><div class="form-grid"><label>🏷️ ${text('ব্যাচের নাম', 'Batch name')} <b>*</b><input id="newBatchName" autofocus placeholder="${text('যেমন: Class 8 Evening', 'e.g. Class 8 Evening')}"></label><label>📚 ${text('পাঠ্যক্রম (কারিকুলাম)', 'Curriculum')} <b>*</b><select id="newBatchCurriculum"><option value="madrasa" ${defCur === 'madrasa' ? 'selected' : ''}>মাদরাসা (ইবতেদায়ী ও দাখিল)</option><option value="general" ${defCur === 'general' ? 'selected' : ''}>সাধারণ (বাংলা মাধ্যম)</option><option value="english_version" ${defCur === 'english_version' ? 'selected' : ''}>ইংলিশ ভার্সন</option></select></label><label>🏫 ${text('শ্রেণি', 'Class')}<select id="newBatchLevel"><option value="">${text('শ্রেণি নির্বাচন (ঐচ্ছিক)', 'Select class (optional)')}</option>${Array.from({ length: 12 }, (_, index) => `<option value="${index + 1}" ${defGrade === String(index + 1) ? 'selected' : ''}>${index + 1}</option>`).join('')}</select></label><label class="full">📖 ${text('বিষয়', 'Subjects')} <b>*</b><small>${text('সর্বোচ্চ পাঁচটি বিষয় নির্বাচন করুন (প্রিয় ★ বিষয় আগে দেখাবে)।', 'Select up to five subjects (starred ★ appear first).')}</small><div id="batchChosenSubjects" class="chosen-subjects"></div><div class="subject-add"><select id="batchSubjectPicker"><option value="">${text('বিষয় বেছে নিন', 'Choose subject')}</option>${subjHtml}</select><button type="button" class="btn outline" data-batch-action="add-batch-subject">➕ ${text('যোগ করুন', 'Add')}</button></div><div class="subject-add"><input id="batchCustomSubject" placeholder="${text('নিজের বিষয় লিখুন', 'Enter custom subject')}"><button type="button" class="btn outline" data-batch-action="add-batch-custom">➕ ${text('যোগ করুন', 'Add')}</button></div></label><label class="full">📅 ${text('ক্লাসের দিন', 'Class days')} <b>*</b><small>${text('একটি ব্যাচে এক থেকে সাতটি দিন নির্বাচন করতে পারেন।', 'Choose 1 to 7 class days for a batch.')}</small><div class="batch-day-picker">${DAYS.map(day => `<label><input type="checkbox" data-batch-day="${day.key}"> ${day.label}</label>`).join('')}</div></label><label>🕒 ${text('ক্লাসের সময়', 'Class time')} <b>*</b><input id="newBatchTime" type="time" required><small>${text('ঘড়ি থেকে সময় বেছে নিন।', 'Pick a time from the clock.')}</small></label><label>📝 ${text('শিক্ষকের নোট', 'Teacher note')}<textarea id="newBatchNote" placeholder="${text('ঐচ্ছিক', 'Optional')}"></textarea></label></div><footer><button class="btn outline" data-batch-action="close">${text('বাতিল', 'Cancel')}</button><button class="btn teal" data-batch-action="save-new-batch">✓ ${text('ব্যাচ তৈরি করুন', 'Create batch')}</button></footer></section>`);
  renderBatchSubjectChips();
};

const editBatchModal = () => {
  const x = active();
  if (!x) return;
  const b = x.batch;
  const cur = b.curriculum || 'madrasa';
  batchDraftSubjects = [...(b.subjects || [])];
  const activeDays = new Set(b.teachingDays || []);
  openModal(`<section class="modal-card wide batch-modal"><header><div><p>✏️ ${text('ব্যাচ সম্পাদনা', 'Edit batch')}</p><h2>${esc(b.name)}</h2></div><button class="close-button" data-batch-action="close">×</button></header><div class="form-grid"><label>🏷️ ${text('ব্যাচের নাম', 'Batch name')} <b>*</b><input id="editBatchName" value="${esc(b.name)}"></label><label>📚 ${text('পাঠ্যক্রম (কারিকুলাম)', 'Curriculum')}<select id="editBatchCurriculum"><option value="madrasa" ${cur === 'madrasa' ? 'selected' : ''}>মাদরাসা (ইবতেদায়ী ও দাখিল)</option><option value="general" ${cur === 'general' ? 'selected' : ''}>সাধারণ (বাংলা মাধ্যম)</option><option value="english_version" ${cur === 'english_version' ? 'selected' : ''}>ইংলিশ ভার্সন</option></select></label><label>🏫 ${text('শ্রেণি / লেভেল', 'Class / Level')}<select id="editBatchLevel"><option value="">${text('শ্রেণি নির্বাচন (ঐচ্ছিক)', 'Select class (optional)')}</option>${Array.from({ length: 12 }, (_, index) => `<option value="${index + 1}" ${String(b.level || '') === String(index + 1) ? 'selected' : ''}>${index + 1}</option>`).join('')}</select></label><label class="full">📖 ${text('বিষয় (সর্বোচ্চ ৫)', 'Subjects (max 5)')}<div id="batchChosenSubjects" class="chosen-subjects"></div><div class="subject-add"><select id="batchSubjectPicker"><option value="">${text('বিষয় বেছে নিন', 'Choose subject')}</option>${buildPrioritizedSubjectOptionsHtml(SUBJECTS, subjectText, langCode())}</select><button type="button" class="btn outline" data-batch-action="add-batch-subject">➕ ${text('যোগ করুন', 'Add')}</button></div><div class="subject-add"><input id="batchCustomSubject" placeholder="${text('নিজের বিষয় লিখুন', 'Enter custom subject')}"><button type="button" class="btn outline" data-batch-action="add-batch-custom">➕ ${text('যোগ করুন', 'Add')}</button></div></label><label class="full">📅 ${text('ক্লাসের দিন', 'Class days')}<div class="batch-day-picker">${DAYS.map(day => `<label><input type="checkbox" data-edit-batch-day="${day.key}" ${activeDays.has(day.key) ? 'checked' : ''}> ${day.label}</label>`).join('')}</div></label><label>🕒 ${text('ক্লাসের সময়', 'Class time')}<input id="editBatchTime" type="time" value="${esc(b.startTime || '')}"></label><label>🔤 ${text('কাস্টম সময়সূচি লেখা (ঐচ্ছিক)', 'Schedule label (optional)')}<input id="editBatchSchedule" value="${esc(b.schedule || '')}"></label><label class="full">📝 ${text('শিক্ষকের নোট', 'Teacher note')}<textarea id="editBatchNote">${esc(b.note || '')}</textarea></label></div><footer><button class="btn outline" data-batch-action="close">${text('বাতিল', 'Cancel')}</button><button class="btn teal" data-batch-action="save-batch-edit">💾 ${text('সংরক্ষণ', 'Save')}</button></footer></section>`);
  renderBatchSubjectChips();
};

const addNameModal = () => openModal(`<section class="modal-card batch-modal"><header><div><p>➕ ${text('শুধু ব্যাচে নাম যোগ করুন', 'Add batch-only learner')}</p><h2>${text('নতুন শিক্ষার্থী', 'New learner')}</h2></div><button class="close-button" data-batch-action="close">×</button></header><label>${text('শিক্ষার্থীর নাম', 'Learner name')} <b>*</b><input id="memberName" autofocus placeholder="${text('নাম লিখুন', 'Enter name')}"></label><footer><button class="btn outline" data-batch-action="close">${text('বাতিল', 'Cancel')}</button><button class="btn teal" data-batch-action="save-member-name">➕ ${text('যোগ করুন', 'Add')}</button></footer></section>`);

const pasteNamesModal = () => openModal(`<section class="modal-card batch-modal"><header><div><p>📋 ${text('একসাথে অনেক নাম', 'Bulk paste names')}</p><h2>${text('প্রতি লাইনে একটি নাম', 'One name per line')}</h2></div><button class="close-button" data-batch-action="close">×</button></header><textarea id="pasteMemberNames" rows="9" placeholder="রাফি&#10;সুমি&#10;করিম"></textarea><p class="data-note">${text('প্রতিটি লাইন একটি ব্যাচ-শুধু শিক্ষার্থী তৈরি করবে।', 'Each line creates one batch-only learner.')}</p><footer><button class="btn outline" data-batch-action="close">${text('বাতিল', 'Cancel')}</button><button class="btn teal" data-batch-action="save-paste-names">✓ ${text('নামগুলো যোগ করুন', 'Add names')}</button></footer></section>`);

const addExistingModal = () => {
  const state = getState();
  const x = active();
  const existing = new Set(x.w.members.filter(m => m.source === 'full').map(m => m.studentId));
  openModal(`<section class="modal-card wide batch-modal"><header><div><p>🏫 ${text('ড্যাশবোর্ড থেকে যোগ করুন', 'Add from dashboard')}</p><h2>${text('পূর্ণ শিক্ষার্থী নির্বাচন', 'Select full students')}</h2></div><button class="close-button" data-batch-action="close">×</button></header><div class="existing-picker">${state.students.length ? state.students.map(s => `<label><input type="checkbox" data-existing-id="${esc(s.id)}" ${existing.has(s.id) ? 'checked disabled' : ''}> <span><strong>${esc(s.name)}</strong><small>${esc([s.school, s.grade ? `শ্রেণি ${s.grade}` : ''].filter(Boolean).join(' · ') || text('ড্যাশবোর্ড শিক্ষার্থী', 'Dashboard student'))}</small></span></label>`).join('') : `<p class="data-note">${text('ড্যাশবোর্ডে এখনো কোনো শিক্ষার্থী নেই। চাইলে শুধু ব্যাচে নাম যোগ করুন।', 'There are no dashboard learners yet. Add a batch-only name instead.')}</p>`}</div><footer><button class="btn outline" data-batch-action="close">${text('বাতিল', 'Cancel')}</button><button class="btn teal" data-batch-action="save-existing">✓ ${text('নির্বাচিতদের যোগ করুন', 'Add selected learners')}</button></footer></section>`);
};

const extraClassModal = () => {
  const x = active();
  if (!x) return;
  const dates = dayDates(x.w.selectedMonth);
  const subjects = subjectOptions(x.batch);
  const todayIso = localDateKey(new Date());
  const defaultDate = dates.some(d => localDateKey(d) === todayIso) ? todayIso : localDateKey(dates[0]);
  openModal(`<section class="modal-card batch-modal"><header><div><p>➕ ${text('অতিরিক্ত ক্লাস', 'Extra / Makeup class')}</p><h2>${monthLabel(x.w.selectedMonth)}</h2></div><button class="close-button" data-batch-action="close">×</button></header><div class="form-grid"><label>📅 ${text('তারিখ নির্বাচন করুন', 'Select date')}<input id="extraClassDate" type="date" value="${esc(defaultDate)}" min="${localDateKey(dates[0])}" max="${localDateKey(dates[dates.length - 1])}"></label><label>📖 ${text('বিষয়', 'Subject')}<select id="extraClassSubject">${subjects.map(s => `<option value="${esc(s)}">${esc(subjectText(s))}</option>`).join('')}</select></label><label class="full">✏️ ${text('নিজের বিষয় (ঐচ্ছিক)', 'Custom subject (optional)')}<input id="extraClassCustom" placeholder="${text('তালিকায় না থাকলে লিখুন', 'Write if not listed')}"></label></div><footer><button class="btn outline" data-batch-action="close">${text('বাতিল', 'Cancel')}</button><button class="btn teal" data-batch-action="save-extra-class">✓ ${text('অতিরিক্ত ক্লাস যোগ করুন', 'Add extra class')}</button></footer></section>`);
};

const newExamModal = () => {
  const x = active();
  if (!x) return;
  const subjects = subjectOptions(x.batch);
  const dates = dayDates(x.w.selectedMonth);
  const todayIso = localDateKey(new Date());
  const defaultDate = dates.some(d => localDateKey(d) === todayIso) ? todayIso : localDateKey(dates[0]);
  openModal(`<section class="modal-card batch-modal"><header><div><p>📝 ${text('নতুন ক্লাস টেস্ট (CT)', 'New Batch Class Test (CT)')}</p><h2>${monthLabel(x.w.selectedMonth)}</h2></div><button class="close-button" data-batch-action="close">×</button></header><div class="form-grid"><label>🏷️ ${text('টেস্টের নাম', 'Test title')} <b>*</b><input id="newExamTitle" autofocus placeholder="${text('যেমন: অধ্যায় ৩ CT-1', 'e.g. Chapter 3 CT-1')}"></label><label>📖 ${text('বিষয়', 'Subject')}<select id="newExamSubject">${subjects.map(s => `<option value="${esc(s)}">${esc(subjectText(s))}</option>`).join('')}</select></label><label>📅 ${text('তারিখ', 'Date')}<input id="newExamDate" type="date" value="${esc(defaultDate)}"></label><label>🎯 ${text('পূর্ণমান (Full Marks)', 'Full marks')} <b>*</b><input id="newExamFullMarks" type="number" inputmode="decimal" min="1" value="20"></label></div><footer><button class="btn outline" data-batch-action="close">${text('বাতিল', 'Cancel')}</button><button class="btn teal" data-batch-action="save-new-exam">✓ ${text('টেস্ট তৈরি করুন', 'Create test')}</button></footer></section>`);
};

const attendanceModal = date => {
  const x = active();
  if (!x) return;
  const current = x.month.attendance[date] || { statuses: {} };
  const statuses = {};
  x.w.members.forEach(m => { statuses[m.id] = current.statuses[m.id] || 'present'; });
  const pills = (mid, st) => ['present', 'absent', 'late'].map(code => `<button type="button" class="att-pill-btn ${st === code ? 'active' : ''}" data-batch-action="set-att-pill" data-member="${esc(mid)}" data-status="${code}">${code === 'present' ? text('উপ', 'P') : code === 'absent' ? text('অনু', 'A') : text('দেরি', 'L')}</button>`).join('');
  openModal(`<section class="modal-card wide batch-modal"><header><div><p>✋ ${text('উপস্থিতি', 'Attendance')}</p><h2>${bnDate(new Date(`${date}T12:00:00`))}</h2></div><button class="close-button" data-batch-action="close">×</button></header><div class="attendance-actions"><button class="btn teal" data-batch-action="all-present" data-date="${date}">✓ ${text('আজ সবাই উপস্থিত', 'Everyone present today')}</button><span>${text('তারপর শুধু অনুপস্থিত বা দেরি হওয়া শিক্ষার্থী বদলান।', 'Then adjust only absent or late learners.')}</span></div><div class="attendance-list">${x.w.members.length ? x.w.members.map(m => `<div><strong>${esc(m.name)}</strong><input type="hidden" data-attendance="${esc(m.id)}" value="${statuses[m.id]}"><div class="attendance-pill-group" data-att-group="${esc(m.id)}">${pills(m.id, statuses[m.id])}</div></div>`).join('') : `<p class="data-note">${text('আগে শিক্ষার্থী যোগ করুন।', 'Add learners first.')}</p>`}</div><footer><button class="btn outline" data-batch-action="close">${text('বাতিল', 'Cancel')}</button><button class="btn teal" data-batch-action="save-attendance" data-date="${date}">💾 ${text('উপস্থিতি সংরক্ষণ', 'Save attendance')}</button></footer></section>`);
};

const saveRoutineDraft = () => {
  if (!$('#routineName')) return true;
  const chosenDays = DAYS.filter(d => $(`[data-routine-day="${d.key}"]`)?.checked);
  if (!chosenDays.length) { toast(text('কমপক্ষে একটি ক্লাসের দিন নির্বাচন করুন।', 'Select at least one class day.'), 'error'); return false; }
  commit(b => {
    const r = routineFor(b);
    r.name = $('#routineName').value.trim() || 'নিয়মিত রুটিন';
    DAYS.forEach(d => { if (!$(`[data-routine-day="${d.key}"]`)?.checked) r.days[d.key] = []; });
  });
  return true;
};

const applyRoutineToMonth = () => {
  if (!confirm(text('নির্বাচিত রুটিনটি এই মাসের ভবিষ্যৎ খালি ক্লাসে প্রয়োগ হবে। আগে লেখা টপিক, হোমওয়ার্ক, পরের কাজ বা উপস্থিতি বদলাবে না। এগোবেন?', 'Apply selected routine to blank rows in this month? Existing topics & attendance will remain untouched.'))) return;
  commit(batch => {
    const w = ensureWorkspace(batch);
    const month = makeMonth(batch, w.selectedMonth);
    const routine = routineFor(batch);
    const next = routineRows(routine, w.selectedMonth);
    const preservedRows = {};
    Object.entries(month.rows).forEach(([key, row]) => {
      if (row.isExtra || isWrittenRow(row) || month.attendance[row.date]) preservedRows[key] = row;
    });
    Object.entries(next).forEach(([key, row]) => {
      next[key] = month.rows[key] ? { ...row, ...month.rows[key] } : row;
    });
    month.rows = { ...preservedRows, ...next };
    month.routineSnapshot = clone(routine);
  });
  renderWorkspace();
  toast(text('নির্বাচিত রুটিন মাসিক ক্লাস শিটে প্রয়োগ হয়েছে।', 'Applied routine to the monthly class sheet.'));
};

const saveRoutine = () => {
  if (!saveRoutineDraft()) return;
  closeModal();
  renderWorkspace();
  toast(text('রুটিন সংরক্ষণ হয়েছে। নতুন ক্লাসে ব্যবহার করতে শিট থেকে "প্রয়োগ করুন" চাপুন।', 'Routine saved. Tap Apply in Class Sheet when ready.'));
};

const printSheet = complete => {
  const x = active();
  if (!x) return;
  flushPendingInputs();
  const wkKey = x.w.selectedMonth;
  const prevOpen = expandedWeeksByMonth.has(wkKey) ? new Set(expandedWeeksByMonth.get(wkKey)) : null;
  expandedWeeksByMonth.set(wkKey, new Set([1, 2, 3, 4, 5]));
  renderWorkspace();
  document.body.classList.toggle('batch-print-complete', complete);
  document.body.classList.toggle('batch-print-blank', !complete);

  const isNativePrint = typeof globalThis.SPTAndroidBridge?.printPage === 'function';
  let restored = false;
  let exitBanner = null;
  const cleanup = () => {
    if (restored) return;
    restored = true;
    window.removeEventListener('afterprint', cleanup);
    window.removeEventListener('focus', onFocusRestore);
    exitBanner?.remove?.();
    document.body.classList.remove('batch-print-complete', 'batch-print-blank');
    if (prevOpen) expandedWeeksByMonth.set(wkKey, prevOpen);
    else expandedWeeksByMonth.delete(wkKey);
    renderWorkspace();
  };
  const onFocusRestore = () => { setTimeout(cleanup, 450); };

  if (isNativePrint) {
    // Native Android PrintManager launches an asynchronous activity; keep print layout active until user returns or taps Done
    exitBanner = document.createElement('div');
    exitBanner.className = 'batch-print-exit-bar';
    exitBanner.innerHTML = `<span>🖨️ ${text('প্রিন্ট/PDF মোড চালু আছে', 'Print/PDF view active')}</span><button type="button" class="btn teal" id="batchExitPrintBtn">✓ ${text('স্বাভাবিক ভিউয়ে ফিরুন', 'Done printing')}</button>`;
    document.body.appendChild(exitBanner);
    exitBanner.querySelector('#batchExitPrintBtn').onclick = cleanup;
    window.addEventListener('afterprint', cleanup);
    window.print();
    setTimeout(() => { if (!restored) window.addEventListener('focus', onFocusRestore, { once: true }); }, 900);
    return;
  }

  window.addEventListener('afterprint', cleanup);
  window.print();
  setTimeout(cleanup, 1200);
};

const action = e => {
  const b = e.target.closest('[data-batch-action]');
  if (!b) return false;
  e.preventDefault();
  e.stopPropagation();
  const act = b.dataset.batchAction;

  if (act === 'close') { closeModal(); return true; }
  if (act === 'open-guide') { window.SPTAppGuide?.openGuideModal?.({ context: 'dashboard', initialCat: 'batches' }); return true; }
  if (act === 'back') { renderBatchList(); return true; }
  if (act === 'prev-month' || act === 'next-month') {
    flushPendingInputs();
    commit(batch => {
      const w = ensureWorkspace(batch);
      w.selectedMonth = stepMonthKey(w.selectedMonth, act === 'prev-month' ? -1 : 1);
    });
    selectedExamId = null;
    renderWorkspace();
    return true;
  }
  if (act === 'toggle-week') {
    flushPendingInputs();
    const x = active();
    if (!x) return true;
    const wk = Number(b.dataset.week);
    const byWeekKeys = [1, 2, 3, 4, 5];
    const openWeeks = getOpenWeeks(x.w.selectedMonth, byWeekKeys);
    if (openWeeks.has(wk)) openWeeks.delete(wk);
    else openWeeks.add(wk);
    renderWorkspace();
    return true;
  }
  if (act === 'jump-date') {
    flushPendingInputs();
    const x = active();
    if (!x) return true;
    const wk = Number(b.dataset.week || 1);
    getOpenWeeks(x.w.selectedMonth, [wk]).add(wk);
    renderWorkspace();
    const el = document.querySelector(`[data-class-date="${CSS.escape(b.dataset.date)}"]`);
    el?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
    return true;
  }
  if (act === 'toggle-holiday') {
    flushPendingInputs();
    const date = b.dataset.date;
    commit(batch => {
      const m = makeMonth(batch, ensureWorkspace(batch).selectedMonth);
      m.holidays ||= {};
      if (m.holidays[date]) delete m.holidays[date];
      else m.holidays[date] = true;
    });
    renderWorkspace();
    toast(text('ছুটি / ক্লাস অবস্থা হালনাগাদ হয়েছে।', 'Holiday status updated.'));
    return true;
  }
  if (act === 'extra-class-modal') { flushPendingInputs(); extraClassModal(); return true; }
  if (act === 'save-extra-class') {
    const dt = $('#extraClassDate')?.value;
    const sub = ($('#extraClassCustom')?.value.trim() || $('#extraClassSubject')?.value || '').trim();
    if (!dt || !sub) return toast(text('তারিখ ও বিষয় নির্বাচন করুন।', 'Pick a date and subject.'), 'error');
    const wk = Math.min(5, Math.floor((new Date(`${dt}T12:00:00`).getDate() - 1) / 7) + 1);
    commit(batch => {
      const w = ensureWorkspace(batch);
      const m = makeMonth(batch, w.selectedMonth);
      m.extraDates ||= [];
      if (!m.extraDates.includes(dt)) m.extraDates.push(dt);
      const rowKey = `${dt}|${sub}|extra-${Date.now().toString(36)}`;
      m.rows[rowKey] = { date: dt, subject: sub, topic: '', homework: '', nextTask: '', isExtra: true };
      getOpenWeeks(w.selectedMonth, [wk]).add(wk);
    });
    closeModal();
    renderWorkspace();
    toast(text('অতিরিক্ত ক্লাস যোগ হয়েছে।', 'Extra class added.'));
    return true;
  }

  if (act === 'new-batch') { newBatchModal(); return true; }
  if (act === 'edit-batch') { flushPendingInputs(); editBatchModal(); return true; }
  if (act === 'routine') { flushPendingInputs(); renderRoutineModal(); return true; }
  if (act === 'save-routine') { saveRoutine(); return true; }
  if (act === 'apply-routine') { flushPendingInputs(); applyRoutineToMonth(); return true; }
  if (act === 'print-blank') { printSheet(false); return true; }
  if (act === 'print-complete') { printSheet(true); return true; }

  if (act === 'add-batch-subject') {
    const value = $('#batchSubjectPicker')?.value || '';
    if (value && !batchDraftSubjects.includes(value) && batchDraftSubjects.length < 5) batchDraftSubjects.push(value);
    else if (batchDraftSubjects.length >= 5) toast(text('সর্বোচ্চ ৫টি বিষয় রাখা যাবে।', 'Maximum 5 subjects allowed.'), 'error');
    if ($('#batchSubjectPicker')) $('#batchSubjectPicker').value = '';
    renderBatchSubjectChips();
    return true;
  }
  if (act === 'add-batch-custom') {
    const input = $('#batchCustomSubject');
    const value = input?.value.trim() || '';
    if (value && !batchDraftSubjects.includes(value) && batchDraftSubjects.length < 5) batchDraftSubjects.push(value);
    else if (batchDraftSubjects.length >= 5) toast(text('সর্বোচ্চ ৫টি বিষয় রাখা যাবে।', 'Maximum 5 subjects allowed.'), 'error');
    if (input) input.value = '';
    renderBatchSubjectChips();
    return true;
  }
  if (act === 'drop-batch-subject') { batchDraftSubjects.splice(Number(b.dataset.index), 1); renderBatchSubjectChips(); return true; }

  if (act === 'new-routine') {
    if (!saveRoutineDraft()) return true;
    commit(batch => {
      const w = ensureWorkspace(batch);
      const next = { id: id('routine'), name: `রুটিন ${w.routines.length + 1}`, days: Object.fromEntries(DAYS.map(day => [day.key, []])) };
      w.routines.push(next);
      w.activeRoutineId = next.id;
    });
    renderRoutineModal();
    toast(text('নতুন রুটিন তৈরি হয়েছে। এখন নাম ও বিষয় যোগ করুন।', 'New routine created. Add name and subjects.'));
    return true;
  }
  if (act === 'add-routine-subject') {
    const day = b.dataset.day;
    const picker = $(`[data-routine-subject-picker="${day}"]`);
    const custom = $(`[data-routine-custom="${day}"]`);
    const subject = (custom?.value.trim() || picker?.value || '').trim();
    if (!subject) return toast(text('বিষয় নির্বাচন বা লিখুন।', 'Select or type a subject.'), 'error');
    commit(batch => {
      const r = routineFor(batch);
      r.days[day] ||= [];
      if (!r.days[day].includes(subject)) r.days[day].push(subject);
    });
    renderRoutineModal();
    return true;
  }
  if (act === 'remove-routine-subject') {
    const day = b.dataset.day, index = Number(b.dataset.index);
    commit(batch => {
      const r = routineFor(batch);
      r.days[day] = (r.days[day] || []).filter((_, itemIndex) => itemIndex !== index);
    });
    renderRoutineModal();
    return true;
  }

  if (act === 'save-new-batch') {
    const name = $('#newBatchName').value.trim();
    const curriculum = $('#newBatchCurriculum')?.value || 'madrasa';
    const selectedDays = [...document.querySelectorAll('[data-batch-day]:checked')].map(item => item.dataset.batchDay);
    const time = $('#newBatchTime').value;
    if (!name) return toast(text('ব্যাচের নাম লিখুন।', 'Enter batch name.'), 'error');
    if (!batchDraftSubjects.length) return toast(text('অন্তত একটি বিষয় নির্বাচন করুন।', 'Select at least one subject.'), 'error');
    if (!selectedDays.length) return toast(text('কমপক্ষে একটি ক্লাসের দিন নির্বাচন করুন।', 'Select at least one class day.'), 'error');
    if (!time) return toast(text('ক্লাসের সময় নির্বাচন করুন।', 'Pick class time.'), 'error');
    const schedule = `${selectedDays.map(day => DAYS.find(item => item.key === day)?.short).filter(Boolean).join(', ')} · ${scheduleTime(time)}`;
    const state = getState();
    const batch = {
      id: id('batch'), name, curriculum, level: $('#newBatchLevel').value.trim(),
      subjects: [...batchDraftSubjects], teachingDays: selectedDays, startTime: time, schedule,
      note: $('#newBatchNote').value.trim(), createdAt: Date.now(), updatedAt: Date.now()
    };
    ensureWorkspace(batch);
    state.batches.unshift(batch);
    save(state);
    activeBatch = batch.id;
    activeTab = 'sheet';
    closeModal();
    window.SPTDashboard?.syncView?.('batches');
    renderWorkspace();
    toast(text('নতুন ব্যাচ তৈরি হয়েছে।', 'New batch created.'));
    return true;
  }

  if (act === 'save-batch-edit') {
    const name = $('#editBatchName')?.value.trim();
    if (!name) return toast(text('ব্যাচের নাম লিখুন।', 'Enter batch name.'), 'error');
    if (!batchDraftSubjects.length) return toast(text('অন্তত একটি বিষয় নির্বাচন করুন।', 'Select at least one subject.'), 'error');
    const selectedDays = [...document.querySelectorAll('[data-edit-batch-day]:checked')].map(item => item.dataset.editBatchDay);
    const time = $('#editBatchTime')?.value || '';
    const customSchedule = $('#editBatchSchedule')?.value.trim() || '';
    commit(batch => {
      batch.name = name;
      batch.curriculum = $('#editBatchCurriculum')?.value || batch.curriculum || 'madrasa';
      batch.level = $('#editBatchLevel')?.value.trim() || '';
      batch.subjects = [...batchDraftSubjects].slice(0, 5);
      if (selectedDays.length) batch.teachingDays = selectedDays;
      if (time) batch.startTime = time;
      batch.schedule = (selectedDays.length && time)
        ? `${selectedDays.map(d => DAYS.find(i => i.key === d)?.short).filter(Boolean).join(', ')} · ${scheduleTime(time)}`
        : customSchedule || batch.schedule;
      batch.note = $('#editBatchNote')?.value.trim() || '';
    });
    closeModal();
    renderWorkspace();
    toast(text('ব্যাচের তথ্য সংরক্ষণ হয়েছে।', 'Batch details saved.'));
    return true;
  }

  if (act === 'pick-topic') {
    flushPendingInputs();
    const x = active();
    if (!x) return true;
    const rowKey = b.dataset.row, month = x.month, row = month.rows[rowKey];
    if (!row) return true;
    if (typeof window.openCurriculumPicker !== 'function') { toast(text('বই/ধাঁচ পিকার লোড হয়নি।', 'Curriculum picker is not ready.'), 'error'); return true; }
    const inp = $(`[data-row="${CSS.escape(rowKey)}"][data-field="topic"]`);
    window.openCurriculumPicker({
      studentCurriculum: x.batch.curriculum || 'madrasa',
      studentClass: x.batch.level || 1,
      subjectName: row.subject,
      input: inp,
      onSelect: (topicName, subtopics, meta = {}) => {
        commit(bt => {
          const mm = makeMonth(bt, ensureWorkspace(bt).selectedMonth);
          const target = mm.rows[rowKey];
          if (!target) return;
          target.topic = topicName;
          target.nodeId = meta.nodeId || null;
          target.patternId = meta.patternId || null;
          target.track = meta.track || null;
          if (Array.isArray(subtopics) && subtopics.length) {
            target.subtopics = [...new Set([...(target.subtopics || []), ...subtopics])];
          }
        });
        renderWorkspace();
      }
    });
    return true;
  }

  if (act === 'toggle-topic-done') {
    flushPendingInputs();
    const rowKey = b.dataset.row;
    const x = active();
    if (!x) return true;
    const row = x.month.rows[rowKey];
    if (!String(row?.topic || '').trim()) {
      toast(text('প্রথমে আজকের টপিক বা প্রশ্নের ধরন লিখুন।', 'Write a topic or pattern first.'), 'error');
      $(`[data-row="${CSS.escape(rowKey)}"][data-field="topic"]`)?.focus();
      return true;
    }
    commit(bt => {
      const w = ensureWorkspace(bt), mm = makeMonth(bt, w.selectedMonth), r = mm.rows[rowKey];
      if (!r) return;
      const sk = batchTopicKey(r);
      if (w.syllabusCompleted[sk]) delete w.syllabusCompleted[sk];
      else w.syllabusCompleted[sk] = { subject: r.subject, title: String(r.topic).trim(), track: r.track || 'book', nodeId: r.nodeId || null, patternId: r.patternId || null, completedAt: Date.now() };
    });
    renderWorkspace();
    return true;
  }

  if (act === 'toggle-row-remarks') {
    flushPendingInputs();
    const rowKey = b.dataset.row || '';
    openRemarkRowKey = openRemarkRowKey === rowKey ? '' : rowKey;
    renderWorkspace();
    return true;
  }

  if (act === 'apply-row-remark') {
    flushPendingInputs();
    const rowKey = b.dataset.row || '';
    const phrase = b.dataset.phrase || '';
    const alt = b.dataset.alt || '';
    if (!rowKey || !phrase) return true;
    commit(bt => {
      const mm = makeMonth(bt, ensureWorkspace(bt).selectedMonth);
      const target = mm.rows[rowKey];
      if (!target) return;
      target.homework = togglePhraseInText(target.homework || '', phrase, alt);
    });
    renderWorkspace();
    return true;
  }

  if (act === 'manage-quick-remarks') {
    openQuickRemarksModal({
      lang: langCode(),
      onChanged: () => renderWorkspace()
    });
    return true;
  }

  if (act === 'unmark-syllabus') {
    const sk = b.dataset.skey;
    commit(bt => { const w = ensureWorkspace(bt); if (w.syllabusCompleted && sk) delete w.syllabusCompleted[sk]; });
    renderWorkspace();
    return true;
  }

  if (act === 'add-name') { flushPendingInputs(); addNameModal(); return true; }
  if (act === 'paste-names') { flushPendingInputs(); pasteNamesModal(); return true; }
  if (act === 'add-existing') { flushPendingInputs(); addExistingModal(); return true; }
  if (act === 'save-member-name') {
    const name = $('#memberName').value.trim();
    if (!name) return toast(text('নাম লিখুন।', 'Enter learner name.'), 'error');
    commit(b2 => ensureWorkspace(b2).members.push({ id: id('member'), name, source: 'batch' }));
    closeModal();
    renderWorkspace();
    toast(text('শিক্ষার্থী যোগ হয়েছে।', 'Learner added.'));
    return true;
  }
  if (act === 'save-paste-names') {
    const names = $('#pasteMemberNames').value.split('\n').map(x => x.trim()).filter(Boolean);
    if (!names.length) return toast(text('অন্তত একটি নাম লিখুন।', 'Enter at least one name.'), 'error');
    commit(b2 => {
      const list = ensureWorkspace(b2).members;
      names.forEach(name => { if (!list.some(m => m.name === name)) list.push({ id: id('member'), name, source: 'batch' }); });
    });
    closeModal();
    renderWorkspace();
    toast(`${names.length}${text('টি নাম যোগ হয়েছে।', ' names added.')}`);
    return true;
  }
  if (act === 'save-existing') {
    const chosen = [...document.querySelectorAll('[data-existing-id]:checked:not(:disabled)')].map(x => x.dataset.existingId);
    const state = getState();
    commit(b2 => {
      const list = ensureWorkspace(b2).members;
      chosen.forEach(sid => {
        const s = state.students.find(x => x.id === sid);
        if (s && !list.some(m => m.source === 'full' && m.studentId === sid)) list.push({ id: id('member'), name: s.name, source: 'full', studentId: sid });
      });
    });
    closeModal();
    renderWorkspace();
    toast(text('নির্বাচিত শিক্ষার্থী যোগ হয়েছে।', 'Selected learners added.'));
    return true;
  }
  if (act === 'remove-member') {
    const memberId = b.dataset.member;
    if (!confirm(text('এই শিক্ষার্থীকে শুধু এই ব্যাচ থেকে সরানো হবে। পুরনো উপস্থিতি ও ফি ইতিহাস থাকবে। এগোবেন?', 'Remove learner from this batch? Historical attendance and fee records will remain.'))) return true;
    commit(batch => { ensureWorkspace(batch).members = ensureWorkspace(batch).members.filter(m => m.id !== memberId); });
    renderWorkspace();
    toast(text('শিক্ষার্থী এই ব্যাচ থেকে সরানো হয়েছে।', 'Learner removed from batch.'));
    return true;
  }

  if (act === 'quick-all-present') {
    flushPendingInputs();
    const date = b.dataset.date, x = active();
    if (!x) return true;
    if (!x.w.members.length) { toast(text('উপস্থিতি নিতে আগে শিক্ষার্থী যোগ করুন।', 'Add learners first to take attendance.'), 'error'); return true; }
    commit(batch => {
      const w = ensureWorkspace(batch), month = makeMonth(batch, w.selectedMonth);
      const statuses = {};
      w.members.forEach(member => {
        statuses[member.id] = 'present';
        month.attendanceSnapshots[member.id] = { name: member.name, source: member.source };
      });
      month.attendance[date] = { statuses, savedAt: Date.now() };
    });
    renderWorkspace();
    toast(text('সবাইকে উপস্থিত হিসেবে সংরক্ষণ করা হয়েছে।', 'Saved everyone as present.'));
    return true;
  }
  if (act === 'set-att-pill') {
    const member = b.dataset.member, status = b.dataset.status;
    const inp = $(`[data-attendance="${CSS.escape(member)}"]`);
    if (inp) inp.value = status;
    b.closest('.attendance-pill-group')?.querySelectorAll('.att-pill-btn').forEach(btn => btn.classList.toggle('active', btn.dataset.status === status));
    return true;
  }
  if (act === 'attendance') { flushPendingInputs(); attendanceModal(b.dataset.date); return true; }
  if (act === 'all-present') {
    document.querySelectorAll('[data-attendance]').forEach(x => { x.value = 'present'; });
    document.querySelectorAll('.attendance-pill-group').forEach(grp => grp.querySelectorAll('.att-pill-btn').forEach(btn => btn.classList.toggle('active', btn.dataset.status === 'present')));
    toast(text('সবাইকে উপস্থিত ধরা হয়েছে।', 'Marked everyone present.'));
    return true;
  }
  if (act === 'save-attendance') {
    const date = b.dataset.date;
    let absentCount = 0;
    commit(batch => {
      const x = ensureWorkspace(batch), month = makeMonth(batch, x.selectedMonth);
      const statuses = {};
      document.querySelectorAll('[data-attendance]').forEach(sel => {
        statuses[sel.dataset.attendance] = sel.value;
        if (sel.value === 'absent') absentCount++;
      });
      x.members.forEach(member => { month.attendanceSnapshots[member.id] = { name: member.name, source: member.source }; });
      month.attendance[date] = { statuses, savedAt: Date.now() };
    });
    closeModal();
    renderWorkspace();
    toast(absentCount ? `${text('উপস্থিতি সংরক্ষণ হয়েছে। অনুপস্থিত', 'Attendance saved. Absent')}: ${absentCount}` : text('উপস্থিতি সংরক্ষণ হয়েছে।', 'Attendance saved.'));
    return true;
  }
  if (act === 'copy-absent-alert') {
    const x = active();
    if (!x) return true;
    const date = b.dataset.date;
    const att = x.month.attendance?.[date];
    const roster = attendanceRoster(x.w, x.month);
    const absentNames = roster.filter(m => att?.statuses?.[m.id] === 'absent').map(m => m.name);
    const msg = buildAbsentReminderText({
      batchName: x.batch.name,
      dateLabel: bnDate(new Date(`${date}T12:00:00`)),
      absentNames,
      lang: langCode()
    });
    copyTextMessage(msg, text('অনুপস্থিত অভিভাবক বার্তা', 'Absentee alert'));
    return true;
  }

  // Fee 1-tap actions & filters
  if (act === 'set-fee-status') {
    flushPendingInputs();
    const memberId = b.dataset.member;
    const nextStatus = b.dataset.status;
    commit(bt => {
      const w = ensureWorkspace(bt), m = makeMonth(bt, w.selectedMonth);
      const r = (m.fees.records[memberId] ||= { status: 'notRecorded', amount: '', note: '', method: 'cash', discount: '', customExpected: '' });
      const member = w.members.find(item => item.id === memberId);
      if (member) m.fees.memberSnapshots[memberId] = { name: member.name, source: member.source };
      const memberExp = computeMemberExpectedFee(m.fees.expected, r);
      const nextAmount = nextStatus === 'paid' ? String(memberExp || '') : nextStatus === 'partial' ? (r.amount || '') : '';
      if (r.status !== nextStatus || r.amount !== nextAmount) {
        r.updatedAt = Date.now();
        r.statusChangedAt = r.status !== nextStatus ? Date.now() : r.statusChangedAt;
        r.amountChangedAt = r.amount !== nextAmount ? Date.now() : r.amountChangedAt;
      }
      r.status = nextStatus;
      r.amount = nextAmount;
    });
    updateFeeCardAndOverviewInPlace(memberId);
    return true;
  }
  if (act === 'toggle-fee-adjust') {
    flushPendingInputs();
    const mid = b.dataset.member;
    if (expandedFeeAdjust.has(mid)) expandedFeeAdjust.delete(mid);
    else expandedFeeAdjust.add(mid);
    updateFeeCardAndOverviewInPlace(mid);
    return true;
  }
  if (act === 'set-fee-filter') {
    flushPendingInputs();
    feeFilter = b.dataset.filter || 'all';
    renderWorkspace();
    return true;
  }
  if (act === 'copy-member-due') {
    flushPendingInputs();
    const x = active();
    if (!x) return true;
    const mid = b.dataset.member;
    const member = feeRoster(x.w, x.month).find(m => m.id === mid);
    if (!member) return true;
    const r = feeRecord(x.month, mid);
    const exp = computeMemberExpectedFee(x.month.fees.expected, r);
    const paidAmt = r.status === 'partial' ? money(r.amount) : 0;
    const msg = buildDueReminderText({
      batchName: x.batch.name,
      monthLabel: monthLabel(x.w.selectedMonth),
      memberName: member.name,
      expectedAmount: exp,
      paidAmount: paidAmt,
      lang: langCode()
    });
    copyTextMessage(msg, `${member.name} — ${text('বকেয়া রিমাইন্ডার', 'Due reminder')}`);
    return true;
  }
  if (act === 'copy-all-dues') {
    flushPendingInputs();
    const x = active();
    if (!x) return true;
    const items = feeRoster(x.w, x.month).map(m => {
      const r = feeRecord(x.month, m.id);
      if (r.status !== 'due' && r.status !== 'partial') return null;
      const exp = computeMemberExpectedFee(x.month.fees.expected, r);
      const paidAmt = r.status === 'partial' ? money(r.amount) : 0;
      return { name: m.name, remaining: Math.max(0, exp - paidAmt), statusLabel: feeText(r.status) };
    }).filter(Boolean);
    const msg = buildAllDuesSummaryText({
      batchName: x.batch.name,
      monthLabel: monthLabel(x.w.selectedMonth),
      items,
      lang: langCode()
    });
    copyTextMessage(msg, text('মাসিক বকেয়া তালিকা', 'Monthly due list'));
    return true;
  }

  // Class Test (CT) actions
  if (act === 'new-exam-modal') { flushPendingInputs(); newExamModal(); return true; }
  if (act === 'save-new-exam') {
    const title = $('#newExamTitle')?.value.trim();
    const subject = $('#newExamSubject')?.value || (active()?.batch.subjects?.[0] || 'গণিত');
    const dt = $('#newExamDate')?.value || localDateKey(new Date());
    const fullMarks = Math.max(1, Number($('#newExamFullMarks')?.value || 20));
    if (!title) return toast(text('টেস্টের নাম লিখুন।', 'Enter test title.'), 'error');
    const newId = id('exam');
    commit(bt => {
      const m = makeMonth(bt, ensureWorkspace(bt).selectedMonth);
      m.exams ||= [];
      m.exams.unshift({ id: newId, title, subject, date: dt, fullMarks, createdAt: Date.now(), scores: {} });
    });
    selectedExamId = newId;
    closeModal();
    renderWorkspace();
    toast(text('নতুন ক্লাস টেস্ট তৈরি হয়েছে। এখন নম্বর দিন।', 'Class test created. Enter marks below.'));
    return true;
  }
  if (act === 'select-exam') {
    flushPendingInputs();
    selectedExamId = b.dataset.examId;
    renderWorkspace();
    return true;
  }
  if (act === 'toggle-exam-absent') {
    flushPendingInputs();
    const exId = b.dataset.examId, mid = b.dataset.member;
    commit(bt => {
      const m = makeMonth(bt, ensureWorkspace(bt).selectedMonth);
      const ex = (m.exams || []).find(item => item.id === exId);
      if (!ex) return;
      ex.scores ||= {};
      if (ex.scores[mid] === 'ABSENT') delete ex.scores[mid];
      else ex.scores[mid] = 'ABSENT';
    });
    renderWorkspace();
    return true;
  }
  if (act === 'delete-exam') {
    const exId = b.dataset.examId;
    if (!confirm(text('এই ক্লাস টেস্টের নম্বর ও মেধাতালিকা মুছে ফেলবেন?', 'Delete this class test and its marks?'))) return true;
    commit(bt => {
      const m = makeMonth(bt, ensureWorkspace(bt).selectedMonth);
      m.exams = (m.exams || []).filter(item => item.id !== exId);
    });
    selectedExamId = null;
    renderWorkspace();
    toast(text('ক্লাস টেস্ট মুছে ফেলা হয়েছে।', 'Class test deleted.'));
    return true;
  }
  if (act === 'share-exam-result') {
    flushPendingInputs();
    const x = active();
    if (!x) return true;
    const ex = (x.month.exams || []).find(item => item.id === b.dataset.examId);
    if (!ex) return true;
    const stats = computeExamStats(ex, feeRoster(x.w, x.month));
    const gCfg = loadGradingConfig();
    const lines = [
      `📝 ${x.batch.name} · ${ex.title} (${subjectText(ex.subject)} · ${text('পূর্ণমান', 'Full')} ${stats.fullMarks})`,
      `${text('গড়', 'Avg')}: ${stats.average} · ${text('সর্বোচ্চ', 'Highest')}: ${stats.highest}`,
      ...stats.scoredRows.map(r => {
        const cls = classifyScore(r.pct, true, langCode(), gCfg);
        return `#${r.rank} ${r.member.name}: ${r.mark}/${stats.fullMarks} (${r.pct}% · ${cls.grade})`;
      })
    ];
    copyTextMessage(lines.join('\n'), ex.title);
    return true;
  }

  // Summary helpers
  if (act === 'jump-due-fees') {
    flushPendingInputs();
    feeFilter = 'unpaid';
    activeTab = 'fees';
    renderWorkspace();
    return true;
  }
  if (act === 'go-tab') {
    flushPendingInputs();
    activeTab = b.dataset.tab || 'sheet';
    renderWorkspace();
    return true;
  }
  if (act === 'copy-month-highlight') {
    flushPendingInputs();
    const x = active();
    if (!x) return true;
    const roster = feeRoster(x.w, x.month);
    const fee = computeFeeTotals(x.month, roster);
    const attStats = roster.map(m => ({ m, st: computeMemberAttendanceStats(x.month.attendance, m.id, x.month.holidays) })).filter(it => it.st.total > 0);
    const avgAtt = attStats.length ? Math.round(attStats.reduce((s, it) => s + it.st.percent, 0) / attStats.length) : 0;
    const prof = getState()?.profile || {};
    const msg = [
      ...(prof.coachingName || prof.name ? [`🏫 ${prof.coachingName || prof.name}`] : []),
      `📊 ${x.batch.name} · ${monthLabel(x.w.selectedMonth)}`,
      `👥 ${text('শিক্ষার্থী', 'Learners')}: ${roster.length} | ✋ ${text('গড় উপস্থিতি', 'Avg attendance')}: ${avgAtt}%`,
      `💳 ${text('প্রাপ্ত ফি', 'Collected')}: ৳${fee.received} / ৳${fee.expected} (${text('বাকি', 'Due')}: ৳${fee.remaining})`,
      `📝 ${text('ক্লাস টেস্ট', 'Class tests')}: ${(x.month.exams || []).length}`
    ].join('\n');
    copyTextMessage(msg, text('মাসিক সারসংক্ষেপ', 'Monthly highlight'));
    return true;
  }
  if (act === 'export-batch-csv') {
    flushPendingInputs();
    const x = active();
    if (!x) return true;
    downloadBatchCsv({
      batch: x.batch,
      workspace: x.w,
      month: x.month,
      monthKeyStr: x.w.selectedMonth,
      profile: getState()?.profile || {},
      lang: langCode(),
      grading: loadGradingConfig()
    });
    toast(text('CSV / Excel রিপোর্ট ডাউনলোড হয়েছে।', 'CSV / Excel report downloaded.'));
    return true;
  }
  if (act === 'member-wa-summary') {
    flushPendingInputs();
    const x = active();
    if (!x) return true;
    const mid = b.dataset.member;
    const m = x.w.members.find(item => item.id === mid);
    if (!m) return true;
    const state = getState();
    const linkedStudent = m.source === 'full' ? state.students.find(s => s.id === m.studentId) : null;
    const att = computeMemberAttendanceStats(x.month.attendance || {}, m.id, x.month.holidays || {});
    const fee = feeRecord(x.month, m.id);
    const exp = computeMemberExpectedFee(x.month.fees?.expected, fee);
    const paidAmt = fee.status === 'paid' ? exp : (fee.status === 'partial' ? (Number(fee.amount) || 0) : 0);
    const feeLine = `${x.batch.name} (${monthLabel(x.w.selectedMonth)}): ${feeText(fee.status)} · ৳${paidAmt}/${exp || 0} | ✋ ${att.total ? `${att.present}/${att.total} (${att.percent}%)` : text('হাজিরা নেই', 'No att')}`;
    let ws = null;
    if (linkedStudent) {
      try { const raw2 = JSON.parse(localStorage.getItem(`scholastic-ledger.workspace-next.${linkedStudent.id}.v2`) || 'null'); ws = raw2?.data || raw2; } catch { /* ignore */ }
      if (!ws) try { ws = JSON.parse(localStorage.getItem(`scholastic-ledger.workspace.${linkedStudent.id}.v1`) || 'null'); } catch { /* ignore */ }
    } else {
      const ctExams = (x.month.exams || []).filter(ex => ex.scores?.[m.id] !== undefined && ex.scores?.[m.id] !== 'ABSENT').map(ex => ({
        title: ex.title,
        subjects: [{ name: ex.subject, obtained: ex.scores[m.id], full: ex.fullMarks }]
      }));
      const taught = Object.values(x.month.rows || {}).filter(r => String(r.topic || '').trim()).slice(-4).map(r => ({
        subject: subjectText(r.subject),
        topic: r.topic
      }));
      ws = { activeMonthId: 'bm', months: [{ id: 'bm', weeks: ['bw'] }], weeks: { bw: taught }, exams: ctExams };
    }
    openGuardianSummaryComposer({
      student: linkedStudent || { name: m.name, grade: x.batch.level || '', school: x.batch.name },
      workspace: ws,
      feeStatusLine: feeLine,
      profile: state.profile || {},
      lang: langCode(),
      toast
    });
    return true;
  }

  if (act === 'delete-batch') {
    flushPendingInputs();
    if (window.SPTDashboard?.moveBatchToTrash?.(activeBatch)) {
      window.SPTDashboard?.syncView?.('batches');
      renderBatchList();
    }
    return true;
  }
  if (act === 'open-student-next') {
    flushPendingInputs();
    const state = getState(), student = state.students.find(item => item.id === b.dataset.student);
    if (!student) return toast(text('শিক্ষার্থীর ব্যক্তিগত তথ্য পাওয়া যায়নি।', 'Learner details not found.'), 'error');
    if (window.SPTDashboard?.openWorkspaceNext) { window.SPTDashboard.openWorkspaceNext(student.id); return true; }
    const url = new URL('student-workspace-next/index.html', location.href);
    const backUrl = new URL('index.html', location.href).href;
    [['student', student.id], ['name', student.name], ['grade', student.grade || '1'], ['curriculum', student.curriculum || 'madrasa'], ['group', student.group || ''], ['school', student.school || 'বিদ্যালয়ের তথ্য যোগ করুন'], ['teacher', student.teacherName || state.profile?.name || 'শিক্ষক'], ['back', backUrl]].forEach(([key, value]) => url.searchParams.set(key, value));
    location.href = url.href;
    return true;
  }
  return true;
};

const closeTopMenus = () => {
  const m = $('#headerMoreMenu');
  if (m && !m.hidden) {
    m.hidden = true;
    document.querySelector('[data-action="toggle-header-menu"]')?.setAttribute('aria-expanded', 'false');
  }
  document.getElementById('cloudActionMenu')?.remove();
};

document.addEventListener('click', e => {
  const nav = e.target.closest('[data-view]');
  if (!nav) return;
  flushPendingInputs();
  if (nav.dataset.view === 'batches') {
    e.preventDefault();
    e.stopPropagation();
    closeTopMenus();
    renderBatchList();
  } else {
    activeBatch = null;
  }
}, true);

document.addEventListener('click', e => {
  const card = e.target.closest('[data-batch-open]');
  if (!card) return;
  e.preventDefault();
  e.stopPropagation();
  closeTopMenus();
  flushPendingInputs();
  activeBatch = card.dataset.batchOpen;
  activeTab = 'sheet';
  feeFilter = 'all';
  selectedExamId = null;
  window.SPTDashboard?.syncView?.('batches');
  renderWorkspace();
}, true);

document.addEventListener('click', e => {
  if (!e.target.closest('[data-batch-action]')) return false;
  closeTopMenus();
  return action(e);
}, true);

document.addEventListener('click', e => {
  const tab = e.target.closest('[data-batch-tab]');
  if (!tab) return;
  e.preventDefault();
  e.stopPropagation();
  closeTopMenus();
  flushPendingInputs();
  activeTab = tab.dataset.batchTab;
  renderWorkspace();
}, true);

document.addEventListener('keydown', e => {
  const wkHead = e.target.closest?.('[data-batch-action="toggle-week"]');
  if (wkHead && (e.key === 'Enter' || e.key === ' ')) {
    e.preventDefault();
    wkHead.click();
  }
});

document.addEventListener('change', e => {
  if (e.target.matches('[data-batch-month]')) {
    flushPendingInputs();
    commit(b => { ensureWorkspace(b).selectedMonth = e.target.value; });
    selectedExamId = null;
    renderWorkspace();
    return;
  }
  if (e.target.matches('[data-active-routine]')) {
    flushPendingInputs();
    commit(b => { ensureWorkspace(b).activeRoutineId = e.target.value; });
    renderWorkspace();
    toast(text('সক্রিয় রুটিন বদলেছে। প্রয়োজনে এই মাসে প্রয়োগ করুন।', 'Active routine changed. Apply to month if needed.'));
    return;
  }
  if (e.target.matches('[data-routine-editor-select]')) {
    if (!saveRoutineDraft()) return;
    commit(b => { ensureWorkspace(b).activeRoutineId = e.target.value; });
    renderRoutineModal();
    return;
  }
  if (e.target.matches('[data-fee-method]')) {
    const memberId = e.target.dataset.feeMethod;
    commit(b => {
      const w = ensureWorkspace(b), m = makeMonth(b, w.selectedMonth);
      const r = (m.fees.records[memberId] ||= { status: 'notRecorded', amount: '', note: '', method: 'cash', discount: '', customExpected: '' });
      const member = w.members.find(item => item.id === memberId);
      if (member) m.fees.memberSnapshots[memberId] = { name: member.name, source: member.source };
      r.method = e.target.value;
      r.updatedAt = Date.now();
    });
    updateFeeCardAndOverviewInPlace(memberId);
  }
}, true);

document.addEventListener('blur', e => {
  const tEl = e.target;
  if (!tEl?.matches) return;
  if (tEl.matches('[data-row][data-field], #expectedFee, [data-fee-amount], [data-fee-note], [data-fee-custom], [data-fee-discount], [data-exam-score]')) {
    flushPendingInputs({ syncAutoLibrary: true });
    if (tEl.matches('#expectedFee')) {
      refreshFeeTextAndOverviewInPlace('');
    } else if (tEl.matches('[data-fee-amount], [data-fee-custom], [data-fee-discount]')) {
      const mid = tEl.dataset.feeAmount || tEl.dataset.feeCustom || tEl.dataset.feeDiscount;
      if (mid) refreshFeeTextAndOverviewInPlace(mid);
    } else if (tEl.matches('[data-exam-score]')) {
      if (tEl.dataset.examId) refreshExamAnalyticsAndRanksInPlace(tEl.dataset.examId);
    }
  }
}, true);

const filterBatchMembers = queryRaw => {
  const query = String(queryRaw || '').trim().toLowerCase();
  const x = active();
  if (!x) return;
  $('#memberList').innerHTML = x.w.members
    .map((m, idx) => ({ m, serial: idx + 1 }))
    .filter(({ m }) => m.name.toLowerCase().includes(query))
    .map(({ m, serial }) => memberRow(x.w, x.month, m, serial))
    .join('') || `<div class="empty-state"><strong>${text('কোনো শিক্ষার্থী পাওয়া যায়নি', 'No learners found')}</strong></div>`;
};

document.addEventListener('compositionend', e => {
  const tEl = e.target;
  if (!tEl) return;
  if (tEl.id === 'memberSearch') { filterBatchMembers(tEl.value); return; }
  if (tEl.matches?.('[data-row][data-field], #expectedFee, [data-fee-amount], [data-fee-note], [data-fee-custom], [data-fee-discount], [data-exam-score]')) {
    scheduleFieldAutosave();
  }
}, true);

document.addEventListener('input', e => {
  const tEl = e.target;
  if (!tEl || e.isComposing) return;
  if (tEl.id === 'memberSearch') { filterBatchMembers(tEl.value); return; }
  if (tEl.matches?.('[data-row][data-field], #expectedFee, [data-fee-amount], [data-fee-note], [data-fee-custom], [data-fee-discount], [data-exam-score]')) {
    scheduleFieldAutosave();
  }
}, true);

window.addEventListener('spt-dashboard-state-changed', event => {
  if (event?.detail?.source !== 'batch-workspace') {
    stateCache = null;
    lastRawJson = null;
    if (event?.detail?.source === 'cloud-setState' && activeBatch && $('#batchPanel')) {
      renderWorkspace();
    }
  }
});
window.addEventListener('pagehide', flushPendingInputs);
window.addEventListener('beforeunload', flushPendingInputs);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') flushPendingInputs();
});
window.addEventListener('load', () => {
  if (location.hash === '#batch-test') setTimeout(renderBatchList, 700);
});
