/**
 * Shared Guardian Snapshot, Book/Pattern Progress Cards, Exam Bar Chart & Offline HTML Export
 * Used cleanly across:
 *   - scripts/online-firebase.js (Live Guardian Portal + Local Offline Preview)
 *   - scripts/dashboard-v5.js (Parents/Guardian Tab controls)
 *   - student-workspace-next/js/ui.js (Workspace header Offline HTML & Local Preview buttons)
 */

import { saveExportFile } from './platform-adapter.js';
import { extractStudentBatchLinks } from './batch-utils.js';
import { classifyScore, getEvalCriterionLabel, loadGradingConfig, normalizeGradingConfig, toneForPercent } from './grading-config.js';
import {
  formatMonthName,
  formatShortDayDate,
  formatWeekDateRange,
  getDayIsoForMonthWeek,
  resolveMonthWeekStarts
} from './calendar-utils.js';

const DASHBOARD_KEY = 'spt-dashboard-v5-data';
const WORKSPACE_V1_PREFIX = 'scholastic-ledger.workspace.';
const WORKSPACE_V2_PREFIX = 'scholastic-ledger.workspace-next.';
const ROUTINES_V1_KEY = 'scholastic-ledger.teacher-routines.v1';
const ROUTINES_V2_KEY = 'scholastic-ledger.teacher-routines-next.v2';

export const guardianSafe = value => String(value ?? '').replace(/[&<>'"]/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
}[char]));

const BUILTIN_EN = {
  'বাংলা': 'Bangla', 'বাংলা ১ম পত্র': 'Bangla Paper 1', 'বাংলা ২য় পত্র': 'Bangla Paper 2', 'বাংলা ২য় পত্র': 'Bangla Paper 2',
  'ইংরেজি': 'English', 'ইংরেজি ১ম পত্র': 'English Paper 1', 'ইংরেজি ২য় পত্র': 'English Paper 2', 'ইংরেজি ২য় পত্র': 'English Paper 2',
  'গণিত': 'Mathematics', 'উচ্চতর গণিত': 'Higher Mathematics', 'বিজ্ঞান': 'Science',
  'পদার্থবিজ্ঞান': 'Physics', 'রসায়ন': 'Chemistry', 'রসায়ন': 'Chemistry', 'জীববিজ্ঞান': 'Biology',
  'তথ্য ও যোগাযোগ প্রযুক্তি': 'ICT', 'কম্পিউটার': 'Computer',
  'বাংলাদেশ ও বিশ্বপরিচয়': 'Bangladesh & Global Studies', 'বাংলাদেশ ও বিশ্বপরিচয়': 'Bangladesh & Global Studies',
  'ইতিহাস': 'History', 'ভূগোল': 'Geography', 'অর্থনীতি': 'Economics', 'হিসাববিজ্ঞান': 'Accounting',
  'ব্যবসায় উদ্যোগ': 'Business Entrepreneurship', 'কৃষিশিক্ষা': 'Agricultural Studies', 'গার্হস্থ্য বিজ্ঞান': 'Home Science',
  'চারু ও কারুকলা': 'Arts & Crafts', 'শারীরিক শিক্ষা': 'Physical Education',
  'আরবি': 'Arabic', 'আরবি ১ম পত্র': 'Arabic Paper 1', 'আরবি ২য় পত্র': 'Arabic Paper 2', 'আরবি ২য় পত্র': 'Arabic Paper 2',
  'কুরআন মাজীদ ও তাজভীদ': 'Quran Majid & Tajweed', 'কুরআন মাজীদ': 'Quran Majid',
  'ইসলাম ও নৈতিক শিক্ষা': 'Islam & Moral Education', 'পুনরালোচনা': 'Revision',
  'শনিবার': 'Saturday', 'রবিবার': 'Sunday', 'সোমবার': 'Monday', 'মঙ্গলবার': 'Tuesday',
  'বুধবার': 'Wednesday', 'বৃহস্পতিবার': 'Thursday', 'শুক্রবার': 'Friday',
  'জানুয়ারি': 'January', 'ফেব্রুয়ারি': 'February', 'মার্চ': 'March', 'এপ্রিল': 'April',
  'মে': 'May', 'জুন': 'June', 'জুলাই': 'July', 'আগস্ট': 'August',
  'সেপ্টেম্বর': 'September', 'অক্টোবর': 'October', 'নভেম্বর': 'November', 'ডিসেম্বর': 'December',
  'science': 'Science', 'humanities': 'Humanities', 'business': 'Business Studies',
  'বিজ্ঞান বিভাগ': 'Science', 'মানবিক': 'Humanities', 'ব্যবসায় শিক্ষা': 'Business Studies'
};

const GROUP_BN = { science: 'বিজ্ঞান', humanities: 'মানবিক', business: 'ব্যবসায় শিক্ষা' };

export const displayBuiltIn = (value, lang) => {
  if (value && typeof value === 'object') return formatMonthName(value, lang);
  const raw = String(value ?? '');
  if (lang === 'en') return BUILTIN_EN[raw] || formatMonthName(raw, 'en');
  if (GROUP_BN[raw]) return GROUP_BN[raw];
  return formatMonthName(raw, 'bn');
};

export const CONCERN_MAP = {
  'homework-not-done': ['হোমওয়ার্ক হয়নি', 'Homework not done'],
  'homework-partial': ['হোমওয়ার্ক আংশিক', 'Homework partly done'],
  'attention-none': ['মনোযোগ নেই', 'No attention'],
  'attention-partial': ['আংশিক মনোযোগ', 'Partial attention'],
  'progress-none': ['অগ্রগতি হয়নি', 'No progress'],
  'progress-partial': ['আংশিক অগ্রগতি', 'Partial progress']
};

export const concernLabels = (tags, lang) => {
  return (tags || []).filter(tag => tag !== 'homework-not-assigned').map(tag => CONCERN_MAP[tag]?.[lang === 'en' ? 1 : 0] || tag);
};

export const scoreLabel = (score, lang) => {
  if (score === null || score === undefined || score === '') return '—';
  const numeric = Number(score);
  const words = lang === 'en'
    ? (numeric <= 1 ? 'Needs attention' : numeric <= 3 ? 'Fair' : 'Good')
    : (numeric <= 1 ? 'আরও মনোযোগ প্রয়োজন' : numeric <= 3 ? 'মোটামুটি' : 'ভালো');
  return `${numeric}/5 · ${words}`;
};

const examBandLabel = (percent, hasSubjects, lang, gradingCfg = null) => {
  if (!hasSubjects) return lang === 'en' ? 'No subjects' : 'বিষয় যোগ করা হয়নি';
  return classifyScore(percent, true, lang, normalizeGradingConfig(gradingCfg || loadGradingConfig())).label;
};

const extractRoutines = raw => (Array.isArray(raw) ? raw : Array.isArray(raw?.routines) ? raw.routines : null);

export function readStoredRoutines(backup = null) {
  const fromNext = extractRoutines(backup?.routinesNext);
  if (fromNext?.length) return fromNext;
  const fromOld = extractRoutines(backup?.routines);
  if (fromOld?.length) return fromOld;
  try {
    const v2 = extractRoutines(JSON.parse(localStorage.getItem(ROUTINES_V2_KEY) || 'null'));
    if (v2?.length) return v2;
    const v1 = extractRoutines(JSON.parse(localStorage.getItem(ROUTINES_V1_KEY) || 'null'));
    return v1 || [];
  } catch {
    return [];
  }
}

