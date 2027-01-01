/**
 * Smart Curriculum & Auto-Library Topic Picker (Stage 2)
 * Uses CurriculumDB (relational NCTB editions + per-teacher deduplicated Auto-Library).
 * Supports Madrasa, General, and English Version across Classes 1-10.
 */
import {
  CurriculumDB,
  CURRICULA_ROWS,
  normalizeCurriculum,
  parseClassNo,
  normalizeText
} from '../../js/curriculum-db.js';
import { bi, isEn, labelBuiltIn, num } from './i18n.js?v=stage2-3';
import { applyImeHints, bindImeInput, renderSkeletonLines, syncTabGlideIndicator } from '../../js/motion-utils.js?v=v1.4.2-phase2';

const titleOf = node => node?.title || node?.name || node?.number || bi('নামহীন পাঠ', 'Untitled topic');

let activeEscHandler = null;
const close = () => {
  document.querySelector('[data-spt-curriculum-modal]')?.remove();
  if (activeEscHandler) {
    document.removeEventListener('keydown', activeEscHandler);
    activeEscHandler = null;
  }
};

function buildNodeButton({ title, subtitle, badges = [], onClick }) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'spt-curriculum-topic';

  const strong = document.createElement('strong');
  strong.textContent = title;
  button.appendChild(strong);

  if (subtitle) {
    const small = document.createElement('small');
    small.textContent = subtitle;
    button.appendChild(small);
  }

  if (badges.length) {
    const row = document.createElement('div');
    row.className = 'spt-topic-badges';
    badges.forEach(text => {
      const sp = document.createElement('span');
      sp.className = 'spt-topic-badge';
      sp.textContent = text;
      row.appendChild(sp);
    });
    button.appendChild(row);
  }

  button.addEventListener('click', onClick);
  return button;
}

