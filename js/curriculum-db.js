/**
 * Relational Curriculum, Auto-Library & Student Evaluation DB
 * Plain ES Module relational engine persisted in IndexedDB with localStorage sync mirror
 * (ensuring compatibility with JSON backup, Firebase snapshots, and future Android/Desktop SQLite).
 */
import { kvStore, openIndexedDB } from './platform-adapter.js';

export const RELATIONAL_DB_NAME = 'spt_relational_db_v1';
export const RELATIONAL_DB_VERSION = 1;
export const RELATIONAL_MIRROR_KEY = 'scholastic-ledger.relational-db.v1';
export const RELATIONAL_FORCE_MIRROR_KEY = 'scholastic-ledger.relational-db.force-mirror';

const BN_DIGITS = '০১২৩৪৫৬৭৮৯';
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';

export const toLatinDigits = value => String(value ?? '')
  .replace(/[০-৯]/g, c => String(BN_DIGITS.indexOf(c)))
  .replace(/[٠-٩]/g, c => String(AR_DIGITS.indexOf(c)));

export const normalizeText = value => String(value ?? '')
  .normalize('NFC')
  .replace(/\s+/g, ' ')
  .trim()
  .toLowerCase();

export const parseClassNo = raw => {
  const m = toLatinDigits(raw).match(/\b(1[0-2]|[1-9])\b/);
  return m ? Number(m[1]) : 1;
};

export const normalizeCurriculum = raw => {
  const s = normalizeText(raw);
  if (s === 'general' || s.includes('সাধারণ') || s.includes('bangla')) return 'general';
  if (s === 'english_version' || s.includes('english') || s.includes('ইংলিশ')) return 'english_version';
  return 'madrasa';
};

export const streamFor = (curriculum, classNo) => {
  const c = normalizeCurriculum(curriculum);
  if (c === 'madrasa') return classNo >= 6 ? 'dakhil' : 'ibtedayee';
  return c;
};

/* ---------- Canonical Schema Definitions (SQLite-Ready) ---------- */
export const CURRICULA_ROWS = Object.freeze([
  { id: 'madrasa', nameBn: 'মাদ্রাসা (ইবতেদায়ী ও দাখিল)', nameEn: 'Madrasa (Ibtedayee & Dakhil)', minClass: 1, maxClass: 10 },
  { id: 'general', nameBn: 'সাধারণ (বাংলা মাধ্যম)', nameEn: 'General (Bangla Medium)', minClass: 1, maxClass: 10 },
  { id: 'english_version', nameBn: 'ইংলিশ ভার্সন', nameEn: 'English Version', minClass: 1, maxClass: 10 }
]);

export const DEFAULT_EDITIONS = Object.freeze([
  { id: 'ibtedayee-2026', curriculum: 'madrasa', stream: 'ibtedayee', academicYear: 2026, dataVersion: '2026-10-r1', status: 'active', classes: [1, 2, 3, 4, 5], source: 'bundled' },
  { id: 'ibtedayee-2027', curriculum: 'madrasa', stream: 'ibtedayee', academicYear: 2027, dataVersion: 'pending-2027', status: 'planned', classes: [1, 2, 3, 4, 5], source: 'nctb-2027' },
  { id: 'dakhil-2027', curriculum: 'madrasa', stream: 'dakhil', academicYear: 2027, dataVersion: 'pending-2027', status: 'planned', classes: [6, 7, 8, 9, 10], source: 'nctb-2027' },
  { id: 'general-2027', curriculum: 'general', stream: 'general', academicYear: 2027, dataVersion: 'pending-2027', status: 'planned', classes: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], source: 'nctb-2027' },
  { id: 'english_version-2027', curriculum: 'english_version', stream: 'english_version', academicYear: 2027, dataVersion: 'pending-2027', status: 'planned', classes: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], source: 'nctb-2027' }
]);

const BUILTIN_SUBJECT_ALIASES = [
  ['bangla', ['বাংলা', 'বাংলা ১ম পত্র', 'বাংলা ২য় পত্র', 'বাংলা ২য় পত্র', 'আমার বাংলা বই', 'bangla', 'bangla 1st paper', 'bangla 2nd paper', 'সাহিত্য']],
  ['english', ['ইংরেজি', 'ইংরেজি ১ম পত্র', 'ইংরেজি ২য় পত্র', 'ইংরেজি ২য় পত্র', 'ইংলিশ', 'english', 'english for today', 'english 1st', 'english 2nd']],
  ['math', ['গণিত', 'সাধারণ গণিত', 'অংক', 'অঙ্ক', 'math', 'mathematics']],
  ['higher-math', ['উচ্চতর গণিত', 'higher math', 'higher mathematics']],
  ['science', ['বিজ্ঞান', 'সাধারণ বিজ্ঞান', 'science', 'general science']],
  ['physics', ['পদার্থবিজ্ঞান', 'পদার্থ বিজ্ঞান', 'physics']],
  ['chemistry', ['রসায়ন', 'রসায়ন', 'chemistry']],
  ['biology', ['জীববিজ্ঞান', 'জীব বিজ্ঞান', 'biology']],
  ['ict', ['তথ্য ও যোগাযোগ প্রযুক্তি', 'আইসিটি', 'কম্পিউটার', 'ict', 'computer']],
  ['bgs', ['বাংলাদেশ ও বিশ্বপরিচয়', 'বাংলাদেশ ও বিশ্বপরিচয়', 'বিশ্বপরিচয়', 'bgs', 'bangladesh and global studies']],
  ['history', ['ইতিহাস', 'history']],
  ['geography', ['ভূগোল', 'geography']],
  ['accounting', ['হিসাববিজ্ঞান', 'accounting']],
  ['quran-tajweed', ['কুরআন', 'কুরআন মাজীদ', 'কুরআন মাজিদ', 'তাজভীদ', 'তাজবিদ', 'quran']],
  ['aqidah-fiqh', ['আকাইদ', 'আকাঈদ', 'ফিকহ', 'আকাইদ ও ফিকহ', 'ইসলাম ও নৈতিক শিক্ষা', 'aqidah', 'fiqh', 'islam']],
  ['hadith', ['হাদিস', 'হাদীস', 'hadith']],
  ['arabic', ['আরবি', 'আরবি ১ম পত্র', 'আরবি ২য় পত্র', 'আরবি ২য় পত্র', 'আরাবিয়্যাহ', 'লুগাতুল আরাবিয়্যাহ', 'arabic']]
];

