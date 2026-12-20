/**
 * Shared Dual-Track Checklist, Book Tree & Cross-Screen Sync Helpers (Stage 2)
 * Connects CurriculumDB (Book Nodes + Question-Pattern Packs + Auto-Library)
 * across Weekly Report, Checklist, Syllabus Progress, Routine Editor, and Exams.
 */
import { CHECKLIST_SUBJECTS, DAYS } from './constants.js?v=stage1-1';
import { makeId } from './model.js?v=stage2-4';
import {
  CurriculumDB,
  detectPaperNo,
  getDefaultSubjectsForStudent,
  normalizeCurriculum,
  normalizeText,
  parseClassNo
} from '../../js/curriculum-db.js';

export function buildTreeFromFlatNodes(flatNodes, bookId, idgen = makeId) {
  const bookNodes = (flatNodes || []).filter(n => n.bookId === bookId);
  if (!bookNodes.length) return [];

  const childrenByParent = new Map();
  bookNodes.forEach(n => {
    const pid = n.parentId || '__root__';
    if (!childrenByParent.has(pid)) childrenByParent.set(pid, []);
    childrenByParent.get(pid).push(n);
  });

  const toSubNode = row => ({
    id: idgen('step'),
    name: row.title || row.number || 'নামহীন ধাপ',
    done: false,
    nodeId: row.id,
    patternId: null,
    editionYear: row.academicYear || null,
    page: row.page || null,
    boxes: [],
    children: (childrenByParent.get(row.id) || []).map(toSubNode)
  });

  return (childrenByParent.get('__root__') || []).map(rootRow => ({
    id: idgen('topic'),
    name: rootRow.title || rootRow.number || 'নামহীন অধ্যায়',
    done: false,
    track: 'book',
    nodeId: rootRow.id,
    patternId: null,
    category: rootRow.kind || 'অধ্যায়',
    editionYear: rootRow.academicYear || null,
    page: rootRow.page || null,
    boxes: [],
    tasks: [],
    subtopics: (childrenByParent.get(rootRow.id) || []).map(toSubNode)
  }));
}

export function buildPatternTopics({ curriculum, classNo, subjectName, idgen = makeId }) {
  const { items, packKey } = CurriculumDB.getQuestionPatterns({
    curriculum,
    classNo,
    subjectName
  });
  return items.map(it => ({
    id: idgen('topic'),
    name: it.title,
    done: false,
    track: 'pattern',
    nodeId: null,
    patternId: it.id,
    packKey,
    category: it.category || 'প্রশ্ন ধাঁচ',
    editionYear: null,
    boxes: [],
    tasks: [],
    subtopics: (it.subtopics || []).map(s => ({
      id: idgen('step'),
      name: s,
      done: false,
      nodeId: null,
      patternId: it.id,
      boxes: [],
      children: []
    }))
  }));
}

/**
 * Generates or merges a single subject into checklist using Book Data and/or Question Patterns.
 * Preserves existing ticked boxes/completion whenever matching by nodeId, patternId, or normalized title.
 */
export async function mergeSubjectFromCurriculum({
  draft,
  curriculum = 'madrasa',
  classNo = 1,
  group = '',
  subjectName,
  includeBook = true,
  includePattern = true,
  idgen = makeId
}) {
  await CurriculumDB.init();
  const cur = normalizeCurriculum(curriculum);
  const cls = parseClassNo(classNo);
  const loaded = await CurriculumDB.loadClassEdition({ curriculum: cur, classNo: cls, group: cls >= 9 ? group : '' });
  const subjectKey = CurriculumDB.resolveSubjectKey(subjectName) || normalizeText(subjectName) || 'other';
  const wantedPaper = detectPaperNo(subjectName);
  const normSubj = normalizeText(subjectName);
  const matchedBook = loaded.books?.find(b => normalizeText(b.bookTitle) === normSubj)
    || (wantedPaper
      ? loaded.books?.find(b => b.subjectKey === subjectKey && (b.paper || detectPaperNo(b.bookTitle)) === wantedPaper)
      : null)
    || loaded.books?.find(b => b.subjectKey === subjectKey)
    || null;

  let subject = draft.checklist.find(s => normalizeText(s.name) === normalizeText(subjectName));
  if (!subject) {
    subject = {
      id: idgen('subject'),
      name: subjectName,
      subjectKey,
      bookId: matchedBook?.id || null,
      curriculum: cur,
      classNo: cls,
      editionYear: loaded.edition?.academicYear || null,
      trackMode: includeBook && includePattern ? 'hybrid' : (includePattern ? 'pattern' : 'book'),
      topics: []
    };
    draft.checklist.push(subject);
  } else {
    subject.subjectKey = subject.subjectKey || subjectKey;
    subject.bookId = subject.bookId || matchedBook?.id || null;
  }

  const existingTopicKeys = new Set();
  subject.topics.forEach(t => {
    if (t.nodeId) existingTopicKeys.add(`node:${t.nodeId}`);
    if (t.patternId) existingTopicKeys.add(`pat:${t.patternId}`);
    existingTopicKeys.add(`title:${t.track || 'book'}:${normalizeText(t.name)}`);
  });

  let added = 0;
  if (includeBook && matchedBook) {
    const bookTopics = buildTreeFromFlatNodes(loaded.nodes, matchedBook.id, idgen);
    bookTopics.forEach(bt => {
      const k1 = bt.nodeId ? `node:${bt.nodeId}` : '';
      const k2 = `title:book:${normalizeText(bt.name)}`;
      if ((k1 && existingTopicKeys.has(k1)) || existingTopicKeys.has(k2)) return;
      subject.topics.push(bt);
      if (k1) existingTopicKeys.add(k1);
      existingTopicKeys.add(k2);
      added++;
    });
  }

  if (includePattern) {
    const patternTopics = buildPatternTopics({ curriculum: cur, classNo: cls, subjectName, idgen });
    patternTopics.forEach(pt => {
      const k1 = pt.patternId ? `pat:${pt.patternId}` : '';
      const k2 = `title:pattern:${normalizeText(pt.name)}`;
      if ((k1 && existingTopicKeys.has(k1)) || existingTopicKeys.has(k2)) return;
      subject.topics.push(pt);
      if (k1) existingTopicKeys.add(k1);
      existingTopicKeys.add(k2);
      added++;
    });
  }

  return { subject, added, hasBook: Boolean(matchedBook) };
}

