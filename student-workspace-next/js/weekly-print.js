/**
 * Weekly Report Editorial 2-Column Print Studio (Full-A4 & Half-A4 Max-2-Per-Page)
 * - Even active days (2, 4, 6): split symmetrically into Left (50%) & Right (50%) panes (3+3 for 6-day schedules).
 * - Odd active days (3, 5, 7): balance (N-1)/2 days on Left & Right, plus the final odd day full-width (100%) below.
 * - Day labels sit horizontally in clean tinted sub-header bars so Bangla day names never collapse or overlap subjects.
 * - Strict single-page A4 safety budgets (131mm per Half-A4 / 266mm per Full-A4 + 4.5mm narrow margin) prevent 2nd-page spillover.
 */
import { bi, labelBuiltIn, num } from './i18n.js?v=stage2-3';
import { getDayIsoForMonthWeek, resolveMonthWeekStarts, formatShortDayDate, formatMonthName } from '../../js/calendar-utils.js';
import { getEvalCriterionLabel, loadGradingConfig } from '../../js/grading-config.js';
import { concernLabels } from '../../js/guardian-report-html.js';

const DASHBOARD_STORAGE_KEY = 'spt-dashboard-v5-data';

function esc(v) {
  return String(v ?? '').replace(/[&<>'"]/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
  }[c]));
}

function readTeacherProfile() {
  try {
    const raw = JSON.parse(localStorage.getItem(DASHBOARD_STORAGE_KEY) || 'null');
    return raw?.profile || {};
  } catch {
    return {};
  }
}

function currentLang() {
  return localStorage.getItem('spt-language-v1') === 'en' ? 'en' : 'bn';
}

function dayDateRangeText(month, weekIdx, dayOrder, lang) {
  if (!month) return '';
  const starts = resolveMonthWeekStarts(month);
  const wStart = starts?.[weekIdx];
  if (!wStart) return '';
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
  const lang = currentLang();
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

  if (weekCount === 1) {
    return [buildWeekItem(idx)];
  }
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
 * Organizes a week's days cleanly:
 * - Splits even day counts evenly across Left & Right halves.
 * - For odd day counts >= 3 (e.g., 5 or 7 days), balances (N-1)/2 days on Left & Right and spans the final odd day full-width across bottom.
 */
export function buildBalancedDayGroups(entries, dayOrder, month, weekIndex, skipEmptyDays, lang) {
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
    return { left: [], right: [], fullBottom: groups, totalDays: groups.length };
  }
  if (groups.length % 2 === 1) {
    const half = (groups.length - 1) / 2;
    return {
      left: groups.slice(0, half),
      right: groups.slice(half, half * 2),
      fullBottom: [groups[groups.length - 1]],
      totalDays: groups.length
    };
  }
  const half = groups.length / 2;
  return {
    left: groups.slice(0, half),
    right: groups.slice(half),
    fullBottom: [],
    totalDays: groups.length
  };
}

function verticalRowSlotsForGroups(groups) {
  // Each day contributes 1 compact day-header bar (~0.42 subject rows) + N subject rows
  return groups.reduce((sum, g) => sum + 0.45 + g.items.length, 0);
}

/**
 * Computes optimal box-filling font & spacing metrics using vertical stack slots (not raw unsplit subject count!).
 */