const BUILTIN_PATTERN_PACKS = [
  {
    packKey: 'bangla-2nd',
    subjectKey: 'bangla',
    titleBn: 'বাংলা ২য় পত্র (ব্যাকরণ ও নির্মিতি)',
    items: [
      { id: 'pat-bn2-dhoni', title: 'ধ্বনি ও বর্ণ প্রকরণ', category: 'ব্যাকরণ' },
      { id: 'pat-bn2-shondhi', title: 'সন্ধি বিচ্ছেদ', category: 'ব্যাকরণ' },
      { id: 'pat-bn2-shomash', title: 'সমাস ও প্রকৃতি-প্রত্যয়', category: 'ব্যাকরণ' },
      { id: 'pat-bn2-pod', title: 'পদ ও বচন-লিঙ্গ পরিবর্তন', category: 'ব্যাকরণ' },
      { id: 'pat-bn2-karok', title: 'কারক ও বিভক্তি', category: 'ব্যাকরণ' },
      { id: 'pat-bn2-bagdhara', title: 'বাগধারা, সমার্থক ও বিপরীত শব্দ', category: 'ব্যাকরণ' },
      { id: 'pat-bn2-biram', title: 'এক কথায় প্রকাশ ও বিরাম চিহ্ন', category: 'ব্যাকরণ' },
      { id: 'pat-bn2-bhab', title: 'সারাংশ / সারমর্ম ও ভাবসম্প্রসারণ', category: 'নির্মিতি' },
      { id: 'pat-bn2-potro', title: 'পত্র ও আবেদনপত্র (দরখাস্ত)', category: 'নির্মিতি' },
      { id: 'pat-bn2-rocona', title: 'অনুচ্ছেদ ও প্রবন্ধ রচনা', category: 'নির্মিতি' }
    ]
  },
  {
    packKey: 'english-2nd',
    subjectKey: 'english',
    titleBn: 'ইংরেজি ২য় পত্র (Grammar & Writing)',
    items: [
      { id: 'pat-en2-parts', title: 'Parts of Speech & Articles', category: 'Grammar' },
      { id: 'pat-en2-prep', title: 'Prepositions & Gap Filling (Clues)', category: 'Grammar' },
      { id: 'pat-en2-verbs', title: 'Right Form of Verbs & Tense', category: 'Grammar' },
      { id: 'pat-en2-voice', title: 'Changing Sentences & Voice', category: 'Grammar' },
      { id: 'pat-en2-narration', title: 'Narration (Direct ↔ Indirect)', category: 'Grammar' },
      { id: 'pat-en2-completing', title: 'Completing Sentences & Connectors', category: 'Grammar' },
      { id: 'pat-en2-suffix', title: 'Suffix–Prefix & Tag Questions', category: 'Grammar' },
      { id: 'pat-en2-punct', title: 'Punctuation & Capitalization', category: 'Grammar' },
      { id: 'pat-en2-para', title: 'Paragraph Writing', category: 'Composition' },
      { id: 'pat-en2-app', title: 'Application, Letter & Email', category: 'Composition' },
      { id: 'pat-en2-comp', title: 'Dialogue & Short Composition', category: 'Composition' }
    ]
  },
  {
    packKey: 'arabic-2nd',
    subjectKey: 'arabic',
    titleBn: 'আরবি ২য় পত্র / কাওয়াইদ (নাহু–সরফ)',
    items: [
      { id: 'pat-ar2-kalima', title: 'কালিমাহ ও ইসম–ফে‘ল–হর্ফ পরিচয়', category: 'কাওয়াইদ' },
      { id: 'pat-ar2-adad', title: 'মুফরাদ, মুসান্না ও জামে‘ (বচন)', category: 'সরফ' },
      { id: 'pat-ar2-jins', title: 'মুযাক্কার ও মুয়ান্নাস (লিঙ্গ)', category: 'সরফ' },
      { id: 'pat-ar2-marifa', title: 'মারেফাহ ও নাকিরাহ', category: 'নাহু' },
      { id: 'pat-ar2-tarkib', title: 'সিফাত, ইযাফত ও তারকীব অনুশীলন', category: 'নাহু' },
      { id: 'pat-ar2-sigah', title: 'মাযী, মুযারে‘ ও আমর (সীগাহ রূপান্তর)', category: 'সরফ' },
      { id: 'pat-ar2-irab', title: 'হরকত, ই‘রাব ও আরবি বাক্য গঠন', category: 'নাহু' },
      { id: 'pat-ar2-insha', title: 'আরবি অনুচ্ছেদ ও পত্র লিখন', category: 'ইনশা' }
    ]
  },
  {
    packKey: 'math',
    subjectKey: 'math',
    titleBn: 'গণিত প্রশ্ন ধাঁচ (CQ / MCQ / সূত্র)',
    items: [
      { id: 'pat-math-mcq', title: 'বহুনির্বাচনি (MCQ) ও দ্রুত হিসাব', category: 'MCQ' },
      { id: 'pat-math-formula', title: 'সংক্ষিপ্ত প্রশ্ন ও সূত্র যাচাই', category: 'সংক্ষিপ্ত' },
      { id: 'pat-math-cq', title: 'সৃজনশীল সমস্যা সমাধান (CQ)', category: 'সৃজনশীল' },
      { id: 'pat-math-geom', title: 'জ্যামিতি ও চিত্র অঙ্কন', category: 'ব্যবহারিক' }
    ]
  },
  {
    packKey: 'quran-tajweed',
    subjectKey: 'quran-tajweed',
    titleBn: 'কুরআন ও তাজভীদ মূল্যায়ন ধাঁচ',
    items: [
      { id: 'pat-qr-makhraj', title: 'মাখরাজ ও হরফ শুদ্ধ উচ্চারণ', category: 'তিলাওয়াত' },
      { id: 'pat-qr-tajweed', title: 'তাজভীদ নিয়ম (গুন্নাহ, মাদ্দ, কলকালাহ)', category: 'তাজভীদ' },
      { id: 'pat-qr-hifz', title: 'মুখস্থ (হিফজ) ও অর্থ অনুধাবন', category: 'মুখস্থ' },
      { id: 'pat-qr-write', title: 'লিখিত ও মৌখিক পরীক্ষা অনুশীলন', category: 'মূল্যায়ন' }
    ]
  },
  {
    packKey: 'science-cq',
    subjectKey: 'science',
    titleBn: 'সাধারণ ও বিজ্ঞান প্রশ্ন ধাঁচ (CQ / MCQ)',
    items: [
      { id: 'pat-sci-mcq', title: 'বহুনির্বাচনি (MCQ)', category: 'MCQ' },
      { id: 'pat-sci-short', title: 'জ্ঞানমূলক (ক) ও অনুধাবন (খ)', category: 'সংক্ষিপ্ত' },
      { id: 'pat-sci-cq', title: 'প্রয়োগ ও উচ্চতর দক্ষতা (CQ গ–ঘ)', category: 'সৃজনশীল' },
      { id: 'pat-sci-diag', title: 'চিত্র অঙ্কন / ব্যবহারিক প্রশ্ন', category: 'ব্যবহারিক' }
    ]
  },
  {
    packKey: 'general-1st',
    subjectKey: 'other',
    titleBn: 'সাধারণ পাঠ ও প্রশ্ন অনুশীলন ধাঁচ',
    items: [
      { id: 'pat-gen-word', title: 'শব্দার্থ, বাক্যগঠন ও ব্যাকরণ চর্চা', category: 'মৌলিক' },
      { id: 'pat-gen-short', title: 'সংক্ষিপ্ত প্রশ্নোত্তর ও শূন্যস্থান', category: 'সংক্ষিপ্ত' },
      { id: 'pat-gen-cq', title: 'সৃজনশীল / রচনামূলক প্রশ্ন (CQ)', category: 'সৃজনশীল' },
      { id: 'pat-gen-spell', title: 'বানান ও হাতের লেখা (Dictation)', category: 'লেখা' }
    ]
  }
];

