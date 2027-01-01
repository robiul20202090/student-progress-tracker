/**
 * Book-First Dual-Track Interactive Checklist Screen (Stage 2)
 * Features:
 * - Track 1: Book Chapters/Lessons auto-seeded recursively from CurriculumDB (1-4+ levels)
 * - Track 2: Question-Pattern Packs (Bangla/English/Arabic 2nd Paper Grammar + CQ/MCQ templates)
 * - Unlimited nesting, practice boxes (+ / - last undone), move up/down, copy, delete, IME-safe inline edits
 * - Synced seamlessly with Syllabus Progress & Weekly Report (✓ সম্পন্ন)
 */
import { CHECKLIST_SUBJECTS } from './constants.js?v=stage1-1';
import { bi, labelBuiltIn, num } from './i18n.js?v=stage2-3';
import {
  checklistProgress,
  nodeProgress,
  subjectProgress,
  subjectTrackBreakdown,
  tone,
  topicProgress
} from './logic.js?v=stage2-3';
import { countData, makeId } from './model.js?v=stage2-4';
import {
  mergeSubjectFromCurriculum,
  suggestStudentSubjects
} from './checklist-sync.js?v=stage2-4';
import {
  CurriculumDB,
  CURRICULA_ROWS,
  getDefaultSubjectsForStudent,
  getGroupOptionsForClass,
  normalizeCurriculum,
  normalizeGroup,
  normalizeText,
  parseClassNo
} from '../../js/curriculum-db.js';
import { openGuideModal } from '../../js/app-guide.js?v=v1.4.2-phase2';
import { applyImeHints } from '../../js/motion-utils.js?v=v1.4.2-phase2';

const clone = v => JSON.parse(JSON.stringify(v));

function freshBox(b) {
  return { ...b, id: makeId('box') };
}
function cloneStepTree(n) {
  return {
    ...n,
    id: makeId('step'),
    boxes: (n.boxes || []).map(freshBox),
    children: (n.children || []).map(cloneStepTree)
  };
}
function cloneTopicTree(t) {
  return {
    ...t,
    id: makeId('topic'),
    boxes: (t.boxes || []).map(freshBox),
    subtopics: (t.subtopics || []).map(cloneStepTree),
    tasks: Array.isArray(t.tasks) ? t.tasks.map(k => ({ ...k, id: makeId('task') })) : []
  };
}

function updateNestedNodes(nodes, targetId, updater) {
  return (nodes || []).map(n => (
    n.id === targetId
      ? updater(n)
      : { ...n, children: updateNestedNodes(n.children || [], targetId, updater) }
  ));
}

function removeNestedNode(nodes, targetId) {
  return (nodes || [])
    .filter(n => n.id !== targetId)
    .map(n => ({ ...n, children: removeNestedNode(n.children || [], targetId) }));
}

function copyNestedNode(nodes, targetId) {
  return (nodes || []).flatMap(n => (
    n.id === targetId
      ? [n, { ...cloneStepTree(n), name: `${n.name} (${bi('কপি', 'Copy')})` }]
      : [{ ...n, children: copyNestedNode(n.children || [], targetId) }]
  ));
}

function moveSibling(list, index, delta) {
  const next = index + delta;
  if (index < 0 || next < 0 || next >= list.length) return list;
  const arr = [...list];
  [arr[index], arr[next]] = [arr[next], arr[index]];
  return arr;
}

function moveNestedNode(nodes, targetId, delta) {
  const idx = (nodes || []).findIndex(n => n.id === targetId);
  if (idx >= 0) return moveSibling(nodes, idx, delta);
  return (nodes || []).map(n => ({ ...n, children: moveNestedNode(n.children || [], targetId, delta) }));
}

// Per Master Handoff: removes last UNDONE box first, else last box.
function removeLastUndoneBox(boxes) {
  const list = boxes || [];
  const undoneIdx = [...list].reverse().findIndex(b => !b.done);
  const rmIndex = undoneIdx >= 0 ? list.length - 1 - undoneIdx : list.length - 1;
  return rmIndex >= 0 ? list.filter((_, i) => i !== rmIndex) : list;
}

function countSubItems(node) {
  let steps = 0;
  let boxes = (node.boxes || []).length;
  const kids = node.children || node.subtopics || [];
  kids.forEach(k => {
    const c = countSubItems(k);
    steps += 1 + c.steps;
    boxes += c.boxes;
  });
  return { steps, boxes };
}