export function computePrintBoxMetrics(verticalSlots, { perPage = 2, showBranding = true, hasOddBottom = false } = {}) {
  const cap = perPage === 1 ? 1 : 2;
  // Safe single-page physical height targets preventing 2nd-page breaks across browsers & Android PDF
  const boxHeightMm = cap === 1 ? 266 : 131;
  const chromeMm = (showBranding ? 15.5 : 10.5) + (hasOddBottom ? 10.4 : 5.2); // header + foot + 1 or 2 theads
  const bodyBudgetMm = boxHeightMm - chromeMm; // ~105..110mm (Half-A4) | ~240..245mm (Full-A4)
  const slots = Math.max(1.5, Number(verticalSlots) || 4);
  const rawRowMm = bodyBudgetMm / slots;
  const minRowMm = cap === 1 ? 11.0 : 8.4;
  const rowH = Number(Math.max(minRowMm, Math.floor(rawRowMm * 10) / 10).toFixed(1));

  // Scale text cleanly up to fill cell space while capping eval-strip height strictly below rowH
  const bodyPt = Number(Math.min(cap === 1 ? 13.0 : 12.2, Math.max(8.5, 5.2 + rowH * 0.34)).toFixed(1));
  const headPt = Number(Math.min(13.8, Math.max(9.8, bodyPt + 1.0)).toFixed(1));
  const subPt = Number(Math.max(7.6, bodyPt - 1.1).toFixed(1));
  const dayPt = Number(Math.min(12.2, Math.max(8.4, bodyPt - 0.3)).toFixed(1));

  // Keep 3 evaluation rows safely <= (rowH - 1.4mm) so Acad/HW/Atten NEVER vertically clip even inside 10mm rows
  const maxEvalRowMm = Math.max(2.35, Math.min(4.4, (rowH - 1.2) / 3));
  const circMm = Number(Math.max(2.35, Math.min(4.3, maxEvalRowMm - 0.25)).toFixed(2));
  const evalFsPt = Number(Math.max(5.8, Math.min(9.5, maxEvalRowMm * 2.15)).toFixed(1));
  const blankLines = rowH >= 20 ? 3 : (rowH >= 10.5 ? 2 : 1);
  const tooDenseForHalf = cap === 2 && rawRowMm < 8.8;

  return {
    perPage: cap,
    boxHeightMm,
    rowH,
    bodyPt,
    headPt,
    subPt,
    dayPt,
    circMm,
    evalFsPt,
    blankLines,
    tooDenseForHalf
  };
}

