/**
 * Weekly Report Screen Component (Stage 2 — Rebuilt Mobile Sketch + Relational DB)
 * Implements:
 * 1. Modern Mobile Day-Block View (Teacher's Sketch: sideways sticky labels, 3-col phone fit, horizontal >3 swipe)
 * 2. Classic Table View with full parity
 * 3. Canonical STATUS_TAGS IDs, per-subject isolation, and safe Routine Apply
 * 4. Relational CurriculumDB + Auto-Library + Tag History Index
 * 5. Blank / Completed Print pair
 */
import { DAYS, MONTHS_BN, STATUS_TAGS } from './constants.js?v=stage1-1';
import { bi, isEn, labelBuiltIn, num } from './i18n.js?v=stage2-3';
import { ratingRail, ratingTone, scoreOf } from './logic.js?v=stage2-3';
import { entriesFromRoutine, makeId, newWeekKeys } from './model.js?v=stage2-3';
import { openCurriculumPicker } from './curriculum-picker.js?v=stage2-3';
import { openRoutineEditor } from './routine-modal.js?v=stage2-3';
import { isEntryCompletedInChecklist, syncWeeklyEntryToChecklist } from './checklist-sync.js?v=stage2-3';
import { CurriculumDB, normalizeCurriculum, parseClassNo } from '../../js/curriculum-db.js';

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