const emptyUserState = () => ({
  schemaVersion: 1,
  updatedAt: '',
  editionsMeta: {},
  customAliases: {},
  customLibrary: [],
  patternLibrary: [],
  lessonRecords: []
});

export const exportSQLSchema = () => `-- Student Progress Tracker Relational Schema (SQLite / Capacitor / Desktop Ready)
CREATE TABLE IF NOT EXISTS curricula (
  id TEXT PRIMARY KEY, name_bn TEXT NOT NULL, name_en TEXT NOT NULL, min_class INTEGER, max_class INTEGER
);
CREATE TABLE IF NOT EXISTS editions (
  id TEXT PRIMARY KEY, curriculum TEXT NOT NULL REFERENCES curricula(id), stream TEXT NOT NULL,
  academic_year INTEGER NOT NULL, data_version TEXT NOT NULL, status TEXT NOT NULL, source TEXT
);
CREATE TABLE IF NOT EXISTS books (
  id TEXT PRIMARY KEY, edition_id TEXT NOT NULL REFERENCES editions(id),
  class_no INTEGER NOT NULL, subject_key TEXT NOT NULL, book_title TEXT NOT NULL, structure TEXT, max_depth INTEGER
);
CREATE INDEX IF NOT EXISTS idx_books_lookup ON books(edition_id, class_no, subject_key);
CREATE TABLE IF NOT EXISTS nodes (
  id TEXT PRIMARY KEY, book_id TEXT NOT NULL REFERENCES books(id), parent_id TEXT REFERENCES nodes(id),
  depth INTEGER NOT NULL, order_index INTEGER NOT NULL, kind TEXT, number TEXT, seq TEXT,
  title TEXT NOT NULL, normalized_title TEXT NOT NULL, page TEXT, flags_json TEXT, flag_note TEXT
);
CREATE INDEX IF NOT EXISTS idx_nodes_book ON nodes(book_id, parent_id);
CREATE INDEX IF NOT EXISTS idx_nodes_title ON nodes(normalized_title);
CREATE TABLE IF NOT EXISTS subject_aliases (
  alias TEXT PRIMARY KEY, subject_key TEXT NOT NULL, source TEXT DEFAULT 'teacher'
);
CREATE TABLE IF NOT EXISTS custom_library (
  id TEXT PRIMARY KEY, curriculum TEXT NOT NULL, class_no INTEGER NOT NULL, subject_key TEXT NOT NULL,
  parent_node_id TEXT, title TEXT NOT NULL, normalized_title TEXT NOT NULL, subtopics_json TEXT NOT NULL,
  academic_year INTEGER, usage_count INTEGER DEFAULT 1, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
  UNIQUE(curriculum, class_no, subject_key, normalized_title)
);
CREATE TABLE IF NOT EXISTS lesson_records (
  id TEXT PRIMARY KEY, student_id TEXT NOT NULL, week_key TEXT NOT NULL, week_entry_id TEXT NOT NULL,
  curriculum TEXT, class_no INTEGER, subject_key TEXT, node_id TEXT, edition_year INTEGER,
  topic_snapshot TEXT, subtopics_json TEXT, taught_dates_json TEXT, cw_dates_json TEXT,
  completed_at TEXT, evaluations_json TEXT, updated_at TEXT NOT NULL,
  UNIQUE(student_id, week_key, week_entry_id)
);
CREATE TABLE IF NOT EXISTS pattern_library (
  id TEXT PRIMARY KEY, curriculum TEXT NOT NULL, class_no INTEGER NOT NULL,
  subject_key TEXT NOT NULL, pack_key TEXT NOT NULL, category TEXT,
  title TEXT NOT NULL, normalized_title TEXT NOT NULL, subtopics_json TEXT NOT NULL,
  usage_count INTEGER DEFAULT 1, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
  UNIQUE(curriculum, class_no, pack_key, normalized_title)
);`;

function flattenBookNodes(book, editionMeta) {
  const flat = [];
  let order = 0;
  const walk = (nodes, parentId, depth, ancestorIds, ancestorTitles) => {
    for (const node of nodes || []) {
      order += 1;
      const flags = Array.isArray(node.flags) ? node.flags : [];
      const row = {
        id: node.id,
        bookId: book.id,
        editionId: editionMeta.id,
        curriculum: editionMeta.curriculum,
        stream: editionMeta.stream,
        academicYear: editionMeta.academicYear,
        classNo: book.classNo,
        subjectKey: book.subjectKey,
        bookTitle: book.bookTitle,
        parentId: parentId || null,
        depth,
        orderIndex: order,
        kind: node.kind || null,
        number: node.number || null,
        seq: node.seq || null,
        title: node.title || '',
        normalizedTitle: normalizeText(node.title || ''),
        page: node.page ?? null,
        hasChildren: Boolean(node.children?.length),
        isLeaf: !node.children?.length,
        ancestorIds,
        ancestorTitles,
        source: 'nctb',
        flags,
        flagNote: node.flagNote || null
      };
      flat.push(row);
      if (node.children?.length) {
        walk(node.children, node.id, depth + 1, [...ancestorIds, node.id], [...ancestorTitles, row.title]);
      }
    }
  };
  walk(book.nodes, null, 1, [], []);
  return flat;
}

