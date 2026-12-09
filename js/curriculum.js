// Curriculum loader (read-only reference data). Works in the browser and in Node (tests inject a fake fetch).
//   loadClass(classNo)  -> books of that class (validated)     findNode(id) -> node | null     pathOf(id) -> [book title, ...ancestor titles, node title]
// Failure policy: every failure throws CurriculumError with a plain message in English and Bengali (messageBn);
// the caller shows it. Nothing here ever returns half-valid data or swallows an error.
// Offline: if the network fails but the file is already in the Cache Storage (the service worker caches it after first use) it is used.

export class CurriculumError extends Error {
  constructor(code, message, messageBn, detail) { super(message); this.name = 'CurriculumError'; this.code = code; this.messageBn = messageBn; this.detail = detail; }
}

const SCHEMA = 1;
const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);

function validateNode(n, where, ids) {
  if (!isObj(n)) throw bad(`${where}: node is not an object`);
  if (typeof n.id !== 'string' || !n.id) throw bad(`${where}: node has no id`);
  if (ids.has(n.id)) throw bad(`${where}: duplicate id ${n.id}`);
  ids.add(n.id);
  if (typeof n.title !== 'string') throw bad(`${n.id}: title is not a string`);
  if (n.page !== null && typeof n.page !== 'string') throw bad(`${n.id}: page must be a string or null`);
  if (n.children !== undefined) {
    if (!Array.isArray(n.children)) throw bad(`${n.id}: children is not a list`);
    n.children.forEach(c => validateNode(c, n.id, ids));
  }
  if (n.flags !== undefined && !Array.isArray(n.flags)) throw bad(`${n.id}: flags is not a list`);
}
const bad = detail => new CurriculumError('bad-schema', 'The curriculum file is damaged or in an unexpected format.', 'পাঠ্যক্রমের ফাইলটি নষ্ট বা অপ্রত্যাশিত বিন্যাসে আছে।', detail);

export function validateClassFile(doc, classNo) {
  if (!isObj(doc)) throw bad('file is not an object');
  if (doc.schema !== SCHEMA) throw new CurriculumError('bad-schema', `Unsupported curriculum schema ${doc.schema} (this page understands ${SCHEMA}).`, 'পাঠ্যক্রমের ফাইলের সংস্করণ এই পাতা বুঝতে পারছে না।', `schema=${doc.schema}`);
  if (doc.classNo !== classNo) throw bad(`file is for class ${doc.classNo}, expected ${classNo}`);
  if (!Array.isArray(doc.books) || !doc.books.length) throw bad('no books');
  const ids = new Set();
  for (const b of doc.books) {
    if (!isObj(b) || typeof b.id !== 'string' || typeof b.subjectKey !== 'string' || typeof b.bookTitle !== 'string' || !Array.isArray(b.nodes)) throw bad('a book is missing id, subjectKey, bookTitle or nodes');
    if (ids.has(b.id)) throw bad('duplicate book id ' + b.id); ids.add(b.id);
    b.nodes.forEach(n => validateNode(n, b.id, ids));
  }
  return doc;
}

