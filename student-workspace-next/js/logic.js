// Pure scoring/progress logic. Ported from the old workspace (Stage 0) and differential-tested against the original functions.
const add = (a, b) => ({ done: a.done + b.done, total: a.total + b.total });
const pct = (done, total) => (total ? Math.round((done / total) * 100) : 0);

// A node counts itself as 1 (done if node.done) + its boxes + all descendants.
export function nodeProgress(node) {
  const kids = (node.children || []).reduce((acc, child) => add(acc, nodeProgress(child)), { done: 0, total: 0 });
  const boxes = node.boxes || [];
  return { done: kids.done + boxes.filter(b => b.done).length + (node.done ? 1 : 0), total: kids.total + boxes.length + 1 };
}
export function topicProgress(topic) {
  const subs = (topic.subtopics || []).reduce((acc, n) => add(acc, nodeProgress(n)), { done: 0, total: 0 });
  const boxes = topic.boxes || [];
  return { done: subs.done + boxes.filter(b => b.done).length + (topic.done ? 1 : 0), total: subs.total + boxes.length + 1 };
}
export function subjectProgress(subject) {
  const sum = (subject.topics || []).reduce((acc, t) => add(acc, topicProgress(t)), { done: 0, total: 0 });
  return { ...sum, percent: pct(sum.done, sum.total) };
}
export function checklistProgress(subjects) {
  const sum = (subjects || []).reduce((acc, s) => add(acc, subjectProgress(s)), { done: 0, total: 0 });
  return { ...sum, percent: pct(sum.done, sum.total) };
}

export function subjectTrackBreakdown(subject) {
  let bookDone = 0, bookTotal = 0, patDone = 0, patTotal = 0;
  for (const topic of subject?.topics || []) {
    const p = topicProgress(topic);
    if (topic?.track === 'pattern') {
      patDone += p.done;
      patTotal += p.total;
    } else {
      bookDone += p.done;
      bookTotal += p.total;
    }
  }
  const done = bookDone + patDone;
  const total = bookTotal + patTotal;
  return {
    book: { done: bookDone, total: bookTotal, percent: pct(bookDone, bookTotal) },
    pattern: { done: patDone, total: patTotal, percent: pct(patDone, patTotal) },
    overall: { done, total, percent: pct(done, total) }
  };
}

export function overallTrackBreakdown(subjects) {
  let bookDone = 0, bookTotal = 0, patDone = 0, patTotal = 0;
  for (const s of subjects || []) {
    const b = subjectTrackBreakdown(s);
    bookDone += b.book.done;
    bookTotal += b.book.total;
    patDone += b.pattern.done;
    patTotal += b.pattern.total;
  }
  return {
    book: { done: bookDone, total: bookTotal, percent: pct(bookDone, bookTotal) },
    pattern: { done: patDone, total: patTotal, percent: pct(patDone, patTotal) }
  };
}

// Colour band for any percentage.
export const tone = p => (p >= 80 ? 'green' : p >= 60 ? 'teal' : p >= 40 ? 'amber' : 'red');
// Colour for a single 0-5 rating (null = not rated).
export const ratingTone = v => (v === null || v === undefined ? 'empty' : v <= 1 ? 'red' : v <= 3 ? 'amber' : 'green');
export const ratingRail = v => (v === null || v === undefined ? 0 : v === 0 ? 100 : (v / 5) * 100);

const isRating = v => typeof v === 'number' && Number.isFinite(v);
export function ratingsOf(entries) {
  return (entries || []).flatMap(e => [e.academic, e.homework, e.attention]).filter(isRating);
}
// Mean of all ratings; percent = mean / 5 * 100. `count` 0 means "no ratings yet".
export function scoreOf(entries) {
  const r = ratingsOf(entries);
  const average = r.length ? r.reduce((a, b) => a + b, 0) / r.length : 0;
  return { count: r.length, average, percent: (average / 5) * 100 };
}
// i18n keys. Weekly and exam wording differ at the 40-59 band (kept from the old app).
export function weeklyLabelKey(percent, count) {
  if (!count) return 'result.giveScore';
  return percent >= 80 ? 'result.veryGood' : percent >= 60 ? 'result.good' : percent >= 40 ? 'result.improving' : 'result.needsAttention';
}
export function examLabelKey(percent, totalFull) {
  if (percent >= 80) return 'result.veryGood';
  if (percent >= 60) return 'result.good';
  if (percent >= 40) return 'result.canImprove';
  return totalFull ? 'result.needsAttention' : 'result.addSubjects';
}
export function examSubjectPercent(s) {
  const o = Number(s.obtained) || 0, f = Number(s.full) || 0;
  return { percent: f ? Math.round((o / f) * 100) : 0, exceeds: f > 0 && o > f, hasFull: f > 0 };
}
export function examTotals(exam) {
  const subjects = exam.subjects || [];
  const obtained = subjects.reduce((a, s) => a + (Number(s.obtained) || 0), 0);
  const full = subjects.reduce((a, s) => a + (Number(s.full) || 0), 0);
  return { obtained, full, percent: full ? Math.round((obtained / full) * 100) : 0 };
}
// An exam is "complete" only when every subject has a positive full mark and an entered mark not above it.
export function examIsComplete(exam) {
  const subjects = exam.subjects || [];
  return subjects.length > 0 && subjects.every(s => Number(s.full) > 0 && s.obtained !== '' && Number(s.obtained) <= Number(s.full));
}
// Guardian-visible updates (newest first) from a workspace's data.
export function guardianUpdates(data) {
  const out = [];
  (data.months || []).forEach(month => (month.weeks || []).forEach((weekKey, weekIndex) => {
    (data.weeks?.[weekKey] || []).filter(e => e.notifyGuardian && (e.statuses || []).some(s => s !== 'homework-not-assigned')).forEach(e =>
      out.push({ id: `${month.id || month.name}:${weekKey}:${e.id}`, monthId: month.id, monthName: month.name, weekKey, weekIndex, day: e.day, subject: e.subject, tags: (e.statuses || []).filter(s => s !== 'homework-not-assigned'), note: e.comment || '' }));
  }));
  return out.reverse();
}
