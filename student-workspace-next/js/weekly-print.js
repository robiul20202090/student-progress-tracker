/**
 * Weekly Report 10-Way Print Studio (Color & True Economy B&W, Even & Odd Balancing, Dynamic Centered Subject Fit)
 * - Uses pure CSS Flexbox rows + block A4 sheets (zero HTML <table> clipping of bottom "মনো." rows).
 * - Razor-narrow 2.5mm A4 margins (max 2 weeks per portrait A4, or 1 big-font week per A4).
 * - Every blank 1–5 evaluation rating renders individual OMR circles across ALL 10 ways.
 * - Centered dynamic per-subject linear fit fills short names cleanly up while shrinking long names safely inside equal cells.
 */
import { num, labelBuiltIn, getLang } from './i18n.js?v=stage2-3';
import { getDayIsoForMonthWeek, resolveMonthWeekStarts, formatShortDayDate, formatMonthName } from '../../js/calendar-utils.js';
import { getEvalCriterionLabel, loadGradingConfig } from '../../js/grading-config.js';
import { concernLabels } from '../../js/guardian-report-html.js';
import { isLiteMotion, setButtonLoading } from '../../js/motion-utils.js?v=v1.4.2-phase2';

const DASHBOARD_STORAGE_KEY = 'spt-dashboard-v5-data';
const PRINT_PREFS_KEY = 'spt-weekly-print-prefs-v2';

export const PRINT_LAYOUT_WAYS = [
  { id: 'way1', numBn: '১', numEn: '1', nameBn: 'ক্লাসিক টিল', nameEn: 'Classic Teal' },
  { id: 'way2', numBn: '২', numEn: '2', nameBn: 'খোলা বৃত্ত', nameEn: 'Open Circles' },
  { id: 'way3', numBn: '৩', numEn: '3', nameBn: 'সুষম ভারসাম্য', nameEn: 'Weight Split' },
  { id: 'way4', numBn: '৪', numEn: '4', nameBn: 'বড় ফন্ট রিবন', nameEn: 'Big Font ★' },
  { id: 'way5', numBn: '৫', numEn: '5', nameBn: 'মডিউলার কার্ড', nameEn: 'Day Cards' },
  { id: 'way6', numBn: '৬', numEn: '6', nameBn: 'প্রশস্ত প্যাড', nameEn: 'Wide Pad' },
  { id: 'way7', numBn: '৭', numEn: '7', nameBn: 'পূর্ণ লেজার ★', nameEn: 'Full Ledger ★' },
  { id: 'way8', numBn: '৮', numEn: '8', nameBn: 'পাঠ + H.W', nameEn: 'C.W + H.W' },
  { id: 'way9', numBn: '৯', numEn: '9', nameBn: 'মেগা বক্স', nameEn: 'Mega Write' },
  { id: 'way10', numBn: '১০', numEn: '10', nameBn: 'ডায়েরি (লো-ইঙ্ক)', nameEn: 'Ink-Saver' }
];

const VALID_WAY_IDS = new Set(PRINT_LAYOUT_WAYS.map(w => w.id));

function esc(v) {
  return String(v ?? '').replace(/[&<>'"]/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
  }[c]));
}

function readTeacherProfile() {
  try {
    return JSON.parse(localStorage.getItem(DASHBOARD_STORAGE_KEY) || 'null')?.profile || {};
  } catch {
    return {};
  }
}

function readPrintPrefs() {
  try {
    const raw = JSON.parse(localStorage.getItem(PRINT_PREFS_KEY) || '{}');
    return {
      layoutWay: VALID_WAY_IDS.has(raw?.layoutWay) ? raw.layoutWay : 'way1',
      colorMode: raw?.colorMode === 'bw' ? 'bw' : 'color',
      printMode: raw?.printMode === 'filled' ? 'filled' : 'blank',
      skipEmptyDays: raw?.skipEmptyDays !== false,
      showBranding: raw?.showBranding !== false
    };
  } catch {
    return { layoutWay: 'way1', colorMode: 'color', printMode: 'blank', skipEmptyDays: true, showBranding: true };
  }
}

function savePrintPrefs(prefs) {
  try { localStorage.setItem(PRINT_PREFS_KEY, JSON.stringify(prefs)); } catch {}
}

function dayDateRangeText(month, weekIdx, dayOrder, lang) {
  if (!month) return '';
  const starts = resolveMonthWeekStarts(month);
  if (!starts?.[weekIdx]) return '';
  const firstIso = getDayIsoForMonthWeek(month, weekIdx, 0);
  const lastIso = getDayIsoForMonthWeek(month, weekIdx, Math.max(0, dayOrder.length - 1));
  const a = formatShortDayDate(firstIso, lang);
  const b = formatShortDayDate(lastIso, lang);
  return a && b ? `${a} – ${b}` : '';
}

function resolveWeeksToPrint({ month, activeWeekKey, dayOrder, weekCount, storeData }) {
  const weeks = Array.isArray(month?.weeks) ? month.weeks : [];
  if (!weeks.length) return [];
  const idx = Math.max(0, weeks.indexOf(activeWeekKey));
  const lang = getLang();
  const buildWeekItem = wIdx => {
    const wk = weeks[wIdx];
    const entries = Array.isArray(storeData?.weeks?.[wk]) ? storeData.weeks[wk] : [];
    return {
      weekKey: wk,
      weekIndex: wIdx,
      month,
      title: lang === 'en'
        ? `${formatMonthName(month, 'en')} · Week ${wIdx + 1}`
        : `${formatMonthName(month, 'bn')} · সপ্তাহ ${num(wIdx + 1)}`,
      rangeText: dayDateRangeText(month, wIdx, dayOrder, lang),
      entries
    };
  };

  if (weekCount === 1) return [buildWeekItem(idx)];
  if (weekCount === 2) {
    const second = idx + 1 < weeks.length ? idx + 1 : (idx > 0 ? idx - 1 : -1);
    const items = [buildWeekItem(idx)];
    if (second >= 0 && second !== idx) items.push(buildWeekItem(second));
    else if (weeks.length === 1) items.push(buildWeekItem(idx));
    items.sort((a, b) => a.weekIndex - b.weekIndex);
    return items.slice(0, 2);
  }
  return weeks.slice(0, 4).map((_, i) => buildWeekItem(i));
}

/**
 * Organizes scheduled days cleanly:
 * - Equal chronological halves for even day counts (or weight-optimized chronological split when balanceByWeight=true for Way 3).
 * - For odd day counts >= 3 (e.g., 3, 5, 7), splits top pair cleanly across Left/Right and allocates full width bottom for the last odd day.
 */
