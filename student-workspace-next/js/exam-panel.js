/**
 * Book-Aware Exam Results Screen (Stage 2)
 * Restores full original exam split UI (+ নতুন পরীক্ষা, তারিখ, নম্বর টেবিল, প্রাপ্ত<=পূর্ণ যাচাই, সম্পন্ন/ড্রাফট, সামগ্রিক ডোনাট)
 * + Upgrades:
 *   1. 1-click "রুটিন ও বই থেকে সব বিষয় আনুন" (Zero manual typing)
 *   2. Optional Exam Syllabus Scope selector (link specific Book Chapters / Question Patterns tested)
 *   3. Subject Marks Comparison Chart + Clean Print Exam Sheet
 */
import { EXAM_SUBJECTS } from './constants.js?v=stage1-1';
import { bi, labelBuiltIn, num, t } from './i18n.js?v=stage2-3';
import { examIsComplete, examLabelKey, examSubjectPercent, examTotals, tone } from './logic.js?v=stage2-3';
import { makeId } from './model.js?v=stage2-4';
import { suggestStudentSubjects } from './checklist-sync.js?v=stage2-4';
import { normalizeCurriculum, normalizeText, parseClassNo } from '../../js/curriculum-db.js';
import { classifyScore, loadGradingConfig, toneForPercent } from '../../js/grading-config.js';
import { extractStudentBatchLinks } from '../../js/batch-utils.js';
import { bindImeInput } from '../../js/motion-utils.js?v=v1.4.2-phase2';

function readDashboardBatches() {
  try {
    return JSON.parse(localStorage.getItem('spt-dashboard-v5-data') || 'null')?.batches || [];
  } catch {
    return [];
  }
}

