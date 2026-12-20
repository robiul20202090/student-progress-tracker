#!/usr/bin/env node
// Curriculum converter: five Markdown sources (Ebtedayee classes 1-5) -> data/curriculum/ibtedayee/class-N.json
// Zero dependencies (Node 20+).  Usage:  node tools/build-curriculum.mjs [--src DIR] [--out DIR] [--known FILE] [--strict-structure]
// Rules: printed text is kept byte-for-byte; the only edits are trimming whitespace and removing an inline "⚠️ uncertain" marker
// (its words go to flagNote). Automatic checks only ADD flags/review-queue entries; they never change data.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const DATA_VERSION = '2026-10-r1';
export const CURRICULUM = 'ibtedayee';
export const STREAM_PARENT_CURRICULUM = {
  ibtedayee: 'madrasa',
  dakhil: 'madrasa',
  general: 'general',
  english_version: 'english_version'
};
export const FLAGS = ['uncertain', 'truncated', 'page-order', 'duplicate-number', 'empty-title', 'unclassified-kind', 'mixed-digits', 'needs-photo-check'];

/* ------------------------------------------------------------------ small helpers */
// Bengali য় ড় ঢ় can be stored as one character or as two; the sources mix both. Matching must accept both,
// but printed text is never normalised (it is kept byte-for-byte).
const F = s => s.normalize('NFC');
const bn = src => F(src).replace(/\u09AF\u09BC/g, '(?:\\u09DF|\\u09AF\\u09BC)').replace(/\u09A1\u09BC/g, '(?:\\u09DC|\\u09A1\\u09BC)').replace(/\u09A2\u09BC/g, '(?:\\u09DD|\\u09A2\\u09BC)');
const foldKeys = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [F(k), v]));
const foldSet = a => new Set(a.map(F));
const DIGITS = /[০-৯0-9٠-٩۰-۹]/;
const toLatinDigits = s => s.replace(/[০-৯]/g, d => '০১২৩৪৫৬৭৮৯'.indexOf(d)).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
const scriptsIn = s => new Set([/[০-৯]/.test(s) && 'bn', /[0-9]/.test(s) && 'latin', /[٠-٩]/.test(s) && 'arabic-indic', /[۰-۹]/.test(s) && 'persian'].filter(Boolean));
const isDash = s => s === '' || /^(—|–|-{1,3}|—{1,2})$/.test(s);
const collapse = s => s.replace(/\s+/g, ' ').trim();
const ORD_WORDS = foldKeys({ 'প্রথম': 1, 'দ্বিতীয়': 2, 'তৃতীয়': 3, 'চতুর্থ': 4, 'পঞ্চম': 5, 'ষষ্ঠ': 6, 'সপ্তম': 7, 'অষ্টম': 8, 'নবম': 9, 'দশম': 10 });
const ORD = bn('(?:[০-৯0-9]+(?:ম|য়|র্থ|ষ্ঠ|ই|তম)?|প্রথম|দ্বিতীয়|তৃতীয়|চতুর্থ|পঞ্চম|ষষ্ঠ|সপ্তম|অষ্টম|নবম|দশম)');
const BN_KINDS_RE = bn('অধ্যায়|পরিচ্ছেদ|পাঠ');
const AR_KINDS = ['الفصل الدراسي', 'الدرس', 'الباب', 'الفصل'];
const KIND_LETTER = foldKeys({ 'Unit': 'u', 'Lesson': 'l', 'পাঠ': 'l', 'الدرس': 'l', 'অধ্যায়': 'ch', 'পরিচ্ছেদ': 's', 'الباب': 'b', 'الفصل': 'f', 'الفصل الدراسي': 'sem' });
const TYPE_RANK = foldKeys({ 'অধ্যায়': 1, 'পরিচ্ছেদ': 2, 'পাঠ': 3 });
const KIND_FROM_HEADER = foldKeys({ 'পাঠ': 'পাঠ', 'পাঠ নং': 'পাঠ', 'অধ্যায়': 'অধ্যায়', 'Lesson': 'Lesson', 'Unit': 'Unit', 'الدرس': 'الدرس', 'Lesson / الدرس': 'الدرس' });
const SKIP_HEADINGS = foldSet(['সূচিপত্র', 'Contents', 'Book List', 'পাঠ্যবইগুলোর কনটেন্ট / সূচিপত্র ডেটা']);
const TERMINATORS = foldSet(['সমাপনী সারাংশ', 'Closing summary', 'ডেটা-ফিল্ড সারাংশ']);
const EXTRAS_TITLES = foldSet(['নমুনা প্রশ্ন', 'শিক্ষক নির্দেশিকা']);
const SUBJECTS = [
  ['বাংলাদেশ ও বিশ্বপরিচয়', 'bgs'], ['Bangladesh & Global Studies', 'bgs'],
  ['বাংলা ১ম', 'bangla'], ['বাংলা সাহিত্য', 'bangla'], ['আমার বাংলা', 'bangla'], ['সাহিত্য কণিকা', 'bangla'],
  ['বাংলা ২য়', 'bangla'], ['বাংলা ব্যাকরণ', 'bangla'], ['Bangla 1st', 'bangla'], ['Bangla 2nd', 'bangla'], ['Bangla', 'bangla'],
  ['English For Today', 'english'], ['English for Today', 'english'], ['English 1st', 'english'], ['English Grammar', 'english'], ['English 2nd', 'english'], ['English', 'english'],
  ['উচ্চতর গণিত', 'higher-math'], ['Higher Math', 'higher-math'],
  ['গণিত', 'math'], ['Mathematics', 'math'],
  ['পদার্থবিজ্ঞান', 'physics'], ['Physics', 'physics'],
  ['রসায়ন', 'chemistry'], ['Chemistry', 'chemistry'],
  ['জীববিজ্ঞান', 'biology'], ['Biology', 'biology'],
  ['বিজ্ঞান', 'science'], ['Science', 'science'],
  ['তথ্য ও যোগাযোগ প্রযুক্তি', 'ict'], ['ICT', 'ict'],
  ['ইসলামের ইতিহাস', 'islamic-history'], ['Islamic History', 'islamic-history'],
  ['ইতিহাস', 'history'], ['History', 'history'],
  ['ভূগোল', 'geography'], ['Geography', 'geography'],
  ['অর্থনীতি', 'economics'], ['Economics', 'economics'],
  ['পৌরনীতি', 'civics'], ['Civics', 'civics'],
  ['হিসাববিজ্ঞান', 'accounting'], ['Accounting', 'accounting'],
  ['ব্যবসায় উদ্যোগ', 'business-ent'], ['Business Entrepreneurship', 'business-ent'],
  ['ফিন্যান্স', 'finance'], ['Finance', 'finance'],
  ['কুরআন', 'quran-tajweed'], ['তাজভীদ', 'quran-tajweed'], ['Quran', 'quran-tajweed'],
  ['হাদিস', 'hadith'], ['Hadith', 'hadith'],
  ['আকাইদ', 'aqidah-fiqh'], ['ফিকহ', 'aqidah-fiqh'], ['ইসলাম ও নৈতিক', 'aqidah-fiqh'], ['ধর্ম ও নৈতিক', 'aqidah-fiqh'], ['Religion & Moral', 'aqidah-fiqh'],
  ['আরাবিয়্যাহ', 'arabic'], ['আরবি', 'arabic'], ['Arabic', 'arabic']
];
const subjectKeyOf = title => (SUBJECTS.find(([k]) => F(title).toLowerCase().includes(F(k).toLowerCase())) || [])[1] || null;