export function buildBalancedDayGroups(entries, dayOrder, month, weekIndex, skipEmptyDays, lang, { balanceByWeight = false } = {}) {
  const starts = month ? resolveMonthWeekStarts(month) : [];
  const hasStart = Boolean(starts?.[weekIndex]);
  const buckets = new Map(dayOrder.map(d => [d, []]));
  (entries || []).forEach(e => {
    const d = e.day || dayOrder[0];
    if (!buckets.has(d)) buckets.set(d, []);
    buckets.get(d).push(e);
  });

  const groups = [];
  buckets.forEach((list, dayName) => {
    if (skipEmptyDays && !list.length) return;
    const dIdx = dayOrder.indexOf(dayName);
    const dateIso = (hasStart && dIdx >= 0) ? getDayIsoForMonthWeek(month, weekIndex, dIdx) : null;
    const shortDate = dateIso ? formatShortDayDate(dateIso, lang) : '';
    const items = list.length ? list : [{ day: dayName, subject: '', topic: '', time: '' }];
    groups.push({ dayName, shortDate, items });
  });

  if (groups.length <= 1) {
    return { left: [], right: [], fullBottom: groups, all: groups, totalDays: groups.length };
  }

  let pairGroups = groups;
  let fullBottom = [];
  if (groups.length % 2 === 1) {
    pairGroups = groups.slice(0, -1);
    fullBottom = [groups[groups.length - 1]];
  }

  let splitIdx = pairGroups.length / 2;
  if (balanceByWeight && pairGroups.length >= 4) {
    let bestDiff = Infinity;
    for (let k = 1; k < pairGroups.length; k++) {
      const lw = pairGroups.slice(0, k).reduce((s, g) => s + g.items.length + 0.45, 0);
      const rw = pairGroups.slice(k).reduce((s, g) => s + g.items.length + 0.45, 0);
      const diff = Math.abs(lw - rw);
      if (diff < bestDiff) {
        bestDiff = diff;
        splitIdx = k;
      }
    }
  }

  return {
    left: pairGroups.slice(0, splitIdx),
    right: pairGroups.slice(splitIdx),
    fullBottom,
    all: groups,
    totalDays: groups.length
  };
}

function verticalRowSlotsForGroups(groups) {
  return groups.reduce((sum, g) => sum + 0.42 + g.items.length, 0);
}

/**
 * Computes responsive box metrics for A4 portrait print containers (2.5mm razor-narrow strips).
 */
export function computePrintBoxMetrics(verticalSlots, { perPage = 2, showBranding = true, hasOddBottom = false } = {}) {
  const cap = perPage === 1 ? 1 : 2;
  const boxHeightMm = cap === 1 ? 287.5 : 141.3;
  const chromeMm = (showBranding ? 13 : 9) + (hasOddBottom ? 7 : 4.2);
  const bodyBudgetMm = boxHeightMm - chromeMm;
  const slots = Math.max(1.5, Number(verticalSlots) || 4);
  const rawRowMm = bodyBudgetMm / slots;
  const minRowMm = cap === 1 ? 11.5 : 8.8;
  const rowH = Number(Math.max(minRowMm, Math.floor(rawRowMm * 10) / 10).toFixed(1));

  const bodyPt = Number(Math.min(cap === 1 ? 12.6 : 11.6, Math.max(8.2, 5.4 + rowH * 0.30)).toFixed(1));
  const headPt = Number(Math.min(13.2, Math.max(9.4, bodyPt + 0.8)).toFixed(1));
  const subPt = Number(Math.max(7.2, bodyPt - 1.2).toFixed(1));
  const dayPt = Number(Math.min(11.4, Math.max(8.0, bodyPt - 0.5)).toFixed(1));
  const tooDenseForHalf = cap === 2 && rawRowMm < 9.0;

  return { perPage: cap, boxHeightMm, rowH, bodyPt, headPt, subPt, dayPt, tooDenseForHalf };
}

/* ---------- Shared HTML Building Primitives ---------- */

function circledNumsHtml(lang) {
  const digits = lang === 'en' ? ['1', '2', '3', '4', '5'] : ['১', '২', '৩', '৪', '৫'];
  return `<span class="wp-nums is-circled">${digits.map(d => `<span>${d}</span>`).join('')}</span>`;
}

function subjectBadgeHtml(rawSub) {
  const txt = rawSub ? labelBuiltIn(rawSub) : '—';
  const len = txt.length;
  const approxPt = len <= 4 ? 12.5 : len <= 7 ? 10.6 : len <= 12 ? 8.8 : 7.6;
  return `<span class="wp-subj-fit" style="font-size:${approxPt}pt">${esc(txt)}</span>`;
}

function formatWriteBoxHtml(entry, printMode, isCwHwSplit = false, slotType = 'both', lang = 'bn') {
  if (printMode !== 'filled') {
    return `<div class="wp-write-2rows"><div class="wp-w-half1"></div><div class="wp-w-half2"></div></div>`;
  }
  const en = lang === 'en';
  const concerns = concernLabels(entry.statuses || [], lang);
  const subs = Array.isArray(entry.subtopics) && entry.subtopics.length
    ? `<div class="wp-fill-subs">${entry.subtopics.map(s => `<span>${esc(s)}</span>`).join('')}</div>`
    : '';
  const commentTxt = [concerns.join(', '), entry.comment].filter(Boolean).join(' · ');

  if (isCwHwSplit && slotType === 'hw') {
    const hwVal = entry.homeworkTopic || commentTxt || (entry.homework != null ? `${en ? 'Score' : 'নম্বর'}: ${en ? entry.homework : num(entry.homework)}` : '—');
    return `<div class="wp-fill-box"><div class="wp-fill-topic">${esc(hwVal)}</div>${entry.notifyGuardian ? '<span class="wp-bell-tag">🔔</span>' : ''}</div>`;
  }
  const inlineNote = commentTxt ? `<div class="wp-fill-note-inline">${esc(commentTxt)}${entry.notifyGuardian ? ' 🔔' : ''}</div>` : (entry.notifyGuardian ? '<div class="wp-fill-note-inline">🔔</div>' : '');
  return `<div class="wp-fill-box"><div class="wp-fill-topic">${esc(entry.topic || '—')}</div>${subs}${isCwHwSplit ? '' : inlineNote}</div>`;
}

function evalCriteriaLabels(lang, gradingCfg, shortMode = false) {
  return {
    ac: shortMode ? (lang === 'en' ? 'Ac' : 'এ') : getEvalCriterionLabel('academic', lang, true, gradingCfg),
    hw: shortMode ? 'H' : getEvalCriterionLabel('homework', lang, true, gradingCfg),
    at: shortMode ? (lang === 'en' ? 'At' : 'ম') : getEvalCriterionLabel('attention', lang, true, gradingCfg)
  };
}

function formatFilledScore(val, lang) {
  return typeof val === 'number' ? `${lang === 'en' ? val : num(val)}/${lang === 'en' ? 5 : '৫'}` : '—';
}

function renderEvalStackHtml(entry, { printMode, lang, gradingCfg, shortLabels = false }) {
  const { ac, hw, at } = evalCriteriaLabels(lang, gradingCfg, shortLabels);
  if (printMode === 'filled') {
    return `
      <div class="wp-m-row is-m-acad is-filled"><b>${esc(ac)}</b><span>${formatFilledScore(entry.academic, lang)}</span></div>
      <div class="wp-m-row is-m-hw is-filled"><b>${esc(hw)}</b><span>${formatFilledScore(entry.homework, lang)}</span></div>
      <div class="wp-m-row is-m-att is-filled"><b>${esc(at)}</b><span>${formatFilledScore(entry.attention, lang)}</span></div>`;
  }
  const circ = circledNumsHtml(lang);
  return `
    <div class="wp-m-row is-m-acad"><b>${esc(ac)}</b>${circ}</div>
    <div class="wp-m-row is-m-hw"><b>${esc(hw)}</b>${circ}</div>
    <div class="wp-m-row is-m-att"><b>${esc(at)}</b>${circ}</div>`;
}

