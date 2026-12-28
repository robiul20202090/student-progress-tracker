/**
 * Weekly Report Ultra-Compact Half-A4 Print Studio
 * Fits 1 Full Week inside 1/2 A4 (~136mm), 2 Weeks per A4 Page (~276mm), or 4 Weeks across 2 A4 Pages.
 * Features printable circle-it (1 2 3 4 5) rating cells for blank pen-and-paper offline marking,
 * zero effect on Checklist / Progress / Exam printouts, and strict CSP compliance.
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

function resolveWeeksToPack({ month, activeWeekKey, dayOrder, packMode, storeData }) {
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

  if (packMode === '1w-half') {
    return [buildWeekItem(idx)];
  }
  if (packMode === '2w-page') {
    const first = idx;
    const second = idx + 1 < weeks.length ? idx + 1 : (idx > 0 ? idx - 1 : -1);
    const items = [buildWeekItem(first)];
    if (second >= 0 && second !== first) items.push(buildWeekItem(second));
    else if (weeks.length === 1) items.push(buildWeekItem(first));
    else items.sort((a, b) => a.weekIndex - b.weekIndex);
    // Keep chronological pair when both in same month
    items.sort((a, b) => a.weekIndex - b.weekIndex);
    return items.slice(0, 2);
  }
  // 'month-2p': up to 4 weeks in the active month across 2 A4 sheets
  return weeks.slice(0, 4).map((_, i) => buildWeekItem(i));
}

/**
 * Builds the HTML for a single ultra-compact Half-A4 (~136mm max height) week box.
 */