class BuildError extends Error {}
const fail = msg => { throw new BuildError(msg); };

/* ------------------------------------------------------------------ Class 1 normaliser (plain-text tables -> pipe tables) */
// Display width as pandoc lays columns out: combining marks (Mn/Me/Cf) take no column.
const zeroWidth = ch => /\p{Mn}|\p{Me}|\p{Cf}/u.test(ch);
function splitByColumns(line, groups) {
  const cells = groups.map(() => '');
  let col = 0;
  for (const ch of line) {
    const w = zeroWidth(ch) ? 0 : 1;
    let k = 0;
    while (k < groups.length - 1 && col > groups[k].end) k++;
    cells[k] += ch;
    col += w;
  }
  return cells.map(c => c.trim());
}
export function normalizeSimpleTables(text) {
  const lines = text.split('\n'), out = [], diff = [];
  let i = 0, tables = 0;
  const isSep = l => /^\s{0,6}-{2,}(?:\s+-{2,})+\s*$/.test(l);
  while (i < lines.length) {
    const line = lines[i];
    if (isSep(line) && out.length && out[out.length - 1].trim() !== '') {
      const header = out.pop();
      const groups = [...line.matchAll(/-+/g)].map(m => ({ start: m.index, end: m.index + m[0].length - 1 }));
      const headerCells = splitByColumns(header, groups);
      const piped = cells => '| ' + cells.join(' | ') + ' |';
      const newLines = [piped(headerCells), '|' + groups.map(() => '---').join('|') + '|'];
      diff.push({ removed: header, added: newLines[0] }, { removed: line, added: newLines[1] });
      i++;
      while (i < lines.length && lines[i].trim() !== '' && !/^\s*-{3,}\s*$/.test(lines[i])) {
        const cells = splitByColumns(lines[i], groups); const row = piped(cells);
        newLines.push(row); diff.push({ removed: lines[i], added: row }); i++;
      }
      out.push(...newLines); tables++;
      continue;
    }
    out.push(line); i++;
  }
  return { text: out.join('\n'), diff, tables };
}

/* ------------------------------------------------------------------ Markdown -> events */
const splitRow = l => l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim());
const isSepRow = l => /^\|[\s:|-]+\|$/.test(l.trim()) && l.includes('-');

