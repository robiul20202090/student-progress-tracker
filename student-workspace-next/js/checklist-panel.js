/**
 * Book-First Dual-Track Interactive Checklist Screen (Stage 2)
 * Features:
 * - Track 1: Book Chapters/Lessons auto-seeded recursively from CurriculumDB (1-4+ levels)
 * - Track 2: Question-Pattern Packs (Bangla/English/Arabic 2nd Paper Grammar + CQ/MCQ templates)
 * - Unlimited nesting, practice boxes (+ / - last undone), move up/down, copy, delete, IME-safe inline edits
 * - Synced seamlessly with Syllabus Progress & Weekly Report (✓ সম্পন্ন)
 */
import { CHECKLIST_SUBJECTS } from './constants.js?v=stage1-1';
import { num } from './i18n.js?v=stage2-3';
import {
  checklistProgress,
  nodeProgress,
  subjectProgress,
  subjectTrackBreakdown,
  tone,
  topicProgress
} from './logic.js?v=stage2-3';
import { countData, makeId } from './model.js?v=stage2-3';
import {
  mergeSubjectFromCurriculum,
  suggestStudentSubjects
} from './checklist-sync.js?v=stage2-3';
import {
  CurriculumDB,
  CURRICULA_ROWS,
  normalizeCurriculum,
  normalizeText,
  parseClassNo
} from '../../js/curriculum-db.js';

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
      ? [n, { ...cloneStepTree(n), name: `${n.name} (কপি)` }]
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

  let trackFilter = 'all'; // 'all' | 'book' | 'pattern'
  let expandedState = {}; // key -> boolean (default true for subjects, false for deep lessons if large)
  let printingAll = false;
  let inlineEditor = null; // { action, subjectId, topicId, nodeId, value, track?, category? }
  let showAutoWizard = false;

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
    inp.className = 'spt-input';
    inp.value = value || '';
    inp.placeholder = placeholder || 'নাম লিখুন…';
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
    saveBtn.textContent = 'সংরক্ষণ';
    saveBtn.onclick = () => onSubmit(inp.value);

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'btn';
    cancelBtn.textContent = 'বাতিল';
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
      btn.title = b.label ? `${b.label} (${b.done ? 'সম্পন্ন' : 'বাকি'})` : `অনুশীলন বক্স ${num(i + 1)}`;
      btn.onclick = () => onToggle(b.id);
      list.appendChild(btn);
    });

    const controls = document.createElement('div');
    controls.className = 'chk-box-ctrl no-print';
    const addB = document.createElement('button');
    addB.type = 'button';
    addB.className = 'chk-mini-btn';
    addB.textContent = '＋ বক্স';
    addB.onclick = onAdd;

    const rmB = document.createElement('button');
    rmB.type = 'button';
    rmB.className = 'chk-mini-btn';
    rmB.textContent = '− বক্স';
    rmB.disabled = !(boxes || []).length;
    rmB.title = 'আগে খালি বক্স, পরে সম্পন্ন বক্স সরাবে';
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

    const strip = document.createElement('span');
    strip.className = `chk-strip tone-${tone(pct)}`;
    const fill = document.createElement('i');
    fill.style.width = `${pct}%`;
    strip.appendChild(fill);

    const cnt = document.createElement('span');
    cnt.className = `chk-count status-${tone(pct)}`;
    cnt.textContent = `${num(p.done)}/${num(p.total)}`;

    head.append(checkBtn, toggleBtn, nameEl, strip, cnt);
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
        mkBtn('＋ ধাপ', () => { inlineEditor = { action: 'add-node', subjectId: subject.id, topicId: topic.id, nodeId: node.id, value: '' }; render(); }, depth >= 8),
        mkBtn('↑', () => { patchChecklist(d => { const t = d.checklist.find(x => x.id === subject.id)?.topics.find(x => x.id === topic.id); if (t) t.subtopics = moveNestedNode(t.subtopics, node.id, -1); }); render(); }),
        mkBtn('↓', () => { patchChecklist(d => { const t = d.checklist.find(x => x.id === subject.id)?.topics.find(x => x.id === topic.id); if (t) t.subtopics = moveNestedNode(t.subtopics, node.id, 1); }); render(); }),
        mkBtn('কপি', () => { patchChecklist(d => { const t = d.checklist.find(x => x.id === subject.id)?.topics.find(x => x.id === topic.id); if (t) t.subtopics = copyNestedNode(t.subtopics, node.id); }); render(); }),
        mkBtn('🗑️', () => {
          const c = countSubItems(node);
          const msg = c.steps ? `"${node.name}" এবং এর নিচের ${num(c.steps)}টি উপধাপ ও ${num(c.boxes)}টি বক্স মুছবেন?` : `"${node.name}" মুছবেন?`;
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
          placeholder: inlineEditor.action === 'edit-node' ? 'ধাপের নাম…' : 'নতুন উপধাপের নাম…',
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
    badge.textContent = isPattern ? `🎯 ${topic.category || 'প্রশ্ন ধরন'}` : '📖 বই';

    const nameEl = document.createElement('strong');
    nameEl.className = `chk-node-title ${topic.done ? 'done-text' : ''}`;
    nameEl.textContent = topic.name;

    const strip = document.createElement('span');
    strip.className = `chk-strip tone-${tone(pct)}`;
    const fill = document.createElement('i');
    fill.style.width = `${pct}%`;
    strip.appendChild(fill);

    const cnt = document.createElement('span');
    cnt.className = `chk-count status-${tone(pct)}`;
    cnt.textContent = `${num(p.done)}/${num(p.total)}`;

    head.append(checkBtn, toggleBtn, badge, nameEl, strip, cnt);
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
        mkBtn('＋ ধাপ', () => { inlineEditor = { action: 'add-node', subjectId: subject.id, topicId: topic.id, nodeId: `topic:${topic.id}`, value: '' }; render(); }),
        mkBtn('↑', () => { patchChecklist(d => { const s = d.checklist.find(x => x.id === subject.id); if (s) s.topics = moveSibling(s.topics, topicIdx, -1); }); render(); }, topicIdx === 0),
        mkBtn('↓', () => { patchChecklist(d => { const s = d.checklist.find(x => x.id === subject.id); if (s) s.topics = moveSibling(s.topics, topicIdx, 1); }); render(); }, topicIdx >= subject.topics.length - 1),
        mkBtn('কপি', () => { patchChecklist(d => { const s = d.checklist.find(x => x.id === subject.id); if (s) s.topics.splice(topicIdx + 1, 0, { ...cloneTopicTree(topic), name: `${topic.name} (কপি)` }); }); render(); }),
        mkBtn('🗑️', () => {
          const c = countSubItems(topic);
          const msg = c.steps ? `"${topic.name}"-এর সাথে ${num(c.steps)}টি উপধাপ ও ${num(c.boxes)}টি বক্স মুছে যাবে। নিশ্চিত?` : `"${topic.name}" মুছবেন?`;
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
          placeholder: inlineEditor.action === 'edit-topic' ? 'অধ্যায় / প্রশ্নের ধরনের নাম…' : 'নতুন উপধাপের নাম…',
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
    hostEl.innerHTML = '<div class="chk-wizard"><p class="muted">পাঠ্যবই ও প্রশ্নের ধরন লোড হচ্ছে…</p></div>';
    let selCur = studentCurriculum;
    let selCls = studentClassNo;
    let incBook = true;
    let incPattern = true;
    const suggestions = await suggestStudentSubjects({
      data: store.data,
      routines: store.routines,
      curriculum: selCur,
      classNo: selCls
    });
    const selectedSet = new Set(suggestions.map(s => s.name));

    const paintWizard = async () => {
      hostEl.innerHTML = '';
      const box = document.createElement('div');
      box.className = 'chk-wizard';

      const head = document.createElement('div');
      head.className = 'chk-wizard-head';
      head.innerHTML = '<div><strong>📚 বই ও প্রশ্নের ধরন থেকে স্বয়ংক্রিয় সিলেবাস তৈরি</strong><small class="muted">পুরোনো কোনো টিক-চিহ্ন মুছবে না — শুধু নতুন অধ্যায় ও প্রশ্নের ধরন নিরাপদে যোগ হবে।</small></div>';

      const controls = document.createElement('div');
      controls.className = 'chk-wizard-grid';

      const curLbl = document.createElement('label');
      curLbl.textContent = 'পাঠ্যক্রম';
      const curSel = document.createElement('select');
      curSel.className = 'spt-input';
      CURRICULA_ROWS.forEach(c => {
        const o = document.createElement('option');
        o.value = c.id; o.textContent = c.nameBn; o.selected = c.id === selCur;
        curSel.appendChild(o);
      });
      curSel.onchange = () => { selCur = curSel.value; paintWizard(); };
      curLbl.appendChild(curSel);

      const clsLbl = document.createElement('label');
      clsLbl.textContent = 'শ্রেণি (১–১০)';
      const clsSel = document.createElement('select');
      clsSel.className = 'spt-input';
      for (let i = 1; i <= 10; i++) {
        const o = document.createElement('option');
        o.value = String(i); o.textContent = `শ্রেণি ${num(i)}`; o.selected = i === selCls;
        clsSel.appendChild(o);
      }
      clsSel.onchange = () => { selCls = Number(clsSel.value); paintWizard(); };
      clsLbl.appendChild(clsSel);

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
        mkCheck('📖 অফিশিয়াল বইয়ের পাঠ (Chapters)', incBook, v => { incBook = v; }),
        mkCheck('🎯 প্রশ্নের ধরন (2nd Paper Grammar / CQ-MCQ)', incPattern, v => { incPattern = v; })
      );

      controls.append(curLbl, clsLbl);

      const curSuggestions = await suggestStudentSubjects({
        data: store.data,
        routines: store.routines,
        curriculum: selCur,
        classNo: selCls
      });

      const subjWrap = document.createElement('div');
      subjWrap.className = 'chk-wizard-subjs';
      curSuggestions.forEach(s => {
        const pill = document.createElement('button');
        pill.type = 'button';
        const active = selectedSet.has(s.name);
        pill.className = `chk-subj-pick ${active ? 'active' : ''}`;
        pill.textContent = `${active ? '✓ ' : ''}${s.name}`;
        pill.onclick = () => {
          if (selectedSet.has(s.name)) selectedSet.delete(s.name);
          else selectedSet.add(s.name);
          pill.className = `chk-subj-pick ${selectedSet.has(s.name) ? 'active' : ''}`;
          pill.textContent = `${selectedSet.has(s.name) ? '✓ ' : ''}${s.name}`;
        };
        subjWrap.appendChild(pill);
      });

      const foot = document.createElement('div');
      foot.className = 'chk-wizard-foot';
      const cancelB = document.createElement('button');
      cancelB.type = 'button'; cancelB.className = 'btn'; cancelB.textContent = 'বন্ধ করুন';
      cancelB.onclick = () => { showAutoWizard = false; render(); };

      const applyB = document.createElement('button');
      applyB.type = 'button'; applyB.className = 'btn primary'; applyB.textContent = '✨ নির্বাচিত বিষয়গুলোতে লোড করুন';
      applyB.onclick = async () => {
        if (!selectedSet.size) return alert('অন্তত একটি বিষয় নির্বাচন করুন।');
        if (!incBook && !incPattern) return alert('বইয়ের পাঠ অথবা প্রশ্নের ধরন—কমপক্ষে একটি চালু রাখুন।');
        applyB.disabled = true;
        applyB.textContent = 'লোড হচ্ছে…';
        const draftCopy = clone(store.data);
        if (!Array.isArray(draftCopy.checklist)) draftCopy.checklist = [];
        for (const subjName of selectedSet) {
          await mergeSubjectFromCurriculum({
            draft: draftCopy,
            curriculum: selCur,
            classNo: selCls,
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
    summaryText.innerHTML = `<strong>সামগ্রিক চেকলিস্ট: ${num(overall.done)}/${num(overall.total)}</strong>` +
      `<span class="muted">বিষয় ${num(counts.subjects)}টি · ধাপ ${num(counts.steps)}টি · অনুশীলন বক্স ${num(counts.boxes)}টি</span>`;

    const topBtns = document.createElement('div');
    topBtns.className = 'chk-top-actions no-print';

    const autoBtn = document.createElement('button');
    autoBtn.type = 'button';
    autoBtn.className = 'btn primary';
    autoBtn.textContent = '✨ বই ও প্রশ্নের ধরন থেকে লোড';
    autoBtn.onclick = () => { showAutoWizard = !showAutoWizard; render(); };

    const printBtn = document.createElement('button');
    printBtn.type = 'button';
    printBtn.className = 'btn';
    printBtn.textContent = '🖨️ চেকলিস্ট প্রিন্ট';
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

    // Track Filter Bar + Add Custom Subject Bar
    const controlRow = document.createElement('div');
    controlRow.className = 'chk-control-bar no-print';

    const filterPills = document.createElement('div');
    filterPills.className = 'chk-filter-pills';
    [
      ['all', 'সব ট্র্যাক'],
      ['book', '📖 বইয়ের পাঠ'],
      ['pattern', '🎯 প্রশ্নের ধরন']
    ].forEach(([id, label]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `tab ${trackFilter === id ? 'on' : ''}`;
      b.textContent = label;
      b.onclick = () => { trackFilter = id; render(); };
      filterPills.appendChild(b);
    });

    const addSubjectBox = document.createElement('div');
    addSubjectBox.className = 'chk-add-subj-box';
    const subSel = document.createElement('select');
    subSel.className = 'spt-input';
    const presetSubjects = [...new Set([...CHECKLIST_SUBJECTS, 'বাংলা ১ম পত্র', 'বাংলা ২য় পত্র', 'ইংরেজি ১ম পত্র', 'ইংরেজি ২য় পত্র', 'আরবি ১ম পত্র', 'আরবি ২য় পত্র'])];
    presetSubjects.forEach(name => {
      const o = document.createElement('option');
      o.value = name; o.textContent = name;
      subSel.appendChild(o);
    });
    const customOpt = document.createElement('option');
    customOpt.value = '__custom__'; customOpt.textContent = 'তালিকায় নেই? নিজের বিষয়…';
    subSel.appendChild(customOpt);

    const customSubInput = document.createElement('input');
    customSubInput.className = 'spt-input';
    customSubInput.placeholder = 'বিষয়ের নাম…';
    customSubInput.hidden = true;
    subSel.onchange = () => {
      customSubInput.hidden = subSel.value !== '__custom__';
      if (!customSubInput.hidden) customSubInput.focus();
    };

    const addSubBtn = document.createElement('button');
    addSubBtn.type = 'button';
    addSubBtn.className = 'btn';
    addSubBtn.textContent = '＋ বিষয় যোগ';
    addSubBtn.onclick = async () => {
      const name = (subSel.value === '__custom__' ? customSubInput.value : subSel.value).trim();
      if (!name) return;
      if (subjects.some(s => normalizeText(s.name) === normalizeText(name))) {
        alert('এই বিষয়টি ইতিমধ্যে চেকলিস্টে আছে।');
        return;
      }
      const copy = clone(store.data);
      if (!Array.isArray(copy.checklist)) copy.checklist = [];
      await mergeSubjectFromCurriculum({
        draft: copy,
        curriculum: studentCurriculum,
        classNo: studentClassNo,
        subjectName: name,
        includeBook: true,
        includePattern: true
      });
      store.update(d => { d.checklist = copy.checklist; }, { silent: true });
      customSubInput.value = '';
      render();
    };

    addSubjectBox.append(subSel, customSubInput, addSubBtn);
    controlRow.append(filterPills, addSubjectBox);
    root.appendChild(controlRow);

    if (!subjects.length) {
      const empty = document.createElement('div');
      empty.className = 'chk-empty-card';
      empty.innerHTML = '<h3>চেকলিস্ট এখনো খালি</h3><p class="muted">ম্যানুয়ালি প্রতিটি অধ্যায় টাইপ করার দরকার নেই! উপরের <strong>"✨ বই ও প্রশ্নের ধরন থেকে লোড"</strong> বাটনে ক্লিক করে এক ক্লিকে শ্রেণির বই ও প্রশ্নের ধরন (Grammar/CQ/MCQ) নিয়ে আসুন।</p>';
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
      h3.textContent = subject.name;
      const trackMeta = document.createElement('div');
      trackMeta.className = 'chk-track-meta';
      if (tb.book.total > 0) {
        const bPill = document.createElement('span');
        bPill.className = 'chk-mini-badge book';
        bPill.textContent = `📖 বই ${num(tb.book.done)}/${num(tb.book.total)} (${num(tb.book.percent)}%)`;
        trackMeta.appendChild(bPill);
      }
      if (tb.pattern.total > 0) {
        const pPill = document.createElement('span');
        pPill.className = 'chk-mini-badge pattern';
        pPill.textContent = `🎯 ধরন ${num(tb.pattern.done)}/${num(tb.pattern.total)} (${num(tb.pattern.percent)}%)`;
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
          mkB('📖 ＋ পাঠ / অধ্যায়', () => { inlineEditor = { action: 'add-topic-book', subjectId: subject.id, topicId: null, nodeId: null, value: '' }; render(); }),
          mkB('🎯 ＋ প্রশ্নের ধরন', () => { inlineEditor = { action: 'add-topic-pattern', subjectId: subject.id, topicId: null, nodeId: null, value: '' }; render(); }),
          mkB('✨ বই/প্যাক মার্জ', async () => {
            const copy = clone(store.data);
            const res = await mergeSubjectFromCurriculum({
              draft: copy,
              curriculum: studentCurriculum,
              classNo: studentClassNo,
              subjectName: subject.name,
              includeBook: true,
              includePattern: true
            });
            if (res.added > 0) {
              store.update(d => { d.checklist = copy.checklist; }, { silent: true });
              render();
            } else {
              alert('এই বিষয়ের সব বই ও প্রশ্নের ধরন ইতিমধ্যেই যুক্ত আছে।');
            }
          }),
          mkB('✏️ নাম', () => { inlineEditor = { action: 'edit-subject', subjectId: subject.id, topicId: null, nodeId: null, value: subject.name }; render(); }),
          mkB('🗑️ বিষয়', () => {
            const topicCount = (subject.topics || []).length;
            if (!confirm(`"${subject.name}" বিষয়টি (${num(topicCount)}টি অধ্যায়/ধরন সহ) মুছে ফেলবেন?`)) return;
            patchChecklist(d => { d.checklist = d.checklist.filter(x => x.id !== subject.id); });
            render();
          }, true)
        );
        sCard.appendChild(sActions);

        if (inlineEditor && inlineEditor.subjectId === subject.id && !inlineEditor.topicId) {
          sCard.appendChild(buildImeiSafeInput({
            value: inlineEditor.value,
            placeholder: inlineEditor.action === 'edit-subject'
              ? 'বিষয়ের নতুন নাম…'
              : (inlineEditor.action === 'add-topic-pattern' ? 'নতুন প্রশ্নের ধরন (সেভ করলে সব শিক্ষার্থীর জন্য প্যাকে থাকবে)…' : 'নতুন পাঠ বা অধ্যায়ের নাম…'),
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

        const visibleTopics = (subject.topics || []).filter(t => trackFilter === 'all' || (t.track || 'book') === trackFilter);
        const topicsList = document.createElement('div');
        topicsList.className = 'chk-topics-list';
        if (!visibleTopics.length) {
          const p = document.createElement('p');
          p.className = 'muted';
          p.style.padding = '8px 4px';
          p.textContent = 'এই ফিল্টারে কোনো অধ্যায় বা প্রশ্নের ধরন নেই।';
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