export function buildCompactWeekBoxHtml({
  weekItem,
  identity,
  profile,
  gradingCfg,
  dayOrder,
  printMode = 'blank', // 'blank' | 'filled'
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

  const rowCount = Math.max(1, rows.length);
  // Fixed header (~10mm) + table thead (~5.5mm) + optional footer (~5mm) = ~20.5mm inside 136mm box -> 110..114mm body budget
  const bodyBudgetMm = showBranding ? 110 : 114;
  const rowHeightMm = Math.max(5.2, Math.min(18, Math.floor((bodyBudgetMm / rowCount) * 10) / 10));
  const denseCls = rowCount > 11 ? 'is-ultra-dense' : rowCount > 8 ? 'is-dense' : '';

  const acLbl = getEvalCriterionLabel('academic', lang, true, gradingCfg);
  const hwLbl = getEvalCriterionLabel('homework', lang, true, gradingCfg);
  const atLbl = getEvalCriterionLabel('attention', lang, true, gradingCfg);

  const circleNumbers = `<span class="wp-nums"><span>1</span><span>2</span><span>3</span><span>4</span><span>5</span></span>`;

  const bodyRowsHtml = rows.length ? rows.map(r => {
    const e = r.entry;
    const dayCell = r.isFirstOfDay
      ? `<td class="wp-day-td" rowspan="${r.rowSpan}"><div class="wp-day-name">${esc(labelBuiltIn(r.dayName))}</div>${r.shortDate ? `<div class="wp-day-date">${esc(r.shortDate)}</div>` : ''}${e.time ? `<div class="wp-day-time">${esc(e.time)}</div>` : ''}</td>`
      : '';
    const subjHtml = e.subject ? esc(labelBuiltIn(e.subject)) : '—';

    let topicCellHtml = '<div class="wp-blank-line"></div><div class="wp-blank-line"></div>';
    let evalCellHtml = `
      <div class="wp-circle-row"><b>${esc(acLbl)}</b>${circleNumbers}</div>
      <div class="wp-circle-row"><b>${esc(hwLbl)}</b>${circleNumbers}</div>
      <div class="wp-circle-row"><b>${esc(atLbl)}</b>${circleNumbers}</div>`;
    let noteCellHtml = '<div class="wp-blank-line"></div><div class="wp-g-check">□ ' + (en ? 'Parent' : 'অভি.') + '</div>';

    if (printMode === 'filled') {
      const subs = Array.isArray(e.subtopics) && e.subtopics.length
        ? `<div class="wp-fill-subs">${e.subtopics.map(s => `<span>${esc(s)}</span>`).join('')}</div>`
        : '';
      topicCellHtml = `<div class="wp-fill-topic">${esc(e.topic || '—')}</div>${subs}`;
      const fmtScore = v => (typeof v === 'number' ? `${en ? v : num(v)}/${en ? 5 : '৫'}` : '—');
      evalCellHtml = `
        <div class="wp-fill-score"><span>${esc(acLbl)}: <b>${fmtScore(e.academic)}</b></span><span>${esc(hwLbl)}: <b>${fmtScore(e.homework)}</b></span><span>${esc(atLbl)}: <b>${fmtScore(e.attention)}</b></span></div>`;
      const concerns = concernLabels(e.statuses || [], lang);
      const commentTxt = [concerns.join(', '), e.comment].filter(Boolean).join(' · ');
      noteCellHtml = `<div class="wp-fill-note">${esc(commentTxt || '—')}${e.notifyGuardian ? ' <b>🔔</b>' : ''}</div>`;
    }

    return `<tr class="wp-data-row">${dayCell}<td class="wp-subj-td">${subjHtml}</td><td class="wp-topic-td">${topicCellHtml}</td><td class="wp-eval-td">${evalCellHtml}</td><td class="wp-note-td">${noteCellHtml}</td></tr>`;
  }).join('') : `<tr><td colspan="5" style="text-align:center;padding:8px;color:#555">${en ? 'No scheduled days in this week' : 'এই সপ্তাহে কোনো ক্লাস নির্ধারিত নেই'}</td></tr>`;

  const brandName = profile.coachingName || profile.name || identity.teacherName || '';
  const brandMeta = [showBranding && brandName ? brandName : '', showBranding && profile.phone ? profile.phone : ''].filter(Boolean).join(' · ');
  const rawGradeStr = String(identity.grade || '').trim();
  const bnGradeStr = /^\d+$/.test(rawGradeStr) ? num(Number(rawGradeStr)) : rawGradeStr;
  const classTxt = rawGradeStr ? (en ? `Class ${rawGradeStr}` : `শ্রেণি ${bnGradeStr}`) : '';

  return `<article class="wp-week-box ${denseCls}" style="--wp-row-h:${rowHeightMm}mm;" data-week-box="${esc(weekItem.weekKey)}">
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
          <th class="col-day">${en ? 'Day / Date' : 'দিন ও তারিখ'}</th>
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
 * Renders complete A4 page sheet container (1 or 2 boxes per A4 portrait page).
 */
export function buildCompactPrintDocumentHtml(opts) {
  const { weekItems } = opts;
  const pages = [];
  for (let i = 0; i < weekItems.length; i += 2) {
    pages.push(weekItems.slice(i, i + 2));
  }
  return pages.map((pair, pIdx) => {
    const isSingleHalf = pair.length === 1;
    const boxes = pair.map((item, idx) => {
      const html = buildCompactWeekBoxHtml({ ...opts, weekItem: item });
      if (idx === 0 && pair.length === 2) {
        return `${html}<div class="wp-cut-line" aria-hidden="true"><span>✂ - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -</span></div>`;
      }
      return html;
    }).join('');
    return `<section class="wp-a4-page ${isSingleHalf ? 'is-half-page' : 'is-full-page'}" data-print-page="${pIdx + 1}">${boxes}</section>`;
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
 * Opens the interactive Compact Weekly Report Print Studio Modal.
 */
export function openWeeklyPrintModal({
  store,
  identity,
  activeMonth,
  activeWeekKey,
  dayOrder = ['শনিবার', 'রবিবার', 'সোমবার', 'মঙ্গলবার', 'বুধবার', 'বৃহস্পতিবার', 'শুক্রবার'],
  onToast = null
} = {}) {
  const modal = document.getElementById('wsModal') || document.getElementById('appModal') || document.getElementById('sptSharedSettingsDialog');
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

  let printMode = 'blank';     // 'blank' | 'filled'
  let packMode = '2w-page';    // '1w-half' | '2w-page' | 'month-2p'
  let skipEmptyDays = true;
  let showBranding = true;

  const computeHtml = () => {
    const weekItems = resolveWeeksToPack({
      month: activeMonth,
      activeWeekKey,
      dayOrder,
      packMode,
      storeData: store?.data || {}
    });
    return buildCompactPrintDocumentHtml({
      weekItems,
      identity,
      profile,
      gradingCfg,
      dayOrder,
      printMode,
      skipEmptyDays,
      showBranding,
      lang
    });
  };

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
    const html = computeHtml();
    mountPrintSheetToDom(html);
    document.body.classList.add('ws-print-studio-active');
    dialogEl.close();
    window.addEventListener('afterprint', cleanupPrintDom);
    const isNativePrint = typeof globalThis.SPTAndroidBridge?.printPage === 'function';
    if (isNativePrint) {
      // Android PrintManager opens asynchronously; keep #wsPrintSheet alive until focus returns or Done is tapped.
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

  const renderModal = () => {
    const sheetHtml = computeHtml();
    const segBtn = (attr, val, cur, label) =>
      `<button type="button" class="wp-opt-btn ${cur === val ? 'active' : ''}" data-${attr}="${val}">${esc(label)}</button>`;

    dialogEl.innerHTML = `<section class="wp-modal-card">
      <header class="wp-modal-head">
        <div>
          <p>🖨 ${en ? 'Compact Weekly Print Studio' : 'কম্প্যাক্ট সাপ্তাহিক প্রিন্ট স্টুডিও'}</p>
          <h2>${en ? 'Half-A4 / 2-Week A4 PDF Builder' : '১/২ পাতা বা ১ A4 পাতায় ২ সপ্তাহ প্রিন্ট'}</h2>
        </div>
        <button type="button" class="wp-close-x" data-wp-close aria-label="${en ? 'Close' : 'বন্ধ'}">×</button>
      </header>
      <div class="wp-controls-grid">
        <div class="wp-ctrl-group">
          <label>${en ? 'Sheet Mode' : 'প্রিন্ট ধরন'}</label>
          <div class="wp-seg-group">
            ${segBtn('wp-mode', 'blank', printMode, en ? '✏️ Blank Pen Sheet' : '✏️ ফাঁকা শিট (খাতা-কলম)')}
            ${segBtn('wp-mode', 'filled', printMode, en ? '📄 Filled Data PDF' : '📄 সম্পন্ন শিট (সব তথ্য)')}
          </div>
        </div>
        <div class="wp-ctrl-group">
          <label>${en ? 'A4 Paper Packing' : 'পৃষ্ঠা বিন্যাস (A4)'}</label>
          <div class="wp-seg-group">
            ${segBtn('wp-pack', '1w-half', packMode, en ? '1 Week (½ A4)' : '১ সপ্তাহ (½ পাতা)')}
            ${segBtn('wp-pack', '2w-page', packMode, en ? '2 Weeks (1 A4) ★' : '২ সপ্তাহ (১ A4 পাতা) ★')}
            ${segBtn('wp-pack', 'month-2p', packMode, en ? '4 Weeks (2 A4)' : '৪ সপ্তাহ (২ A4 পাতা)')}
          </div>
        </div>
        <div class="wp-ctrl-checks">
          <label><input type="checkbox" id="wpSkipEmpty" ${skipEmptyDays ? 'checked' : ''}> <span>${en ? 'Skip off-days with no routine classes' : 'রুটিনহীন বন্ধ দিন বাদ দিয়ে লিখার জায়গা বাড়ান'}</span></label>
          <label><input type="checkbox" id="wpShowBrand" ${showBranding ? 'checked' : ''}> <span>${en ? 'Include coaching header & signature' : 'শিক্ষক/কোচিং নাম ও স্বাক্ষর দেখাও'}</span></label>
        </div>
      </div>
      <div class="wp-preview-shell">
        <div class="wp-preview-label">${en ? 'Live A4 Fit Preview (each box <= 136mm)' : 'লাইভ A4 প্রিভিউ (প্রতি সপ্তাহ আধা পাতা · <= ১৩৬ মিমি)'}</div>
        <div class="wp-preview-scroll">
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
    dialogEl.querySelectorAll('[data-wp-pack]').forEach(b => {
      b.onclick = () => { packMode = b.getAttribute('data-wp-pack'); renderModal(); };
    });
    const skipChk = dialogEl.querySelector('#wpSkipEmpty');
    if (skipChk) skipChk.onchange = () => { skipEmptyDays = skipChk.checked; renderModal(); };
    const brandChk = dialogEl.querySelector('#wpShowBrand');
    if (brandChk) brandChk.onchange = () => { showBranding = brandChk.checked; renderModal(); };

    dialogEl.querySelector('#wpPrintNowBtn')?.addEventListener('click', () => {
      onToast?.(en ? 'Opening compact print view…' : 'কম্প্যাক্ট A4 প্রিন্ট প্রস্তুত হচ্ছে…');
      executePrint();
    });
  };

  renderModal();
  if (!dialogEl.open) dialogEl.showModal();
  return dialogEl;
}