export function createCurriculumDB({ baseUrl, fetchFn, ephemeral = false } = {}) {
  const dataRoot = baseUrl || new URL('../data/curriculum/', import.meta.url).href;
  const doFetch = fetchFn || (typeof globalThis.fetch === 'function' ? globalThis.fetch.bind(globalThis) : null);

  let idb = null;
  let initialized = false;
  let userState = ephemeral ? emptyUserState() : loadMirror();
  let indexDoc = null;
  const loadedClasses = new Map(); // editionId:classNo -> { books, nodes }
  const booksTable = new Map();    // bookId -> bookRow
  const nodesTable = new Map();    // nodeId -> nodeRow

  function loadMirror() {
    if (ephemeral) return emptyUserState();
    try {
      const raw = kvStore.get(RELATIONAL_MIRROR_KEY, null);
      if (!raw) return emptyUserState();
      const parsed = JSON.parse(raw);
      return {
        ...emptyUserState(),
        ...parsed,
        editionsMeta: parsed?.editionsMeta && typeof parsed.editionsMeta === 'object' && !Array.isArray(parsed.editionsMeta) ? parsed.editionsMeta : {},
        customAliases: parsed?.customAliases && typeof parsed.customAliases === 'object' && !Array.isArray(parsed.customAliases) ? parsed.customAliases : {},
        customLibrary: Array.isArray(parsed?.customLibrary) ? parsed.customLibrary : [],
        patternLibrary: Array.isArray(parsed?.patternLibrary) ? parsed.patternLibrary : [],
        lessonRecords: Array.isArray(parsed?.lessonRecords) ? parsed.lessonRecords : []
      };
    } catch {
      return emptyUserState();
    }
  }

  function persistUserState() {
    userState.updatedAt = new Date().toISOString();
    if (ephemeral) return;
    kvStore.set(RELATIONAL_MIRROR_KEY, JSON.stringify(userState));
    if (!idb) return;
    try {
      const tx = idb.transaction(['meta', 'customLibrary', 'lessonRecords'], 'readwrite');
      tx.objectStore('meta').put({ key: 'userState', value: userState });
      const libStore = tx.objectStore('customLibrary');
      libStore.clear();
      userState.customLibrary.forEach(item => libStore.put(item));
      const recStore = tx.objectStore('lessonRecords');
      recStore.clear();
      userState.lessonRecords.forEach(item => recStore.put(item));
    } catch (err) {
      console.warn('IndexedDB persist warning:', err);
    }
  }

  async function init() {
    if (initialized) return api;
    if (!ephemeral) {
      idb = await openIndexedDB(RELATIONAL_DB_NAME, RELATIONAL_DB_VERSION, db => {
        if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'key' });
        if (!db.objectStoreNames.contains('customLibrary')) db.createObjectStore('customLibrary', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('lessonRecords')) db.createObjectStore('lessonRecords', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('cachedClasses')) db.createObjectStore('cachedClasses', { keyPath: 'cacheKey' });
      });
      if (idb) {
        if (kvStore.get(RELATIONAL_FORCE_MIRROR_KEY, null) === '1') {
          persistUserState();
          kvStore.remove(RELATIONAL_FORCE_MIRROR_KEY);
        } else {
          await restoreFromIndexedDBIfNewer();
        }
      }
    }
    initialized = true;
    return api;
  }

  function restoreFromIndexedDBIfNewer() {
    return new Promise(resolve => {
      try {
        const tx = idb.transaction(['meta'], 'readonly');
        const req = tx.objectStore('meta').get('userState');
        req.onsuccess = () => {
          const stored = req.result?.value;
          if (stored && (!userState.updatedAt || (stored.updatedAt && stored.updatedAt > userState.updatedAt))) {
            userState = { ...emptyUserState(), ...stored };
            kvStore.set(RELATIONAL_MIRROR_KEY, JSON.stringify(userState));
          }
          resolve();
        };
        req.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  async function cacheClassDoc(cacheKey, doc) {
    if (!idb) return;
    try {
      const tx = idb.transaction(['cachedClasses'], 'readwrite');
      tx.objectStore('cachedClasses').put({ cacheKey, doc, cachedAt: new Date().toISOString() });
    } catch { /* ignore */ }
  }

  function readCachedClassDoc(cacheKey) {
    if (!idb) return Promise.resolve(null);
    return new Promise(resolve => {
      try {
        const tx = idb.transaction(['cachedClasses'], 'readonly');
        const req = tx.objectStore('cachedClasses').get(cacheKey);
        req.onsuccess = () => resolve(req.result?.doc || null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  async function fetchJsonSafe(url) {
    if (!doFetch) return null;
    try {
      const res = await doFetch(url, { cache: 'no-store' });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  }

  async function loadIndex() {
    if (indexDoc) return indexDoc;
    await init();
    const raw = await fetchJsonSafe(new URL('index.json', dataRoot).href);
    if (raw) {
      indexDoc = raw;
      await cacheClassDoc('__index__', raw);
    } else {
      indexDoc = await readCachedClassDoc('__index__');
    }
    return indexDoc;
  }

  function getEditions() {
    const customEditions = Object.values(userState.editionsMeta || {});
    const map = new Map(DEFAULT_EDITIONS.map(e => [e.id, { ...e }]));
    customEditions.forEach(e => map.set(e.id, { ...map.get(e.id), ...e }));
    return [...map.values()];
  }

  function registerEdition(edition) {
    if (!edition?.id) throw new Error('Edition id is required');
    userState.editionsMeta[edition.id] = { ...edition };
    persistUserState();
    return userState.editionsMeta[edition.id];
  }

  function findEdition({ curriculum = 'madrasa', classNo = 1, academicYear = null } = {}) {
    const cur = normalizeCurriculum(curriculum);
    const stream = streamFor(cur, classNo);
    const editions = getEditions().filter(e => e.curriculum === cur && e.stream === stream);
    if (academicYear) {
      const exact = editions.find(e => e.academicYear === Number(academicYear));
      if (exact) return exact;
    }
    return editions.find(e => e.status === 'active') || editions[0] || DEFAULT_EDITIONS[0];
  }

  async function loadClassEdition({ curriculum = 'madrasa', classNo = 1, academicYear = null } = {}) {
    await init();
    const cls = parseClassNo(classNo);
    const edition = findEdition({ curriculum, classNo: cls, academicYear });
    const cacheKey = `${edition.id}:c${cls}`;
    if (loadedClasses.has(cacheKey)) return loadedClasses.get(cacheKey);

    let doc = null;
    const idx = await loadIndex();
    let relPath = null;
    if (Array.isArray(idx?.editions)) {
      const edEntry = idx.editions.find(e => e.id === edition.id);
      relPath = edEntry?.classes?.find(c => c.classNo === cls)?.file || null;
    } else if (idx?.curriculum === edition.stream && Array.isArray(idx.classes)) {
      relPath = idx.classes.find(c => c.classNo === cls)?.file || null;
    }

    if (relPath) {
      doc = await fetchJsonSafe(new URL(relPath, dataRoot).href);
      if (doc) await cacheClassDoc(cacheKey, doc);
    }
    if (!doc) doc = await readCachedClassDoc(cacheKey);
    if (!doc || !Array.isArray(doc.books)) {
      const emptyResult = { edition, classNo: cls, books: [], nodes: [], available: false };
      loadedClasses.set(cacheKey, emptyResult);
      return emptyResult;
    }

    const books = [];
    const nodes = [];
    for (const b of doc.books) {
      const flat = flattenBookNodes({ ...b, classNo: cls }, edition);
      const bookRow = {
        id: b.id,
        editionId: edition.id,
        curriculum: edition.curriculum,
        stream: edition.stream,
        academicYear: edition.academicYear,
        classNo: cls,
        subjectKey: b.subjectKey,
        bookTitle: b.bookTitle,
        structure: b.structure || '',
        maxDepth: b.maxDepth || 1,
        nodeCount: flat.length,
        leafCount: flat.filter(n => n.isLeaf).length,
        bookNotes: b.bookNotes || []
      };
      books.push(bookRow);
      booksTable.set(bookRow.id, bookRow);
      flat.forEach(n => {
        nodes.push(n);
        nodesTable.set(n.id, n);
      });
    }
    const result = { edition, classNo: cls, books, nodes, available: true };
    loadedClasses.set(cacheKey, result);
    return result;
  }

  async function ensureAllBundledLoaded() {
    for (const c of [1, 2, 3, 4, 5]) {
      await loadClassEdition({ curriculum: 'madrasa', classNo: c, academicYear: 2026 });
    }
  }

  function resolveSubjectKey(rawName) {
    const clean = normalizeText(rawName);
    if (!clean) return null;
    if (userState.customAliases[clean]) return userState.customAliases[clean];
    for (const [key, aliases] of BUILTIN_SUBJECT_ALIASES) {
      if (aliases.some(alias => normalizeText(alias) === clean)) return key;
    }
    for (const [key, aliases] of BUILTIN_SUBJECT_ALIASES) {
      if (aliases.some(alias => clean.includes(normalizeText(alias)))) return key;
    }
    return null;
  }

  function setSubjectAlias(rawName, subjectKey) {
    const clean = normalizeText(rawName);
    if (!clean || !subjectKey) return false;
    userState.customAliases[clean] = subjectKey;
    persistUserState();
    return true;
  }

  function getSubjectAliasRows() {
    const rows = [];
    BUILTIN_SUBJECT_ALIASES.forEach(([subjectKey, aliases]) => {
      aliases.forEach(alias => rows.push({ alias, normalizedAlias: normalizeText(alias), subjectKey, source: 'builtin' }));
    });
    Object.entries(userState.customAliases).forEach(([alias, subjectKey]) => {
      rows.push({ alias, normalizedAlias: alias, subjectKey, source: 'teacher' });
    });
    return rows;
  }

  /**
   * Teacher Reusable Auto-Library: deduplicates by (curriculum, classNo, subjectKey, normalizedTitle).
   */
  function upsertCustomTopic({ curriculum = 'madrasa', classNo = 1, subjectKey = 'general', title, subtopics = [], parentNodeId = null, academicYear = new Date().getFullYear() }) {
    const cleanTitle = String(title ?? '').replace(/\s+/g, ' ').trim();
    const norm = normalizeText(cleanTitle);
    if (!norm) return null;
    const cur = normalizeCurriculum(curriculum);
    const cls = parseClassNo(classNo);
    const subj = resolveSubjectKey(subjectKey) || normalizeText(subjectKey) || 'other';
    const cleanSubs = [...new Set((subtopics || []).map(s => String(s ?? '').trim()).filter(Boolean))];

    const existing = userState.customLibrary.find(
      item => item.curriculum === cur && item.classNo === cls && item.subjectKey === subj && item.normalizedTitle === norm
    );
    const nowIso = new Date().toISOString();
    if (existing) {
      existing.subtopics = [...new Set([...(existing.subtopics || []), ...cleanSubs])];
      existing.usageCount = (existing.usageCount || 1) + 1;
      existing.updatedAt = nowIso;
      if (parentNodeId) existing.parentNodeId = parentNodeId;
      persistUserState();
      return existing;
    }

    const entry = {
      id: `custom-${cur}-c${cls}-${subj}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      curriculum: cur,
      classNo: cls,
      subjectKey: subj,
      parentNodeId: parentNodeId || null,
      title: cleanTitle,
      normalizedTitle: norm,
      subtopics: cleanSubs,
      academicYear: Number(academicYear) || new Date().getFullYear(),
      isCustom: true,
      usageCount: 1,
      createdAt: nowIso,
      updatedAt: nowIso
    };
    userState.customLibrary.unshift(entry);
    persistUserState();
    return entry;
  }

  function removeCustomTopic(id) {
    const before = userState.customLibrary.length;
    userState.customLibrary = userState.customLibrary.filter(item => item.id !== id);
    if (userState.customLibrary.length !== before) persistUserState();
    return before - userState.customLibrary.length;
  }

  /**
   * Store or re-evaluate a student's lesson record idempotently without duplicate clashes.
   */
  function recordEvaluation({ studentId, weekKey, entry, curriculum = 'madrasa', classNo = 1, editionYear = 2026 }) {
    if (!studentId || !weekKey || !entry?.id) return null;
    const recId = `${studentId}::${weekKey}::${entry.id}`;
    const subjectKey = resolveSubjectKey(entry.subject) || normalizeText(entry.subject) || 'other';
    const nowIso = new Date().toISOString();
    const todayDate = nowIso.slice(0, 10);
    const existing = userState.lessonRecords.find(r => r.id === recId);
    const snapshot = String(entry.topic || '').trim();
    const subtopics = Array.isArray(entry.subtopics) ? [...new Set(entry.subtopics.filter(Boolean))] : [];
    const evalItem = {
      at: nowIso,
      academic: entry.academic ?? null,
      homework: entry.homework ?? null,
      attention: entry.attention ?? null,
      statuses: Array.isArray(entry.statuses) ? [...entry.statuses] : []
    };

    if (existing) {
      existing.topicSnapshot = snapshot;
      existing.subtopics = subtopics;
      if (entry.nodeId) existing.nodeId = entry.nodeId;
      existing.editionYear = Number(entry.editionYear || editionYear);
      if (snapshot && !existing.taughtDates.includes(todayDate)) existing.taughtDates.push(todayDate);
      if (typeof entry.homework === 'number' && !existing.cwDates.includes(todayDate)) existing.cwDates.push(todayDate);
      existing.evaluations.push(evalItem);
      if (existing.evaluations.length > 25) existing.evaluations = existing.evaluations.slice(-25);
      existing.updatedAt = nowIso;
      persistUserState();
      return existing;
    }

    const record = {
      id: recId,
      studentId,
      weekKey,
      weekEntryId: entry.id,
      curriculum: normalizeCurriculum(curriculum),
      classNo: parseClassNo(classNo),
      subjectKey,
      nodeId: entry.nodeId || null,
      editionYear: Number(entry.editionYear || editionYear),
      topicSnapshot: snapshot,
      subtopics,
      taughtDates: snapshot ? [todayDate] : [],
      cwDates: typeof entry.homework === 'number' ? [todayDate] : [],
      completedAt: null,
      evaluations: [evalItem],
      updatedAt: nowIso
    };
    userState.lessonRecords.push(record);
    persistUserState();
    return record;
  }

  /**
   * Re-evaluate a student's historical lesson records when upgrading across yearly editions (e.g. 2026 -> 2027).
   */
  async function reconcileEdition(studentId, targetCurriculum, targetClassNo, targetYear) {
    const loaded = await loadClassEdition({ curriculum: targetCurriculum, classNo: targetClassNo, academicYear: targetYear });
    const records = userState.lessonRecords.filter(r => r.studentId === studentId);
    const byId = new Map(loaded.nodes.map(n => [n.id, n]));
    const bySubjectTitle = new Map(loaded.nodes.map(n => [`${n.subjectKey}::${n.normalizedTitle}`, n]));
    const byTitle = new Map(loaded.nodes.map(n => [n.normalizedTitle, n]));
    return records.map(rec => {
      if (rec.nodeId && byId.has(rec.nodeId)) return { record: rec, status: 'exact-id-match', targetNode: byId.get(rec.nodeId) };
      const subjHit = rec.topicSnapshot ? bySubjectTitle.get(`${rec.subjectKey}::${normalizeText(rec.topicSnapshot)}`) : null;
      if (subjHit) return { record: rec, status: 'title-match', targetNode: subjHit };
      const titleHit = rec.topicSnapshot ? byTitle.get(normalizeText(rec.topicSnapshot)) : null;
      if (titleHit) return { record: rec, status: 'title-match', targetNode: titleHit };
      return { record: rec, status: 'preserved-snapshot', targetNode: null };
    });
  }

  /**
   * Tag Indexing query: finds every past date/week a sub-topic chip or topic was studied.
   */
  function findTagHistory(studentId, tagText, workspaceData = null) {
    const target = normalizeText(tagText);
    if (!target) return [];
    const hits = [];
    const seenKeys = new Set();

    if (workspaceData?.weeks) {
      const monthNames = Object.fromEntries((workspaceData.months || []).flatMap(m => (m.weeks || []).map((wk, idx) => [wk, { month: m.name, weekNo: idx + 1 }])));
      Object.entries(workspaceData.weeks).forEach(([weekKey, list]) => {
        (list || []).forEach(entry => {
          const subs = Array.isArray(entry.subtopics) ? entry.subtopics : [];
          const matchedSub = subs.some(s => normalizeText(s) === target || normalizeText(s).includes(target));
          const matchedTopic = normalizeText(entry.topic).includes(target);
          if (matchedSub || matchedTopic) {
            const key = `${weekKey}::${entry.id}`;
            if (!seenKeys.has(key)) {
              seenKeys.add(key);
              const meta = monthNames[weekKey] || { month: '—', weekNo: '—' };
              hits.push({
                weekKey,
                monthName: meta.month,
                weekNo: meta.weekNo,
                day: entry.day,
                subject: entry.subject,
                topic: entry.topic,
                subtopics: subs,
                academic: entry.academic,
                homework: entry.homework,
                attention: entry.attention
              });
            }
          }
        });
      });
    }

    userState.lessonRecords
      .filter(r => r.studentId === studentId)
      .forEach(r => {
        const matched = (r.subtopics || []).some(s => normalizeText(s).includes(target)) || normalizeText(r.topicSnapshot).includes(target);
        const key = `${r.weekKey}::${r.weekEntryId}`;
        if (matched && !seenKeys.has(key)) {
          seenKeys.add(key);
          hits.push({
            weekKey: r.weekKey,
            monthName: `${r.editionYear || ''}`,
            weekNo: '—',
            day: r.taughtDates?.[r.taughtDates.length - 1] || '—',
            subject: r.subjectKey,
            topic: r.topicSnapshot,
            subtopics: r.subtopics || [],
            academic: r.evaluations?.slice(-1)[0]?.academic ?? null,
            homework: r.evaluations?.slice(-1)[0]?.homework ?? null,
            attention: r.evaluations?.slice(-1)[0]?.attention ?? null
          });
        }
      });

    return hits;
  }

  function detectPatternPackKey(subjectName = '', explicitSubjectKey = '') {
    const clean = normalizeText(subjectName);
    const key = explicitSubjectKey || resolveSubjectKey(subjectName) || '';
    const isSecondPaper = /(?:২য়|২য়|2nd|grammar|ব্যাকরণ|নির্মিতি|কাওয়াইদ|কাওয়ায়েদ|সরফ|নাহু|composition)/.test(clean);
    if (key === 'bangla' && isSecondPaper) return 'bangla-2nd';
    if (key === 'english' && isSecondPaper) return 'english-2nd';
    if (key === 'arabic' && isSecondPaper) return 'arabic-2nd';
    if (key === 'math' || key === 'higher-math' || key === 'accounting') return 'math';
    if (key === 'quran-tajweed') return 'quran-tajweed';
    if (['science', 'physics', 'chemistry', 'biology', 'bgs', 'history', 'geography', 'ict', 'aqidah-fiqh', 'hadith'].includes(key)) return 'science-cq';
    return 'general-1st';
  }

  function getQuestionPatterns({ curriculum = 'madrasa', classNo = 1, subjectName = '', subjectKey = '', packKey = '' } = {}) {
    const cur = normalizeCurriculum(curriculum);
    const cls = parseClassNo(classNo);
    const resolvedKey = subjectKey || resolveSubjectKey(subjectName) || 'other';
    const resolvedPack = packKey || detectPatternPackKey(subjectName, resolvedKey);

    const builtinPack = BUILTIN_PATTERN_PACKS.find(p => p.packKey === resolvedPack)
      || BUILTIN_PATTERN_PACKS.find(p => p.packKey === 'general-1st');

    const builtinRows = (builtinPack?.items || []).map(it => ({
      id: it.id,
      packKey: builtinPack.packKey,
      packTitle: builtinPack.titleBn,
      curriculum: cur,
      classNo: cls,
      subjectKey: resolvedKey,
      category: it.category || 'প্রশ্ন ধাঁচ',
      title: it.title,
      normalizedTitle: normalizeText(it.title),
      subtopics: [],
      source: 'builtin-pattern',
      usageCount: 0
    }));

    const customRows = (userState.patternLibrary || []).filter(item =>
      item.curriculum === cur &&
      item.classNo === cls &&
      (item.packKey === resolvedPack || item.subjectKey === resolvedKey)
    );

    return {
      packKey: resolvedPack,
      packTitle: builtinPack?.titleBn || 'প্রশ্নের ধরন',
      items: [...customRows, ...builtinRows]
    };
  }

  function listAllPatternPacks() {
    return BUILTIN_PATTERN_PACKS.map(p => ({ packKey: p.packKey, subjectKey: p.subjectKey, titleBn: p.titleBn, count: p.items.length }));
  }

  function upsertPatternItem({ curriculum = 'madrasa', classNo = 1, subjectName = '', subjectKey = '', packKey = '', category = 'কাস্টম ধরন', title, subtopics = [] } = {}) {
    const cleanTitle = String(title ?? '').replace(/\s+/g, ' ').trim();
    const norm = normalizeText(cleanTitle);
    if (!norm) return null;
    const cur = normalizeCurriculum(curriculum);
    const cls = parseClassNo(classNo);
    const resolvedKey = subjectKey || resolveSubjectKey(subjectName) || normalizeText(subjectName) || 'other';
    const resolvedPack = packKey || detectPatternPackKey(subjectName, resolvedKey);
    const cleanSubs = [...new Set((subtopics || []).map(s => String(s ?? '').trim()).filter(Boolean))];
    if (!Array.isArray(userState.patternLibrary)) userState.patternLibrary = [];

    const existing = userState.patternLibrary.find(
      item => item.curriculum === cur && item.classNo === cls && item.packKey === resolvedPack && item.normalizedTitle === norm
    );
    const nowIso = new Date().toISOString();
    if (existing) {
      existing.subtopics = [...new Set([...(existing.subtopics || []), ...cleanSubs])];
      existing.category = category || existing.category;
      existing.usageCount = (existing.usageCount || 1) + 1;
      existing.updatedAt = nowIso;
      persistUserState();
      return existing;
    }

    const entry = {
      id: `pat-${cur}-c${cls}-${resolvedPack}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      curriculum: cur,
      classNo: cls,
      subjectKey: resolvedKey,
      packKey: resolvedPack,
      category: String(category || 'প্রশ্ন ধাঁচ').trim(),
      title: cleanTitle,
      normalizedTitle: norm,
      subtopics: cleanSubs,
      source: 'teacher-pattern',
      isCustom: true,
      usageCount: 1,
      createdAt: nowIso,
      updatedAt: nowIso
    };
    userState.patternLibrary.unshift(entry);
    persistUserState();
    return entry;
  }

  function removePatternItem(id) {
    if (!Array.isArray(userState.patternLibrary)) return 0;
    const before = userState.patternLibrary.length;
    userState.patternLibrary = userState.patternLibrary.filter(item => item.id !== id);
    if (userState.patternLibrary.length !== before) persistUserState();
    return before - userState.patternLibrary.length;
  }

  /**
   * Declarative SQL-style query engine over any relational table.
   */
  function query({ table, where = null, search = '', orderBy = null, desc = false, limit = 200 } = {}) {
    let rows = [];
    if (table === 'curricula') rows = [...CURRICULA_ROWS];
    else if (table === 'editions') rows = getEditions();
    else if (table === 'books') rows = [...booksTable.values()];
    else if (table === 'nodes') rows = [...nodesTable.values()];
    else if (table === 'subjectAliases') rows = getSubjectAliasRows();
    else if (table === 'customLibrary') rows = [...userState.customLibrary];
    else if (table === 'patternLibrary') {
      rows = [
        ...(userState.patternLibrary || []),
        ...BUILTIN_PATTERN_PACKS.flatMap(pack => pack.items.map(it => ({
          id: it.id,
          packKey: pack.packKey,
          subjectKey: pack.subjectKey,
          category: it.category,
          title: it.title,
          normalizedTitle: normalizeText(it.title),
          source: 'builtin-pattern'
        })))
      ];
    }
    else if (table === 'lessonRecords') rows = [...userState.lessonRecords];
    else throw new Error(`Unknown table: ${table}`);

    if (typeof where === 'function') {
      rows = rows.filter(where);
    } else if (where && typeof where === 'object') {
      rows = rows.filter(row => Object.entries(where).every(([k, v]) => v === undefined || v === null || v === '' || row[k] === v));
    }

    const q = normalizeText(search);
    if (q) {
      rows = rows.filter(row => {
        const blob = normalizeText([
          row.title, row.bookTitle, row.nameBn, row.nameEn, row.alias,
          row.subjectKey, row.topicSnapshot, ...(row.ancestorTitles || []), ...(row.subtopics || []), ...(row.flags || [])
        ].filter(Boolean).join(' '));
        return blob.includes(q);
      });
    }

    if (orderBy) {
      rows.sort((a, b) => {
        const va = a[orderBy] ?? '';
        const vb = b[orderBy] ?? '';
        if (va === vb) return 0;
        const cmp = va > vb ? 1 : -1;
        return desc ? -cmp : cmp;
      });
    }

    return Number.isFinite(limit) && limit > 0 ? rows.slice(0, limit) : rows;
  }

  async function searchNodes({ curriculum = 'madrasa', classNo = 1, subjectName = '', subjectKey = '', academicYear = null, text = '', includeCustom = true, leavesOnly = true } = {}) {
    const cur = normalizeCurriculum(curriculum);
    const cls = parseClassNo(classNo);
    const resolvedKey = subjectKey || resolveSubjectKey(subjectName);
    const loaded = await loadClassEdition({ curriculum: cur, classNo: cls, academicYear });

    let nctbMatches = loaded.nodes.filter(n => (!leavesOnly || n.isLeaf) && (!resolvedKey || n.subjectKey === resolvedKey));
    const q = normalizeText(text);
    if (q) {
      nctbMatches = nctbMatches.filter(n =>
        n.normalizedTitle.includes(q) || n.ancestorTitles.some(t => normalizeText(t).includes(q)) || String(n.number || '').includes(q)
      );
    }

    let customMatches = [];
    if (includeCustom) {
      customMatches = userState.customLibrary.filter(item =>
        item.curriculum === cur && item.classNo === cls && (!resolvedKey || item.subjectKey === resolvedKey) && (!q || item.normalizedTitle.includes(q))
      );
    }

    return {
      edition: loaded.edition,
      classNo: cls,
      curriculum: cur,
      resolvedSubjectKey: resolvedKey,
      books: loaded.books,
      nctbNodes: nctbMatches,
      customTopics: customMatches
    };
  }

  async function verifyIntegrity() {
    await ensureAllBundledLoaded();
    const checks = [];
    const books = [...booksTable.values()];
    const nodes = [...nodesTable.values()];
    const editionIds = new Set(getEditions().map(e => e.id));

    // 1. Unique node IDs
    checks.push({ name: 'Unique NCTB node IDs', ok: nodes.length > 0 && new Set(nodes.map(n => n.id)).size === nodes.length, detail: `${nodes.length} nodes` });
    // 2. Book -> Edition FK
    const badBooks = books.filter(b => !editionIds.has(b.editionId));
    checks.push({ name: 'Books reference valid editions', ok: badBooks.length === 0, detail: `${books.length} books, ${badBooks.length} invalid` });
    // 3. Node -> Book & Parent FK
    const badNodeBooks = nodes.filter(n => !booksTable.has(n.bookId));
    const badNodeParents = nodes.filter(n => n.parentId && !nodesTable.has(n.parentId));
    checks.push({ name: 'Nodes reference valid books & parents', ok: badNodeBooks.length === 0 && badNodeParents.length === 0, detail: `book FK errors=${badNodeBooks.length}, parent FK errors=${badNodeParents.length}` });
    // 4. Custom library & pattern library deduplication
    const customKeys = userState.customLibrary.map(c => `${c.curriculum}:${c.classNo}:${c.subjectKey}:${c.normalizedTitle}`);
    const patKeys = (userState.patternLibrary || []).map(p => `${p.curriculum}:${p.classNo}:${p.packKey}:${p.normalizedTitle}`);
    checks.push({
      name: 'Auto-Library & Question-Pattern duplicate-free constraint',
      ok: new Set(customKeys).size === customKeys.length && new Set(patKeys).size === patKeys.length,
      detail: `${userState.customLibrary.length} custom topics, ${(userState.patternLibrary || []).length} custom patterns`
    });
    // 5. Alias & pattern pack check
    const sampleAliases = [['গণিত', 'math'], ['আরবি ১ম পত্র', 'arabic'], ['অংক', 'math'], ['Physics', 'physics']];
    const aliasOk = sampleAliases.every(([raw, expected]) => resolveSubjectKey(raw) === expected) &&
      detectPatternPackKey('বাংলা ২য় পত্র') === 'bangla-2nd' &&
      detectPatternPackKey('ইংরেজি ২য় পত্র') === 'english-2nd';
    checks.push({ name: 'Subject alias & question-pattern pack routing (1–10)', ok: aliasOk, detail: `${getSubjectAliasRows().length} aliases · ${BUILTIN_PATTERN_PACKS.length} packs` });

    return {
      ok: checks.every(c => c.ok),
      checks,
      stats: {
        curricula: CURRICULA_ROWS.length,
        editions: getEditions().length,
        books: books.length,
        nodes: nodes.length,
        leaves: nodes.filter(n => n.isLeaf).length,
        flagged: nodes.filter(n => n.flags.length > 0).length,
        customTopics: userState.customLibrary.length,
        patternItems: (userState.patternLibrary || []).length + BUILTIN_PATTERN_PACKS.reduce((a, p) => a + p.items.length, 0),
        lessonRecords: userState.lessonRecords.length
      }
    };
  }

  const api = {
    init,
    loadIndex,
    loadClassEdition,
    ensureAllBundledLoaded,
    getEditions,
    registerEdition,
    findEdition,
    resolveSubjectKey,
    setSubjectAlias,
    detectPatternPackKey,
    getQuestionPatterns,
    listAllPatternPacks,
    upsertPatternItem,
    removePatternItem,
    upsertCustomTopic,
    removeCustomTopic,
    recordEvaluation,
    reconcileEdition,
    findTagHistory,
    searchNodes,
    query,
    verifyIntegrity,
    exportSQLSchema,
    exportUserState: () => JSON.parse(JSON.stringify(userState)),
    importUserState(incoming) {
      if (!incoming || typeof incoming !== 'object') return false;
      userState = {
        ...emptyUserState(),
        ...incoming,
        editionsMeta: incoming.editionsMeta && typeof incoming.editionsMeta === 'object' && !Array.isArray(incoming.editionsMeta) ? incoming.editionsMeta : {},
        customAliases: incoming.customAliases && typeof incoming.customAliases === 'object' && !Array.isArray(incoming.customAliases) ? incoming.customAliases : {},
        customLibrary: Array.isArray(incoming.customLibrary) ? incoming.customLibrary : [],
        patternLibrary: Array.isArray(incoming.patternLibrary) ? incoming.patternLibrary : [],
        lessonRecords: Array.isArray(incoming.lessonRecords) ? incoming.lessonRecords : []
      };
      persistUserState();
      return true;
    }
  };

  return api;
}

export const CurriculumDB = createCurriculumDB();
globalThis.SPTCurriculumDB = CurriculumDB;
