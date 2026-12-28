/**
 * Guardian WhatsApp / SMS Summary Composer & Batch UTF-8 CSV / Excel Exporter
 * Respects Teacher Branding, Grading Rubric pass rules, and customizable section toggles.
 */
import { safeLocalStorageSet, saveExportFile } from './platform-adapter.js';
import { classifyScore, loadGradingConfig } from './grading-config.js';
import { computeExamStats, computeFeeTotals, computeMemberAttendanceStats, computeMemberExpectedFee, feeMethodLabel, moneyValue } from './batch-utils.js';

const feeRecord = (month, mid) => month?.fees?.records?.[mid] || { status: 'notRecorded', amount: '', note: '', method: 'cash', discount: '', customExpected: '' };
const feeStatusText = (status, lang = 'bn') => ({
  paid: lang === 'en' ? 'Paid' : 'পরিশোধিত',
  partial: lang === 'en' ? 'Partial' : 'আংশিক',
  due: lang === 'en' ? 'Due' : 'বাকি',
  notRecorded: lang === 'en' ? 'Not recorded' : 'রেকর্ড হয়নি'
}[status] || status);
const feeRoster = (workspace, month) => {
  const visible = (workspace?.members || []).map(m => ({ ...m }));
  Object.keys(month?.fees?.records || {}).forEach(mid => {
    if (!visible.some(m => m.id === mid)) {
      const snap = month?.fees?.memberSnapshots?.[mid] || {};
      visible.push({ id: mid, name: snap.name || 'সাবেক শিক্ষার্থী', source: snap.source || 'batch', historical: true });
    }
  });
  return visible;
};
const attendanceRoster = (workspace, month) => {
  const visible = (workspace?.members || []).map(m => ({ ...m }));
  Object.values(month?.attendance || {}).forEach(att => {
    Object.keys(att?.statuses || {}).forEach(mid => {
      if (!visible.some(m => m.id === mid)) {
        const snap = month?.attendanceSnapshots?.[mid] || {};
        visible.push({ id: mid, name: snap.name || 'সাবেক শিক্ষার্থী', source: snap.source || 'batch', historical: true });
      }
    });
  });
  return visible;
};

export const SUMMARY_PREFS_KEY = 'spt-summary-prefs-v1';

function defaultSummaryPrefs() {
  return {
    includeWeekly: true,
    includeTopics: true,
    includeExam: true,
    includeFees: true,
    includeBranding: true,
    updatedAt: 0
  };
}

export function loadSummaryPrefs() {
  try {
    const raw = JSON.parse(localStorage.getItem(SUMMARY_PREFS_KEY) || 'null');
    if (!raw || typeof raw !== 'object') return defaultSummaryPrefs();
    return {
      includeWeekly: raw.includeWeekly !== false,
      includeTopics: raw.includeTopics !== false,
      includeExam: raw.includeExam !== false,
      includeFees: raw.includeFees !== false,
      includeBranding: raw.includeBranding !== false,
      updatedAt: Number(raw.updatedAt || 0) || 0
    };
  } catch {
    return defaultSummaryPrefs();
  }
}

export function saveSummaryPrefs(patch, { silentSync = false } = {}) {
  const next = { ...loadSummaryPrefs(), ...patch, updatedAt: Date.now() };
  const res = safeLocalStorageSet(SUMMARY_PREFS_KEY, JSON.stringify(next));
  if (!res.ok) {
    try { localStorage.setItem(SUMMARY_PREFS_KEY, JSON.stringify(next)); } catch { /* ignore */ }
  }
  if (!silentSync) {
    safeLocalStorageSet('spt-cloud-local-dirty-v1', '1');
    try { globalThis.SPTOnline?.queue?.(); } catch { /* ignore */ }
  }
  return next;
}

/**
 * Formats an individual learner's customizable guardian summary message for WhatsApp / SMS.
 */