export function createChecklistPanel({ store, identity, container }) {
  CurriculumDB.init().catch(() => {});
  const studentCurriculum = normalizeCurriculum(identity.curriculum || 'madrasa');
  const studentClassNo = parseClassNo(identity.grade || 1);
  const studentGroup = identity.group || '';

  let trackFilter = 'all'; // 'all' | 'book' | 'pattern'
  let diffFilter = 'all'; // 'all' | 'easy' | 'medium' | 'hard'
  let expandedState = {}; // key -> boolean (default true for subjects, false for deep lessons if large)
  let printingAll = false;
  let inlineEditor = null; // { action, subjectId, topicId, nodeId, value, track?, category? }
  let showAutoWizard = false;
  let moreSubjectToolsId = null;

  const DIFF_ORDER = [null, 'easy', 'medium', 'hard'];
  const nextDiff = cur => DIFF_ORDER[(DIFF_ORDER.indexOf(cur || null) + 1) % DIFF_ORDER.length];
  const diffLabel = diff => diff === 'easy'
    ? bi('🟢 সহজ', '🟢 Easy')
    : diff === 'medium'
      ? bi('🟡 মধ্যম', '🟡 Medium')
      : diff === 'hard'
        ? bi('🔴 কঠিন', '🔴 Hard')
        : bi('🏷️ মান', '🏷️ Level');
  const hasDiffMatch = (item, target) => target === 'all'
    || item?.difficulty === target
    || (item?.subtopics || item?.children || []).some(ch => hasDiffMatch(ch, target));

  const isOpen = (key, defaultOpen = true) => printingAll || (expandedState[key] !== undefined ? expandedState[key] : defaultOpen);
  const toggleOpen = (key, defaultOpen = true) => {
    expandedState[key] = !isOpen(key, defaultOpen);
    render();
  };

  function patchChecklist(fn) {
    store.update(draft => {
      if (!Array.isArray(draft.checklist)) draft.checklist = [];
      fn(draft);
    }, { silent: true });
  }

  function buildImeiSafeInput({ value, placeholder, onSubmit, onCancel }) {
    const wrap = document.createElement('div');
    wrap.className = 'chk-inline-editor no-print';
    const inp = document.createElement('input');
    inp.type = 'text';
    inp.className = 'spt-input';
    inp.value = value || '';
    inp.placeholder = placeholder || bi('নাম লিখুন…', 'Enter name…');
    applyImeHints(inp);
    let composing = false;
    inp.addEventListener('compositionstart', () => { composing = true; });
    inp.addEventListener('compositionend', () => { composing = false; });
    inp.addEventListener('keydown', e => {
      if (composing) return;
      if (e.key === 'Enter') { e.preventDefault(); onSubmit(inp.value); }
      else if (e.key === 'Escape') { e.preventDefault(); onCancel(); }
    });

    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 'btn primary';
    saveBtn.textContent = bi('সংরক্ষণ', 'Save');
    saveBtn.onclick = () => onSubmit(inp.value);

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'btn';
    cancelBtn.textContent = bi('বাতিল', 'Cancel');
    cancelBtn.onclick = onCancel;

    wrap.append(inp, saveBtn, cancelBtn);
    setTimeout(() => inp.focus(), 10);
    return wrap;
  }

  function renderBoxesRow(boxes, onToggle, onAdd, onRemove) {
    const wrap = document.createElement('div');
    wrap.className = 'chk-boxes-bar';

    const list = document.createElement('div');
    list.className = 'chk-box-chips';
    (boxes || []).forEach((b, i) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `chk-box-btn ${b.done ? 'done' : ''}`;
      btn.textContent = b.done ? '✓' : num(i + 1);
      btn.title = b.label ? `${b.label} (${b.done ? bi('সম্পন্ন', 'Done') : bi('বাকি', 'Pending')})` : bi(`অনুশীলন বক্স ${num(i + 1)}`, `Practice box ${num(i + 1)}`);
      btn.onclick = () => onToggle(b.id);
      list.appendChild(btn);
    });

    const controls = document.createElement('div');
    controls.className = 'chk-box-ctrl no-print';
    const addB = document.createElement('button');
    addB.type = 'button';
    addB.className = 'chk-mini-btn';
    addB.textContent = bi('＋ বক্স', '＋ Box');
    addB.onclick = onAdd;

    const rmB = document.createElement('button');
    rmB.type = 'button';
    rmB.className = 'chk-mini-btn';
    rmB.textContent = bi('− বক্স', '− Box');
    rmB.disabled = !(boxes || []).length;
    rmB.title = bi('আগে খালি বক্স, পরে সম্পন্ন বক্স সরাবে', 'Removes empty boxes first, then done boxes');
    rmB.onclick = onRemove;

    controls.append(addB, rmB);
    wrap.append(list, controls);
    return wrap;
  }

  function renderSubNode(subject, topic, node, depth) {
    const p = nodeProgress(node);
    const pct = p.total ? Math.round((p.done / p.total) * 100) : 0;
    const nodeKey = `node:${node.id}`;
    const open = isOpen(nodeKey, depth <= 1);
    const card = document.createElement('div');
    card.className = 'chk-node';
    card.style.setProperty('--depth', String(Math.min(depth, 6)));

    const head = document.createElement('div');
    head.className = 'chk-node-line';

    const checkBtn = document.createElement('button');
    checkBtn.type = 'button';
    checkBtn.className = `chk-check ${node.done ? 'done' : ''}`;
    checkBtn.textContent = node.done ? '✓' : '';
    checkBtn.setAttribute('aria-label', `${node.name} সম্পন্ন`);
    checkBtn.onclick = () => {
      patchChecklist(d => {
        const s = d.checklist.find(x => x.id === subject.id);
        const t = s?.topics.find(x => x.id === topic.id);
        if (t) t.subtopics = updateNestedNodes(t.subtopics, node.id, n => ({ ...n, done: !n.done }));
      });
      render();
    };

    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = 'chk-collapse-btn';
    toggleBtn.textContent = open ? '▾' : '▸';
    toggleBtn.onclick = () => toggleOpen(nodeKey, depth <= 1);

    const nameEl = document.createElement('strong');
    nameEl.className = `chk-node-title ${node.done ? 'done-text' : ''}`;
    nameEl.textContent = node.name;

    const diffBtn = document.createElement('button');
    diffBtn.type = 'button';
    diffBtn.className = `chk-diff-pill ${node.difficulty || 'none'}`;
    diffBtn.textContent = diffLabel(node.difficulty);
    diffBtn.title = bi('ক্লিক করে সহজ / মধ্যম / কঠিন ট্যাগ দিন', 'Click to cycle Easy / Medium / Hard tag');
    diffBtn.onclick = e => {
      e.stopPropagation();
      patchChecklist(d => {
        const s = d.checklist.find(x => x.id === subject.id);
        const t = s?.topics.find(x => x.id === topic.id);
        if (t) t.subtopics = updateNestedNodes(t.subtopics, node.id, n => ({ ...n, difficulty: nextDiff(n.difficulty) }));
      });
      render();
    };

    const strip = document.createElement('span');
    strip.className = `chk-strip tone-${tone(pct)}`;
    const fill = document.createElement('i');
    fill.style.width = `${pct}%`;
    strip.appendChild(fill);

    const cnt = document.createElement('span');
    cnt.className = `chk-count status-${tone(pct)}`;
    cnt.textContent = `${num(p.done)}/${num(p.total)}`;

    head.append(checkBtn, toggleBtn, nameEl, diffBtn, strip, cnt);
    card.appendChild(head);

    if (open) {
      const actions = document.createElement('div');
      actions.className = 'chk-actions no-print';
      const mkBtn = (txt, fn, disabled = false, danger = false) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `chk-mini-btn ${danger ? 'danger' : ''}`;
        b.textContent = txt;
        b.disabled = disabled;
        b.onclick = fn;
        return b;
      };
      actions.append(
        mkBtn('✏️', () => { inlineEditor = { action: 'edit-node', subjectId: subject.id, topicId: topic.id, nodeId: node.id, value: node.name }; render(); }),
        mkBtn(bi('＋ ধাপ', '＋ Step'), () => { inlineEditor = { action: 'add-node', subjectId: subject.id, topicId: topic.id, nodeId: node.id, value: '' }; render(); }, depth >= 8),
        mkBtn('↑', () => { patchChecklist(d => { const t = d.checklist.find(x => x.id === subject.id)?.topics.find(x => x.id === topic.id); if (t) t.subtopics = moveNestedNode(t.subtopics, node.id, -1); }); render(); }),
        mkBtn('↓', () => { patchChecklist(d => { const t = d.checklist.find(x => x.id === subject.id)?.topics.find(x => x.id === topic.id); if (t) t.subtopics = moveNestedNode(t.subtopics, node.id, 1); }); render(); }),
        mkBtn(bi('কপি', 'Copy'), () => { patchChecklist(d => { const t = d.checklist.find(x => x.id === subject.id)?.topics.find(x => x.id === topic.id); if (t) t.subtopics = copyNestedNode(t.subtopics, node.id); }); render(); }),
        mkBtn('🗑️', () => {
          const c = countSubItems(node);
          const msg = c.steps ? bi(`"${node.name}" এবং এর নিচের ${num(c.steps)}টি উপধাপ ও ${num(c.boxes)}টি বক্স মুছবেন?`, `Delete "${node.name}" and its ${num(c.steps)} sub-steps and ${num(c.boxes)} boxes?`) : bi(`"${node.name}" মুছবেন?`, `Delete "${node.name}"?`);
          if (!confirm(msg)) return;
          patchChecklist(d => { const t = d.checklist.find(x => x.id === subject.id)?.topics.find(x => x.id === topic.id); if (t) t.subtopics = removeNestedNode(t.subtopics, node.id); });
          render();
        }, false, true)
      );
      card.appendChild(actions);

      card.appendChild(renderBoxesRow(
        node.boxes,
        boxId => {
          patchChecklist(d => {
            const t = d.checklist.find(x => x.id === subject.id)?.topics.find(x => x.id === topic.id);
            if (t) t.subtopics = updateNestedNodes(t.subtopics, node.id, n => ({
              ...n, boxes: (n.boxes || []).map(b => b.id === boxId ? { ...b, done: !b.done } : b)
            }));
          });
          render();
        },
        () => {
          patchChecklist(d => {
            const t = d.checklist.find(x => x.id === subject.id)?.topics.find(x => x.id === topic.id);
            if (t) t.subtopics = updateNestedNodes(t.subtopics, node.id, n => ({
              ...n, boxes: [...(n.boxes || []), { id: makeId('box'), done: false }]
            }));
          });
          render();
        },
        () => {
          patchChecklist(d => {
            const t = d.checklist.find(x => x.id === subject.id)?.topics.find(x => x.id === topic.id);
            if (t) t.subtopics = updateNestedNodes(t.subtopics, node.id, n => ({
              ...n, boxes: removeLastUndoneBox(n.boxes)
            }));
          });
          render();
        }
      ));

      if (inlineEditor && inlineEditor.subjectId === subject.id && inlineEditor.topicId === topic.id && inlineEditor.nodeId === node.id) {
        card.appendChild(buildImeiSafeInput({
          value: inlineEditor.value,
          placeholder: inlineEditor.action === 'edit-node' ? bi('ধাপের নাম…', 'Step name…') : bi('নতুন উপধাপের নাম…', 'New sub-step name…'),
          onSubmit: text => {
            const clean = text.trim();
            if (!clean) return;
            const act = inlineEditor.action;
            inlineEditor = null;
            patchChecklist(d => {
              const t = d.checklist.find(x => x.id === subject.id)?.topics.find(x => x.id === topic.id);
              if (!t) return;
              if (act === 'edit-node') t.subtopics = updateNestedNodes(t.subtopics, node.id, n => ({ ...n, name: clean }));
              else t.subtopics = updateNestedNodes(t.subtopics, node.id, n => ({
                ...n,
                children: [...(n.children || []), { id: makeId('step'), name: clean, done: false, boxes: [], children: [] }]
              }));
            });
            render();
          },
          onCancel: () => { inlineEditor = null; render(); }
        }));
      }

      if ((node.children || []).length) {
        const kidsBox = document.createElement('div');
        kidsBox.className = 'chk-children';
        node.children.forEach(ch => kidsBox.appendChild(renderSubNode(subject, topic, ch, depth + 1)));
        card.appendChild(kidsBox);
      }
    }

    return card;
  }

  function renderTopic(subject, topic, topicIdx) {
    const p = topicProgress(topic);
    const pct = p.total ? Math.round((p.done / p.total) * 100) : 0;
    const topicKey = `topic:${topic.id}`;
    const open = isOpen(topicKey, true);
    const isPattern = topic.track === 'pattern';

    const card = document.createElement('div');
    card.className = `chk-topic ${isPattern ? 'track-pattern' : 'track-book'}`;

    const head = document.createElement('div');
    head.className = 'chk-node-line';

    const checkBtn = document.createElement('button');
    checkBtn.type = 'button';
    checkBtn.className = `chk-check ${topic.done ? 'done' : ''}`;
    checkBtn.textContent = topic.done ? '✓' : '';
    checkBtn.onclick = () => {
      patchChecklist(d => {
        const t = d.checklist.find(x => x.id === subject.id)?.topics.find(x => x.id === topic.id);
        if (t) t.done = !t.done;
      });
      render();
    };

    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = 'chk-collapse-btn';
    toggleBtn.textContent = open ? '▾' : '▸';
    toggleBtn.onclick = () => toggleOpen(topicKey, true);

    const badge = document.createElement('span');
    badge.className = `chk-track-pill ${isPattern ? 'pattern' : 'book'}`;
    badge.textContent = isPattern ? `🎯 ${topic.category || bi('প্রশ্ন ধরন', 'Pattern')}` : bi('📖 বই', '📖 Book');

    const nameEl = document.createElement('strong');
    nameEl.className = `chk-node-title ${topic.done ? 'done-text' : ''}`;
    nameEl.textContent = topic.name;

    const diffBtn = document.createElement('button');
    diffBtn.type = 'button';
    diffBtn.className = `chk-diff-pill ${topic.difficulty || 'none'}`;
    diffBtn.textContent = diffLabel(topic.difficulty);
    diffBtn.title = bi('ক্লিক করে সহজ / মধ্যম / কঠিন ট্যাগ দিন', 'Click to cycle Easy / Medium / Hard tag');
    diffBtn.onclick = e => {
      e.stopPropagation();
      patchChecklist(d => {
        const t = d.checklist.find(x => x.id === subject.id)?.topics.find(x => x.id === topic.id);
        if (t) t.difficulty = nextDiff(t.difficulty);
      });
      render();
    };

    const strip = document.createElement('span');
    strip.className = `chk-strip tone-${tone(pct)}`;
    const fill = document.createElement('i');
    fill.style.width = `${pct}%`;
    strip.appendChild(fill);

    const cnt = document.createElement('span');
    cnt.className = `chk-count status-${tone(pct)}`;
    cnt.textContent = `${num(p.done)}/${num(p.total)}`;

    head.append(checkBtn, toggleBtn, badge, nameEl, diffBtn, strip, cnt);
    card.appendChild(head);

    if (open) {
      const actions = document.createElement('div');
      actions.className = 'chk-actions no-print';
      const mkBtn = (txt, fn, disabled = false, danger = false) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `chk-mini-btn ${danger ? 'danger' : ''}`;
        b.textContent = txt;
        b.disabled = disabled;
        b.onclick = fn;
        return b;
      };
      actions.append(
        mkBtn('✏️', () => { inlineEditor = { action: 'edit-topic', subjectId: subject.id, topicId: topic.id, nodeId: null, value: topic.name }; render(); }),
        mkBtn(bi('＋ ধাপ', '＋ Step'), () => { inlineEditor = { action: 'add-node', subjectId: subject.id, topicId: topic.id, nodeId: `topic:${topic.id}`, value: '' }; render(); }),
        mkBtn('↑', () => { patchChecklist(d => { const s = d.checklist.find(x => x.id === subject.id); if (s) s.topics = moveSibling(s.topics, topicIdx, -1); }); render(); }, topicIdx === 0),
        mkBtn('↓', () => { patchChecklist(d => { const s = d.checklist.find(x => x.id === subject.id); if (s) s.topics = moveSibling(s.topics, topicIdx, 1); }); render(); }, topicIdx >= subject.topics.length - 1),
        mkBtn(bi('কপি', 'Copy'), () => { patchChecklist(d => { const s = d.checklist.find(x => x.id === subject.id); if (s) s.topics.splice(topicIdx + 1, 0, { ...cloneTopicTree(topic), name: `${topic.name} (${bi('কপি', 'Copy')})` }); }); render(); }),
        mkBtn('🗑️', () => {
          const c = countSubItems(topic);
          const msg = c.steps ? bi(`"${topic.name}"-এর সাথে ${num(c.steps)}টি উপধাপ ও ${num(c.boxes)}টি বক্স মুছে যাবে। নিশ্চিত?`, `Delete "${topic.name}" with ${num(c.steps)} sub-steps and ${num(c.boxes)} boxes?`) : bi(`"${topic.name}" মুছবেন?`, `Delete "${topic.name}"?`);
          if (!confirm(msg)) return;
          patchChecklist(d => { const s = d.checklist.find(x => x.id === subject.id); if (s) s.topics = s.topics.filter(x => x.id !== topic.id); });
          render();
        }, false, true)
      );
      card.appendChild(actions);

      card.appendChild(renderBoxesRow(
        topic.boxes,
        boxId => {
          patchChecklist(d => {
            const t = d.checklist.find(x => x.id === subject.id)?.topics.find(x => x.id === topic.id);
            if (t) t.boxes = (t.boxes || []).map(b => b.id === boxId ? { ...b, done: !b.done } : b);
          });
          render();
        },
        () => {
          patchChecklist(d => {
            const t = d.checklist.find(x => x.id === subject.id)?.topics.find(x => x.id === topic.id);
            if (t) t.boxes = [...(t.boxes || []), { id: makeId('box'), done: false }];
          });
          render();
        },
        () => {
          patchChecklist(d => {
            const t = d.checklist.find(x => x.id === subject.id)?.topics.find(x => x.id === topic.id);
            if (t) t.boxes = removeLastUndoneBox(t.boxes);
          });
          render();
        }
      ));

      if (inlineEditor && inlineEditor.subjectId === subject.id && inlineEditor.topicId === topic.id && (!inlineEditor.nodeId || inlineEditor.nodeId === `topic:${topic.id}`)) {
        card.appendChild(buildImeiSafeInput({
          value: inlineEditor.value,
          placeholder: inlineEditor.action === 'edit-topic' ? bi('অধ্যায় / প্রশ্নের ধরনের নাম…', 'Chapter / Pattern name…') : bi('নতুন উপধাপের নাম…', 'New sub-step name…'),
          onSubmit: text => {
            const clean = text.trim();
            if (!clean) return;
            const act = inlineEditor.action;
            inlineEditor = null;
            patchChecklist(d => {
              const t = d.checklist.find(x => x.id === subject.id)?.topics.find(x => x.id === topic.id);
              if (!t) return;
              if (act === 'edit-topic') t.name = clean;
              else t.subtopics.push({ id: makeId('step'), name: clean, done: false, boxes: [], children: [] });
            });
            render();
          },
          onCancel: () => { inlineEditor = null; render(); }
        }));
      }

      if ((topic.subtopics || []).length) {
        const subBox = document.createElement('div');
        subBox.className = 'chk-children';
        topic.subtopics.forEach(n => subBox.appendChild(renderSubNode(subject, topic, n, 1)));
        card.appendChild(subBox);
      }
    }

    return card;
  }

  async function openAutoLoadWizard(hostEl) {
    hostEl.innerHTML = `<div class="chk-wizard"><p class="muted">${bi('পাঠ্যবই ও প্রশ্নের ধরন লোড হচ্ছে…', 'Loading textbook & question pattern packs…')}</p></div>`;
    let selCur = studentCurriculum;
    let selCls = studentClassNo;
    let selGrp = studentGroup ? normalizeGroup(studentGroup) : '';
    let incBook = true;
    let incPattern = true;
    const suggestions = await suggestStudentSubjects({
      data: store.data,
      routines: store.routines,
      curriculum: selCur,
      classNo: selCls,
      group: selCls >= 9 ? selGrp : ''
    });
    const selectedSet = new Set(suggestions.map(s => s.name));
    let lastContextKey = `${selCur}:${selCls}:${selCls >= 9 ? selGrp : ''}`;

    const paintWizard = async () => {
      hostEl.innerHTML = '';
      const box = document.createElement('div');
      box.className = 'chk-wizard';

      const curContextKey = `${selCur}:${selCls}:${selCls >= 9 ? selGrp : ''}`;
      const curSuggestions = await suggestStudentSubjects({
        data: store.data,
        routines: store.routines,
        curriculum: selCur,
        classNo: selCls,
        group: selCls >= 9 ? selGrp : ''
      });
      if (curContextKey !== lastContextKey) {
        selectedSet.clear();
        curSuggestions.forEach(s => selectedSet.add(s.name));
        lastContextKey = curContextKey;
      }

      const head = document.createElement('div');
      head.className = 'chk-wizard-head';
      head.style.display = 'flex';
      head.style.justifyContent = 'space-between';
      head.style.alignItems = 'flex-start';
      head.style.gap = '10px';
      head.innerHTML = bi(
        '<div><strong>📚 বই ও প্রশ্নের ধরন থেকে স্বয়ংক্রিয় সিলেবাস তৈরি</strong><small class="muted">পুরোনো কোনো টিক-চিহ্ন মুছবে না — শুধু নতুন অধ্যায় ও প্রশ্নের ধরন নিরাপদে যোগ হবে।</small></div>',
        '<div><strong>📚 Auto-Build Syllabus from Books & Patterns</strong><small class="muted">Your existing ticks remain safe — only missing chapters and patterns are merged in.</small></div>'
      );
      const wizGuideBtn = document.createElement('button');
      wizGuideBtn.type = 'button';
      wizGuideBtn.className = 'spt-inline-help-btn';
      wizGuideBtn.textContent = bi('❓ গাইড', '❓ Guide');
      wizGuideBtn.onclick = () => openGuideModal({ context: 'workspace', initialCat: 'workspace' });
      head.appendChild(wizGuideBtn);

      const controls = document.createElement('div');
      controls.className = 'chk-wizard-grid';

      const curLbl = document.createElement('label');
      curLbl.textContent = bi('পাঠ্যক্রম', 'Curriculum');
      const curSel = document.createElement('select');
      curSel.className = 'spt-input';
      CURRICULA_ROWS.forEach(c => {
        const o = document.createElement('option');
        o.value = c.id; o.textContent = bi(c.nameBn, c.nameEn || c.nameBn); o.selected = c.id === selCur;
        curSel.appendChild(o);
      });
      curSel.onchange = () => { selCur = curSel.value; paintWizard(); };
      curLbl.appendChild(curSel);

      const clsLbl = document.createElement('label');
      clsLbl.textContent = bi('শ্রেণি (১–১০)', 'Class (1–10)');
      const clsSel = document.createElement('select');
      clsSel.className = 'spt-input';
      for (let i = 1; i <= 10; i++) {
        const o = document.createElement('option');
        o.value = String(i); o.textContent = `${bi('শ্রেণি', 'Class')} ${num(i)}`; o.selected = i === selCls;
        clsSel.appendChild(o);
      }
      clsSel.onchange = () => { selCls = Number(clsSel.value); paintWizard(); };
      clsLbl.appendChild(clsSel);

      controls.append(curLbl, clsLbl);

      const groupOptions = getGroupOptionsForClass(selCur, selCls);
      if (groupOptions.length) {
        if (!groupOptions.some(g => g.id === selGrp)) selGrp = groupOptions[0].id;
        const grpLbl = document.createElement('label');
        grpLbl.textContent = bi('বিভাগ / গ্রুপ (৯ম–১০ম)', 'Stream / Group (9–10)');
        const grpSel = document.createElement('select');
        grpSel.className = 'spt-input';
        groupOptions.forEach(g => {
          const o = document.createElement('option');
          o.value = g.id;
          o.textContent = bi(g.nameBn, g.nameEn);
          o.selected = g.id === selGrp;
          grpSel.appendChild(o);
        });
        grpSel.onchange = () => { selGrp = grpSel.value; paintWizard(); };
        grpLbl.appendChild(grpSel);
        controls.appendChild(grpLbl);
      }

      const trackBox = document.createElement('div');
      trackBox.className = 'chk-wizard-tracks';
      const mkCheck = (label, checked, onChange) => {
        const l = document.createElement('label');
        l.className = 'chk-pill-toggle';
        const c = document.createElement('input');
        c.type = 'checkbox'; c.checked = checked;
        c.onchange = () => onChange(c.checked);
        l.append(c, document.createTextNode(' ' + label));
        return l;
      };
      trackBox.append(
        mkCheck(bi('📖 অফিশিয়াল বইয়ের পাঠ (Chapters)', '📖 Official Textbook Chapters'), incBook, v => { incBook = v; }),
        mkCheck(bi('🎯 প্রশ্নের ধরন (2nd Paper Grammar / CQ-MCQ)', '🎯 Question Patterns (Grammar / CQ-MCQ)'), incPattern, v => { incPattern = v; })
      );

      const subjWrap = document.createElement('div');
      subjWrap.className = 'chk-wizard-subjs';
      curSuggestions.forEach(s => {
        const pill = document.createElement('button');
        pill.type = 'button';
        const active = selectedSet.has(s.name);
        pill.className = `chk-subj-pick ${active ? 'active' : ''}`;
        pill.textContent = `${active ? '✓ ' : ''}${labelBuiltIn(s.name)}`;
        pill.onclick = () => {
          if (selectedSet.has(s.name)) selectedSet.delete(s.name);
          else selectedSet.add(s.name);
          pill.className = `chk-subj-pick ${selectedSet.has(s.name) ? 'active' : ''}`;
          pill.textContent = `${selectedSet.has(s.name) ? '✓ ' : ''}${labelBuiltIn(s.name)}`;
        };
        subjWrap.appendChild(pill);
      });

      const foot = document.createElement('div');
      foot.className = 'chk-wizard-foot';
      const cancelB = document.createElement('button');
      cancelB.type = 'button'; cancelB.className = 'btn'; cancelB.textContent = bi('বন্ধ করুন', 'Close');
      cancelB.onclick = () => { showAutoWizard = false; render(); };

      const applyB = document.createElement('button');
      applyB.type = 'button'; applyB.className = 'btn primary'; applyB.textContent = bi('✨ নির্বাচিত বিষয়গুলোতে লোড করুন', '✨ Load Selected Subjects');
      applyB.onclick = async () => {
        if (!selectedSet.size) return alert(bi('অন্তত একটি বিষয় নির্বাচন করুন।', 'Select at least one subject.'));
        if (!incBook && !incPattern) return alert(bi('বইয়ের পাঠ অথবা প্রশ্নের ধরন—কমপক্ষে একটি চালু রাখুন।', 'Keep at least one track (Books or Patterns) enabled.'));
        applyB.disabled = true;
        applyB.textContent = bi('লোড হচ্ছে…', 'Loading…');
        const draftCopy = clone(store.data);
        if (!Array.isArray(draftCopy.checklist)) draftCopy.checklist = [];
        for (const subjName of selectedSet) {
          await mergeSubjectFromCurriculum({
            draft: draftCopy,
            curriculum: selCur,
            classNo: selCls,
            group: selCls >= 9 ? selGrp : '',
            subjectName: subjName,
            includeBook: incBook,
            includePattern: incPattern
          });
        }
        store.update(d => { d.checklist = draftCopy.checklist; }, { silent: true });
        store.flush();
        showAutoWizard = false;
        render();
      };

      foot.append(cancelB, applyB);
      box.append(head, controls, trackBox, subjWrap, foot);
      hostEl.appendChild(box);
    };

    await paintWizard();
  }

  function render() {
    container.innerHTML = '';
    const subjects = store.data?.checklist || [];
    const overall = checklistProgress(subjects);
    const counts = countData(store.data || { checklist: [] });

    const root = document.createElement('div');
    root.className = 'chk-root';

    // Summary & Filter Toolbar
    const headerCard = document.createElement('section');
    headerCard.className = 'chk-header-card';

    const ring = document.createElement('div');
    ring.className = `ring tone-${tone(overall.percent)}`;
    ring.style.setProperty('--p', `${Math.max(0, Math.min(100, overall.percent))}%`);
    ring.style.setProperty('--size', '82px');
    ring.innerHTML = `<div class="ring-hole"><strong>${num(overall.percent)}%</strong></div>`;

    const summaryText = document.createElement('div');
    summaryText.className = 'chk-summary-info';
    summaryText.innerHTML = `<strong>${bi('সামগ্রিক চেকলিস্ট', 'Overall Checklist')}: ${num(overall.done)}/${num(overall.total)}</strong>` +
      `<span class="muted">${bi('বিষয়', 'Subjects')} ${num(counts.subjects)} · ${bi('ধাপ', 'Steps')} ${num(counts.steps)} · ${bi('অনুশীলন বক্স', 'Practice Boxes')} ${num(counts.boxes)}</span>`;

    const topBtns = document.createElement('div');
    topBtns.className = 'chk-top-actions no-print';

    const autoBtn = document.createElement('button');
    autoBtn.type = 'button';
    autoBtn.className = 'btn primary';
    autoBtn.textContent = bi('✨ বই ও প্রশ্নের ধরন থেকে লোড', '✨ Auto-Load Books & Patterns');
    autoBtn.onclick = () => { showAutoWizard = !showAutoWizard; render(); };

    const printBtn = document.createElement('button');
    printBtn.type = 'button';
    printBtn.className = 'btn';
    printBtn.textContent = bi('🖨️ চেকলিস্ট প্রিন্ট', '🖨️ Print Checklist');
    printBtn.onclick = () => {
      printingAll = true;
      render();
      setTimeout(() => {
        window.print();
        printingAll = false;
        render();
      }, 60);
    };
    topBtns.append(autoBtn, printBtn);
    headerCard.append(ring, summaryText, topBtns);
    root.appendChild(headerCard);

    if (showAutoWizard) {
      const wizHost = document.createElement('div');
      root.appendChild(wizHost);
      openAutoLoadWizard(wizHost);
    }

    // Track Filter + Teacher Difficulty Tag Filter + Add Subject Bar
    const controlRow = document.createElement('div');
    controlRow.className = 'chk-control-bar no-print';

    const filtersWrap = document.createElement('div');
    filtersWrap.className = 'chk-filters-wrap';

    const filterPills = document.createElement('div');
    filterPills.className = 'chk-filter-pills';
    [
      ['all', bi('সব ট্র্যাক', 'All Tracks')],
      ['book', bi('📖 বইয়ের পাঠ', '📖 Book Chapters')],
      ['pattern', bi('🎯 প্রশ্নের ধরন', '🎯 Question Patterns')]
    ].forEach(([id, label]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `tab ${trackFilter === id ? 'on' : ''}`;
      b.textContent = label;
      b.onclick = () => { trackFilter = id; render(); };
      filterPills.appendChild(b);
    });

    const diffPills = document.createElement('div');
    diffPills.className = 'chk-filter-pills';
    [
      ['all', bi('সব মান', 'All Levels')],
      ['easy', bi('🟢 সহজ', '🟢 Easy')],
      ['medium', bi('🟡 মধ্যম', '🟡 Med')],
      ['hard', bi('🔴 কঠিন', '🔴 Hard')]
    ].forEach(([id, label]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `tab chk-diff-filter ${id} ${diffFilter === id ? 'on' : ''}`;
      b.textContent = label;
      b.onclick = () => { diffFilter = id; render(); };
      diffPills.appendChild(b);
    });

    filtersWrap.append(filterPills, diffPills);

    const addSubjectBox = document.createElement('div');
    addSubjectBox.className = 'chk-add-subj-box';
    const subSel = document.createElement('select');
    subSel.className = 'spt-input';
    const streamSubjects = getDefaultSubjectsForStudent({ curriculum: studentCurriculum, classNo: studentClassNo, group: studentGroup });
    const presetSubjects = [...new Set([...streamSubjects, ...CHECKLIST_SUBJECTS, 'বাংলা ১ম পত্র', 'বাংলা ২য় পত্র', 'ইংরেজি ১ম পত্র', 'ইংরেজি ২য় পত্র', 'আরবি ১ম পত্র', 'আরবি ২য় পত্র'])];
    presetSubjects.forEach(name => {
      const o = document.createElement('option');
      o.value = name; o.textContent = labelBuiltIn(name);
      subSel.appendChild(o);
    });
    const customOpt = document.createElement('option');
    customOpt.value = '__custom__'; customOpt.textContent = bi('তালিকায় নেই? নিজের বিষয়…', 'Not listed? Custom subject…');
    subSel.appendChild(customOpt);

    const customSubInput = document.createElement('input');
    customSubInput.type = 'text';
    customSubInput.className = 'spt-input';
    customSubInput.placeholder = bi('বিষয়ের নাম…', 'Subject name…');
    customSubInput.hidden = true;
    applyImeHints(customSubInput);
    subSel.onchange = () => {
      customSubInput.hidden = subSel.value !== '__custom__';
      if (!customSubInput.hidden) customSubInput.focus();
    };

    const addSubBtn = document.createElement('button');
    addSubBtn.type = 'button';
    addSubBtn.className = 'btn';
    addSubBtn.textContent = bi('＋ বিষয় যোগ', '＋ Add Subject');
    addSubBtn.onclick = async () => {
      const name = (subSel.value === '__custom__' ? customSubInput.value : subSel.value).trim();
      if (!name) return;
      if (subjects.some(s => normalizeText(s.name) === normalizeText(name))) {
        alert(bi('এই বিষয়টি ইতিমধ্যে চেকলিস্টে আছে।', 'This subject is already in the checklist.'));
        return;
      }
      const copy = clone(store.data);
      if (!Array.isArray(copy.checklist)) copy.checklist = [];
      await mergeSubjectFromCurriculum({
        draft: copy,
        curriculum: studentCurriculum,
        classNo: studentClassNo,
        group: studentGroup,
        subjectName: name,
        includeBook: true,
        includePattern: true
      });
      store.update(d => { d.checklist = copy.checklist; }, { silent: true });
      customSubInput.value = '';
      render();
    };

    addSubjectBox.append(subSel, customSubInput, addSubBtn);
    controlRow.append(filtersWrap, addSubjectBox);
    root.appendChild(controlRow);

    if (!subjects.length) {
      const empty = document.createElement('div');
      empty.className = 'chk-empty-card';
      empty.innerHTML = bi(
        '<h3>চেকলিস্ট এখনো খালি</h3><p class="muted">ম্যানুয়ালি প্রতিটি অধ্যায় টাইপ করার দরকার নেই! উপরের <strong>"✨ বই ও প্রশ্নের ধরন থেকে লোড"</strong> বাটনে ক্লিক করে এক ক্লিকে শ্রেণির বই ও প্রশ্নের ধরন (Grammar/CQ/MCQ) নিয়ে আসুন।</p>',
        '<h3>Checklist is empty</h3><p class="muted">No need to type chapters manually — click <strong>"✨ Auto-Load Books & Patterns"</strong> above to import textbook chapters & question patterns in one click.</p>'
      );
      root.appendChild(empty);
      container.appendChild(root);
      return;
    }

    // Subject Accordion Cards
    subjects.forEach((subject, subjIdx) => {
      const sp = subjectProgress(subject);
      const tb = subjectTrackBreakdown(subject);
      const subKey = `sub:${subject.id}`;
      const open = isOpen(subKey, subjIdx === 0 || subjects.length <= 4);

      const sCard = document.createElement('article');
      sCard.className = 'chk-subject-card';

      const sHead = document.createElement('div');
      sHead.className = 'chk-subject-head';

      const left = document.createElement('button');
      left.type = 'button';
      left.className = 'chk-subject-toggle';
      left.onclick = () => toggleOpen(subKey, subjIdx === 0 || subjects.length <= 4);

      const chev = document.createElement('span');
      chev.textContent = open ? '▾' : '▸';
      const titleBox = document.createElement('div');
      const h3 = document.createElement('h3');
      h3.textContent = labelBuiltIn(subject.name);
      const trackMeta = document.createElement('div');
      trackMeta.className = 'chk-track-meta';
      if (tb.book.total > 0) {
        const bPill = document.createElement('span');
        bPill.className = 'chk-mini-badge book';
        bPill.textContent = `📖 ${bi('বই', 'Book')} ${num(tb.book.done)}/${num(tb.book.total)} (${num(tb.book.percent)}%)`;
        trackMeta.appendChild(bPill);
      }
      if (tb.pattern.total > 0) {
        const pPill = document.createElement('span');
        pPill.className = 'chk-mini-badge pattern';
        pPill.textContent = `🎯 ${bi('ধরন', 'Pattern')} ${num(tb.pattern.done)}/${num(tb.pattern.total)} (${num(tb.pattern.percent)}%)`;
        trackMeta.appendChild(pPill);
      }
      titleBox.append(h3, trackMeta);
      left.append(chev, titleBox);

      const right = document.createElement('div');
      right.className = 'chk-subject-right';
      const pctBadge = document.createElement('strong');
      pctBadge.className = `status-${tone(sp.percent)}`;
      pctBadge.textContent = `${num(sp.done)}/${num(sp.total)} (${num(sp.percent)}%)`;
      right.appendChild(pctBadge);

      sHead.append(left, right);
      sCard.appendChild(sHead);

      if (open) {
        const sActions = document.createElement('div');
        sActions.className = 'chk-actions chk-subj-actions no-print';
        const mkB = (txt, fn, danger = false) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = `chk-mini-btn ${danger ? 'danger' : ''}`;
          b.textContent = txt;
          b.onclick = fn;
          return b;
        };
        sActions.append(
          mkB(bi('📖 ＋ পাঠ / অধ্যায়', '📖 ＋ Chapter / Lesson'), () => { inlineEditor = { action: 'add-topic-book', subjectId: subject.id, topicId: null, nodeId: null, value: '' }; render(); }),
          mkB(bi('🎯 ＋ প্রশ্নের ধরন', '🎯 ＋ Question Pattern'), () => { inlineEditor = { action: 'add-topic-pattern', subjectId: subject.id, topicId: null, nodeId: null, value: '' }; render(); }),
          mkB(moreSubjectToolsId === subject.id ? bi('▴ কম টুলস', '▴ Less') : bi('⋮ আরও', '⋮ More'), () => {
            moreSubjectToolsId = moreSubjectToolsId === subject.id ? null : subject.id;
            render();
          })
        );
        if (moreSubjectToolsId === subject.id) {
          sActions.append(
            mkB(bi('✨ বই/প্যাক মার্জ', '✨ Merge Books/Packs'), async () => {
              const copy = clone(store.data);
              const res = await mergeSubjectFromCurriculum({
                draft: copy,
                curriculum: studentCurriculum,
                classNo: studentClassNo,
                group: studentGroup,
                subjectName: subject.name,
                includeBook: true,
                includePattern: true
              });
              if (res.added > 0) {
                store.update(d => { d.checklist = copy.checklist; }, { silent: true });
                moreSubjectToolsId = null;
                render();
              } else {
                alert(bi('এই বিষয়ের সব বই ও প্রশ্নের ধরন ইতিমধ্যেই যুক্ত আছে।', 'All textbook chapters and patterns for this subject are already merged.'));
              }
            }),
            mkB(bi('✏️ নাম', '✏️ Rename'), () => { inlineEditor = { action: 'edit-subject', subjectId: subject.id, topicId: null, nodeId: null, value: subject.name }; render(); }),
            mkB(bi('🗑️ বিষয়', '🗑️ Subject'), () => {
              const topicCount = (subject.topics || []).length;
              if (!confirm(bi(`"${labelBuiltIn(subject.name)}" বিষয়টি (${num(topicCount)}টি অধ্যায়/ধরন সহ) মুছে ফেলবেন?`, `Delete subject "${labelBuiltIn(subject.name)}" and its ${num(topicCount)} items?`))) return;
              patchChecklist(d => { d.checklist = d.checklist.filter(x => x.id !== subject.id); });
              render();
            }, true)
          );
        }
        sCard.appendChild(sActions);

        if (inlineEditor && inlineEditor.subjectId === subject.id && !inlineEditor.topicId) {
          sCard.appendChild(buildImeiSafeInput({
            value: inlineEditor.value,
            placeholder: inlineEditor.action === 'edit-subject'
              ? bi('বিষয়ের নতুন নাম…', 'New subject name…')
              : (inlineEditor.action === 'add-topic-pattern'
                ? bi('নতুন প্রশ্নের ধরন (সেভ করলে সব শিক্ষার্থীর জন্য প্যাকে থাকবে)…', 'New question pattern (saved to reusable pack)…')
                : bi('নতুন পাঠ বা অধ্যায়ের নাম…', 'New chapter or lesson name…')),
            onSubmit: text => {
              const clean = text.trim();
              if (!clean) return;
              const act = inlineEditor.action;
              inlineEditor = null;
              if (act === 'edit-subject') {
                patchChecklist(d => {
                  const s = d.checklist.find(x => x.id === subject.id);
                  if (s) s.name = clean;
                });
              } else if (act === 'add-topic-pattern') {
                const pat = CurriculumDB.upsertPatternItem({
                  curriculum: studentCurriculum,
                  classNo: studentClassNo,
                  subjectName: subject.name,
                  title: clean,
                  category: 'কাস্টম ধরন'
                });
                patchChecklist(d => {
                  const s = d.checklist.find(x => x.id === subject.id);
                  if (s) s.topics.push({
                    id: makeId('topic'),
                    name: clean,
                    done: false,
                    track: 'pattern',
                    patternId: pat?.id || null,
                    category: 'কাস্টম ধরন',
                    boxes: [],
                    tasks: [],
                    subtopics: []
                  });
                });
              } else {
                patchChecklist(d => {
                  const s = d.checklist.find(x => x.id === subject.id);
                  if (s) s.topics.push({
                    id: makeId('topic'),
                    name: clean,
                    done: false,
                    track: 'book',
                    category: 'অধ্যায়',
                    boxes: [],
                    tasks: [],
                    subtopics: []
                  });
                });
              }
              render();
            },
            onCancel: () => { inlineEditor = null; render(); }
          }));
        }

        const visibleTopics = (subject.topics || []).filter(t =>
          (trackFilter === 'all' || (t.track || 'book') === trackFilter) && hasDiffMatch(t, diffFilter)
        );
        const topicsList = document.createElement('div');
        topicsList.className = 'chk-topics-list';
        if (!visibleTopics.length) {
          const p = document.createElement('p');
          p.className = 'muted';
          p.style.padding = '8px 4px';
          p.textContent = bi('এই ফিল্টারে কোনো অধ্যায় বা প্রশ্নের ধরন নেই।', 'No chapters or question patterns match this filter.');
          topicsList.appendChild(p);
        } else {
          visibleTopics.forEach(t => {
            const actualIndex = subject.topics.indexOf(t);
            topicsList.appendChild(renderTopic(subject, t, actualIndex));
          });
        }
        sCard.appendChild(topicsList);
      }

      root.appendChild(sCard);
    });

    container.appendChild(root);
  }

  render();
}