function renderPaneTableHtml({
  groups,
  isFullWidth,
  printMode,
  lang,
  gradingCfg,
  blankLinesCount,
  isCompactRows
}) {
  const en = lang === 'en';
  const acLbl = getEvalCriterionLabel('academic', lang, true, gradingCfg);
  const hwLbl = getEvalCriterionLabel('homework', lang, true, gradingCfg);
  const atLbl = getEvalCriterionLabel('attention', lang, true, gradingCfg);
  const circleNumbers = `<span class="wp-nums"><span>1</span><span>2</span><span>3</span><span>4</span><span>5</span></span>`;
  const blankLinesHtml = Array.from({ length: blankLinesCount }, () => '<div class="wp-blank-line"></div>').join('');
  const colSpan = isFullWidth ? 4 : 3;

  const bodyHtml = groups.map(g => {
    const times = [...new Set(g.items.map(x => x.time).filter(Boolean))].join(' / ');
    const dayHeaderRow = `<tr class="wp-day-strip-row"><td colspan="${colSpan}"><div class="wp-day-strip"><b>${esc(labelBuiltIn(g.dayName))}</b>${g.shortDate ? ` <span>· ${esc(g.shortDate)}</span>` : ''}${times ? ` <em>· 🕒 ${esc(times)}</em>` : ''}${printMode === 'blank' ? `<span class="wp-day-gcheck">□ ${en ? 'Parent' : 'অভি.'}</span>` : ''}</div></td></tr>`;

    const subjectRows = g.items.map((e, rIdx) => {
      const subjHtml = e.subject ? esc(labelBuiltIn(e.subject)) : '—';
      let topicCellHtml = blankLinesHtml;
      let evalCellHtml = `
        <div class="wp-circle-row is-m-acad"><b>${esc(acLbl)}</b>${circleNumbers}</div>
        <div class="wp-circle-row is-m-hw"><b>${esc(hwLbl)}</b>${circleNumbers}</div>
        <div class="wp-circle-row is-m-att"><b>${esc(atLbl)}</b>${circleNumbers}</div>`;

      const concerns = concernLabels(e.statuses || [], lang);
      const commentTxt = [concerns.join(', '), e.comment].filter(Boolean).join(' · ');

      if (printMode === 'filled') {
        const subs = Array.isArray(e.subtopics) && e.subtopics.length
          ? `<div class="wp-fill-subs">${e.subtopics.map(s => `<span>${esc(s)}</span>`).join('')}</div>`
          : '';
        const inlineNote = !isFullWidth && (commentTxt || e.notifyGuardian)
          ? `<div class="wp-fill-note-inline">${esc(commentTxt || '')}${e.notifyGuardian ? ' 🔔' : ''}</div>`
          : '';
        topicCellHtml = `<div class="wp-fill-topic">${esc(e.topic || '—')}</div>${subs}${inlineNote}`;
        const fmtScore = v => (typeof v === 'number' ? `${en ? v : num(v)}/${en ? 5 : '৫'}` : '—');
        evalCellHtml = `
          <div class="wp-fill-row is-m-acad"><b>${esc(acLbl)}</b><span>${fmtScore(e.academic)}</span></div>
          <div class="wp-fill-row is-m-hw"><b>${esc(hwLbl)}</b><span>${fmtScore(e.homework)}</span></div>
          <div class="wp-fill-row is-m-att"><b>${esc(atLbl)}</b><span>${fmtScore(e.attention)}</span></div>`;
      }

      const extraNoteTd = isFullWidth
        ? `<td class="wp-note-td">${printMode === 'filled' ? `<div class="wp-fill-note">${esc(commentTxt || '—')}${e.notifyGuardian ? ' 🔔' : ''}</div>` : blankLinesHtml}</td>`
        : '';

      return `<tr class="wp-data-row ${rIdx % 2 === 1 ? 'is-alt-row' : ''}"><td class="wp-subj-td">${subjHtml}</td><td class="wp-topic-td">${topicCellHtml}</td><td class="wp-eval-td">${evalCellHtml}</td>${extraNoteTd}</tr>`;
    }).join('');

    return dayHeaderRow + subjectRows;
  }).join('');

  return `<div class="wp-pane ${isFullWidth ? 'is-full-pane' : 'is-half-pane'} ${isCompactRows ? 'is-compact-pane' : ''}">
    <table class="wp-tbl">
      <thead>
        <tr>
          <th class="col-subj">${en ? 'Subject' : 'বিষয়'}</th>
          <th class="col-topic">${en ? 'Lesson / Topic' : 'আজকের পাঠ'}</th>
          <th class="col-eval">${printMode === 'blank' ? (en ? 'Score (1-5)' : 'মূল্যায়ন (১–৫)') : (en ? 'Scores' : 'মূল্যায়ন')}</th>
          ${isFullWidth ? `<th class="col-note">${en ? 'Note' : 'মন্তব্য'}</th>` : ''}
        </tr>
      </thead>
      <tbody>${bodyHtml}</tbody>
    </table>
  </div>`;
}

/**
 * Builds HTML for a single week block with balanced Left/Right halves + optional Odd-Day full-width bottom.
 */