function parseJsonSafe(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function selectLatestWorkspace(v1, v2Rec) {
  const v2 = v2Rec?.data || (v2Rec && Array.isArray(v2Rec.months) ? v2Rec : null);
  if (!v2) return { workspace: v1 || null, sourceVersion: v1 ? 'v1' : 'none' };
  if (!v1) return { workspace: v2, sourceVersion: 'v2' };

  const migratedAt = Date.parse(v2Rec?.migration?.at || v2Rec?.createdAt || '') || 0;
  const updatedAt = Date.parse(v2Rec?.updatedAt || '') || 0;
  // Prefer v2 whenever teacher has edited v2 after initial migration, or if v2 contains richer fields (patterns/subtopics/exams scope).
  const v2Edited = updatedAt - migratedAt > 800;
  const hasRichV2Data = (v2.checklist || []).some(s => (s.topics || []).some(t => t.track === 'pattern' || t.viaWeeklyEntryId)) ||
    (v2.exams || []).some(ex => (ex.scopeNodes || []).length > 0) ||
    Object.values(v2.weeks || {}).some(list => (list || []).some(e => (e.subtopics || []).length > 0 || e.patternId));
  if (v2Edited || hasRichV2Data) return { workspace: v2, sourceVersion: 'v2' };
  return { workspace: v1, sourceVersion: 'v1' };
}

function stripChecklistPrivateFields(list) {
  const cleanNode = n => {
    if (!n || typeof n !== 'object') return n;
    const { difficulty: _omitDiff, ...rest } = n;
    if (Array.isArray(rest.children)) rest.children = rest.children.map(cleanNode);
    if (Array.isArray(rest.subtopics)) rest.subtopics = rest.subtopics.map(cleanNode);
    if (Array.isArray(rest.topics)) rest.topics = rest.topics.map(cleanNode);
    return rest;
  };
  return Array.isArray(list) ? list.map(cleanNode) : [];
}

export function partitionGuardianUpdates(updates = [], seenIds = [], { maxReadAgeDays = 30, maxReadItems = 25, nowMs = Date.now() } = {}) {
  const list = Array.isArray(updates) ? updates : [];
  const seenSet = new Set(Array.isArray(seenIds) ? seenIds : []);
  const cutoffMs = nowMs - Math.max(1, Number(maxReadAgeDays) || 30) * 86400000;
  const unread = [];
  const readRecent = [];
  let expiredReadCount = 0;
  let undatedReadCount = 0;

  for (const item of list) {
    if (!item || !item.id) continue;
    if (!seenSet.has(item.id)) {
      unread.push(item);
      continue;
    }
    const isoMs = item.dateIso ? Date.parse(`${item.dateIso}T12:00:00Z`) : NaN;
    const rawMs = Number(item.updatedAtMs || 0);
    const ts = Number.isFinite(isoMs) ? isoMs : (rawMs > 0 ? rawMs : 0);
    const withinWindow = ts > 0 ? ts >= cutoffMs : undatedReadCount < 10;
    if (withinWindow && readRecent.length < maxReadItems) {
      if (ts === 0) undatedReadCount++;
      readRecent.push(item);
    } else {
      expiredReadCount++;
    }
  }

  return {
    unread,
    readRecent,
    expiredReadCount,
    prunedSeenIds: readRecent.map(item => item.id)
  };
}

export function buildGuardianSnapshot(studentId, backup = null) {
  const dash = backup?.dashboard || parseJsonSafe(DASHBOARD_KEY) || {};
  const prof = dash.profile || {};
  const student = (dash.students || []).find(item => item.id === studentId);
  const v1 = backup?.workspaces?.[studentId] ?? parseJsonSafe(`${WORKSPACE_V1_PREFIX}${studentId}.v1`);
  const v2Rec = backup?.workspacesNext?.[studentId] ?? parseJsonSafe(`${WORKSPACE_V2_PREFIX}${studentId}.v2`);
  const { workspace, sourceVersion } = selectLatestWorkspace(v1, v2Rec);
  if (!student || !workspace) return null;

  const dayOrder = ['শনিবার', 'রবিবার', 'সোমবার', 'মঙ্গলবার', 'বুধবার', 'বৃহস্পতিবার', 'শুক্রবার'];
  const updates = [];
  (workspace.months || []).forEach(month => (month.weeks || []).forEach((weekKey, index) => {
    (workspace.weeks?.[weekKey] || []).forEach(entry => {
      const hasConcern = concernLabels(entry?.statuses || [], 'bn').length > 0;
      const hasComment = Boolean(String(entry?.comment || '').trim());
      if (entry?.notifyGuardian && (hasConcern || hasComment)) {
        const dIdx = dayOrder.indexOf(entry.day);
        const dateIso = dIdx >= 0 ? getDayIsoForMonthWeek(month, index, dIdx) : null;
        updates.push({
          id: `${month.id || month.name}:${weekKey}:${entry.id}`,
          kind: hasConcern ? 'concern' : 'note',
          monthId: month.id,
          monthName: month.name,
          dateIso,
          updatedAtMs: Number(entry?.updatedAt || 0) || null,
          weekKey,
          weekIndex: index,
          day: entry.day,
          subject: entry.subject,
          tags: (entry.statuses || []).filter(tag => tag !== 'homework-not-assigned'),
          note: entry.comment || ''
        });
      }
    });
  }));
  updates.reverse();
  const maxSnapshotCutoff = Date.now() - 90 * 86400000;
  const trimmedUpdates = updates.filter((u, idx) => {
    const ms = u.dateIso ? Date.parse(`${u.dateIso}T12:00:00Z`) : Number(u.updatedAtMs || 0);
    return idx < 25 || !ms || ms >= maxSnapshotCutoff;
  }).slice(0, 60);

  return {
    student: {
      id: student.id,
      name: student.name,
      grade: student.grade || '',
      curriculum: student.curriculum || 'madrasa',
      school: student.school || '',
      group: student.group || '',
      subjects: student.subjects || [],
      avatarId: student.avatarId || ''
    },
    profile: {
      name: String(prof.name || '').trim(),
      coachingName: String(prof.coachingName || '').trim(),
      phone: String(prof.phone || '').trim(),
      address: String(prof.address || '').trim(),
      signatureLabel: String(prof.signatureLabel || '').trim()
    },
    grading: backup?.gradingRules ? normalizeGradingConfig(backup.gradingRules) : loadGradingConfig(),
    sourceVersion,
    batchLinks: extractStudentBatchLinks(student.id, dash.batches || []),
    workspace: {
      activeRoutineId: workspace.activeRoutineId || '',
      activeMonthId: workspace.activeMonthId || '',
      months: workspace.months || [],
      weeks: Object.fromEntries(Object.entries(workspace.weeks || {}).map(([key, entries]) => [
        key,
        (entries || []).map(entry => ({
          id: entry.id,
          day: entry.day,
          time: entry.time || '',
          subject: entry.subject,
          topic: entry.topic || '',
          subtopics: Array.isArray(entry.subtopics) ? entry.subtopics : [],
          track: entry.track || null,
          academic: entry.academic,
          homework: entry.homework,
          attention: entry.attention,
          statuses: entry.statuses || [],
          notifyGuardian: Boolean(entry.notifyGuardian),
          comment: entry.notifyGuardian ? (entry.comment || '') : ''
        }))
      ])),
      checklist: stripChecklistPrivateFields(workspace.checklist || []),
      exams: (workspace.exams || []).map(exam => ({
        id: exam.id,
        title: exam.title,
        date: exam.date,
        status: exam.status,
        scopeNodes: Array.isArray(exam.scopeNodes) ? exam.scopeNodes : [],
        subjects: (exam.subjects || []).map(subject => ({
          id: subject.id,
          name: subject.name,
          obtained: subject.obtained,
          full: subject.full
        }))
      })),
      routines: readStoredRoutines(backup)
    },
    updates: trimmedUpdates,
    updatedAt: new Date().toISOString()
  };
}

export function nodeSummary(node) {
  const child = (node.children || []).reduce((sum, item) => {
    const next = nodeSummary(item);
    return { done: sum.done + next.done, total: sum.total + next.total };
  }, { done: 0, total: 0 });
  const boxes = node.boxes || [];
  return {
    done: child.done + boxes.filter(box => box.done).length + (node.done ? 1 : 0),
    total: child.total + boxes.length + 1
  };
}

export function topicSummary(topic) {
  const child = (topic.subtopics || []).reduce((sum, item) => {
    const next = nodeSummary(item);
    return { done: sum.done + next.done, total: sum.total + next.total };
  }, { done: 0, total: 0 });
  const boxes = topic.boxes || [];
  return {
    done: child.done + boxes.filter(box => box.done).length + (topic.done ? 1 : 0),
    total: child.total + boxes.length + 1
  };
}

function renderChecklistNode(node) {
  const summary = nodeSummary(node);
  return `<details class="guardian-check-node"><summary><span>${node.done ? '✓ ' : ''}${guardianSafe(node.name)}</span><b>${summary.done}/${summary.total}</b></summary><div class="guardian-box-row">${(node.boxes || []).map((box, index) => `<i class="${box.done ? 'done' : ''}">${box.done ? '✓' : index + 1}</i>`).join('') || '<em>—</em>'}</div>${(node.children || []).map(renderChecklistNode).join('')}</details>`;
}

export function renderChecklistHtml(snapshot, lang, noDataLabel) {
  const list = snapshot.workspace?.checklist || [];
  if (!list.length) return `<p class="guardian-empty">${guardianSafe(noDataLabel)}</p>`;
  return list.map(subject => {
    let bookDone = 0, bookTotal = 0, patDone = 0, patTotal = 0;
    const topicsHtml = (subject.topics || []).map(topic => {
      const summary = topicSummary(topic);
      const isPat = topic.track === 'pattern';
      if (isPat) { patDone += summary.done; patTotal += summary.total; }
      else { bookDone += summary.done; bookTotal += summary.total; }
      const trackBadge = isPat
        ? `<span class="guardian-track-badge pattern">${lang === 'en' ? 'Pattern' : 'প্রশ্নের ধরন'}</span>`
        : `<span class="guardian-track-badge book">${lang === 'en' ? 'Book' : 'বই'}</span>`;
      return `<details class="guardian-topic"><summary><span>${topic.done ? '✓ ' : ''}${trackBadge} ${guardianSafe(topic.name)}</span><b>${summary.done}/${summary.total}</b></summary><div class="guardian-box-row">${(topic.boxes || []).map((box, index) => `<i class="${box.done ? 'done' : ''}">${box.done ? '✓' : index + 1}</i>`).join('')}${(topic.boxes || []).length ? '' : '<em>—</em>'}</div>${(topic.subtopics || []).map(renderChecklistNode).join('')}</details>`;
    }).join('');
    const totalDone = bookDone + patDone, totalAll = bookTotal + patTotal;
    const splitHint = [
      bookTotal ? `${lang === 'en' ? 'Book' : 'বই'} ${bookDone}/${bookTotal}` : '',
      patTotal ? `${lang === 'en' ? 'Pattern' : 'ধরন'} ${patDone}/${patTotal}` : ''
    ].filter(Boolean).join(' · ');
    return `<details class="guardian-subject" open><summary><span>${guardianSafe(displayBuiltIn(subject.name, lang))}${splitHint ? ` <small class="guardian-split-hint">(${guardianSafe(splitHint)})</small>` : ''}</span><b>${totalDone}/${totalAll}</b></summary>${topicsHtml}</details>`;
  }).join('');
}

export function renderProgressHtml(snapshot, lang, noDataLabel) {
  const list = snapshot.workspace?.checklist || [];
  if (!list.length) return `<p class="guardian-empty">${guardianSafe(noDataLabel)}</p>`;
  let allBookDone = 0, allBookTotal = 0, allPatDone = 0, allPatTotal = 0;
  const subjects = list.map(subject => {
    let bookDone = 0, bookTotal = 0, patDone = 0, patTotal = 0;
    (subject.topics || []).forEach(topic => {
      const next = topicSummary(topic);
      if (topic.track === 'pattern') { patDone += next.done; patTotal += next.total; }
      else { bookDone += next.done; bookTotal += next.total; }
    });
    allBookDone += bookDone; allBookTotal += bookTotal;
    allPatDone += patDone; allPatTotal += patTotal;
    const done = bookDone + patDone, total = bookTotal + patTotal;
    const percent = total ? Math.round((done / total) * 100) : 0;
    return { subject, totals: { done, total }, bookDone, bookTotal, patDone, patTotal, percent };
  }).sort((a, b) => a.percent - b.percent);

  const allDone = allBookDone + allPatDone, allTotal = allBookTotal + allPatTotal;
  const overall = allTotal ? Math.round((allDone / allTotal) * 100) : 0;
  const donut = (percent, title, detail, overallCard = false, extraHtml = '') => {
    const toneColor = percent <= 33 ? '#c94a43' : percent <= 66 ? '#d59a28' : '#328b5a';
    return `<article class="guardian-donut-card ${overallCard ? 'overall' : ''}"><div class="guardian-donut" style="--completion:${percent * 3.6}deg;--chart-color:${toneColor}" role="img" aria-label="${guardianSafe(`${title}: ${percent}%`)}"><strong>${percent}%</strong></div><div><h3>${guardianSafe(title)}</h3><p>${guardianSafe(detail)}</p>${extraHtml}</div></article>`;
  };
  const overallTitle = lang === 'en' ? 'Overall syllabus completion' : 'সার্বিক সিলেবাস সম্পন্নতা';
  const trackBars = (allBookTotal || allPatTotal)
    ? `<div class="guardian-track-bars">${allBookTotal ? `<div><span>${lang === 'en' ? 'Book Chapters' : 'বইয়ের পাঠ'}: ${allBookDone}/${allBookTotal}</span><i><b style="width:${Math.round((allBookDone / allBookTotal) * 100)}%"></b></i></div>` : ''}${allPatTotal ? `<div><span>${lang === 'en' ? 'Question Patterns' : 'প্রশ্নের ধরন'}: ${allPatDone}/${allPatTotal}</span><i><b class="pat" style="width:${Math.round((allPatDone / allPatTotal) * 100)}%"></b></i></div>` : ''}</div>`
    : '';
  return `<section class="guardian-progress-overall">${donut(overall, overallTitle, `${allDone}/${allTotal} · ${Math.round((overall / 20) * 10) / 10}/5`, true, trackBars)}</section><section class="guardian-subject-donuts">${subjects.map(item => {
    const subSplit = [
      item.bookTotal ? `${lang === 'en' ? 'Book' : 'বই'} ${Math.round((item.bookDone / item.bookTotal) * 100)}%` : '',
      item.patTotal ? `${lang === 'en' ? 'Pattern' : 'ধরন'} ${Math.round((item.patDone / item.patTotal) * 100)}%` : ''
    ].filter(Boolean).join(' · ');
    return donut(item.percent, displayBuiltIn(item.subject.name, lang), `${item.totals.done}/${item.totals.total}${subSplit ? ` · ${subSplit}` : ''}`);
  }).join('')}</section>`;
}

export function computeGuardianScorecard(snapshot) {
  const list = snapshot?.workspace?.checklist || [];
  let bookDone = 0, bookTotal = 0, patDone = 0, patTotal = 0;
  list.forEach(subject => {
    (subject.topics || []).forEach(topic => {
      const next = topicSummary(topic);
      if (topic.track === 'pattern') { patDone += next.done; patTotal += next.total; }
      else { bookDone += next.done; bookTotal += next.total; }
    });
  });
  const allDone = bookDone + patDone;
  const allTotal = bookTotal + patTotal;
  const overallPct = allTotal ? Math.round((allDone / allTotal) * 100) : 0;
  const bookPct = bookTotal ? Math.round((bookDone / bookTotal) * 100) : null;
  const patternPct = patTotal ? Math.round((patDone / patTotal) * 100) : null;

  const exams = snapshot?.workspace?.exams || [];
  const examScores = exams.map(ex => {
    const subs = ex.subjects || [];
    const obt = subs.reduce((s, x) => s + (Number(x.obtained) || 0), 0);
    const ful = subs.reduce((s, x) => s + (Number(x.full) || 0), 0);
    return ful > 0 ? { title: ex.title || '', pct: Math.round((obt / ful) * 100) } : null;
  }).filter(Boolean);
  const examAvgPct = examScores.length
    ? Math.round(examScores.reduce((sum, item) => sum + item.pct, 0) / examScores.length)
    : null;
  const alertCount = (snapshot?.updates || []).length;
  return {
    overallPct,
    allDone,
    allTotal,
    bookPct,
    bookDone,
    bookTotal,
    patternPct,
    patDone,
    patTotal,
    examAvgPct,
    examCount: examScores.length,
    latestExamTitle: examScores[examScores.length - 1]?.title || '',
    alertCount
  };
}

export function renderScorecardHtml(snapshot, lang = 'bn') {
  const en = lang === 'en';
  const sc = computeGuardianScorecard(snapshot);
  const splitValue = sc.bookTotal || sc.patTotal
    ? `${sc.bookPct ?? 0}% / ${sc.patternPct ?? 0}%`
    : '—';
  const splitDetail = sc.bookTotal || sc.patTotal
    ? `${en ? 'Book' : 'বই'} ${sc.bookDone}/${sc.bookTotal} · ${en ? 'Pattern' : 'ধরন'} ${sc.patDone}/${sc.patTotal}`
    : (en ? 'No topics yet' : 'টপিক যোগ হয়নি');
  return `<section class="guardian-scorecard" aria-label="${en ? 'Summary scorecard' : 'সারসংক্ষেপ স্কোরকার্ড'}">
    <article class="guardian-scorecard-item"><small>${en ? 'Overall progress' : 'সামগ্রিক অগ্রগতি'}</small><strong>${sc.overallPct}%</strong><span>${sc.allDone}/${sc.allTotal} ${en ? 'steps' : 'ধাপ'}</span></article>
    <article class="guardian-scorecard-item"><small>${en ? 'Book vs Pattern' : 'বই বনাম প্যাটার্ন'}</small><strong>${splitValue}</strong><span>${guardianSafe(splitDetail)}</span></article>
    <article class="guardian-scorecard-item"><small>${en ? 'Exam average' : 'গড় পরীক্ষা'}</small><strong>${sc.examAvgPct !== null ? `${sc.examAvgPct}%` : '—'}</strong><span>${sc.examCount ? `${sc.examCount} ${en ? 'exams' : 'টি পরীক্ষা'}` : (en ? 'No exams yet' : 'পরীক্ষা নেই')}</span></article>
    <article class="guardian-scorecard-item"><small>${en ? 'Alerts' : 'সতর্কবার্তা'}</small><strong>${sc.alertCount}</strong><span>${sc.alertCount ? (en ? 'Attention needed' : 'নজর দেওয়া প্রয়োজন') : (en ? 'All clear' : 'সব স্বাভাবিক')}</span></article>
  </section>`;
}

export function parseOfflineGuardianHtml(htmlText) {
  if (typeof htmlText !== 'string' || !htmlText.trim()) return null;
  let jsonText = '';
  if (typeof DOMParser !== 'undefined') {
    try {
      const doc = new DOMParser().parseFromString(htmlText, 'text/html');
      jsonText = doc.getElementById('spt-snapshot-json')?.textContent || '';
    } catch { /* fallback below */ }
  }
  if (!jsonText) {
    const tagMatch = htmlText.match(/<script[^>]*id=["']spt-snapshot-json["'][^>]*>([\s\S]*?)<\/script>/i);
    if (tagMatch) jsonText = tagMatch[1];
  }
  if (!jsonText) {
    const legacyMatch = htmlText.match(/const\s+SNAP\s*=\s*(\{[\s\S]*?\});\s*\r?\n\s*let\s+lang\s*=/);
    if (legacyMatch) jsonText = legacyMatch[1];
  }
  if (!jsonText) return null;
  try {
    const parsed = JSON.parse(jsonText.replace(/<\\\/script/gi, '</script'));
    if (parsed && typeof parsed === 'object' && parsed.student && parsed.workspace) return parsed;
  } catch { /* ignore invalid snapshot JSON */ }
  return null;
}

export function renderBatchLinksHtml(snapshot, lang = 'bn') {
  const links = snapshot?.batchLinks;
  const batches = Array.isArray(links?.batches) ? links.batches : [];
  const batchExams = Array.isArray(links?.exams) ? links.exams : [];
  if (!batches.length && !batchExams.length) return '';
  const en = lang === 'en';
  const att = links.attendanceSummary || { present: 0, late: 0, absent: 0, total: 0, percent: 0 };
  const attBar = att.total
    ? `<p class="muted" style="margin:4px 0 8px">${en ? 'Batch Attendance' : 'ব্যাচে উপস্থিতি'}: <strong>${att.percent}%</strong> (${att.present}/${att.total}${att.absent ? ` · ${en ? 'Absent' : 'অনুপস্থিত'} ${att.absent}` : ''})</p>`
    : '';
  const examRows = batchExams.map(ex => {
    const scoreTxt = ex.absent ? (en ? 'Absent' : 'অনুপস্থিত') : `${ex.obtained}/${ex.fullMarks} (${ex.pct}%${ex.rank ? ` · #${ex.rank}/${ex.enteredCount}` : ''})`;
    return `<tr><td>${guardianSafe(ex.batchName)}</td><td>${guardianSafe(ex.title)}${ex.date ? `<br><small>${guardianSafe(ex.date)}</small>` : ''}</td><td>${guardianSafe(displayBuiltIn(ex.subject, lang))}</td><td><strong>${guardianSafe(scoreTxt)}</strong></td></tr>`;
  }).join('');
  const tableHtml = batchExams.length
    ? `<div class="guardian-table-scroll"><table><thead><tr><th>${en ? 'Batch' : 'ব্যাচ'}</th><th>${en ? 'Class Test' : 'ক্লাস টেস্ট'}</th><th>${en ? 'Subject' : 'বিষয়'}</th><th>${en ? 'Score & Rank' : 'নম্বর ও মেধা'}</th></tr></thead><tbody>${examRows}</tbody></table></div>`
    : `<p class="guardian-empty">${en ? 'No batch CT marks recorded yet.' : 'ব্যাচে কোনো CT নম্বর এখনো যোগ হয়নি।'}</p>`;
  return `<section class="guardian-batch-links-box" style="margin-top:12px"><h3>🏫 ${en ? 'Linked Batch Attendance & Class Tests (CT)' : 'যুক্ত ব্যাচের উপস্থিতি ও ক্লাস টেস্ট (CT)'}</h3>${attBar}${tableHtml}</section>`;
}

export function renderExamsHtml(snapshot, lang, noDataLabel) {
  const exams = snapshot.workspace?.exams || [];
  const batchHtml = renderBatchLinksHtml(snapshot, lang);
  if (!exams.length && !batchHtml) return `<p class="guardian-empty">${guardianSafe(noDataLabel)}</p>`;
  const gCfg = normalizeGradingConfig(snapshot.grading || loadGradingConfig());
  const toneColors = {
    green: 'var(--leaf, #328b5a)',
    teal: 'var(--teal, #0f5b5a)',
    amber: 'var(--amber, #d59a28)',
    red: 'var(--red, #c94a43)',
    muted: 'var(--muted, #5d6b68)'
  };
  return exams.map((exam, idx) => {
    const subs = exam.subjects || [];
    const obtained = subs.reduce((s, x) => s + (Number(x.obtained) || 0), 0);
    const full = subs.reduce((s, x) => s + (Number(x.full) || 0), 0);
    const pct = full ? Math.round((obtained / full) * 100) : 0;
    const toneColor = toneColors[full > 0 ? toneForPercent(pct, gCfg) : 'muted'];
    const verdict = examBandLabel(pct, subs.length > 0 && full > 0, lang, gCfg);
    const scope = (exam.scopeNodes || []).length
      ? `<div class="guardian-exam-scope"><strong>${lang === 'en' ? 'Syllabus covered:' : 'পরীক্ষার সিলেবাস:'}</strong><div>${exam.scopeNodes.map(sn => `<span>${sn.track === 'pattern' ? '🎯' : '📖'} ${guardianSafe(displayBuiltIn(sn.subjectName, lang))}: ${guardianSafe(sn.title)}</span>`).join('')}</div></div>`
      : '';
    const bars = subs.length
      ? `<div class="guardian-exam-chart">${subs.map(s => {
          const sf = Number(s.full) || 0, so = Number(s.obtained) || 0, sp = sf ? Math.min(100, Math.round((so / sf) * 100)) : 0;
          const sc = toneColors[sf > 0 ? toneForPercent(sp, gCfg) : 'muted'];
          return `<div class="guardian-exam-bar-row"><span>${guardianSafe(displayBuiltIn(s.name, lang))}</span><div><i style="width:${sp}%;background:${sc}"></i></div><b>${sf ? `${sp}%` : '—'}</b></div>`;
        }).join('')}</div>`
      : '';
    return `<details class="guardian-sheet-card" ${idx === 0 ? 'open' : ''}><summary><span>${guardianSafe(exam.title)} · ${guardianSafe(exam.date || '')}</span><b>${full ? `${pct}% · ${guardianSafe(verdict)}` : guardianSafe(exam.status || '')}</b></summary><div class="guardian-exam-summary-pill"><span>${lang === 'en' ? 'Total' : 'মোট নম্বর'}: <strong>${obtained}/${full || '—'}</strong></span><span style="color:${toneColor};font-weight:800">${full ? `${pct}% · ${guardianSafe(verdict)}` : guardianSafe(verdict)}</span></div>${bars}${scope}<div class="guardian-table-scroll"><table><thead><tr><th>${lang === 'en' ? 'Subject' : 'বিষয়'}</th><th>${lang === 'en' ? 'Marks' : 'নম্বর'}</th><th>%</th></tr></thead><tbody>${subs.map(subject => {
      const sf = Number(subject.full) || 0, so = Number(subject.obtained) || 0, sp = sf ? `${Math.round((so / sf) * 100)}%` : '—';
      return `<tr><td>${guardianSafe(displayBuiltIn(subject.name, lang))}</td><td>${guardianSafe(subject.obtained || '—')}/${guardianSafe(subject.full || '—')}</td><td>${sp}</td></tr>`;
    }).join('')}</tbody></table></div></details>`;
  }).join('') + batchHtml;
}

function groupWeeklyEntries(entries) {
  const order = ['শনিবার', 'রবিবার', 'সোমবার', 'মঙ্গলবার', 'বুধবার', 'বৃহস্পতিবার', 'শুক্রবার'];
  const buckets = new Map(order.map(d => [d, []]));
  (entries || []).forEach(entry => {
    const key = entry.day || '';
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(entry);
  });
  return [...buckets.entries()].filter(([, items]) => items.length).map(([day, items]) => ({ day, items }));
}

export function renderWeeklyHtml(snapshot, monthId, weekKey, lang, weekWord, noDataLabel) {
  const months = snapshot.workspace?.months || [];
  const month = months.find(item => item.id === monthId) || months[months.length - 1];
  const chosen = weekKey || month?.weeks?.[month.weeks.length - 1];
  const entries = snapshot.workspace?.weeks?.[chosen] || [];
  const weekIndex = Math.max(0, month?.weeks?.indexOf(chosen) ?? 0);
  const scores = entries.flatMap(entry => [entry.academic, entry.homework, entry.attention]).filter(value => value !== null && value !== undefined && value !== '').map(Number);
  const average = scores.length ? Math.round((scores.reduce((sum, value) => sum + value, 0) / scores.length) * 10) / 10 : null;
  const weekStarts = resolveMonthWeekStarts(month);
  const weekRange = weekStarts?.[weekIndex] ? formatWeekDateRange(weekStarts[weekIndex], lang) : '';
  const dayOrder = ['শনিবার', 'রবিবার', 'সোমবার', 'মঙ্গলবার', 'বুধবার', 'বৃহস্পতিবার', 'শুক্রবার'];
  const toneCls = v => (v === null || v === undefined || v === '') ? 'muted' : (Number(v) <= 1 ? 'red' : Number(v) <= 3 ? 'amber' : 'green');
  const rowsHtml = groupWeeklyEntries(entries).map(group => {
    const times = [...new Set(group.items.map(x => x.time).filter(Boolean))];
    const dayIdx = dayOrder.indexOf(group.day);
    const dayIso = dayIdx >= 0 ? getDayIsoForMonthWeek(month, weekIndex, dayIdx) : null;
    const dayDate = dayIso ? formatShortDayDate(dayIso, lang) : '';
    return group.items.map((entry, idx) => {
      const subs = Array.isArray(entry.subtopics) && entry.subtopics.length
        ? `<div class="guardian-subtopic-chips">${entry.subtopics.map(tag => `<span>${guardianSafe(tag)}</span>`).join('')}</div>`
        : '';
      const trk = entry.track === 'pattern' ? '<small class="guardian-mini-track">🎯</small> ' : '';
      const dayCell = idx === 0
        ? `<td class="guardian-day-cell" rowspan="${group.items.length}" style="vertical-align:middle;font-weight:700">${guardianSafe(displayBuiltIn(entry.day, lang))}${dayDate ? `<br><small>${guardianSafe(dayDate)}</small>` : ''}${times.length ? `<br><small>${guardianSafe(times.join(' / '))}</small>` : ''}</td>`
        : '';
      return `<tr>${dayCell}<td>${guardianSafe(displayBuiltIn(entry.subject, lang))}</td><td>${trk}${guardianSafe(entry.topic || '—')}${subs}</td><td><span class="guardian-score tone-${toneCls(entry.academic)}">${guardianSafe(scoreLabel(entry.academic, lang))}</span></td><td><span class="guardian-score tone-${toneCls(entry.homework)}">${guardianSafe(scoreLabel(entry.homework, lang))}</span></td><td><span class="guardian-score tone-${toneCls(entry.attention)}">${guardianSafe(scoreLabel(entry.attention, lang))}</span></td></tr>`;
    }).join('');
  }).join('');
  const gCfg = normalizeGradingConfig(snapshot.grading || loadGradingConfig());
  const acHead = guardianSafe(getEvalCriterionLabel('academic', lang, false, gCfg));
  const hwHead = guardianSafe(getEvalCriterionLabel('homework', lang, false, gCfg));
  const atHead = guardianSafe(getEvalCriterionLabel('attention', lang, false, gCfg));
  const cardsHtml = groupWeeklyEntries(entries).map(group => {
    const times = [...new Set(group.items.map(x => x.time).filter(Boolean))];
    const dayIdx = dayOrder.indexOf(group.day);
    const dayIso = dayIdx >= 0 ? getDayIsoForMonthWeek(month, weekIndex, dayIdx) : null;
    const dayDate = dayIso ? formatShortDayDate(dayIso, lang) : '';
    const subCards = group.items.map(entry => {
      const subs = Array.isArray(entry.subtopics) && entry.subtopics.length
        ? `<div class="guardian-subtopic-chips">${entry.subtopics.map(tag => `<span>${guardianSafe(tag)}</span>`).join('')}</div>`
        : '';
      const trk = entry.track === 'pattern' ? `<span class="guardian-track-badge pattern">🎯 ${lang === 'en' ? 'Pattern' : 'ধাঁচ'}</span> ` : '';
      const noteHtml = (entry.notifyGuardian && entry.comment)
        ? `<p class="guardian-wcard-note">💬 ${guardianSafe(entry.comment)}</p>`
        : '';
      const pills = [
        [acHead, entry.academic],
        [hwHead, entry.homework],
        [atHead, entry.attention]
      ].map(([lbl, val]) => `<div class="guardian-wcard-metric"><small>${lbl}</small><span class="guardian-score tone-${toneCls(val)}">${guardianSafe(scoreLabel(val, lang))}</span></div>`).join('');
      return `<div class="guardian-wcard-item"><div class="guardian-wcard-subj"><strong>${guardianSafe(displayBuiltIn(entry.subject, lang))}</strong>${entry.time ? `<span>${guardianSafe(entry.time)}</span>` : ''}</div><div class="guardian-wcard-topic">${trk}${guardianSafe(entry.topic || '—')}${subs}${noteHtml}</div><div class="guardian-wcard-metrics">${pills}</div></div>`;
    }).join('');
    return `<article class="guardian-wcard-day"><header><strong>${guardianSafe(displayBuiltIn(group.day, lang))}</strong><span>${[dayDate, times.join(' / ')].filter(Boolean).map(guardianSafe).join(' · ')}</span></header><div class="guardian-wcard-body">${subCards}</div></article>`;
  }).join('');
  const weekNumDisp = lang === 'en' ? String(weekIndex + 1) : String(weekIndex + 1).replace(/\d/g, d => '০১২৩৪৫৬৭৮৯'[d] || d);
  return `<section class="guardian-week-head"><div><p>${guardianSafe(formatMonthName(month || '', lang))} · ${guardianSafe(weekWord)} ${guardianSafe(weekNumDisp)}${weekRange ? ` (${guardianSafe(weekRange)})` : ''}</p><h3>${lang === 'en' ? 'Saved weekly learning record' : 'সংরক্ষিত সাপ্তাহিক শেখার রেকর্ড'}</h3></div>${average === null ? '' : `<span class="guardian-score-summary">${scoreLabel(average, lang)}</span>`}</section><div class="guardian-week-cards">${cardsHtml || `<p class="guardian-empty">${guardianSafe(noDataLabel)}</p>`}</div><div class="guardian-table-scroll"><table class="guardian-week-table"><thead><tr><th>${lang === 'en' ? 'Day' : 'দিন'}</th><th>${lang === 'en' ? 'Subject' : 'বিষয়'}</th><th>${lang === 'en' ? 'Topic & Tags' : 'আজকের টপিক ও ধাঁচ'}</th><th>${acHead}</th><th>${hwHead}</th><th>${atHead}</th></tr></thead><tbody>${rowsHtml || `<tr><td colspan="6">${guardianSafe(noDataLabel)}</td></tr>`}</tbody></table></div>`;
}

/**
 * Generates a complete, self-contained, mobile-first Offline Guardian Report HTML.
 * Includes progressive pre-rendered static HTML inside #app so even no-JS Android HTML viewers render cleanly.
 */
export function generateOfflineGuardianHtml(snapshot, initialLang = 'bn', palette = globalThis.SPTTheme?.getPalette?.() || 'warm-teal', opts = {}) {
  const safeJson = obj => JSON.stringify(obj).replace(/<\/script/gi, '<\\/script');
  const safeData = safeJson(snapshot);
  const includeScript = opts?.includeScript !== false;
  const resolvedPalette = palette === 'cool-indigo' ? 'cool-indigo' : 'warm-teal';
  const lang = initialLang === 'en' ? 'en' : 'bn';
  const toLocaleDigits = s => lang === 'en' ? String(s ?? '') : String(s ?? '').replace(/\d/g, d => '০১২৩৪৫৬৭৮৯'[d] || d);
  const st = snapshot?.student || {};
  const pf = snapshot?.profile || {};
  const brandLine = [pf.coachingName || pf.name, pf.phone, pf.address].filter(Boolean).join(' · ');
  const stMetaLine = [st.school, st.grade ? (lang === 'en' ? `Class ${st.grade}` : `শ্রেণি ${toLocaleDigits(st.grade)}`) : '', st.group ? displayBuiltIn(st.group, lang) : ''].filter(Boolean).join(' · ');
  const months = snapshot?.workspace?.months || [];
  const activeMonth = months.find(m => m.id === snapshot?.workspace?.activeMonthId) || months[months.length - 1];
  const weeksMap = snapshot?.workspace?.weeks || {};
  const activeWeek = [...(activeMonth?.weeks || [])].reverse().find(wk => (weeksMap[wk] || []).length > 0) || activeMonth?.weeks?.[0] || '';
  const noDataLabel = lang === 'en' ? 'No entries recorded yet.' : 'এখনও কোনো তথ্য যোগ করা হয়নি।';
  const staticFallback = `<header class="hero-card"><div class="hero-top"><div class="hero-id"><div class="mono">${guardianSafe((st.name || 'S').trim().slice(0, 2))}</div><div><p class="kicker">${lang === 'en' ? 'Offline Guardian Report (Read-Only)' : 'অফলাইন অভিভাবক রিপোর্ট (শুধু দেখার জন্য)'}</p><h1>${guardianSafe(st.name || '—')}</h1>${brandLine ? `<p class="brand-chip">🏫 ${guardianSafe(brandLine)}</p>` : ''}<p class="muted">${guardianSafe(stMetaLine)}</p></div></div></div><div class="ro">${lang === 'en' ? 'Safe read-only snapshot · Works cleanly offline without teacher controls.' : 'নিরাপদ শুধুমাত্র দেখার কপি · ইন্টারনেট ও শিক্ষক নিয়ন্ত্রণ ছাড়াই পড়া যায়।'}</div></header>${renderScorecardHtml(snapshot, lang)}<section class="fallback-block"><h3 class="sec-title">📅 ${lang === 'en' ? 'Latest Weekly Record' : 'সাম্প্রতিক সাপ্তাহিক রেকর্ড'}</h3>${renderWeeklyHtml(snapshot, activeMonth?.id, activeWeek, lang, lang === 'en' ? 'Week' : 'সপ্তাহ', noDataLabel)}<h3 class="sec-title" style="margin-top:18px">📊 ${lang === 'en' ? 'Syllabus Progress' : 'সিলেবাস অগ্রগতি'}</h3>${renderProgressHtml(snapshot, lang, noDataLabel)}<h3 class="sec-title" style="margin-top:18px">📝 ${lang === 'en' ? 'Exams & Batch CT' : 'পরীক্ষা ও ব্যাচ CT'}</h3>${renderExamsHtml(snapshot, lang, noDataLabel)}</section>`;

  const title = `${st.name || 'শিক্ষার্থী'} · অভিভাবক অগ্রগতি রিপোর্ট`;
  const headAndBody = `<!doctype html>
<html lang="${lang}" data-palette="${guardianSafe(resolvedPalette)}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${guardianSafe(title)}</title>
<style>
  :root{--bg:#f4efe4;--card:#ffffff;--paper:#fcfaf5;--ink:#123331;--muted:#526966;--teal:#0f5b5a;--teal-hi:#167d7b;--soft:#e4f3ef;--line:#ded6c8;--grad:linear-gradient(135deg,#0f5b5a 0%,#147a72 100%)}
  :root[data-palette="cool-indigo"]{--bg:#eef2f8;--card:#ffffff;--paper:#f7f9ff;--ink:#161e36;--muted:#566482;--teal:#3730a3;--teal-hi:#4f46e5;--soft:#eaeeff;--line:#d5ddf0;--grad:linear-gradient(135deg,#312e81 0%,#4f46e5 100%)}
  :root[data-theme="dark"]{--bg:#0b1414;--card:#121f1f;--paper:#172727;--ink:#e7f2f0;--muted:#9cb6b2;--teal:#3dd2c4;--teal-hi:#64e4d7;--soft:#173634;--line:#243c3a}
  :root[data-palette="cool-indigo"][data-theme="dark"]{--bg:#0d1221;--card:#141b30;--paper:#1a223b;--ink:#e8edfb;--muted:#9da9cb;--teal:#818cf8;--teal-hi:#a5b4fc;--soft:#202a52;--line:#2a355b}
  *{box-sizing:border-box} body{margin:0;padding:12px;background:var(--bg);color:var(--ink);font-family:system-ui,-apple-system,"Hind Siliguri",sans-serif;line-height:1.5}
  .wrap{max-width:860px;margin:0 auto;background:var(--card);border:1px solid var(--line);border-radius:22px;padding:18px;box-shadow:0 14px 36px rgba(0,0,0,.09)}
  .hero-card{border-radius:16px;padding:16px;background:var(--paper);border:1px solid var(--line);margin-bottom:14px}
  .hero-top{display:flex;flex-wrap:wrap;justify-content:space-between;gap:12px;align-items:flex-start}
  .hero-id{display:flex;gap:12px;align-items:center}
  .mono{width:54px;height:54px;border-radius:16px;background:var(--grad);color:#fff;display:grid;place-items:center;font-size:20px;font-weight:800;flex:0 0 auto;box-shadow:0 6px 14px rgba(15,91,90,.2)}
  .kicker{margin:0;color:var(--teal);font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:.03em} h1{margin:2px 0;font-size:22px;line-height:1.2} .muted{color:var(--muted);font-size:13px;margin:2px 0 0}
  .brand-chip{margin:3px 0 0;font-size:12.5px;font-weight:700;color:var(--teal)}
  .hero-tools{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
  .tool-btn{border:1px solid var(--line);background:var(--card);color:var(--ink);border-radius:999px;padding:6px 11px;font-size:12px;font-weight:700;cursor:pointer;font-family:inherit}
  .tool-btn.pri{background:var(--teal);color:#fff;border-color:var(--teal)}
  :root[data-theme="dark"] .tool-btn.pri,:root[data-theme="dark"] .tab.active{color:#0b1414}
  .ro{margin:12px 0 0;padding:8px 11px;border-left:4px solid var(--teal);background:var(--soft);border-radius:9px;font-size:12.5px}
  .guardian-scorecard,.scorecard{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:9px;margin:12px 0}
  @media(max-width:640px){.guardian-scorecard,.scorecard{grid-template-columns:repeat(2,minmax(0,1fr))}.wrap{padding:13px;border-radius:16px}}
  .guardian-scorecard-item,.sc-card{background:var(--paper);border:1px solid var(--line);border-radius:14px;padding:11px 12px;transition:transform .15s}
  .guardian-scorecard-item small,.sc-card small{display:block;font-size:11px;font-weight:700;color:var(--muted)}
  .guardian-scorecard-item strong,.sc-card strong{display:block;margin-top:3px;font-size:20px;color:var(--teal)}
  .guardian-scorecard-item span,.sc-card span{display:block;font-size:11.5px;color:var(--muted)}
  .tabs{display:flex;gap:6px;overflow-x:auto;padding:4px 0 6px;margin:14px 0 10px;scrollbar-width:thin}
  .tab{flex:0 0 auto;border:1px solid var(--line);background:var(--paper);color:var(--ink);border-radius:999px;padding:8px 14px;font-size:13px;font-weight:700;cursor:pointer;font-family:inherit}
  .tab.active{background:var(--teal);color:#fff;border-color:var(--teal);box-shadow:0 4px 12px rgba(15,91,90,.22)}
  .box,.guardian-sheet-card,.guardian-donut-card,.guardian-subject{border:1px solid var(--line);border-radius:14px;padding:13px;margin:10px 0;background:var(--paper)}
  .guardian-table-scroll,.scroll{overflow-x:auto;border:1px solid var(--line);border-radius:12px;background:var(--card)}
  table{width:100%;border-collapse:collapse;font-size:13px}.guardian-week-table{min-width:580px}
  th,td{padding:8px 9px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top} th{color:var(--teal);background:var(--paper)}
  .guardian-week-cards{display:none;gap:10px}
  .guardian-wcard-day{border:1px solid var(--line);border-radius:14px;background:var(--card);overflow:hidden}
  .guardian-wcard-day>header{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:9px 12px;background:var(--soft);border-bottom:1px solid var(--line);font-size:13px}
  .guardian-wcard-day>header strong{color:var(--teal);font-size:14px} .guardian-wcard-day>header span{color:var(--muted);font-size:12px}
  .guardian-wcard-body{padding:10px;display:grid;gap:9px}
  .guardian-wcard-item{background:var(--paper);border:1px solid var(--line);border-radius:11px;padding:10px;display:grid;gap:7px}
  .guardian-wcard-subj{display:flex;justify-content:space-between;gap:8px;font-size:14px}
  .guardian-wcard-subj span{font-size:12px;color:var(--muted);font-weight:700}
  .guardian-wcard-topic{font-size:13.5px;font-weight:600}
  .guardian-wcard-note{margin:5px 0 0;padding:6px 8px;border-radius:8px;background:var(--soft);font-size:12px;font-weight:600;color:var(--ink)}
  .guardian-wcard-metrics{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}
  .guardian-wcard-metric{display:grid;gap:3px;text-align:center}
  .guardian-wcard-metric small{font-size:10.5px;color:var(--muted);font-weight:700}
  @media(max-width:680px){.guardian-week-cards{display:grid}.guardian-week-cards+.guardian-table-scroll{display:none}}
  .guardian-score,.sc-pill{display:inline-block;padding:3px 7px;border-radius:7px;font-size:11px;font-weight:700;text-align:center}
  .tone-red{background:#fbe0dc;color:#a1322d} .tone-amber{background:#fff0cf;color:#946615} .tone-green{background:#e5f4e7;color:#25734a} .tone-muted{background:var(--soft);color:var(--muted)}
  .guardian-subtopic-chips,.pill-wrap{display:flex;flex-wrap:wrap;gap:4px;margin-top:4px}
  .guardian-subtopic-chips span,.pill{display:inline-block;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;background:var(--soft);color:var(--teal);margin:2px 0}
  .bar{height:9px;background:var(--line);border-radius:999px;overflow:hidden;margin-top:6px} .bar i{display:block;height:100%;background:var(--teal)}
  .donut-grid,.guardian-subject-donuts{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px}
  .donut-card,.guardian-donut-card{display:flex;align-items:center;gap:12px;padding:12px;border:1px solid var(--line);border-radius:14px;background:var(--paper)}
  .donut,.guardian-donut{position:relative;width:76px;height:76px;flex:0 0 76px;border-radius:50%;display:grid;place-items:center;background:conic-gradient(var(--chart-color,var(--teal)) 0deg var(--completion,0deg),var(--line) var(--completion,0deg) 360deg)}
  .donut::after,.guardian-donut::after{content:"";position:absolute;inset:10px;border-radius:50%;background:var(--paper)}
  .donut strong,.guardian-donut strong{position:relative;z-index:1;font-size:14px;color:var(--ink)}
  .boxes-row{display:flex;flex-wrap:wrap;gap:5px;margin-top:6px}
  .boxes-row i{width:26px;height:26px;border-radius:6px;border:1px solid var(--line);display:grid;place-items:center;font-style:normal;font-size:11.5px;color:var(--muted)}
  .boxes-row i.done{background:#e6f5e7;border-color:#74b97c;color:#14683b;font-weight:800}
  .alert{border:1px solid #e8aaaa;border-left:5px solid #bd3d3d;background:#fff5f4;color:#5b1f1e;border-radius:12px;padding:11px 12px;margin:8px 0}
  .alert .muted{color:inherit;opacity:.85}
  :root[data-theme="dark"] .alert:not(.is-note){background:#2c1618;border-color:#743436;border-left-color:#e4716c;color:#ffe0dc}
  .alert.is-note{border-color:#9bd2c8;border-left-color:var(--teal);background:var(--soft);color:var(--ink)}
  .sec-title{margin:12px 0 8px;font-size:16px;color:var(--teal)}
  select{border:1px solid var(--line);border-radius:9px;padding:7px 10px;background:var(--card);color:var(--ink);font:inherit}
  .guardian-exam-bar-row{display:grid;grid-template-columns:110px 1fr 44px;gap:8px;align-items:center;font-size:12.5px;margin:4px 0}
  .guardian-exam-bar-row>div{height:8px;background:var(--line);border-radius:999px;overflow:hidden}
  .guardian-exam-bar-row i{display:block;height:100%}
  .guardian-track-badge{display:inline-block;padding:1px 6px;border-radius:6px;font-size:10.5px;font-weight:800;background:var(--soft);color:var(--teal)}
  .guardian-track-badge.pattern{background:#fff0cf;color:#946615}
  @media print{:root{--bg:#fff;--card:#fff;--paper:#fff;--ink:#123331;--muted:#526966;--teal:#0f5b5a;--soft:#e4f3ef;--line:#ded6c8}body{background:#fff;padding:0;color:#123331}.wrap{box-shadow:none;border:0;max-width:100%}.hero-tools,.tabs,.ctrl-row{display:none!important}.guardian-week-cards{display:none!important}.guardian-table-scroll{display:block!important}}
</style>
</head>
<body>
<main class="wrap" id="app">${staticFallback}</main>`;
  if (!includeScript) return `${headAndBody}\n</body>\n</html>`;
  return `${headAndBody}
<script type="application/json" id="spt-snapshot-json">${safeData}</script>
<script>
const SNAP = JSON.parse(document.getElementById('spt-snapshot-json')?.textContent || '{}');
const CONCERN_LABELS = ${safeJson(CONCERN_MAP)};
const BUILTIN_EN = ${safeJson(BUILTIN_EN)};
let lang = document.documentElement?.getAttribute('lang') === 'en' ? 'en' : 'bn';
let darkMode = false;
let tab = 'weekly';
let monthId = SNAP.workspace?.activeMonthId || SNAP.workspace?.months?.[0]?.id || '';
let weekKey = '';
const esc = v => String(v ?? '').replace(/[&<>'"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]));
const L = (bn, en) => lang === 'en' ? en : bn;
const disp = v => { const s = String(v ?? ''); return lang === 'en' ? (BUILTIN_EN[s] || s) : ({science:'বিজ্ঞান',humanities:'মানবিক',business:'ব্যবসায় শিক্ষা'}[s] || s); };
const tagTxt = id => (CONCERN_LABELS[id]?.[lang === 'en' ? 1 : 0]) || id;
const BN_M = ['জানুয়ারি','ফেব্রুয়ারি','মার্চ','এপ্রিল','মে','জুন','জুলাই','আগস্ট','সেপ্টেম্বর','অক্টোবর','নভেম্বর','ডিসেম্বর'];
const EN_M = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const BN_MS = ['জানু','ফেব্রু','মার্চ','এপ্রিল','মে','জুন','জুলাই','আগস্ট','সেপ্টে','অক্টো','নভে','ডিসে'];
const EN_MS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const toBn = s => String(s ?? '').replace(/\\d/g, d => '০১২৩৪৫৬৭৮৯'[d] || d);
const parseIso = s => { const m = String(s || '').match(/^(\\d{4})-(\\d{2})-(\\d{2})$/); return m ? new Date(+m[1], +m[2]-1, +m[3], 12) : null; };
const addIso = (s, n) => { const d = parseIso(s); if (!d) return null; d.setDate(d.getDate() + n); return d; };
const fmtShortDate = d => d ? (lang === 'en' ? EN_MS[d.getMonth()] + ' ' + d.getDate() : toBn(d.getDate()) + ' ' + BN_MS[d.getMonth()]) : '';
const fmtMonth = m => {
  if (m && Number.isInteger(m.monthIndex)) {
    const nm = (lang === 'en' ? EN_M : BN_M)[m.monthIndex] || m.name;
    return Number.isInteger(m.year) ? nm + ' ' + (lang === 'en' ? m.year : toBn(m.year)) : nm;
  }
  return disp(m?.name || '');
};
const fmtWeekRng = (m, idx) => {
  const ws = Array.isArray(m?.weekStarts) ? m.weekStarts[idx] : null;
  if (!ws) return '';
  const a = parseIso(ws), b = addIso(ws, 6);
  return (a && b) ? ' (' + fmtShortDate(a) + '–' + fmtShortDate(b) + ')' : '';
};
const scoreTone = v => (v === null || v === undefined || v === '') ? 'muted' : (Number(v) <= 1 ? 'red' : Number(v) <= 3 ? 'amber' : 'green');
const scoreWord = v => {
  if (v === null || v === undefined || v === '') return '—';
  const n = Number(v);
  const w = lang === 'en' ? (n <= 1 ? 'Needs care' : n <= 3 ? 'Fair' : 'Good') : (n <= 1 ? 'মনোযোগ দরকার' : n <= 3 ? 'মোটামুটি' : 'ভালো');
  return (lang === 'en' ? n : toBn(n)) + '/' + (lang === 'en' ? '5' : '৫') + ' · ' + w;
};
const tCount = t => {
  const walk = n => (n.children || []).reduce((a, c) => { const x = walk(c); return { done: a.done + x.done, total: a.total + x.total }; }, { done: (n.boxes || []).filter(b => b.done).length + (n.done ? 1 : 0), total: (n.boxes || []).length + 1 });
  const sub = (t.subtopics || []).reduce((a, c) => { const x = walk(c); return { done: a.done + x.done, total: a.total + x.total }; }, { done: 0, total: 0 });
  return { done: sub.done + (t.boxes || []).filter(b => b.done).length + (t.done ? 1 : 0), total: sub.total + (t.boxes || []).length + 1 };
};
function calcScorecard() {
  let bD = 0, bT = 0, pD = 0, pT = 0;
  (SNAP.workspace?.checklist || []).forEach(s => (s.topics || []).forEach(t => {
    const c = tCount(t);
    if (t.track === 'pattern') { pD += c.done; pT += c.total; } else { bD += c.done; bT += c.total; }
  }));
  const allD = bD + pD, allT = bT + pT;
  const ov = allT ? Math.round((allD / allT) * 100) : 0;
  const exScores = (SNAP.workspace?.exams || []).map(ex => {
    const subs = ex.subjects || [];
    const obt = subs.reduce((a, s) => a + (Number(s.obtained) || 0), 0);
    const ful = subs.reduce((a, s) => a + (Number(s.full) || 0), 0);
    return ful > 0 ? Math.round((obt / ful) * 100) : null;
  }).filter(v => v !== null);
  const exAvg = exScores.length ? Math.round(exScores.reduce((a, b) => a + b, 0) / exScores.length) : null;
  return { ov, allD, allT, bD, bT, pD, pT, exAvg, exCount: exScores.length, alerts: (SNAP.updates || []).length };
}
function render() {
  document.documentElement.toggleAttribute('data-theme', darkMode);
  if (darkMode) document.documentElement.setAttribute('data-theme', 'dark');
  else document.documentElement.removeAttribute('data-theme');
  const months = SNAP.workspace?.months || [];
  const month = months.find(m => m.id === monthId) || months[0];
  const weeksMap = SNAP.workspace?.weeks || {};
  if (month && (!weekKey || !(month.weeks || []).includes(weekKey))) {
    weekKey = [...(month.weeks || [])].reverse().find(wk => (weeksMap[wk] || []).length > 0) || month.weeks?.[0] || '';
  }
  const st = SNAP.student || {};
  const sc = calcScorecard();
  const splitStr = (sc.bT || sc.pT) ? (sc.bT ? Math.round((sc.bD / sc.bT) * 100) : 0) + '% / ' + (sc.pT ? Math.round((sc.pD / sc.pT) * 100) : 0) + '%' : '—';
  const scorecardHtml = '<section class="scorecard">' +
    '<div class="sc-card"><small>' + L('সামগ্রিক অগ্রগতি', 'Overall progress') + '</small><strong>' + sc.ov + '%</strong><span>' + sc.allD + '/' + sc.allT + ' ' + L('ধাপ', 'steps') + '</span></div>' +
    '<div class="sc-card"><small>' + L('বই বনাম প্যাটার্ন', 'Book vs Pattern') + '</small><strong>' + splitStr + '</strong><span>' + L('বই ', 'Book ') + sc.bD + '/' + sc.bT + ' · ' + L('ধরন ', 'Pattern ') + sc.pD + '/' + sc.pT + '</span></div>' +
    '<div class="sc-card"><small>' + L('গড় পরীক্ষা', 'Exam average') + '</small><strong>' + (sc.exAvg !== null ? sc.exAvg + '%' : '—') + '</strong><span>' + (sc.exCount ? sc.exCount + L(' টি পরীক্ষা', ' exams') : L('পরীক্ষা নেই', 'No exams')) + '</span></div>' +
    '<div class="sc-card"><small>' + L('সতর্কবার্তা', 'Alerts') + '</small><strong>' + sc.alerts + '</strong><span>' + (sc.alerts ? L('নজর দেওয়া প্রয়োজন', 'Attention needed') : L('সব স্বাভাবিক', 'All clear')) + '</span></div>' +
  '</section>';
  const alerts = (SNAP.updates || []).map(u => {
    const isNote = u.kind === 'note' || !(u.tags || []).length;
    const dStr = u.dateIso ? ' · ' + fmtShortDate(parseIso(u.dateIso)) : '';
    return '<div class="alert ' + (isNote ? 'is-note' : '') + '"><strong>' + esc(disp(u.day)) + dStr + ' · ' + esc(disp(u.subject)) + '</strong><div class="pill-wrap">' + (u.tags || []).map(x => '<span class="pill">' + esc(tagTxt(x)) + '</span>').join('') + '</div>' + (u.note ? '<p class="muted" style="margin-top:5px">' + esc(u.note) + '</p>' : '') + '</div>';
  }).join('');
  let body = '';
  const elab = SNAP.grading?.evalLabels || {};
  const acLbl = (lang === 'en' ? elab.academic?.en : elab.academic?.bn) || L('পাঠ', 'Acad');
  const hwLbl = (lang === 'en' ? elab.homework?.en : elab.homework?.bn) || L('H.W', 'H.W');
  const atLbl = (lang === 'en' ? elab.attention?.en : elab.attention?.bn) || L('মনোযোগ', 'Attn');
  if (tab === 'weekly') {
    const entries = SNAP.workspace?.weeks?.[weekKey] || [];
    const wIdx = Math.max(0, (month?.weeks || []).indexOf(weekKey));
    const daysOrder = ['শনিবার','রবিবার','সোমবার','মঙ্গলবার','বুধবার','বৃহস্পতিবার','শুক্রবার'];
    const dayBuckets = new Map(daysOrder.map(d => [d, []]));
    entries.forEach(e => { if (!dayBuckets.has(e.day || '')) dayBuckets.set(e.day || '', []); dayBuckets.get(e.day || '').push(e); });
    const activeGroups = [...dayBuckets.entries()].filter(([, g]) => g.length);
    const rowsHtml = activeGroups.map(([dName, group]) => {
      const dIso = Array.isArray(month?.weekStarts) && month.weekStarts[wIdx] ? addIso(month.weekStarts[wIdx], daysOrder.indexOf(dName)) : null;
      const dShort = daysOrder.indexOf(dName) >= 0 ? fmtShortDate(dIso) : '';
      return group.map((e, idx) => '<tr>' + (idx === 0 ? '<td rowspan="' + group.length + '" style="vertical-align:middle;font-weight:700">' + esc(disp(e.day)) + (dShort ? '<br><small>' + esc(dShort) + '</small>' : '') + '</td>' : '') + '<td>' + esc(disp(e.subject)) + '</td><td>' + (e.track === 'pattern' ? '<span class="guardian-track-badge pattern">🎯</span> ' : '') + esc(e.topic || '—') + (e.subtopics || []).map(s => ' <span class="pill">' + esc(s) + '</span>').join('') + '</td><td><span class="sc-pill tone-' + scoreTone(e.academic) + '">' + esc(scoreWord(e.academic)) + '</span> <span class="sc-pill tone-' + scoreTone(e.homework) + '">' + esc(scoreWord(e.homework)) + '</span> <span class="sc-pill tone-' + scoreTone(e.attention) + '">' + esc(scoreWord(e.attention)) + '</span></td></tr>').join('');
    }).join('');
    const wCardsHtml = activeGroups.map(([dName, group]) => {
      const dIso = Array.isArray(month?.weekStarts) && month.weekStarts[wIdx] ? addIso(month.weekStarts[wIdx], daysOrder.indexOf(dName)) : null;
      const dShort = daysOrder.indexOf(dName) >= 0 ? fmtShortDate(dIso) : '';
      const subCards = group.map(e => {
        const chips = (e.subtopics || []).length ? '<div class="pill-wrap">' + e.subtopics.map(s => '<span class="pill">' + esc(s) + '</span>').join('') + '</div>' : '';
        const noteP = (e.notifyGuardian && e.comment) ? '<p class="guardian-wcard-note">💬 ' + esc(e.comment) + '</p>' : '';
        return '<div class="guardian-wcard-item"><div class="guardian-wcard-subj"><strong>' + esc(disp(e.subject)) + '</strong>' + (e.time ? '<span>' + esc(e.time) + '</span>' : '') + '</div><div class="guardian-wcard-topic">' + (e.track === 'pattern' ? '<span class="guardian-track-badge pattern">🎯</span> ' : '') + esc(e.topic || '—') + chips + noteP + '</div><div class="guardian-wcard-metrics">' +
          '<div class="guardian-wcard-metric"><small>' + esc(acLbl) + '</small><span class="sc-pill tone-' + scoreTone(e.academic) + '">' + esc(scoreWord(e.academic)) + '</span></div>' +
          '<div class="guardian-wcard-metric"><small>' + esc(hwLbl) + '</small><span class="sc-pill tone-' + scoreTone(e.homework) + '">' + esc(scoreWord(e.homework)) + '</span></div>' +
          '<div class="guardian-wcard-metric"><small>' + esc(atLbl) + '</small><span class="sc-pill tone-' + scoreTone(e.attention) + '">' + esc(scoreWord(e.attention)) + '</span></div></div></div>';
      }).join('');
      return '<article class="guardian-wcard-day"><header><strong>' + esc(disp(dName)) + '</strong><span>' + esc(dShort) + '</span></header><div class="guardian-wcard-body">' + subCards + '</div></article>';
    }).join('');
    body = '<div class="ctrl-row" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">' +
      '<select id="mSel">' + months.map(m => '<option value="' + esc(m.id) + '" ' + (m.id === month?.id ? 'selected' : '') + '>' + esc(fmtMonth(m)) + '</option>').join('') + '</select>' +
      '<select id="wSel">' + (month?.weeks || []).map((w, i) => '<option value="' + esc(w) + '" ' + (w === weekKey ? 'selected' : '') + '>' + L('সপ্তাহ ', 'Week ') + (lang === 'en' ? (i + 1) : toBn(i + 1)) + esc(fmtWeekRng(month, i)) + '</option>').join('') + '</select></div>' +
      '<div class="guardian-week-cards">' + (wCardsHtml || '<p class="muted">' + L('কোনো তথ্য নেই', 'No entries') + '</p>') + '</div>' +
      '<div class="guardian-table-scroll"><table class="guardian-week-table"><thead><tr><th>' + L('দিন', 'Day') + '</th><th>' + L('বিষয়', 'Subject') + '</th><th>' + L('পাঠ ও ধরন', 'Topic & Tags') + '</th><th>' + L('মূল্যায়ন', 'Scores') + ' (' + esc(acLbl + '/' + hwLbl + '/' + atLbl) + ')</th></tr></thead><tbody>' +
      (rowsHtml || '<tr><td colspan="4">' + L('কোনো তথ্য নেই', 'No entries') + '</td></tr>') +
      '</tbody></table></div>';
  } else if (tab === 'routine') {
    const r = (SNAP.workspace?.routines || []).find(x => x.id === SNAP.workspace?.activeRoutineId) || (SNAP.workspace?.routines || [])[0];
    body = r ? '<h3>' + esc(r.name) + '</h3>' + Object.entries(r.days || {}).map(([d, s]) => '<div class="box"><strong>' + esc(disp(d)) + '</strong>: ' + esc((s || []).map(disp).join(' · ') || '—') + '</div>').join('') : '<p class="muted">—</p>';
  } else if (tab === 'progress' || tab === 'checklist') {
    if (tab === 'progress') {
      body = '<div class="donut-grid">' + ((SNAP.workspace?.checklist || []).map(s => {
        const stats = (s.topics || []).reduce((a, t) => { const c = tCount(t); return { done: a.done + c.done, total: a.total + c.total }; }, { done: 0, total: 0 });
        const pct = stats.total ? Math.round((stats.done / stats.total) * 100) : 0;
        const cCol = pct <= 33 ? '#c94a43' : pct <= 66 ? '#d59a28' : '#328b5a';
        return '<article class="donut-card"><div class="donut" style="--completion:' + (pct * 3.6) + 'deg;--chart-color:' + cCol + '"><strong>' + pct + '%</strong></div><div><strong>' + esc(disp(s.name)) + '</strong><p class="muted">' + stats.done + '/' + stats.total + ' ' + L('ধাপ সম্পন্ন', 'steps done') + '</p></div></article>';
      }).join('') || '<p class="muted">' + L('কোনো ডেটা নেই।', 'No data yet.') + '</p>') + '</div>';
    } else {
      body = (SNAP.workspace?.checklist || []).map(s => {
        const stats = (s.topics || []).reduce((a, t) => { const c = tCount(t); return { done: a.done + c.done, total: a.total + c.total }; }, { done: 0, total: 0 });
        const pct = stats.total ? Math.round((stats.done / stats.total) * 100) : 0;
        return '<details class="box" open><summary style="cursor:pointer;font-weight:800">' + esc(disp(s.name)) + ' (' + stats.done + '/' + stats.total + ' · ' + pct + '%)</summary><div class="bar"><i style="width:' + pct + '%"></i></div>' +
          (s.topics || []).map(tp => {
            const bx = (tp.boxes || []).length ? '<div class="boxes-row">' + tp.boxes.map((b, bi) => '<i class="' + (b.done ? 'done' : '') + '">' + (b.done ? '✓' : (bi + 1)) + '</i>').join('') + '</div>' : '';
            return '<div style="margin-top:8px;padding-top:6px;border-top:1px dashed var(--line);font-size:13px"><strong>' + (tp.done ? '✓ ' : '• ') + esc(tp.name) + '</strong>' + bx + '</div>';
          }).join('') + '</details>';
      }).join('') || '<p class="muted">' + L('কোনো ডেটা নেই।', 'No data yet.') + '</p>';
    }
  } else if (tab === 'exams') {
    const gr = SNAP.grading || {};
    const passMin = Number(gr.passMarkPct) || 33;
    const midMin = Number(gr.midMin) || 60;
    const highMin = Number(gr.highMin) || 80;
    const bl = gr.bandLabels || {};
    const verdict = p => p >= highMin ? (lang === 'en' ? (bl.highEn || 'Excellent') : (bl.highBn || 'অসাধারণ')) : p >= midMin ? (lang === 'en' ? (bl.midEn || 'Good') : (bl.midBn || 'ভালো')) : p >= passMin ? (lang === 'en' ? (bl.passEn || 'Pass') : (bl.passBn || 'উত্তীর্ণ')) : (lang === 'en' ? (bl.failEn || 'Needs Work') : (bl.failBn || 'আরও অনুশীলন দরকার'));
    const bLnk = SNAP.batchLinks || {};
    const bAtt = bLnk.attendanceSummary || {};
    const bExams = Array.isArray(bLnk.exams) ? bLnk.exams : [];
    const batchPart = (bAtt.total || bExams.length)
      ? '<div class="box"><strong>🏫 ' + L('যুক্ত ব্যাচের উপস্থিতি ও ক্লাস টেস্ট (CT)', 'Linked Batch Attendance & CT') + '</strong>' +
        (bAtt.total ? '<p class="muted" style="margin:4px 0 8px">' + L('উপস্থিতি: ', 'Attendance: ') + '<strong>' + bAtt.percent + '%</strong> (' + bAtt.present + '/' + bAtt.total + ')</p>' : '') +
        (bExams.map(bx => '<div style="margin-top:5px;font-size:13px"><b>' + esc(bx.batchName) + ' · ' + esc(bx.title) + '</b> (' + esc(disp(bx.subject)) + '): ' + (bx.absent ? L('অনুপস্থিত', 'Absent') : (esc(bx.obtained) + '/' + esc(bx.fullMarks) + ' · ' + esc(bx.pct) + '%' + (bx.rank ? ' · #' + esc(bx.rank) : ''))) + '</div>').join('') || '') +
        '</div>'
      : '';
    body = ((SNAP.workspace?.exams || []).map(ex => {
      const obt = (ex.subjects || []).reduce((a, s) => a + (Number(s.obtained) || 0), 0);
      const ful = (ex.subjects || []).reduce((a, s) => a + (Number(s.full) || 0), 0);
      const pct = ful ? Math.round((obt / ful) * 100) : 0;
      const vTxt = ful ? ' · ' + esc(verdict(pct)) : '';
      return '<div class="box"><strong>' + esc(ex.title) + ' (' + esc(ex.date || '') + ') — ' + obt + '/' + (ful || '—') + ' (' + pct + '%' + vTxt + ')</strong><div class="bar"><i style="width:' + pct + '%"></i></div>' +
        (ex.subjects || []).map(s => '<div style="margin-top:4px;font-size:13px">' + esc(disp(s.name)) + ': ' + esc(s.obtained || '—') + '/' + esc(s.full || '—') + '</div>').join('') + '</div>';
    }).join('') + batchPart) || '<p class="muted">' + L('কোনো পরীক্ষা নেই।', 'No exams yet.') + '</p>';
  }
  const pf = SNAP.profile || {};
  const brandLine = [pf.coachingName || pf.name, pf.phone, pf.address].filter(Boolean).map(esc).join(' · ');
  const appEl = document.getElementById('app');
  const stMeta = [st.school, st.grade ? L('শ্রেণি ', 'Class ') + (lang === 'en' ? st.grade : toBn(st.grade)) : '', st.group ? disp(st.group) : ''].filter(Boolean).join(' · ');
  appEl.innerHTML =
    '<header class="hero-card"><div class="hero-top"><div class="hero-id"><div class="mono">' + esc((st.name || 'S').trim().slice(0, 2)) + '</div><div><p class="kicker">' + L('অফলাইন অভিভাবক রিপোর্ট (শুধু দেখার জন্য)', 'Offline Guardian Report (View Only)') + '</p><h1>' + esc(st.name || '—') + '</h1>' + (brandLine ? '<p class="brand-chip">🏫 ' + brandLine + '</p>' : '') + '<p class="muted">' + esc(stMeta) + '</p></div></div><div class="hero-tools"><button class="tool-btn" id="themeBtn">' + (darkMode ? '☀️' : '🌙') + '</button><button class="tool-btn" id="langBtn">' + (lang === 'bn' ? 'EN' : 'বাংলা') + '</button><button class="tool-btn pri" id="printBtn">🖨️ PDF</button></div></div>' +
    '<div class="ro">' + L('এই কপিতে কোনো শিক্ষক নোট বা সম্পাদনা নিয়ন্ত্রণ নেই।', 'Read-only snapshot with no teacher notes or edit controls.') + '</div></header>' +
    scorecardHtml +
    (alerts ? '<h3 class="sec-title">🔔 ' + L('অভিভাবকের জন্য সতর্কতা', 'Guardian Alerts') + '</h3>' + alerts : '') +
    '<nav class="tabs">' + [['weekly', L('সাপ্তাহিক রিপোর্ট', 'Weekly')], ['routine', L('রুটিন', 'Routine')], ['checklist', L('চেকলিস্ট', 'Checklist')], ['progress', L('অগ্রগতি', 'Progress')], ['exams', L('পরীক্ষা', 'Exams')]].map(([id, lb]) => '<button class="tab ' + (tab === id ? 'active' : '') + '" data-tab="' + id + '">' + lb + '</button>').join('') + '</nav>' + body +
    (brandLine ? '<p class="muted" style="margin-top:16px;padding-top:10px;border-top:1px solid var(--line);font-size:12px">' + brandLine + '</p>' : '');
  appEl.querySelector('#themeBtn').onclick = () => { darkMode = !darkMode; render(); };
  appEl.querySelector('#langBtn').onclick = () => { lang = (lang === 'bn' ? 'en' : 'bn'); render(); };
  appEl.querySelector('#printBtn').onclick = () => window.print();
  appEl.querySelectorAll('[data-tab]').forEach(b => { b.onclick = () => { tab = b.dataset.tab; render(); }; });
  const mSel = appEl.querySelector('#mSel'); if (mSel) mSel.onchange = () => { monthId = mSel.value; weekKey = ''; render(); };
  const wSel = appEl.querySelector('#wSel'); if (wSel) wSel.onchange = () => { weekKey = wSel.value; render(); };
}
render();
</script>
</body>
</html>`;
}

function mountOfflinePreviewInteractive(frame, snap, initialLang = 'bn') {
  const doc = frame.contentDocument;
  const appEl = doc?.getElementById('app');
  if (!doc || !appEl) return;
  let lang = initialLang === 'en' ? 'en' : 'bn';
  let darkMode = false;
  let tab = 'weekly';
  const months = snap.workspace?.months || [];
  let monthId = snap.workspace?.activeMonthId || months[months.length - 1]?.id || '';
  let weekKey = '';
  const pickWeek = m => [...(m?.weeks || [])].reverse().find(wk => (snap.workspace?.weeks?.[wk] || []).length > 0) || m?.weeks?.[0] || '';
  const toLocaleNum = v => lang === 'en' ? String(v ?? '') : String(v ?? '').replace(/\d/g, d => '০১২৩৪৫৬৭৮৯'[d] || d);
  const draw = () => {
    doc.documentElement.setAttribute('lang', lang);
    if (darkMode) doc.documentElement.setAttribute('data-theme', 'dark');
    else doc.documentElement.removeAttribute('data-theme');
    const m = months.find(x => x.id === monthId) || months[0];
    if (m && (!weekKey || !(m.weeks || []).includes(weekKey))) weekKey = pickWeek(m);
    const L = (bn, en) => (lang === 'en' ? en : bn);
    const st = snap.student || {};
    const pf = snap.profile || {};
    const brandLine = [pf.coachingName || pf.name, pf.phone, pf.address].filter(Boolean).map(guardianSafe).join(' · ');
    const stMeta = [st.school, st.grade ? `${L('শ্রেণি ', 'Class ')}${toLocaleNum(st.grade)}` : '', st.group ? displayBuiltIn(st.group, lang) : ''].filter(Boolean).join(' · ');
    const noDataLabel = L('কোনো তথ্য নেই।', 'No entries yet.');
    const alertsHtml = (snap.updates || []).map(u => {
      const isNote = u.kind === 'note' || !(u.tags || []).length;
      const dIso = u.dateIso ? formatShortDayDate(u.dateIso, lang) : '';
      const chips = concernLabels(u.tags || [], lang).map(lbl => `<span class="pill">${guardianSafe(lbl)}</span>`).join('');
      return `<div class="alert ${isNote ? 'is-note' : ''}"><strong>${guardianSafe(displayBuiltIn(u.day, lang))}${dIso ? ` · ${guardianSafe(dIso)}` : ''} · ${guardianSafe(displayBuiltIn(u.subject, lang))}</strong><div class="pill-wrap">${chips}</div>${u.note ? `<p class="muted" style="margin-top:5px">${guardianSafe(u.note)}</p>` : ''}</div>`;
    }).join('');
    let body = '';
    if (tab === 'weekly') {
      const monthOpts = months.map(x => `<option value="${guardianSafe(x.id)}" ${x.id === m?.id ? 'selected' : ''}>${guardianSafe(formatMonthName(x, lang))}</option>`).join('');
      const starts = resolveMonthWeekStarts(m);
      const weekOpts = (m?.weeks || []).map((w, i) => {
        const rng = starts?.[i] ? ` (${formatWeekDateRange(starts[i], lang)})` : '';
        return `<option value="${guardianSafe(w)}" ${w === weekKey ? 'selected' : ''}>${L('সপ্তাহ ', 'Week ')}${toLocaleNum(i + 1)}${guardianSafe(rng)}</option>`;
      }).join('');
      body = `<div class="ctrl-row" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px"><select id="mSel">${monthOpts}</select><select id="wSel">${weekOpts}</select></div>${renderWeeklyHtml(snap, m?.id, weekKey, lang, L('সপ্তাহ', 'Week'), noDataLabel)}`;
    } else if (tab === 'routine') {
      const r = (snap.workspace?.routines || []).find(x => x.id === snap.workspace?.activeRoutineId) || (snap.workspace?.routines || [])[0];
      body = r ? `<h3>${guardianSafe(r.name)}</h3>${Object.entries(r.days || {}).map(([d, s]) => `<div class="box"><strong>${guardianSafe(displayBuiltIn(d, lang))}</strong>: ${guardianSafe((s || []).map(x => displayBuiltIn(x, lang)).join(' · ') || '—')}</div>`).join('')}` : `<p class="muted">${guardianSafe(noDataLabel)}</p>`;
    } else if (tab === 'checklist') {
      body = renderChecklistHtml(snap, lang, noDataLabel);
    } else if (tab === 'progress') {
      body = renderProgressHtml(snap, lang, noDataLabel);
    } else if (tab === 'exams') {
      body = renderExamsHtml(snap, lang, noDataLabel);
    }
    const navHtml = [['weekly', L('সাপ্তাহিক রিপোর্ট', 'Weekly')], ['routine', L('রুটিন', 'Routine')], ['checklist', L('চেকলিস্ট', 'Checklist')], ['progress', L('অগ্রগতি', 'Progress')], ['exams', L('পরীক্ষা', 'Exams')]].map(([id, lb]) => `<button class="tab ${tab === id ? 'active' : ''}" data-tab="${id}">${lb}</button>`).join('');
    appEl.innerHTML = `<header class="hero-card"><div class="hero-top"><div class="hero-id"><div class="mono">${guardianSafe((st.name || 'S').trim().slice(0, 2))}</div><div><p class="kicker">${L('অফলাইন অভিভাবক রিপোর্ট (শুধু দেখার জন্য)', 'Offline Guardian Report (View Only)')}</p><h1>${guardianSafe(st.name || '—')}</h1>${brandLine ? `<p class="brand-chip">🏫 ${brandLine}</p>` : ''}<p class="muted">${guardianSafe(stMeta)}</p></div></div><div class="hero-tools"><button class="tool-btn" id="themeBtn">${darkMode ? '☀️' : '🌙'}</button><button class="tool-btn" id="langBtn">${lang === 'bn' ? 'EN' : 'বাংলা'}</button><button class="tool-btn pri" id="printBtn">🖨️ PDF</button></div></div><div class="ro">${L('এই কপিতে কোনো শিক্ষক নোট বা সম্পাদনা নিয়ন্ত্রণ নেই।', 'Read-only snapshot with no teacher notes or edit controls.')}</div></header>${renderScorecardHtml(snap, lang)}${alertsHtml ? `<h3 class="sec-title">🔔 ${L('অভিভাবকের জন্য সতর্কতা', 'Guardian Alerts')}</h3>${alertsHtml}` : ''}<nav class="tabs">${navHtml}</nav>${body}${brandLine ? `<p class="muted" style="margin-top:16px;padding-top:10px;border-top:1px solid var(--line);font-size:12px">${brandLine}</p>` : ''}`;
    appEl.querySelector('#themeBtn')?.addEventListener('click', () => { darkMode = !darkMode; draw(); });
    appEl.querySelector('#langBtn')?.addEventListener('click', () => { lang = lang === 'bn' ? 'en' : 'bn'; draw(); });
    appEl.querySelector('#printBtn')?.addEventListener('click', () => frame.contentWindow?.print());
    appEl.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => { tab = b.dataset.tab; draw(); }));
    appEl.querySelector('#mSel')?.addEventListener('change', e => { monthId = e.target.value; weekKey = ''; draw(); });
    appEl.querySelector('#wSel')?.addEventListener('change', e => { weekKey = e.target.value; draw(); });
  };
  draw();
}

export function downloadOfflineGuardianHtml(studentId, lang = 'bn') {
  const snap = buildGuardianSnapshot(studentId);
  if (!snap) return false;
  const html = generateOfflineGuardianHtml(snap, lang);
  saveExportFile(`guardian-report-${studentId}-${new Date().toISOString().slice(0, 10)}.html`, html, 'text/html;charset=utf-8');
  return true;
}

export function openOfflineGuardianPreview(studentId, lang = 'bn', backUrl = '') {
  const snap = buildGuardianSnapshot(studentId);
  if (!snap) return false;
  document.querySelector('[data-spt-offline-guardian-preview]')?.remove();
  const wrap = document.createElement('section');
  wrap.dataset.sptOfflineGuardianPreview = '1';
  wrap.style.cssText = 'position:fixed;inset:0;z-index:1300;background:#f7f3ea;display:flex;flex-direction:column;';

  const bar = document.createElement('div');
  bar.className = 'guardian-preview-ribbon';
  bar.style.cssText = 'margin:0;border-radius:0;border-left:0;border-right:0;';
  const title = document.createElement('span');
  title.textContent = lang === 'en'
    ? `🧪 Offline Guardian Preview (${snap.sourceVersion}) — exact parent view`
    : `🧪 অফলাইন অভিভাবক প্রিভিউ (${snap.sourceVersion}) — পিতামাতা ঠিক এটি দেখতে পাবেন`;
  const actions = document.createElement('div');
  actions.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;';
  const dlBtn = document.createElement('button');
  dlBtn.type = 'button'; dlBtn.className = 'mini-add'; dlBtn.textContent = lang === 'en' ? '📄 Download HTML' : '📄 HTML ডাউনলোড';
  dlBtn.onclick = () => downloadOfflineGuardianHtml(studentId, lang);
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button'; closeBtn.className = 'btn teal'; closeBtn.textContent = lang === 'en' ? '← Go Back' : '← ফিরে যান';
  closeBtn.onclick = () => {
    if (backUrl) {
      try {
        const u = new URL(backUrl, location.href);
        if (u.origin === location.origin) { location.href = u.href; return; }
      } catch { /* ignore invalid backUrl */ }
    }
    wrap.remove();
  };
  actions.append(dlBtn, closeBtn);
  bar.append(title, actions);

  const frame = document.createElement('iframe');
  frame.style.cssText = 'flex:1;width:100%;border:0;background:#f7f3ea;';
  frame.addEventListener('load', () => mountOfflinePreviewInteractive(frame, snap, lang));
  frame.srcdoc = generateOfflineGuardianHtml(snap, lang, undefined, { includeScript: false });
  wrap.append(bar, frame);
  document.body.appendChild(wrap);
  return true;
}