function renderEvalInlineHtml(entry, { printMode, lang, gradingCfg }) {
  const { ac, hw, at } = evalCriteriaLabels(lang, gradingCfg, true);
  if (printMode === 'filled') {
    return `
      <span class="wp-i-chip is-m-acad is-filled"><b>${esc(ac)}</b> <em>${formatFilledScore(entry.academic, lang)}</em></span>
      <span class="wp-i-chip is-m-hw is-filled"><b>${esc(hw)}</b> <em>${formatFilledScore(entry.homework, lang)}</em></span>
      <span class="wp-i-chip is-m-att is-filled"><b>${esc(at)}</b> <em>${formatFilledScore(entry.attention, lang)}</em></span>`;
  }
  const circ = circledNumsHtml(lang);
  return `
    <span class="wp-i-chip is-m-acad"><b>${esc(ac)}</b>${circ}</span>
    <span class="wp-i-chip is-m-hw"><b>${esc(hw)}</b>${circ}</span>
    <span class="wp-i-chip is-m-att"><b>${esc(at)}</b>${circ}</span>`;
}

function renderDayBarHtml(g, printMode, lang, extraCls = '') {
  const en = lang === 'en';
  const times = [...new Set(g.items.map(x => x.time).filter(Boolean))].join(' / ');
  return `<div class="wp-day-bar ${extraCls}">
    <div class="wp-db-left"><b>${esc(labelBuiltIn(g.dayName))}</b>${g.shortDate ? ` <span>· ${esc(g.shortDate)}</span>` : ''}${times ? ` <em>· ${esc(times)}</em>` : ''}</div>
    ${printMode === 'blank' ? `<span class="wp-db-chk">□ ${en ? 'Parent' : 'অভি.'}</span>` : ''}
  </div>`;
}

function renderOddFullBottomHtml(groups, { printMode, lang, gradingCfg, extraCols = false }) {
  if (!groups.length) return '';
  const en = lang === 'en';
  const g = groups[0];
  const dayTitle = `${labelBuiltIn(g.dayName)}${g.shortDate ? ` · ${g.shortDate}` : ''}`;
  const headCols = extraCols
    ? `<div class="o-cw">${en ? 'Classwork' : 'পাঠ (C.W)'}</div><div class="o-hw">${en ? 'Homework' : 'বাড়ির কাজ'}</div>`
    : `<div class="o-top">${en ? 'Lesson / Topic' : 'আজকের পাঠ'}</div>`;

  const rowsHtml = groups.map(grp => grp.items.map((e, rIdx) => {
    const concerns = concernLabels(e.statuses || [], lang);
    const commentTxt = [concerns.join(', '), e.comment].filter(Boolean).join(' · ');
    const noteBody = printMode === 'filled'
      ? `<div class="wp-fill-note">${esc(commentTxt || '—')}${e.notifyGuardian ? ' 🔔' : ''}</div>`
      : `<div class="wp-write-2rows is-short"><div class="wp-w-half1"></div><div class="wp-w-half2"></div></div><div class="wp-gcheck">□ ${en ? 'Parent' : 'অভিভাবক'}</div>`;

    return `<div class="wp-odd-row ${rIdx % 2 ? 'is-alt' : ''} ${extraCols ? 'is-cw-hw' : ''}">
      <div class="wp-subj-cell o-sub">${subjectBadgeHtml(e.subject)}</div>
      ${extraCols
        ? `<div class="wp-top-cell o-cw">${formatWriteBoxHtml(e, printMode, true, 'cw', lang)}</div><div class="wp-top-cell o-hw">${formatWriteBoxHtml(e, printMode, true, 'hw', lang)}</div>`
        : `<div class="wp-top-cell o-top">${formatWriteBoxHtml(e, printMode, false, 'both', lang)}</div>`}
      <div class="wp-eval-cell o-ev">${renderEvalStackHtml(e, { printMode, lang, gradingCfg })}</div>
      <div class="wp-note-cell o-note">${noteBody}</div>
    </div>`;
  }).join('')).join('');

  return `<div class="wp-odd-full">
    <div class="wp-odd-head ${extraCols ? 'is-cw-hw' : ''}">
      <div class="o-sub">${esc(dayTitle)}</div>
      ${headCols}
      <div class="o-ev">${en ? 'Scores (1-5)' : 'মূল্যায়ন'}</div>
      <div class="o-note">${en ? 'Note & Sign' : 'মন্তব্য ও অভি.'}</div>
    </div>
    <div class="wp-odd-rows">${rowsHtml}</div>
  </div>`;
}

function renderStandardPaneHtml(groups, { printMode, lang, gradingCfg, showHead = true, extraCols = false }) {
  const en = lang === 'en';
  const headHtml = showHead ? `<div class="wp-pane-head ${extraCols ? 'is-cw-hw' : ''}">
    <div class="c-sub">${en ? 'Subject' : 'বিষয়'}</div>
    ${extraCols ? `<div class="c-cw">${en ? 'Classwork' : 'পাঠ (C.W)'}</div><div class="c-hw">${en ? 'Homework' : 'H.W / কাজ'}</div>` : `<div class="c-top">${en ? 'Lesson / Topic' : 'আজকের পাঠ'}</div>`}
    <div class="c-ev">${printMode === 'blank' ? (en ? 'Score (1-5)' : 'মূল্যায়ন') : (en ? 'Scores' : 'মূল্যায়ন')}</div>
  </div>` : '';

  const rowsHtml = groups.map(g => renderDayBarHtml(g, printMode, lang) + g.items.map((e, rIdx) => `
    <div class="wp-sub-row ${rIdx % 2 ? 'is-alt' : ''} ${extraCols ? 'is-cw-hw' : ''}">
      <div class="wp-subj-cell c-sub">${subjectBadgeHtml(e.subject)}</div>
      ${extraCols
        ? `<div class="wp-top-cell c-cw">${formatWriteBoxHtml(e, printMode, true, 'cw', lang)}</div><div class="wp-top-cell c-hw">${formatWriteBoxHtml(e, printMode, true, 'hw', lang)}</div>`
        : `<div class="wp-top-cell c-top">${formatWriteBoxHtml(e, printMode, false, 'both', lang)}</div>`}
      <div class="wp-eval-cell c-ev">${renderEvalStackHtml(e, { printMode, lang, gradingCfg })}</div>
    </div>`).join('')).join('');

  return `<div class="wp-pane">${headHtml}<div class="wp-pane-rows">${rowsHtml}</div></div>`;
}

/* ---------- Specialized Renderers for Ways 5, 6, 7, 9 ---------- */