export function buildCompactWeekBoxHtml({
  weekItem,
  identity,
  profile,
  gradingCfg,
  dayOrder,
  printMode = 'blank',
  perPage = 2,
  skipEmptyDays = true,
  showBranding = true,
  lang = currentLang()
}) {
  const en = lang === 'en';
  const layout = buildBalancedDayGroups(weekItem.entries, dayOrder, weekItem.month, weekItem.weekIndex, skipEmptyDays, lang);
  const leftSlots = verticalRowSlotsForGroups(layout.left);
  const rightSlots = verticalRowSlotsForGroups(layout.right);
  const topSlots = (layout.left.length || layout.right.length) ? Math.max(leftSlots, rightSlots) : 0;
  const bottomSlots = layout.fullBottom.length ? verticalRowSlotsForGroups(layout.fullBottom) : 0;
  const totalVerticalSlots = topSlots + bottomSlots;

  const hasSplit = layout.left.length > 0 && layout.right.length > 0;
  const hasOddBottom = hasSplit && layout.fullBottom.length > 0;
  const m = computePrintBoxMetrics(totalVerticalSlots, { perPage, showBranding, hasOddBottom });

  const rowHeightEst = topSlots > 0 ? m.rowH : m.rowH;
  const denseCls = m.perPage === 1 ? 'is-full-a4' : (totalVerticalSlots > 9 ? 'is-compact-rows' : '');

  const splitHtml = hasSplit
    ? `<div class="wp-split-grid" style="${bottomSlots > 0 ? `flex:${Math.max(1, topSlots).toFixed(2)} 1 0;` : 'flex:1 1 auto;'}">
        ${renderPaneTableHtml({ groups: layout.left, isFullWidth: false, printMode, lang, gradingCfg, blankLinesCount: m.blankLines, isCompactRows: totalVerticalSlots > 9 })}
        ${renderPaneTableHtml({ groups: layout.right, isFullWidth: false, printMode, lang, gradingCfg, blankLinesCount: m.blankLines, isCompactRows: totalVerticalSlots > 9 })}
      </div>`
    : '';

  const bottomHtml = layout.fullBottom.length
    ? `<div class="wp-full-bottom" style="${hasSplit ? `flex:${Math.max(0.8, bottomSlots).toFixed(2)} 1 0;` : 'flex:1 1 auto;'}">
        ${renderPaneTableHtml({ groups: layout.fullBottom, isFullWidth: true, printMode, lang, gradingCfg, blankLinesCount: m.blankLines, isCompactRows: totalVerticalSlots > 9 })}
      </div>`
    : (layout.totalDays === 0 ? `<div class="wp-empty-week">${en ? 'No scheduled days in this week' : 'এই সপ্তাহে কোনো ক্লাস নির্ধারিত নেই'}</div>` : '');

  const brandName = profile.coachingName || profile.name || identity.teacherName || '';
  const brandMeta = [showBranding && brandName ? brandName : '', showBranding && profile.phone ? profile.phone : ''].filter(Boolean).join(' · ');
  const rawGradeStr = String(identity.grade || '').trim();
  const bnGradeStr = /^\d+$/.test(rawGradeStr) ? num(Number(rawGradeStr)) : rawGradeStr;
  const classTxt = rawGradeStr ? (en ? `Class ${rawGradeStr}` : `শ্রেণি ${bnGradeStr}`) : '';

  const styleVars = [
    `--wp-box-h:${m.boxHeightMm}mm`,
    `--wp-row-h:${rowHeightEst}mm`,
    `--wp-fs:${m.bodyPt}pt`,
    `--wp-head-fs:${m.headPt}pt`,
    `--wp-sub-fs:${m.subPt}pt`,
    `--wp-day-fs:${m.dayPt}pt`,
    `--wp-circ:${m.circMm}mm`,
    `--wp-eval-fs:${m.evalFsPt}pt`
  ].join(';');

  return `<article class="wp-week-box ${denseCls}" style="${styleVars}" data-week-box="${esc(weekItem.weekKey)}" data-vertical-slots="${totalVerticalSlots.toFixed(1)}" data-split="${hasSplit ? '2col' : '1col'}" data-odd-bottom="${layout.fullBottom.length}">
    <header class="wp-box-head">
      <div class="wp-head-left">
        ${brandMeta ? `<span class="wp-brand-line">${esc(brandMeta)}</span>` : ''}
        <div class="wp-student-line"><strong>${esc(identity.name || '—')}</strong>${classTxt ? ` <span>(${esc(classTxt)})</span>` : ''}</div>
      </div>
      <div class="wp-head-right">
        <strong>${esc(weekItem.title)}</strong>
        <span>${esc(weekItem.rangeText)}${printMode === 'blank' ? (en ? ' · Offline Sheet' : ' · অফলাইন শিট') : ''}</span>
      </div>
    </header>
    <div class="wp-box-body">${splitHtml}${bottomHtml}</div>
    ${showBranding ? `<footer class="wp-box-foot"><span>${esc(profile.address || (en ? 'Weekly Progress Sheet' : 'সাপ্তাহিক অগ্রগতি শিট'))}</span><span class="wp-sig">${esc(profile.signatureLabel || (en ? 'Teacher Signature' : 'শিক্ষকের স্বাক্ষর'))}: ________________</span></footer>` : ''}
  </article>`;
}

