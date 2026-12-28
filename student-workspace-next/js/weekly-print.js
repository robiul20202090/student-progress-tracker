/**
 * Weekly Report Editorial Print Studio (Full-A4 & Half-A4 Max-2-Per-Page)
 * Automatically scales typography and line height to fill every millimeter of the allotted box,
 * highlights all 3 evaluation metrics (Academic, Homework, Attention) with high-contrast colors,
 * protects readability against micro-shrinking with a smart 1-per-page advisor,
 * and scales the live preview proportionally on phone screens without crushing table columns.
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

function countWeekRows(entries, dayOrder, skipEmptyDays) {
  const buckets = new Map(dayOrder.map(d => [d, 0]));
  (entries || []).forEach(e => {
    const d = e.day || dayOrder[0];
    buckets.set(d, (buckets.get(d) || 0) + 1);
  });
  let total = 0;
  buckets.forEach(c => {
    if (c > 0) total += c;
    else if (!skipEmptyDays) total += 1;
  });
  return Math.max(1, total);
}

/**
 * Computes optimal box-filling font & spacing metrics for any row count and page capacity.
 */
export function computePrintBoxMetrics(rowCount, { perPage = 2, showBranding = true } = {}) {
  const cap = perPage === 1 ? 1 : 2;
  const boxHeightMm = cap === 1 ? 276 : 136;
  const chromeMm = showBranding ? 21 : 15;
  const bodyBudgetMm = boxHeightMm - chromeMm;
  const count = Math.max(1, Number(rowCount) || 1);
  const rawRowMm = bodyBudgetMm / count;
  const minRowMm = cap === 1 ? 11.5 : 8.2;
  const rowH = Number(Math.max(minRowMm, Math.floor(rawRowMm * 10) / 10).toFixed(1));

  // Scale typography up smoothly so cells have zero dead gaps and stay bold & easy to read on paper
  const bodyPt = Number(Math.min(cap === 1 ? 13.0 : 12.0, Math.max(8.5, 5.2 + rowH * 0.34)).toFixed(1));
  const headPt = Number(Math.min(13.8, Math.max(9.8, bodyPt + 1.2)).toFixed(1));
  const subPt = Number(Math.max(7.8, bodyPt - 1.1).toFixed(1));
  const circMm = Number(Math.min(4.6, Math.max(2.9, 2.0 + rowH * 0.14)).toFixed(2));
  const circFsPt = Number(Math.max(7.0, bodyPt - 1.0).toFixed(1));
  const blankLines = rowH >= 20 ? 3 : (rowH >= 10.5 ? 2 : 1);
  const tooDenseForHalf = cap === 2 && rawRowMm < 10.3;

  return {
    perPage: cap,
    boxHeightMm,
    rowH,
    bodyPt,
    headPt,
    subPt,
    circMm,
    circFsPt,
    blankLines,
    tooDenseForHalf
  };
}

/**
 * Builds HTML for a single week block (136mm in 2-per-page mode, 276mm in 1-per-page mode).
 */
