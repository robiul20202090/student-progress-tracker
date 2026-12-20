// Data model: defaults, tolerant normalisers (ported from the old workspace's load rules) and validation.
// Nothing here touches localStorage.
import { DAYS, WEEKS_PER_MONTH, MONTHS_BN, DEFAULT_ROUTINE } from './constants.js?v=stage1-1';

const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
export const makeId = prefix => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const clone = v => JSON.parse(JSON.stringify(v));

/* ---------- routines ---------- */
export function defaultRoutine() { return clone(DEFAULT_ROUTINE); }

export function normalizeRoutines(raw, idgen = makeId) {
  const list = Array.isArray(raw) ? raw.filter(isObj) : [];
  const seen = new Set();
  const out = list.map((r, i) => {
    let id = typeof r.id === 'string' && r.id ? r.id : idgen('routine');
    if (seen.has(id)) id = idgen('routine');
    seen.add(id);
    const times = Object.fromEntries(DAYS.map(d => [d, typeof r.times?.[d] === 'string' ? r.times[d] : '']));
    const days = Object.fromEntries(DAYS.map(d => [d, Array.isArray(r.days?.[d]) ? r.days[d].filter(s => typeof s === 'string' && s.trim()) : []]));
    return { ...r, id, name: typeof r.name === 'string' && r.name ? r.name : `রুটিন ${i + 1}`, times, days };
  });
  return out.length ? out : [defaultRoutine()];
}

/* ---------- weekly entries ---------- */
// One row per (day, subject) in the routine, in day order.
export function entriesFromRoutine(routine, idgen = makeId) {
  return DAYS.flatMap(day => (routine.days?.[day] || []).map(subject => ({
    id: idgen('entry'), day, subject, time: routine.times?.[day] || '', topic: '',
    subtopics: [], nodeId: null, patternId: null, track: null, editionYear: null,
    academic: null, homework: null, attention: null, comment: '', statuses: [], notifyGuardian: false
  })));
}
export function newWeekKeys(idgen = makeId, n = WEEKS_PER_MONTH) { return Array.from({ length: n }, () => idgen('week')); }

const rating = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);
function fixEntry(e, notes) {
  if (!isObj(e)) { notes.push({ code: 'entry-dropped-not-object' }); return null; }
  const fixed = {
    ...e,
    day: typeof e.day === 'string' ? e.day : '', subject: typeof e.subject === 'string' ? e.subject : '',
    time: typeof e.time === 'string' ? e.time : '', topic: typeof e.topic === 'string' ? e.topic : '',
    comment: typeof e.comment === 'string' ? e.comment : '',
    academic: rating(e.academic), homework: rating(e.homework), attention: rating(e.attention),
    subtopics: Array.isArray(e.subtopics) ? e.subtopics.filter(s => typeof s === 'string' && s.trim()) : [],
    nodeId: typeof e.nodeId === 'string' ? e.nodeId : null,
    patternId: typeof e.patternId === 'string' ? e.patternId : null,
    track: e.track === 'book' || e.track === 'pattern' ? e.track : null,
    editionYear: typeof e.editionYear === 'number' ? e.editionYear : null,
    statuses: Array.isArray(e.statuses) ? e.statuses.filter(s => typeof s === 'string') : [],
    notifyGuardian: !!e.notifyGuardian
  };
  if (JSON.stringify(fixed) !== JSON.stringify(e)) notes.push({ code: 'entry-fields-filled' });
  return fixed;
}