/**
 * Renders complete A4 page sheet container (max 2 weeks per A4 portrait page).
 * Only inserts a page break between multiple pages; single-page selection never emits trailing breaks.
 */
export function buildCompactPrintDocumentHtml(opts) {
  const { weekItems, perPage = 2 } = opts;
  const cap = perPage === 1 ? 1 : 2;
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
        return `${html}<div class="wp-cut-line" aria-hidden="true"><span>✂ - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -</span></div>`;
      }
      return html;
    }).join('');
    return `<section class="wp-a4-page ${pageClass} ${isLastPage ? 'is-last-page' : ''}" data-print-page="${pIdx + 1}">${boxes}</section>`;
  }).join('');
}

function mountPrintSheetToDom(html) {
  document.getElementById('wsPrintSheet')?.remove();
  document.getElementById('wsPrintPageStyle')?.remove();

  const style = document.createElement('style');
  style.id = 'wsPrintPageStyle';
  style.textContent = '@media print { @page { size: A4 portrait; margin: 4.5mm; } }';
  document.head.appendChild(style);

  const sheet = document.createElement('div');
  sheet.id = 'wsPrintSheet';
  sheet.className = 'ws-print-sheet-root';
  sheet.innerHTML = html;
  document.body.appendChild(sheet);
  return sheet;
}

