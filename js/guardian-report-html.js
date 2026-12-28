/**
 * Shared Guardian Snapshot, Book/Pattern Progress Cards, Exam Bar Chart & Offline HTML Export
 * Used cleanly across:
 *   - scripts/online-firebase.js (Live Guardian Portal + Local Offline Preview)
 *   - scripts/dashboard-v5.js (Parents/Guardian Tab controls)
 *   - student-workspace-next/js/ui.js (Workspace header Offline HTML & Local Preview buttons)
 */

import { saveExportFile } from './platform-adapter.js';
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
  'সেপ্টেম্বর': 'September', 'অক্টোবর': 'October', 'নভেম্বর': 'November', 'ডিসেম্বর': 'December'
};

export const displayBuiltIn = (value, lang) => {
  if (value && typeof value === 'object') return formatMonthName(value, lang);
  const raw = String(value ?? '');
  if (lang === 'en') return BUILTIN_EN[raw] || formatMonthName(raw, 'en');
  return formatMonthName(raw, 'bn');
};

export const concernLabels = (tags, lang) => {
  const map = {
    'homework-not-done': ['হোমওয়ার্ক হয়নি', 'Homework not done'],
    'homework-partial': ['হোমওয়ার্ক আংশিক', 'Homework partly done'],
    'attention-none': ['মনোযোগ নেই', 'No attention'],
    'attention-partial': ['আংশিক মনোযোগ', 'Partial attention'],
    'progress-none': ['অগ্রগতি হয়নি', 'No progress'],
    'progress-partial': ['আংশিক অগ্রগতি', 'Partial progress']
  };
  return (tags || []).filter(tag => tag !== 'homework-not-assigned').map(tag => map[tag]?.[lang === 'en' ? 1 : 0] || tag);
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

export function renderExamsHtml(snapshot, lang, noDataLabel) {
  const exams = snapshot.workspace?.exams || [];
  if (!exams.length) return `<p class="guardian-empty">${guardianSafe(noDataLabel)}</p>`;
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
  }).join('');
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
      return `<tr>${dayCell}<td>${guardianSafe(displayBuiltIn(entry.subject, lang))}</td><td>${trk}${guardianSafe(entry.topic || '—')}${subs}</td><td><span class="guardian-score tone-${Number(entry.academic) <= 1 ? 'red' : Number(entry.academic) <= 3 ? 'amber' : 'green'}">${guardianSafe(scoreLabel(entry.academic, lang))}</span></td><td><span class="guardian-score tone-${Number(entry.homework) <= 1 ? 'red' : Number(entry.homework) <= 3 ? 'amber' : 'green'}">${guardianSafe(scoreLabel(entry.homework, lang))}</span></td><td><span class="guardian-score tone-${Number(entry.attention) <= 1 ? 'red' : Number(entry.attention) <= 3 ? 'amber' : 'green'}">${guardianSafe(scoreLabel(entry.attention, lang))}</span></td></tr>`;
    }).join('');
  }).join('');
  const gCfg = normalizeGradingConfig(snapshot.grading || loadGradingConfig());
  const acHead = guardianSafe(getEvalCriterionLabel('academic', lang, false, gCfg));
  const hwHead = guardianSafe(getEvalCriterionLabel('homework', lang, false, gCfg));
  const atHead = guardianSafe(getEvalCriterionLabel('attention', lang, false, gCfg));
  return `<section class="guardian-week-head"><div><p>${guardianSafe(formatMonthName(month || '', lang))} · ${guardianSafe(weekWord)} ${weekIndex + 1}${weekRange ? ` (${guardianSafe(weekRange)})` : ''}</p><h3>${lang === 'en' ? 'Saved weekly learning record' : 'সংরক্ষিত সাপ্তাহিক শেখার রেকর্ড'}</h3></div>${average === null ? '' : `<span class="guardian-score-summary">${scoreLabel(average, lang)}</span>`}</section><div class="guardian-table-scroll"><table class="guardian-week-table"><thead><tr><th>${lang === 'en' ? 'Day' : 'দিন'}</th><th>${lang === 'en' ? 'Subject' : 'বিষয়'}</th><th>${lang === 'en' ? 'Topic & Tags' : 'আজকের টপিক ও ধাঁচ'}</th><th>${acHead}</th><th>${hwHead}</th><th>${atHead}</th></tr></thead><tbody>${rowsHtml || `<tr><td colspan="6">${guardianSafe(noDataLabel)}</td></tr>`}</tbody></table></div>`;
}