function renderWay5BodyHtml(layout, { printMode, lang, gradingCfg }) {
  const en = lang === 'en';
  const groups = layout.all;
  if (!groups.length) return `<div class="wp-empty-week">${en ? 'No scheduled days' : 'কোনো ক্লাস নির্ধারিত নেই'}</div>`;

  const isOddSplit = groups.length >= 3 && groups.length % 2 === 1;
  const mainGroups = isOddSplit ? groups.slice(0, -1) : groups;
  const oddGroup = isOddSplit ? groups[groups.length - 1] : null;
  const gridCls = mainGroups.length <= 1 ? 'wp-grid-1x1' : (mainGroups.length === 2 ? 'wp-grid-1x2' : (mainGroups.length <= 4 ? 'wp-grid-2x2' : 'wp-grid-3x2'));
  const hasBottomCard = Boolean(oddGroup);
  const topFlexRatio = hasBottomCard ? (mainGroups.length <= 2 ? '1.1' : '2.25') : '1';

  const renderCard = (g, isFullRow = false) => `
    <div class="wp-day-card ${isFullRow ? 'is-odd-wide' : ''} ${!isFullRow && g.items.length === 1 ? 'is-solo-card' : ''}">
      <div class="wp-dc-head">
        <b>${esc(labelBuiltIn(g.dayName))}</b>
        <span>${esc(g.shortDate || '')}${printMode === 'blank' ? (en ? ' · □ Parent' : ' · □ অভি.') : ''}</span>
      </div>
      <div class="wp-dc-body ${isFullRow ? 'is-odd-cards' : ''}">
        ${g.items.map((e, si) => `
          <div class="wp-dc-item ${si % 2 ? 'is-alt' : ''}">
            <div class="wp-subj-cell wp-dc-sub">${subjectBadgeHtml(e.subject)}</div>
            <div class="wp-dc-scores">${renderEvalInlineHtml(e, { printMode, lang, gradingCfg })}</div>
            <div class="wp-dc-write">${formatWriteBoxHtml(e, printMode, false, 'both', lang)}</div>
          </div>
        `).join('')}
      </div>
    </div>`;

  return `<div class="wp-way5-wrap">
    <div class="${gridCls}" style="flex:${topFlexRatio} 1 0;">${mainGroups.map(g => renderCard(g, false)).join('')}</div>
    ${oddGroup ? `<div class="wp-way5-odd-bottom" style="flex:1 1 0;">${renderCard(oddGroup, true)}</div>` : ''}
  </div>`;
}

function renderWay6PaneHtml(groups, { printMode, lang, gradingCfg }) {
  const rowsHtml = groups.map(g => renderDayBarHtml(g, printMode, lang) + g.items.map((e, rIdx) => `
    <div class="wp-w6-row ${rIdx % 2 ? 'is-alt' : ''}">
      <div class="wp-w6-left">
        <div class="wp-subj-cell wp-w6-sub">${subjectBadgeHtml(e.subject)}</div>
        <div class="wp-w6-metrics">${renderEvalStackHtml(e, { printMode, lang, gradingCfg, shortLabels: true })}</div>
      </div>
      <div class="wp-w6-right">${formatWriteBoxHtml(e, printMode, false, 'both', lang)}</div>
    </div>`).join('')).join('');
  return `<div class="wp-pane wp-way6-pane"><div class="wp-pane-rows">${rowsHtml}</div></div>`;
}

function renderWay7BodyHtml(groups, { printMode, lang, gradingCfg }) {
  const en = lang === 'en';
  if (!groups.length) return `<div class="wp-empty-week">${en ? 'No scheduled days' : 'কোনো ক্লাস নির্ধারিত নেই'}</div>`;

  const { ac, hw, at } = evalCriteriaLabels(lang, gradingCfg, true);
  return `<div class="wp-w7-shell">
    <div class="wp-w7-head">
      <div class="w7c-day">${en ? 'Day & Date' : 'দিন ও তারিখ'}</div>
      <div class="w7c-sub">${en ? 'Subject' : 'বিষয়'}</div>
      <div class="w7c-pad">${en ? 'Lesson & Homework' : 'আজকের পাঠ ও বাড়ির কাজ'}</div>
      <div class="w7c-ev">${printMode === 'blank' ? `${esc(ac)} · ${esc(hw)} · ${esc(at)} ${en ? '(1–5)' : '(১–৫)'}` : (en ? 'Scores' : 'মূল্যায়ন')}</div>
    </div>
    <div class="wp-w7-days">
      ${groups.map((g, gi) => {
        const subMeta = [g.shortDate || '', printMode === 'blank' ? (en ? '□P' : '□অভি.') : ''].filter(Boolean).join(' · ');
        return `
        <div class="wp-w7-day-group ${gi % 2 ? 'is-day-alt' : ''} ${g.items.length === 1 ? 'is-solo-day' : ''}" style="flex:${g.items.length} 1 0;">
          <div class="wp-w7-pillar">
            <b>${esc(labelBuiltIn(g.dayName))}</b>
            ${subMeta ? `<span>${esc(subMeta)}</span>` : ''}
          </div>
          <div class="wp-w7-sub-list">
            ${g.items.map((e, si) => `
              <div class="wp-w7-sub-row ${si % 2 ? 'is-alt' : ''}">
                <div class="wp-subj-cell w7c-sub-in">${subjectBadgeHtml(e.subject)}</div>
                <div class="wp-w7-pad">${formatWriteBoxHtml(e, printMode, false, 'both', lang)}</div>
                <div class="wp-w7-scores">${renderEvalInlineHtml(e, { printMode, lang, gradingCfg })}</div>
              </div>`).join('')}
          </div>
        </div>`;
      }).join('')}
    </div>
  </div>`;
}

function renderWay9PaneHtml(groups, { printMode, lang, gradingCfg }) {
  const rowsHtml = groups.map(g => renderDayBarHtml(g, printMode, lang) + g.items.map((e, rIdx) => `
    <div class="wp-w9-row ${rIdx % 2 ? 'is-alt' : ''}">
      <div class="wp-subj-cell wp-w9-sub">${subjectBadgeHtml(e.subject)}</div>
      <div class="wp-w9-main">
        <div class="wp-w9-write">${formatWriteBoxHtml(e, printMode, false, 'both', lang)}</div>
        <div class="wp-w9-score-strip">${renderEvalInlineHtml(e, { printMode, lang, gradingCfg })}</div>
      </div>
    </div>`).join('')).join('');
  return `<div class="wp-pane wp-way9-pane"><div class="wp-pane-rows">${rowsHtml}</div></div>`;
}

/**
 * Builds clean production HTML for a single week block (zero comparison banners or testing clutter).
 */