/* ---------- checklist ---------- */
// Same tolerance as the old normaliser (legacy "tasks" become one step named "মূল ধাপ"),
// plus: duplicate ids are re-issued and the old id kept as legacyId.
export function normalizeChecklist(raw, { idgen = makeId, notes = [] } = {}) {
  if (!Array.isArray(raw)) { if (raw !== undefined && raw !== null) notes.push({ code: 'checklist-not-array' }); return []; }
  const seen = new Set();
  const uid = (id, prefix) => {
    let v = typeof id === 'string' && id ? id : idgen(prefix);
    if (seen.has(v)) { notes.push({ code: 'duplicate-checklist-id', id: v }); v = idgen(prefix); }
    seen.add(v);
    return v;
  };
  const withLegacy = (obj, orig) => (orig && obj.id !== orig ? { ...obj, legacyId: orig } : obj);
  const normDiff = v => (v === 'easy' || v === 'medium' || v === 'hard') ? v : null;
  const box = b => {
    const o = { id: uid(b?.id, 'box'), done: !!b?.done };
    if (typeof b?.label === 'string') o.label = b.label;
    return withLegacy(o, b?.id);
  };
  const node = n => withLegacy({
    ...n,
    id: uid(n?.id, 'subtopic'), name: typeof n?.name === 'string' ? n.name : 'নামহীন উপধাপ', done: !!n?.done,
    difficulty: normDiff(n?.difficulty),
    nodeId: typeof n?.nodeId === 'string' ? n.nodeId : null,
    patternId: typeof n?.patternId === 'string' ? n.patternId : null,
    viaWeeklyEntryId: typeof n?.viaWeeklyEntryId === 'string' ? n.viaWeeklyEntryId : null,
    boxes: Array.isArray(n?.boxes) ? n.boxes.map(box) : [], children: Array.isArray(n?.children) ? n.children.map(node) : []
  }, n?.id);
  return raw.map(s => withLegacy({
    ...s,
    id: uid(s?.id, 'subject'), name: typeof s?.name === 'string' ? s.name : 'নামহীন বিষয়',
    subjectKey: typeof s?.subjectKey === 'string' ? s.subjectKey : null,
    trackMode: s?.trackMode === 'book' || s?.trackMode === 'pattern' || s?.trackMode === 'hybrid' ? s.trackMode : 'hybrid',
    topics: Array.isArray(s?.topics) ? s.topics.map(t => {
      const tasks = Array.isArray(t?.tasks) ? t.tasks.map(k => ({ id: k?.id || idgen('task'), label: typeof k?.label === 'string' ? k.label : '', done: !!k?.done })) : [];
      const subtopics = Array.isArray(t?.subtopics) && t.subtopics.length ? t.subtopics.map(node)
        : tasks.length ? [{ id: uid(null, 'subtopic'), name: 'মূল ধাপ', done: false, boxes: tasks.map(k => ({ id: uid(k.id, 'box'), done: k.done, label: k.label })), children: [] }] : [];
      return withLegacy({
        ...t,
        id: uid(t?.id, 'topic'), name: typeof t?.name === 'string' ? t.name : 'নামহীন ধাপ', done: !!t?.done,
        difficulty: normDiff(t?.difficulty),
        track: t?.track === 'pattern' ? 'pattern' : 'book',
        nodeId: typeof t?.nodeId === 'string' ? t.nodeId : null,
        patternId: typeof t?.patternId === 'string' ? t.patternId : null,
        category: typeof t?.category === 'string' ? t.category : '',
        editionYear: typeof t?.editionYear === 'number' ? t.editionYear : null,
        viaWeeklyEntryId: typeof t?.viaWeeklyEntryId === 'string' ? t.viaWeeklyEntryId : null,
        boxes: Array.isArray(t?.boxes) ? t.boxes.map(box) : [], subtopics, tasks
      }, t?.id);
    }) : []
  }, s?.id));
}

/* ---------- whole workspace ---------- */
const KNOWN = ['activeRoutineId', 'activeMonthId', 'months', 'weeks', 'checklist', 'exams', 'guardianRoom'];

export function createWorkspace(routine, idgen = makeId, now = new Date()) {
  const keys = newWeekKeys(idgen);
  return {
    activeRoutineId: routine.id, activeMonthId: 'month-1',
    months: [{ id: 'month-1', name: MONTHS_BN[now.getMonth()], weeks: keys }],
    weeks: Object.fromEntries(keys.map(k => [k, entriesFromRoutine(routine, idgen)])),
    checklist: [], exams: []
  };
}