export function buildCompactWeekBoxHtml({
  weekItem,
  identity,
  profile,
  gradingCfg,
  dayOrder,
  printMode = 'blank', // 'blank' | 'filled'
  perPage = 2,         // 1 (Full A4 Big Font) | 2 (Half A4 Max-2-per-page)
  skipEmptyDays = true,
  showBranding = true,
  lang = currentLang()
}) {
  const en = lang === 'en';
  const month = weekItem.month;
  const starts = month ? resolveMonthWeekStarts(month) : [];
  const hasStart = Boolean(starts?.[weekItem.weekIndex]);
  const buckets = new Map(dayOrder.map(d => [d, []]));
  (weekItem.entries || []).forEach(e => {
    const d = e.day || dayOrder[0];
    if (!buckets.has(d)) buckets.set(d, []);
    buckets.get(d).push(e);
  });

  const rows = [];
  buckets.forEach((list, dayName) => {
    if (skipEmptyDays && !list.length) return;
    const dIdx = dayOrder.indexOf(dayName);
    const dateIso = (hasStart && dIdx >= 0) ? getDayIsoForMonthWeek(month, weekItem.weekIndex, dIdx) : null;
    const shortDate = dateIso ? formatShortDayDate(dateIso, lang) : '';
    const effectiveList = list.length ? list : [{ day: dayName, subject: '', topic: '', time: '' }];
    effectiveList.forEach((entry, idx) => {
      rows.push({
        dayName,
        shortDate,
        isFirstOfDay: idx === 0,
        rowSpan: effectiveList.length,
        entry
      });
    });
  });

  const m = computePrintBoxMetrics(rows.length, { perPage, showBranding });
  const denseCls = m.perPage === 1 ? 'is-full-a4' : (rows.length > 10 ? 'is-compact-rows' : '');

  const acLbl = getEvalCriterionLabel('academic', lang, true, gradingCfg);
  const hwLbl = getEvalCriterionLabel('homework', lang, true, gradingCfg);
  const atLbl = getEvalCriterionLabel('attention', lang, true, gradingCfg);

  const circleNumbers = `<span class="wp-nums"><span>1</span><span>2</span><span>3</span><span>4</span><span>5</span></span>`;
  const blankLinesHtml = Array.from({ length: m.blankLines }, () => '<div class="wp-blank-line"></div>').join('');

  const bodyRowsHtml = rows.length ? rows.map((r, rIdx) => {
    const e = r.entry;
    const dayCell = r.isFirstOfDay
      ? `<td class="wp-day-td" rowspan="${r.rowSpan}"><div class="wp-day-name">${esc(labelBuiltIn(r.dayName))}</div>${r.shortDate ? `<div class="wp-day-date">${esc(r.shortDate)}</div>` : ''}${e.time ? `<div class="wp-day-time">${esc(e.time)}</div>` : ''}</td>`
      : '';
    const subjHtml = e.subject ? esc(labelBuiltIn(e.subject)) : '—';

    let topicCellHtml = blankLinesHtml;
    // Always stack all 3 high-contrast color-coded criteria inside dedicated 27% column so none ever clip
    let evalCellHtml = `
      <div class="wp-circle-row is-m-acad"><b>${esc(acLbl)}</b>${circleNumbers}</div>
      <div class="wp-circle-row is-m-hw"><b>${esc(hwLbl)}</b>${circleNumbers}</div>
      <div class="wp-circle-row is-m-att"><b>${esc(atLbl)}</b>${circleNumbers}</div>`;
    let noteCellHtml = `${m.blankLines >= 3 ? '<div class="wp-blank-line"></div><div class="wp-blank-line"></div>' : '<div class="wp-blank-line"></div>'}<div class="wp-g-check">□ ${en ? 'Parent' : 'অভি.'}</div>`;

    if (printMode === 'filled') {
      const subs = Array.isArray(e.subtopics) && e.subtopics.length
        ? `<div class="wp-fill-subs">${e.subtopics.map(s => `<span>${esc(s)}</span>`).join('')}</div>`
        : '';
      topicCellHtml = `<div class="wp-fill-topic">${esc(e.topic || '—')}</div>${subs}`;
      const fmtScore = v => (typeof v === 'number' ? `${en ? v : num(v)}/${en ? 5 : '৫'}` : '—');
      evalCellHtml = `
        <div class="wp-fill-row is-m-acad"><b>${esc(acLbl)}</b><span>${fmtScore(e.academic)}</span></div>
        <div class="wp-fill-row is-m-hw"><b>${esc(hwLbl)}</b><span>${fmtScore(e.homework)}</span></div>
        <div class="wp-fill-row is-m-att"><b>${esc(atLbl)}</b><span>${fmtScore(e.attention)}</span></div>`;
      const concerns = concernLabels(e.statuses || [], lang);
      const commentTxt = [concerns.join(', '), e.comment].filter(Boolean).join(' · ');
      noteCellHtml = `<div class="wp-fill-note">${esc(commentTxt || '—')}${e.notifyGuardian ? ' <b>🔔</b>' : ''}</div>`;
    }

    const rowCls = rIdx % 2 === 1 ? 'wp-data-row is-alt-row' : 'wp-data-row';
    return `<tr class="${rowCls}">${dayCell}<td class="wp-subj-td">${subjHtml}</td><td class="wp-topic-td">${topicCellHtml}</td><td class="wp-eval-td">${evalCellHtml}</td><td class="wp-note-td">${noteCellHtml}</td></tr>`;
  }).join('') : `<tr><td colspan="5" style="text-align:center;padding:12px;color:#444">${en ? 'No scheduled days in this week' : 'এই সপ্তাহে কোনো ক্লাস নির্ধারিত নেই'}</td></tr>`;

  const brandName = profile.coachingName || profile.name || identity.teacherName || '';
  const brandMeta = [showBranding && brandName ? brandName : '', showBranding && profile.phone ? profile.phone : ''].filter(Boolean).join(' · ');
  const rawGradeStr = String(identity.grade || '').trim();
  const bnGradeStr = /^\d+$/.test(rawGradeStr) ? num(Number(rawGradeStr)) : rawGradeStr;
  const classTxt = rawGradeStr ? (en ? `Class ${rawGradeStr}` : `শ্রেণি ${bnGradeStr}`) : '';

  const styleVars = [
    `--wp-box-h:${m.boxHeightMm}mm`,
    `--wp-row-h:${m.rowH}mm`,
    `--wp-fs:${m.bodyPt}pt`,
    `--wp-head-fs:${m.headPt}pt`,
    `--wp-sub-fs:${m.subPt}pt`,
    `--wp-circ:${m.circMm}mm`,
    `--wp-circ-fs:${m.circFsPt}pt`
  ].join(';');

  return `<article class="wp-week-box ${denseCls}" style="${styleVars}" data-week-box="${esc(weekItem.weekKey)}" data-row-count="${rows.length}">
    <header class="wp-box-head">
      <div class="wp-head-left">
        ${brandMeta ? `<span class="wp-brand-line">${esc(brandMeta)}</span>` : ''}
        <div class="wp-student-line"><strong>${esc(identity.name || '—')}</strong>${classTxt ? ` <span>(${esc(classTxt)})</span>` : ''}</div>
      </div>
      <div class="wp-head-right">
        <strong>${esc(weekItem.title)}</strong>
        <span>${esc(weekItem.rangeText)}${printMode === 'blank' ? (en ? ' · Offline Mark Sheet' : ' · অফলাইন মার্ক শিট') : ''}</span>
      </div>
    </header>
    <table class="wp-tbl">
      <thead>
        <tr>
          <th class="col-day">${en ? 'Day' : 'দিন ও তারিখ'}</th>
          <th class="col-subj">${en ? 'Subject' : 'বিষয়'}</th>
          <th class="col-topic">${en ? 'Lesson / Topic' : 'পাঠ ও অধ্যায়'}</th>
          <th class="col-eval">${printMode === 'blank' ? (en ? 'Score (Circle 1-5)' : 'মূল্যায়ন (গোল দাগ)') : (en ? 'Scores (A/H/At)' : 'মূল্যায়ন')}</th>
          <th class="col-note">${en ? 'Note / G' : 'মন্তব্য'}</th>
        </tr>
      </thead>
      <tbody>${bodyRowsHtml}</tbody>
    </table>
    ${showBranding ? `<footer class="wp-box-foot"><span>${esc(profile.address || (en ? 'Weekly Progress Sheet' : 'সাপ্তাহিক অগ্রগতি শিট'))}</span><span class="wp-sig">${esc(profile.signatureLabel || (en ? 'Teacher Signature' : 'শিক্ষকের স্বাক্ষর'))}: ________________</span></footer>` : ''}
  </article>`;
}