export function buildCompactWeekBoxHtml({
  weekItem,
  identity,
  profile,
  gradingCfg,
  dayOrder,
  printMode = 'blank',
  perPage = 2,
  layoutWay = 'way1',
  colorMode = 'color',
  skipEmptyDays = true,
  showBranding = true,
  lang = getLang()
}) {
  const en = lang === 'en';
  const wayId = VALID_WAY_IDS.has(layoutWay) ? layoutWay : 'way1';
  const isBw = colorMode === 'bw';

  const layout = buildBalancedDayGroups(weekItem.entries, dayOrder, weekItem.month, weekItem.weekIndex, skipEmptyDays, lang, {
    balanceByWeight: wayId === 'way3'
  });

  const leftSlots = verticalRowSlotsForGroups(layout.left);
  const rightSlots = verticalRowSlotsForGroups(layout.right);
  const topSlots = (layout.left.length || layout.right.length) ? Math.max(leftSlots, rightSlots) : 0;
  const bottomSlots = layout.fullBottom.length ? verticalRowSlotsForGroups(layout.fullBottom) : 0;
  const totalVerticalSlots = wayId === 'way7' ? verticalRowSlotsForGroups(layout.all) : (topSlots + bottomSlots);

  const hasSplit = layout.left.length > 0 && layout.right.length > 0;
  const hasOddBottom = hasSplit && layout.fullBottom.length > 0;
  const m = computePrintBoxMetrics(totalVerticalSlots, { perPage, showBranding, hasOddBottom });

  let bodyHtml = '';
  if (wayId === 'way5') {
    bodyHtml = renderWay5BodyHtml(layout, { printMode, lang, gradingCfg });
  } else if (wayId === 'way7') {
    bodyHtml = renderWay7BodyHtml(layout.all, { printMode, lang, gradingCfg });
  } else {
    const showHead = wayId !== 'way4' && wayId !== 'way10';
    const extraCols = wayId === 'way8';
    const renderHalfPane = groups => {
      if (wayId === 'way6') return renderWay6PaneHtml(groups, { printMode, lang, gradingCfg });
      if (wayId === 'way9') return renderWay9PaneHtml(groups, { printMode, lang, gradingCfg });
      return renderStandardPaneHtml(groups, { printMode, lang, gradingCfg, showHead, extraCols });
    };

    const splitHtml = hasSplit
      ? `<div class="wp-split-grid" style="${bottomSlots > 0 ? `flex:${Math.max(1, topSlots).toFixed(2)} 1 0;` : 'flex:1 1 0;'}">
          ${renderHalfPane(layout.left)}
          ${renderHalfPane(layout.right)}
        </div>`
      : '';

    const bottomHtml = layout.fullBottom.length
      ? `<div class="wp-full-bottom" style="${hasSplit ? `flex:${Math.max(1.15, bottomSlots).toFixed(2)} 0 auto;min-height:${Math.round(bottomSlots * (perPage === 1 ? 11 : 7.5))}mm;` : 'flex:1 1 0;'}">
          ${renderOddFullBottomHtml(layout.fullBottom, { printMode, lang, gradingCfg, extraCols })}
        </div>`
      : (layout.totalDays === 0 ? `<div class="wp-empty-week">${en ? 'No scheduled days in this week' : 'এই সপ্তাহে কোনো ক্লাস নির্ধারিত নেই'}</div>` : '');

    bodyHtml = splitHtml + bottomHtml;
  }

  const safeId = identity || {};
  const safeProf = profile || {};
  const brandName = safeProf.coachingName || safeProf.name || safeId.teacherName || safeId.teacher || '';
  const brandMeta = [showBranding && brandName ? brandName : '', showBranding && safeProf.phone ? safeProf.phone : ''].filter(Boolean).join(' · ');
  const rawGradeStr = String(safeId.grade || '').trim();
  const bnGradeStr = /^\d+$/.test(rawGradeStr) ? num(Number(rawGradeStr)) : rawGradeStr;
  const classTxt = rawGradeStr ? (en ? `Class ${rawGradeStr}` : `শ্রেণি ${bnGradeStr}`) : '';

  const styleVars = [
    `--wp-box-h:${m.boxHeightMm}mm`,
    `--wp-fs:${m.bodyPt}pt`,
    `--wp-head-fs:${m.headPt}pt`,
    `--wp-sub-fs:${m.subPt}pt`,
    `--wp-day-fs:${m.dayPt}pt`
  ].join(';');

  const isUltraDense = totalVerticalSlots >= 12.5;
  return `<article class="wp-week-box wp-${wayId} ${isBw ? 'is-bw' : ''} ${m.perPage === 1 ? 'is-full-a4' : ''} ${isUltraDense ? 'is-ultra-dense' : ''}" style="${styleVars}" data-week-box="${esc(weekItem.weekKey)}" data-way="${wayId}" data-bw="${isBw ? '1' : '0'}">
    <header class="wp-box-head">
      <div class="wp-head-left">
        ${brandMeta ? `<span class="wp-brand-line">${esc(brandMeta)}</span>` : ''}
        <div class="wp-student-line"><strong>${esc(safeId.name || '—')}</strong>${classTxt ? ` <span>(${esc(classTxt)})</span>` : ''}</div>
      </div>
      <div class="wp-head-right">
        <strong>${esc(weekItem.title)}</strong>
        <span>${esc(weekItem.rangeText)}${printMode === 'blank' ? (en ? ' · Offline Sheet' : ' · অফলাইন শিট') : ''}</span>
      </div>
    </header>
    <div class="wp-box-body">${bodyHtml}</div>
    ${showBranding ? `<footer class="wp-box-foot"><span>${esc(safeProf.address || (en ? 'Weekly Progress Sheet' : 'সাপ্তাহিক অগ্রগতি শিট'))}</span><span class="wp-sig">${esc(safeProf.signatureLabel || (en ? 'Teacher Signature' : 'শিক্ষকের স্বাক্ষর'))}: ________________</span></footer>` : ''}
  </article>`;
}

/**
 * Centered dynamic per-subject linear-fit engine:
 * Keeps equal allotted box dimensions unchanged while scaling each subject label up (to fill short gaps like "গণিত" / "Math")
 * or down cleanly (so long names like "বাংলাদেশ ও বিশ্বপরিচয়" fit inside 2–3 centered lines without overflow).
 */
export function fitSubjectLabels(rootEl) {
  if (!rootEl) return;
  const spans = [...rootEl.querySelectorAll('.wp-subj-fit')];
  if (!spans.length) return;

  spans.forEach(span => {
    const cell = span.closest('.wp-subj-cell');
    if (!cell) return;
    const availW = Math.max(12, cell.clientWidth - 4);
    const availH = Math.max(10, cell.clientHeight - 2);
    if (availW <= 12 || availH <= 10) return;

    const text = (span.textContent || '').trim();
    const isAsciiOnly = /^[\x20-\x7E]+$/.test(text);
    const allowSingleLine = text.length <= 7;

    span.style.letterSpacing = '0px';
    span.style.whiteSpace = allowSingleLine ? 'nowrap' : 'normal';
    span.style.maxWidth = `${availW}px`;

    // Binary search largest readable pt font that fits strictly inside allotted width & height
    let lo = 5.8;
    let hi = Math.min(18.5, Math.max(9.5, availH * 0.56));
    let best = lo;

    for (let iter = 0; iter < 8; iter++) {
      const mid = (lo + hi) / 2;
      span.style.fontSize = `${mid.toFixed(2)}pt`;
      const wOk = span.scrollWidth <= availW + 0.5;
      const hOk = span.scrollHeight <= availH + 0.5;
      if (wOk && hOk) {
        best = mid;
        lo = mid;
      } else {
        hi = mid;
      }
    }
    span.style.fontSize = `${best.toFixed(2)}pt`;

    // For short ASCII names (e.g. "Math"), gentle centered letter spacing cleanly fills leftover side margin;
    // keep Bengali/Indic scripts at 0 spacing so Hind Siliguri vowel signs & conjuncts never detach.
    if (isAsciiOnly && allowSingleLine && span.scrollWidth < availW * 0.72) {
      span.style.letterSpacing = '0.06em';
      if (span.scrollWidth > availW) span.style.letterSpacing = '0px';
    }
  });
}