// Returns { data, extra, notes }. Never throws on odd input; every repair is recorded in notes.
export function normalizeWorkspace(raw, routines, { idgen = makeId, now = new Date() } = {}) {
  const notes = [];
  if (!isObj(raw)) { notes.push({ code: 'workspace-not-object' }); return { data: createWorkspace(routines[0], idgen, now), extra: {}, notes }; }
  const extra = Object.fromEntries(Object.entries(raw).filter(([k]) => !KNOWN.includes(k)));

  const weeksIn = isObj(raw.weeks) ? raw.weeks : {};
  if (raw.weeks !== undefined && !isObj(raw.weeks)) notes.push({ code: 'weeks-not-object' });
  const weeks = {};
  for (const [key, list] of Object.entries(weeksIn)) {
    if (!Array.isArray(list)) { notes.push({ code: 'week-not-array', week: key }); weeks[key] = []; continue; }
    const seen = new Set();
    weeks[key] = list.map(e => fixEntry(e, notes)).filter(Boolean).map(e => {
      if (typeof e.id === 'string' && e.id && !seen.has(e.id)) { seen.add(e.id); return e; }
      const fresh = idgen('entry'); seen.add(fresh);
      notes.push({ code: 'duplicate-entry-id', week: key, id: e.id });
      return { ...e, id: fresh, ...(e.id ? { legacyId: e.id } : {}) };
    });
  }

  const routine = routines.find(r => r.id === raw.activeRoutineId) || routines[0];
  if (raw.activeRoutineId !== routine.id) notes.push({ code: 'active-routine-reset', was: raw.activeRoutineId ?? null });

  let monthsIn = Array.isArray(raw.months) ? raw.months.filter(isObj) : [];
  if (!monthsIn.length) { monthsIn = [{ id: 'month-1', name: MONTHS_BN[now.getMonth()], weeks: Object.keys(weeks) }]; notes.push({ code: 'months-created' }); }
  const monthIds = new Set();
  const months = monthsIn.map((m, i) => {
    let id = typeof m.id === 'string' && m.id ? m.id : idgen('month');
    if (monthIds.has(id)) { notes.push({ code: 'duplicate-month-id', id }); id = idgen('month'); }
    monthIds.add(id);
    const keep = (Array.isArray(m.weeks) ? m.weeks : []).filter(k => typeof k === 'string' && weeks[k]);
    if ((m.weeks || []).length !== keep.length) notes.push({ code: 'dangling-week-refs-removed', month: id, removed: (m.weeks || []).length - keep.length });
    const out = { ...m, id, name: typeof m.name === 'string' && m.name ? m.name : `মাস ${i + 1}`, weeks: keep };
    if (m.id !== id && m.id) out.legacyId = m.id;
    // pad to five weeks using the active routine (same rule as the old app)
    const missing = Math.max(0, WEEKS_PER_MONTH - out.weeks.length);
    if (missing) {
      const keys = newWeekKeys(idgen, missing);
      keys.forEach(k => { weeks[k] = entriesFromRoutine(routine, idgen); });
      out.weeks = [...out.weeks, ...keys];
      notes.push({ code: 'weeks-padded', month: id, added: missing });
    }
    return out;
  });
  const activeMonthId = months.some(m => m.id === raw.activeMonthId) ? raw.activeMonthId : months[0].id;
  if (activeMonthId !== raw.activeMonthId) notes.push({ code: 'active-month-reset' });

  const data = {
    activeRoutineId: routine.id, activeMonthId, months, weeks,
    checklist: normalizeChecklist(raw.checklist, { idgen, notes }),
    exams: Array.isArray(raw.exams) ? raw.exams : []
  };
  if (raw.exams !== undefined && !Array.isArray(raw.exams)) notes.push({ code: 'exams-not-array' });
  if (isObj(raw.guardianRoom)) data.guardianRoom = raw.guardianRoom;
  return { data, extra, notes };
}

/* ---------- validation + counting ---------- */
export function validateData(d) {
  const problems = [];
  if (!isObj(d)) return ['data is not an object'];
  if (!Array.isArray(d.months) || !d.months.length) problems.push('no months');
  if (!isObj(d.weeks)) problems.push('weeks missing');
  if (!Array.isArray(d.checklist)) problems.push('checklist is not an array');
  if (!Array.isArray(d.exams)) problems.push('exams is not an array');
  if (Array.isArray(d.months) && isObj(d.weeks)) {
    if (!d.months.some(m => m.id === d.activeMonthId)) problems.push('activeMonthId points nowhere');
    d.months.forEach(m => (m.weeks || []).forEach(k => { if (!Array.isArray(d.weeks[k])) problems.push(`month ${m.id} references missing week ${k}`); }));
    Object.entries(d.weeks).forEach(([k, list]) => {
      if (!Array.isArray(list)) return problems.push(`week ${k} is not an array`);
      const ids = new Set(); list.forEach(e => { if (!e || typeof e.id !== 'string' || ids.has(e.id)) problems.push(`week ${k} has a bad or duplicate entry id`); else ids.add(e.id); });
    });
  }
  const seen = new Set();
  const chk = (id, where) => { if (typeof id !== 'string' || !id || seen.has(id)) problems.push(`checklist ${where} has a bad or duplicate id`); else seen.add(id); };
  const walkNode = n => { chk(n.id, 'step'); (n.boxes || []).forEach(b => chk(b.id, 'box')); (n.children || []).forEach(walkNode); };
  (Array.isArray(d.checklist) ? d.checklist : []).forEach(s => { chk(s.id, 'subject'); (s.topics || []).forEach(t => { chk(t.id, 'topic'); (t.boxes || []).forEach(b => chk(b.id, 'box')); (t.subtopics || []).forEach(walkNode); }); });
  return problems;
}

export function countData(d) {
  let nodes = 0, boxes = 0;
  const walk = n => { nodes++; (n.boxes || []).forEach(() => boxes++); (n.children || []).forEach(walk); };
  (d.checklist || []).forEach(s => (s.topics || []).forEach(t => { nodes++; (t.boxes || []).forEach(() => boxes++); (t.subtopics || []).forEach(walk); }));
  return {
    months: (d.months || []).length, weeks: Object.keys(d.weeks || {}).length,
    entries: Object.values(d.weeks || {}).reduce((a, l) => a + l.length, 0),
    subjects: (d.checklist || []).length, steps: nodes, boxes, exams: (d.exams || []).length
  };
}