/**
 * Generates a complete self-contained offline read-only HTML file for parents (WhatsApp / LocalSend safe).
 */
export function generateOfflineGuardianHtml(snapshot, initialLang = 'bn', palette = globalThis.SPTTheme?.getPalette?.() || 'warm-teal') {
  const safeData = JSON.stringify(snapshot).replace(/<\/script/gi, '<\\/script');
  const resolvedPalette = palette === 'cool-indigo' ? 'cool-indigo' : 'warm-teal';
  const title = `${snapshot.student?.name || 'শিক্ষার্থী'} · অভিভাবক অগ্রগতি রিপোর্ট`;
  return `<!doctype html>
<html lang="${initialLang === 'en' ? 'en' : 'bn'}" data-palette="${guardianSafe(resolvedPalette)}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${guardianSafe(title)}</title>
<style>
  :root{--bg:#faf6ed;--card:#ffffff;--paper:#fffdf7;--ink:#123331;--muted:#5d6b68;--teal:#0f5b5a;--soft:#e6f3ef;--line:#e2dbd0}
  :root[data-palette="cool-indigo"]{--bg:#f4f7fb;--card:#ffffff;--paper:#f8faff;--ink:#161e36;--muted:#5c6985;--teal:#3730a3;--soft:#eef2ff;--line:#dbe2ef}
  *{box-sizing:border-box} body{margin:0;padding:14px;background:var(--bg);color:var(--ink);font-family:system-ui,-apple-system,"Hind Siliguri",sans-serif;line-height:1.5}
  .wrap{max-width:800px;margin:0 auto;background:var(--card);border:1px solid var(--line);border-radius:18px;padding:18px;box-shadow:0 12px 30px #00000014}
  .head{display:flex;flex-wrap:wrap;justify-content:space-between;gap:10px;border-bottom:1px solid var(--line);padding-bottom:12px}
  .kicker{margin:0;color:var(--teal);font-size:12px;font-weight:700} h1{margin:2px 0;font-size:22px} .muted{color:var(--muted);font-size:13px;margin:0}
  .ro{margin:12px 0;padding:8px 10px;border-left:4px solid var(--teal);background:var(--soft);border-radius:8px;font-size:12.5px}
  .scorecard{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin:12px 0}
  @media(max-width:640px){.scorecard{grid-template-columns:repeat(2,minmax(0,1fr))}}
  .sc-card{background:var(--paper);border:1px solid var(--line);border-radius:12px;padding:10px 12px}
  .sc-card small{display:block;font-size:11px;font-weight:700;color:var(--muted)}
  .sc-card strong{display:block;margin-top:3px;font-size:19px;color:var(--teal)}
  .sc-card span{display:block;font-size:11.5px;color:var(--muted)}
  .tabs{display:flex;flex-wrap:wrap;gap:6px;margin:14px 0}
  .tab{border:1px solid var(--line);background:var(--card);color:var(--teal);border-radius:999px;padding:6px 12px;font-weight:700;cursor:pointer}
  .tab.active{background:var(--teal);color:#fff;border-color:var(--teal)}
  .box{border:1px solid var(--line);border-radius:12px;padding:12px;margin:10px 0;background:var(--paper)}
  .scroll{overflow-x:auto} table{width:100%;border-collapse:collapse;font-size:13px;min-width:560px}
  th,td{padding:8px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top} th{color:var(--teal)}
  .pill{display:inline-block;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;background:var(--soft);color:var(--teal);margin:2px}
  .bar{height:9px;background:#e6ece9;border-radius:999px;overflow:hidden;margin-top:5px} .bar i{display:block;height:100%;background:var(--teal)}
  .alert{border:1px solid #eab3ad;border-left:4px solid #bd3d3d;background:#fff5f4;border-radius:10px;padding:10px;margin:8px 0}
  .alert.is-note{border-color:#a5d8d0;border-left-color:var(--teal);background:var(--soft)}
  select{border:1px solid var(--line);border-radius:8px;padding:5px 8px;background:var(--card);color:var(--ink)}
</style>
</head>
<body>
<main class="wrap" id="app"></main>
<script type="application/json" id="spt-snapshot-json">${safeData}</script>
<script>
const SNAP = JSON.parse(document.getElementById('spt-snapshot-json')?.textContent || '{}');
let lang = document.documentElement?.getAttribute('lang') === 'en' ? 'en' : 'bn';
let tab = 'weekly';
let monthId = SNAP.workspace?.activeMonthId || SNAP.workspace?.months?.[0]?.id || '';
let weekKey = '';
const esc = v => String(v ?? '').replace(/[&<>'"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]));
const L = (bn, en) => lang === 'en' ? en : bn;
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
  return m?.name || '';
};
const fmtWeekRng = (m, idx) => {
  const ws = Array.isArray(m?.weekStarts) ? m.weekStarts[idx] : null;
  if (!ws) return '';
  const a = parseIso(ws), b = addIso(ws, 6);
  return (a && b) ? ' (' + fmtShortDate(a) + '–' + fmtShortDate(b) + ')' : '';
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
  const months = SNAP.workspace?.months || [];
  const month = months.find(m => m.id === monthId) || months[0];
  if (month && (!weekKey || !(month.weeks || []).includes(weekKey))) weekKey = month.weeks?.[month.weeks.length - 1] || '';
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
    return '<div class="alert ' + (isNote ? 'is-note' : '') + '"><strong>' + esc(u.day) + dStr + ' · ' + esc(u.subject) + '</strong><div>' + (u.tags || []).map(x => '<span class="pill">' + esc(x) + '</span>').join('') + '</div>' + (u.note ? '<p class="muted">' + esc(u.note) + '</p>' : '') + '</div>';
  }).join('');
  let body = '';
  if (tab === 'weekly') {
    const entries = SNAP.workspace?.weeks?.[weekKey] || [];
    const wIdx = Math.max(0, (month?.weeks || []).indexOf(weekKey));
    const daysOrder = ['শনিবার','রবিবার','সোমবার','মঙ্গলবার','বুধবার','বৃহস্পতিবার','শুক্রবার'];
    const dayBuckets = new Map(daysOrder.map(d => [d, []]));
    entries.forEach(e => { if (!dayBuckets.has(e.day || '')) dayBuckets.set(e.day || '', []); dayBuckets.get(e.day || '').push(e); });
    const rowsHtml = [...dayBuckets.entries()].filter(([, g]) => g.length).map(([dName, group]) => {
      const dIso = Array.isArray(month?.weekStarts) && month.weekStarts[wIdx] ? addIso(month.weekStarts[wIdx], daysOrder.indexOf(dName)) : null;
      const dShort = daysOrder.indexOf(dName) >= 0 ? fmtShortDate(dIso) : '';
      return group.map((e, idx) => '<tr>' + (idx === 0 ? '<td rowspan="' + group.length + '" style="vertical-align:middle;font-weight:700">' + esc(e.day) + (dShort ? '<br><small>' + esc(dShort) + '</small>' : '') + '</td>' : '') + '<td>' + esc(e.subject) + '</td><td>' + esc(e.topic || '—') + (e.subtopics || []).map(s => ' <span class="pill">' + esc(s) + '</span>').join('') + '</td><td>' + [esc(e.academic ?? '—'), esc(e.homework ?? '—'), esc(e.attention ?? '—')].join(' / ') + '</td></tr>').join('');
    }).join('');
    const elab = SNAP.grading?.evalLabels || {};
    const acLbl = (lang === 'en' ? elab.academic?.en : elab.academic?.bn) || 'A';
    const hwLbl = (lang === 'en' ? elab.homework?.en : elab.homework?.bn) || 'H';
    const atLbl = (lang === 'en' ? elab.attention?.en : elab.attention?.bn) || 'At';
    body = '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">' +
      '<select id="mSel">' + months.map(m => '<option value="' + esc(m.id) + '" ' + (m.id === month?.id ? 'selected' : '') + '>' + esc(fmtMonth(m)) + '</option>').join('') + '</select>' +
      '<select id="wSel">' + (month?.weeks || []).map((w, i) => '<option value="' + esc(w) + '" ' + (w === weekKey ? 'selected' : '') + '>' + L('সপ্তাহ ', 'Week ') + (lang === 'en' ? (i + 1) : toBn(i + 1)) + esc(fmtWeekRng(month, i)) + '</option>').join('') + '</select></div>' +
      '<div class="scroll"><table><thead><tr><th>' + L('দিন', 'Day') + '</th><th>' + L('বিষয়', 'Subject') + '</th><th>' + L('পাঠ ও ধরন', 'Topic & Tags') + '</th><th>' + L('মূল্যায়ন', 'Scores') + ' (' + esc(acLbl + '/' + hwLbl + '/' + atLbl) + ')</th></tr></thead><tbody>' +
      (rowsHtml || '<tr><td colspan="4">' + L('কোনো তথ্য নেই', 'No entries') + '</td></tr>') +
      '</tbody></table></div>';
  } else if (tab === 'routine') {
    const r = (SNAP.workspace?.routines || []).find(x => x.id === SNAP.workspace?.activeRoutineId) || (SNAP.workspace?.routines || [])[0];
    body = r ? '<h3>' + esc(r.name) + '</h3>' + Object.entries(r.days || {}).map(([d, s]) => '<div class="box"><strong>' + esc(d) + '</strong>: ' + esc((s || []).join(' · ') || '—') + '</div>').join('') : '<p class="muted">—</p>';
  } else if (tab === 'progress' || tab === 'checklist') {
    body = (SNAP.workspace?.checklist || []).map(s => {
      const stats = (s.topics || []).reduce((a, t) => { const c = tCount(t); return { done: a.done + c.done, total: a.total + c.total }; }, { done: 0, total: 0 });
      const pct = stats.total ? Math.round((stats.done / stats.total) * 100) : 0;
      return '<div class="box"><strong>' + esc(s.name) + ' (' + stats.done + '/' + stats.total + ' · ' + pct + '%)</strong><div class="bar"><i style="width:' + pct + '%"></i></div>' +
        (tab === 'checklist' ? (s.topics || []).map(tp => '<div style="margin-top:6px;font-size:13px">' + (tp.done ? '✓ ' : '• ') + esc(tp.name) + '</div>').join('') : '') + '</div>';
    }).join('') || '<p class="muted">' + L('কোনো ডেটা নেই।', 'No data yet.') + '</p>';
  } else if (tab === 'exams') {
    const gr = SNAP.grading || {};
    const passMin = Number(gr.passMarkPct) || 33;
    const midMin = Number(gr.midMin) || 60;
    const highMin = Number(gr.highMin) || 80;
    const bl = gr.bandLabels || {};
    const verdict = p => p >= highMin ? (lang === 'en' ? (bl.highEn || 'Excellent') : (bl.highBn || 'অসাধারণ')) : p >= midMin ? (lang === 'en' ? (bl.midEn || 'Good') : (bl.midBn || 'ভালো')) : p >= passMin ? (lang === 'en' ? (bl.passEn || 'Pass') : (bl.passBn || 'উত্তীর্ণ')) : (lang === 'en' ? (bl.failEn || 'Needs Work') : (bl.failBn || 'আরও অনুশীলন দরকার'));
    body = (SNAP.workspace?.exams || []).map(ex => {
      const obt = (ex.subjects || []).reduce((a, s) => a + (Number(s.obtained) || 0), 0);
      const ful = (ex.subjects || []).reduce((a, s) => a + (Number(s.full) || 0), 0);
      const pct = ful ? Math.round((obt / ful) * 100) : 0;
      const vTxt = ful ? ' · ' + esc(verdict(pct)) : '';
      return '<div class="box"><strong>' + esc(ex.title) + ' (' + esc(ex.date || '') + ') — ' + obt + '/' + (ful || '—') + ' (' + pct + '%' + vTxt + ')</strong><div class="bar"><i style="width:' + pct + '%"></i></div>' +
        (ex.subjects || []).map(s => '<div style="margin-top:4px;font-size:13px">' + esc(s.name) + ': ' + esc(s.obtained || '—') + '/' + esc(s.full || '—') + '</div>').join('') + '</div>';
    }).join('') || '<p class="muted">' + L('কোনো পরীক্ষা নেই।', 'No exams yet.') + '</p>';
  }
  const pf = SNAP.profile || {};
  const brandLine = [pf.coachingName || pf.name, pf.phone, pf.address].filter(Boolean).map(esc).join(' · ');
  const appEl = document.getElementById('app');
  appEl.innerHTML =
    '<header class="head"><div><p class="kicker">' + L('অফলাইন অভিভাবক রিপোর্ট (শুধু দেখার জন্য)', 'Offline Guardian Report (View Only)') + '</p><h1>' + esc(st.name || '—') + '</h1>' + (brandLine ? '<p class="kicker" style="margin-top:2px">' + brandLine + '</p>' : '') + '<p class="muted">' + esc([st.school, st.grade].filter(Boolean).join(' · ')) + '</p></div><div><button class="tab" id="langBtn">' + (lang === 'bn' ? 'EN' : 'বাংলা') + '</button></div></header>' +
    '<div class="ro">' + L('এই কপিতে কোনো শিক্ষক নোট বা সম্পাদনা নিয়ন্ত্রণ নেই।', 'Read-only snapshot with no teacher notes or edit controls.') + '</div>' +
    scorecardHtml +
    (alerts ? '<h3>' + L('অভিভাবকের জন্য সতর্কতা', 'Guardian Alerts') + '</h3>' + alerts : '') +
    '<nav class="tabs">' + [['weekly', L('সাপ্তাহিক রিপোর্ট', 'Weekly')], ['routine', L('রুটিন', 'Routine')], ['checklist', L('চেকলিস্ট', 'Checklist')], ['progress', L('অগ্রগতি', 'Progress')], ['exams', L('পরীক্ষা', 'Exams')]].map(([id, lb]) => '<button class="tab ' + (tab === id ? 'active' : '') + '" data-tab="' + id + '">' + lb + '</button>').join('') + '</nav>' + body +
    (brandLine ? '<p class="muted" style="margin-top:16px;padding-top:10px;border-top:1px solid var(--line);font-size:12px">' + brandLine + '</p>' : '');
  appEl.querySelector('#langBtn').onclick = () => { lang = (lang === 'bn' ? 'en' : 'bn'); render(); };
  appEl.querySelectorAll('[data-tab]').forEach(b => { b.onclick = () => { tab = b.dataset.tab; render(); }; });
  const mSel = appEl.querySelector('#mSel'); if (mSel) mSel.onchange = () => { monthId = mSel.value; weekKey = ''; render(); };
  const wSel = appEl.querySelector('#wSel'); if (wSel) wSel.onchange = () => { weekKey = wSel.value; render(); };
}
render();
</script>
</body>
</html>`;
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
  frame.srcdoc = generateOfflineGuardianHtml(snap, lang);
  wrap.append(bar, frame);
  document.body.appendChild(wrap);
  return true;
}