export function createExamPanel({ store, identity, container }) {
  const studentCurriculum = normalizeCurriculum(identity.curriculum || 'madrasa');
  const studentClassNo = parseClassNo(identity.grade || 1);
  const studentGroup = identity.group || '';

  let selectedExamId = store.data?.exams?.[0]?.id || null;
  let subjectPickValue = EXAM_SUBJECTS[0];
  let customSubjectValue = '';
  let showScopePicker = false;

  const getExams = () => (Array.isArray(store.data?.exams) ? store.data.exams : []);
  const getExam = () => getExams().find(e => e.id === selectedExamId) || null;

  function patchExams(fn) {
    store.update(draft => {
      if (!Array.isArray(draft.exams)) draft.exams = [];
      fn(draft);
    }, { silent: true });
  }

  function updateCurrentExam(updater, opts = { silent: true }) {
    const id = selectedExamId;
    if (!id) return;
    store.update(draft => {
      if (!Array.isArray(draft.exams)) draft.exams = [];
      draft.exams = draft.exams.map(e => (e.id === id ? { ...updater(e), updatedAt: new Date().toISOString().slice(0, 16).replace('T', ' ') } : e));
    }, { silent: true, ...opts });
  }

  function createNewExam() {
    const exam = {
      id: makeId('exam'),
      title: bi('নতুন পরীক্ষা', 'New Exam'),
      date: new Date().toISOString().slice(0, 10),
      note: '',
      status: 'draft',
      subjects: [],
      scopeNodes: [],
      updatedAt: new Date().toISOString().slice(0, 16).replace('T', ' ')
    };
    patchExams(d => { d.exams.unshift(exam); });
    selectedExamId = exam.id;
    render();
  }

  async function autoFillExamSubjects() {
    const exam = getExam();
    if (!exam) return;
    const suggestions = await suggestStudentSubjects({
      data: store.data,
      routines: store.routines,
      curriculum: studentCurriculum,
      classNo: studentClassNo,
      group: studentGroup
    });
    const existingNorm = new Set((exam.subjects || []).map(s => normalizeText(s.name)));
    const added = [];
    suggestions.forEach(s => {
      const norm = normalizeText(s.name);
      if (!existingNorm.has(norm)) {
        existingNorm.add(norm);
        added.push({
          id: makeId('exam-subj'),
          name: s.name,
          obtained: '',
          full: '100',
          comment: ''
        });
      }
    });
    if (!added.length) {
      alert(bi('শিক্ষার্থীর রুটিন ও চেকলিস্টের সব বিষয় ইতিমধ্যেই এই পরীক্ষায় যুক্ত আছে।', 'All subjects from routine and checklist are already included in this exam.'));
      return;
    }
    updateCurrentExam(e => ({ ...e, subjects: [...(e.subjects || []), ...added] }));
    render();
  }

  function saveCurrentExam() {
    const exam = getExam();
    if (!exam) return;
    const complete = examIsComplete(exam);
    updateCurrentExam(e => ({ ...e, status: complete ? 'complete' : 'draft' }));
    store.flush();
    alert(complete
      ? bi('✓ পরীক্ষার ফলাফল "সম্পন্ন" হিসেবে সংরক্ষিত হয়েছে।', '✓ Exam saved as "Complete".')
      : bi('⚠️ সব বিষয়ের পূর্ণ নম্বর ও বৈধ প্রাপ্ত নম্বর না থাকায় পরীক্ষাটি "ড্রাফট" হিসেবে সংরক্ষিত হয়েছে।', '⚠️ Saved as "Draft" because full marks or valid obtained scores are missing on one or more subjects.'));
    render();
  }

  function deleteCurrentExam(examId) {
    if (!confirm(bi('এই পরীক্ষার শিরোনাম, সব বিষয় ও নম্বর মুছে যাবে। আপনি কি নিশ্চিত?', 'This exam title, subjects, and marks will be deleted. Are you sure?'))) return;
    patchExams(d => { d.exams = d.exams.filter(e => e.id !== examId); });
    selectedExamId = getExams()[0]?.id || null;
    render();
  }

  function render() {
    container.innerHTML = '';
    const exams = getExams();
    if (selectedExamId && !exams.some(e => e.id === selectedExamId)) {
      selectedExamId = exams[0]?.id || null;
    }
    const current = getExam();

    const root = document.createElement('div');
    root.className = 'exam-layout';

    // 1. Left / Top Exam List
    const aside = document.createElement('aside');
    aside.className = 'exam-list-panel no-print';

    const listHead = document.createElement('div');
    listHead.className = 'exam-list-head';
    listHead.innerHTML = `<div><p class="kicker">${bi('সংরক্ষিত পরীক্ষা', 'Saved Exams')}</p><h3>${bi('পরীক্ষার তালিকা', 'Exam List')}</h3></div>`;
    const newBtn = document.createElement('button');
    newBtn.type = 'button';
    newBtn.className = 'btn primary';
    newBtn.textContent = bi('＋ নতুন পরীক্ষা', '＋ New Exam');
    newBtn.onclick = createNewExam;
    listHead.appendChild(newBtn);
    aside.appendChild(listHead);

    if (!exams.length) {
      const empty = document.createElement('div');
      empty.className = 'exam-empty-box';
      empty.innerHTML = `<p class="muted">${bi('এখনও কোনো পরীক্ষা তৈরি করা হয়নি।', 'No exams created yet.')}</p>`;
      const cta = document.createElement('button');
      cta.type = 'button'; cta.className = 'btn primary'; cta.textContent = bi('＋ প্রথম পরীক্ষা তৈরি করুন', '＋ Create First Exam');
      cta.onclick = createNewExam;
      empty.appendChild(cta);
      aside.appendChild(empty);
    } else {
      const list = document.createElement('div');
      list.className = 'exam-list-items';
      exams.forEach(e => {
        const tot = examTotals(e);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.dataset.examItemId = e.id;
        btn.className = `exam-list-btn ${e.id === selectedExamId ? 'selected' : ''}`;
        btn.onclick = () => { selectedExamId = e.id; showScopePicker = false; render(); };

        const left = document.createElement('div');
        const st = document.createElement('strong'); st.textContent = e.title || bi('নামহীন পরীক্ষা', 'Untitled Exam');
        const sm = document.createElement('small');
        sm.textContent = `${e.date || bi('তারিখ নেই', 'No date')} · ${num((e.subjects || []).length)}${bi('টি বিষয়', ' subjects')}`;
        left.append(st, sm);

        const right = document.createElement('div');
        right.className = 'exam-list-right';
        const statusPill = document.createElement('span');
        statusPill.className = `pill ${e.status === 'complete' ? 'status-green' : 'status-amber'}`;
        statusPill.textContent = e.status === 'complete' ? bi('সম্পন্ন', 'Complete') : bi('ড্রাফট', 'Draft');
        const gTone = tot.full ? toneForPercent(tot.percent) : 'muted';
        const pctTag = document.createElement('b');
        pctTag.className = `status-${gTone}`;
        pctTag.textContent = tot.full ? `${num(tot.percent)}%` : '—';
        right.append(statusPill, pctTag);

        btn.append(left, right);
        list.appendChild(btn);
      });
      aside.appendChild(list);
    }

    // 2. Right / Main Workspace
    const main = document.createElement('div');
    main.className = 'exam-editor-panel';

    const appendBatchLinksCard = target => {
      const batchLinks = extractStudentBatchLinks(identity.id, readDashboardBatches());
      if (!batchLinks.batches.length && !batchLinks.exams.length) return;
      const bCard = document.createElement('section');
      bCard.className = 'exam-batch-links-card';
      const bHead = document.createElement('div');
      bHead.className = 'exam-batch-links-head';
      const att = batchLinks.attendanceSummary;
      const attText = att.total
        ? ` · ${bi('উপস্থিতি', 'Attendance')}: ${num(att.percent)}% (${num(att.present)}/${num(att.total)})`
        : '';
      const bHeadInner = document.createElement('div');
      const bKicker = document.createElement('p');
      bKicker.className = 'kicker';
      bKicker.textContent = `🏫 ${bi('যুক্ত ব্যাচের রেকর্ড', 'Linked Batch Records')}`;
      const bH4 = document.createElement('h4');
      bH4.textContent = `${bi('ব্যাচ ক্লাস টেস্ট (CT) ও উপস্থিতি', 'Batch Class Tests & Attendance')}${attText}`;
      bHeadInner.append(bKicker, bH4);
      bHead.appendChild(bHeadInner);
      bCard.appendChild(bHead);

      if (batchLinks.exams.length) {
        const bList = document.createElement('div');
        bList.className = 'exam-batch-ct-list';
        batchLinks.exams.forEach(bx => {
          const item = document.createElement('div');
          item.className = 'exam-batch-ct-item';
          const info = document.createElement('div');
          const scTxt = bx.absent
            ? bi('অনুপস্থিত', 'Absent')
            : `${num(bx.obtained)}/${num(bx.fullMarks)} (${num(bx.pct)}%${bx.rank ? ` · #${num(bx.rank)}` : ''})`;
          const titleEl = document.createElement('strong');
          titleEl.textContent = `${bx.batchName} · ${bx.title}`;
          const metaEl = document.createElement('small');
          metaEl.append(document.createTextNode(`${labelBuiltIn(bx.subject)}${bx.date ? ` · ${bx.date}` : ''} · `));
          const bScore = document.createElement('b');
          bScore.textContent = scTxt;
          metaEl.appendChild(bScore);
          info.append(titleEl, metaEl);
          const impBtn = document.createElement('button');
          impBtn.type = 'button';
          impBtn.className = 'btn no-print';
          impBtn.textContent = bi('📥 ব্যক্তিগত তালিকায় আনুন', '📥 Copy to Exams');
          impBtn.onclick = () => {
            const copyExam = {
              id: makeId('exam'),
              title: `${bx.batchName}: ${bx.title}`,
              date: bx.date || new Date().toISOString().slice(0, 10),
              note: bi('ব্যাচ CT থেকে আমদানি', 'Imported from Batch CT'),
              status: bx.absent ? 'draft' : 'complete',
              subjects: [{
                id: makeId('exam-subj'),
                name: bx.subject,
                obtained: bx.absent ? '' : String(bx.obtained),
                full: String(bx.fullMarks),
                comment: bx.rank ? `#${bx.rank}/${bx.enteredCount}` : ''
              }],
              scopeNodes: [],
              updatedAt: new Date().toISOString().slice(0, 16).replace('T', ' ')
            };
            patchExams(d => { d.exams.unshift(copyExam); });
            selectedExamId = copyExam.id;
            render();
          };
          item.append(info, impBtn);
          bList.appendChild(item);
        });
        bCard.appendChild(bList);
      }
      target.appendChild(bCard);
    };

    if (!current) {
      const welcome = document.createElement('div');
      welcome.className = 'chk-empty-card';
      welcome.innerHTML = bi(
        '<h3>পরীক্ষার তথ্য ও নম্বর সহজভাবে সংরক্ষণ করুন</h3><p class="muted">বাম পাশ থেকে একটি পরীক্ষা বেছে নিন বা নতুন পরীক্ষা তৈরি করুন—বই ও রুটিন থেকে সব বিষয় এক ক্লিকে যোগ করা যাবে।</p>',
        '<h3>Record Exam Results & Marks Easily</h3><p class="muted">Choose an exam from the list or create a new one—subjects from book & routine can be imported in one click.</p>'
      );
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'btn primary'; btn.textContent = bi('＋ নতুন পরীক্ষা তৈরি করুন', '＋ Create New Exam');
      btn.onclick = createNewExam;
      welcome.appendChild(btn);
      main.appendChild(welcome);
      appendBatchLinksCard(main);
      root.append(aside, main);
      container.appendChild(root);
      return;
    }

    const head = document.createElement('div');
    head.className = 'exam-editor-head';
    const hBox = document.createElement('div');
    const hKicker = document.createElement('p'); hKicker.className = 'kicker'; hKicker.textContent = bi('পরীক্ষা তৈরি ও মূল্যায়ন', 'Exam Setup & Grading');
    const hTitle = document.createElement('h3'); hTitle.textContent = current.title || bi('নতুন পরীক্ষা', 'New Exam');
    hBox.append(hKicker, hTitle);

    const headActions = document.createElement('div');
    headActions.className = 'exam-head-actions no-print';

    const printBtn = document.createElement('button');
    printBtn.type = 'button'; printBtn.className = 'btn'; printBtn.textContent = bi('🖨️ প্রিন্ট', '🖨️ Print');
    printBtn.onclick = () => window.print();

    const delBtn = document.createElement('button');
    delBtn.type = 'button'; delBtn.className = 'btn warn'; delBtn.textContent = bi('🗑️ মুছুন', '🗑️ Delete');
    delBtn.onclick = () => deleteCurrentExam(current.id);

    const saveBtn = document.createElement('button');
    saveBtn.type = 'button'; saveBtn.className = 'btn primary'; saveBtn.textContent = bi('✓ সংরক্ষণ', '✓ Save');
    saveBtn.onclick = saveCurrentExam;

    headActions.append(printBtn, delBtn, saveBtn);
    head.append(hBox, headActions);

    // Metadata Inputs (Title, Date, Note)
    const defGrid = document.createElement('div');
    defGrid.className = 'exam-def-grid';

    const mkField = (lbl, value, type, placeholder, onChange, wide = false) => {
      const l = document.createElement('label');
      l.className = `spt-field-lbl ${wide ? 'wide' : ''}`;
      l.textContent = lbl;
      const inp = document.createElement('input');
      inp.className = 'spt-input';
      inp.type = type;
      inp.value = value || '';
      if (placeholder) inp.placeholder = placeholder;
      if (type === 'text') bindImeInput(inp, onChange);
      else inp.oninput = e => onChange(e.target.value);
      l.appendChild(inp);
      return l;
    };

    defGrid.append(
      mkField(bi('পরীক্ষার নাম', 'Exam Title'), current.title, 'text', bi('যেমন: ১ম সাময়িক / সাপ্তাহিক টেস্ট', 'e.g. 1st Term / Weekly Test'), val => {
        updateCurrentExam(e => ({ ...e, title: val }), { silent: true });
        hTitle.textContent = val || bi('নতুন পরীক্ষা', 'New Exam');
        const sideTitle = [...aside.querySelectorAll('[data-exam-item-id]')].find(el => el.dataset.examItemId === current.id)?.querySelector('strong');
        if (sideTitle) sideTitle.textContent = val || bi('নামহীন পরীক্ষা', 'Untitled Exam');
      }),
      mkField(bi('তারিখ', 'Date'), current.date, 'date', '', val => updateCurrentExam(e => ({ ...e, date: val }), { silent: true })),
      mkField(bi('নোট (ঐচ্ছিক)', 'Note (optional)'), current.note, 'text', bi('যেমন: মাসিক মূল্যায়ন', 'e.g. Monthly evaluation'), val => updateCurrentExam(e => ({ ...e, note: val }), { silent: true }), true)
    );

    // Book-First Subject Bar + Syllabus Scope Toggle
    const subjBar = document.createElement('div');
    subjBar.className = 'exam-subj-bar no-print';

    const autoAllBtn = document.createElement('button');
    autoAllBtn.type = 'button'; autoAllBtn.className = 'btn primary';
    autoAllBtn.textContent = bi('📚 রুটিন ও বই থেকে সব বিষয় আনুন', '📚 Load All Routine & Book Subjects');
    autoAllBtn.onclick = autoFillExamSubjects;

    const addSingleWrap = document.createElement('div');
    addSingleWrap.className = 'exam-add-single';
    const sel = document.createElement('select');
    sel.className = 'spt-input';
    [...new Set([...(store.data?.checklist || []).map(s => s.name), ...EXAM_SUBJECTS])].forEach(name => {
      const o = document.createElement('option');
      o.value = name; o.textContent = labelBuiltIn(name);
      if (name === subjectPickValue) o.selected = true;
      sel.appendChild(o);
    });
    const custOpt = document.createElement('option');
    custOpt.value = '__custom__'; custOpt.textContent = bi('নিজের বিষয়…', 'Custom subject…');
    if (subjectPickValue === '__custom__') custOpt.selected = true;
    sel.appendChild(custOpt);

    const custInput = document.createElement('input');
    custInput.type = 'text';
    custInput.className = 'spt-input';
    custInput.placeholder = bi('বিষয়ের নাম…', 'Subject name…');
    custInput.value = customSubjectValue;
    custInput.hidden = subjectPickValue !== '__custom__';
    bindImeInput(custInput, val => { customSubjectValue = val; });
    sel.onchange = e => {
      subjectPickValue = e.target.value;
      custInput.hidden = subjectPickValue !== '__custom__';
    };

    const addOneBtn = document.createElement('button');
    addOneBtn.type = 'button'; addOneBtn.className = 'btn';
    addOneBtn.textContent = bi('＋ বিষয় যোগ', '＋ Add Subject');
    addOneBtn.onclick = () => {
      const name = (subjectPickValue === '__custom__' ? customSubjectValue : subjectPickValue).trim();
      if (!name) return alert(bi('বিষয়ের নাম দিন।', 'Enter a subject name.'));
      if ((current.subjects || []).some(s => normalizeText(s.name) === normalizeText(name))) {
        return alert(bi('এই বিষয়টি ইতিমধ্যে এই পরীক্ষায় যোগ করা আছে।', 'This subject is already added to this exam.'));
      }
      updateCurrentExam(e => ({
        ...e,
        subjects: [...(e.subjects || []), { id: makeId('exam-subj'), name, obtained: '', full: '100', comment: '' }]
      }));
      customSubjectValue = '';
      render();
    };
    addSingleWrap.append(sel, custInput, addOneBtn);

    const scopeBtn = document.createElement('button');
    scopeBtn.type = 'button'; scopeBtn.className = 'btn';
    const scopeCount = (current.scopeNodes || []).length;
    scopeBtn.textContent = `🎯 ${bi('সিলেবাস / ধরন', 'Syllabus / Patterns')} (${num(scopeCount)})`;
    scopeBtn.onclick = () => { showScopePicker = !showScopePicker; render(); };

    subjBar.append(autoAllBtn, addSingleWrap, scopeBtn);

    // Optional Syllabus Scope Selector (Chapters / Patterns from Checklist)
    const scopeSection = document.createElement('div');
    if (showScopePicker || scopeCount > 0) {
      scopeSection.className = 'exam-scope-box';
      const scopeHead = document.createElement('div');
      scopeHead.className = 'exam-scope-head';
      scopeHead.innerHTML = `<strong>🎯 ${bi('পরীক্ষার সিলেবাস ও প্রশ্নের ধরন', 'Exam Syllabus Scope & Question Patterns')}</strong>`;
      scopeSection.appendChild(scopeHead);

      if (scopeCount > 0) {
        const chosenPills = document.createElement('div');
        chosenPills.className = 'exam-scope-pills';
        current.scopeNodes.forEach(sn => {
          const chip = document.createElement('span');
          chip.className = 'spt-routine-chip';
          chip.textContent = `${sn.track === 'pattern' ? '🎯' : '📖'} ${sn.subjectName}: ${sn.title} `;
          const rm = document.createElement('button');
          rm.type = 'button'; rm.textContent = '×'; rm.className = 'no-print';
          rm.onclick = () => {
            updateCurrentExam(e => ({ ...e, scopeNodes: (e.scopeNodes || []).filter(x => x.id !== sn.id) }));
            render();
          };
          chip.appendChild(rm);
          chosenPills.appendChild(chip);
        });
        scopeSection.appendChild(chosenPills);
      }

      if (showScopePicker) {
        const checklist = store.data?.checklist || [];
        if (!checklist.length) {
          const p = document.createElement('p');
          p.className = 'muted';
          p.textContent = bi('চেকলিস্টে অধ্যায় বা প্রশ্নের ধরন লোড করলে এখান থেকে পরীক্ষার সিলেবাস ট্যাগ করা যাবে।', 'Load chapters or patterns in the Checklist tab to tag exam syllabus topics here.');
          scopeSection.appendChild(p);
        } else {
          const avail = document.createElement('div');
          avail.className = 'exam-scope-avail no-print';
          checklist.forEach(sub => {
            (sub.topics || []).forEach(tp => {
              const scopeKey = `${sub.name}::${tp.name}`;
              const active = (current.scopeNodes || []).some(x => x.scopeKey === scopeKey);
              const b = document.createElement('button');
              b.type = 'button';
              b.className = `chk-subj-pick ${active ? 'active' : ''}`;
              b.textContent = `${active ? '✓ ' : ''}${labelBuiltIn(sub.name)}: ${tp.name}`;
              b.onclick = () => {
                updateCurrentExam(e => {
                  const list = [...(e.scopeNodes || [])];
                  if (active) return { ...e, scopeNodes: list.filter(x => x.scopeKey !== scopeKey) };
                  list.push({
                    id: makeId('scope'),
                    scopeKey,
                    subjectName: sub.name,
                    title: tp.name,
                    track: tp.track || 'book',
                    nodeId: tp.nodeId || null,
                    patternId: tp.patternId || null
                  });
                  return { ...e, scopeNodes: list };
                });
                render();
              };
              avail.appendChild(b);
            });
          });
          scopeSection.appendChild(avail);
        }
      }
    }

    // Marks Entry Rows + Live Summary Box
    const marksWrap = document.createElement('div');
    marksWrap.className = 'exam-marks-wrap';

    const tot = examTotals(current);
    const curLang = localStorage.getItem('spt-language-v1') === 'en' ? 'en' : 'bn';
    const gCfg = loadGradingConfig();
    const curCls = classifyScore(tot.percent, tot.full > 0, curLang, gCfg);
    const summaryCard = document.createElement('div');
    summaryCard.className = 'exam-summary-card';
    const sumRing = document.createElement('div');
    sumRing.className = `ring tone-${curCls.tone}`;
    sumRing.style.setProperty('--p', `${Math.max(0, Math.min(100, tot.percent))}%`);
    sumRing.style.setProperty('--size', '88px');
    sumRing.innerHTML = `<div class="ring-hole"><strong>${num(tot.percent)}%</strong></div>`;

    const sumMeta = document.createElement('div');
    sumMeta.className = 'exam-summary-meta';
    const lblTot = document.createElement('span'); lblTot.className = 'muted'; lblTot.textContent = bi('মোট প্রাপ্ত নম্বর', 'Total Obtained Marks');
    const valTot = document.createElement('strong'); valTot.textContent = `${num(tot.obtained)} / ${tot.full ? num(tot.full) : '—'}`;
    const verdict = document.createElement('b');
    verdict.className = `status-${curCls.tone}`;
    verdict.textContent = tot.full ? `${curCls.grade} · ${curCls.label} (${bi(`পাস ${num(curCls.passMarkPct)}%`, `Pass ${curCls.passMarkPct}%`)})` : curCls.label;
    const upd = document.createElement('small'); upd.className = 'muted'; upd.textContent = `${bi('আপডেট:', 'Updated:')} ${current.updatedAt || '—'}`;
    sumMeta.append(lblTot, valTot, verdict, upd);

    const refreshSummaryUI = () => {
      const liveExam = getExam() || current;
      const tNow = examTotals(liveExam);
      const nextCfg = loadGradingConfig();
      const nextCls = classifyScore(tNow.percent, tNow.full > 0, curLang, nextCfg);
      sumRing.className = `ring tone-${nextCls.tone}`;
      sumRing.style.setProperty('--p', `${Math.max(0, Math.min(100, tNow.percent))}%`);
      sumRing.querySelector('strong').textContent = `${num(tNow.percent)}%`;
      valTot.textContent = `${num(tNow.obtained)} / ${tNow.full ? num(tNow.full) : '—'}`;
      verdict.className = `status-${nextCls.tone}`;
      verdict.textContent = tNow.full ? `${nextCls.grade} · ${nextCls.label} (${bi(`পাস ${num(nextCls.passMarkPct)}%`, `Pass ${nextCls.passMarkPct}%`)})` : nextCls.label;
      const sidePct = [...aside.querySelectorAll('[data-exam-item-id]')].find(el => el.dataset.examItemId === current.id)?.querySelector('.exam-list-right b');
      if (sidePct) {
        sidePct.className = `status-${nextCls.tone}`;
        sidePct.textContent = tNow.full ? `${num(tNow.percent)}%` : '—';
      }
    };

    if (!(current.subjects || []).length) {
      const emptyM = document.createElement('div');
      emptyM.className = 'chk-empty-card';
      emptyM.innerHTML = bi(
        '<strong>এখনও কোনো বিষয় যোগ করা হয়নি</strong><p class="muted">উপরের "📚 রুটিন ও বই থেকে সব বিষয় আনুন" বোতামে চাপ দিলে এক সাথে সব বিষয় চলে আসবে।</p>',
        '<strong>No subjects added yet</strong><p class="muted">Click "📚 Load All Routine & Book Subjects" above to import subjects automatically.</p>'
      );
      marksWrap.appendChild(emptyM);
    } else {
      current.subjects.forEach(sub => {
        const sp = examSubjectPercent(sub);
        const row = document.createElement('div');
        row.className = 'exam-marks-row';

        const nameCol = document.createElement('div');
        nameCol.className = 'exam-marks-name';
        const strong = document.createElement('strong'); strong.textContent = labelBuiltIn(sub.name);
        const sCls = classifyScore(sp.percent, sp.hasFull, curLang, gCfg);
        const pctPill = document.createElement('span');
        pctPill.className = `pill status-${sCls.tone}`;
        pctPill.textContent = sp.hasFull ? `${num(sp.percent)}% · ${sCls.grade}` : '—';
        nameCol.append(strong, pctPill);

        const obtWrap = document.createElement('label');
        obtWrap.className = 'spt-field-lbl';
        obtWrap.textContent = bi('প্রাপ্ত নম্বর', 'Obtained Marks');
        const obtIn = document.createElement('input');
        obtIn.type = 'number'; obtIn.min = '0'; obtIn.className = 'spt-input';
        obtIn.placeholder = bi('০', '0');
        obtIn.value = sub.obtained ?? '';
        obtWrap.appendChild(obtIn);

        const fullWrap = document.createElement('label');
        fullWrap.className = 'spt-field-lbl';
        fullWrap.textContent = bi('পূর্ণ নম্বর', 'Full Marks');
        const fullIn = document.createElement('input');
        fullIn.type = 'number'; fullIn.min = '1'; fullIn.className = 'spt-input';
        fullIn.placeholder = bi('১০০', '100');
        fullIn.value = sub.full ?? '';
        fullWrap.appendChild(fullIn);

        const comWrap = document.createElement('label');
        comWrap.className = 'spt-field-lbl wide';
        comWrap.textContent = bi('মন্তব্য', 'Comment');
        const comIn = document.createElement('input');
        comIn.type = 'text'; comIn.className = 'spt-input';
        comIn.placeholder = bi('ঐচ্ছিক মন্তব্য', 'Optional comment');
        comIn.value = sub.comment || '';
        bindImeInput(comIn, val => {
          updateCurrentExam(ex => ({
            ...ex,
            subjects: ex.subjects.map(item => item.id === sub.id ? { ...item, comment: val } : item)
          }), { silent: true });
        });
        comWrap.appendChild(comIn);

        const errMsg = document.createElement('small');
        errMsg.className = 'exam-row-error';
        errMsg.hidden = !sp.exceeds;
        errMsg.textContent = bi('প্রাপ্ত নম্বর পূর্ণ নম্বরের চেয়ে বেশি হতে পারবে না।', 'Obtained marks cannot exceed full marks.');

        const rmBtn = document.createElement('button');
        rmBtn.type = 'button'; rmBtn.className = 'btn warn no-print';
        rmBtn.textContent = '✕';
        rmBtn.setAttribute('aria-label', `${labelBuiltIn(sub.name)} ${bi('মুছুন', 'Remove')}`);
        rmBtn.onclick = () => {
          if (!confirm(bi(`"${labelBuiltIn(sub.name)}" বিষয়টি এই পরীক্ষা থেকে সরাবেন?`, `Remove "${labelBuiltIn(sub.name)}" from this exam?`))) return;
          updateCurrentExam(ex => ({ ...ex, subjects: ex.subjects.filter(item => item.id !== sub.id) }));
          render();
        };

        const syncSubRow = (patchObj) => {
          updateCurrentExam(ex => ({
            ...ex,
            subjects: ex.subjects.map(item => item.id === sub.id ? { ...item, ...patchObj } : item)
          }), { silent: true });
          const nextStats = examSubjectPercent({ ...sub, obtained: obtIn.value, full: fullIn.value });
          const nCls = classifyScore(nextStats.percent, nextStats.hasFull, curLang, loadGradingConfig());
          pctPill.className = `pill status-${nCls.tone}`;
          pctPill.textContent = nextStats.hasFull ? `${num(nextStats.percent)}% · ${nCls.grade}` : '—';
          errMsg.hidden = !nextStats.exceeds;
          refreshSummaryUI();
        };

        obtIn.oninput = e => syncSubRow({ obtained: e.target.value });
        fullIn.oninput = e => syncSubRow({ full: e.target.value });

        row.append(nameCol, obtWrap, fullWrap, comWrap, rmBtn, errMsg);
        marksWrap.appendChild(row);
      });
    }

    summaryCard.append(sumRing, sumMeta);
    main.append(head, defGrid, subjBar, scopeSection, marksWrap, summaryCard);
    appendBatchLinksCard(main);

    root.append(aside, main);
    container.appendChild(root);
  }

  render();
}