/**
 * Renders complete A4 page sheet container (max 2 weeks per A4 portrait page).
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
    const boxes = pair.map((item, idx) => {
      const html = buildCompactWeekBoxHtml({ ...opts, weekItem: item, perPage: cap });
      if (idx === 0 && pair.length === 2) {
        return `${html}<div class="wp-cut-line" aria-hidden="true"><span>✂ - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -</span></div>`;
      }
      return html;
    }).join('');
    return `<section class="wp-a4-page ${pageClass}" data-print-page="${pIdx + 1}">${boxes}</section>`;
  }).join('');
}

function mountPrintSheetToDom(html) {
  document.getElementById('wsPrintSheet')?.remove();
  document.getElementById('wsPrintPageStyle')?.remove();

  const style = document.createElement('style');
  style.id = 'wsPrintPageStyle';
  style.textContent = '@media print { @page { size: A4 portrait; margin: 7mm; } }';
  document.head.appendChild(style);

  const sheet = document.createElement('div');
  sheet.id = 'wsPrintSheet';
  sheet.className = 'ws-print-sheet-root';
  sheet.innerHTML = html;
  document.body.appendChild(sheet);
  return sheet;
}

/**
 * Opens the interactive Weekly Report Print Studio Modal.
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

  let printMode = 'blank';   // 'blank' | 'filled'
  let skipEmptyDays = true;
  let showBranding = true;
  let zoomActual = false;    // false = proportional fit-to-screen, true = 100% scrollable

  // Auto-select smart default: 2 per page if active week has <= 10 rows, else suggest 1 per page for readability
  const initialActiveRows = countWeekRows((store?.data?.weeks?.[activeWeekKey]) || [], dayOrder, true);
  let perPage = initialActiveRows > 10 ? 1 : 2;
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
      const naturalH = page.offsetHeight || (perPage === 1 ? 1050 : 525);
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
    const maxRows = Math.max(1, ...weekItems.map(it => countWeekRows(it.entries, dayOrder, skipEmptyDays)));
    const halfMetrics = computePrintBoxMetrics(maxRows, { perPage: 2, showBranding });
    const fullMetrics = computePrintBoxMetrics(maxRows, { perPage: 1, showBranding });
    const activeMetrics = perPage === 1 ? fullMetrics : halfMetrics;
    const showDensityWarn = perPage === 2 && halfMetrics.tooDenseForHalf;

    const segBtn = (attr, val, cur, label) =>
      `<button type="button" class="wp-opt-btn ${String(cur) === String(val) ? 'active' : ''}" data-${attr}="${val}">${esc(label)}</button>`;

    const warnBanner = showDensityWarn
      ? `<div class="wp-density-warn" role="status">
          <div>
            <strong>⚠️ ${en ? `Heavy schedule (${maxRows} class rows/week)` : `ব্যস্ত রুটিন (সপ্তাহে ${num(maxRows)}টি ক্লাস সারি)`}</strong>
            <p>${en
              ? `Fitting 2 weeks on 1 A4 page limits font size (~${halfMetrics.bodyPt}pt). Switch to 1 Week per A4 page for a crisp ${fullMetrics.bodyPt}pt font!`
              : `১ পাতায় ২ সপ্তাহ দিলে ফন্ট কিছুটা ছোট (${num(halfMetrics.bodyPt)}pt) হচ্ছে। খাতা-কলমে স্পষ্ট বড় অক্ষরে (${num(fullMetrics.bodyPt)}pt) প্রিন্ট করতে ১ সপ্তাহ / পাতা ব্যবহার করুন।`}</p>
          </div>
          <button type="button" class="wp-switch-big-btn" data-wp-use-full-a4>✨ ${en ? `Use 1/Page (${fullMetrics.bodyPt}pt)` : '১ সপ্তাহ / পাতা (বড় ফন্ট)'}</button>
        </div>`
      : '';

    const pageSummaryBadge = en
      ? `Font ${activeMetrics.bodyPt}pt · ${perPage === 1 ? 'Full A4 (1/page)' : 'Half A4 (max 2/page)'}`
      : `ফন্ট ${num(activeMetrics.bodyPt)}pt · ${perPage === 1 ? '১ সপ্তাহ / A4 পাতা' : '২ সপ্তাহ / A4 পাতা (সর্বোচ্চ)'}`;

    dialogEl.innerHTML = `<section class="wp-modal-card">
      <header class="wp-modal-head">
        <div>
          <p>🖨 ${en ? 'Readable Weekly Print Studio' : 'স্পষ্ট সাপ্তাহিক প্রিন্ট স্টুডিও'}</p>
          <h2>${en ? 'Smart-Fill A4 & Half-A4 PDF Builder' : 'বক্স-পূর্ণ বড় ফন্ট A4 / ½ পাতা প্রিন্ট'}</h2>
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
            ${segBtn('wp-count', '2', weekCount, en ? 'Next 2 Weeks (2)' : '২ সপ্তাহ (২টি)')}
            ${segBtn('wp-count', '4', weekCount, en ? 'Full Month (4)' : 'পুরো মাস (৪টি)')}
          </div>
        </div>
        <div class="wp-ctrl-checks">
          <label><input type="checkbox" id="wpSkipEmpty" ${skipEmptyDays ? 'checked' : ''}> <span>${en ? 'Skip off-days with no routine classes' : 'বন্ধ দিন বাদ দিয়ে প্রতিটি ঘরের ফন্ট ও জায়গা বাড়ান'}</span></label>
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