export function buildStudentGuardianMessage({
  student = {},
  workspace = null,
  feeStatusLine = '',
  profile = {},
  prefs = loadSummaryPrefs(),
  grading = loadGradingConfig(),
  customNote = '',
  lang = 'bn'
} = {}) {
  const en = lang === 'en';
  const lines = [];
  if (prefs.includeBranding && (profile.coachingName || profile.name)) {
    lines.push(`🏫 *${profile.coachingName || profile.name}*`);
  }
  const metaParts = [student.grade ? (en ? `Class ${student.grade}` : `শ্রেণি ${student.grade}`) : '', student.school].filter(Boolean);
  lines.push(`👤 *${student.name || (en ? 'Student' : 'শিক্ষার্থী')}*${metaParts.length ? ` (${metaParts.join(' · ')})` : ''}`);
  lines.push(en ? '📋 Progress Summary:' : '📋 অগ্রগতির সংক্ষিপ্ত প্রতিবেদন:');

  const months = workspace?.months || [];
  const activeMonth = months.find(m => m.id === workspace?.activeMonthId) || months[months.length - 1];
  const weekKeys = activeMonth?.weeks || [];
  const latestWeekKey = weekKeys[weekKeys.length - 1];
  const entries = (latestWeekKey && workspace?.weeks?.[latestWeekKey]) || [];

  if (prefs.includeWeekly) {
    const activeEntries = entries.filter(e => String(e.topic || '').trim() || typeof e.academic === 'number');
    const rated = activeEntries.filter(e => typeof e.academic === 'number' || typeof e.homework === 'number' || typeof e.attention === 'number');
    let avgStr = '';
    if (rated.length) {
      let sum = 0, cnt = 0;
      rated.forEach(e => ['academic', 'homework', 'attention'].forEach(k => {
        if (typeof e[k] === 'number') { sum += e[k]; cnt += 1; }
      }));
      if (cnt) avgStr = ` · ${en ? 'Avg Score' : 'গড় মূল্যায়ন'}: ${(sum / cnt).toFixed(1)}/5`;
    }
    lines.push(`📅 ${en ? 'Classes logged this week' : 'এই সপ্তাহের পাঠ'}: ${activeEntries.length}${avgStr}`);
  }

  if (prefs.includeTopics) {
    const topics = [...new Set(entries.map(e => String(e.topic || '').trim() ? `${e.subject}: ${e.topic.trim()}` : '').filter(Boolean))].slice(0, 4);
    if (topics.length) {
      lines.push(`📖 ${en ? 'Topics covered' : 'পঠিত পাঠ'}:`);
      topics.forEach(tp => lines.push(`  • ${tp}`));
    }
  }

  if (prefs.includeExam) {
    const exams = workspace?.exams || [];
    const latestExam = exams[exams.length - 1];
    if (latestExam) {
      const obt = (latestExam.subjects || []).reduce((a, s) => a + (Number(s.obtained) || 0), 0);
      const ful = (latestExam.subjects || []).reduce((a, s) => a + (Number(s.full) || 0), 0);
      const pct = ful > 0 ? Math.round((obt / ful) * 100) : 0;
      const cls = classifyScore(pct, ful > 0, lang, grading);
      lines.push(`📝 ${latestExam.title || (en ? 'Latest Exam' : 'সর্বশেষ পরীক্ষা')}: ${obt}/${ful || '—'}${ful > 0 ? ` (${pct}% · ${cls.grade} · ${cls.label})` : ''}`);
    }
  }

  if (prefs.includeFees && feeStatusLine) {
    lines.push(`💳 ${feeStatusLine}`);
  }

  if (String(customNote || '').trim()) {
    lines.push(`💬 ${en ? 'Teacher Note' : 'শিক্ষকের মন্তব্য'}: ${String(customNote).trim()}`);
  }

  if (prefs.includeBranding && (profile.name || profile.phone)) {
    const sig = [profile.signatureLabel || profile.name, profile.phone].filter(Boolean).join(' · ');
    if (sig) lines.push(`— ${sig}`);
  }

  return lines.join('\n');
}