/**
 * Renders complete A4 page containers (max 2 weeks per portrait A4 page; single-page selection emits zero trailing breaks).
 */
export function buildCompactPrintDocumentHtml(opts) {
  const { weekItems = [], perPage = 2, colorMode = 'color' } = opts;
  const cap = perPage === 1 ? 1 : 2;
  const bwCls = colorMode === 'bw' ? 'is-bw' : '';
  const pages = [];
  for (let i = 0; i < weekItems.length; i += cap) {
    pages.push(weekItems.slice(i, i + cap));
  }
  return pages.map((pair, pIdx) => {
    const pageClass = cap === 1 ? 'is-single-full-page' : (pair.length === 1 ? 'is-half-page' : 'is-full-page');
    const isLastPage = pIdx === pages.length - 1;
    const boxes = pair.map((item, idx) => {
      const html = buildCompactWeekBoxHtml({ ...opts, weekItem: item, perPage: cap });
      if (idx === 0 && pair.length === 2) {
        return `${html}<div class="wp-cut-line ${bwCls}" aria-hidden="true"><span>✂ - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -</span></div>`;
      }
      return html;
    }).join('');
    return `<section class="wp-a4-page ${pageClass} ${isLastPage ? 'is-last-page' : ''}" data-print-page="${pIdx + 1}"><div class="wp-a4-inner">${boxes}</div></section>`;
  }).join('');
}

function mountPrintSheetToDom(html) {
  document.getElementById('wsPrintSheet')?.remove();
  document.getElementById('wsPrintPageStyle')?.remove();

  const style = document.createElement('style');
  style.id = 'wsPrintPageStyle';
  style.textContent = '@media print { @page { size: A4 portrait; margin: 2.5mm; } }';
  document.head.appendChild(style);

  const sheet = document.createElement('div');
  sheet.id = 'wsPrintSheet';
  sheet.className = 'ws-print-sheet-root';
  sheet.innerHTML = html;

  // Temporarily lay out offscreen at exact A4 print width so fitSubjectLabels measures real boxes before printing
  sheet.style.cssText = 'display:block;position:fixed;left:-9999px;top:0;width:205mm;visibility:hidden;pointer-events:none;';
  document.body.appendChild(sheet);
  fitSubjectLabels(sheet);
  sheet.removeAttribute('style');
  return sheet;
}

/**
 * Opens the interactive 10-Way Balanced Weekly Report Print Studio Modal.
 */
