/**
 * Weekly Report Screen Component (Stage 2 — Rebuilt Mobile Sketch + Relational DB)
 * Implements:
 * 1. Modern Mobile Day-Block View (Teacher's Sketch: sideways sticky labels, 3-col phone fit, horizontal >3 swipe)
 * 2. Classic Table View with full parity
 * 3. Canonical STATUS_TAGS IDs, per-subject isolation, and safe Routine Apply
 * 4. Relational CurriculumDB + Auto-Library + Tag History Index
 * 5. Blank / Completed Print pair
 */
import { DAYS, STATUS_TAGS } from './constants.js?v=stage1-1';
import { bi, isEn, labelBuiltIn, num } from './i18n.js?v=stage2-3';
import { ratingRail, ratingTone, scoreOf } from './logic.js?v=stage2-3';
import { getEvalCriterionLabel, loadGradingConfig } from '../../js/grading-config.js';
import { openWeeklyPrintModal } from './weekly-print.js?v=v1.4.2-phase2';
import { entriesFromRoutine, makeId, newWeekKeys } from './model.js?v=stage2-4';
import { openCurriculumPicker } from './curriculum-picker.js?v=v1.4.2-phase2';
import { openRoutineEditor } from './routine-modal.js?v=stage2-4';
import { isEntryCompletedInChecklist, syncWeeklyEntryToChecklist } from './checklist-sync.js?v=stage2-4';
import { CurriculumDB, normalizeCurriculum, parseClassNo } from '../../js/curriculum-db.js';
import { getFooterVariant, getToolbarVariant, openAppSettingsModal } from '../../js/app-settings.js';
import { getActiveQuickRemarks, openQuickRemarksModal, textContainsPhrase, togglePhraseInText } from '../../js/quick-remarks.js';
import { applyImeHints, bindImeInput } from '../../js/motion-utils.js?v=v1.4.2-phase2';
import {
  buildCalendarMonthCells,
  buildMonthWeekStarts,
  formatMonthName,
  formatShortDayDate,
  formatWeekDateRange,
  getCalendarStartOptions,
  getDayIsoForMonthWeek,
  isTodayIso,
  makeCalendarMonthId,
  MONTHS_BN as CAL_MONTHS_BN,
  MONTHS_EN as CAL_MONTHS_EN,
  MONTHS_SHORT_BN,
  MONTHS_SHORT_EN,
  resolveMonthWeekStarts,
  toBnDigits,
  WEEKDAYS_SHORT_BN,
  WEEKDAYS_SHORT_EN
} from '../../js/calendar-utils.js';

const LABEL_BY_ID = new Map(STATUS_TAGS.map(t => [t.id, t]));
const ID_BY_LABEL = new Map(STATUS_TAGS.map(t => [t.label, t.id]));

function normalizeStatuses(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  raw.forEach(item => {
    const id = LABEL_BY_ID.has(item) ? item : ID_BY_LABEL.get(item);
    if (id && !out.includes(id)) out.push(id);
  });
  return out;
}

function toggleStatusId(currentIds, targetId) {
  const list = [...normalizeStatuses(currentIds)];
  const idx = list.indexOf(targetId);
  if (idx >= 0) {
    list.splice(idx, 1);
    return list;
  }
  if (targetId === 'homework-not-assigned') {
    return [...list.filter(x => x !== 'homework-not-done' && x !== 'homework-partial'), targetId];
  }
  if (targetId === 'homework-not-done' || targetId === 'homework-partial') {
    return [...list.filter(x => x !== 'homework-not-assigned'), targetId];
  }
  return [...list, targetId];
}

function buildSideLabel(bn, en) {
  const th = document.createElement('th');
  th.className = 'label-col';
  const inner = document.createElement('span');
  inner.className = 'label-vertical';
  inner.textContent = bi(bn, en);
  inner.title = `${bn} (${en})`;
  th.appendChild(inner);
  return th;
}

const ICONS = {
  sliders: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/></svg>',
  print: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>',
  view: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>',
  sync: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>',
  bell: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>',
  comment: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
  share: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>',
  calendar: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>',
  settings: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.79 1 1.51 1H21a2 2 0 1 1 0 4h-.09c-.72 0-1.25.4-1.51 1z"/></svg>',
  dots: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="5" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="12" cy="19" r="1.5"/></svg>'
};

function showWsToast(msg, tone = 'ok') {
  let host = document.getElementById('wsToastHost');
  if (!host) {
    host = document.createElement('div');
    host.id = 'wsToastHost';
    host.className = 'ws-toast-host';
    document.body.appendChild(host);
  }
  const el = document.createElement('div');
  el.className = `ws-toast ${tone}`;
  el.textContent = msg;
  host.appendChild(el);
  setTimeout(() => el.remove(), 3400);
}

function makeIconBtn(svgKey, label, cls = 'btn-routine', title = '') {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = cls;
  if (title) b.title = title;
  const ico = document.createElement('span');
  ico.className = 'ws-inline-ico';
  ico.setAttribute('aria-hidden', 'true');
  ico.innerHTML = ICONS[svgKey] || '';
  b.appendChild(ico);
  if (label) b.appendChild(document.createTextNode(' ' + label));
  return b;
}

let activeWeeklyPrefsListener = null;