/**
 * Opens the interactive 2-Column Balanced Weekly Report Print Studio Modal.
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
  const lang = currentLang();
  const en = lang === 'en';
  const profile = readTeacherProfile();
  const gradingCfg = loadGradingConfig();

  let printMode = 'blank';
  let skipEmptyDays = true;
  let showBranding = true;
  let zoomActual = false;

  const estimateSlots = entries => {
    const layout = buildBalancedDayGroups(entries, dayOrder, activeMonth, 0, skipEmptyDays, lang);
    const topS = (layout.left.length || layout.right.length) ? Math.max(verticalRowSlotsForGroups(layout.left), verticalRowSlotsForGroups(layout.right)) : 0;
    const botS = layout.fullBottom.length ? verticalRowSlotsForGroups(layout.fullBottom) : 0;
    return Math.max(2, topS + botS);
  };

  const initSlots = estimateSlots((store?.data?.weeks?.[activeWeekKey]) || []);
  let perPage = initSlots > 12 ? 1 : 2;
  let weekCount = perPage === 1 ? 1 : 2;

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
    restored = false;
    const html = computeHtml(getWeekItems());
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
    const pages = [...stageEl.querySelectorAll('.wp-a4-page')];
    const availW = Math.max(240, scrollEl.clientWidth - 20);
    pages.forEach(page => {
      const naturalW = page.offsetWidth || 741;
      const naturalH = page.offsetHeight || (perPage === 1 ? 1020 : 510);
      const scale = zoomActual ? 1 : Math.min(1, Math.max(0.36, availW / naturalW));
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

  const renderModal = () => {
    const weekItems = getWeekItems();
    const sheetHtml = computeHtml(weekItems);
    const maxSlots = Math.max(2, ...weekItems.map(it => estimateSlots(it.entries)));
    const hasAnyOddBottom = weekItems.some(it => {
      const ly = buildBalancedDayGroups(it.entries, dayOrder, it.month, it.weekIndex, skipEmptyDays, lang);
      return ly.left.length > 0 && ly.fullBottom.length > 0;
    });
    const halfMetrics = computePrintBoxMetrics(maxSlots, { perPage: 2, showBranding, hasOddBottom: hasAnyOddBottom });
    const fullMetrics = computePrintBoxMetrics(maxSlots, { perPage: 1, showBranding, hasOddBottom: hasAnyOddBottom });
    const activeMetrics = perPage === 1 ? fullMetrics : halfMetrics;
    const showDensityWarn = perPage === 2 && halfMetrics.tooDenseForHalf;

    const segBtn = (attr, val, cur, label) =>
      `<button type="button" class="wp-opt-btn ${String(cur) === String(val) ? 'active' : ''}" data-${attr}="${val}">${esc(label)}</button>`;

    const warnBanner = showDensityWarn
      ? `<div class="wp-density-warn" role="status">
          <div>
            <strong>⚠️ ${en ? 'Very dense weekly routine' : 'সপ্তাহে অতিরিক্ত ক্লাস থাকায় ঘর ঘন হচ্ছে'}</strong>
            <p>${en
              ? `2 weeks on 1 A4 reduces text (~${halfMetrics.bodyPt}pt). Switch to 1 Week / Page for big ${fullMetrics.bodyPt}pt text!`
              : `১ পাতায় ২ সপ্তাহ রাখলে ফন্ট কিছুটা ছোট (${num(halfMetrics.bodyPt)}pt) হচ্ছে। বড় ফন্টে (${num(fullMetrics.bodyPt)}pt) প্রিন্ট করতে ১ সপ্তাহ / পাতা বেছে নিন।`}</p>
          </div>
          <button type="button" class="wp-switch-big-btn" data-wp-use-full-a4>✨ ${en ? `Use 1/Page (${fullMetrics.bodyPt}pt)` : '১ সপ্তাহ / পাতা (বড় ফন্ট)'}</button>
        </div>`
      : '';

    const pageSummaryBadge = en
      ? `2-Col Smart Split · Font ${activeMetrics.bodyPt}pt · ${perPage === 1 ? '1 Week / Page' : 'Max 2 Weeks / Page'}`
      : `২-কলাম বণ্টন · ফন্ট ${num(activeMetrics.bodyPt)}pt · ${perPage === 1 ? '১ সপ্তাহ / পাতা' : '২ সপ্তাহ / পাতা'}`;

    dialogEl.innerHTML = `<section class="wp-modal-card">
      <header class="wp-modal-head">
        <div>
          <p>🖨 ${en ? 'Balanced 2-Column Print Studio' : '২-কলাম সুষম সাপ্তাহিক প্রিন্ট স্টুডিও'}</p>
          <h2>${en ? 'Zero-Spill A4 & Half-A4 Sheet Builder' : 'এক পাতায় ১ বা ২ সপ্তাহ · স্পষ্ট প্রিন্ট'}</h2>
        </div>
        <button type="button" class="wp-close-x" data-wp-close aria-label="${en ? 'Close' : 'বন্ধ'}">×</button>
      </header>
      <div class="wp-controls-grid">
        <div class="wp-ctrl-group">
          <label>${en ? 'Sheet Type' : 'প্রিন্টের ধরন'}</label>
          <div class="wp-seg-group">
            ${segBtn('wp-mode', 'blank', printMode, en ? '✏️ Blank Pen Sheet' : '✏️ ফাঁকা শিট (খাতা-কলম)')}
            ${segBtn('wp-mode', 'filled', printMode, en ? '📄 Filled Data PDF' : '📄 সম্পন্ন শিট (সব তথ্য)')}
          </div>
        </div>
        <div class="wp-ctrl-group">
          <label>${en ? 'Weeks Per A4 Page (Max 2)' : 'প্রতি A4 পাতায় সপ্তাহ (সর্বোচ্চ ২টি)'}</label>
          <div class="wp-seg-group">
            ${segBtn('wp-perpage', '1', perPage, en ? `1 / A4 Page (Big ${fullMetrics.bodyPt}pt)` : `১টি / পাতা (বড় ফন্ট ${num(fullMetrics.bodyPt)}pt)`)}
            ${segBtn('wp-perpage', '2', perPage, en ? `2 / A4 Page (½ A4 · ${halfMetrics.bodyPt}pt)` : `২টি / পাতা (½ পাতা · ${num(halfMetrics.bodyPt)}pt)`)}
          </div>
        </div>
        <div class="wp-ctrl-group">
          <label>${en ? 'Weeks to Include' : 'মোট সপ্তাহ সংখ্যা'}</label>
          <div class="wp-seg-group">
            ${segBtn('wp-count', '1', weekCount, en ? 'This Week (1)' : 'চলতি সপ্তাহ (১টি)')}
            ${segBtn('wp-count', '2', weekCount, en ? '2 Weeks (2)' : '২ সপ্তাহ (২টি)')}
            ${segBtn('wp-count', '4', weekCount, en ? '4 Weeks (Month)' : 'পুরো মাস (৪টি)')}
          </div>
        </div>
        <div class="wp-ctrl-checks">
          <label><input type="checkbox" id="wpSkipEmpty" ${skipEmptyDays ? 'checked' : ''}> <span>${en ? 'Skip off-days cleanly & distribute odd days evenly' : 'বন্ধ দিন বাদ দিয়ে বাকি দিনগুলো দুই পাশে সমানভাবে সাজান'}</span></label>
          <label><input type="checkbox" id="wpShowBrand" ${showBranding ? 'checked' : ''}> <span>${en ? 'Include coaching header & signature' : 'শিক্ষক/কোচিং নাম ও স্বাক্ষর দেখাও'}</span></label>
        </div>
      </div>
      ${warnBanner}
      <div class="wp-preview-shell">
        <div class="wp-preview-bar">
          <span>${esc(pageSummaryBadge)}</span>
          <button type="button" class="wp-zoom-btn" id="wpZoomToggleBtn">${zoomActual ? (en ? '🔍 Fit Width' : '🔍 স্ক্রিনে মাপান') : (en ? '🔍 100% Size' : '🔍 ১০০% আসল সাইজ')}</button>
        </div>
        <div class="wp-preview-scroll" id="wpPreviewScroll">
          <div class="wp-preview-stage" id="wpPreviewStage">${sheetHtml}</div>
        </div>
      </div>
      <footer class="wp-modal-foot">
        <button type="button" class="wp-btn-sec" id="wpTestMountBtn" data-wp-close>${en ? 'Cancel' : 'বাতিল'}</button>
        <button type="button" class="wp-btn-pri" id="wpPrintNowBtn">🖨 ${en ? 'Print / Save PDF' : 'প্রিন্ট / PDF সেভ করুন'}</button>
      </footer>
    </section>`;

    dialogEl.querySelectorAll('[data-wp-close]').forEach(b => { b.onclick = () => dialogEl.close(); });
    dialogEl.querySelectorAll('[data-wp-mode]').forEach(b => {
      b.onclick = () => { printMode = b.getAttribute('data-wp-mode'); renderModal(); };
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

    dialogEl.querySelector('#wpPrintNowBtn')?.addEventListener('click', () => {
      onToast?.(en ? 'Opening A4 print view…' : 'A4 প্রিন্ট প্রস্তুত হচ্ছে…');
      executePrint();
    });

    requestAnimationFrame(() => scalePreviewPages());
  };

  renderModal();
  if (!dialogEl.open) dialogEl.showModal();
  return dialogEl;
}