function parseEvents(text) {
  const lines = text.split('\n'), ev = [];
  for (let i = 0; i < lines.length;) {
    const l = lines[i];
    let m;
    if ((m = l.match(/^(#{1,6})\s+(.*?)\s*$/))) { ev.push({ t: 'heading', level: m[1].length, text: m[2], line: i + 1 }); i++; continue; }
    if (l.startsWith('|')) {
      const block = []; const start = i;
      while (i < lines.length && lines[i].startsWith('|')) { block.push(lines[i]); i++; }
      if (block.length >= 2 && isSepRow(block[1])) ev.push({ t: 'table', header: splitRow(block[0]), rows: block.slice(2).map(splitRow), line: start + 1 });
      else ev.push({ t: 'orphan', rows: block.map(splitRow), line: start + 1 });
      continue;
    }
    if (l.startsWith('>')) {
      const q = []; const start = i;
      while (i < lines.length && lines[i].startsWith('>')) { q.push(lines[i].replace(/^>\s?/, '')); i++; }
      ev.push({ t: 'note', text: collapse(q.join(' ').replace(/\*\*/g, '')), line: start + 1 }); continue;
    }
    if ((m = l.match(/^\*\*সূচিপত্রের কাঠামো:\*\*\s*(.*)$/))) { ev.push({ t: 'structure', text: collapse(m[1]), line: i + 1 }); i++; continue; }
    i++;
  }
  return ev;
}

/* ------------------------------------------------------------------ cells -> node fields */
function pageOf(cell) {
  return isDash(cell) ? null : cell;
}
// Inline "⚠️ uncertain ..." marker, with or without brackets, at the end of a cell.
function stripMarker(cell) {
  const m = cell.match(/\s*\[?\s*⚠️?\s*([^\]]*?)\s*\]?\s*$/u);
  if (!m || !cell.includes('⚠')) return { text: cell, note: null };
  return { text: cell.slice(0, m.index).trim(), note: m[1].trim() || 'uncertain' };
}
// "প্রথম অধ্যায়" / "১ম পাঠ" / "অধ্যায় ১" / "Unit-1 Title" / "الدرس الأول" -> {kind, number, rest}
function parseUnit(text) {
  let m;
  if ((m = text.match(/^(Unit|Lesson)[-\s]*(\d+)(?:\s+(.*))?$/))) return { kind: m[1], number: m[2], rest: m[3] || '', label: text.slice(0, text.length - (m[3] || '').length).trim() };
  if ((m = text.match(new RegExp(`^(${BN_KINDS_RE})[-\\s]*(${ORD})$`)))) return { kind: m[1], number: m[2], rest: '', label: text };
  if ((m = text.match(new RegExp(`^(${ORD})\\s+(${BN_KINDS_RE})$`)))) return { kind: m[2], number: m[1], rest: '', label: text };
  for (const k of AR_KINDS) if (text.startsWith(k + ' ')) return { kind: k, number: text.slice(k.length + 1).trim(), rest: '', label: text };
  if (new RegExp(`^${ORD}$`).test(text) && !/^[০-৯0-9]+$/.test(text)) return { kind: null, number: text, rest: '', label: text };
  return null;
}
function parseHeading(text) {
  const parts = text.split(/\s+(?:---|—|–)\s+/);
  if (parts.length >= 2) {
    const left = parseUnit(parts[0].trim()); const title = parts.slice(1).join(' — ').trim();
    return left ? { kind: left.kind, number: left.label, title } : { title: text };
  }
  const u = parseUnit(text);
  if (u) return { kind: u.kind, number: u.label, title: u.rest || text };
  return { title: text };
}

/* ------------------------------------------------------------------ tables -> rows */
function roleMap(header) {
  const n = header.length, h = header.map(collapse);
  if (isExtrasHeader(h)) return { kind: 'extras', title: 0, page: n - 1 };
  if (n === 4 && /ক্রমিক/.test(h[0])) return { kind: 'type', seq: 0, type: 1, title: 2, page: 3 };
  if (n === 3) return { kind: 'standard', number: 0, title: 1, page: 2, numberHeader: h[0] };
  if (n === 2) return { kind: 'plain', title: 0, page: 1 };
  fail(`unrecognised table header: ${JSON.stringify(header)}`);
}
const isExtrasHeader = h => h.length === 2 && /^(অংশ|অতিরিক্ত)/.test(h[0]);

function makeNode(fields, line) {
  const node = { _line: line, kind: fields.kind ?? null, number: fields.number ?? null, title: fields.title, page: fields.page ?? null, children: [], flags: [], seq: fields.seq ?? null, flagNote: null };
  return node;
}
function rowToNode(role, cells, line) {
  if (cells.length !== (role.kind === 'type' ? 4 : role.kind === 'standard' ? 3 : 2)) fail(`line ${line}: row has ${cells.length} cells, expected by header`);
  let titleCell = cells[role.title], pageCell = cells[role.page]; const notes = [];
  for (const [which, cell] of [['title', titleCell], ['page', pageCell]]) {
    const s = stripMarker(cell); if (s.note !== null) { notes.push(s.note); if (which === 'title') titleCell = s.text; else pageCell = s.text; }
  }
  const node = makeNode({ title: titleCell, page: pageOf(pageCell) }, line);
  if (notes.length) { node.flags.push('uncertain'); node.flagNote = notes.join('; '); }
  if (role.kind === 'type') {
    node.seq = isDash(cells[role.seq]) ? null : cells[role.seq];
    const u = parseUnit(cells[role.type]);
    if (u && u.kind && TYPE_RANK[F(u.kind)]) { node.kind = u.kind; node.number = cells[role.type]; }
    else { node._unclassified = true; }
  } else if (role.kind === 'standard') {
    const raw = cells[role.number]; const hk = KIND_FROM_HEADER[F(role.numberHeader)] || null;
    if (!isDash(raw)) {
      const u = parseUnit(raw);
      if (u && u.kind && new RegExp(`^(?:Unit|Lesson|${BN_KINDS_RE})[-\\s]`).test(raw) && !new RegExp(`^(${ORD})\\s+`).test(raw)) { node.kind = u.kind; node.number = raw; } // "পাঠ-১": number kept as printed
      else if (u && u.kind) { node.kind = u.kind; node.number = raw; }
      else { node.kind = hk; node.number = raw; }
    }
  }
  if (/(\.\.\.|…)\s*$/.test(node.title) || node.page === '...' || node.page === '…') node.flags.push('truncated');
  return node;
}

/* ------------------------------------------------------------------ build one book */
function buildBooks(events, classNo, report) {
  const books = []; let book = null, stack = [], role = null;
  const startBook = (num, title) => { book = { number: num, title, subjectKey: subjectKeyOf(title), structure: null, notes: [], roots: [], extras: [], rowsParsed: 0, rowNodes: 0, merged: 0, headings: [], skipped: [] }; books.push(book); stack = []; role = null; };
  const attach = node => { const parent = stack.length ? stack[stack.length - 1].node : null; (parent ? parent.children : book.roots).push(node); return parent; };
  for (const e of events) {
    if (e.t === 'heading') {
      const bm = e.level === 1 && e.text.match(/^([০-৯0-9]+)\.\s+(.+)$/);
      if (bm) { startBook(bm[1], bm[2].trim()); continue; }
      if (TERMINATORS.has(F(e.text))) { book = null; continue; }
      if (!book) continue;
      if (SKIP_HEADINGS.has(F(e.text))) { book.skipped.push(e.text); continue; }
      const level = e.level === 1 ? 2 : e.level; // an unnumbered "#" heading continues the book as a sibling of the "##" groups
      const p = parseHeading(e.text); const node = makeNode(p, e.line); node._heading = e.text; node._level = level;
      while (stack.length && stack[stack.length - 1].level >= level) stack.pop();
      attach(node); stack.push({ level, node }); book.headings.push(e.text);
      if (e.level === 1) report.notes.push({ class: classNo, book: book.subjectKey, note: `unnumbered level-1 heading "${e.text}" treated as level 2 (formatting only)` });
      continue;
    }
    if (!book) continue;
    if (e.t === 'structure') { if (!book.structure) book.structure = e.text; else book.notes.push(`second structure line: ${e.text}`); continue; }
    if (e.t === 'note') { book.notes.push(e.text); continue; }
    if (e.t === 'table' || e.t === 'orphan') {
      if (e.t === 'table') role = roleMap(e.header);
      if (!role) fail(`line ${e.line}: rows without a table header`);
      const parentNode = stack.length ? stack[stack.length - 1].node : null;
      const typeStack = [];
      for (const [k, cells] of e.rows.entries()) {
        const line = e.line + (e.t === 'table' ? k + 2 : k);
        if (cells.length !== (role.kind === 'type' ? 4 : role.kind === 'standard' ? 3 : 2)) fail(`class ${classNo} line ${line}: ${cells.length} cells`);
        book.rowsParsed++;
        const node = rowToNode(role, cells, line);
        if (role.kind === 'extras' || (!node.number && !node.kind && !node.seq && EXTRAS_TITLES.has(F(node.title))) || node._unclassified) {
          node.flags.push('unclassified-kind'); book.extras.push(node); book.rowNodes++; continue;
        }
        if (role.kind === 'type') {
          const rank = TYPE_RANK[F(node.kind)];
          // heading + first chapter row are the same thing printed twice: merge into the heading node
          if (rank === 1 && parentNode && parentNode._heading && !typeStack.length && F(collapse(parentNode.title)) === F(collapse(node.title)) && parentNode.kind && F(parentNode.kind) === F(node.kind)) {
            parentNode.page = node.page; parentNode.seq = node.seq; parentNode.number = node.number; parentNode.flags.push(...node.flags); parentNode.flagNote = node.flagNote;
            parentNode._merged = true; typeStack.push({ rank, node: parentNode }); book.rowNodes++; book.merged++; continue;
          }
          while (typeStack.length && typeStack[typeStack.length - 1].rank >= rank) typeStack.pop();
          (typeStack.length ? typeStack[typeStack.length - 1].node.children : (parentNode ? parentNode.children : book.roots)).push(node);
          typeStack.push({ rank, node });
        } else {
          (parentNode ? parentNode.children : book.roots).push(node);
        }
        book.rowNodes++;
      }
      continue;
    }
  }
  return books;
}

/* ------------------------------------------------------------------ ids, flags, checks */
function segmentFor(node, pos) {
  let digits = null;
  if (node.number) {
    const m = node.number.match(/[০-৯0-9٠-٩۰-۹]+/);
    if (m) digits = String(parseInt(toLatinDigits(m[0]), 10));
    else { const w = node.number.split(/\s+/).map(F).find(t => ORD_WORDS[t]); if (w) digits = String(ORD_WORDS[w]); }
  }
  if (digits === null || digits === 'NaN') return `p${pos}`;
  const letter = (node.kind && KIND_LETTER[F(node.kind)]) || (node.kind ? 'x' : (node._heading ? 'g' : 'n'));
  return `${letter}${digits}`;
}
function assignIds(siblings, prefix) {
  const used = new Map();
  siblings.forEach((n, i) => { const seg = segmentFor(n, i + 1); n._seg = seg; (used.get(seg) || used.set(seg, []).get(seg)).push(n); });
  for (const group of used.values()) {
    if (group.length > 1) group.forEach((n, k) => { if (k > 0) n._seg += '-' + String.fromCharCode(97 + k); if (!n.flags.includes('duplicate-number')) n.flags.push('duplicate-number'); });
  }
  siblings.forEach(n => { n.id = `${prefix}-${n._seg}`; assignIds(n.children, n.id); });
}
const leavesOf = nodes => (nodes || []).flatMap(n => (Array.isArray(n.children) && n.children.length ? leavesOf(n.children) : [n]));
const depthOf = nodes => (Array.isArray(nodes) && nodes.length ? 1 + Math.max(...nodes.map(n => depthOf(n.children))) : 0);
const firstNumber = page => { const m = page && page.match(/[০-৯0-9٠-٩۰-۹]+/); return m ? parseInt(toLatinDigits(m[0]), 10) : null; };

const UNIT_WORDS = ['অধ্যায়', 'পরিচ্ছেদ', 'পাঠ', 'Unit', 'Lesson', 'الدرس', 'الباب', 'الفصل الدراسي', 'বিষয়ক্ষেত্র', 'বিভাগ', 'বিষয়শ্রেণি', 'সেমিস্টার', 'Semester'];
export function structureLevels(lineRaw) {
  const line = F(lineRaw);
  const segs = line.split(/→|->/).map(s => s.trim()).filter(Boolean);
  let levels = 0;
  for (const s of segs) {
    if (/পৃষ্ঠা|Page|الصفحة/.test(s) || /শিরোনাম|[Tt]itle|বিষয়বস্তু|الموضوع/.test(s) || /^বিষয়$/.test(s)) continue;
    let rest = s; for (const w of [...UNIT_WORDS].map(F).sort((a, b) => b.length - a.length)) { const re = new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'); const c = (rest.match(re) || []).length; levels += c; rest = rest.replace(re, ' '); }
  }
  return levels;
}

function checks(book, classNo, queue) {
  // page order across leaves (ranges compare by their first number)
  let prev = null, prevLeaf = null;
  // follow the PRINTED order (source line), not the order after unclassified rows were moved to the end
  for (const leaf of [...leavesOf(book.nodes)].sort((a, b) => a._line - b._line)) {
    const p = firstNumber(leaf.page);
    if (p !== null) {
      if (prev !== null && p < prev && !leaf.flags.includes('page-order')) { leaf.flags.push('page-order'); leaf._reasons = [...(leaf._reasons || []), `page ${leaf.page} is lower than the previous leaf's page ${prevLeaf.page}`]; }
      prev = p; prevLeaf = leaf;
    }
  }
  const walk = (nodes, trail) => nodes.forEach(n => {
    if (n.title.trim() === '' || isDash(n.title)) { n.flags.push('empty-title'); }
    for (const field of ['number', 'page']) if (n[field] && scriptsIn(n[field]).size > 1) { if (!n.flags.includes('mixed-digits')) n.flags.push('mixed-digits'); n._reasons = [...(n._reasons || []), `${field} mixes digit scripts: ${n[field]}`]; }
    walk(n.children, [...trail, n]);
  });
  walk(book.nodes, []);
}

/* ------------------------------------------------------------------ known issues (hand-listed, read from JSON) */
function applyKnownIssues(allBooks, issues) {
  const applied = [];
  for (const issue of issues) {
    const targets = allBooks.filter(x => x.classNo === issue.class && (issue.subjectKey === '*' || x.subjectKey === issue.subjectKey));
    if (!targets.length) fail(`known issue ${issue.id}: no such book (class ${issue.class}, ${issue.subjectKey})`);
    if (issue.bookLevel) { applied.push({ id: issue.id, class: issue.class, book: issue.subjectKey, matched: 0, note: issue.note, nodeIds: [] }); continue; }
    const w = issue.where || {}; const eq = (a, b) => a !== undefined && a !== null && F(a) === F(b);
    const hits = [];
    const visit = (nodes, trail) => nodes.forEach(n => {
      const ok = (w.titleEquals === undefined || eq(n.title, w.titleEquals)) && (w.seq === undefined || n.seq === w.seq) && (w.seqIn === undefined || w.seqIn.includes(n.seq))
        && (w.number === undefined || n.number === w.number) && (w.page === undefined || n.page === w.page) && (w.pageIn === undefined || w.pageIn.includes(n.page))
        && (w.parentTitleEquals === undefined || (trail.length > 0 && eq(trail[trail.length - 1].title, w.parentTitleEquals)))
        && (w.rootChild === undefined || trail.length === 0) && (w.hasFlag === undefined || n.flags.includes(w.hasFlag));
      if (ok) hits.push(n);
      visit(n.children, [...trail, n]);
    });
    targets.forEach(b => visit(b.nodes, []));
    if (hits.length === 0) fail(`known issue ${issue.id} matched nothing — the source text may have changed; update tools/known-issues.json`);
    if (issue.expectCount !== undefined && hits.length !== issue.expectCount) fail(`known issue ${issue.id}: expected ${issue.expectCount} match(es), found ${hits.length}`);
    hits.forEach(n => { if (issue.flag !== false && !n.flags.includes('needs-photo-check')) n.flags.push('needs-photo-check'); (n._known = n._known || []).push({ id: issue.id, note: issue.note }); });
    applied.push({ id: issue.id, class: issue.class, book: issue.subjectKey, matched: hits.length, flagged: issue.flag !== false, note: issue.note, nodeIds: hits.map(h => h.id) });
  }
  return applied;
}

/* ------------------------------------------------------------------ output shaping */
const FLAG_ORDER = new Map(FLAGS.map((f, i) => [f, i]));
function publicNode(n) {
  const o = { id: n.id };
  if (n.kind) o.kind = n.kind;
  if (n.number) o.number = n.number;
  if (n.seq) o.seq = n.seq;
  o.title = n.title; o.page = n.page;
  if (n.children.length) o.children = n.children.map(publicNode);
  const flags = [...new Set(n.flags)].sort((a, b) => FLAG_ORDER.get(a) - FLAG_ORDER.get(b));
  if (flags.length) o.flags = flags;
  if (n.flagNote) o.flagNote = n.flagNote;
  return o;
}
const pathTitles = (nodes, id, trail = []) => { for (const n of nodes) { if (n.id === id) return [...trail, n.title]; const r = pathTitles(n.children, id, [...trail, n.title]); if (r) return r; } return null; };

/* ------------------------------------------------------------------ main build */
export function buildBaselineSkeletons(outDir) {
  const baselineVersion = '2026-12-r1';
  const defs = [];
  const mkBook = (prefix, cls, subjectKey, bookTitle, groups = null, paper = null, customSlug = null) => ({
    id: `${prefix}-c${cls}-${customSlug || (paper ? `${subjectKey}-${paper}` : subjectKey)}`,
    subjectKey,
    bookTitle,
    ...(paper ? { paper } : {}),
    ...(groups ? { groups } : {}),
    structure: 'অধ্যায় → অনুশীলনী / পাঠ',
    maxDepth: 2,
    placeholder: true,
    nodes: [
      {
        id: `${prefix}-c${cls}-${customSlug || (paper ? `${subjectKey}-${paper}` : subjectKey)}-ch1`,
        kind: 'অধ্যায়',
        number: '১',
        title: `${bookTitle} — অধ্যায়/পাঠ সূচিপত্র (২০২৭ বই আপডেটের জন্য প্রস্তুত)`,
        page: null,
        children: []
      }
    ]
  });

  const detailedRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), 'sources', 'detailed');
  const addSpec = (stream, curriculum, classesList, builderFn) => {
    const classEntries = [];
    for (const cls of classesList) {
      const detailedFile = path.join(detailedRoot, stream, `class-${cls}.json`);
      const detailed = fs.existsSync(detailedFile)
        ? JSON.parse(fs.readFileSync(detailedFile, 'utf8'))
        : null;
      const books = (detailed && Array.isArray(detailed.books) && detailed.books.length)
        ? detailed.books
        : builderFn(cls);
      const isPlaceholder = detailed ? Boolean(detailed.placeholder) : true;
      const rel = `${stream}/class-${cls}.json`;
      const doc = {
        schema: 1,
        dataVersion: (detailed && detailed.dataVersion) || baselineVersion,
        curriculum: (detailed && detailed.curriculum) || curriculum,
        stream: (detailed && detailed.stream) || stream,
        academicYear: (detailed && detailed.academicYear) || 2026,
        classNo: (detailed && detailed.classNo) || cls,
        placeholder: isPlaceholder,
        ...(detailed && detailed.source ? { source: detailed.source } : {}),
        ...(detailed && detailed.notes ? { notes: detailed.notes } : {}),
        books
      };
      if (outDir) {
        const p = path.join(outDir, rel);
        fs.mkdirSync(path.dirname(p), { recursive: true });
        fs.writeFileSync(p, JSON.stringify(doc, null, 2) + '\n');
      }
      classEntries.push({
        classNo: cls,
        file: rel,
        dataVersion: doc.dataVersion,
        placeholder: isPlaceholder,
        books: books.map(b => ({
          id: b.id,
          subjectKey: b.subjectKey,
          bookTitle: b.bookTitle,
          ...(b.paper ? { paper: b.paper } : {}),
          ...(b.groups ? { groups: b.groups } : {}),
          ...(b.optional ? { optional: true } : {}),
          maxDepth: b.maxDepth,
          leaves: leavesOf(b.nodes || []).length,
          placeholder: b.placeholder ?? isPlaceholder
        }))
      });
    }
    defs.push({
      id: `${stream}-2026`,
      curriculum,
      stream,
      academicYear: 2026,
      dataVersion: baselineVersion,
      status: 'active',
      source: 'bundled',
      classes: classEntries
    });
  };

  addSpec('general', 'general', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], cls => {
    if (cls <= 2) {
      return [
        mkBook('general', cls, 'bangla', 'আমার বাংলা বই'),
        mkBook('general', cls, 'english', 'English for Today'),
        mkBook('general', cls, 'math', 'প্রাথমিক গণিত'),
        mkBook('general', cls, 'aqidah-fiqh', 'ধর্ম ও নৈতিক শিক্ষা')
      ];
    }
    if (cls <= 5) {
      return [
        mkBook('general', cls, 'bangla', 'আমার বাংলা বই'),
        mkBook('general', cls, 'english', 'English for Today'),
        mkBook('general', cls, 'math', 'প্রাথমিক গণিত'),
        mkBook('general', cls, 'science', 'প্রাথমিক বিজ্ঞান'),
        mkBook('general', cls, 'bgs', 'বাংলাদেশ ও বিশ্বপরিচয়'),
        mkBook('general', cls, 'aqidah-fiqh', 'ধর্ম ও নৈতিক শিক্ষা')
      ];
    }
    if (cls <= 8) {
      return [
        mkBook('general', cls, 'bangla', 'সাহিত্য কণিকা / বাংলা ১ম পত্র', null, 1),
        mkBook('general', cls, 'bangla', 'বাংলা ব্যাকরণ ও নির্মিতি (২য় পত্র)', null, 2),
        mkBook('general', cls, 'english', 'English for Today (1st Paper)', null, 1),
        mkBook('general', cls, 'english', 'English Grammar & Composition (2nd Paper)', null, 2),
        mkBook('general', cls, 'math', 'গণিত'),
        mkBook('general', cls, 'science', 'বিজ্ঞান'),
        mkBook('general', cls, 'ict', 'তথ্য ও যোগাযোগ প্রযুক্তি'),
        mkBook('general', cls, 'bgs', 'বাংলাদেশ ও বিশ্বপরিচয়'),
        mkBook('general', cls, 'aqidah-fiqh', 'ধর্ম ও নৈতিক শিক্ষা')
      ];
    }
    return [
      mkBook('general', cls, 'bangla', 'বাংলা সাহিত্য (১ম পত্র)', null, 1),
      mkBook('general', cls, 'bangla', 'বাংলা ভাষার ব্যাকরণ ও নির্মিতি (২য় পত্র)', null, 2),
      mkBook('general', cls, 'english', 'English for Today (1st Paper)', null, 1),
      mkBook('general', cls, 'english', 'English Grammar & Composition (2nd Paper)', null, 2),
      mkBook('general', cls, 'math', 'সাধারণ গণিত'),
      mkBook('general', cls, 'ict', 'তথ্য ও যোগাযোগ প্রযুক্তি'),
      mkBook('general', cls, 'aqidah-fiqh', 'ধর্ম ও নৈতিক শিক্ষা'),
      mkBook('general', cls, 'physics', 'পদার্থবিজ্ঞান', ['science']),
      mkBook('general', cls, 'chemistry', 'রসায়ন', ['science']),
      mkBook('general', cls, 'biology', 'জীববিজ্ঞান', ['science']),
      mkBook('general', cls, 'higher-math', 'উচ্চতর গণিত', ['science']),
      mkBook('general', cls, 'bgs', 'বাংলাদেশ ও বিশ্বপরিচয়', ['general', 'science']),
      mkBook('general', cls, 'history', 'বাংলাদেশের ইতিহাস ও বিশ্বসভ্যতা', ['humanities']),
      mkBook('general', cls, 'geography', 'ভূগোল ও পরিবেশ', ['humanities']),
      mkBook('general', cls, 'economics', 'অর্থনীতি', ['humanities']),
      mkBook('general', cls, 'civics', 'পৌরনীতি ও নাগরিকতা', ['humanities']),
      mkBook('general', cls, 'accounting', 'হিসাববিজ্ঞান', ['business']),
      mkBook('general', cls, 'business-ent', 'ব্যবসায় উদ্যোগ', ['business']),
      mkBook('general', cls, 'finance', 'ফিন্যান্স ও ব্যাংকিং', ['business']),
      mkBook('general', cls, 'science', 'সাধারণ বিজ্ঞান', ['general', 'humanities', 'business'])
    ];
  });

  addSpec('english_version', 'english_version', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], cls => {
    if (cls <= 2) {
      return [
        mkBook('ev', cls, 'bangla', 'আমার বাংলা বই'),
        mkBook('ev', cls, 'english', 'English for Today'),
        mkBook('ev', cls, 'math', 'Elementary Mathematics'),
        mkBook('ev', cls, 'aqidah-fiqh', 'Religion & Moral Education')
      ];
    }
    if (cls <= 5) {
      return [
        mkBook('ev', cls, 'bangla', 'আমার বাংলা বই'),
        mkBook('ev', cls, 'english', 'English for Today'),
        mkBook('ev', cls, 'math', 'Elementary Mathematics'),
        mkBook('ev', cls, 'science', 'Elementary Science'),
        mkBook('ev', cls, 'bgs', 'Bangladesh & Global Studies'),
        mkBook('ev', cls, 'aqidah-fiqh', 'Religion & Moral Education')
      ];
    }
    if (cls <= 8) {
      return [
        mkBook('ev', cls, 'bangla', 'Bangla 1st Paper', null, 1),
        mkBook('ev', cls, 'bangla', 'Bangla 2nd Paper (Grammar)', null, 2),
        mkBook('ev', cls, 'english', 'English for Today (1st Paper)', null, 1),
        mkBook('ev', cls, 'english', 'English Grammar & Composition (2nd Paper)', null, 2),
        mkBook('ev', cls, 'math', 'Mathematics'),
        mkBook('ev', cls, 'science', 'Science'),
        mkBook('ev', cls, 'ict', 'Information & Communication Technology'),
        mkBook('ev', cls, 'bgs', 'Bangladesh & Global Studies'),
        mkBook('ev', cls, 'aqidah-fiqh', 'Religion & Moral Education')
      ];
    }
    return [
      mkBook('ev', cls, 'bangla', 'Bangla Literature (1st Paper)', null, 1),
      mkBook('ev', cls, 'bangla', 'Bangla Grammar & Composition (2nd Paper)', null, 2),
      mkBook('ev', cls, 'english', 'English for Today (1st Paper)', null, 1),
      mkBook('ev', cls, 'english', 'English Grammar & Composition (2nd Paper)', null, 2),
      mkBook('ev', cls, 'math', 'General Mathematics'),
      mkBook('ev', cls, 'ict', 'Information & Communication Technology'),
      mkBook('ev', cls, 'aqidah-fiqh', 'Religion & Moral Education'),
      mkBook('ev', cls, 'physics', 'Physics', ['science']),
      mkBook('ev', cls, 'chemistry', 'Chemistry', ['science']),
      mkBook('ev', cls, 'biology', 'Biology', ['science']),
      mkBook('ev', cls, 'higher-math', 'Higher Mathematics', ['science']),
      mkBook('ev', cls, 'bgs', 'Bangladesh & Global Studies', ['general', 'science']),
      mkBook('ev', cls, 'history', 'History of Bangladesh & World Civilization', ['humanities']),
      mkBook('ev', cls, 'geography', 'Geography & Environment', ['humanities']),
      mkBook('ev', cls, 'economics', 'Economics', ['humanities']),
      mkBook('ev', cls, 'civics', 'Civics & Citizenship', ['humanities']),
      mkBook('ev', cls, 'accounting', 'Accounting', ['business']),
      mkBook('ev', cls, 'business-ent', 'Business Entrepreneurship', ['business']),
      mkBook('ev', cls, 'finance', 'Finance & Banking', ['business']),
      mkBook('ev', cls, 'science', 'General Science', ['general', 'humanities', 'business'])
    ];
  });

  addSpec('dakhil', 'madrasa', [6, 7, 8, 9, 10], cls => {
    if (cls <= 8) {
      return [
        mkBook('dakhil', cls, 'quran-tajweed', 'কুরআন মাজীদ ও তাজভীদ'),
        mkBook('dakhil', cls, 'aqidah-fiqh', 'আকাইদ ও ফিকহ'),
        mkBook('dakhil', cls, 'arabic', 'আল-লুগাতুল আরাবিয়্যাহ (১ম পত্র)', null, 1),
        mkBook('dakhil', cls, 'arabic', 'কাওয়াইদুল লুগাতিল আরাবিয়্যাহ (২য় পত্র)', null, 2),
        mkBook('dakhil', cls, 'bangla', 'বাংলা ১ম পত্র', null, 1),
        mkBook('dakhil', cls, 'bangla', 'বাংলা ২য় পত্র (ব্যাকরণ)', null, 2),
        mkBook('dakhil', cls, 'english', 'English for Today (1st Paper)', null, 1),
        mkBook('dakhil', cls, 'english', 'English Grammar & Composition (2nd Paper)', null, 2),
        mkBook('dakhil', cls, 'math', 'গণিত'),
        mkBook('dakhil', cls, 'science', 'বিজ্ঞান'),
        mkBook('dakhil', cls, 'ict', 'তথ্য ও যোগাযোগ প্রযুক্তি'),
        mkBook('dakhil', cls, 'bgs', 'বাংলাদেশ ও বিশ্বপরিচয়')
      ];
    }
    return [
      mkBook('dakhil', cls, 'quran-tajweed', 'কুরআন মাজীদ ও তাজভীদ'),
      mkBook('dakhil', cls, 'hadith', 'হাদিস শরীফ'),
      mkBook('dakhil', cls, 'aqidah-fiqh', 'আকাইদ ও ফিকহ'),
      mkBook('dakhil', cls, 'arabic', 'আরবি ১ম পত্র', null, 1),
      mkBook('dakhil', cls, 'arabic', 'আরবি ২য় পত্র (নাহু–সরফ)', null, 2),
      mkBook('dakhil', cls, 'bangla', 'বাংলা সাহিত্য (১ম পত্র)', null, 1),
      mkBook('dakhil', cls, 'bangla', 'বাংলা ভাষার ব্যাকরণ (২য় পত্র)', null, 2),
      mkBook('dakhil', cls, 'english', 'English for Today (1st Paper)', null, 1),
      mkBook('dakhil', cls, 'english', 'English Grammar & Composition (2nd Paper)', null, 2),
      mkBook('dakhil', cls, 'math', 'গণিত'),
      mkBook('dakhil', cls, 'ict', 'তথ্য ও যোগাযোগ প্রযুক্তি'),
      mkBook('dakhil', cls, 'physics', 'পদার্থবিজ্ঞান', ['science']),
      mkBook('dakhil', cls, 'chemistry', 'রসায়ন', ['science']),
      mkBook('dakhil', cls, 'biology', 'জীববিজ্ঞান', ['science']),
      mkBook('dakhil', cls, 'higher-math', 'উচ্চতর গণিত', ['science']),
      mkBook('dakhil', cls, 'islamic-history', 'ইসলামের ইতিহাস', ['general', 'muzabbid']),
      mkBook('dakhil', cls, 'civics', 'পৌরনীতি ও নাগরিকতা', ['general']),
      mkBook('dakhil', cls, 'tajweed', 'তাজভীদ নসর ও নজম', ['muzabbid'])
    ];
  });

  return defs;
}