export function createWeeklyReport({ store, identity, container }) {
  CurriculumDB.init().catch(() => {});

  let activeMonthId = store.data?.activeMonthId || store.data?.months?.[0]?.id || '';
  let activeMonth = store.data?.months?.find(m => m.id === activeMonthId) || store.data?.months?.[0];
  let activeWeekIndex = 0;
  let viewMode = localStorage.getItem('spt-weekly-view-mode') || 'modern';
  let toolbarVariant = getToolbarVariant();
  let footerVariant = getFooterVariant();
  let optionCExpanded = false;
  const studentCurriculum = normalizeCurriculum(identity.curriculum || 'madrasa');
  const studentClassNo = parseClassNo(identity.grade || 1);
  const studentGroup = identity.group || '';

  if (activeWeeklyPrefsListener) {
    globalThis.removeEventListener('spt-preferences-changed', activeWeeklyPrefsListener);
    activeWeeklyPrefsListener = null;
  }
  const onPrefsChanged = () => {
    if (!container.isConnected) {
      globalThis.removeEventListener('spt-preferences-changed', onPrefsChanged);
      if (activeWeeklyPrefsListener === onPrefsChanged) activeWeeklyPrefsListener = null;
      return;
    }
    toolbarVariant = getToolbarVariant();
    footerVariant = getFooterVariant();
    render();
  };
  activeWeeklyPrefsListener = onPrefsChanged;
  globalThis.addEventListener('spt-preferences-changed', onPrefsChanged);

  const getWeekKey = () => activeMonth?.weeks?.[activeWeekIndex] || activeMonth?.weeks?.[0];
  const getEntries = () => {
    const key = getWeekKey();
    return key ? (store.data?.weeks?.[key] || []) : [];
  };
  const findLiveEntry = entryId => getEntries().find(e => e.id === entryId);

  function updateEntry(entryId, updater, opts = {}) {
    const key = getWeekKey();
    if (!key) return;
    store.update(draft => {
      const list = draft.weeks?.[key];
      if (!Array.isArray(list)) return;
      const target = list.find(e => e.id === entryId);
      if (target) updater(target);
    }, opts);
    if (!opts.skipDbLog) {
      const live = findLiveEntry(entryId);
      if (live) {
        CurriculumDB.recordEvaluation({
          studentId: identity.id,
          weekKey: key,
          entry: live,
          curriculum: studentCurriculum,
          classNo: studentClassNo
        });
      }
    }
  }

  let activeCloser = null;
  let activeEscCloser = null;
  function closePopovers() {
    document.querySelectorAll('.ws-floating-pop, .wk-sheet-backdrop').forEach(p => p.remove());
    if (activeCloser) {
      document.removeEventListener('click', activeCloser, true);
      activeCloser = null;
    }
    if (activeEscCloser) {
      document.removeEventListener('keydown', activeEscCloser, true);
      activeEscCloser = null;
    }
  }

  function placeFloatingPopover(pop, anchorEl) {
    closePopovers();
    pop.classList.add('ws-floating-pop');
    const useBottomSheet = pop.classList.contains('wk-action-popover') && window.innerWidth <= 720;

    if (useBottomSheet) {
      const backdrop = document.createElement('div');
      backdrop.className = 'wk-sheet-backdrop';
      backdrop.addEventListener('click', closePopovers);
      const handle = document.createElement('div');
      handle.className = 'wk-sheet-handle';
      pop.prepend(handle);
      pop.classList.add('wk-bottom-sheet');
      document.body.append(backdrop, pop);
    } else {
      document.body.appendChild(pop);
      const rect = anchorEl.getBoundingClientRect();
      const popRect = pop.getBoundingClientRect();
      const left = Math.min(Math.max(8, rect.left), window.innerWidth - popRect.width - 8);
      const spaceBelow = window.innerHeight - rect.bottom;
      const top = spaceBelow >= popRect.height + 10
        ? rect.bottom + 6
        : Math.max(8, rect.top - popRect.height - 6);
      pop.style.left = `${left}px`;
      pop.style.top = `${top}px`;
    }

    activeCloser = ev => {
      if (!pop.contains(ev.target) && !anchorEl.contains(ev.target)) closePopovers();
    };
    activeEscCloser = ev => {
      if (ev.key === 'Escape') closePopovers();
    };
    document.addEventListener('keydown', activeEscCloser, true);
    setTimeout(() => { if (activeCloser) document.addEventListener('click', activeCloser, true); }, 0);
  }

  function showRatingPopover(targetBtn, currentVal, onSelect) {
    const pop = document.createElement('div');
    pop.className = 'rating-popover';
    [5, 4, 3, 2, 1, 0].forEach(val => {
      const b = document.createElement('button');
      b.type = 'button';
      if (currentVal === val) b.className = 'selected';
      b.textContent = num(val);
      b.addEventListener('click', e => {
        e.stopPropagation();
        onSelect(val);
        closePopovers();
      });
      pop.appendChild(b);
    });
    const clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.textContent = '✕';
    clearBtn.title = bi('মুছুন', 'Clear');
    clearBtn.addEventListener('click', e => {
      e.stopPropagation();
      onSelect(null);
      closePopovers();
    });
    pop.appendChild(clearBtn);
    placeFloatingPopover(pop, targetBtn);
  }

  function showStatusPopover(targetBtn, entryId, onChanged) {
    const live = findLiveEntry(entryId);
    if (!live) return;
    let statuses = normalizeStatuses(live.statuses);

    const pop = document.createElement('div');
    pop.className = 'status-popover';

    const title = document.createElement('div');
    title.className = 'pop-title';
    title.textContent = `${labelBuiltIn(live.subject)} · ${bi('অবস্থা নির্বাচন', 'Select status')}`;
    pop.appendChild(title);

    STATUS_TAGS.forEach(tag => {
      const btn = document.createElement('button');
      btn.type = 'button';
      const active = statuses.includes(tag.id);
      btn.className = `status-opt tone-${tag.tone} ${active ? 'active' : ''}`;
      btn.textContent = `${active ? '✓ ' : ''}${labelBuiltIn(tag.label)}`;
      btn.addEventListener('click', e => {
        e.stopPropagation();
        statuses = toggleStatusId(statuses, tag.id);
        updateEntry(entryId, ent => {
          ent.statuses = statuses;
          const hasNote = Boolean(String(ent.comment || '').trim());
          if (!hasNote && !statuses.some(id => id !== 'homework-not-assigned')) ent.notifyGuardian = false;
        }, { silent: true });
        closePopovers();
        onChanged();
      });
      pop.appendChild(btn);
    });
    placeFloatingPopover(pop, targetBtn);
  }

  function showTagActionPopover(chipEl, entryId, tagText, onRemove) {
    const pop = document.createElement('div');
    pop.className = 'tag-history-popover';

    const head = document.createElement('div');
    head.className = 'pop-title';
    head.textContent = `${bi('ট্যাগ:', 'Tag:')} ${tagText}`;
    pop.appendChild(head);

    const historyHits = CurriculumDB.findTagHistory(identity.id, tagText, store.data);
    const list = document.createElement('div');
    list.className = 'tag-history-list';
    if (historyHits.length) {
      historyHits.slice(0, 6).forEach(hit => {
        const row = document.createElement('div');
        row.className = 'tag-history-row';
        row.textContent = `${labelBuiltIn(hit.monthName)} (${bi(`সপ্তাহ ${num(hit.weekNo)}`, `Week ${num(hit.weekNo)}`)}) · ${labelBuiltIn(hit.day)} · ${labelBuiltIn(hit.subject)}${hit.topic ? `: ${hit.topic}` : ''}`;
        list.appendChild(row);
      });
    } else {
      const empty = document.createElement('div');
      empty.className = 'tag-history-empty';
      empty.textContent = bi('পূর্ববর্তী কোনো তারিখে এই ট্যাগ পাওয়া যায়নি।', 'This tag has not appeared on an earlier date.');
      list.appendChild(empty);
    }
    pop.appendChild(list);

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'tag-remove-btn';
    delBtn.textContent = bi('✕ এই ঘর থেকে ট্যাগ সরান', '✕ Remove tag from this cell');
    delBtn.addEventListener('click', e => {
      e.stopPropagation();
      closePopovers();
      onRemove();
    });
    pop.appendChild(delBtn);

    placeFloatingPopover(pop, chipEl);
  }

  function renderSubtopicChips(entryId, chipsRow) {
    const live = findLiveEntry(entryId);
    chipsRow.innerHTML = '';
    const subtopics = Array.isArray(live?.subtopics) ? live.subtopics : [];

    subtopics.forEach(tag => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'subtopic-chip active';
      chip.textContent = tag;
      chip.title = bi('ইতিহাস দেখতে বা মুছতে ক্লিক করুন', 'Click to view history or remove');
      chip.addEventListener('click', () => {
        showTagActionPopover(chip, entryId, tag, () => {
          updateEntry(entryId, ent => {
            ent.subtopics = (ent.subtopics || []).filter(t => t !== tag);
          }, { silent: true });
          renderSubtopicChips(entryId, chipsRow);
        });
      });
      chipsRow.appendChild(chip);
    });

    const addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'chip-add-btn';
    addBtn.textContent = bi('+ ট্যাগ', '+ Tag');
    addBtn.addEventListener('click', () => {
      const val = prompt(bi('নতুন উপ-টপিক বা অনুশীলনী লিখুন (যেমন: ৪.১, পৃষ্ঠা ১২):', 'Enter a subtopic or exercise tag (e.g. 4.1, Page 12):'));
      const trimmed = (val || '').trim();
      if (!trimmed) return;
      updateEntry(entryId, ent => {
        if (!Array.isArray(ent.subtopics)) ent.subtopics = [];
        if (!ent.subtopics.includes(trimmed)) ent.subtopics.push(trimmed);
      }, { silent: true });
      const updated = findLiveEntry(entryId);
      if (updated?.topic?.trim()) {
        CurriculumDB.upsertCustomTopic({
          curriculum: studentCurriculum,
          classNo: studentClassNo,
          subjectKey: updated.subject,
          title: updated.topic,
          subtopics: updated.subtopics || []
        });
      }
      renderSubtopicChips(entryId, chipsRow);
    });
    chipsRow.appendChild(addBtn);
  }

  function openPickerFor(entryId, topicInput, chipsRow, onSynced) {
    const live = findLiveEntry(entryId);
    if (!live) return;
    openCurriculumPicker({
      studentClass: studentClassNo,
      studentCurriculum,
      studentGroup,
      subjectName: live.subject,
      input: topicInput,
      onSelect: (topicName, subtopics, meta = {}) => {
        topicInput.value = topicName;
        updateEntry(entryId, ent => {
          ent.topic = topicName;
          ent.nodeId = meta.nodeId || null;
          ent.patternId = meta.patternId || null;
          ent.track = meta.track || null;
          if (meta.editionYear) ent.editionYear = meta.editionYear;
          if (Array.isArray(subtopics) && subtopics.length) {
            const merged = new Set([...(ent.subtopics || []), ...subtopics]);
            ent.subtopics = [...merged];
          }
        }, { silent: true });
        renderSubtopicChips(entryId, chipsRow);
        if (typeof onSynced === 'function') onSynced();
      }
    });
  }

  function createNewMonth() {
    const existing = store.data?.months || [];
    const now = new Date();
    const defaultNextIdx = (now.getMonth() + existing.length) % 12;
    const defaultYearOffset = Math.floor((now.getMonth() + existing.length) / 12);
    let selYear = now.getFullYear() + defaultYearOffset;
    let selMonth = defaultNextIdx;
    let alignMode = 'weekOfFirst'; // 'weekOfFirst' | 'firstSat'

    let dialog = document.getElementById('sptCalendarMonthDialog');
    if (!dialog) {
      dialog = document.createElement('dialog');
      dialog.id = 'sptCalendarMonthDialog';
      dialog.className = 'spt-shared-dialog';
      dialog.innerHTML = '<div id="sptCalendarMonthBody"></div>';
      document.body.appendChild(dialog);
    }
    const bodyEl = dialog.querySelector('#sptCalendarMonthBody');
    const esc = v => String(v ?? '').replace(/[&<>'"]/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
    }[c]));

    const matchesExisting = (yr, mi) => existing.find(m =>
      (Number.isInteger(m.year) && Number.isInteger(m.monthIndex) && m.year === yr && m.monthIndex === mi) ||
      m.id === makeCalendarMonthId(yr, mi) ||
      m.name === formatMonthName({ year: yr, monthIndex: mi }, 'bn') ||
      m.name === formatMonthName({ year: yr, monthIndex: mi }, 'en')
    );

    const drawCalModal = () => {
      const en = isEn();
      const startOpts = getCalendarStartOptions(selYear, selMonth);
      const chosenStartIso = alignMode === 'firstSat' ? startOpts.firstSatInMonthIso : startOpts.weekOfFirstIso;
      const weekStarts = buildMonthWeekStarts(selYear, selMonth, chosenStartIso, 5);
      const cells = buildCalendarMonthCells(selYear, selMonth);
      const monthNames = en ? CAL_MONTHS_EN : CAL_MONTHS_BN;
      const monthShorts = en ? MONTHS_SHORT_EN : MONTHS_SHORT_BN;
      const weekdays = en ? WEEKDAYS_SHORT_EN : WEEKDAYS_SHORT_BN;
      const existingHit = matchesExisting(selYear, selMonth);
      const todayIso = new Date();
      const selectedLabel = formatMonthName({ year: selYear, monthIndex: selMonth }, en ? 'en' : 'bn');

      const monthsHtml = monthShorts.map((lbl, idx) => {
        const hit = matchesExisting(selYear, idx);
        const cls = ['spt-cal-month-btn'];
        if (idx === selMonth) cls.push('active');
        if (hit) cls.push('exists');
        return `<button type="button" class="${cls.join(' ')}" data-cal-month="${idx}">
          <span>${esc(lbl)}</span>${hit ? '<b title="Already added">✓</b>' : ''}
        </button>`;
      }).join('');

      const weekIndexForIso = iso => weekStarts.findIndex(ws => {
        const idx = Math.round((new Date(`${iso}T12:00:00`) - new Date(`${ws}T12:00:00`)) / 86400000);
        return idx >= 0 && idx < 7;
      });

      const gridHtml = cells.map(c => {
        const wNo = weekIndexForIso(c.iso);
        const today = isTodayIso(c.iso, todayIso);
        const cls = ['spt-cal-cell'];
        if (!c.inMonth) cls.push('out');
        if (wNo >= 0) cls.push('in-range', `w-band-${wNo % 2}`);
        if (today) cls.push('today');
        return `<span class="${cls.join(' ')}" title="${esc(c.iso)}">${esc(en ? c.day : toBnDigits(c.day))}</span>`;
      }).join('');

      const weeksPreviewHtml = weekStarts.map((ws, i) => `
        <span class="spt-cal-wk-pill"><strong>${en ? `W${i + 1}` : `${['১ম', '২য়', '৩য়', '৪র্থ', '৫ম'][i] || i + 1}`}</strong> ${esc(formatWeekDateRange(ws, en ? 'en' : 'bn'))}</span>
      `).join('');

      const alignHtml = startOpts.satOffset > 0 ? `
        <div class="spt-cal-align-row">
          <span>${en ? 'Week 1 Start:' : '১ম সপ্তাহ শুরু:'}</span>
          <button type="button" class="spt-seg-btn ${alignMode === 'weekOfFirst' ? 'active' : ''}" data-cal-align="weekOfFirst">
            ${en ? `Include 1st (${formatShortDayDate(startOpts.weekOfFirstIso, 'en')})` : `১ম তারিখসহ (${formatShortDayDate(startOpts.weekOfFirstIso, 'bn')})`}
          </button>
          <button type="button" class="spt-seg-btn ${alignMode === 'firstSat' ? 'active' : ''}" data-cal-align="firstSat">
            ${en ? `1st Saturday (${formatShortDayDate(startOpts.firstSatInMonthIso, 'en')})` : `প্রথম শনিবার (${formatShortDayDate(startOpts.firstSatInMonthIso, 'bn')})`}
          </button>
        </div>` : '';

      bodyEl.innerHTML = `<section class="spt-cal-modal modal-card wide">
        <header class="spt-modal-head">
          <div>
            <p class="spt-kicker">${en ? 'Calendar Month Picker' : 'ক্যালেন্ডার থেকে মাস নির্বাচন'}</p>
            <h2>${esc(selectedLabel)}</h2>
          </div>
          <button type="button" class="spt-close-btn close-button" data-cal-close aria-label="${en ? 'Close' : 'বন্ধ করুন'}">×</button>
        </header>

        <div class="spt-cal-year-bar">
          <button type="button" class="wk-step-btn" data-cal-year="-1" aria-label="${en ? 'Previous year' : 'আগের বছর'}">‹</button>
          <strong>${esc(en ? selYear : toBnDigits(selYear))}</strong>
          <button type="button" class="wk-step-btn" data-cal-year="1" aria-label="${en ? 'Next year' : 'পরের বছর'}">›</button>
        </div>

        <div class="spt-cal-months-grid">${monthsHtml}</div>

        <div class="spt-cal-board">
          <div class="spt-cal-weekdays">${weekdays.map(w => `<span>${esc(w)}</span>`).join('')}</div>
          <div class="spt-cal-days">${gridHtml}</div>
        </div>

        ${alignHtml}

        <div class="spt-cal-weeks-preview">${weeksPreviewHtml}</div>

        ${existingHit ? `<p class="spt-cal-exists-note">${en ? `"${selectedLabel}" already exists for this student. You can jump right to it or create an extra copy.` : `এই শিক্ষার্থীর জন্য "${selectedLabel}" আগে থেকেই আছে। চাইলে সরাসরি ওটিতে যেতে পারেন।`}</p>` : ''}

        <footer class="spt-modal-foot">
          <button type="button" class="spt-btn-ghost" data-cal-close>${en ? 'Cancel' : 'বাতিল'}</button>
          ${existingHit
            ? `<button type="button" class="spt-btn-ghost" data-cal-create-extra>${en ? 'Create Extra Copy' : 'আরেকটি কপি বানান'}</button>
               <button type="button" class="spt-btn-primary btn teal" data-cal-open-existing>${en ? `Open ${monthNames[selMonth]}` : `${monthNames[selMonth]}-এ যান`}</button>`
            : `<button type="button" class="spt-btn-primary btn teal" data-cal-create>${en ? `Create ${monthNames[selMonth]}` : `${monthNames[selMonth]} তৈরি করুন`}</button>`}
        </footer>
      </section>`;
    };

    const createMonthRecord = forceExtra => {
      const en = isEn();
      const hit = !forceExtra && matchesExisting(selYear, selMonth);
      if (hit) {
        activeMonthId = hit.id;
        activeMonth = hit;
        activeWeekIndex = 0;
        store.update(d => { d.activeMonthId = hit.id; }, { silent: true });
        dialog.close();
        render();
        return;
      }
      const routine = store.routines?.find(r => r.id === store.data?.activeRoutineId) || store.routines?.[0];
      if (!routine) return;
      const startOpts = getCalendarStartOptions(selYear, selMonth);
      const chosenStartIso = alignMode === 'firstSat' ? startOpts.firstSatInMonthIso : startOpts.weekOfFirstIso;
      const weekStarts = buildMonthWeekStarts(selYear, selMonth, chosenStartIso, 5);
      const baseId = makeCalendarMonthId(selYear, selMonth);
      const idTaken = (store.data?.months || []).some(m => m.id === baseId);
      const mId = idTaken ? makeId('month') : baseId;
      const keys = newWeekKeys(makeId);
      const monthObj = {
        id: mId,
        name: formatMonthName({ year: selYear, monthIndex: selMonth }, en ? 'en' : 'bn'),
        year: selYear,
        monthIndex: selMonth,
        weekStarts,
        weeks: keys
      };
      store.update(d => {
        d.activeMonthId = mId;
        d.months.push(monthObj);
        keys.forEach(k => { d.weeks[k] = entriesFromRoutine(routine, makeId); });
      }, { silent: true });
      activeMonthId = mId;
      activeMonth = store.data?.months?.find(m => m.id === mId) || store.data?.months?.[0];
      activeWeekIndex = 0;
      dialog.close();
      render();
      showWsToast(en ? `Created ${monthObj.name} with calendar dates.` : `ক্যালেন্ডার তারিখসহ ${monthObj.name} তৈরি হয়েছে।`);
    };

    drawCalModal();
    if (!dialog.open) dialog.showModal();

    bodyEl.onclick = e => {
      if (e.target.closest('[data-cal-close]')) {
        dialog.close();
        bodyEl.innerHTML = '';
        return;
      }
      const yBtn = e.target.closest('[data-cal-year]');
      if (yBtn) {
        selYear += Number(yBtn.dataset.calYear || 0);
        drawCalModal();
        return;
      }
      const mBtn = e.target.closest('[data-cal-month]');
      if (mBtn) {
        selMonth = Number(mBtn.dataset.calMonth || 0);
        drawCalModal();
        return;
      }
      const alBtn = e.target.closest('[data-cal-align]');
      if (alBtn) {
        alignMode = alBtn.dataset.calAlign === 'firstSat' ? 'firstSat' : 'weekOfFirst';
        drawCalModal();
        return;
      }
      if (e.target.closest('[data-cal-open-existing]')) {
        createMonthRecord(false);
        return;
      }
      if (e.target.closest('[data-cal-create]')) {
        createMonthRecord(false);
        return;
      }
      if (e.target.closest('[data-cal-create-extra]')) {
        createMonthRecord(true);
      }
    };
  }

  function createCompletionSyncButton(entryId, topicInput, extraClass = '') {
    const btn = document.createElement('button');
    btn.type = 'button';
    const paint = () => {
      const live = findLiveEntry(entryId);
      const topicVal = (topicInput?.value ?? live?.topic ?? '').trim();
      const done = Boolean(live && isEntryCompletedInChecklist({
        data: store.data,
        subjectName: live.subject,
        nodeId: live.nodeId,
        patternId: live.patternId,
        topicTitle: topicVal
      }));
      btn.className = `btn-sync-complete ${done ? 'done' : ''} ${extraClass}`.trim();
      btn.textContent = done ? bi('✓ সম্পন্ন', '✓ Done') : bi('☐ চলমান', '☐ Ongoing');
      btn.title = done
        ? bi('চেকলিস্ট ও সিলেবাস অগ্রগতিতে সম্পন্ন হিসেবে চিহ্নিত (ক্লিক করে পূর্বাবস্থায় ফেরান)', 'Marked completed in Checklist & Progress (click to undo)')
        : bi('এই পাঠ/ধরন শেষ হলে ক্লিক করুন — চেকলিস্ট ও সিলেবাস অগ্রগতিতে অটো-টিক হবে', 'Mark finished — auto-ticks Checklist & Syllabus Progress');
    };
    paint();
    btn.addEventListener('click', () => {
      const live = findLiveEntry(entryId);
      const topicVal = (topicInput?.value ?? live?.topic ?? '').trim();
      if (!topicVal && !live?.nodeId && !live?.patternId) {
        alert(bi('প্রথমে আজকের পাঠ বা প্রশ্নের ধরন নির্বাচন করুন অথবা লিখুন।', 'Pick or type a lesson / pattern first.'));
        topicInput?.focus();
        return;
      }
      if (live && live.topic !== topicVal) {
        updateEntry(entryId, ent => { ent.topic = topicVal; }, { silent: true, skipDbLog: true });
      }
      const nextCompleted = !isEntryCompletedInChecklist({
        data: store.data,
        subjectName: live.subject,
        nodeId: live.nodeId,
        patternId: live.patternId,
        topicTitle: topicVal
      });
      syncWeeklyEntryToChecklist({
        store,
        studentCurriculum,
        studentClassNo,
        entry: { ...live, topic: topicVal },
        completed: nextCompleted
      });
      paint();
    });
    return { button: btn, refresh: paint };
  }

  function applyRoutineToWeek() {
    const activeId = store.data?.activeRoutineId;
    const routine = store.routines?.find(r => r.id === activeId) || store.routines?.[0];
    if (!routine) return;
    const weekKey = getWeekKey();
    if (!weekKey) return;

    const current = getEntries();
    const keepMap = new Map();
    const droppedWithWork = [];
    current.forEach(e => {
      const key = `${e.day}::${e.subject}`;
      const hasWork = Boolean(e.topic?.trim() || e.comment?.trim() || e.academic !== null || e.homework !== null || e.attention !== null || (e.statuses || []).length);
      const stillInRoutine = (routine.days?.[e.day] || []).includes(e.subject);
      if (stillInRoutine && !keepMap.has(key)) {
        keepMap.set(key, e);
      } else if (hasWork) {
        droppedWithWork.push(`${e.day} (${e.subject})`);
      }
    });

    const msg = droppedWithWork.length
      ? bi(`রুটিন প্রয়োগ করলে ${droppedWithWork.length}টি লিখিত সারি (${droppedWithWork.slice(0, 3).join(', ')}) বাদ পড়বে। মিল থাকা বিষয়ের লেখা রাখা হবে। এগিয়ে যাবেন?`, `Applying the routine removes ${droppedWithWork.length} written row(s) (${droppedWithWork.slice(0, 3).join(', ')}). Matching subjects stay. Continue?`)
      : bi('বর্তমান সপ্তাহে সক্রিয় রুটিন অনুযায়ী বিষয়সমূহ সাজাবেন?', 'Arrange this week’s subjects using the active routine?');
    if (!confirm(msg)) return;

    store.update(draft => {
      const nextEntries = DAYS.flatMap(day => {
        const subjects = routine.days?.[day] || [];
        const unifiedTime = routine.times?.[day] || '';
        return subjects.map(subject => {
          const existing = keepMap.get(`${day}::${subject}`);
          if (existing) return existing;
          return {
            id: `entry-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            day, subject, time: unifiedTime, topic: '', subtopics: [],
            nodeId: null, editionYear: null, academic: null, homework: null,
            attention: null, comment: '', statuses: [], notifyGuardian: false
          };
        });
      });
      draft.weeks[weekKey] = nextEntries;
    }, { silent: true });
    render();
  }

  function triggerPrint(mode) {
    document.body.classList.toggle('ws-print-blank', mode === 'blank');
    document.body.classList.toggle('ws-print-complete', mode === 'complete');
    window.print();
    setTimeout(() => document.body.classList.remove('ws-print-blank', 'ws-print-complete'), 400);
  }

  function buildMonthSelect() {
    const sel = document.createElement('select');
    sel.className = 'weekly-select';
    (store.data?.months || []).forEach(m => {
      const opt = document.createElement('option');
      opt.value = m.id;
      opt.textContent = formatMonthName(m, isEn() ? 'en' : 'bn');
      opt.selected = m.id === activeMonthId;
      sel.appendChild(opt);
    });
    sel.addEventListener('change', e => {
      activeMonthId = e.target.value;
      const hit = store.data?.months?.find(m => m.id === activeMonthId) || store.data?.months?.[0];
      activeMonth = hit;
      activeWeekIndex = 0;
      store.update(d => { d.activeMonthId = hit?.id || d.activeMonthId; }, { silent: true });
      render();
    });
    return sel;
  }

  function buildRoutineSelect() {
    const sel = document.createElement('select');
    sel.className = 'weekly-select';
    sel.title = bi('সক্রিয় রুটিন', 'Active routine');
    (store.routines || []).forEach(rt => {
      const opt = document.createElement('option');
      opt.value = rt.id;
      opt.textContent = labelBuiltIn(rt.name);
      opt.selected = rt.id === store.data?.activeRoutineId;
      sel.appendChild(opt);
    });
    sel.addEventListener('change', e => {
      store.update(d => { d.activeRoutineId = e.target.value; }, { silent: true });
    });
    return sel;
  }

  function buildWeekTabs() {
    const weekTabs = document.createElement('div');
    weekTabs.className = 'week-tabs';
    const weekLabelsBn = ['১ম', '২য়', '৩য়', '৪র্থ', '৫ম'];
    const weekStarts = resolveMonthWeekStarts(activeMonth);
    (activeMonth?.weeks || []).forEach((wKey, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `week-tab-btn ${idx === activeWeekIndex ? 'active' : ''}`;
      const baseLabel = isEn() ? `W${idx + 1}` : `${weekLabelsBn[idx] || idx + 1} সপ্তাহ`;
      const rangeStr = weekStarts?.[idx] ? formatWeekDateRange(weekStarts[idx], isEn() ? 'en' : 'bn') : '';
      if (rangeStr) {
        const strong = document.createElement('span');
        strong.textContent = baseLabel;
        const sub = document.createElement('small');
        sub.className = 'wk-tab-range';
        sub.textContent = rangeStr;
        btn.append(strong, sub);
      } else {
        btn.textContent = baseLabel;
      }
      btn.addEventListener('click', () => { activeWeekIndex = idx; render(); });
      weekTabs.appendChild(btn);
    });
    return weekTabs;
  }

  function bindEntryTopicEvents(entry, textarea, syncCtl) {
    bindImeInput(textarea, val => {
      updateEntry(entry.id, ent => {
        if (ent.nodeId && ent.topic !== val) ent.nodeId = null;
        ent.topic = val;
      }, { silent: true, skipDbLog: true });
      syncCtl.refresh();
    });
    textarea.addEventListener('blur', e => {
      const rawVal = e.target.value;
      const v = rawVal.trim();
      updateEntry(entry.id, ent => {
        if (ent.nodeId && ent.topic !== rawVal) ent.nodeId = null;
        ent.topic = rawVal;
      }, { silent: true, skipDbLog: true });
      const live = findLiveEntry(entry.id);
      if (live) {
        CurriculumDB.recordEvaluation({
          studentId: identity.id,
          weekKey: getWeekKey(),
          entry: live,
          curriculum: studentCurriculum,
          classNo: studentClassNo
        });
      }
      if (v && !live?.nodeId) {
        CurriculumDB.upsertCustomTopic({
          curriculum: studentCurriculum,
          classNo: studentClassNo,
          subjectKey: entry.subject,
          title: v,
          subtopics: live?.subtopics || []
        });
      }
      syncCtl.refresh();
    });
  }

  function createRatingControlBox(entry, fieldName, onAfterRate) {
    const numBox = document.createElement('button');
    numBox.type = 'button';
    const rail = document.createElement('div');
    rail.className = 'rating-bar-rail';
    const fill = document.createElement('div');

    const paintRating = val => {
      const rated = typeof val === 'number';
      numBox.className = `rating-number-box ${rated ? 'rated' : ''} tone-${ratingTone(val)}`;
      numBox.textContent = rated ? num(val) : '';
      fill.className = `rating-bar-fill tone-${ratingTone(val)}`;
      fill.style.width = `${ratingRail(val)}%`;
    };
    paintRating(entry[fieldName]);

    numBox.addEventListener('click', e => {
      e.stopPropagation();
      const live = findLiveEntry(entry.id);
      showRatingPopover(numBox, live?.[fieldName] ?? null, val => {
        updateEntry(entry.id, ent => { ent[fieldName] = val; }, { silent: true });
        paintRating(val);
        onAfterRate();
      });
    });

    rail.appendChild(fill);
    return { numBox, rail };
  }

  function buildViewSwitcher() {
    const switcher = document.createElement('div');
    switcher.className = 'view-switcher';
    [
      ['modern', 'view', bi('কার্ড', 'Grid')],
      ['stack', null, bi('মোবাইল স্ট্যাক', 'Mobile Cards')],
      ['classic', null, bi('ক্লাসিক', 'Table')]
    ].forEach(([mode, ico, lbl]) => {
      const btn = ico
        ? makeIconBtn(ico, lbl, `view-switch-btn ${viewMode === mode ? 'active' : ''}`)
        : document.createElement('button');
      if (!ico) {
        btn.type = 'button';
        btn.className = `view-switch-btn ${viewMode === mode ? 'active' : ''}`;
        btn.textContent = lbl;
      }
      btn.dataset.wkView = mode;
      btn.addEventListener('click', () => {
        viewMode = mode;
        localStorage.setItem('spt-weekly-view-mode', mode);
        render();
      });
      switcher.appendChild(btn);
    });
    return switcher;
  }

  function openLayoutSettings() {
    openAppSettingsModal({
      lang: isEn() ? 'en' : 'bn',
      onChanged: () => {
        toolbarVariant = getToolbarVariant();
        footerVariant = getFooterVariant();
        render();
      }
    });
  }

  function openActionPopoverMenu(anchorBtn, sectionFilter = 'all') {
    const pop = document.createElement('div');
    pop.className = 'wk-action-popover';

    const addSection = (titleText, nodes) => {
      const sec = document.createElement('div');
      sec.className = 'wk-pop-section';
      const h = document.createElement('small');
      h.textContent = titleText;
      sec.appendChild(h);
      nodes.forEach(n => sec.appendChild(n));
      pop.appendChild(sec);
    };

    if (sectionFilter === 'all' || sectionFilter === 'routine') {
      const addMonthBtn = makeIconBtn('calendar', bi('নতুন মাস যোগ করুন', 'Add New Month'), 'wk-pop-btn');
      addMonthBtn.addEventListener('click', () => { closePopovers(); createNewMonth(); });

      const editRtBtn = makeIconBtn('sliders', bi('রুটিন সম্পাদনা', 'Edit Routine'), 'wk-pop-btn');
      editRtBtn.addEventListener('click', () => {
        closePopovers();
        openRoutineEditor({ store, studentCurriculum, studentClassNo, studentGroup, onAfterSave: () => render() });
      });

      const applyRtBtn = makeIconBtn('sync', bi('সপ্তাহে প্রয়োগ করুন', 'Apply Routine to Week'), 'wk-pop-btn');
      applyRtBtn.addEventListener('click', () => { closePopovers(); applyRoutineToWeek(); });

      if (sectionFilter === 'all') addSection(bi('মাস ও ভিউ', 'Month & View'), [addMonthBtn, buildViewSwitcher()]);
      addSection(bi('সক্রিয় রুটিন', 'Active Routine'), [buildRoutineSelect(), editRtBtn, applyRtBtn]);
    }

    if (sectionFilter === 'all' || sectionFilter === 'print') {
      const studioBtn = makeIconBtn('print', bi('🖨 প্রিন্ট স্টুডিও (½ A4)', '🖨 Print Studio (½ A4)'), 'wk-pop-btn');
      studioBtn.addEventListener('click', () => {
        closePopovers();
        openWeeklyPrintModal({
          store,
          identity,
          activeMonth,
          activeWeekKey: getWeekKey(),
          dayOrder: DAYS,
          onToast: msg => showWsToast(msg)
        });
      });
      const row = document.createElement('div');
      row.className = 'wk-pop-pair';
      const bBlank = makeIconBtn('print', bi('ফাঁকা শিট', 'Blank'), 'wk-pop-btn');
      bBlank.addEventListener('click', () => { closePopovers(); triggerPrint('blank'); });
      const bFull = makeIconBtn('print', bi('সম্পন্ন শিট', 'Filled'), 'wk-pop-btn');
      bFull.addEventListener('click', () => { closePopovers(); triggerPrint('complete'); });
      row.append(bBlank, bFull);
      addSection(bi('প্রিন্ট / PDF', 'Print / PDF'), [studioBtn, row]);
    }

    if (sectionFilter === 'all') {
      const settingsBtn = makeIconBtn('settings', bi('লেআউট ও থিম সেটিংস', 'Layout & Display Settings'), 'wk-pop-btn');
      settingsBtn.addEventListener('click', () => { closePopovers(); openLayoutSettings(); });
      addSection(bi('পছন্দ ও অপ্টিমাইজেশন', 'Customization'), [settingsBtn]);
    }

    if (sectionFilter === 'period') {
      const addMonthBtn = makeIconBtn('calendar', bi('নতুন মাস যোগ করুন', 'Add New Month'), 'wk-pop-btn');
      addMonthBtn.addEventListener('click', () => { closePopovers(); createNewMonth(); });
      addSection(bi('মাস ও সপ্তাহ নির্বাচন', 'Select Month & Week'), [buildMonthSelect(), buildWeekTabs(), addMonthBtn]);
    }

    placeFloatingPopover(pop, anchorBtn);
  }

  function renderToolbar() {
    const toolbar = document.createElement('div');
    toolbar.className = `weekly-toolbar mode-${toolbarVariant.toLowerCase()}`;
    const langCode = isEn() ? 'en' : 'bn';
    const weekStarts = resolveMonthWeekStarts(activeMonth);
    const activeRange = weekStarts?.[activeWeekIndex] ? formatWeekDateRange(weekStarts[activeWeekIndex], langCode) : '';

    const makePrintStudioTrigger = (compact = false) => {
      const btn = makeIconBtn('print', compact ? bi('প্রিন্ট', 'Print') : bi('প্রিন্ট / PDF', 'Print / PDF'), 'wk-print-studio-btn');
      btn.dataset.action = 'open-weekly-print-studio';
      btn.addEventListener('click', () => openWeeklyPrintModal({
        store,
        identity,
        activeMonth,
        activeWeekKey: getWeekKey(),
        dayOrder: DAYS,
        onToast: msg => showWsToast(msg)
      }));
      return btn;
    };

    if (toolbarVariant === 'B') {
      // Option B: 1-Row Ultra-Compact + Picker Popovers
      const weekShort = isEn() ? `W${activeWeekIndex + 1}` : `${['১ম', '২য়', '৩য়', '৪র্থ', '৫ম'][activeWeekIndex] || activeWeekIndex + 1} সপ্তাহ`;
      const periodBtn = document.createElement('button');
      periodBtn.type = 'button';
      periodBtn.className = 'wk-period-pill';
      periodBtn.textContent = `${formatMonthName(activeMonth || '', langCode)} · ${weekShort}${activeRange ? ` (${activeRange})` : ''} ▾`;
      periodBtn.addEventListener('click', e => { e.stopPropagation(); openActionPopoverMenu(periodBtn, 'period'); });

      const rightBtns = document.createElement('div');
      rightBtns.className = 'wk-icon-cluster';

      const nextModeLabel = viewMode === 'modern' ? bi('গ্রিড', 'Grid') : (viewMode === 'stack' ? bi('স্ট্যাক', 'Stack') : bi('টেবিল', 'Table'));
      const toggleViewBtn = makeIconBtn('view', nextModeLabel, 'btn-routine compact-ico-btn', bi('ভিউ বদলান', 'Switch View'));
      toggleViewBtn.addEventListener('click', () => {
        const order = ['modern', 'stack', 'classic'];
        viewMode = order[(order.indexOf(viewMode) + 1) % order.length];
        localStorage.setItem('spt-weekly-view-mode', viewMode);
        render();
      });

      const rtPopBtn = makeIconBtn('sliders', '', 'btn-routine compact-ico-btn', bi('রুটিন ও অপশন', 'Routine & Options'));
      rtPopBtn.addEventListener('click', e => { e.stopPropagation(); openActionPopoverMenu(rtPopBtn, 'routine'); });

      const cfgBtn = makeIconBtn('settings', '', 'btn-routine compact-ico-btn', bi('সেটিংস ও লেআউট', 'Layout Settings'));
      cfgBtn.addEventListener('click', () => { closePopovers(); openLayoutSettings(); });

      rightBtns.append(toggleViewBtn, rtPopBtn, cfgBtn, makePrintStudioTrigger(true));
      toolbar.append(periodBtn, rightBtns);
      return toolbar;
    }

    if (toolbarVariant === 'C') {
      // Option C: 2 Visible Rows + Expandable In-Place Drawer
      const row1 = document.createElement('div');
      row1.className = 'wk-row-split';

      const left1 = document.createElement('div');
      left1.className = 'wk-inline-group';
      const addMonthBtn = makeIconBtn('calendar', bi('＋ মাস', '＋ Month'), 'btn-routine');
      addMonthBtn.addEventListener('click', createNewMonth);
      left1.append(buildMonthSelect(), addMonthBtn);

      const right1 = document.createElement('div');
      right1.className = 'wk-inline-group';
      const toggleDrawer = makeIconBtn('sliders', optionCExpanded ? bi('▾ রুটিন ও প্রিন্ট', '▾ Routine & Print') : bi('▸ রুটিন ও প্রিন্ট', '▸ Routine & Print'), `btn-routine ${optionCExpanded ? 'active' : ''}`);
      toggleDrawer.addEventListener('click', () => { optionCExpanded = !optionCExpanded; render(); });
      const cfgBtn = makeIconBtn('settings', '', 'btn-routine compact-ico-btn', bi('সেটিংস ও লেআউট', 'Layout Settings'));
      cfgBtn.addEventListener('click', openLayoutSettings);
      right1.append(buildViewSwitcher(), toggleDrawer, cfgBtn);

      row1.append(left1, right1);
      const studioBtnC = makePrintStudioTrigger(true);
      row1.append(studioBtnC);
      toolbar.append(row1, buildWeekTabs());

      if (optionCExpanded) {
        const drawer = document.createElement('div');
        drawer.className = 'wk-expand-drawer';

        const editBtn = makeIconBtn('sliders', bi('রুটিন সম্পাদনা', 'Edit Routine'));
        editBtn.addEventListener('click', () => openRoutineEditor({ store, studentCurriculum, studentClassNo, studentGroup, onAfterSave: () => render() }));
        const applyBtn = makeIconBtn('sync', bi('সপ্তাহে প্রয়োগ', 'Apply'));
        applyBtn.addEventListener('click', applyRoutineToWeek);
        const blankBtn = makeIconBtn('print', bi('ফাঁকা প্রিন্ট', 'Blank Print'));
        blankBtn.addEventListener('click', () => triggerPrint('blank'));
        const fullBtn = makeIconBtn('print', bi('সম্পন্ন প্রিন্ট', 'Filled Print'));
        fullBtn.addEventListener('click', () => triggerPrint('complete'));

        drawer.append(buildRoutineSelect(), editBtn, applyBtn, blankBtn, fullBtn);
        toolbar.appendChild(drawer);
      }
      return toolbar;
    }

    // Default / Option A (#1 Best Pick): 2-Row Focus Bar + Action Menu
    const topRow = document.createElement('div');
    topRow.className = 'wk-row-split';

    const monthStep = document.createElement('div');
    monthStep.className = 'wk-month-stepper';
    const months = store.data?.months || [];
    const curIdx = Math.max(0, months.findIndex(m => m.id === activeMonthId));

    const prevM = document.createElement('button');
    prevM.type = 'button';
    prevM.className = 'wk-step-btn';
    prevM.textContent = '‹';
    prevM.disabled = curIdx <= 0;
    prevM.addEventListener('click', () => {
      const m = months[curIdx - 1];
      if (!m) return;
      activeMonthId = m.id; activeMonth = m; activeWeekIndex = 0;
      store.update(d => { d.activeMonthId = m.id; }, { silent: true });
      render();
    });

    const nextM = document.createElement('button');
    nextM.type = 'button';
    nextM.className = 'wk-step-btn';
    nextM.textContent = '›';
    nextM.disabled = curIdx >= months.length - 1;
    nextM.addEventListener('click', () => {
      const m = months[curIdx + 1];
      if (!m) return;
      activeMonthId = m.id; activeMonth = m; activeWeekIndex = 0;
      store.update(d => { d.activeMonthId = m.id; }, { silent: true });
      render();
    });
    const addMonthInline = makeIconBtn('calendar', '', 'wk-step-btn', bi('ক্যালেন্ডার থেকে নতুন মাস যোগ করুন', 'Add month from calendar'));
    addMonthInline.addEventListener('click', createNewMonth);
    monthStep.append(prevM, buildMonthSelect(), nextM, addMonthInline);

    const printStudioBtn = makeIconBtn('print', bi('প্রিন্ট / PDF', 'Print / PDF'), 'wk-print-studio-btn');
    printStudioBtn.dataset.action = 'open-weekly-print-studio';
    printStudioBtn.addEventListener('click', () => openWeeklyPrintModal({
      store,
      identity,
      activeMonth,
      activeWeekKey: getWeekKey(),
      dayOrder: DAYS,
      onToast: msg => showWsToast(msg)
    }));
    const actionMenuBtn = makeIconBtn('dots', bi('অপশন ▾', 'Actions ▾'), 'btn-routine wk-menu-trigger');
    actionMenuBtn.addEventListener('click', e => {
      e.stopPropagation();
      openActionPopoverMenu(actionMenuBtn, 'all');
    });

    topRow.append(monthStep, printStudioBtn, actionMenuBtn);
    toolbar.append(topRow, buildWeekTabs());
    return toolbar;
  }

  function render() {
    closePopovers();
    container.innerHTML = '';
    const root = document.createElement('div');
    root.className = 'weekly-report-root';

    root.appendChild(renderToolbar());

    const entries = getEntries();
    const bodyView = viewMode === 'classic'
      ? renderClassicView(entries)
      : (viewMode === 'stack' ? renderStackView(entries) : renderModernView(entries));
    root.appendChild(bodyView);
    container.appendChild(root);
  }

  function renderStackView(entries) {
    const wrap = document.createElement('div');
    wrap.className = 'stack-view-container';
    const gCfg = loadGradingConfig();

    DAYS.forEach((dayName, dayIndex) => {
      const dayEntries = entries.filter(e => e.day === dayName);
      const iso = getDayIsoForMonthWeek(activeMonth, activeWeekIndex, dayIndex);
      const shortDate = iso ? formatShortDayDate(iso, isEn() ? 'en' : 'bn') : '';
      const today = Boolean(iso && isTodayIso(iso));

      const dayCard = document.createElement('article');
      dayCard.className = `day-card stack-day-card ${today ? 'is-today-card' : ''}`;

      if (!dayEntries.length) {
        const emptyHead = document.createElement('div');
        emptyHead.className = 'empty-day-head';
        const dName = document.createElement('strong');
        dName.textContent = shortDate ? `${labelBuiltIn(dayName)} · ${shortDate}` : `${labelBuiltIn(dayName)} · ${bi(`দিন ${num(dayIndex + 1)}`, `Day ${num(dayIndex + 1)}`)}`;
        const dOff = document.createElement('span');
        dOff.textContent = bi('নির্ধারিত বিষয় নেই (ছুটি)', 'No classes scheduled (Off)');
        emptyHead.append(dName, dOff);
        dayCard.appendChild(emptyHead);
        wrap.appendChild(dayCard);
        return;
      }

      const head = document.createElement('div');
      head.className = 'date-banner-bar stack-day-head';
      const titleSide = document.createElement('div');
      titleSide.className = 'day-title-box';
      const dTitle = document.createElement('span');
      dTitle.className = 'day-name';
      dTitle.textContent = labelBuiltIn(dayName);
      const dDate = document.createElement('span');
      dDate.className = 'day-date';
      dDate.textContent = shortDate ? `· ${shortDate}` : `· ${bi(`দিন ${num(dayIndex + 1)}`, `Day ${num(dayIndex + 1)}`)}`;
      titleSide.append(dTitle, dDate);

      const scoreBadge = document.createElement('span');
      scoreBadge.className = 'day-score-badge';
      updateScoreBadge(scoreBadge, dayEntries);
      head.append(titleSide, scoreBadge);
      dayCard.appendChild(head);

      const subjList = document.createElement('div');
      subjList.className = 'stack-subj-list';

      dayEntries.forEach(entry => {
        const card = document.createElement('div');
        card.className = 'stack-subj-card';

        const topRow = document.createElement('div');
        topRow.className = 'stack-subj-top';
        const pill = document.createElement('span');
        pill.className = 'subject-pill';
        pill.textContent = labelBuiltIn(entry.subject);
        topRow.appendChild(pill);
        if (entry.time) {
          const tSpan = document.createElement('small');
          tSpan.className = 'stack-time-tag';
          tSpan.textContent = entry.time;
          topRow.appendChild(tSpan);
        }
        card.appendChild(topRow);

        const textarea = document.createElement('textarea');
        textarea.className = 'topic-lines-input';
        textarea.placeholder = bi('আজকের পাঠ…', 'Today’s lesson…');
        textarea.value = entry.topic || '';

        const chipsRow = document.createElement('div');
        chipsRow.className = 'subtopic-chips-row';
        const syncCtl = createCompletionSyncButton(entry.id, textarea);
        bindEntryTopicEvents(entry, textarea, syncCtl);
        renderSubtopicChips(entry.id, chipsRow);

        const pickRow = document.createElement('div');
        pickRow.className = 'topic-action-pair';
        const pickBtn = document.createElement('button');
        pickBtn.type = 'button';
        pickBtn.className = 'btn-pick-curriculum';
        pickBtn.textContent = bi('📚 বই / ধাঁচ', '📚 Book / Pattern');
        pickBtn.addEventListener('click', () => openPickerFor(entry.id, textarea, chipsRow, syncCtl.refresh));
        pickRow.append(pickBtn, syncCtl.button);
        card.append(textarea, pickRow, chipsRow);

        const ratesGrid = document.createElement('div');
        ratesGrid.className = 'stack-rates-grid';
        [
          ['academic', getEvalCriterionLabel('academic', 'bn', true, gCfg), getEvalCriterionLabel('academic', 'en', true, gCfg)],
          ['homework', getEvalCriterionLabel('homework', 'bn', true, gCfg), getEvalCriterionLabel('homework', 'en', true, gCfg)],
          ['attention', getEvalCriterionLabel('attention', 'bn', true, gCfg), getEvalCriterionLabel('attention', 'en', true, gCfg)]
        ].forEach(([field, lBn, lEn]) => {
          const cell = document.createElement('div');
          cell.className = 'stack-rate-cell';
          const lbl = document.createElement('small');
          lbl.textContent = bi(lBn, lEn);
          const { numBox, rail } = createRatingControlBox(entry, field, () => updateScoreBadge(scoreBadge, dayEntries));
          cell.append(lbl, numBox, rail);
          ratesGrid.appendChild(cell);
        });
        card.appendChild(ratesGrid);
        subjList.appendChild(card);
      });

      dayCard.append(subjList, renderDayFooter(dayName, dayEntries));
      wrap.appendChild(dayCard);
    });
    return wrap;
  }

  function updateScoreBadge(badgeEl, dayEntries) {
    const liveEntries = dayEntries.map(e => findLiveEntry(e.id) || e);
    const sc = scoreOf(liveEntries);
    badgeEl.textContent = sc.count
      ? bi(`গড়: ${num(sc.average)}/৫`, `Avg: ${num(sc.average)}/5`)
      : bi('স্কোর দিন', 'Rate day');
  }

  function renderModernView(entries) {
    const wrap = document.createElement('div');
    wrap.className = 'modern-view-container';

    const getDayBadgeMeta = dayIndex => {
      const iso = getDayIsoForMonthWeek(activeMonth, activeWeekIndex, dayIndex);
      if (!iso) return { iso: null, shortDate: '', today: false };
      return {
        iso,
        shortDate: formatShortDayDate(iso, isEn() ? 'en' : 'bn'),
        today: isTodayIso(iso)
      };
    };

    DAYS.forEach((dayName, dayIndex) => {
      const dayEntries = entries.filter(e => e.day === dayName);
      const dayMeta = getDayBadgeMeta(dayIndex);
      const dayCard = document.createElement('article');
      dayCard.className = `day-card ${dayMeta.today ? 'is-today-card' : ''}`;

      if (!dayEntries.length) {
        const emptyHead = document.createElement('div');
        emptyHead.className = 'empty-day-head';
        const dName = document.createElement('strong');
        dName.textContent = dayMeta.shortDate
          ? `${labelBuiltIn(dayName)} · ${dayMeta.shortDate}`
          : `${labelBuiltIn(dayName)} · ${bi(`দিন ${num(dayIndex + 1)}`, `Day ${num(dayIndex + 1)}`)}`;
        const dOff = document.createElement('span');
        dOff.textContent = bi('নির্ধারিত বিষয় নেই (ছুটি)', 'No classes scheduled (Off)');
        emptyHead.append(dName, dOff);
        dayCard.appendChild(emptyHead);
        wrap.appendChild(dayCard);
        return;
      }

      const scrollWrap = document.createElement('div');
      scrollWrap.className = 'modern-grid-scroll';

      const table = document.createElement('table');
      table.className = 'modern-day-table';
      table.style.setProperty('--subj-cols', String(dayEntries.length));

      // Row 1: Date Row (Matches sketch: Left vertical "Date", top full-span weekday banner)
      const rowDate = document.createElement('tr');
      rowDate.className = 'row-date';
      rowDate.appendChild(buildSideLabel('তারিখ', 'Date'));

      const tdDate = document.createElement('td');
      tdDate.className = 'date-banner-cell';
      tdDate.colSpan = dayEntries.length;

      const dateBar = document.createElement('div');
      dateBar.className = 'date-banner-bar';

      const titleSide = document.createElement('div');
      titleSide.className = 'day-title-box';
      const dayTitle = document.createElement('span');
      dayTitle.className = 'day-name';
      dayTitle.textContent = labelBuiltIn(dayName);
      const dayNum = document.createElement('span');
      dayNum.className = 'day-date';
      dayNum.textContent = dayMeta.shortDate
        ? `· ${dayMeta.shortDate}`
        : `· ${bi(`দিন ${num(dayIndex + 1)}`, `Day ${num(dayIndex + 1)}`)}`;
      titleSide.append(dayTitle, dayNum);
      if (dayMeta.today) {
        const todayPill = document.createElement('span');
        todayPill.className = 'day-today-pill';
        todayPill.textContent = bi('আজ', 'Today');
        titleSide.appendChild(todayPill);
      }

      const metaSide = document.createElement('div');
      metaSide.className = 'day-meta-box';

      const timeWrap = document.createElement('label');
      timeWrap.className = 'day-unified-time';
      timeWrap.title = bi('এই দিনের সাধারণ সময়', 'Common time for this day');
      const clockIcon = document.createElement('span');
      clockIcon.textContent = '🕒';
      const timeInput = document.createElement('input');
      timeInput.className = 'time-input';
      timeInput.placeholder = bi('সময়…', 'Time…');
      timeInput.value = dayEntries[0]?.time || '';
      timeInput.addEventListener('change', e => {
        const val = e.target.value.trim();
        dayEntries.forEach(ent => updateEntry(ent.id, d => { d.time = val; }, { silent: true }));
      });
      timeWrap.append(clockIcon, timeInput);

      const scoreBadge = document.createElement('span');
      scoreBadge.className = 'day-score-badge';
      updateScoreBadge(scoreBadge, dayEntries);

      metaSide.append(timeWrap, scoreBadge);
      dateBar.append(titleSide, metaSide);
      tdDate.appendChild(dateBar);
      rowDate.appendChild(tdDate);
      table.appendChild(rowDate);

      // Row 2: Subject Columns
      const rowSubject = document.createElement('tr');
      rowSubject.className = 'row-subject';
      rowSubject.appendChild(buildSideLabel('বিষয়', 'Subject'));
      dayEntries.forEach(entry => {
        const td = document.createElement('td');
        td.className = 'subject-cell';
        const pill = document.createElement('span');
        pill.className = 'subject-pill';
        pill.textContent = labelBuiltIn(entry.subject);
        td.appendChild(pill);
        if (entry.time && entry.time !== dayEntries[0]?.time) {
          const subTime = document.createElement('span');
          subTime.className = 'subject-time-sub';
          subTime.textContent = entry.time;
          td.appendChild(subTime);
        }
        rowSubject.appendChild(td);
      });
      table.appendChild(rowSubject);

      // Row 3: Topic + Picker + Subtopic Chips
      const rowTopic = document.createElement('tr');
      rowTopic.className = 'row-topic';
      rowTopic.appendChild(buildSideLabel('পাঠ', 'Topic'));

      dayEntries.forEach(entry => {
        const td = document.createElement('td');
        td.className = 'subject-cell';

        const topicBox = document.createElement('div');
        topicBox.className = 'topic-container';

        const textarea = document.createElement('textarea');
        textarea.className = 'topic-lines-input';
        textarea.placeholder = bi('আজকের পাঠ…', 'Today’s lesson…');
        textarea.value = entry.topic || '';

        const chipsRow = document.createElement('div');
        chipsRow.className = 'subtopic-chips-row';

        const syncCtl = createCompletionSyncButton(entry.id, textarea);
        bindEntryTopicEvents(entry, textarea, syncCtl);
        const pickRow = document.createElement('div');
        pickRow.className = 'topic-action-pair';

        const pickBtn = document.createElement('button');
        pickBtn.type = 'button';
        pickBtn.className = 'btn-pick-curriculum';
        pickBtn.textContent = bi('📚 বই / ধাঁচ', '📚 Book / Pattern');
        pickBtn.addEventListener('click', () => openPickerFor(entry.id, textarea, chipsRow, syncCtl.refresh));

        pickRow.append(pickBtn, syncCtl.button);
        topicBox.append(textarea, pickRow);

        renderSubtopicChips(entry.id, chipsRow);
        topicBox.appendChild(chipsRow);

        td.appendChild(topicBox);
        rowTopic.appendChild(td);
      });
      table.appendChild(rowTopic);

      // Rows 4-6: Ratings (Academic, Homework, Attention — customizable labels)
      const gCfg = loadGradingConfig();
      table.appendChild(createRatingRow(dayEntries, 'academic', getEvalCriterionLabel('academic', 'bn', true, gCfg), getEvalCriterionLabel('academic', 'en', true, gCfg), () => updateScoreBadge(scoreBadge, dayEntries)));
      table.appendChild(createRatingRow(dayEntries, 'homework', getEvalCriterionLabel('homework', 'bn', true, gCfg), getEvalCriterionLabel('homework', 'en', true, gCfg), () => updateScoreBadge(scoreBadge, dayEntries)));
      table.appendChild(createRatingRow(dayEntries, 'attention', getEvalCriterionLabel('attention', 'bn', true, gCfg), getEvalCriterionLabel('attention', 'en', true, gCfg), () => updateScoreBadge(scoreBadge, dayEntries)));

      scrollWrap.appendChild(table);
      dayCard.appendChild(scrollWrap);

      // Day Card Footer (Per-Subject Status + Comment + Guardian Toggle without clobbering)
      dayCard.appendChild(renderDayFooter(dayName, dayEntries));
      wrap.appendChild(dayCard);
    });

    return wrap;
  }

  function createRatingRow(dayEntries, fieldName, labelBn, labelEn, onAfterRate) {
    const tr = document.createElement('tr');
    tr.className = `row-rating row-${fieldName}`;
    tr.appendChild(buildSideLabel(labelBn, labelEn));

    dayEntries.forEach(entry => {
      const td = document.createElement('td');
      td.className = 'subject-cell';

      const wrap = document.createElement('div');
      wrap.className = 'rating-cell-content';
      const { numBox, rail } = createRatingControlBox(entry, fieldName, onAfterRate);
      wrap.append(numBox, rail);
      td.appendChild(wrap);
      tr.appendChild(td);
    });

    return tr;
  }

  function toggleGuardianNotifyState(entryId, targetChecked, onDone) {
    const live = findLiveEntry(entryId);
    if (!live) return false;
    const ids = normalizeStatuses(live.statuses);
    const hasAlert = ids.some(id => id !== 'homework-not-assigned');
    const hasComment = Boolean(String(live.comment || '').trim());
    if (targetChecked && !hasAlert && !hasComment) {
      showWsToast(bi('অভিভাবককে পাঠাতে আগে একটি মন্তব্য (ভালো/নজর প্রয়োজন) বা অবস্থা লিখুন।', 'Write a comment or pick a status before notifying guardians.'), 'err');
      return false;
    }
    updateEntry(entryId, ent => { ent.notifyGuardian = Boolean(targetChecked); }, { silent: true });
    showWsToast(
      targetChecked
        ? bi(`🔔 "${labelBuiltIn(live.subject)}" অভিভাবক আপডেটে যুক্ত হয়েছে (সিঙ্ক করলে পৌঁছাবে)`, `🔔 "${labelBuiltIn(live.subject)}" added to Guardian updates`)
        : bi(`"${labelBuiltIn(live.subject)}" অভিভাবক আপডেট থেকে সরানো হয়েছে`, `Removed "${labelBuiltIn(live.subject)}" from Guardian updates`)
    );
    onDone?.();
    return true;
  }

  async function shareEntryWithGuardian(dayName, entryId) {
    const live = findLiveEntry(entryId);
    if (!live) return;
    const langCode = isEn() ? 'en' : 'bn';
    const dayIdx = DAYS.indexOf(dayName);
    const iso = dayIdx >= 0 ? getDayIsoForMonthWeek(activeMonth, activeWeekIndex, dayIdx) : null;
    const dateLine = iso ? `${labelBuiltIn(dayName)} (${formatShortDayDate(iso, langCode)})` : labelBuiltIn(dayName);
    const statusText = normalizeStatuses(live.statuses).map(id => labelBuiltIn(LABEL_BY_ID.get(id)?.label || id)).join(', ');
    const lines = [
      `${bi('শিক্ষার্থী', 'Student')}: ${identity.name}`,
      `${bi('তারিখ ও বিষয়', 'Date & Subject')}: ${dateLine} · ${labelBuiltIn(live.subject)}`
    ];
    if (live.topic?.trim()) lines.push(`${bi('আজকের পাঠ', 'Lesson')}: ${live.topic.trim()}`);
    if (statusText) lines.push(`${bi('অবস্থা', 'Status')}: ${statusText}`);
    if (live.comment?.trim()) lines.push(`${bi('শিক্ষকের মন্তব্য', 'Teacher Note')}: ${live.comment.trim()}`);
    const message = lines.join('\n');

    try {
      const capShare = globalThis.Capacitor?.Plugins?.Share;
      if (capShare?.share) {
        await capShare.share({ title: identity.name, text: message, dialogTitle: bi('অভিভাবককে পাঠান', 'Send to Guardian') });
        return;
      }
      if (typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share({ title: identity.name, text: message });
        return;
      }
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(message);
        showWsToast(bi('✓ বার্তা কপি হয়েছে — WhatsApp বা SMS-এ পেস্ট করে পাঠান', '✓ Message copied — paste in WhatsApp or SMS'));
        return;
      }
    } catch (err) {
      if (String(err?.name || err?.message || '').toLowerCase().includes('abort')) return;
    }
    prompt(bi('বার্তাটি কপি করে অভিভাবককে পাঠান:', 'Copy message to send to Guardian:'), message);
  }

  const logCommentBlur = idVal => {
    const live = findLiveEntry(idVal);
    if (!live) return;
    const hasNote = Boolean(String(live.comment || '').trim());
    const hasAlert = normalizeStatuses(live.statuses).some(id => id !== 'homework-not-assigned');
    if (live.notifyGuardian && !hasNote && !hasAlert) {
      updateEntry(idVal, ent => { ent.notifyGuardian = false; }, { silent: true, skipDbLog: true });
    }
    CurriculumDB.recordEvaluation({
      studentId: identity.id,
      weekKey: getWeekKey(),
      entry: live,
      curriculum: studentCurriculum,
      classNo: studentClassNo
    });
  };

  function buildQuickPresetsBar(entryId, commentInput, onAfterToggle) {
    const bar = document.createElement('div');
    bar.className = 'ft-quick-tags no-print';
    const live = findLiveEntry(entryId);
    const currentText = String(live?.comment || '');
    const lang = isEn() ? 'en' : 'bn';
    const activeRemarks = getActiveQuickRemarks(lang);

    activeRemarks.forEach(preset => {
      const phrase = preset.label;
      const otherPhrase = preset.altLabel;
      const active = textContainsPhrase(currentText, phrase, otherPhrase);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `ft-quick-chip tone-${preset.tone} ${active ? 'active' : ''}`;
      btn.textContent = `${active ? '✓ ' : (preset.tone === 'pos' ? '+ ' : '• ')}${phrase}`;
      btn.addEventListener('click', () => {
        const cur = findLiveEntry(entryId);
        const next = togglePhraseInText(cur?.comment || '', phrase, otherPhrase);
        updateEntry(entryId, ent => { ent.comment = next; }, { silent: true });
        if (commentInput) commentInput.value = next;
        logCommentBlur(entryId);
        onAfterToggle?.();
      });
      bar.appendChild(btn);
    });

    const manageBtn = document.createElement('button');
    manageBtn.type = 'button';
    manageBtn.className = 'ft-quick-chip is-manage';
    manageBtn.textContent = bi('⚙ কাস্টম ট্যাগ', '⚙ Custom Tags');
    manageBtn.title = bi('নিজস্ব দ্রুত মন্তব্য ট্যাগ যোগ বা সম্পাদনা করুন', 'Add or edit custom quick-remark chips');
    manageBtn.addEventListener('click', () => {
      openQuickRemarksModal({
        lang,
        onChanged: () => onAfterToggle?.()
      });
    });
    bar.appendChild(manageBtn);
    return bar;
  }

  function renderDayFooter(dayName, dayEntries) {
    const footer = document.createElement('div');
    footer.className = `day-card-footer footer-mode-${footerVariant}`;
    let selectedEntryId = dayEntries[0].id;
    let drawerOpen = false;
    let microPresetOpenId = null;

    const statusSummaryFor = live => {
      const ids = normalizeStatuses(live?.statuses);
      const hasUrgent = ids.some(id => LABEL_BY_ID.get(id)?.tone === 'urgent');
      const hasNote = Boolean(String(live?.comment || '').trim());
      const hasBell = Boolean(live?.notifyGuardian);
      const txt = ids.length ? bi(`${num(ids.length)}টি অবস্থা`, `${num(ids.length)} alerts`) : bi('নিয়মিত', 'Regular');
      return { ids, hasUrgent, hasNote, hasBell, txt };
    };

    const makeNotifyPillBtn = (entryId, onUpdated) => {
      const live = findLiveEntry(entryId);
      const on = Boolean(live?.notifyGuardian);
      const b = makeIconBtn('bell', on ? bi('অভিভাবককে জানানো হবে ✓', 'Guardian Notified ✓') : bi('অভিভাবককে জানান', 'Notify Guardian'), `ft-guardian-pill ${on ? 'on' : ''}`);
      b.addEventListener('click', () => {
        const cur = findLiveEntry(entryId);
        toggleGuardianNotifyState(entryId, !cur?.notifyGuardian, onUpdated);
      });
      return b;
    };

    const makeShareBtn = entryId => makeIconBtn(
      'share',
      bi('শেয়ার', 'Share'),
      'ft-share-pill no-print',
      bi('WhatsApp বা মেসেজে পাঠান / কপি করুন', 'Send via Share / WhatsApp / Copy')
    );

    if (footerVariant === '3') {
      // Variant 3: All-Visible Micro Subject Summary Cards (Zero tab switching)
      const list = document.createElement('div');
      list.className = 'ft-micro-list';

      const drawMicro = () => {
        list.innerHTML = '';
        dayEntries.forEach(entry => {
          const live = findLiveEntry(entry.id) || entry;
          const st = statusSummaryFor(live);
          const row = document.createElement('div');
          row.className = `ft-micro-row ${st.hasUrgent ? 'is-urgent' : ''}`;

          const top = document.createElement('div');
          top.className = 'ft-micro-head';
          const name = document.createElement('strong');
          name.textContent = labelBuiltIn(entry.subject);

          const stBtn = document.createElement('button');
          stBtn.type = 'button';
          stBtn.className = `status-trigger-btn ${st.ids.length ? (st.hasUrgent ? 'urgent' : 'active') : ''}`;
          stBtn.textContent = st.txt + ' ▾';
          stBtn.addEventListener('click', e => {
            e.stopPropagation();
            showStatusPopover(stBtn, entry.id, drawMicro);
          });

          const presetToggleBtn = document.createElement('button');
          presetToggleBtn.type = 'button';
          presetToggleBtn.className = `ft-mini-preset-btn no-print ${microPresetOpenId === entry.id ? 'active' : ''}`;
          presetToggleBtn.textContent = bi('+ পয়েন্ট', '+ Points');
          presetToggleBtn.title = bi('ভালো ও নজর প্রয়োজন কুইক পয়েন্ট', 'Positive & focus quick points');
          presetToggleBtn.addEventListener('click', () => {
            microPresetOpenId = microPresetOpenId === entry.id ? null : entry.id;
            drawMicro();
          });

          const bellBtn = makeIconBtn('bell', '', `ft-mini-bell ${st.hasBell ? 'on' : ''}`, bi('অভিভাবককে জানান', 'Notify guardian'));
          bellBtn.addEventListener('click', () => {
            const cur = findLiveEntry(entry.id);
            toggleGuardianNotifyState(entry.id, !cur?.notifyGuardian, drawMicro);
          });

          const shareBtn = makeIconBtn('share', '', 'ft-mini-bell no-print', bi('শেয়ার / WhatsApp', 'Share to Guardian'));
          shareBtn.addEventListener('click', () => shareEntryWithGuardian(dayName, entry.id));

          const rightControls = document.createElement('div');
          rightControls.className = 'ft-micro-actions';
          rightControls.append(stBtn, presetToggleBtn, bellBtn, shareBtn);
          top.append(name, rightControls);

          const inp = document.createElement('input');
          inp.type = 'text';
          inp.className = 'ft-micro-comment';
          inp.value = live?.comment || '';
          inp.placeholder = bi('+ মন্তব্য লিখুন…', '+ Write note…');
          bindImeInput(inp, val => updateEntry(entry.id, ent => { ent.comment = val; }, { silent: true, skipDbLog: true }));
          inp.addEventListener('blur', () => {
            updateEntry(entry.id, ent => { ent.comment = inp.value; }, { silent: true, skipDbLog: true });
            logCommentBlur(entry.id);
          });

          row.append(top, inp);
          if (microPresetOpenId === entry.id) {
            row.appendChild(buildQuickPresetsBar(entry.id, inp, drawMicro));
          }
          list.appendChild(row);
        });
      };
      drawMicro();
      footer.appendChild(list);
      return footer;
    }

    if (footerVariant === '2') {
      // Variant 2: Compact Selector + Positive & Focus Quick-Tag Chips + Guardian Pill
      const topBar = document.createElement('div');
      topBar.className = 'ft-v2-top';
      const subjSelect = document.createElement('select');
      subjSelect.className = 'ft-subj-select';
      dayEntries.forEach(ent => {
        const opt = document.createElement('option');
        opt.value = ent.id;
        opt.textContent = labelBuiltIn(ent.subject);
        subjSelect.appendChild(opt);
      });

      const statusSlot = document.createElement('div');
      const notifySlot = document.createElement('div');
      notifySlot.className = 'ft-v2-notify-row';
      const tagsSlot = document.createElement('div');

      const commentInput = document.createElement('textarea');
      commentInput.className = 'day-comment-input ft-compact-ta';
      commentInput.rows = 1;
      bindImeInput(commentInput, val => updateEntry(selectedEntryId, ent => { ent.comment = val; }, { silent: true, skipDbLog: true }));
      commentInput.addEventListener('blur', () => {
        updateEntry(selectedEntryId, ent => { ent.comment = commentInput.value; }, { silent: true, skipDbLog: true });
        logCommentBlur(selectedEntryId);
      });

      const drawV2 = () => {
        const live = findLiveEntry(selectedEntryId) || dayEntries[0];
        const st = statusSummaryFor(live);
        subjSelect.value = live.id;

        statusSlot.innerHTML = '';
        const stBtn = document.createElement('button');
        stBtn.type = 'button';
        stBtn.className = `status-trigger-btn ${st.ids.length ? (st.hasUrgent ? 'urgent' : 'active') : ''}`;
        stBtn.textContent = st.txt + ' ▾';
        stBtn.addEventListener('click', e => {
          e.stopPropagation();
          showStatusPopover(stBtn, live.id, drawV2);
        });
        statusSlot.appendChild(stBtn);

        notifySlot.innerHTML = '';
        const shareBtn = makeShareBtn(live.id);
        shareBtn.addEventListener('click', () => shareEntryWithGuardian(dayName, live.id));
        notifySlot.append(makeNotifyPillBtn(live.id, drawV2), shareBtn);

        commentInput.value = live?.comment || '';
        commentInput.placeholder = `${labelBuiltIn(dayName)} · ${bi(`${labelBuiltIn(live.subject)}-এর মন্তব্য লিখুন…`, `Write note for ${labelBuiltIn(live.subject)}…`)}`;

        tagsSlot.innerHTML = '';
        tagsSlot.appendChild(buildQuickPresetsBar(live.id, commentInput, drawV2));
      };

      subjSelect.addEventListener('change', e => { selectedEntryId = e.target.value; drawV2(); });
      topBar.append(subjSelect, statusSlot, notifySlot);
      drawV2();
      footer.append(topBar, tagsSlot, commentInput);
      return footer;
    }

    // Variant 1 (#1 Best Pick Default): Merged Smart Chips + On-Demand Drawer with Quick Feedback Points
    const chipsRow = document.createElement('div');
    chipsRow.className = 'ft-chip-row';
    const drawer = document.createElement('div');
    drawer.className = 'ft-drawer';
    drawer.hidden = true;

    const paintV1 = () => {
      chipsRow.innerHTML = '';
      const lbl = document.createElement('span');
      lbl.className = 'footer-status-label';
      lbl.textContent = bi('বিষয় নোট ও অবস্থা:', 'Status & Notes:');
      chipsRow.appendChild(lbl);

      dayEntries.forEach(entry => {
        const live = findLiveEntry(entry.id) || entry;
        const st = statusSummaryFor(live);
        const isSelected = drawerOpen && selectedEntryId === entry.id;
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = `ft-smart-chip ${st.ids.length ? (st.hasUrgent ? 'urgent' : 'has-alert') : ''} ${isSelected ? 'active' : ''}`;

        const dot = document.createElement('span');
        dot.className = `ft-status-dot ${st.hasUrgent ? 'urgent' : st.ids.length ? 'warn' : 'ok'}`;
        const nameEl = document.createElement('strong');
        nameEl.textContent = labelBuiltIn(entry.subject);
        const stTxt = document.createElement('em');
        stTxt.textContent = st.txt;
        chip.append(dot, nameEl, stTxt);

        if (st.hasNote) {
          const noteIco = document.createElement('span');
          noteIco.className = 'ft-chip-badge';
          noteIco.innerHTML = ICONS.comment;
          noteIco.title = bi('মন্তব্য লেখা আছে', 'Has comment');
          chip.appendChild(noteIco);
        }
        if (st.hasBell) {
          const bellIco = document.createElement('span');
          bellIco.className = 'ft-chip-badge is-bell';
          bellIco.innerHTML = ICONS.bell;
          bellIco.title = bi('অভিভাবককে জানানো হচ্ছে', 'Alerting guardians');
          chip.appendChild(bellIco);
        }

        chip.addEventListener('click', () => {
          if (drawerOpen && selectedEntryId === entry.id) {
            drawerOpen = false;
          } else {
            selectedEntryId = entry.id;
            drawerOpen = true;
          }
          paintV1();
        });
        chipsRow.appendChild(chip);
      });

      drawer.innerHTML = '';
      drawer.hidden = !drawerOpen;
      if (!drawerOpen) return;

      const live = findLiveEntry(selectedEntryId) || dayEntries[0];
      const st = statusSummaryFor(live);

      const dHead = document.createElement('div');
      dHead.className = 'ft-drawer-head';
      const title = document.createElement('strong');
      title.textContent = labelBuiltIn(live.subject);

      const statusBtn = document.createElement('button');
      statusBtn.type = 'button';
      statusBtn.className = `status-trigger-btn ${st.ids.length ? (st.hasUrgent ? 'urgent' : 'active') : ''}`;
      statusBtn.textContent = `${bi('অবস্থা:', 'Status:')} ${st.txt} ▾`;
      statusBtn.addEventListener('click', e => {
        e.stopPropagation();
        showStatusPopover(statusBtn, live.id, paintV1);
      });

      const notifyPill = makeNotifyPillBtn(live.id, paintV1);
      const shareBtn = makeShareBtn(live.id);
      shareBtn.addEventListener('click', () => shareEntryWithGuardian(dayName, live.id));
      dHead.append(title, statusBtn, notifyPill, shareBtn);

      const commentInput = document.createElement('textarea');
      commentInput.className = 'day-comment-input';
      commentInput.rows = 2;
      commentInput.value = live?.comment || '';
      commentInput.placeholder = `${labelBuiltIn(dayName)} · ${bi(`${labelBuiltIn(live.subject)}-এর মন্তব্য লিখুন…`, `Write a note for ${labelBuiltIn(live.subject)}…`)}`;
      bindImeInput(commentInput, val => {
        updateEntry(live.id, ent => { ent.comment = val; }, { silent: true, skipDbLog: true });
      });
      commentInput.addEventListener('blur', () => {
        updateEntry(live.id, ent => { ent.comment = commentInput.value; }, { silent: true, skipDbLog: true });
        logCommentBlur(live.id);
        paintV1();
      });

      const presetsBar = buildQuickPresetsBar(live.id, commentInput, paintV1);
      drawer.append(dHead, presetsBar, commentInput);
    };

    paintV1();
    footer.append(chipsRow, drawer);
    return footer;
  }

  function groupClassicEntriesByDay(entries) {
    const buckets = new Map();
    DAYS.forEach(d => buckets.set(d, []));
    (entries || []).forEach(entry => {
      const key = entry.day || '';
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(entry);
    });
    const groups = [];
    for (const [day, items] of buckets.entries()) {
      if (items.length) groups.push({ day, items });
    }
    return groups;
  }

  function renderClassicView(entries) {
    const wrap = document.createElement('div');
    wrap.className = 'classic-view-container';
    const table = document.createElement('table');
    table.className = 'classic-table';

    const thead = document.createElement('thead');
    const htr = document.createElement('tr');
    const headers = isEn()
      ? ['Day', 'Time', 'Subject', 'Today’s Lesson & Tags', 'Acad.', 'H.W.', 'Atten.', 'Status', 'Comment', 'Guardian']
      : ['বার', 'সময়', 'বিষয়', 'আজকের পাঠ ও ট্যাগ', 'একাডেমিক', 'হোমওয়ার্ক', 'মনোযোগ', 'অবস্থা', 'মন্তব্য', 'অভিভাবক'];
    headers.forEach(txt => {
      const th = document.createElement('th');
      th.textContent = txt;
      htr.appendChild(th);
    });
    thead.appendChild(htr);
    table.appendChild(thead);

    const tbody = document.createElement('tbody');
    const groups = groupClassicEntriesByDay(entries);
    groups.forEach(group => {
      const dayItems = group.items;
      const firstTime = dayItems[0]?.time || '';
      const mergeTime = dayItems.length > 1 && dayItems.every(x => (x.time || '') === firstTime);

      dayItems.forEach((entry, rowIdx) => {
        const tr = document.createElement('tr');
        tr.className = rowIdx === 0 ? 'day-group-start' : 'day-group-cont';

        let tdDay = null;
        if (rowIdx === 0) {
          tdDay = document.createElement('td');
          tdDay.className = 'classic-day-cell';
          tdDay.textContent = labelBuiltIn(entry.day);
          const dayIdx = DAYS.indexOf(entry.day);
          const iso = dayIdx >= 0 ? getDayIsoForMonthWeek(activeMonth, activeWeekIndex, dayIdx) : null;
          if (iso) {
            const dSub = document.createElement('small');
            dSub.className = 'classic-day-date';
            dSub.textContent = formatShortDayDate(iso, isEn() ? 'en' : 'bn');
            tdDay.appendChild(dSub);
          }
          if (dayItems.length > 1) tdDay.rowSpan = dayItems.length;
        }

        let tdTime = null;
        if (!mergeTime || rowIdx === 0) {
          tdTime = document.createElement('td');
          tdTime.className = 'classic-time-cell';
          tdTime.textContent = entry.time || '—';
          if (mergeTime) tdTime.rowSpan = dayItems.length;
        }

        const tdSub = document.createElement('td');
        const strongSub = document.createElement('strong');
        strongSub.textContent = labelBuiltIn(entry.subject);
        tdSub.appendChild(strongSub);

        const tdTopic = document.createElement('td');
        tdTopic.style.minWidth = '220px';
        const topicWrap = document.createElement('div');
        topicWrap.style.display = 'flex';
        topicWrap.style.gap = '6px';
        const topicInput = document.createElement('input');
        topicInput.type = 'text';
        topicInput.className = 'classic-input';
        topicInput.value = entry.topic || '';
        topicInput.placeholder = bi('আজকের পাঠ লিখুন', 'Write today’s lesson');
        bindImeInput(topicInput, val => {
          updateEntry(entry.id, ent => {
            if (ent.nodeId && ent.topic !== val) ent.nodeId = null;
            ent.topic = val;
          }, { silent: true, skipDbLog: true });
          syncCtl.refresh();
        });
        topicInput.addEventListener('change', e => {
          const v = e.target.value.trim();
          const live = findLiveEntry(entry.id);
          if (live) {
            CurriculumDB.recordEvaluation({
              studentId: identity.id,
              weekKey: getWeekKey(),
              entry: live,
              curriculum: studentCurriculum,
              classNo: studentClassNo
            });
          }
          if (v && !live?.nodeId) {
            CurriculumDB.upsertCustomTopic({
              curriculum: studentCurriculum,
              classNo: studentClassNo,
              subjectKey: entry.subject,
              title: v,
              subtopics: live?.subtopics || []
            });
          }
        });

        const chipsRow = document.createElement('div');
        chipsRow.className = 'subtopic-chips-row';
        renderSubtopicChips(entry.id, chipsRow);

        const syncCtl = createCompletionSyncButton(entry.id, topicInput);
        const pickBtn = document.createElement('button');
        pickBtn.type = 'button';
        pickBtn.className = 'btn-pick-curriculum';
        pickBtn.textContent = '📚';
        pickBtn.title = bi('বই / প্রশ্নের ধরন থেকে নির্বাচন', 'Pick from book / question patterns');
        pickBtn.addEventListener('click', () => openPickerFor(entry.id, topicInput, chipsRow, syncCtl.refresh));
        topicWrap.append(topicInput, pickBtn, syncCtl.button);
        tdTopic.append(topicWrap, chipsRow);

        const tdStatus = document.createElement('td');
        const statusBtn = document.createElement('button');
        statusBtn.type = 'button';
        statusBtn.className = 'status-trigger-btn';

        const tdNotify = document.createElement('td');
        tdNotify.style.textAlign = 'center';
        const chk = document.createElement('input');
        chk.type = 'checkbox';
        chk.checked = Boolean(entry.notifyGuardian);
        chk.addEventListener('change', e => {
          const ok = toggleGuardianNotifyState(entry.id, e.target.checked, paintStatusBtn);
          if (!ok) e.target.checked = Boolean(findLiveEntry(entry.id)?.notifyGuardian);
        });
        tdNotify.appendChild(chk);

        const paintStatusBtn = () => {
          const live = findLiveEntry(entry.id);
          const ids = normalizeStatuses(live?.statuses);
          statusBtn.textContent = ids.length ? `${bi('অবস্থা', 'Status')} (${num(ids.length)})` : bi('নিয়মিত', 'Regular');
          statusBtn.className = `status-trigger-btn ${ids.length ? 'active' : ''}`;
          chk.checked = Boolean(live?.notifyGuardian);
        };
        paintStatusBtn();
        statusBtn.addEventListener('click', e => {
          e.stopPropagation();
          showStatusPopover(statusBtn, entry.id, paintStatusBtn);
        });
        tdStatus.appendChild(statusBtn);

        const tdComment = document.createElement('td');
        const commentInput = document.createElement('input');
        commentInput.type = 'text';
        commentInput.className = 'classic-input';
        commentInput.value = entry.comment || '';
        applyImeHints(commentInput);
        commentInput.addEventListener('change', e => updateEntry(entry.id, ent => { ent.comment = e.target.value; }, { silent: true }));
        tdComment.appendChild(commentInput);

        const rowCells = [];
        if (tdDay) rowCells.push(tdDay);
        if (tdTime) rowCells.push(tdTime);
        rowCells.push(
          tdSub, tdTopic,
          createClassicRatingTd(entry, 'academic'),
          createClassicRatingTd(entry, 'homework'),
          createClassicRatingTd(entry, 'attention'),
          tdStatus, tdComment, tdNotify
        );
        tr.append(...rowCells);
        tbody.appendChild(tr);
      });
    });

    table.appendChild(tbody);
    wrap.appendChild(table);
    return wrap;
  }

  function createClassicRatingTd(entry, field) {
    const td = document.createElement('td');
    const select = document.createElement('select');
    select.className = 'classic-input';
    const optNull = document.createElement('option');
    optNull.value = '';
    optNull.textContent = '—';
    select.appendChild(optNull);
    [5, 4, 3, 2, 1, 0].forEach(val => {
      const opt = document.createElement('option');
      opt.value = val;
      opt.textContent = num(val);
      opt.selected = entry[field] === val;
      select.appendChild(opt);
    });
    select.addEventListener('change', e => {
      const val = e.target.value === '' ? null : Number(e.target.value);
      updateEntry(entry.id, ent => { ent[field] = val; }, { silent: true });
    });
    td.appendChild(select);
    return td;
  }

  render();
}