export async function openCurriculumPicker(options = {}) {
  close();
  await CurriculumDB.init();

  let currentCurriculum = normalizeCurriculum(options.studentCurriculum || new URLSearchParams(location.search).get('curriculum') || 'madrasa');
  let currentClass = parseClassNo(options.studentClass || new URLSearchParams(location.search).get('grade') || 1);
  let currentGroup = options.studentGroup || options.group || new URLSearchParams(location.search).get('group') || '';
  const rawSubject = options.subjectName || '';
  let resolvedSubjectKey = CurriculumDB.resolveSubjectKey(rawSubject) || '';

  const modal = document.createElement('div');
  modal.dataset.sptCurriculumModal = '1';
  modal.className = 'spt-curriculum-backdrop';

  const section = document.createElement('section');
  section.className = 'spt-curriculum-modal';
  section.setAttribute('role', 'dialog');
  section.setAttribute('aria-modal', 'true');
  section.setAttribute('aria-labelledby', 'spt-curriculum-title');

  const header = document.createElement('header');
  const hLeft = document.createElement('div');
  const pKicker = document.createElement('p');
  pKicker.textContent = bi('সিলেবাস ও Auto-Library (স্মার্ট কোয়েরি)', 'Curriculum & Auto-Library (Smart Query)');
  const h2 = document.createElement('h2');
  h2.id = 'spt-curriculum-title';
  h2.textContent = rawSubject ? `${labelBuiltIn(rawSubject)} · ${bi('পাঠ বেছে নিন', 'Pick a topic')}` : bi('আজকের পাঠ / টপিক বেছে নিন', 'Choose Today’s Lesson / Topic');
  const smallSub = document.createElement('small');
  smallSub.textContent = bi('বইয়ের পাঠ অথবা আপনার সংরক্ষিত Auto-Library থেকে নির্বাচন করুন—পরে যেকোনো সময় সম্পাদনা করা যাবে।', 'Select from textbook chapters, patterns, or your saved Auto-Library — editable anytime.');
  hLeft.append(pKicker, h2, smallSub);

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'spt-curriculum-close';
  closeBtn.setAttribute('aria-label', bi('বন্ধ করুন', 'Close'));
  closeBtn.textContent = '×';
  closeBtn.onclick = close;
  header.append(hLeft, closeBtn);

  // Smart context banner + toggle fields
  const banner = document.createElement('div');
  banner.className = 'spt-smart-banner';
  const badgeBook = document.createElement('span');
  badgeBook.className = 'spt-badge-book';
  badgeBook.textContent = bi('লোড হচ্ছে…', 'Loading…');
  const toggleBtn = document.createElement('button');
  toggleBtn.type = 'button';
  toggleBtn.className = 'spt-change-link';
  toggleBtn.textContent = bi('কারিকুলাম / শ্রেণি / বই পরিবর্তন', 'Change curriculum / class / book');
  banner.append(badgeBook, toggleBtn);

  // Override fields (Curriculum, Class 1-10, Book)
  const fieldsDiv = document.createElement('div');
  fieldsDiv.className = 'spt-curriculum-fields';
  fieldsDiv.hidden = true;

  const curLabel = document.createElement('label');
  curLabel.textContent = bi('পাঠ্যক্রম', 'Curriculum');
  const curSelect = document.createElement('select');
  CURRICULA_ROWS.forEach(c => {
    const opt = document.createElement('option');
    opt.value = c.id;
    opt.textContent = bi(c.nameBn, c.nameEn || c.nameBn);
    opt.selected = c.id === currentCurriculum;
    curSelect.appendChild(opt);
  });
  curLabel.appendChild(curSelect);

  const clsLabel = document.createElement('label');
  clsLabel.textContent = bi('শ্রেণি (১–১০)', 'Class (1–10)');
  const clsSelect = document.createElement('select');
  for (let i = 1; i <= 10; i++) {
    const opt = document.createElement('option');
    opt.value = String(i);
    opt.textContent = `${bi('শ্রেণি', 'Class')} ${num(i)}`;
    opt.selected = i === currentClass;
    clsSelect.appendChild(opt);
  }
  clsLabel.appendChild(clsSelect);

  const bookLabel = document.createElement('label');
  bookLabel.textContent = bi('বই / বিষয়', 'Book / Subject');
  const bookSelect = document.createElement('select');
  bookLabel.appendChild(bookSelect);

  fieldsDiv.append(curLabel, clsLabel, bookLabel);

  toggleBtn.onclick = () => {
    fieldsDiv.hidden = !fieldsDiv.hidden;
    toggleBtn.textContent = fieldsDiv.hidden
      ? bi('কারিকুলাম / শ্রেণি / বই পরিবর্তন', 'Change curriculum / class / book')
      : bi('লুকান', 'Hide');
  };

  // Mode tabs (All / Official Book / Question Patterns / Auto-Library)
  let pickerTab = 'all';
  const modeTabs = document.createElement('div');
  modeTabs.className = 'spt-picker-tabs';

  // Search bar
  const searchBar = document.createElement('div');
  searchBar.className = 'spt-search-bar';
  const searchInput = document.createElement('input');
  searchInput.type = 'text';
  searchInput.className = 'spt-curriculum-search';
  searchInput.placeholder = bi('পাঠ, অধ্যায়, প্রশ্নের ধরন (যেমন: Narration, সন্ধি) খুঁজুন…', 'Search lesson, chapter, or pattern (e.g. Narration)…');
  searchBar.appendChild(searchInput);

  // Topics list host
  const topicsHost = document.createElement('div');
  topicsHost.className = 'spt-curriculum-topics';

  // Quick Save to Auto-Library OR Question Pattern Pack (collapsed by default so choices get maximum screen space)
  const quickAddBox = document.createElement('div');
  quickAddBox.className = 'spt-quick-custom';
  quickAddBox.hidden = true;
  const quickMode = document.createElement('select');
  quickMode.className = 'spt-curriculum-search';
  quickMode.innerHTML = `<option value="book">${bi('Auto-Library পাঠ', 'Auto-Library Topic')}</option><option value="pattern">${bi('প্রশ্নের ধরন (Pattern)', 'Question Pattern')}</option>`;
  const quickTitle = document.createElement('input');
  quickTitle.type = 'text';
  quickTitle.className = 'spt-curriculum-search';
  quickTitle.placeholder = bi('নতুন পাঠ বা প্রশ্নের ধরন লিখুন…', 'Write new topic or question pattern…');
  applyImeHints(quickTitle);
  const quickSubs = document.createElement('input');
  quickSubs.type = 'text';
  quickSubs.className = 'spt-curriculum-search';
  quickSubs.placeholder = bi('সাব-টপিক (ঐচ্ছিক, যেমন: ৪.১, CQ)', 'Subtopics (optional, e.g. 4.1, CQ)');
  applyImeHints(quickSubs);
  const quickBtn = document.createElement('button');
  quickBtn.type = 'button';
  quickBtn.className = 'spt-quick-save-btn';
  quickBtn.textContent = bi('＋ যোগ ও ব্যবহার করুন', '＋ Add & Use');
  quickAddBox.append(quickMode, quickTitle, quickSubs, quickBtn);

  // Footer
  const footer = document.createElement('footer');
  const quickToggleBtn = document.createElement('button');
  quickToggleBtn.type = 'button';
  quickToggleBtn.className = 'spt-curriculum-manual spt-quick-toggle-btn';
  quickToggleBtn.textContent = bi('＋ নতুন পাঠ যোগ', '＋ Add custom');
  quickToggleBtn.onclick = () => {
    quickAddBox.hidden = !quickAddBox.hidden;
    quickToggleBtn.textContent = quickAddBox.hidden
      ? bi('＋ নতুন পাঠ যোগ', '＋ Add custom')
      : bi('✕ ফর্ম লুকান', '✕ Hide custom');
    if (!quickAddBox.hidden) quickTitle.focus();
  };
  const manualBtn = document.createElement('button');
  manualBtn.type = 'button';
  manualBtn.className = 'spt-curriculum-manual';
  manualBtn.textContent = bi('নিজে লিখব', 'Type manually');
  manualBtn.onclick = () => {
    close();
    if (options.input?.focus) options.input.focus();
    else if (typeof options.onManual === 'function') options.onManual();
  };
  footer.append(quickToggleBtn, manualBtn);

  section.append(header, banner, fieldsDiv, modeTabs, searchBar, topicsHost, quickAddBox, footer);
  modal.appendChild(section);
  modal.addEventListener('click', e => { if (e.target === modal) close(); });
  activeEscHandler = e => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', activeEscHandler);
  document.body.append(modal);

  let currentLoaded = null;

  const selectResult = ({ topic, subtopics = [], nodeId = null, patternId = null, track = 'book', editionYear = null, saveCustom = false }) => {
    const subjKey = resolvedSubjectKey || normalizeText(rawSubject) || 'other';
    let finalNodeId = nodeId;
    let finalPatternId = patternId;
    if (saveCustom) {
      if (track === 'pattern') {
        const saved = CurriculumDB.upsertPatternItem({
          curriculum: currentCurriculum,
          classNo: currentClass,
          subjectName: rawSubject,
          subjectKey: subjKey,
          title: topic,
          subtopics
        });
        if (saved && !finalPatternId) finalPatternId = saved.id;
      } else {
        CurriculumDB.upsertCustomTopic({
          curriculum: currentCurriculum,
          classNo: currentClass,
          subjectKey: subjKey,
          title: topic,
          subtopics,
          academicYear: editionYear || new Date().getFullYear()
        });
      }
    }
    if (typeof options.onSelect === 'function') {
      options.onSelect(topic, subtopics, { nodeId: finalNodeId, patternId: finalPatternId, track, editionYear, subjectKey: subjKey });
    } else if (options.input) {
      options.input.value = topic;
      options.input.dispatchEvent(new Event('input', { bubbles: true }));
      options.input.dispatchEvent(new Event('change', { bubbles: true }));
    }
    close();
  };

  quickBtn.onclick = () => {
    const title = quickTitle.value.trim();
    if (!title) { quickTitle.focus(); return; }
    const subtopics = quickSubs.value.split(',').map(x => x.trim()).filter(Boolean);
    const track = quickMode.value === 'pattern' ? 'pattern' : 'book';
    selectResult({ topic: title, subtopics, track, editionYear: currentLoaded?.edition?.academicYear || new Date().getFullYear(), saveCustom: true });
  };

  const paintModeTabs = () => {
    modeTabs.innerHTML = '';
    [
      ['all', bi('সব ধরন', 'All')],
      ['book', bi('📚 অফিশিয়াল বই', '📚 Official Books')],
      ['pattern', bi('🎯 প্রশ্নের ধরন', '🎯 Question Patterns')],
      ['custom', '✨ Auto-Library']
    ].forEach(([id, label]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `spt-picker-tab ${pickerTab === id ? 'active' : ''}`;
      b.textContent = label;
      b.onclick = () => { pickerTab = id; paintModeTabs(); renderList(); };
      modeTabs.appendChild(b);
    });
    requestAnimationFrame(() => syncTabGlideIndicator(modeTabs, '.spt-picker-tab.active', 'picker-tabs'));
  };
  paintModeTabs();

  const renderList = () => {
    topicsHost.innerHTML = '';
    const term = normalizeText(searchInput.value);
    const chosenBookId = bookSelect.value || '';
    const chosenBook = currentLoaded?.books?.find(b => b.id === chosenBookId) || null;
    const activeSubjectKey = chosenBook?.subjectKey || resolvedSubjectKey || normalizeText(rawSubject) || '';

    // 1. Question Patterns Pack (Custom + Built-in for this subject/paper)
    const patternData = CurriculumDB.getQuestionPatterns({
      curriculum: currentCurriculum,
      classNo: currentClass,
      subjectName: chosenBook?.bookTitle || rawSubject || '',
      subjectKey: activeSubjectKey
    });
    const patternMatches = (pickerTab === 'all' || pickerTab === 'pattern')
      ? patternData.items.filter(p => !term || p.normalizedTitle.includes(term) || normalizeText(p.category || '').includes(term))
      : [];

    if (patternMatches.length) {
      const h = document.createElement('div');
      h.className = 'spt-section-head';
      h.textContent = `🎯 ${patternData.packTitle} (${num(patternMatches.length)})`;
      topicsHost.appendChild(h);

      patternMatches.forEach(pat => {
        topicsHost.appendChild(buildNodeButton({
          title: pat.title,
          subtitle: `${pat.category || bi('প্রশ্নের ধরন', 'Question Pattern')}${pat.source === 'teacher-pattern' ? bi(' · কাস্টম প্যাক', ' · Custom Pack') : ''}`,
          badges: pat.subtopics || [],
          onClick: () => selectResult({
            topic: pat.title,
            subtopics: pat.subtopics || [],
            patternId: pat.id,
            track: 'pattern',
            saveCustom: pat.source === 'teacher-pattern'
          })
        }));
      });
    }

    // 2. Auto-Library custom items
    const customItems = (pickerTab === 'all' || pickerTab === 'custom')
      ? CurriculumDB.query({
          table: 'customLibrary',
          orderBy: 'usageCount',
          desc: true,
          where: r => r.curriculum === currentCurriculum && r.classNo === currentClass && (!activeSubjectKey || r.subjectKey === activeSubjectKey)
        }).filter(r => !term || r.normalizedTitle.includes(term) || (r.subtopics || []).some(s => normalizeText(s).includes(term)))
      : [];

    if (customItems.length) {
      const h = document.createElement('div');
      h.className = 'spt-section-head';
      h.textContent = `${bi('✨ আপনার Auto-Library', '✨ Your Auto-Library')} (${num(customItems.length)})`;
      topicsHost.appendChild(h);

      customItems.forEach(item => {
        topicsHost.appendChild(buildNodeButton({
          title: item.title,
          subtitle: `${bi('ব্যবহৃত', 'Used')} ${num(item.usageCount || 1)} ${bi('বার', 'time(s)')} · ${item.academicYear || ''}`,
          badges: item.subtopics || [],
          onClick: () => selectResult({ topic: item.title, subtopics: item.subtopics || [], track: 'book', editionYear: item.academicYear, saveCustom: true })
        }));
      });
    }

    // 3. Official NCTB Nodes
    const leaves = (pickerTab === 'all' || pickerTab === 'book')
      ? (currentLoaded?.nodes || []).filter(n => n.isLeaf && (!chosenBookId || n.bookId === chosenBookId))
      : [];
    const filteredLeaves = term
      ? leaves.filter(n => n.normalizedTitle.includes(term) || n.ancestorTitles.some(t => normalizeText(t).includes(term)))
      : leaves;

    if (filteredLeaves.length) {
      const h = document.createElement('div');
      h.className = 'spt-section-head';
      h.textContent = `${bi('📚 অফিশিয়াল NCTB বই', '📚 Official NCTB Textbooks')} (${num(filteredLeaves.length)})`;
      topicsHost.appendChild(h);

      filteredLeaves.forEach(node => {
        const trail = node.ancestorTitles?.length ? node.ancestorTitles.join(' › ') : '';
        const meta = [trail, node.page ? `${bi('পৃষ্ঠা', 'Page')} ${num(node.page)}` : ''].filter(Boolean).join(' · ');
        const subHint = node.number ? [node.number] : [];
        topicsHost.appendChild(buildNodeButton({
          title: titleOf(node),
          subtitle: meta,
          badges: node.flags?.includes('needs-photo-check') ? [bi('যাচাই প্রয়োজন', 'Needs verification')] : [],
          onClick: () => selectResult({
            topic: titleOf(node),
            subtopics: subHint,
            nodeId: node.id,
            track: 'book',
            editionYear: node.academicYear
          })
        }));
      });
    } else if (!patternMatches.length && !customItems.length) {
      const empty = document.createElement('p');
      empty.className = 'spt-curriculum-empty';
      empty.textContent = currentLoaded?.available
        ? bi('এই অনুসন্ধানে কোনো পাঠ পাওয়া যায়নি। নিচে লিখে Auto-Library-তে যোগ করতে পারেন।', 'No topics matched this search. Save a custom topic to Auto-Library below.')
        : bi(`শ্রেণি ${currentClass} (${CURRICULA_ROWS.find(c => c.id === currentCurriculum)?.nameBn || currentCurriculum})-এর বইয়ের ২০২৭ সংস্করণ এখনো লোড হয়নি—নিচে লিখে Auto-Library বা প্রশ্নের ধরনে সংরক্ষণ করুন।`, `Class ${currentClass} textbook edition not loaded yet — save into Auto-Library or Question Patterns below.`);
      topicsHost.appendChild(empty);
    }
  };

  const loadSelection = async () => {
    const curRow = CURRICULA_ROWS.find(c => c.id === currentCurriculum);
    const curLabelText = (isEn() ? curRow?.nameEn : curRow?.nameBn) || currentCurriculum;
    badgeBook.textContent = `${curLabelText} · ${bi('শ্রেণি', 'Class')} ${num(currentClass)} · ${bi('লোড হচ্ছে…', 'Loading…')}`;
    topicsHost.classList.remove('spt-handoff-in');
    topicsHost.innerHTML = renderSkeletonLines(4);
    currentLoaded = await CurriculumDB.loadClassEdition({
      curriculum: currentCurriculum,
      classNo: currentClass,
      group: currentClass >= 9 ? currentGroup : ''
    });
    topicsHost.classList.add('spt-handoff-in');

    bookSelect.innerHTML = '';
    const books = currentLoaded.books || [];
    const wantedPaper = CurriculumDB.detectPaperNo(rawSubject);
    if (books.length) {
      const allOpt = document.createElement('option');
      allOpt.value = '';
      allOpt.textContent = bi('সব বই', 'All books');
      bookSelect.appendChild(allOpt);
      let matchedId = '';
      const normRaw = normalizeText(rawSubject);
      const exactTitleHit = normRaw ? books.find(b => normalizeText(b.bookTitle) === normRaw) : null;
      if (exactTitleHit) matchedId = exactTitleHit.id;
      if (!matchedId && resolvedSubjectKey && wantedPaper) {
        const paperHit = books.find(b => b.subjectKey === resolvedSubjectKey && (b.paper || CurriculumDB.detectPaperNo(b.bookTitle)) === wantedPaper);
        if (paperHit) matchedId = paperHit.id;
      }
      books.forEach(b => {
        const opt = document.createElement('option');
        opt.value = b.id;
        opt.textContent = b.bookTitle;
        if (!matchedId && resolvedSubjectKey && b.subjectKey === resolvedSubjectKey) matchedId = b.id;
        bookSelect.appendChild(opt);
      });
      bookSelect.value = matchedId || (resolvedSubjectKey ? '' : books[0].id);
      bookSelect.disabled = false;
      const pickedBook = books.find(b => b.id === bookSelect.value);
      badgeBook.textContent = pickedBook
        ? `${curLabelText} · ${bi('শ্রেণি', 'Class')} ${num(currentClass)} · ${pickedBook.bookTitle} (${currentLoaded.edition?.academicYear || ''})`
        : `${curLabelText} · ${bi('শ্রেণি', 'Class')} ${num(currentClass)} · ${labelBuiltIn(rawSubject) || bi('সব বই', 'All books')} (Auto-Library)`;
    } else {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = labelBuiltIn(rawSubject) || bi('Auto-Library মোড', 'Auto-Library Mode');
      bookSelect.appendChild(opt);
      bookSelect.disabled = true;
      badgeBook.textContent = `${curLabelText} · ${bi('শ্রেণি', 'Class')} ${num(currentClass)} · Auto-Library`;
    }
    renderList();
  };

  curSelect.onchange = () => { currentCurriculum = curSelect.value; loadSelection(); };
  clsSelect.onchange = () => { currentClass = Number(clsSelect.value); loadSelection(); };
  bookSelect.onchange = () => {
    const picked = currentLoaded?.books?.find(b => b.id === bookSelect.value);
    const curRow = CURRICULA_ROWS.find(c => c.id === currentCurriculum);
    const curLabelText = (isEn() ? curRow?.nameEn : curRow?.nameBn) || currentCurriculum;
    if (picked) {
      resolvedSubjectKey = picked.subjectKey;
      badgeBook.textContent = `${curLabelText} · ${bi('শ্রেণি', 'Class')} ${num(currentClass)} · ${picked.bookTitle} (${currentLoaded.edition?.academicYear || ''})`;
    } else {
      resolvedSubjectKey = CurriculumDB.resolveSubjectKey(rawSubject) || '';
      badgeBook.textContent = `${curLabelText} · ${bi('শ্রেণি', 'Class')} ${num(currentClass)} · ${bi('সব বই', 'All books')} (${currentLoaded?.edition?.academicYear || ''})`;
    }
    renderList();
  };
  bindImeInput(searchInput, () => renderList(), { inputmode: 'search', enterkeyhint: 'search', autocapitalize: 'none' });

  await loadSelection();
}

globalThis.openCurriculumPicker = openCurriculumPicker;