export function build({ srcDir, outDir, knownPath, strictStructure = false, classes = [1, 2, 3, 4, 5], stream = CURRICULUM, dataVersion = DATA_VERSION, academicYear = 2026, seedBaselines = true, sourceFiles = null, quiet = false }) {
  const known = knownPath && fs.existsSync(knownPath) ? JSON.parse(fs.readFileSync(knownPath, 'utf8')).issues : [];
  const report = { notes: [], normalise: {}, books: [] }; const allBooks = [];
  for (const classNo of classes) {
    const file = sourceFiles?.[classNo] || path.join(srcDir, `class-${classNo}.md`);
    let text = fs.readFileSync(file, 'utf8');
    const norm = normalizeSimpleTables(text);
    if (norm.tables > 0) { report.normalise[classNo] = { tables: norm.tables, changedLines: norm.diff.length }; report.normaliseDiff = report.normaliseDiff || {}; report.normaliseDiff[classNo] = norm.diff; text = norm.text; }
    const books = buildBooks(parseEvents(text), classNo, report);
    for (const b of books) {
      if (!b.subjectKey) fail(`class ${classNo}: cannot map book "${b.title}" to a subject key`);
      const roots = [...b.roots, ...b.extras];
      if (b.rowNodes !== b.rowsParsed) fail(`class ${classNo} ${b.subjectKey}: ${b.rowsParsed} table rows parsed but ${b.rowNodes} nodes made — a row was lost`);
      assignIds(roots, `${stream}-c${classNo}-${b.subjectKey}`);
      const maxDepth = depthOf(roots);
      let structure = b.structure;
      if (!structure) {
        const kinds = []; const walk = (nodes, d) => nodes.forEach(n => { if (n._heading) { kinds[d] = kinds[d] || n.kind || n.title; walk(n.children, d + 1); } else if (n.children.length) walk(n.children, d + 1); }); walk(b.roots, 0);
        structure = 'derived (the source has no structure line): ' + [...kinds.filter(Boolean), 'row', 'Page'].join(' → ');
        report.notes.push({ class: classNo, book: b.subjectKey, note: 'structure string derived because the source has no structure line' });
      }
      const book = { id: `${stream}-c${classNo}-${b.subjectKey}`, subjectKey: b.subjectKey, bookTitle: b.title, structure, maxDepth, nodes: roots, classNo, _b: b };
      checks(book, classNo);
      const sl = b.structure ? structureLevels(b.structure) : null;
      if (sl !== null && sl !== maxDepth) {
        const msg = `class ${classNo} ${b.subjectKey}: structure line implies ${sl} level(s) but the data nests ${maxDepth}`;
        if (strictStructure) fail('depth mismatch (hard error): ' + msg);
        report.notes.push({ class: classNo, book: b.subjectKey, note: 'depth-vs-structure-line: ' + msg });
      }
      allBooks.push(book);
    }
  }
  // uniqueness of ids across the whole data set
  const seen = new Set();
  const walkIds = nodes => nodes.forEach(n => { if (seen.has(n.id)) fail('duplicate id ' + n.id); seen.add(n.id); walkIds(n.children); });
  allBooks.forEach(b => walkIds(b.nodes));
  const knownApplied = applyKnownIssues(allBooks, known);

  // review queue
  const items = [];
  for (const b of allBooks) {
    const walk = (nodes, trail) => nodes.forEach(n => {
      const flags = [...new Set(n.flags)];
      if (flags.length || n._known) items.push({ class: b.classNo, book: b.subjectKey, id: n.id, path: [...trail, n.title], kind: n.kind || null, number: n.number || null, title: n.title, page: n.page, flags: flags.sort((x, y) => FLAG_ORDER.get(x) - FLAG_ORDER.get(y)), ...(n.flagNote ? { flagNote: n.flagNote } : {}), ...(n._reasons ? { reasons: n._reasons } : {}), ...(n._known ? { knownIssues: n._known } : {}) });
      walk(n.children, [...trail, n.title]);
    });
    walk(b.nodes, []);
  }
  const counts = allBooks.map(b => ({ class: b.classNo, book: b.subjectKey, bookTitle: b.bookTitle, tableRows: b._b.rowsParsed, nodes: b._b.rowNodes + b._b.headings.length - b._b.merged, leaves: leavesOf(b.nodes).length, maxDepth: b.maxDepth, headingGroups: b._b.headings.length, mergedHeadingRows: b._b.merged, extras: b._b.extras.length, bookNotes: b._b.notes, structure: b.structure, structureLevelsFromLine: b._b.structure ? structureLevels(b._b.structure) : null }));
  const queue = { dataVersion, items, knownIssues: knownApplied, notes: report.notes };

  const files = {};
  const primaryClasses = [];
  for (const classNo of classes) {
    const bs = allBooks.filter(b => b.classNo === classNo);
    const doc = { schema: 2, dataVersion, curriculum: STREAM_PARENT_CURRICULUM[stream] || stream, stream, academicYear, classNo, sourceFile: `class-${classNo}.md`, books: bs.map(b => ({ id: b.id, subjectKey: b.subjectKey, bookTitle: b.bookTitle, structure: b.structure, maxDepth: b.maxDepth, ...(b._b.notes.length ? { bookNotes: b._b.notes } : {}), nodes: b.nodes.map(publicNode) })) };
    files[`${stream}/class-${classNo}.json`] = JSON.stringify(doc, null, 2) + '\n';
    primaryClasses.push({ classNo, file: `${stream}/class-${classNo}.json`, books: bs.map(b => ({ id: b.id, subjectKey: b.subjectKey, bookTitle: b.bookTitle, maxDepth: b.maxDepth, leaves: leavesOf(b.nodes).length })) });
  }

  const baselineEditions = seedBaselines ? buildBaselineSkeletons(outDir) : [];
  const primaryEdition = {
    id: `${stream}-${academicYear}`,
    curriculum: STREAM_PARENT_CURRICULUM[stream] || stream,
    stream,
    academicYear,
    dataVersion,
    status: 'active',
    source: 'bundled',
    classes: primaryClasses
  };
  let mergedEditions = [primaryEdition, ...baselineEditions.filter(e => e.id !== primaryEdition.id)];
  if (outDir && !seedBaselines && fs.existsSync(path.join(outDir, 'index.json'))) {
    try {
      const prevIdx = JSON.parse(fs.readFileSync(path.join(outDir, 'index.json'), 'utf8'));
      const seenEdIds = new Set(mergedEditions.map(e => e.id));
      for (const prevEd of prevIdx.editions || []) {
        if (prevEd?.id && !seenEdIds.has(prevEd.id)) {
          mergedEditions.push(prevEd);
          seenEdIds.add(prevEd.id);
        }
      }
    } catch { /* ignore unreadable prior index */ }
  }
  const index = {
    schema: 2,
    dataVersion,
    curriculum: stream,
    classes: primaryClasses,
    editions: mergedEditions
  };
  files['index.json'] = JSON.stringify(index, null, 2) + '\n';
  files['review-queue.json'] = JSON.stringify(queue, null, 2) + '\n';
  files['build-report.json'] = JSON.stringify({ dataVersion, normalise: report.normalise, counts }, null, 2) + '\n';
  const md = ['# Review queue — Curriculum data', '', `dataVersion ${dataVersion}. Nothing here has been changed in the data; these are items for a human to check against the printed book.`, '', `Flagged nodes: ${items.length}. Known issues listed by hand: ${knownApplied.length}.`, ''];
  md.push('## Known issues (hand-listed)', '');
  for (const k of knownApplied) md.push(`- **${k.id}** (class ${k.class}, ${k.book}, ${k.matched} node${k.matched === 1 ? '' : 's'}): ${k.note}`);
  md.push('', '## Flagged nodes', '');
  for (const it of items) md.push(`- class ${it.class} · ${it.book} · \`${it.id}\` · ${it.path.join(' > ')} · page ${it.page ?? '—'} · **${it.flags.join(', ')}**${it.flagNote ? ` (${it.flagNote})` : ''}${it.reasons ? ` — ${it.reasons.join('; ')}` : ''}`);
  md.push('', '## Notes from the converter', '');
  for (const n of report.notes) md.push(`- class ${n.class} · ${n.book}: ${n.note}`);
  files['review-queue.md'] = md.join('\n') + '\n';
  if (report.normaliseDiff) files['class-1.normalise.diff.txt'] = Object.entries(report.normaliseDiff).map(([c, d]) => `# class ${c}: ${d.length} line(s) rewritten from plain-text table syntax to pipe tables\n` + d.map(x => `- ${x.removed}\n+ ${x.added}`).join('\n')).join('\n') + '\n';

  if (outDir) {
    for (const [name, content] of Object.entries(files)) { const p = path.join(outDir, name); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, content); }
  }
  if (!quiet) console.log(`built ${allBooks.length} detailed books + ${baselineEditions.length} multi-curriculum stream editions`);
  return { files, books: allBooks, counts, queue, report };
}

/* ------------------------------------------------------------------ CLI */
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const arg = (name, dflt) => { const i = process.argv.indexOf(name); return i > -1 ? process.argv[i + 1] : dflt; };
  const classesRaw = arg('--classes', '');
  const classes = classesRaw ? classesRaw.split(',').map(x => Number(x.trim())).filter(n => Number.isInteger(n) && n >= 1 && n <= 10) : [1, 2, 3, 4, 5];
  try {
    build({
      srcDir: arg('--src', path.join(here, 'sources')),
      outDir: arg('--out', path.join(here, '..', 'data', 'curriculum')),
      knownPath: arg('--known', path.join(here, 'known-issues.json')),
      stream: arg('--stream', CURRICULUM),
      academicYear: Number(arg('--year', 2026)),
      dataVersion: arg('--version', DATA_VERSION),
      classes,
      seedBaselines: !process.argv.includes('--no-seed'),
      strictStructure: process.argv.includes('--strict-structure')
    });
  } catch (e) { if (e instanceof BuildError) { console.error('BUILD STOPPED: ' + e.message); process.exit(1); } throw e; }
}
