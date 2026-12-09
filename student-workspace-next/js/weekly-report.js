// Weekly Report Screen Component (Stage 2)
// Implements:
// 1. Modern Mobile Day-Block View (Teacher's Sketch)
// 2. Classic Table View
// 3. View Switcher with zero data loss
// 4. Unified Day Time vs Individual Subject Time
// 5. Syllabus Sub-topic Chips + Curriculum Picker

import { DAYS, STATUS_TAGS } from './constants.js?v=stage1-1';
import { num } from './i18n.js?v=stage1-1';

export function createWeeklyReport({ store, identity, container }) {
  let activeMonthId = store.data?.activeMonthId || store.data?.months?.[0]?.id || '';
  let activeMonth = store.data?.months?.find(m => m.id === activeMonthId) || store.data?.months?.[0];
  let activeWeekIndex = 0;
  let viewMode = localStorage.getItem('spt-weekly-view-mode') || 'modern';

  function getWeekKey() {
    return activeMonth?.weeks?.[activeWeekIndex] || activeMonth?.weeks?.[0];
  }

  function getEntries() {
    const key = getWeekKey();
    if (!key) return [];
    return store.data?.weeks?.[key] || [];
  }

  function updateEntry(entryId, updater) {
    store.update(draft => {
      const key = getWeekKey();
      if (!key || !draft.weeks?.[key]) return;
      const idx = draft.weeks[key].findIndex(e => e.id === entryId);
      if (idx !== -1) {
        updater(draft.weeks[key][idx]);
      }
    });
  }

  function render() {
    container.innerHTML = '';
    const root = document.createElement('div');
    root.className = 'weekly-report-root';

    // 1. Toolbar (Month, Week, View Switcher)
    const toolbar = document.createElement('div');
    toolbar.className = 'weekly-toolbar';

    const navGroup = document.createElement('div');
    navGroup.className = 'weekly-nav-group';

    // Month Selector
    const monthSelect = document.createElement('select');
    monthSelect.className = 'weekly-select';
    (store.data?.months || []).forEach(m => {
      const opt = document.createElement('option');
      opt.value = m.id;
      opt.textContent = m.name;
      opt.selected = m.id === activeMonthId;
      monthSelect.appendChild(opt);
    });
    monthSelect.addEventListener('change', e => {
      activeMonthId = e.target.value;
      activeMonth = store.data?.months?.find(m => m.id === activeMonthId) || store.data?.months?.[0];
      activeWeekIndex = 0;
      render();
    });
    navGroup.appendChild(monthSelect);

    // Week Tabs
    const weekTabs = document.createElement('div');
    weekTabs.className = 'week-tabs';
    const weekLabels = ['১ম সপ্তাহ', '২য় সপ্তাহ', '৩য় সপ্তাহ', '৪র্থ সপ্তাহ', '৫ম সপ্তাহ'];
    (activeMonth?.weeks || []).forEach((wKey, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `week-tab-btn ${idx === activeWeekIndex ? 'active' : ''}`;
      btn.textContent = weekLabels[idx] || `${idx + 1}ম সপ্তাহ`;
      btn.addEventListener('click', () => {
        activeWeekIndex = idx;
        render();
      });
      weekTabs.appendChild(btn);
    });
    navGroup.appendChild(weekTabs);
    toolbar.appendChild(navGroup);

    // View Switcher & Action Group
    const actionsGroup = document.createElement('div');
    actionsGroup.className = 'toolbar-actions';

    const switcher = document.createElement('div');
    switcher.className = 'view-switcher';

    const modernBtn = document.createElement('button');
    modernBtn.type = 'button';
    modernBtn.className = `view-switch-btn ${viewMode === 'modern' ? 'active' : ''}`;
    modernBtn.innerHTML = '📱 আধুনিক ভিউ';
    modernBtn.addEventListener('click', () => {
      viewMode = 'modern';
      localStorage.setItem('spt-weekly-view-mode', 'modern');
      render();
    });

    const classicBtn = document.createElement('button');
    classicBtn.type = 'button';
    classicBtn.className = `view-switch-btn ${viewMode === 'classic' ? 'active' : ''}`;
    classicBtn.innerHTML = '📄 ক্লাসিক ভিউ';
    classicBtn.addEventListener('click', () => {
      viewMode = 'classic';
      localStorage.setItem('spt-weekly-view-mode', 'classic');
      render();
    });

    switcher.appendChild(modernBtn);
    switcher.appendChild(classicBtn);
    actionsGroup.appendChild(switcher);

    // Routine Apply Button
    const routineBtn = document.createElement('button');
    routineBtn.type = 'button';
    routineBtn.className = 'btn-routine';
    routineBtn.innerHTML = '🔄 রুটিন প্রয়োগ';
    routineBtn.addEventListener('click', () => {
      if (confirm('বর্তমান সপ্তাহে রুটিন অনুযায়ী বিষয়সমূহ পুনরায় লোড করবেন?')) {
        applyRoutineToWeek();
      }
    });
    actionsGroup.appendChild(routineBtn);

    toolbar.appendChild(actionsGroup);
    root.appendChild(toolbar);

    // 2. View Content Area
    const entries = getEntries();
    if (viewMode === 'modern') {
      root.appendChild(renderModernView(entries));
    } else {
      root.appendChild(renderClassicView(entries));
    }

    container.appendChild(root);
  }

  function applyRoutineToWeek() {
    const routine = store.routines?.[0];
    if (!routine) return;
    const weekKey = getWeekKey();
    if (!weekKey) return;

    store.update(draft => {
      const newEntries = DAYS.flatMap(day => {
        const subjects = routine.days?.[day] || [];
        const unifiedTime = routine.times?.[day] || '';
        return subjects.map(subject => ({
          id: `entry-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          day,
          subject,
          time: unifiedTime,
          topic: '',
          subtopics: [],
          academic: null,
          homework: null,
          attention: null,
          comment: '',
          statuses: [],
          notifyGuardian: false
        }));
      });
      draft.weeks[weekKey] = newEntries;
    });
    render();
  }

  // ==============================================================
  // MODERN VIEW BUILDER (Teacher's Sketch)
  // ==============================================================
  function renderModernView(entries) {
    const container = document.createElement('div');
    container.className = 'modern-view-container';

    // Group entries by Day in standard order
    DAYS.forEach((dayName, dayIndex) => {
      const dayEntries = entries.filter(e => e.day === dayName);
      const dayCard = document.createElement('div');
      dayCard.className = 'day-card';

      // Day Header
      const header = document.createElement('div');
      header.className = 'day-header';

      const titleBox = document.createElement('div');
      titleBox.className = 'day-title-box';

      const dayTitle = document.createElement('span');
      dayTitle.className = 'day-name';
      dayTitle.textContent = dayName;

      const dateLabel = document.createElement('span');
      dateLabel.className = 'day-date';
      dateLabel.textContent = `· দিন ${num(dayIndex + 1)}`;

      titleBox.appendChild(dayTitle);
      titleBox.appendChild(dateLabel);

      // Unified Time Badge / Input
      const firstEntry = dayEntries[0];
      const timeBox = document.createElement('div');
      timeBox.className = 'day-unified-time';
      timeBox.innerHTML = '🕒 ';
      const timeInput = document.createElement('input');
      timeInput.className = 'time-input';
      timeInput.value = firstEntry?.time || '';
      timeInput.placeholder = 'সময় যোগ...';
      timeInput.addEventListener('change', e => {
        const newTime = e.target.value.trim();
        dayEntries.forEach(ent => updateEntry(ent.id, d => { d.time = newTime; }));
      });
      timeBox.appendChild(timeInput);
      titleBox.appendChild(timeBox);

      header.appendChild(titleBox);

      // Day Average Score Pill
      const ratedScores = dayEntries.flatMap(e => [e.academic, e.homework, e.attention]).filter(s => typeof s === 'number');
      const avg = ratedScores.length ? (ratedScores.reduce((a, b) => a + b, 0) / ratedScores.length).toFixed(1) : null;
      const scoreBadge = document.createElement('span');
      scoreBadge.className = 'day-score-badge';
      scoreBadge.textContent = avg ? `গড় রেটিং: ${num(avg)}/৫` : 'অনুপস্থিত/মূল্যায়ন বাকি';
      header.appendChild(scoreBadge);

      dayCard.appendChild(header);

      if (!dayEntries.length) {
        const empty = document.createElement('div');
        empty.className = 'empty-day-notice';
        empty.textContent = 'এই দিনে কোনো বিষয় নির্ধারিত নেই (ছুটির দিন)';
        dayCard.appendChild(empty);
        container.appendChild(dayCard);
        return;
      }

      // Modern Grid Table with Horizontal Scroll
      const scrollWrap = document.createElement('div');
      scrollWrap.className = 'modern-grid-scroll';

      const table = document.createElement('table');
      table.className = 'modern-day-table';

      // Row 1: Subject Row
      const rowSubject = document.createElement('tr');
      rowSubject.className = 'row-subject';
      const thSubject = document.createElement('th');
      thSubject.className = 'label-col';
      thSubject.innerHTML = 'বিষয়<br><small>Subject</small>';
      rowSubject.appendChild(thSubject);

      dayEntries.forEach(entry => {
        const td = document.createElement('td');
        td.className = 'subject-cell';
        td.innerHTML = `<span class="subject-pill">${entry.subject}</span>`;
        if (entry.time && entry.time !== firstEntry?.time) {
          td.innerHTML += `<span class="subject-time-sub">⏰ ${entry.time}</span>`;
        }
        rowSubject.appendChild(td);
      });
      table.appendChild(rowSubject);

      // Row 2: Topic Row (Writing lines + Syllabus picker + Sub-topic chips)
      const rowTopic = document.createElement('tr');
      rowTopic.className = 'row-topic';
      const thTopic = document.createElement('th');
      thTopic.className = 'label-col';
      thTopic.innerHTML = 'আজকের পাঠ<br><small>Topic</small>';
      rowTopic.appendChild(thTopic);

      dayEntries.forEach(entry => {
        const td = document.createElement('td');
        td.className = 'subject-cell';

        const wrap = document.createElement('div');
        wrap.className = 'topic-container';

        const textarea = document.createElement('textarea');
        textarea.className = 'topic-lines-input';
        textarea.placeholder = 'আজ কী পড়ানো হলো লিখুন...';
        textarea.value = entry.topic || '';
        textarea.addEventListener('input', e => {
          updateEntry(entry.id, ent => { ent.topic = e.target.value; });
        });
        wrap.appendChild(textarea);

        // Syllabus Picker Button
        const pickBtn = document.createElement('button');
        pickBtn.type = 'button';
        pickBtn.className = 'btn-pick-curriculum';
        pickBtn.innerHTML = '📚 সিলেবাস থেকে';
        pickBtn.addEventListener('click', () => {
          openCurriculumPickerForEntry(entry, textarea, wrap);
        });
        wrap.appendChild(pickBtn);

        // Sub-topic Chips Row
        const chipsRow = document.createElement('div');
        chipsRow.className = 'subtopic-chips-row';
        renderSubtopicChips(entry, chipsRow);
        wrap.appendChild(chipsRow);

        td.appendChild(wrap);
        rowTopic.appendChild(td);
      });
      table.appendChild(rowTopic);

      // Row 3: Academic Rating (প্রস্তুতি)
      table.appendChild(createRatingRow(dayEntries, 'academic', 'একাডেমিক<br><small>Acad.</small>'));

      // Row 4: Homework Rating (হোমওয়ার্ক)
      table.appendChild(createRatingRow(dayEntries, 'homework', 'হোমওয়ার্ক<br><small>H.W</small>'));

      // Row 5: Attention Rating (মনোযোগ)
      table.appendChild(createRatingRow(dayEntries, 'attention', 'মনোযোগ<br><small>Atten.</small>'));

      scrollWrap.appendChild(table);
      dayCard.appendChild(scrollWrap);

      // Day Card Footer (Option 1)
      const footer = document.createElement('div');
      footer.className = 'day-card-footer';

      // Subject Status Badges
      const statusRow = document.createElement('div');
      statusRow.className = 'footer-status-row';
      const statusTitle = document.createElement('span');
      statusTitle.className = 'footer-status-label';
      statusTitle.textContent = 'স্ট্যাটাস ট্যাগ:';
      statusRow.appendChild(statusTitle);

      dayEntries.forEach(entry => {
        const select = document.createElement('select');
        select.className = 'subject-status-select';
        
        const defaultOpt = document.createElement('option');
        defaultOpt.value = '';
        defaultOpt.textContent = `${entry.subject}: নিয়মিত`;
        select.appendChild(defaultOpt);

        STATUS_TAGS.forEach(tag => {
          const opt = document.createElement('option');
          opt.value = tag.label;
          opt.textContent = `${entry.subject}: ${tag.label}`;
          opt.selected = (entry.statuses || []).includes(tag.label);
          select.appendChild(opt);
        });

        select.addEventListener('change', e => {
          const val = e.target.value;
          updateEntry(entry.id, ent => {
            ent.statuses = val ? [val] : [];
          });
        });
        statusRow.appendChild(select);
      });
      footer.appendChild(statusRow);

      // Day Comment Input
      const commentRow = document.createElement('div');
      commentRow.className = 'day-comment-row';
      const commentInput = document.createElement('textarea');
      commentInput.className = 'day-comment-input';
      commentInput.placeholder = `${dayName}-এর সার্বিক মূল্যায়ন ও শিক্ষকের মন্তব্য লিখুন...`;
      commentInput.value = firstEntry?.comment || '';
      commentInput.addEventListener('input', e => {
        const val = e.target.value;
        dayEntries.forEach(ent => updateEntry(ent.id, d => { d.comment = val; }));
      });
      commentRow.appendChild(commentInput);
      footer.appendChild(commentRow);

      // Guardian Notification Toggle
      const notifyRow = document.createElement('div');
      notifyRow.className = 'guardian-notify-row';
      const toggleLabel = document.createElement('label');
      toggleLabel.className = 'guardian-toggle-label';
      const chk = document.createElement('input');
      chk.type = 'checkbox';
      chk.checked = !!firstEntry?.notifyGuardian;
      chk.addEventListener('change', e => {
        const isChecked = e.target.checked;
        dayEntries.forEach(ent => updateEntry(ent.id, d => { d.notifyGuardian = isChecked; }));
      });
      toggleLabel.appendChild(chk);
      toggleLabel.appendChild(document.createTextNode(' এই দিনের রিপোর্টটি অভিভাবককে অবহিত করুন'));
      notifyRow.appendChild(toggleLabel);
      footer.appendChild(notifyRow);

      dayCard.appendChild(footer);
      container.appendChild(dayCard);
    });

    return container;
  }

  // Rating Row Generator (Number Box + Progress Bar)
  function createRatingRow(dayEntries, fieldName, labelHtml) {
    const tr = document.createElement('tr');
    tr.className = `row-rating row-${fieldName}`;

    const th = document.createElement('th');
    th.className = 'label-col';
    th.innerHTML = labelHtml;
    tr.appendChild(th);

    dayEntries.forEach(entry => {
      const td = document.createElement('td');
      td.className = 'subject-cell';

      const wrap = document.createElement('div');
      wrap.className = 'rating-cell-content';

      const numBox = document.createElement('button');
      numBox.type = 'button';
      numBox.className = `rating-number-box ${typeof entry[fieldName] === 'number' ? 'rated' : ''}`;
      numBox.textContent = typeof entry[fieldName] === 'number' ? num(entry[fieldName]) : '';

      const rail = document.createElement('div');
      rail.className = 'rating-bar-rail';
      const fill = document.createElement('div');
      const score = typeof entry[fieldName] === 'number' ? entry[fieldName] : 0;
      fill.className = `rating-bar-fill score-${score}`;
      rail.appendChild(fill);

      // Click on number box cycles: null -> 5 -> 4 -> 3 -> 2 -> 1 -> 0 -> null (or shows popover)
      numBox.addEventListener('click', () => {
        showRatingPopover(numBox, val => {
          updateEntry(entry.id, ent => { ent[fieldName] = val; });
          numBox.textContent = typeof val === 'number' ? num(val) : '';
          numBox.className = `rating-number-box ${typeof val === 'number' ? 'rated' : ''}`;
          fill.className = `rating-bar-fill score-${val || 0}`;
        });
      });

      wrap.appendChild(numBox);
      wrap.appendChild(rail);
      td.appendChild(wrap);
      tr.appendChild(td);
    });

    return tr;
  }

  // Floating 0-5 Rating Popover for easy mobile tapping
  function showRatingPopover(targetBtn, onSelect) {
    document.querySelectorAll('.rating-popover').forEach(p => p.remove());

    const pop = document.createElement('div');
    pop.className = 'rating-popover';

    [5, 4, 3, 2, 1, 0].forEach(val => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = num(val);
      b.addEventListener('click', e => {
        e.stopPropagation();
        onSelect(val);
        pop.remove();
      });
      pop.appendChild(b);
    });

    const clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.textContent = '✕';
    clearBtn.title = 'ক্লিয়ার';
    clearBtn.addEventListener('click', e => {
      e.stopPropagation();
      onSelect(null);
      pop.remove();
    });
    pop.appendChild(clearBtn);

    targetBtn.parentElement.appendChild(pop);

    const closeHandler = ev => {
      if (!pop.contains(ev.target) && ev.target !== targetBtn) {
        pop.remove();
        document.removeEventListener('click', closeHandler);
      }
    };
    setTimeout(() => document.addEventListener('click', closeHandler), 10);
  }

  // Sub-topic Chips Rendering
  function renderSubtopicChips(entry, chipsRow) {
    chipsRow.innerHTML = '';
    const subtopics = Array.isArray(entry.subtopics) ? entry.subtopics : [];

    subtopics.forEach(tag => {
      const chip = document.createElement('span');
      chip.className = 'subtopic-chip active';
      chip.textContent = tag;
      chip.title = 'ক্লিক করে ট্যাগ মুছুন';
      chip.addEventListener('click', () => {
        updateEntry(entry.id, ent => {
          ent.subtopics = (ent.subtopics || []).filter(t => t !== tag);
        });
        renderSubtopicChips(entry, chipsRow);
      });
      chipsRow.appendChild(chip);
    });

    // Add custom sub-topic button
    const addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'chip-add-btn';
    addBtn.textContent = '+ ট্যাগ';
    addBtn.addEventListener('click', () => {
      const val = prompt('নতুন উপ-টপিক বা অনুশীলনী নম্বর লিখুন (যেমন: ৪.১, পৃষ্ঠা ১২):');
      if (val && val.trim()) {
        const trimmed = val.trim();
        updateEntry(entry.id, ent => {
          if (!Array.isArray(ent.subtopics)) ent.subtopics = [];
          if (!ent.subtopics.includes(trimmed)) ent.subtopics.push(trimmed);
        });
        renderSubtopicChips(entry, chipsRow);
      }
    });
    chipsRow.appendChild(addBtn);
  }

  // Smart Curriculum Picker Launcher
  function openCurriculumPickerForEntry(entry, textarea, wrap) {
    if (window.openCurriculumPicker) {
      window.openCurriculumPicker({
        studentClass: identity.grade || 'class-1',
        studentCurriculum: identity.curriculum || 'ibtedayee',
        subjectName: entry.subject,
        onSelect: (topicName, subtopics) => {
          textarea.value = topicName;
          updateEntry(entry.id, ent => {
            ent.topic = topicName;
            if (Array.isArray(subtopics) && subtopics.length) {
              ent.subtopics = subtopics;
            }
          });
          const chipsRow = wrap.querySelector('.subtopic-chips-row');
          if (chipsRow) renderSubtopicChips(entry, chipsRow);
        }
      });
    } else {
      const manual = prompt(`${entry.subject} বিষয়ের পাঠ্যসূচি থেকে আজকের অধ্যায় লিখুন:`, textarea.value);
      if (manual !== null) {
        textarea.value = manual;
        updateEntry(entry.id, ent => { ent.topic = manual; });
      }
    }
  }

  // ==============================================================
  // CLASSIC TABLE VIEW BUILDER
  // ==============================================================
  function renderClassicView(entries) {
    const wrap = document.createElement('div');
    wrap.className = 'classic-view-container';

    const table = document.createElement('table');
    table.className = 'classic-table';

    const thead = document.createElement('thead');
    thead.innerHTML = `
      <tr>
        <th>বার</th>
        <th>সময়</th>
        <th>বিষয়</th>
        <th style="min-width: 200px;">আজকের পাঠ</th>
        <th>প্রস্তুতি (০-৫)</th>
        <th>হোমওয়ার্ক (০-৫)</th>
        <th>মনোযোগ (০-৫)</th>
        <th>স্ট্যাটাস</th>
        <th style="min-width: 150px;">মন্তব্য</th>
      </tr>
    `;
    table.appendChild(thead);

    const tbody = document.createElement('tbody');
    entries.forEach(entry => {
      const tr = document.createElement('tr');

      // Day
      const tdDay = document.createElement('td');
      tdDay.textContent = entry.day;
      tr.appendChild(tdDay);

      // Time
      const tdTime = document.createElement('td');
      tdTime.textContent = entry.time || '—';
      tr.appendChild(tdTime);

      // Subject
      const tdSub = document.createElement('td');
      tdSub.innerHTML = `<strong>${entry.subject}</strong>`;
      tr.appendChild(tdSub);

      // Topic
      const tdTopic = document.createElement('td');
      const topicInput = document.createElement('input');
      topicInput.className = 'classic-input';
      topicInput.value = entry.topic || '';
      topicInput.addEventListener('change', e => {
        updateEntry(entry.id, ent => { ent.topic = e.target.value; });
      });
      tdTopic.appendChild(topicInput);
      tr.appendChild(tdTopic);

      // Academic
      tr.appendChild(createClassicRatingTd(entry, 'academic'));

      // Homework
      tr.appendChild(createClassicRatingTd(entry, 'homework'));

      // Attention
      tr.appendChild(createClassicRatingTd(entry, 'attention'));

      // Status
      const tdStatus = document.createElement('td');
      const statusSelect = document.createElement('select');
      statusSelect.className = 'classic-input';
      const emptyOpt = document.createElement('option');
      emptyOpt.value = '';
      emptyOpt.textContent = 'নিয়মিত';
      statusSelect.appendChild(emptyOpt);
      STATUS_TAGS.forEach(tag => {
        const opt = document.createElement('option');
        opt.value = tag.label;
        opt.textContent = tag.label;
        opt.selected = (entry.statuses || []).includes(tag.label);
        statusSelect.appendChild(opt);
      });
      statusSelect.addEventListener('change', e => {
        const val = e.target.value;
        updateEntry(entry.id, ent => { ent.statuses = val ? [val] : []; });
      });
      tdStatus.appendChild(statusSelect);
      tr.appendChild(tdStatus);

      // Comment
      const tdComment = document.createElement('td');
      const commentInput = document.createElement('input');
      commentInput.className = 'classic-input';
      commentInput.value = entry.comment || '';
      commentInput.addEventListener('change', e => {
        updateEntry(entry.id, ent => { ent.comment = e.target.value; });
      });
      tdComment.appendChild(commentInput);
      tr.appendChild(tdComment);

      tbody.appendChild(tr);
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
      updateEntry(entry.id, ent => { ent[field] = val; });
    });

    td.appendChild(select);
    return td;
  }

  // Initial draw
  render();
}
