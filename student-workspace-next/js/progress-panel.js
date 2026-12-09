/**
 * Responsive Dual-Track Syllabus Progress Screen (Stage 2)
 * Follows the upgraded Book + Question-Pattern Checklist live using recursive progress counting:
 * - Zero Problem-3 overflow: stacked responsive cards for phones/tablets
 * - Visual charts comparing Book Lessons vs Question Patterns + least-progress-first sorting
 * - Expandable subject accordions with accurate topic/subtopic/pattern breakdown + Print
 */
import { bi, labelBuiltIn, num } from './i18n.js?v=stage2-3';
import {
  checklistProgress,
  nodeProgress,
  overallTrackBreakdown,
  subjectProgress,
  subjectTrackBreakdown,
  tone,
  topicProgress
} from './logic.js?v=stage2-3';
import { countData } from './model.js?v=stage2-3';

export function createProgressPanel({ store, identity, container }) {
  let openSubjectId = store.data?.checklist?.[0]?.id || null;
  let expandAllForPrint = false;

  function miniRing(percent, size = 38) {
    const el = document.createElement('div');
    el.className = `ring tone-${tone(percent)}`;
    el.style.setProperty('--p', `${Math.max(0, Math.min(100, percent))}%`);
    el.style.setProperty('--size', `${size}px`);
    const hole = document.createElement('div');
    hole.className = 'ring-hole';
    const strong = document.createElement('strong');
    strong.style.fontSize = size <= 36 ? '0.68rem' : '0.82rem';
    strong.textContent = `${num(percent)}%`;
    hole.appendChild(strong);
    el.appendChild(hole);
    return el;
  }

  function renderSubRows(nodes, depth = 1) {
    const out = [];
    (nodes || []).forEach(n => {
      const np = nodeProgress(n);
      const pct = np.total ? Math.round((np.done / np.total) * 100) : 0;
      const row = document.createElement('div');
      row.className = 'prog-sub-row';
      row.style.paddingLeft = `${Math.min(depth, 4) * 14}px`;

      const lbl = document.createElement('span');
      lbl.className = 'prog-sub-label';
      lbl.textContent = `↳ ${n.name}`;

      const bar = document.createElement('div');
      bar.className = `prog-inline-bar tone-${tone(pct)}`;
      const fill = document.createElement('i');
      fill.style.width = `${pct}%`;
      bar.appendChild(fill);

      const stat = document.createElement('strong');
      stat.className = `status-${tone(pct)}`;
      stat.textContent = `${num(np.done)}/${num(np.total)} · ${num(pct)}%`;

      row.append(lbl, bar, stat);
      out.push(row);
      if ((n.children || []).length) out.push(...renderSubRows(n.children, depth + 1));
    });
    return out;
  }

  function render() {
    container.innerHTML = '';
    const subjects = store.data?.checklist || [];

    const root = document.createElement('div');
    root.className = 'prog-root';

    const topBar = document.createElement('div');
    topBar.className = 'prog-toolbar no-print';
    const note = document.createElement('p');
    note.className = 'muted';
    note.textContent = bi(
      `চেকলিস্টের বইয়ের পাঠ ও প্রশ্নের ধরন অনুযায়ী ${identity.name}-এর সামগ্রিক সিলেবাস বিশ্লেষণ (কম অগ্রগতি সবার আগে)।`,
      `Overall syllabus analysis for ${identity.name} by book chapters & question patterns (lowest progress first).`
    );
    const printBtn = document.createElement('button');
    printBtn.type = 'button';
    printBtn.className = 'btn primary';
    printBtn.textContent = bi('🖨️ অগ্রগতি রিপোর্ট প্রিন্ট', '🖨️ Print Progress Report');
    printBtn.onclick = () => {
      expandAllForPrint = true;
      render();
      setTimeout(() => {
        window.print();
        expandAllForPrint = false;
        render();
      }, 60);
    };
    topBar.append(note, printBtn);
    root.appendChild(topBar);

    if (!subjects.length) {
      const empty = document.createElement('div');
      empty.className = 'chk-empty-card';
      empty.innerHTML = bi(
        '<h3>এখনও কোনো সিলেবাস অগ্রগতি নেই</h3><p class="muted"><strong>চেকলিস্ট</strong> ট্যাবে গিয়ে বই ও প্রশ্নের ধরন থেকে সিলেবাস লোড করলেই এখানে রিয়েল-টাইম গ্রাফ ও রিপোর্ট তৈরি হবে।</p>',
        '<h3>No syllabus progress yet</h3><p class="muted">Open the <strong>Checklist</strong> tab to load book chapters & question patterns — live charts and reports will appear here.</p>'
      );
      root.appendChild(empty);
      container.appendChild(root);
      return;
    }

    const overall = checklistProgress(subjects);
    const counts = countData(store.data || {});
    const tracks = overallTrackBreakdown(subjects);
    const sorted = subjects
      .map(s => ({ subject: s, progress: subjectProgress(s), breakdown: subjectTrackBreakdown(s) }))
      .sort((a, b) => a.progress.percent - b.progress.percent);

    // Top Summary + Dual-Track & Subject Bar Graph Grid
    const topGrid = document.createElement('section');
    topGrid.className = 'prog-top-grid';

    // Card 1: Overall Donut + Book vs Pattern Split
    const overallCard = document.createElement('article');
    overallCard.className = 'prog-card prog-overall-card';
    const h3Overall = document.createElement('h3');
    h3Overall.textContent = bi('সামগ্রিক সিলেবাস অগ্রগতি', 'Overall Syllabus Progress');

    const bigRing = document.createElement('div');
    bigRing.className = `ring tone-${tone(overall.percent)}`;
    bigRing.style.setProperty('--p', `${Math.max(0, Math.min(100, overall.percent))}%`);
    bigRing.style.setProperty('--size', '156px');
    bigRing.innerHTML = `<div class="ring-hole"><div style="text-align:center"><strong style="font-size:1.55rem;display:block">${num(overall.percent)}%</strong><small>${num(overall.done)}/${num(overall.total)}</small></div></div>`;

    const donePending = document.createElement('div');
    donePending.className = 'prog-done-pending';
    donePending.innerHTML = `<span class="status-green">${bi('সম্পন্ন', 'Done')}: ${num(overall.done)}</span><span>·</span><span class="status-amber">${bi('বাকি', 'Remaining')}: ${num(Math.max(0, overall.total - overall.done))}</span>`;

    const trackMeters = document.createElement('div');
    trackMeters.className = 'prog-track-meters';
    const addTrackBar = (icon, label, dataObj, cls) => {
      const item = document.createElement('div');
      item.className = 'prog-track-meter';
      const head = document.createElement('div');
      head.className = 'prog-meter-head';
      const left = document.createElement('span');
      left.textContent = `${icon} ${label}`;
      const right = document.createElement('strong');
      right.textContent = dataObj.total ? `${num(dataObj.done)}/${num(dataObj.total)} (${num(dataObj.percent)}%)` : '—';
      head.append(left, right);
      const rail = document.createElement('div');
      rail.className = 'prog-meter-rail';
      const fill = document.createElement('div');
      fill.className = `prog-meter-fill ${cls}`;
      fill.style.width = `${dataObj.percent}%`;
      rail.appendChild(fill);
      item.append(head, rail);
      trackMeters.appendChild(item);
    };
    addTrackBar('📖', bi('বইয়ের পাঠ (Chapters)', 'Book Chapters'), tracks.book, 'book');
    addTrackBar('🎯', bi('প্রশ্নের ধরন (Patterns)', 'Question Patterns'), tracks.pattern, 'pattern');

    const metaSmall = document.createElement('small');
    metaSmall.className = 'muted';
    metaSmall.textContent = bi(
      `মোট বিষয়: ${num(counts.subjects)} · ধাপ: ${num(counts.steps)} · বক্স: ${num(counts.boxes)}`,
      `Subjects: ${num(counts.subjects)} · Steps: ${num(counts.steps)} · Boxes: ${num(counts.boxes)}`
    );

    overallCard.append(h3Overall, bigRing, donePending, trackMeters, metaSmall);

    // Card 2: Subject Comparison Graph (Clean Responsive Bar Chart)
    const graphCard = document.createElement('article');
    graphCard.className = 'prog-card prog-chart-card';
    const h3Graph = document.createElement('h3');
    h3Graph.textContent = bi('বিষয়ভিত্তিক অগ্রগতি গ্রাফ (কম অগ্রগতি আগে)', 'Subject Progress Chart (Lowest First)');
    const graphNote = document.createElement('p');
    graphNote.className = 'muted';
    graphNote.textContent = bi(
      'যে বিষয়ে অগ্রগতি কম, সেটি আগে দেখানো হয়েছে যাতে দ্রুত নজর দেওয়া যায়।',
      'Subjects with the lowest completion appear at the top for quick focus.'
    );

    const chartRows = document.createElement('div');
    chartRows.className = 'prog-chart-rows';
    sorted.forEach(({ subject, progress, breakdown }) => {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = `prog-chart-row ${openSubjectId === subject.id ? 'selected' : ''}`;
      row.onclick = () => {
        openSubjectId = openSubjectId === subject.id ? null : subject.id;
        render();
      };

      const labelLine = document.createElement('div');
      labelLine.className = 'prog-chart-label';
      const subName = document.createElement('strong');
      subName.textContent = labelBuiltIn(subject.name);
      const pctEl = document.createElement('span');
      pctEl.className = `status-${tone(progress.percent)}`;
      pctEl.textContent = `${num(progress.percent)}%`;
      labelLine.append(subName, pctEl);

      const barTrack = document.createElement('div');
      barTrack.className = 'prog-chart-track';
      const barFill = document.createElement('div');
      barFill.className = `prog-chart-fill tone-${tone(progress.percent)}`;
      barFill.style.width = `${progress.percent}%`;
      barTrack.appendChild(barFill);

      const subHint = document.createElement('div');
      subHint.className = 'prog-chart-subhint';
      const parts = [];
      if (breakdown.book.total) parts.push(`📖 ${num(breakdown.book.percent)}%`);
      if (breakdown.pattern.total) parts.push(`🎯 ${num(breakdown.pattern.percent)}%`);
      parts.push(`${num(progress.done)}/${num(progress.total)}`);
      subHint.textContent = parts.join(' · ');

      row.append(labelLine, barTrack, subHint);
      chartRows.appendChild(row);
    });

    graphCard.append(h3Graph, graphNote, chartRows);
    topGrid.append(overallCard, graphCard);
    root.appendChild(topGrid);

    // Subject Detail Cards (Responsive Mobile-First Accordion)
    const detailSection = document.createElement('section');
    detailSection.className = 'prog-details-section';
    const h3Det = document.createElement('h3');
    h3Det.textContent = bi('অধ্যায় ও প্রশ্নের ধরন ভিত্তিক বিস্তারিত', 'Chapter & Pattern Breakdown');
    detailSection.appendChild(h3Det);

    sorted.forEach(({ subject, progress, breakdown }) => {
      const open = expandAllForPrint || openSubjectId === subject.id;
      const sCard = document.createElement('article');
      sCard.className = 'prog-subject-card';

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'prog-subject-btn';
      btn.onclick = () => {
        openSubjectId = openSubjectId === subject.id ? null : subject.id;
        render();
      };

      const left = document.createElement('div');
      left.className = 'prog-subject-left';
      const arrow = document.createElement('span');
      arrow.textContent = open ? '▾' : '▸';
      const sTitle = document.createElement('div');
      const strong = document.createElement('strong');
      strong.textContent = labelBuiltIn(subject.name);
      const small = document.createElement('small');
      small.className = 'muted';
      small.textContent = [
        breakdown.book.total ? `📖 ${bi('বই', 'Book')} ${num(breakdown.book.done)}/${num(breakdown.book.total)}` : '',
        breakdown.pattern.total ? `🎯 ${bi('ধরন', 'Pattern')} ${num(breakdown.pattern.done)}/${num(breakdown.pattern.total)}` : ''
      ].filter(Boolean).join(' · ') || bi('কোনো আইটেম নেই', 'No items yet');
      sTitle.append(strong, small);
      left.append(arrow, sTitle);

      const right = document.createElement('div');
      right.className = 'prog-subject-right';
      const frac = document.createElement('span');
      frac.className = `status-${tone(progress.percent)}`;
      frac.textContent = `${num(progress.done)}/${num(progress.total)}`;
      right.append(frac, miniRing(progress.percent, 40));

      btn.append(left, right);
      sCard.appendChild(btn);

      if (open) {
        const body = document.createElement('div');
        body.className = 'prog-subject-body';
        const topics = subject.topics || [];
        if (!topics.length) {
          const p = document.createElement('p');
          p.className = 'muted';
          p.textContent = bi('এই বিষয়ে এখনও কোনো অধ্যায় বা প্রশ্নের ধরন যোগ করা হয়নি।', 'No chapters or patterns have been added to this subject yet.');
          body.appendChild(p);
        } else {
          const renderGroup = (groupTitle, items) => {
            if (!items.length) return;
            const gh = document.createElement('div');
            gh.className = 'prog-group-head';
            gh.textContent = groupTitle;
            body.appendChild(gh);
            items.forEach(t => {
              const tp = topicProgress(t);
              const tPct = tp.total ? Math.round((tp.done / tp.total) * 100) : 0;
              const tWrap = document.createElement('div');
              tWrap.className = 'prog-topic-block';

              const tRow = document.createElement('div');
              tRow.className = 'prog-topic-row';
              const tName = document.createElement('span');
              tName.className = 'prog-topic-name';
              tName.textContent = `${t.done ? '✓ ' : '• '}${t.name}`;
              const tStat = document.createElement('strong');
              tStat.className = `status-${tone(tPct)}`;
              tStat.textContent = `${num(tp.done)}/${num(tp.total)} (${num(tPct)}%)`;
              tRow.append(tName, miniRing(tPct, 32), tStat);

              tWrap.appendChild(tRow);
              renderSubRows(t.subtopics, 1).forEach(r => tWrap.appendChild(r));
              body.appendChild(tWrap);
            });
          };
          renderGroup(bi('📖 বইয়ের পাঠ ও অধ্যায়', '📖 Book Chapters & Lessons'), topics.filter(t => (t.track || 'book') !== 'pattern'));
          renderGroup(bi('🎯 প্রশ্নের ধরন (Grammar / Pattern)', '🎯 Question Patterns'), topics.filter(t => t.track === 'pattern'));
        }
        sCard.appendChild(body);
      }

      detailSection.appendChild(sCard);
    });

    root.appendChild(detailSection);
    container.appendChild(root);
  }

  render();
}