/**
 * Collects unique subjects from the student's active routine, saved curriculum books, and existing checklist.
 */
export async function suggestStudentSubjects({ data, routines = [], curriculum = 'madrasa', classNo = 1, group = '' }) {
  await CurriculumDB.init();
  const cur = normalizeCurriculum(curriculum);
  const cls = parseClassNo(classNo);
  const loaded = await CurriculumDB.loadClassEdition({ curriculum: cur, classNo: cls, group: cls >= 9 ? group : '' });

  const out = [];
  const seen = new Set();
  const push = (name, sourceLabel = '') => {
    const clean = String(name || '').trim();
    const norm = normalizeText(clean);
    if (!clean || !norm || norm === 'পুনরালোচনা' || seen.has(norm)) return;
    seen.add(norm);
    out.push({ name: clean, source: sourceLabel });
  };

  const activeRoutine = routines.find(r => r.id === data?.activeRoutineId) || routines[0];
  if (activeRoutine?.days) {
    DAYS.forEach(day => (activeRoutine.days[day] || []).forEach(sub => push(sub, 'রুটিন')));
  }
  (data?.checklist || []).forEach(s => push(s.name, 'চেকলিস্ট'));
  (loaded.books || []).forEach(b => push(b.bookTitle, 'পাঠ্যবই'));
  getDefaultSubjectsForStudent({ curriculum: cur, classNo: cls, group }).forEach(sub => push(sub, 'প্রস্তাবিত'));
  if (!out.length) {
    CHECKLIST_SUBJECTS.slice(0, 8).forEach(sub => push(sub, 'সাধারণ'));
  }
  return out;
}

function findMatchingNode(topics, { nodeId, patternId, topicTitle }) {
  const norm = normalizeText(topicTitle);
  const walkChildren = list => {
    for (const n of list || []) {
      if (nodeId && n.nodeId === nodeId) return n;
      if (patternId && n.patternId === patternId) return n;
      if (norm && normalizeText(n.name) === norm) return n;
      const deep = walkChildren(n.children);
      if (deep) return deep;
    }
    return null;
  };
  for (const t of topics || []) {
    if (nodeId && t.nodeId === nodeId) return t;
    if (patternId && t.patternId === patternId) return t;
    if (norm && normalizeText(t.name) === norm) return t;
    const subHit = walkChildren(t.subtopics);
    if (subHit) return subHit;
  }
  return null;
}

export function isEntryCompletedInChecklist({ data, subjectName, nodeId, patternId, topicTitle }) {
  if (!data?.checklist?.length) return false;
  if (!topicTitle?.trim() && !nodeId && !patternId) return false;
  const subNorm = normalizeText(subjectName);
  const subject = data.checklist.find(s => normalizeText(s.name) === subNorm);
  if (!subject) return false;
  const hit = findMatchingNode(subject.topics, { nodeId, patternId, topicTitle });
  return Boolean(hit?.done);
}

/**
 * Smart 1-Tap Weekly -> Checklist Sync (with 1-tap Undo).
 * Only ticks/creates items when teacher marks ✓ সম্পন্ন (not prematurely while still চলমান).
 */
export function syncWeeklyEntryToChecklist({
  store,
  studentCurriculum = 'madrasa',
  studentClassNo = 1,
  entry,
  completed,
  idgen = makeId
}) {
  if (!store || !entry?.subject) return false;
  const title = String(entry.topic || '').trim();
  if (!title && !entry.nodeId && !entry.patternId) return false;

  const track = entry.track === 'pattern' ? 'pattern' : 'book';
  const subKey = CurriculumDB.resolveSubjectKey(entry.subject) || normalizeText(entry.subject) || 'other';

  const ok = store.update(draft => {
    let subject = draft.checklist.find(s => normalizeText(s.name) === normalizeText(entry.subject));
    if (!subject && completed) {
      subject = {
        id: idgen('subject'),
        name: entry.subject,
        subjectKey: subKey,
        curriculum: normalizeCurriculum(studentCurriculum),
        classNo: parseClassNo(studentClassNo),
        trackMode: 'hybrid',
        topics: []
      };
      draft.checklist.push(subject);
    }
    if (!subject) return;

    const hit = findMatchingNode(subject.topics, {
      nodeId: entry.nodeId,
      patternId: entry.patternId,
      topicTitle: title
    });

    if (hit) {
      hit.done = Boolean(completed);
      if (completed) hit.viaWeeklyEntryId = entry.id;
      else if (hit.viaWeeklyEntryId === entry.id) delete hit.viaWeeklyEntryId;
    } else if (completed) {
      subject.topics.push({
        id: idgen('topic'),
        name: title,
        done: true,
        track,
        nodeId: entry.nodeId || null,
        patternId: entry.patternId || null,
        category: track === 'pattern' ? 'প্রশ্ন ধাঁচ' : 'সাপ্তাহিক পাঠ',
        editionYear: entry.editionYear || null,
        viaWeeklyEntryId: entry.id,
        boxes: [],
        tasks: [],
        subtopics: []
      });
    }
  }, { silent: true });

  return ok;
}