function safeHtml(v) {
  return String(v ?? '').replace(/[&<>'"]/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
  }[c]));
}

async function copyTextSafe(text) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* fallback */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.cssText = 'position:fixed;left:-9999px;top:-9999px;';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

/**
 * Interactive 1-Tap Guardian WhatsApp/SMS Summary Composer Modal.
 */
export function openGuardianSummaryComposer({
  student,
  workspace,
  feeStatusLine = '',
  profile = {},
  lang = 'bn',
  toast = null
} = {}) {
  const modal = document.getElementById('appModal');
  const body = document.getElementById('modalBody');
  if (!modal || !body) return false;
  const en = lang === 'en';
  const grading = loadGradingConfig();
  let customNote = '';

  const buildMsg = () => buildStudentGuardianMessage({
    student,
    workspace,
    feeStatusLine,
    profile,
    prefs: loadSummaryPrefs(),
    grading,
    customNote,
    lang
  });

  const renderModal = () => {
    const p = loadSummaryPrefs();
    const preview = buildMsg();
    const toggle = (key, bnLbl, enLbl) => `
      <label style="display:flex;align-items:center;gap:6px;padding:6px 10px;border-radius:999px;border:1px solid ${p[key] ? 'var(--teal)' : 'var(--line)'};background:${p[key] ? 'var(--accent-soft)' : 'var(--paper)'};font:700 11.5px/1.2 var(--font-body);cursor:pointer;">
        <input type="checkbox" data-sum-toggle="${key}" ${p[key] ? 'checked' : ''} style="margin:0;">
        <span>${en ? enLbl : bnLbl}</span>
      </label>`;

    body.innerHTML = `<section class="modal-card wide">
      <header>
        <div>
          <p>💬 ${en ? '1-Tap Guardian Summary' : '১-ট্যাপ অভিভাবক সারাংশ'}</p>
          <h2>${safeHtml(student?.name || '')}</h2>
        </div>
        <button type="button" class="close-button" data-sum-close>×</button>
      </header>
      <div style="display:grid;gap:10px;">
        <div style="display:flex;flex-wrap:wrap;gap:6px;">
          ${toggle('includeWeekly', 'সাপ্তাহিক পাঠ', 'Weekly classes')}
          ${toggle('includeTopics', 'পঠিত অধ্যায়', 'Topics')}
          ${toggle('includeExam', 'পরীক্ষার ফল', 'Latest exam')}
          ${toggle('includeFees', 'ফি অবস্থা', 'Fee status')}
          ${toggle('includeBranding', 'শিক্ষকের পরিচয়', 'Branding')}
        </div>
        <label style="display:grid;gap:4px;font-size:12px;font-weight:700;color:var(--muted);">
          ${en ? 'Teacher Note (optional)' : 'শিক্ষকের মন্তব্য (ঐচ্ছিক)'}
          <input id="sumCustomNote" type="text" value="${safeHtml(customNote)}" placeholder="${en ? 'e.g. Good progress in algebra' : 'যেমন: গণিতে ভালো উন্নতি হয়েছে'}" style="padding:8px 10px;border:1px solid var(--line);border-radius:10px;background:var(--paper);color:var(--ink);font:inherit;">
        </label>
        <label style="display:grid;gap:4px;font-size:12px;font-weight:700;color:var(--muted);">
          ${en ? 'Live Message Preview' : 'মেসেজ প্রিভিউ'}
          <textarea id="sumPreviewBox" rows="8" readonly style="padding:10px;border:1px solid var(--line);border-radius:10px;background:var(--surface);color:var(--ink);font:500 12.5px/1.45 var(--font-body);resize:vertical;">${safeHtml(preview)}</textarea>
        </label>
      </div>
      <footer>
        <button type="button" class="btn outline" data-sum-close>${en ? 'Close' : 'বন্ধ'}</button>
        <button type="button" class="btn outline" id="sumCopyBtn">📋 ${en ? 'Copy Message' : 'কপি করুন'}</button>
        <button type="button" class="btn teal" id="sumWaBtn">💬 ${en ? 'Share / WhatsApp' : 'WhatsApp / শেয়ার'}</button>
      </footer>
    </section>`;

    body.querySelectorAll('[data-sum-close]').forEach(btn => { btn.onclick = () => modal.close(); });
    body.querySelectorAll('[data-sum-toggle]').forEach(chk => {
      chk.onchange = () => {
        saveSummaryPrefs({ [chk.getAttribute('data-sum-toggle')]: chk.checked });
        renderModal();
      };
    });
    const noteEl = body.querySelector('#sumCustomNote');
    const previewEl = body.querySelector('#sumPreviewBox');
    noteEl?.addEventListener('input', () => {
      customNote = noteEl.value;
      if (previewEl) previewEl.value = buildMsg();
    });
    body.querySelector('#sumCopyBtn').onclick = async () => {
      const ok = await copyTextSafe(buildMsg());
      toast?.(ok ? (en ? 'Summary copied!' : 'সারাংশ কপি হয়েছে!') : (en ? 'Copy failed' : 'কপি করা যায়নি'), ok ? 'ok' : 'error');
    };
    body.querySelector('#sumWaBtn').onclick = async () => {
      const text = buildMsg();
      if (navigator.share) {
        try {
          await navigator.share({ title: student?.name || 'Progress Summary', text });
          return;
        } catch { /* fall back to WhatsApp URL / copy */ }
      }
      await copyTextSafe(text);
      try {
        window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
      } catch { /* ignore */ }
      toast?.(en ? 'Opening WhatsApp (copied to clipboard).' : 'WhatsApp খোলা হচ্ছে (ক্লিপবোর্ডে কপি হয়েছে)।');
    };
  };

  renderModal();
  if (!modal.open) modal.showModal();
  return true;
}