export function openWeeklyPrintModal({
  store,
  identity,
  activeMonth,
  activeWeekKey,
  dayOrder = ['শনিবার', 'রবিবার', 'সোমবার', 'মঙ্গলবার', 'বুধবার', 'বৃহস্পতিবার', 'শুক্রবার'],
  onToast = null
} = {}) {
  let dialogEl = document.getElementById('wsPrintModalDialog');
  if (!dialogEl) {
    dialogEl = document.createElement('dialog');
    dialogEl.id = 'wsPrintModalDialog';
    dialogEl.className = 'ws-print-dialog';
    document.body.appendChild(dialogEl);
  }
  const lang = getLang();
  const en = lang === 'en';
  const profile = readTeacherProfile();
  const gradingCfg = loadGradingConfig();
  const saved = readPrintPrefs();

  let layoutWay = saved.layoutWay;
  let colorMode = saved.colorMode;
  let printMode = saved.printMode;
  let skipEmptyDays = saved.skipEmptyDays;
  let showBranding = saved.showBranding;
  let zoomActual = false;

  const estimateSlotsForWay = (entries, wayId) => {
    const layout = buildBalancedDayGroups(entries, dayOrder, activeMonth, 0, skipEmptyDays, lang, {
      balanceByWeight: wayId === 'way3'
    });
    if (wayId === 'way7') return Math.max(2, verticalRowSlotsForGroups(layout.all));
    const topS = (layout.left.length || layout.right.length) ? Math.max(verticalRowSlotsForGroups(layout.left), verticalRowSlotsForGroups(layout.right)) : 0;
    const botS = layout.fullBottom.length ? verticalRowSlotsForGroups(layout.fullBottom) : 0;
    return Math.max(2, topS + botS);
  };

  const initSlots = estimateSlotsForWay((store?.data?.weeks?.[activeWeekKey]) || [], layoutWay);
  let perPage = initSlots > 13 ? 1 : 2;
  let weekCount = perPage === 1 ? 1 : 2;

  const persistPrefs = () => savePrintPrefs({ layoutWay, colorMode, printMode, skipEmptyDays, showBranding });

  const getWeekItems = () => resolveWeeksToPrint({
    month: activeMonth,
    activeWeekKey,
    dayOrder,
    weekCount,
    storeData: store?.data || {}
  });

  const computeHtml = weekItems => buildCompactPrintDocumentHtml({
    weekItems,
    identity,
    profile,
    gradingCfg,
    dayOrder,
    printMode,
    perPage,
    layoutWay,
    colorMode,
    skipEmptyDays,
    showBranding,
    lang
  });

  let restored = false;
  let exitBar = null;
  let onFocusRestore = null;

  const cleanupPrintDom = () => {
    if (restored) return;
    restored = true;
    window.removeEventListener('afterprint', cleanupPrintDom);
    if (onFocusRestore) window.removeEventListener('focus', onFocusRestore);
    exitBar?.remove();
    document.body.classList.remove('ws-print-studio-active');
    document.getElementById('wsPrintSheet')?.remove();
    document.getElementById('wsPrintPageStyle')?.remove();
  };

  const executePrint = () => {
    const items = getWeekItems();
    if (!items.length) return;
    restored = false;
    persistPrefs();
    const html = computeHtml(items);
    mountPrintSheetToDom(html);
    document.body.classList.add('ws-print-studio-active');
    dialogEl.close();
    window.addEventListener('afterprint', cleanupPrintDom);
    const isNativePrint = typeof globalThis.SPTAndroidBridge?.printPage === 'function';
    if (isNativePrint) {
      exitBar = document.createElement('div');
      exitBar.className = 'wp-android-exit-bar no-print';
      exitBar.innerHTML = `<span>🖨️ ${en ? 'Print / PDF view active' : 'প্রিন্ট / PDF মোড চালু আছে'}</span><button type="button" class="wp-btn-pri" id="wpExitNativeBtn">✓ ${en ? 'Done printing' : 'স্বাভাবিক ভিউয়ে ফিরুন'}</button>`;
      document.body.appendChild(exitBar);
      exitBar.querySelector('#wpExitNativeBtn').onclick = cleanupPrintDom;
      onFocusRestore = () => setTimeout(cleanupPrintDom, 450);
      requestAnimationFrame(() => requestAnimationFrame(() => {
        window.print();
        setTimeout(() => {
          if (!restored && onFocusRestore) window.addEventListener('focus', onFocusRestore, { once: true });
        }, 900);
      }));
      return;
    }
    requestAnimationFrame(() => requestAnimationFrame(() => {
      window.print();
      setTimeout(() => cleanupPrintDom(), 1200);
    }));
  };

  const scalePreviewPages = () => {
    const scrollEl = dialogEl.querySelector('#wpPreviewScroll');
    const stageEl = dialogEl.querySelector('#wpPreviewStage');
    if (!scrollEl || !stageEl) return;
    fitSubjectLabels(stageEl);

    const pages = [...stageEl.querySelectorAll('.wp-a4-page')];
    const availW = Math.max(240, scrollEl.clientWidth - 20);
    pages.forEach(page => {
      const naturalW = page.offsetWidth || 775;
      const naturalH = page.offsetHeight || (perPage === 1 ? 1102 : 552);
      const scale = zoomActual ? 1 : Math.min(1, Math.max(0.32, availW / naturalW));
      let wrapper = page.parentElement;
      if (!wrapper || !wrapper.classList.contains('wp-preview-fit')) {
        wrapper = document.createElement('div');
        wrapper.className = 'wp-preview-fit';
        page.parentNode.insertBefore(wrapper, page);
        wrapper.appendChild(page);
      }
      if (scale < 0.995) {
        page.style.transform = `scale(${scale.toFixed(4)})`;
        page.style.transformOrigin = 'top left';
        wrapper.style.width = `${Math.round(naturalW * scale)}px`;
        wrapper.style.height = `${Math.round(naturalH * scale)}px`;
        wrapper.style.overflow = 'hidden';
      } else {
        page.style.transform = '';
        page.style.transformOrigin = '';
        wrapper.style.width = `${naturalW}px`;
        wrapper.style.height = 'auto';
        wrapper.style.overflow = 'visible';
      }
    });
  };

  let moreOptionsOpen = false;
  let railScrollLeft = 0;

  const renderModal = () => {
    const prevRail = dialogEl.querySelector('.wp-way-rail');
    if (prevRail) railScrollLeft = prevRail.scrollLeft;
    const prevDetails = dialogEl.querySelector('.wp-more-drawer');
    if (prevDetails) moreOptionsOpen = prevDetails.open;

    persistPrefs();
    const weekItems = getWeekItems();
    const hasWeeks = weekItems.length > 0;
    const sheetHtml = hasWeeks
      ? computeHtml(weekItems)
      : `<div class="wp-empty-week">${en ? 'No printable weeks found in this month. Add a month or week first.' : 'এই মাসে প্রিন্ট করার মতো কোনো সপ্তাহ পাওয়া যায়নি। আগে একটি মাস বা সপ্তাহ তৈরি করুন।'}</div>`;
    const maxSlots = hasWeeks ? Math.max(2, ...weekItems.map(it => estimateSlotsForWay(it.entries, layoutWay))) : 4;
    const hasAnyOddBottom = hasWeeks && weekItems.some(it => {
      const ly = buildBalancedDayGroups(it.entries, dayOrder, it.month, it.weekIndex, skipEmptyDays, lang, { balanceByWeight: layoutWay === 'way3' });
      return ly.left.length > 0 && ly.fullBottom.length > 0;
    });
    const halfMetrics = computePrintBoxMetrics(maxSlots, { perPage: 2, showBranding, hasOddBottom: hasAnyOddBottom });
    const fullMetrics = computePrintBoxMetrics(maxSlots, { perPage: 1, showBranding, hasOddBottom: hasAnyOddBottom });
    const showDensityWarn = hasWeeks && perPage === 2 && halfMetrics.tooDenseForHalf;
    const curWayMeta = PRINT_LAYOUT_WAYS.find(w => w.id === layoutWay) || PRINT_LAYOUT_WAYS[0];

    const segBtn = (attr, val, cur, label) =>
      `<button type="button" class="wp-opt-btn ${String(cur) === String(val) ? 'active' : ''}" data-${attr}="${val}">${esc(label)}</button>`;

    const wayButtonsHtml = PRINT_LAYOUT_WAYS.map(w => `
      <button type="button" class="wp-way-chip ${layoutWay === w.id ? 'active' : ''}" data-wp-way="${w.id}">
        <b>${en ? w.numEn : w.numBn}</b><span>${esc(en ? w.nameEn : w.nameBn)}</span>
      </button>
    `).join('');

    const warnBanner = showDensityWarn
      ? `<div class="wp-density-warn" role="status">
          <div>
            <strong>⚠️ ${en ? 'Very dense weekly routine' : 'সপ্তাহে অতিরিক্ত ক্লাস থাকায় ঘর ঘন হচ্ছে'}</strong>
            <p>${en
              ? `2 weeks on 1 A4 reduces text (~${halfMetrics.bodyPt}pt). Try Full Ledger (Way 7) or 1 Week / Page!`
              : `১ পাতায় ২ সপ্তাহ রাখলে ঘর কিছুটা ঘন (${num(halfMetrics.bodyPt)}pt) হচ্ছে। ১ সপ্তাহ/পাতা বা উপায় ৭ (পূর্ণ লেজার) বেছে নিতে পারেন।`}</p>
          </div>
          <button type="button" class="wp-switch-big-btn" data-wp-use-full-a4>✨ ${en ? `1/Page (${fullMetrics.bodyPt}pt)` : '১ সপ্তাহ / পাতা'}</button>
        </div>`
      : '';

    const pageSummaryBadge = en
      ? `Way ${curWayMeta.numEn}: ${curWayMeta.nameEn} · ${colorMode === 'bw' ? 'B&W' : 'Color'} · ${perPage === 1 ? '1/Page' : '2/Page'}`
      : `উপায় ${curWayMeta.numBn}: ${curWayMeta.nameBn} · ${colorMode === 'bw' ? 'সাদাকালো' : 'রঙিন'} · ${perPage === 1 ? '১/পাতা' : '২/পাতা'}`;

    dialogEl.innerHTML = `<section class="wp-modal-card wp-preview-first">
      <header class="wp-modal-head">
        <div>
          <p>🖨 ${en ? '10-Way Smart Print Studio' : '১০-ধরনের স্মার্ট প্রিন্ট স্টুডিও'}</p>
          <h2>${esc(pageSummaryBadge)}</h2>
        </div>
        <div class="wp-head-actions">
          <button type="button" class="wp-btn-pri compact" id="wpTopPrintBtn" ${hasWeeks ? '' : 'disabled'}>🖨 ${en ? 'Print' : 'প্রিন্ট'}</button>
          <button type="button" class="wp-close-x" data-wp-close aria-label="${en ? 'Close' : 'বন্ধ'}">×</button>
        </div>
      </header>

      <div class="wp-preview-shell is-hero">
        <div class="wp-preview-bar">
          <span>${esc(en ? 'Live A4 Preview' : 'লাইভ A4 প্রিভিউ')}</span>
          <button type="button" class="wp-zoom-btn" id="wpZoomToggleBtn">${zoomActual ? (en ? '🔍 Fit Width' : '🔍 স্ক্রিনে মাপান') : (en ? '🔍 100% Size' : '🔍 আসল সাইজ')}</button>
        </div>
        <div class="wp-preview-scroll" id="wpPreviewScroll">
          <div class="wp-preview-stage" id="wpPreviewStage">${sheetHtml}</div>
        </div>
      </div>

      ${warnBanner}

      <div class="wp-controls-compact">
        <div class="wp-ctrl-group">
          <label>${en ? 'Format Presets (Swipe 1–10)' : 'ফরম্যাট ধরন (ডানে-বামে সোয়াইপ ১–১০)'}</label>
          <div class="wp-way-rail">${wayButtonsHtml}</div>
        </div>

        <div class="wp-quick-strip">
          <div class="wp-seg-group" aria-label="${en ? 'Print Color Mode' : 'প্রিন্টের রঙ'}">
            ${segBtn('wp-color', 'color', colorMode, en ? '🎨 Color' : '🎨 রঙিন')}
            ${segBtn('wp-color', 'bw', colorMode, en ? '⬛ B&W' : '⬛ সাদাকালো')}
          </div>
          <div class="wp-seg-group" aria-label="${en ? 'Sheet Type' : 'শিটের ধরন'}">
            ${segBtn('wp-mode', 'blank', printMode, en ? '✏️ Blank' : '✏️ ফাঁকা')}
            ${segBtn('wp-mode', 'filled', printMode, en ? '📄 Filled' : '📄 সম্পন্ন')}
          </div>
          <div class="wp-seg-group" aria-label="${en ? 'Weeks Per Page' : 'প্রতি পাতায় সপ্তাহ'}">
            ${segBtn('wp-perpage', '1', perPage, en ? `1/A4` : `১/পাতা`)}
            ${segBtn('wp-perpage', '2', perPage, en ? `2/A4` : `২/পাতা`)}
          </div>
          <div class="wp-seg-group" aria-label="${en ? 'Weeks Count' : 'মোট সপ্তাহ'}">
            ${segBtn('wp-count', '1', weekCount, en ? '1W' : '১ সপ্তাহ')}
            ${segBtn('wp-count', '2', weekCount, en ? '2W' : '২ সপ্তাহ')}
            ${segBtn('wp-count', '4', weekCount, en ? '4W' : '৪ সপ্তাহ')}
          </div>
        </div>

        <details class="wp-more-drawer" ${moreOptionsOpen ? 'open' : ''}>
          <summary>${en ? '⚙️ More Print Options' : '⚙️ আরো অপশন (বন্ধ দিন ও স্বাক্ষর)'}</summary>
          <div class="wp-ctrl-checks">
            <label><input type="checkbox" id="wpSkipEmpty" ${skipEmptyDays ? 'checked' : ''}> <span>${en ? 'Skip off-days & auto-balance even/odd' : 'বন্ধ দিন বাদ দিয়ে জোড়-বিজোড় সুষম সাজান'}</span></label>
            <label><input type="checkbox" id="wpShowBrand" ${showBranding ? 'checked' : ''}> <span>${en ? 'Header & signature' : 'শিক্ষক/প্রতিষ্ঠান ও স্বাক্ষর'}</span></label>
          </div>
        </details>
      </div>

      <footer class="wp-modal-foot">
        <button type="button" class="wp-btn-sec" data-wp-close>${en ? 'Cancel' : 'বাতিল'}</button>
        <button type="button" class="wp-btn-pri" id="wpPrintNowBtn" ${hasWeeks ? '' : 'disabled'}>🖨 ${en ? 'Print / Save PDF' : 'প্রিন্ট / PDF সেভ করুন'}</button>
      </footer>
    </section>`;

    dialogEl.querySelectorAll('[data-wp-close]').forEach(b => { b.onclick = () => dialogEl.close(); });
    dialogEl.querySelectorAll('[data-wp-way]').forEach(b => {
      b.onclick = () => { layoutWay = b.getAttribute('data-wp-way'); renderModal(); };
    });
    dialogEl.querySelectorAll('[data-wp-color]').forEach(b => {
      b.onclick = () => { colorMode = b.getAttribute('data-wp-color') === 'bw' ? 'bw' : 'color'; renderModal(); };
    });
    dialogEl.querySelectorAll('[data-wp-mode]').forEach(b => {
      b.onclick = () => { printMode = b.getAttribute('data-wp-mode') === 'filled' ? 'filled' : 'blank'; renderModal(); };
    });
    dialogEl.querySelectorAll('[data-wp-perpage]').forEach(b => {
      b.onclick = () => {
        perPage = Number(b.getAttribute('data-wp-perpage')) === 1 ? 1 : 2;
        if (perPage === 1 && weekCount === 4) weekCount = 1;
        renderModal();
      };
    });
    dialogEl.querySelectorAll('[data-wp-count]').forEach(b => {
      b.onclick = () => {
        const c = Number(b.getAttribute('data-wp-count'));
        weekCount = c === 4 ? 4 : c === 2 ? 2 : 1;
        renderModal();
      };
    });
    dialogEl.querySelector('[data-wp-use-full-a4]')?.addEventListener('click', () => {
      perPage = 1;
      renderModal();
    });
    dialogEl.querySelector('#wpZoomToggleBtn')?.addEventListener('click', () => {
      zoomActual = !zoomActual;
      renderModal();
    });
    const skipChk = dialogEl.querySelector('#wpSkipEmpty');
    if (skipChk) skipChk.onchange = () => { skipEmptyDays = skipChk.checked; renderModal(); };
    const brandChk = dialogEl.querySelector('#wpShowBrand');
    if (brandChk) brandChk.onchange = () => { showBranding = brandChk.checked; renderModal(); };

    const handlePrintTrigger = btn => {
      setButtonLoading(btn, true, en ? ' Preparing…' : ' প্রস্তুত…');
      onToast?.(en ? 'Opening A4 print view…' : 'A4 প্রিন্ট প্রস্তুত হচ্ছে…');
      requestAnimationFrame(() => {
        try { executePrint(); }
        finally { setTimeout(() => setButtonLoading(btn, false), 550); }
      });
    };

    dialogEl.querySelector('#wpPrintNowBtn')?.addEventListener('click', e => handlePrintTrigger(e.currentTarget));
    dialogEl.querySelector('#wpTopPrintBtn')?.addEventListener('click', e => handlePrintTrigger(e.currentTarget));

    const nextRail = dialogEl.querySelector('.wp-way-rail');
    if (nextRail) {
      nextRail.scrollLeft = railScrollLeft;
      const activeChip = nextRail.querySelector('.wp-way-chip.active');
      if (activeChip && !railScrollLeft) {
        activeChip.scrollIntoView?.({ behavior: isLiteMotion() ? 'auto' : 'smooth', block: 'nearest', inline: 'center' });
      }
    }

    requestAnimationFrame(() => scalePreviewPages());
  };

  renderModal();
  if (!dialogEl.open) dialogEl.showModal();
  return dialogEl;
}