export function createCurriculum({ fetchFn, base, cachesApi } = {}) {
  const doFetch = fetchFn || (typeof fetch === 'function' ? fetch.bind(globalThis) : null);
  const cacheStore = cachesApi !== undefined ? cachesApi : (typeof caches !== 'undefined' ? caches : null);
  const root = base || new URL('../data/curriculum/', import.meta.url).href;
  const classes = new Map();           // classNo -> doc
  const nodeIndex = new Map();         // id -> { node, book, ancestors:[node...] }
  let indexDoc = null;

  async function getJson(url) {
    let res = null, netErr = null;
    try { if (!doFetch) throw new Error('fetch is not available'); res = await doFetch(url); } catch (e) { netErr = e; }
    if (res && res.ok) {
      try { return await res.json(); } catch (e) { throw new CurriculumError('bad-json', 'The curriculum file could not be read (not valid JSON).', 'পাঠ্যক্রমের ফাইলটি পড়া যায়নি।', String(e.message || e)); }
    }
    if (res && !res.ok && res.status !== undefined && (netErr === null)) {
      // the server answered with an error: try the cache before giving up
      const cached = await fromCache(url); if (cached) return cached;
      throw new CurriculumError('http-error', `The curriculum file could not be loaded (HTTP ${res.status}).`, `পাঠ্যক্রমের ফাইলটি লোড করা যায়নি (HTTP ${res.status})।`, url);
    }
    const cached = await fromCache(url); if (cached) return cached;
    throw new CurriculumError('offline', 'You appear to be offline and this curriculum file has not been saved on this device yet. Connect once to download it.', 'আপনি অফলাইনে আছেন, আর এই পাঠ্যক্রমের ফাইলটি এখনও এই ডিভাইসে সংরক্ষিত হয়নি। একবার ইন্টারনেট সংযোগ দিয়ে খুলুন।', `${url} — ${netErr ? netErr.message : 'no response'}`);
  }
  async function fromCache(url) {
    try {
      if (!cacheStore || !cacheStore.match) return null;
      const hit = await cacheStore.match(url) || await cacheStore.match(url.split('?')[0]);
      return hit ? await hit.json() : null;
    } catch { return null; }
  }

  async function loadIndex() {
    if (!indexDoc) {
      const doc = await getJson(new URL('index.json', root).href);
      if (!isObj(doc) || doc.schema !== SCHEMA || !Array.isArray(doc.classes) || typeof doc.dataVersion !== 'string') throw bad('index.json is not valid');
      indexDoc = doc;
    }
    return indexDoc;
  }

  function indexNodes(doc) {
    for (const b of doc.books) {
      const walk = (nodes, ancestors) => nodes.forEach(n => { nodeIndex.set(n.id, { node: n, book: b, ancestors }); if (n.children) walk(n.children, [...ancestors, n]); });
      walk(b.nodes, []);
    }
  }

  async function loadClass(classNo) {
    if (!Number.isInteger(classNo)) throw new CurriculumError('bad-argument', 'classNo must be a whole number.', 'শ্রেণি নম্বর সঠিক নয়।', String(classNo));
    if (classes.has(classNo)) return classes.get(classNo).books;
    const index = await loadIndex();
    const entry = index.classes.find(c => c.classNo === classNo);
    if (!entry) throw new CurriculumError('no-such-class', `There is no curriculum data for class ${classNo}.`, `শ্রেণি ${classNo}-এর পাঠ্যক্রমের ডেটা নেই।`, String(classNo));
    const url = new URL(entry.file, root).href + '?v=' + encodeURIComponent(index.dataVersion);
    const doc = validateClassFile(await getJson(url), classNo);
    classes.set(classNo, doc); indexNodes(doc);
    return doc.books;
  }

  const findNode = id => (nodeIndex.get(id) || {}).node || null;
  function pathOf(id) {
    const hit = nodeIndex.get(id); if (!hit) return null;
    return [hit.book.bookTitle, ...hit.ancestors.map(a => a.title), hit.node.title];
  }
  // For search labels that read like "English > Unit 2 > Lesson 5": uses the printed kind + number when there is one.
  function labelOf(id) {
    const hit = nodeIndex.get(id); if (!hit) return null;
    const part = n => (n.kind && n.number ? (n.number.includes(n.kind) ? n.number : `${n.kind} ${n.number}`) : n.title);
    return [hit.book.bookTitle, ...hit.ancestors.map(part), part(hit.node)].join(' > ');
  }
  return { loadClass, findNode, pathOf, labelOf, loadIndex, reset() { classes.clear(); nodeIndex.clear(); indexDoc = null; } };
}

// Default instance for the app.
const app = createCurriculum();
export const loadClass = n => app.loadClass(n);
export const findNode = id => app.findNode(id);
export const pathOf = id => app.pathOf(id);
export const labelOf = id => app.labelOf(id);