/**
 * Sanitizes CSV cells against comma/quote/newline breaks and spreadsheet formula injection.
 */
export function csvEscape(value) {
  let str = String(value ?? '');
  if (/^\s*[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    str = `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function csvRow(cells) {
  return cells.map(csvEscape).join(',');
}

/**
 * Builds a complete UTF-8 BOM Excel-friendly CSV report for one Batch Month.
 */
export function buildBatchCsvReport({
  batch = {},
  workspace = {},
  month = {},
  monthKeyStr = '',
  profile = {},
  lang = 'bn',
  grading = loadGradingConfig()
} = {}) {
  const en = lang === 'en';
  const roster = feeRoster(workspace, month);
  const attRoster = attendanceRoster(workspace, month);
  const totals = computeFeeTotals(month, roster);
  const exams = month.exams || [];
  const examStatsList = exams.map(ex => ({ ex, stats: computeExamStats(ex, roster) }));

  const lines = [];
  lines.push(csvRow([
    profile.coachingName || profile.name || (en ? 'Student Progress Tracker' : 'শিক্ষার্থীর অগ্রগতি'),
    batch.name || '',
    monthKeyStr || '',
    profile.phone || ''
  ]));
  lines.push('');

  // Section 1: Learners, Attendance, Fee & Exam Marks
  const header = [
    en ? '#' : 'ক্রমিক',
    en ? 'Learner Name' : 'শিক্ষার্থীর নাম',
    en ? 'Type' : 'ধরন',
    en ? 'Present' : 'উপস্থিত',
    en ? 'Late' : 'দেরি',
    en ? 'Absent' : 'অনুপস্থিত',
    en ? 'Attendance %' : 'উপস্থিতি %',
    en ? 'Expected Fee (BDT)' : 'নির্ধারিত ফি (৳)',
    en ? 'Paid Fee (BDT)' : 'প্রাপ্ত ফি (৳)',
    en ? 'Fee Status' : 'ফি অবস্থা',
    en ? 'Method' : 'মাধ্যম',
    en ? 'Fee Note' : 'নোট',
    ...examStatsList.map(({ ex, stats }) => `${ex.title || 'CT'} (/${stats.fullMarks})`)
  ];
  lines.push(csvRow(header));

  const combinedIds = new Set([...roster.map(m => m.id), ...attRoster.map(m => m.id)]);
  const memberById = new Map([...attRoster, ...roster].map(m => [m.id, m]));
  let serial = 0;
  combinedIds.forEach(mid => {
    serial += 1;
    const m = memberById.get(mid) || { id: mid, name: mid, source: 'batch' };
    const att = computeMemberAttendanceStats(month.attendance || {}, mid, month.holidays || {});
    const fee = feeRecord(month, mid);
    const exp = computeMemberExpectedFee(month.fees?.expected, fee);
    const paid = fee.status === 'paid' ? exp : (fee.status === 'partial' ? moneyValue(fee.amount) : 0);
    const ctCols = examStatsList.map(({ ex, stats }) => {
      const raw = ex.scores?.[mid];
      if (raw === 'ABSENT') return en ? 'Absent' : 'অনুপস্থিত';
      if (raw === undefined || raw === null || raw === '') return '';
      const pct = Math.round((Number(raw) / stats.fullMarks) * 100);
      const cls = classifyScore(pct, true, lang, grading);
      return `${raw}/${stats.fullMarks} (${pct}% ${cls.grade})`;
    });
    lines.push(csvRow([
      serial,
      m.name || '',
      m.source === 'full' ? (en ? 'Dashboard Student' : 'পূর্ণ শিক্ষার্থী') : (en ? 'Batch Only' : 'শুধু ব্যাচে'),
      att.present,
      att.late,
      att.absent,
      att.total ? `${att.percent}%` : '—',
      exp,
      paid,
      feeStatusText(fee.status, lang),
      feeMethodLabel(fee.method || 'cash', lang),
      fee.note || '',
      ...ctCols
    ]));
  });

  lines.push(csvRow([
    '',
    en ? 'Month Totals' : 'মাসিক মোট',
    '', '', '', '', '',
    totals.expected,
    totals.received,
    `${totals.paid} ${en ? 'paid' : 'পরিশোধিত'} / ${totals.due + totals.partial} ${en ? 'due' : 'বাকি'}`,
    '', ''
  ]));

  // Section 2: Taught Class Sheet Rows
  const writtenRows = Object.values(month.rows || {})
    .filter(r => String(r.topic || '').trim() || String(r.homework || '').trim() || String(r.nextTask || '').trim())
    .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
  if (writtenRows.length) {
    lines.push('');
    lines.push(csvRow([
      en ? 'Date' : 'তারিখ',
      en ? 'Subject' : 'বিষয়',
      en ? 'Topic' : 'আজকের পাঠ',
      en ? 'Homework' : 'হোমওয়ার্ক',
      en ? 'Next Task' : 'পরের কাজ'
    ]));
    writtenRows.forEach(r => {
      lines.push(csvRow([r.date || '', r.subject || '', r.topic || '', r.homework || '', r.nextTask || '']));
    });
  }

  return '\uFEFF' + lines.join('\r\n');
}

export function downloadBatchCsv(options = {}) {
  const csv = buildBatchCsvReport(options);
  const cleanName = String(options.batch?.name || 'batch').replace(/[^\w\u0980-\u09FF-]+/g, '-').slice(0, 32) || 'batch';
  const monthPart = String(options.monthKeyStr || new Date().toISOString().slice(0, 7));
  saveExportFile(`${cleanName}-${monthPart}.csv`, csv, 'text/csv;charset=utf-8');
  return csv;
}
