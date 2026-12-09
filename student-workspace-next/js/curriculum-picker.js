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

const titleOf = node => node?.title || node?.name || node?.number || 'নামহীন পাঠ';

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
  pKicker.textContent = 'সিলেবাস ও Auto-Library (স্মার্ট কোয়েরি)';
  const h2 = document.createElement('h2');
  h2.id = 'spt-curriculum-title';
  h2.textContent = rawSubject ? `${rawSubject} · পাঠ বেছে নিন` : 'আজকের পাঠ / টপিক বেছে নিন';
  const smallSub = document.createElement('small');
  smallSub.textContent = 'বইয়ের পাঠ অথবা আপনার সংরক্ষিত Auto-Library থেকে নির্বাচন করুন—পরে যেকোনো সময় সম্পাদনা করা যাবে।';
  hLeft.append(pKicker, h2, smallSub);

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'spt-curriculum-close';
  closeBtn.setAttribute('aria-label', 'বন্ধ করুন');
  closeBtn.textContent = '×';
  closeBtn.onclick = close;
  header.append(hLeft, closeBtn);

  // Smart context banner + toggle fields
  const banner = document.createElement('div');
  banner.className = 'spt-smart-banner';
  const badgeBook = document.createElement('span');
  badgeBook.className = 'spt-badge-book';
  badgeBook.textContent = 'লোড হচ্ছে…';
  const toggleBtn = document.createElement('button');
  toggleBtn.type = 'button';
  toggleBtn.className = 'spt-change-link';
  toggleBtn.textContent = 'কারিকুলাম / শ্রেণি / বই পরিবর্তন';
  banner.append(badgeBook, toggleBtn);

  // Override fields (Curriculum, Class 1-10, Book)
  const fieldsDiv = document.createElement('div');
  fieldsDiv.className = 'spt-curriculum-fields';
  fieldsDiv.hidden = true;

  const curLabel = document.createElement('label');
  curLabel.textContent = 'পাঠ্যক্রম';
  const curSelect = document.createElement('select');
  CURRICULA_ROWS.forEach(c => {
    const opt = document.createElement('option');
    opt.value = c.id;
    opt.textContent = c.nameBn;
    opt.selected = c.id === currentCurriculum;
    curSelect.appendChild(opt);
  });
  curLabel.appendChild(curSelect);

  const clsLabel = document.createElement('label');
  clsLabel.textContent = 'শ্রেণি (১–১০)';
  const clsSelect = document.createElement('select');
  for (let i = 1; i <= 10; i++) {
    const opt = document.createElement('option');
    opt.value = String(i);
    opt.textContent = `শ্রেণি ${i}`;
    opt.selected = i === currentClass;
    clsSelect.appendChild(opt);
  }
  clsLabel.appendChild(clsSelect);

  const bookLabel = document.createElement('label');
  bookLabel.textContent = 'বই / বিষয়';
  const bookSelect = document.createElement('select');
  bookLabel.appendChild(bookSelect);

  fieldsDiv.append(curLabel, clsLabel, bookLabel);

  toggleBtn.onclick = () => {
    fieldsDiv.hidden = !fieldsDiv.hidden;
    toggleBtn.textContent = fieldsDiv.hidden ? 'কারিকুলাম / শ্রেণি / বই পরিবর্তন' : 'লুকান';
  };

  // Mode tabs (All / Official Book / Question Patterns / Auto-Library)
  let pickerTab = 'all';
  const modeTabs = document.createElement('div');
  modeTabs.className = 'spt-picker-tabs';

  // Search bar
  const searchBar = document.createElement('div');
  searchBar.className = 'spt-search-bar';
  const searchInput = document.createElement('input');
  searchInput.type = 'search';
  searchInput.className = 'spt-curriculum-search';
  searchInput.placeholder = 'পাঠ, অধ্যায়, প্রশ্নের ধরন (যেমন: Narration, সন্ধি) খুঁজুন…';
  searchBar.appendChild(searchInput);

  // Topics list host
  const topicsHost = document.createElement('div');
  topicsHost.className = 'spt-curriculum-topics';

  // Quick Save to Auto-Library OR Question Pattern Pack
  const quickAddBox = document.createElement('div');
  quickAddBox.className = 'spt-quick-custom';
  const quickMode = document.createElement('select');
  quickMode.className = 'spt-curriculum-search';
  quickMode.innerHTML = '<option value="book">Auto-Library পাঠ</option><option value="pattern">প্রশ্নের ধরন (Pattern)</option>';
  const quickTitle = document.createElement('input');
  quickTitle.type = 'text';
  quickTitle.className = 'spt-curriculum-search';
  quickTitle.placeholder = 'নতুন পাঠ বা প্রশ্নের ধরন লিখুন…';
  const quickSubs = document.createElement('input');
  quickSubs.type = 'text';
  quickSubs.className = 'spt-curriculum-search';
  quickSubs.placeholder = 'সাব-টপিক (ঐচ্ছিক, যেমন: ৪.১, CQ)';
  const quickBtn = document.createElement('button');
  quickBtn.type = 'button';
  quickBtn.className = 'spt-quick-save-btn';
  quickBtn.textContent = '＋ যোগ ও ব্যবহার করুন';
  quickAddBox.append(quickMode, quickTitle, quickSubs, quickBtn);

  // Footer
  const footer = document.createElement('footer');
  const manualBtn = document.createElement('button');
  manualBtn.type = 'button';
  manualBtn.className = 'spt-curriculum-manual';
  manualBtn.textContent = 'নিজে লিখব';
  manualBtn.onclick = () => {
    close();
    if (options.input?.focus) options.input.focus();
    else if (typeof options.onManual === 'function') options.onManual();
  };
  footer.appendChild(manualBtn);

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
      ['all', 'সব ধরন'],
      ['book', '📚 অফিশিয়াল বই'],
      ['pattern', '🎯 প্রশ্নের ধরন'],
      ['custom', '✨ Auto-Library']
    ].forEach(([id, label]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `spt-picker-tab ${pickerTab === id ? 'active' : ''}`;
      b.textContent = label;
      b.onclick = () => { pickerTab = id; paintModeTabs(); renderList(); };
      modeTabs.appendChild(b);
    });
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
      subjectName: rawSubject || chosenBook?.bookTitle || '',
      subjectKey: activeSubjectKey
    });
    const patternMatches = (pickerTab === 'all' || pickerTab === 'pattern')
      ? patternData.items.filter(p => !term || p.normalizedTitle.includes(term) || normalizeText(p.category || '').includes(term))
      : [];

    if (patternMatches.length) {
      const h = document.createElement('div');
      h.className = 'spt-section-head';
      h.textContent = `🎯 ${patternData.packTitle} (${patternMatches.length})`;
      topicsHost.appendChild(h);

      patternMatches.forEach(pat => {
        topicsHost.appendChild(buildNodeButton({
          title: pat.title,
          subtitle: `${pat.category || 'প্রশ্নের ধরন'}${pat.source === 'teacher-pattern' ? ' · কাস্টম প্যাক' : ''}`,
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
      h.textContent = `✨ আপনার Auto-Library (${customItems.length})`;
      topicsHost.appendChild(h);

      customItems.forEach(item => {
        topicsHost.appendChild(buildNodeButton({
          title: item.title,
          subtitle: `ব্যবহৃত ${item.usageCount || 1} বার · ${item.academicYear || ''}`,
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
      h.textContent = `📚 অফিশিয়াল NCTB বই (${filteredLeaves.length})`;
      topicsHost.appendChild(h);

      filteredLeaves.forEach(node => {
        const trail = node.ancestorTitles?.length ? node.ancestorTitles.join(' › ') : '';
        const meta = [trail, node.page ? `পৃষ্ঠা ${node.page}` : ''].filter(Boolean).join(' · ');
        const subHint = node.number ? [node.number] : [];
        topicsHost.appendChild(buildNodeButton({
          title: titleOf(node),
          subtitle: meta,
          badges: node.flags?.includes('needs-photo-check') ? ['যাচাই প্রয়োজন'] : [],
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
        ? 'এই অনুসন্ধানে কোনো পাঠ পাওয়া যায়নি। নিচে লিখে Auto-Library-তে যোগ করতে পারেন।'
        : `শ্রেণি ${currentClass} (${CURRICULA_ROWS.find(c => c.id === currentCurriculum)?.nameBn || currentCurriculum})-এর বইয়ের ২০২৭ সংস্করণ এখনো লোড হয়নি—নিচে লিখে Auto-Library বা প্রশ্নের ধরনে সংরক্ষণ করুন।`;
      topicsHost.appendChild(empty);
    }
  };

  const loadSelection = async () => {
    const curLabelText = CURRICULA_ROWS.find(c => c.id === currentCurriculum)?.nameBn || currentCurriculum;
    badgeBook.textContent = `${curLabelText} · শ্রেণি ${currentClass} · লোড হচ্ছে…`;
    currentLoaded = await CurriculumDB.loadClassEdition({ curriculum: currentCurriculum, classNo: currentClass });

    bookSelect.innerHTML = '';
    const books = currentLoaded.books || [];
    if (books.length) {
      const allOpt = document.createElement('option');
      allOpt.value = '';
      allOpt.textContent = 'সব বই';
      bookSelect.appendChild(allOpt);
      let matchedId = '';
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
        ? `${curLabelText} · শ্রেণি ${currentClass} · ${pickedBook.bookTitle} (${currentLoaded.edition?.academicYear || ''})`
        : `${curLabelText} · শ্রেণি ${currentClass} · ${rawSubject || 'সব বই'} (Auto-Library সক্রিয়)`;
    } else {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = rawSubject || 'Auto-Library মোড';
      bookSelect.appendChild(opt);
      bookSelect.disabled = true;
      badgeBook.textContent = `${curLabelText} · শ্রেণি ${currentClass} · Auto-Library সক্রিয়`;
    }
    renderList();
  };

  curSelect.onchange = () => { currentCurriculum = curSelect.value; loadSelection(); };
  clsSelect.onchange = () => { currentClass = Number(clsSelect.value); loadSelection(); };
  bookSelect.onchange = () => {
    const picked = currentLoaded?.books?.find(b => b.id === bookSelect.value);
    const curLabelText = CURRICULA_ROWS.find(c => c.id === currentCurriculum)?.nameBn || currentCurriculum;
    if (picked) {
      resolvedSubjectKey = picked.subjectKey;
      badgeBook.textContent = `${curLabelText} · শ্রেণি ${currentClass} · ${picked.bookTitle} (${currentLoaded.edition?.academicYear || ''})`;
    } else {
      resolvedSubjectKey = CurriculumDB.resolveSubjectKey(rawSubject) || '';
      badgeBook.textContent = `${curLabelText} · শ্রেণি ${currentClass} · সব বই (${currentLoaded?.edition?.academicYear || ''})`;
    }
    renderList();
  };
  searchInput.oninput = renderList;

  await loadSelection();
  searchInput.focus();
}

globalThis.openCurriculumPicker = openCurriculumPicker;