const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function createWeeklyReport({ store, identity, container }) {
  CurriculumDB.init().catch(() => {});

  let activeMonthId = store.data?.activeMonthId || store.data?.months?.[0]?.id || '';
  let activeMonth = store.data?.months?.find(m => m.id === activeMonthId) || store.data?.months?.[0];
  let activeWeekIndex = 0;
  let viewMode = localStorage.getItem('spt-weekly-view-mode') || 'modern';
  const studentCurriculum = normalizeCurriculum(identity.curriculum || 'madrasa');
  const studentClassNo = parseClassNo(identity.grade || 1);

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
  function closePopovers() {
    document.querySelectorAll('.ws-floating-pop').forEach(p => p.remove());
    if (activeCloser) {
      document.removeEventListener('click', activeCloser, true);
      activeCloser = null;
    }
  }

  function placeFloatingPopover(pop, anchorEl) {
    closePopovers();
    pop.classList.add('ws-floating-pop');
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

    activeCloser = ev => {
      if (!pop.contains(ev.target) && !anchorEl.contains(ev.target)) closePopovers();
    };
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
          if (!statuses.some(id => id !== 'homework-not-assigned')) ent.notifyGuardian = false;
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
    const monthPool = isEn() ? MONTHS_EN : MONTHS_BN;
    const nextMonthSuggestion = `${monthPool[(new Date().getMonth() + existing.length) % 12]} ${new Date().getFullYear()}`;
    const name = prompt(bi('নতুন মাসের নাম লিখুন (যেমন: জানুয়ারি ২০২৭):', 'Enter new month name (e.g. January 2027):'), nextMonthSuggestion);
    const clean = (name || '').trim();
    if (!clean) return;
    const hit = existing.find(m => m.name === clean);
    if (hit) {
      activeMonthId = hit.id;
      activeMonth = hit;
      activeWeekIndex = 0;
      store.update(d => { d.activeMonthId = hit.id; }, { silent: true });
      render();
      return;
    }
    const routine = store.routines?.find(r => r.id === store.data?.activeRoutineId) || store.routines?.[0];
    if (!routine) return;
    const mId = makeId('month');
    const keys = newWeekKeys(makeId);
    store.update(d => {
      d.activeMonthId = mId;
      d.months.push({ id: mId, name: clean, weeks: keys });
      keys.forEach(k => { d.weeks[k] = entriesFromRoutine(routine, makeId); });
    }, { silent: true });
    activeMonthId = mId;
    activeMonth = store.data?.months?.find(m => m.id === mId) || store.data?.months?.[0];
    activeWeekIndex = 0;
    render();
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

  function render() {
    closePopovers();
    container.innerHTML = '';
    const root = document.createElement('div');
    root.className = 'weekly-report-root';

    const toolbar = document.createElement('div');
    toolbar.className = 'weekly-toolbar';

    const navGroup = document.createElement('div');
    navGroup.className = 'weekly-nav-group';

    const monthSelect = document.createElement('select');
    monthSelect.className = 'weekly-select';
    (store.data?.months || []).forEach(m => {
      const opt = document.createElement('option');
      opt.value = m.id;
      opt.textContent = labelBuiltIn(m.name);
      opt.selected = m.id === activeMonthId;
      monthSelect.appendChild(opt);
    });
    monthSelect.addEventListener('change', e => {
      activeMonthId = e.target.value;
      const hit = store.data?.months?.find(m => m.id === activeMonthId) || store.data?.months?.[0];
      activeMonth = hit;
      activeWeekIndex = 0;
      store.update(d => { d.activeMonthId = hit?.id || d.activeMonthId; }, { silent: true });
      render();
    });
    const addMonthBtn = document.createElement('button');
    addMonthBtn.type = 'button';
    addMonthBtn.className = 'btn-routine';
    addMonthBtn.textContent = bi('＋ মাস', '＋ Month');
    addMonthBtn.title = bi('নতুন মাস তৈরি করুন', 'Add a new month');
    addMonthBtn.addEventListener('click', createNewMonth);
    navGroup.append(monthSelect, addMonthBtn);

    const routineSelect = document.createElement('select');
    routineSelect.className = 'weekly-select';
    routineSelect.title = bi('সক্রিয় রুটিন', 'Active routine');
    (store.routines || []).forEach(rt => {
      const opt = document.createElement('option');
      opt.value = rt.id;
      opt.textContent = labelBuiltIn(rt.name);
      opt.selected = rt.id === store.data?.activeRoutineId;
      routineSelect.appendChild(opt);
    });
    routineSelect.addEventListener('change', e => {
      store.update(d => { d.activeRoutineId = e.target.value; }, { silent: true });
    });
    navGroup.appendChild(routineSelect);

    const weekTabs = document.createElement('div');
    weekTabs.className = 'week-tabs';
    const weekLabelsBn = ['১ম', '২য়', '৩য়', '৪র্থ', '৫ম'];
    (activeMonth?.weeks || []).forEach((wKey, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `week-tab-btn ${idx === activeWeekIndex ? 'active' : ''}`;
      btn.textContent = isEn() ? `Week ${idx + 1}` : `${weekLabelsBn[idx] || idx + 1} সপ্তাহ`;
      btn.addEventListener('click', () => { activeWeekIndex = idx; render(); });
      weekTabs.appendChild(btn);
    });
    navGroup.appendChild(weekTabs);
    toolbar.appendChild(navGroup);

    const actionsGroup = document.createElement('div');
    actionsGroup.className = 'toolbar-actions';

    const switcher = document.createElement('div');
    switcher.className = 'view-switcher';
    const modernBtn = document.createElement('button');
    modernBtn.type = 'button';
    modernBtn.className = `view-switch-btn ${viewMode === 'modern' ? 'active' : ''}`;
    modernBtn.textContent = bi('📱 আধুনিক ভিউ', '📱 Card View');
    modernBtn.addEventListener('click', () => { viewMode = 'modern'; localStorage.setItem('spt-weekly-view-mode', 'modern'); render(); });

    const classicBtn = document.createElement('button');
    classicBtn.type = 'button';
    classicBtn.className = `view-switch-btn ${viewMode === 'classic' ? 'active' : ''}`;
    classicBtn.textContent = bi('📄 ক্লাসিক ভিউ', '📄 Table View');
    classicBtn.addEventListener('click', () => { viewMode = 'classic'; localStorage.setItem('spt-weekly-view-mode', 'classic'); render(); });
    switcher.append(modernBtn, classicBtn);
    actionsGroup.appendChild(switcher);

    const editRoutineBtn = document.createElement('button');
    editRoutineBtn.type = 'button';
    editRoutineBtn.className = 'btn-routine';
    editRoutineBtn.textContent = bi('⚙️ রুটিন সম্পাদনা', '⚙️ Edit Routine');
    editRoutineBtn.title = bi('নতুন রুটিন তৈরি বা দিন ও বিষয় পরিবর্তন করুন', 'Create or edit weekly routine days and subjects');
    editRoutineBtn.addEventListener('click', () => {
      openRoutineEditor({ store, studentCurriculum, studentClassNo, onAfterSave: () => render() });
    });

    const routineBtn = document.createElement('button');
    routineBtn.type = 'button';
    routineBtn.className = 'btn-routine';
    routineBtn.textContent = bi('🔄 সপ্তাহে প্রয়োগ', '🔄 Apply Routine');
    routineBtn.title = bi('সক্রিয় রুটিন অনুযায়ী বর্তমান সপ্তাহের বিষয় সাজান', 'Arrange current week using the active routine');
    routineBtn.addEventListener('click', applyRoutineToWeek);

    const blankPrintBtn = document.createElement('button');
    blankPrintBtn.type = 'button';
    blankPrintBtn.className = 'btn-routine print-btn';
    blankPrintBtn.textContent = bi('🖨️ ফাঁকা', '🖨️ Blank');
    blankPrintBtn.title = bi('ফাঁকা শিট প্রিন্ট', 'Print blank sheet');
    blankPrintBtn.addEventListener('click', () => triggerPrint('blank'));

    const fullPrintBtn = document.createElement('button');
    fullPrintBtn.type = 'button';
    fullPrintBtn.className = 'btn-routine print-btn';
    fullPrintBtn.textContent = bi('🖨️ সম্পন্ন', '🖨️ Filled');
    fullPrintBtn.title = bi('সম্পন্ন শিট প্রিন্ট', 'Print completed sheet');
    fullPrintBtn.addEventListener('click', () => triggerPrint('complete'));

    actionsGroup.append(editRoutineBtn, routineBtn, blankPrintBtn, fullPrintBtn);
    toolbar.appendChild(actionsGroup);
    root.appendChild(toolbar);

    const entries = getEntries();
    root.appendChild(viewMode === 'modern' ? renderModernView(entries) : renderClassicView(entries));
    container.appendChild(root);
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

    DAYS.forEach((dayName, dayIndex) => {
      const dayEntries = entries.filter(e => e.day === dayName);
      const dayCard = document.createElement('article');
      dayCard.className = 'day-card';

      if (!dayEntries.length) {
        const emptyHead = document.createElement('div');
        emptyHead.className = 'empty-day-head';
        const dName = document.createElement('strong');
        dName.textContent = `${labelBuiltIn(dayName)} · ${bi(`দিন ${num(dayIndex + 1)}`, `Day ${num(dayIndex + 1)}`)}`;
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
      dayNum.textContent = `· ${bi(`দিন ${num(dayIndex + 1)}`, `Day ${num(dayIndex + 1)}`)}`;
      titleSide.append(dayTitle, dayNum);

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
        textarea.addEventListener('input', e => {
          updateEntry(entry.id, ent => {
            if (ent.nodeId && ent.topic !== e.target.value) ent.nodeId = null;
            ent.topic = e.target.value;
          }, { silent: true, skipDbLog: true });
        });
        textarea.addEventListener('blur', e => {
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
        topicBox.appendChild(textarea);

        const chipsRow = document.createElement('div');
        chipsRow.className = 'subtopic-chips-row';

        const syncCtl = createCompletionSyncButton(entry.id, textarea);
        const pickRow = document.createElement('div');
        pickRow.className = 'topic-action-pair';

        const pickBtn = document.createElement('button');
        pickBtn.type = 'button';
        pickBtn.className = 'btn-pick-curriculum';
        pickBtn.textContent = bi('📚 বই / ধাঁচ', '📚 Book / Pattern');
        pickBtn.addEventListener('click', () => openPickerFor(entry.id, textarea, chipsRow, syncCtl.refresh));

        pickRow.append(pickBtn, syncCtl.button);
        topicBox.appendChild(pickRow);

        textarea.addEventListener('input', () => syncCtl.refresh());

        renderSubtopicChips(entry.id, chipsRow);
        topicBox.appendChild(chipsRow);

        td.appendChild(topicBox);
        rowTopic.appendChild(td);
      });
      table.appendChild(rowTopic);

      // Rows 4-6: Ratings (Academic, Homework, Attention)
      table.appendChild(createRatingRow(dayEntries, 'academic', 'একা.', 'Acad.', () => updateScoreBadge(scoreBadge, dayEntries)));
      table.appendChild(createRatingRow(dayEntries, 'homework', 'H.W', 'H.W', () => updateScoreBadge(scoreBadge, dayEntries)));
      table.appendChild(createRatingRow(dayEntries, 'attention', 'মনো.', 'Atten.', () => updateScoreBadge(scoreBadge, dayEntries)));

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
      wrap.append(numBox, rail);
      td.appendChild(wrap);
      tr.appendChild(td);
    });

    return tr;
  }

  function renderDayFooter(dayName, dayEntries) {
    const footer = document.createElement('div');
    footer.className = 'day-card-footer';
    let selectedEntryId = dayEntries[0].id;

    // 1. Per-Subject Status Buttons
    const statusRow = document.createElement('div');
    statusRow.className = 'footer-status-row';

    const paintStatuses = () => {
      statusRow.innerHTML = '';
      const lbl = document.createElement('span');
      lbl.className = 'footer-status-label';
      lbl.textContent = bi('অবস্থা:', 'Status:');
      statusRow.appendChild(lbl);

      dayEntries.forEach(entry => {
        const live = findLiveEntry(entry.id) || entry;
        const ids = normalizeStatuses(live.statuses);
        const btn = document.createElement('button');
        btn.type = 'button';
        const hasUrgent = ids.some(id => LABEL_BY_ID.get(id)?.tone === 'urgent');
        btn.className = `status-trigger-btn ${ids.length ? (hasUrgent ? 'urgent' : 'active') : ''} ${selectedEntryId === entry.id ? 'focused-subj' : ''}`;
        const subjDisp = labelBuiltIn(entry.subject);
        btn.textContent = ids.length ? `${subjDisp} (${num(ids.length)})` : `${subjDisp}: ${bi('নিয়মিত', 'Regular')}`;
        btn.addEventListener('click', e => {
          e.stopPropagation();
          selectedEntryId = entry.id;
          paintFooterInputs();
          showStatusPopover(btn, entry.id, () => {
            paintStatuses();
            paintFooterInputs();
          });
        });
        statusRow.appendChild(btn);
      });
    };

    // 2. Per-subject comment & guardian notify (selector avoids clobbering sibling subjects)
    const subjRow = document.createElement('div');
    subjRow.className = 'footer-subject-bar';

    const commentInput = document.createElement('textarea');
    commentInput.className = 'day-comment-input';
    commentInput.addEventListener('input', e => {
      updateEntry(selectedEntryId, ent => { ent.comment = e.target.value; }, { silent: true, skipDbLog: true });
    });
    commentInput.addEventListener('blur', () => {
      const live = findLiveEntry(selectedEntryId);
      if (live) {
        CurriculumDB.recordEvaluation({
          studentId: identity.id,
          weekKey: getWeekKey(),
          entry: live,
          curriculum: studentCurriculum,
          classNo: studentClassNo
        });
      }
    });

    const notifyLabel = document.createElement('label');
    notifyLabel.className = 'guardian-toggle-label';
    const chk = document.createElement('input');
    chk.type = 'checkbox';
    const notifyText = document.createElement('span');
    notifyLabel.append(chk, notifyText);

    chk.addEventListener('change', e => {
      const live = findLiveEntry(selectedEntryId);
      const ids = normalizeStatuses(live?.statuses);
      const hasAlert = ids.some(id => id !== 'homework-not-assigned');
      if (e.target.checked && !hasAlert) {
        alert(bi('অভিভাবককে সতর্কতা পাঠাতে আগে ওই বিষয়ের একটি অবস্থা (যেমন: হোমওয়ার্ক হয়নি / মনোযোগ নেই) যোগ করুন।', 'Add a concern status first (e.g., Homework not done) before alerting guardians.'));
        e.target.checked = false;
        return;
      }
      if (e.target.checked && !confirm(bi(`"${labelBuiltIn(live.subject)}"-এর এই আপডেটটি অভিভাবকের সতর্কতা কার্ডে পাঠাবেন?`, `Send this "${labelBuiltIn(live.subject)}" update to the Guardian alert card?`))) {
        e.target.checked = false;
        return;
      }
      updateEntry(selectedEntryId, ent => { ent.notifyGuardian = e.target.checked; }, { silent: true });
    });

    const paintFooterInputs = () => {
      subjRow.innerHTML = '';
      dayEntries.forEach(entry => {
        const tab = document.createElement('button');
        tab.type = 'button';
        tab.className = `footer-subj-pill ${selectedEntryId === entry.id ? 'active' : ''}`;
        tab.textContent = labelBuiltIn(entry.subject);
        tab.addEventListener('click', () => {
          selectedEntryId = entry.id;
          paintStatuses();
          paintFooterInputs();
        });
        subjRow.appendChild(tab);
      });

      const live = findLiveEntry(selectedEntryId) || dayEntries[0];
      commentInput.value = live?.comment || '';
      commentInput.placeholder = `${labelBuiltIn(dayName)} · ${bi(`${labelBuiltIn(live.subject)}-এর মন্তব্য লিখুন…`, `Write a note for ${labelBuiltIn(live.subject)}…`)}`;
      chk.checked = Boolean(live?.notifyGuardian);
      notifyText.textContent = ` ${labelBuiltIn(live.subject)}: ${bi('অভিভাবককে জানান', 'Notify guardian')}`;
    };

    paintStatuses();
    paintFooterInputs();
    footer.append(statusRow, subjRow, commentInput, notifyLabel);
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
        topicInput.className = 'classic-input';
        topicInput.value = entry.topic || '';
        topicInput.placeholder = bi('আজকের পাঠ লিখুন', 'Write today’s lesson');
        topicInput.addEventListener('input', e => {
          updateEntry(entry.id, ent => {
            if (ent.nodeId && ent.topic !== e.target.value) ent.nodeId = null;
            ent.topic = e.target.value;
          }, { silent: true, skipDbLog: true });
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
        topicInput.addEventListener('input', () => syncCtl.refresh());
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
          const ids = normalizeStatuses(findLiveEntry(entry.id)?.statuses);
          if (e.target.checked && !ids.some(id => id !== 'homework-not-assigned')) {
            alert(bi('আগে একটি অবস্থা নির্বাচন করুন।', 'Select a status first.'));
            e.target.checked = false;
            return;
          }
          if (e.target.checked && !confirm(bi(`"${labelBuiltIn(entry.subject)}"-এর এই আপডেটটি অভিভাবকের সতর্কতা কার্ডে পাঠাবেন?`, `Send this "${labelBuiltIn(entry.subject)}" update to Guardian alert card?`))) {
            e.target.checked = false;
            return;
          }
          updateEntry(entry.id, ent => { ent.notifyGuardian = e.target.checked; }, { silent: true });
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
        commentInput.className = 'classic-input';
        commentInput.value = entry.comment || '';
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
