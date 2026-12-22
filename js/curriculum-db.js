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

export const STREAM_GROUPS = Object.freeze([
  { id: 'general', nameBn: 'সাধারণ', nameEn: 'General', curricula: ['general', 'english_version', 'madrasa'] },
  { id: 'science', nameBn: 'বিজ্ঞান', nameEn: 'Science', curricula: ['general', 'english_version', 'madrasa'] },
  { id: 'humanities', nameBn: 'মানবিক', nameEn: 'Humanities', curricula: ['general', 'english_version'] },
  { id: 'business', nameBn: 'ব্যবসায় শিক্ষা', nameEn: 'Business Studies', curricula: ['general', 'english_version'] },
  { id: 'muzabbid', nameBn: 'মুজাব্বিদ / হিফজ', nameEn: 'Muzabbid / Hifz', curricula: ['madrasa'] }
]);

export function normalizeGroup(raw) {
  const s = normalizeText(raw);
  if (!s || s === 'general' || s === 'সাধারণ' || s === 'all') return 'general';
  if (s === 'science' || s.includes('বিজ্ঞান')) return 'science';
  if (s === 'humanities' || s === 'arts' || s.includes('মানবিক')) return 'humanities';
  if (s === 'business' || s === 'commerce' || s.includes('ব্যবসায়') || s.includes('কমার্')) return 'business';
  if (s === 'muzabbid' || s.includes('মুজাব্বিদ') || s.includes('হিফজ') || s.includes('hifz')) return 'muzabbid';
  return 'general';
}

export function getGroupOptionsForClass(curriculum = 'madrasa', classNo = 1) {
  const cur = normalizeCurriculum(curriculum);
  const cls = parseClassNo(classNo);
  if (cls < 9) return [];
  return STREAM_GROUPS.filter(g => g.curricula.includes(cur));
}

export function detectPaperNo(raw) {
  const clean = normalizeText(raw);
  if (!clean) return null;
  if (/(?:^|\s|\()(?:১ম|প্রথম|1st)(?:\s|\)|$|পত্র|paper)|সাহিত্য কণিকা|সাহিত্য-কণিকা|সপ্তবর্ণা|বাংলা সাহিত্য|চারুপাঠ|আনন্দপাঠ|ইত্তিসালিয়্যাহ|ইত্তেসালিয়্যাহ|english for today|লুগাতুল আরাবিয়্যাহ/.test(clean)) return 1;
  if (/(?:^|\s|\()(?:২য়|২য়|দ্বিতীয়|দ্বিতীয়|2nd)(?:\s|\)|$|পত্র|paper)|grammar|ব্যাকরণ|নির্মিতি|কাওয়াইদ|কাওয়ায়েদ|নাহু|সরফ|composition/.test(clean)) return 2;
  return null;
}

export function filterBooksByGroup(books = [], group = '') {
  const grp = normalizeGroup(group);
  return (books || []).filter(b => {
    const allowed = Array.isArray(b.groups) && b.groups.length ? b.groups.map(x => normalizeGroup(x)) : null;
    if (!allowed) return true;
    return allowed.includes(grp);
  });
}

export function getDefaultSubjectsForStudent({ curriculum = 'madrasa', classNo = 1, group = '' } = {}) {
  const cur = normalizeCurriculum(curriculum);
  const cls = parseClassNo(classNo);
  const grp = normalizeGroup(group);

  if (cur === 'madrasa') {
    if (cls <= 2) return ['বাংলা', 'ইংরেজি', 'গণিত', 'কুরআন মাজীদ ও তাজভীদ', 'আকাইদ ও ফিকহ', 'আরবি'];
    if (cls <= 5) return ['বাংলা', 'ইংরেজি', 'গণিত', 'বিজ্ঞান', 'বাংলাদেশ ও বিশ্বপরিচয়', 'কুরআন মাজীদ ও তাজভীদ', 'আকাইদ ও ফিকহ', 'আরবি'];
    if (cls <= 8) {
      return [
        'কুরআন মাজীদ ও তাজভীদ', 'আকাইদ ও ফিকহ', 'আরবি ১ম পত্র', 'আরবি ২য় পত্র',
        'বাংলা ১ম পত্র', 'বাংলা ২য় পত্র', 'ইংরেজি ১ম পত্র', 'ইংরেজি ২য় পত্র',
        'গণিত', 'বিজ্ঞান', 'তথ্য ও যোগাযোগ প্রযুক্তি', 'বাংলাদেশ ও বিশ্বপরিচয়'
      ];
    }
    const base910 = [
      'কুরআন মাজীদ ও তাজভীদ', 'হাদিস শরীফ', 'আকাইদ ও ফিকহ',
      'আরবি ১ম পত্র', 'আরবি ২য় পত্র',
      'বাংলা ১ম পত্র', 'বাংলা ২য় পত্র',
      'ইংরেজি ১ম পত্র', 'ইংরেজি ২য় পত্র',
      'গণিত', 'তথ্য ও যোগাযোগ প্রযুক্তি'
    ];
    if (grp === 'science') return [...base910, 'পদার্থবিজ্ঞান', 'রসায়ন', 'জীববিজ্ঞান', 'উচ্চতর গণিত'];
    if (grp === 'muzabbid') return [...base910, 'তাজভীদ নসর ও নজম', 'ইসলামের ইতিহাস'];
    return [...base910, 'ইসলামের ইতিহাস', 'পৌরনীতি ও নাগরিকতা'];
  }

  if (cur === 'english_version') {
    if (cls <= 2) return ['Bangla', 'English', 'Mathematics'];
    if (cls <= 5) return ['Bangla', 'English', 'Mathematics', 'Science', 'Bangladesh & Global Studies', 'Religion & Moral Education'];
    if (cls <= 8) {
      return [
        'Bangla 1st Paper', 'Bangla 2nd Paper', 'English 1st Paper', 'English 2nd Paper',
        'Mathematics', 'Science', 'ICT', 'Bangladesh & Global Studies', 'Religion & Moral Education'
      ];
    }
    const baseEv = [
      'Bangla 1st Paper', 'Bangla 2nd Paper', 'English 1st Paper', 'English 2nd Paper',
      'Mathematics', 'ICT', 'Religion & Moral Education'
    ];
    if (grp === 'science') return [...baseEv, 'Physics', 'Chemistry', 'Biology', 'Higher Mathematics', 'Bangladesh & Global Studies'];
    if (grp === 'business') return [...baseEv, 'Accounting', 'Business Entrepreneurship', 'Finance & Banking', 'Science'];
    if (grp === 'humanities') return [...baseEv, 'History', 'Geography', 'Economics', 'Civics & Citizenship', 'Science'];
    return [...baseEv, 'Science', 'Bangladesh & Global Studies'];
  }

  // General (Bangla Medium)
  if (cls <= 2) return ['বাংলা', 'ইংরেজি', 'গণিত'];
  if (cls <= 5) return ['বাংলা', 'ইংরেজি', 'গণিত', 'বিজ্ঞান', 'বাংলাদেশ ও বিশ্বপরিচয়', 'ধর্ম ও নৈতিক শিক্ষা'];
  if (cls <= 8) {
    return [
      'বাংলা ১ম পত্র', 'বাংলা ২য় পত্র', 'ইংরেজি ১ম পত্র', 'ইংরেজি ২য় পত্র',
      'গণিত', 'বিজ্ঞান', 'তথ্য ও যোগাযোগ প্রযুক্তি', 'বাংলাদেশ ও বিশ্বপরিচয়', 'ধর্ম ও নৈতিক শিক্ষা'
    ];
  }
  const baseGen = [
    'বাংলা ১ম পত্র', 'বাংলা ২য় পত্র', 'ইংরেজি ১ম পত্র', 'ইংরেজি ২য় পত্র',
    'গণিত', 'তথ্য ও যোগাযোগ প্রযুক্তি', 'ধর্ম ও নৈতিক শিক্ষা'
  ];
  if (grp === 'science') return [...baseGen, 'পদার্থবিজ্ঞান', 'রসায়ন', 'জীববিজ্ঞান', 'উচ্চতর গণিত', 'বাংলাদেশ ও বিশ্বপরিচয়'];
  if (grp === 'business') return [...baseGen, 'হিসাববিজ্ঞান', 'ব্যবসায় উদ্যোগ', 'ফিন্যান্স ও ব্যাংকিং', 'বিজ্ঞান'];
  if (grp === 'humanities') return [...baseGen, 'ইতিহাস', 'ভূগোল', 'অর্থনীতি', 'পৌরনীতি ও নাগরিকতা', 'বিজ্ঞান'];
  return [...baseGen, 'বিজ্ঞান', 'বাংলাদেশ ও বিশ্বপরিচয়'];
}

/* ---------- Canonical Schema Definitions (SQLite-Ready) ---------- */
export const CURRICULA_ROWS = Object.freeze([
  { id: 'madrasa', nameBn: 'মাদরাসা (ইবতেদায়ী ও দাখিল)', nameEn: 'Madrasa (Ibtedayee & Dakhil)', minClass: 1, maxClass: 10 },
  { id: 'general', nameBn: 'সাধারণ (বাংলা মাধ্যম)', nameEn: 'General (Bangla Medium)', minClass: 1, maxClass: 10 },
  { id: 'english_version', nameBn: 'ইংলিশ ভার্সন', nameEn: 'English Version', minClass: 1, maxClass: 10 }
]);

export const DEFAULT_EDITIONS = Object.freeze([
  { id: 'ibtedayee-2026', curriculum: 'madrasa', stream: 'ibtedayee', academicYear: 2026, dataVersion: '2026-10-r1', status: 'active', classes: [1, 2, 3, 4, 5], source: 'bundled' },
  { id: 'dakhil-2026', curriculum: 'madrasa', stream: 'dakhil', academicYear: 2026, dataVersion: '2026-12-r4', status: 'active', classes: [6, 7, 8, 9, 10], source: 'bundled' },
  { id: 'general-2026', curriculum: 'general', stream: 'general', academicYear: 2026, dataVersion: '2026-12-r4', status: 'active', classes: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], source: 'bundled' },
  { id: 'english_version-2026', curriculum: 'english_version', stream: 'english_version', academicYear: 2026, dataVersion: '2026-12-r4', status: 'active', classes: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], source: 'bundled' },
  { id: 'ibtedayee-2027', curriculum: 'madrasa', stream: 'ibtedayee', academicYear: 2027, dataVersion: 'pending-2027', status: 'planned', classes: [1, 2, 3, 4, 5], source: 'nctb-2027' },
  { id: 'dakhil-2027', curriculum: 'madrasa', stream: 'dakhil', academicYear: 2027, dataVersion: 'pending-2027', status: 'planned', classes: [6, 7, 8, 9, 10], source: 'nctb-2027' },
  { id: 'general-2027', curriculum: 'general', stream: 'general', academicYear: 2027, dataVersion: 'pending-2027', status: 'planned', classes: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], source: 'nctb-2027' },
  { id: 'english_version-2027', curriculum: 'english_version', stream: 'english_version', academicYear: 2027, dataVersion: 'pending-2027', status: 'planned', classes: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], source: 'nctb-2027' }
]);

const BUILTIN_SUBJECT_ALIASES = [
  ['bangla', ['বাংলা', 'বাংলা ১ম পত্র', 'বাংলা ২য় পত্র', 'বাংলা ২য় পত্র', 'আমার বাংলা বই', 'চারুপাঠ', 'সপ্তবর্ণা', 'সাহিত্য-কণিকা', 'সাহিত্য কণিকা', 'বাংলা ব্যাকরণ ও নির্মিতি', 'bangla', 'bangla 1st paper', 'bangla 2nd paper', 'charupath', 'সাহিত্য']],
  ['bangla-rapid', ['আনন্দপাঠ', 'দ্রুত পঠন', 'anondopath', 'bangla rapid reading', 'rapid reading']],
  ['english', ['ইংরেজি', 'ইংরেজি ১ম পত্র', 'ইংরেজি ২য় পত্র', 'ইংরেজি ২য় পত্র', 'ইংলিশ', 'english', 'english for today', 'english grammar', 'english grammar and composition', 'english 1st', 'english 1st paper', 'english 2nd', 'english 2nd paper']],
  ['math', ['গণিত', 'সাধারণ গণিত', 'প্রাথমিক গণিত', 'অংক', 'অঙ্ক', 'math', 'mathematics', 'elementary mathematics']],
  ['higher-math', ['উচ্চতর গণিত', 'higher math', 'higher mathematics']],
  ['science', ['বিজ্ঞান', 'সাধারণ বিজ্ঞান', 'প্রাথমিক বিজ্ঞান', 'science', 'general science', 'elementary science']],
  ['physics', ['পদার্থবিজ্ঞান', 'পদার্থ বিজ্ঞান', 'physics']],
  ['chemistry', ['রসায়ন', 'রসায়ন', 'chemistry']],
  ['biology', ['জীববিজ্ঞান', 'জীব বিজ্ঞান', 'biology']],
  ['ict', ['তথ্য ও যোগাযোগ প্রযুক্তি', 'আইসিটি', 'কম্পিউটার', 'information & communication technology', 'information and communication technology', 'ict', 'computer']],
  ['bgs', ['বাংলাদেশ ও বিশ্বপরিচয়', 'বাংলাদেশ ও বিশ্বপরিচয়', 'বিশ্বপরিচয়', 'bgs', 'bangladesh & global studies', 'bangladesh and global studies']],
  ['history', ['ইতিহাস', 'বাংলাদেশের ইতিহাস ও বিশ্বসভ্যতা', 'history of bangladesh & world civilization', 'history of bangladesh and world civilization', 'history']],
  ['islamic-history', ['ইসলামের ইতিহাস', 'islamic history']],
  ['geography', ['ভূগোল', 'ভূগোল ও পরিবেশ', 'geography']],
  ['economics', ['অর্থনীতি', 'economics']],
  ['civics', ['পৌরনীতি', 'পৌরনীতি ও নাগরিকতা', 'civics', 'civics & citizenship']],
  ['accounting', ['হিসাববিজ্ঞান', 'accounting']],
  ['business-ent', ['ব্যবসায় উদ্যোগ', 'ব্যবসায় উদ্যোগ', 'business entrepreneurship']],
  ['finance', ['ফিন্যান্স ও ব্যাংকিং', 'ফিন্যান্স', 'finance', 'finance & banking']],
  ['tajweed', ['তাজভীদ নসর ও নজম', 'নসর ও নজম', 'tajweed']],
  ['quran-tajweed', ['কুরআন', 'কুরআন মাজীদ', 'কুরআন মাজিদ', 'কুরআন মাজীদ ও তাজভীদ', 'তাজভীদ', 'তাজবিদ', 'quran']],
  ['hindu-religion', ['হিন্দুধর্ম শিক্ষা', 'হিন্দুধর্ম ও নৈতিক শিক্ষা', 'হিন্দুধর্ম', 'hinduism', 'hindu religion', 'hindu religion studies']],
  ['agriculture', ['কৃষিশিক্ষা', 'কৃষি শিক্ষা', 'agriculture', 'agriculture studies']],
  ['home-science', ['গার্হস্থ্যবিজ্ঞান', 'গার্হস্থ্য বিজ্ঞান', 'গার্হস্থ্য অর্থনীতি', 'home science']],
  ['aqidah-fiqh', ['আকাইদ', 'আকাঈদ', 'ফিকহ', 'আকাইদ ও ফিকহ', 'ইসলাম শিক্ষা', 'ইসলাম ও নৈতিক শিক্ষা', 'ধর্ম ও নৈতিক শিক্ষা', 'বৌদ্ধধর্ম ও নৈতিক শিক্ষা', 'খ্রিস্টধর্ম ও নৈতিক শিক্ষা', 'religion & moral education', 'aqidah', 'fiqh', 'islam', 'islamic studies']],
  ['hadith', ['হাদিস', 'হাদীস', 'হাদিস শরীফ', 'hadith']],
  ['arabic', ['আরবি', 'আরবি ১ম পত্র', 'আরবি ২য় পত্র', 'আরবি ২য় পত্র', 'আরাবিয়্যাহ', 'লুগাতুল আরাবিয়্যাহ', 'আললুগাতুল আরাবিয়্যাতুল ইত্তিসালিয়্যাহ', 'কাওয়াইদুল লুগাতিল আরাবিয়্যাহ', 'ইত্তিসালিয়্যাহ', 'কাওয়াইদ', 'আদদুররসূল আরাবিয়্যাহ', 'arabic', 'arabic 1st paper', 'arabic 2nd paper']]
];

const BUILTIN_PATTERN_PACKS = [
  {
    packKey: 'bangla-1st',
    subjectKey: 'bangla',
    titleBn: 'বাংলা ১ম পত্র / মূল পাঠ ধাঁচ',
    items: [
      { id: 'pat-bn1-read', title: 'বর্ণ / শব্দার্থ ও শুদ্ধ উচ্চারণ', category: 'মৌলিক', minClass: 1, maxClass: 5 },
      { id: 'pat-bn1-dict', title: 'শ্রুতলিপি ও অনুচ্ছেদ পাঠ', category: 'লিখন', minClass: 1, maxClass: 5 },
      { id: 'pat-bn1-mcq', title: 'বহুনির্বাচনি (MCQ) — গদ্য ও পদ্য', category: 'MCQ', minClass: 3, maxClass: 10 },
      { id: 'pat-bn1-cq', title: 'সৃজনশীল প্রশ্নোত্তর (CQ ক–ঘ)', category: 'সৃজনশীল', minClass: 6, maxClass: 10 },
      { id: 'pat-bn1-poem', title: 'কবিতার মূলভাব ও ব্যাখ্যা', category: 'সৃজনশীল', minClass: 3, maxClass: 10 }
    ]
  },
  {
    packKey: 'bangla-2nd',
    subjectKey: 'bangla',
    titleBn: 'বাংলা ২য় পত্র (ব্যাকরণ ও নির্মিতি)',
    items: [
      { id: 'pat-bn2-basic', title: 'বর্ণ, শব্দ গঠন ও বিপরীত/সমার্থক শব্দ', category: 'ব্যাকরণ', minClass: 1, maxClass: 5 },
      { id: 'pat-bn2-dhoni', title: 'ধ্বনি ও বর্ণ প্রকরণ', category: 'ব্যাকরণ', minClass: 6, maxClass: 10 },
      { id: 'pat-bn2-shondhi', title: 'সন্ধি বিচ্ছেদ', category: 'ব্যাকরণ', minClass: 5, maxClass: 10 },
      { id: 'pat-bn2-shomash', title: 'সমাস ও প্রকৃতি-প্রত্যয়', category: 'ব্যাকরণ', minClass: 8, maxClass: 10 },
      { id: 'pat-bn2-pod', title: 'পদ ও বচন-লিঙ্গ পরিবর্তন', category: 'ব্যাকরণ', minClass: 4, maxClass: 10 },
      { id: 'pat-bn2-karok', title: 'কারক ও বিভক্তি', category: 'ব্যাকরণ', minClass: 6, maxClass: 10 },
      { id: 'pat-bn2-bagdhara', title: 'বাগধারা, সমার্থক ও বিপরীত শব্দ', category: 'ব্যাকরণ', minClass: 6, maxClass: 10 },
      { id: 'pat-bn2-biram', title: 'এক কথায় প্রকাশ ও বিরাম চিহ্ন', category: 'ব্যাকরণ', minClass: 4, maxClass: 10 },
      { id: 'pat-bn2-bhab', title: 'সারাংশ / সারমর্ম ও ভাবসম্প্রসারণ', category: 'নির্মিতি', minClass: 6, maxClass: 10 },
      { id: 'pat-bn2-potro', title: 'পত্র ও আবেদনপত্র (দরখাস্ত)', category: 'নির্মিতি', minClass: 3, maxClass: 10 },
      { id: 'pat-bn2-rocona', title: 'অনুচ্ছেদ ও প্রবন্ধ রচনা', category: 'নির্মিতি', minClass: 3, maxClass: 10 }
    ]
  },
  {
    packKey: 'english-1st',
    subjectKey: 'english',
    titleBn: 'English 1st Paper (Reading & Vocabulary)',
    items: [
      { id: 'pat-en1-phonics', title: 'Alphabet, Phonics & Basic Spelling', category: 'Foundation', minClass: 1, maxClass: 3 },
      { id: 'pat-en1-word', title: 'Word Meaning, Sentences & Rhymes', category: 'Basic', minClass: 1, maxClass: 5 },
      { id: 'pat-en1-seen', title: 'Seen Passage — MCQ, Matching & Q/A', category: 'Reading', minClass: 3, maxClass: 10 },
      { id: 'pat-en1-wh', title: 'WH-Questions & Rearranging Sentences', category: 'Writing', minClass: 4, maxClass: 6 },
      { id: 'pat-en1-unseen', title: 'Unseen Passage & Information Transfer / Summary', category: 'Reading', minClass: 6, maxClass: 10 },
      { id: 'pat-en1-cloze', title: 'Cloze Test (With & Without Clues) & Flow Chart', category: 'Reading', minClass: 8, maxClass: 10 },
      { id: 'pat-en1-story', title: 'Completing Story & Graph/Chart Analysis', category: 'Writing', minClass: 6, maxClass: 10 }
    ]
  },
  {
    packKey: 'english-2nd',
    subjectKey: 'english',
    titleBn: 'ইংরেজি ২য় পত্র (Grammar & Writing)',
    items: [
      { id: 'pat-en2-parts', title: 'Parts of Speech & Articles', category: 'Grammar', minClass: 3, maxClass: 10 },
      { id: 'pat-en2-prep', title: 'Prepositions & Gap Filling (Clues)', category: 'Grammar', minClass: 5, maxClass: 10 },
      { id: 'pat-en2-verbs', title: 'Right Form of Verbs & Tense', category: 'Grammar', minClass: 4, maxClass: 10 },
      { id: 'pat-en2-voice', title: 'Changing Sentences & Voice', category: 'Grammar', minClass: 6, maxClass: 10 },
      { id: 'pat-en2-narration', title: 'Narration (Direct ↔ Indirect)', category: 'Grammar', minClass: 7, maxClass: 10 },
      { id: 'pat-en2-completing', title: 'Completing Sentences & Connectors', category: 'Grammar', minClass: 8, maxClass: 10 },
      { id: 'pat-en2-suffix', title: 'Suffix–Prefix & Tag Questions', category: 'Grammar', minClass: 7, maxClass: 10 },
      { id: 'pat-en2-punct', title: 'Punctuation & Capitalization', category: 'Grammar', minClass: 3, maxClass: 10 },
      { id: 'pat-en2-para', title: 'Paragraph Writing', category: 'Composition', minClass: 3, maxClass: 10 },
      { id: 'pat-en2-app', title: 'Application, Formal Letter & Email / CV', category: 'Composition', minClass: 4, maxClass: 10 },
      { id: 'pat-en2-comp', title: 'Dialogue, Report & Short Composition', category: 'Composition', minClass: 5, maxClass: 10 }
    ]
  },
  {
    packKey: 'arabic-1st',
    subjectKey: 'arabic',
    titleBn: 'আরবি ১ম পত্র (পাঠ, শব্দার্থ ও অনুবাদ)',
    items: [
      { id: 'pat-ar1-reading', title: 'মূল আরবি পাঠ (নস) ও সঠিক ই‘রাবসহ তিলাওয়াত', category: 'পাঠ', minClass: 1, maxClass: 10 },
      { id: 'pat-ar1-vocab', title: 'মুফরাদাত (শব্দার্থ), একবচন–বহুবচন ও প্রতিশব্দ', category: 'শব্দভাণ্ডার', minClass: 1, maxClass: 10 },
      { id: 'pat-ar1-trans', title: 'আরবি থেকে বাংলা ও বাংলা থেকে আরবি অনুবাদ', category: 'অনুবাদ', minClass: 3, maxClass: 10 },
      { id: 'pat-ar1-qa', title: 'সংক্ষিপ্ত আরবি প্রশ্নোত্তর ও শূন্যস্থান পূরণ', category: 'মূল্যায়ন', minClass: 4, maxClass: 10 },
      { id: 'pat-ar1-summary', title: 'আলোচ্য বিষয়ের সারাংশ ও অনুচ্ছেদ অনুশীলন', category: 'সৃজনশীল', minClass: 6, maxClass: 10 }
    ]
  },
  {
    packKey: 'arabic-2nd',
    subjectKey: 'arabic',
    titleBn: 'আরবি / কাওয়াইদ (নাহু–সরফ)',
    items: [
      { id: 'pat-ar1-vocab', title: 'মুফরাদাত (শব্দার্থ) ও সহজ আরবি বাক্য', category: 'মৌলিক', minClass: 1, maxClass: 10 },
      { id: 'pat-ar2-kalima', title: 'কালিমাহ ও ইসম–ফে‘ল–হর্ফ পরিচয়', category: 'কাওয়াইদ', minClass: 4, maxClass: 10 },
      { id: 'pat-ar2-adad', title: 'মুফরাদ, মুসান্না ও জামে‘ (বচন)', category: 'সরফ', minClass: 4, maxClass: 10 },
      { id: 'pat-ar2-jins', title: 'মুযাক্কার ও মুয়ান্নাস (লিঙ্গ)', category: 'সরফ', minClass: 4, maxClass: 10 },
      { id: 'pat-ar2-marifa', title: 'মারেফাহ ও নাকিরাহ', category: 'নাহু', minClass: 5, maxClass: 10 },
      { id: 'pat-ar2-tarkib', title: 'সিফাত, ইযাফত ও তারকীব অনুশীলন', category: 'নাহু', minClass: 6, maxClass: 10 },
      { id: 'pat-ar2-sigah', title: 'মাযী, মুযারে‘ ও আমর (সীগাহ রূপান্তর)', category: 'সরফ', minClass: 6, maxClass: 10 },
      { id: 'pat-ar2-irab', title: 'হরকত, ই‘রাব ও আরবি বাক্য গঠন', category: 'নাহু', minClass: 6, maxClass: 10 },
      { id: 'pat-ar2-insha', title: 'আরবি অনুচ্ছেদ, খুত্বাহ ও পত্র লিখন', category: 'ইনশা', minClass: 6, maxClass: 10 }
    ]
  },
  {
    packKey: 'math',
    subjectKey: 'math',
    titleBn: 'গণিত প্রশ্ন ধাঁচ (Arithmetic / Algebra / CQ / MCQ)',
    items: [
      { id: 'pat-math-num', title: 'সংখ্যা গণনা, যোগ-বিয়োগ ও নামতা অনুশীলন', category: 'মৌলিক', minClass: 1, maxClass: 4 },
      { id: 'pat-math-word', title: 'কথার অঙ্ক ও প্রাথমিক ভগ্নাংশ / পরিমাপ', category: 'পাটিগণিত', minClass: 2, maxClass: 5 },
      { id: 'pat-math-mcq', title: 'বহুনির্বাচনি (MCQ) ও দ্রুত হিসাব', category: 'MCQ', minClass: 5, maxClass: 10 },
      { id: 'pat-math-formula', title: 'সংক্ষিপ্ত প্রশ্ন ও সূত্র যাচাই', category: 'সংক্ষিপ্ত', minClass: 5, maxClass: 10 },
      { id: 'pat-math-cq', title: 'সৃজনশীল সমস্যা সমাধান (CQ — পাটি/বীজগণিত)', category: 'সৃজনশীল', minClass: 6, maxClass: 10 },
      { id: 'pat-math-geom', title: 'জ্যামিতি (উপপাদ্য, সম্পাদ্য ও চিত্র অঙ্কন)', category: 'জ্যামিতি', minClass: 6, maxClass: 10 },
      { id: 'pat-math-trig', title: 'ত্রিকোণমিতি, পরিমিতি ও পরিসংখ্যান (CQ)', category: 'উচ্চতর ধাপ', minClass: 9, maxClass: 10 }
    ]
  },
  {
    packKey: 'commerce-acct',
    subjectKey: 'accounting',
    titleBn: 'ব্যবসায় শিক্ষা ও হিসাববিজ্ঞান ধাঁচ',
    items: [
      { id: 'pat-com-mcq', title: 'হিসাব/ফিন্যান্স বহুনির্বাচনি (MCQ)', category: 'MCQ', minClass: 9, maxClass: 10 },
      { id: 'pat-com-journal', title: 'জাবেদা, খতিয়ান ও নগদান বই অনুশীলন', category: 'হিসাব', minClass: 9, maxClass: 10 },
      { id: 'pat-com-stmt', title: 'রেওয়ামিল ও আর্থিক বিবরণী (CQ)', category: 'সৃজনশীল', minClass: 9, maxClass: 10 },
      { id: 'pat-com-fin', title: 'অর্থের সময়মূল্য ও মূলধন ব্যয় গণনা', category: 'ফিন্যান্স', minClass: 9, maxClass: 10 }
    ]
  },
  {
    packKey: 'quran-tajweed',
    subjectKey: 'quran-tajweed',
    titleBn: 'কুরআন ও তাজভীদ মূল্যায়ন ধাঁচ',
    items: [
      { id: 'pat-qr-makhraj', title: 'মাখরাজ ও হরফ শুদ্ধ উচ্চারণ', category: 'তিলাওয়াত', minClass: 1, maxClass: 10 },
      { id: 'pat-qr-tajweed', title: 'তাজভীদ নিয়ম (গুন্নাহ, মাদ্দ, কলকালাহ)', category: 'তাজভীদ', minClass: 2, maxClass: 10 },
      { id: 'pat-qr-hifz', title: 'মুখস্থ (হিফজ) ও অর্থ-শানে নুযূল অনুধাবন', category: 'মুখস্থ', minClass: 1, maxClass: 10 },
      { id: 'pat-qr-write', title: 'লিখিত, সৃজনশীল ও মৌখিক পরীক্ষা অনুশীলন', category: 'মূল্যায়ন', minClass: 4, maxClass: 10 }
    ]
  },
  {
    packKey: 'science-cq',
    subjectKey: 'science',
    titleBn: 'বিজ্ঞান ও মানবিক/ধর্ম প্রশ্ন ধাঁচ (CQ / MCQ)',
    items: [
      { id: 'pat-sci-basic', title: 'মৌলিক প্রশ্নোত্তর, শূন্যস্থান, মিলকরণ ও মুখস্থ', category: 'মৌলিক', minClass: 1, maxClass: 5 },
      { id: 'pat-sci-mcq', title: 'বহুনির্বাচনি (MCQ)', category: 'MCQ', minClass: 5, maxClass: 10 },
      { id: 'pat-sci-short', title: 'জ্ঞানমূলক (ক) ও অনুধাবন (খ)', category: 'সংক্ষিপ্ত', minClass: 6, maxClass: 10 },
      { id: 'pat-sci-cq', title: 'প্রয়োগ ও উচ্চতর দক্ষতা (CQ গ–ঘ)', category: 'সৃজনশীল', minClass: 6, maxClass: 10 },
      { id: 'pat-sci-diag', title: 'চিত্র অঙ্কন / ব্যবহারিক ও গাণিতিক সমস্যা', category: 'ব্যবহারিক', minClass: 6, maxClass: 10 }
    ]
  },
  {
    packKey: 'general-1st',
    subjectKey: 'other',
    titleBn: 'সাধারণ পাঠ ও প্রশ্ন অনুশীলন ধাঁচ',
    items: [
      { id: 'pat-gen-word', title: 'শব্দার্থ, বাক্যগঠন ও ব্যাকরণ চর্চা', category: 'মৌলিক', minClass: 1, maxClass: 10 },
      { id: 'pat-gen-short', title: 'সংক্ষিপ্ত প্রশ্নোত্তর ও শূন্যস্থান', category: 'সংক্ষিপ্ত', minClass: 1, maxClass: 10 },
      { id: 'pat-gen-cq', title: 'সৃজনশীল / রচনামূলক প্রশ্ন (CQ)', category: 'সৃজনশীল', minClass: 6, maxClass: 10 },
      { id: 'pat-gen-spell', title: 'বানান ও হাতের লেখা (Dictation)', category: 'লেখা', minClass: 1, maxClass: 8 }
    ]
  }
];

const emptyUserState = () => ({
  schemaVersion: 1,
  updatedAt: '',
  editionsMeta: {},
  activatedPacks: {},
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

export function createCurriculumDB({ baseUrl, dataRoot: customRoot, fetchFn, fetcher, ephemeral = false } = {}) {
  const dataRoot = baseUrl || customRoot || new URL('../data/curriculum/', import.meta.url).href;
  const doFetch = fetchFn || fetcher || (typeof globalThis.fetch === 'function' ? globalThis.fetch.bind(globalThis) : null);

  let idb = null;
  let initialized = false;
  let userState = ephemeral ? emptyUserState() : loadMirror();
  let indexDoc = null;
  const loadedClasses = new Map(); // editionId:classNo -> { books, nodes }
  const memoryClassDocs = new Map(); // cacheKey -> raw class JSON (OTA / in-session cache)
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
        activatedPacks: parsed?.activatedPacks && typeof parsed.activatedPacks === 'object' && !Array.isArray(parsed.activatedPacks) ? parsed.activatedPacks : {},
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
    const map = new Map(DEFAULT_EDITIONS.map(e => [e.id, { ...e }]));
    if (Array.isArray(indexDoc?.editions)) {
      indexDoc.editions.forEach(e => {
        if (e?.id) map.set(e.id, { ...(map.get(e.id) || {}), ...e, classes: Array.isArray(e.classes) ? e.classes.map(c => c.classNo || c) : (map.get(e.id)?.classes || []) });
      });
    }
    const customEditions = Object.values(userState.editionsMeta || {});
    customEditions.forEach(e => {
      if (e?.id) map.set(e.id, { ...(map.get(e.id) || {}), ...e });
    });
    return [...map.values()];
  }

  function registerEdition(edition) {
    if (!edition?.id) throw new Error('Edition id is required');
    userState.editionsMeta[edition.id] = { ...edition };
    persistUserState();
    return userState.editionsMeta[edition.id];
  }

  function findEdition({ curriculum = 'madrasa', classNo = 1, academicYear = null, includeBundledOnly = false } = {}) {
    const cur = normalizeCurriculum(curriculum);
    const cls = parseClassNo(classNo);
    const stream = streamFor(cur, cls);
    const editions = getEditions().filter(e => {
      if (e.curriculum !== cur || e.stream !== stream) return false;
      if (includeBundledOnly && e.source === 'ota-remote') return false;
      if (e.source === 'ota-remote' && Array.isArray(e.otaClasses) && !e.otaClasses.includes(cls)) return false;
      return true;
    });
    if (academicYear) {
      const exact = editions.find(e => e.academicYear === Number(academicYear));
      if (exact) return exact;
    }
    const actives = editions.filter(e => e.status === 'active').sort((a, b) => (b.academicYear || 0) - (a.academicYear || 0));
    return actives[0] || editions[0] || DEFAULT_EDITIONS[0];
  }

  async function loadClassEdition({ curriculum = 'madrasa', classNo = 1, academicYear = null, group = '' } = {}) {
    await init();
    const cls = parseClassNo(classNo);
    let edition = findEdition({ curriculum, classNo: cls, academicYear });
    let cacheKey = `${edition.id}:c${cls}`;
    let entry = loadedClasses.get(cacheKey);

    if (!entry) {
      let doc = null;
      if (memoryClassDocs.has(cacheKey)) {
        doc = memoryClassDocs.get(cacheKey);
      } else if (edition.source === 'ota-remote') {
        const otaCached = await readCachedClassDoc(cacheKey);
        if (otaCached && Array.isArray(otaCached.books)) {
          doc = otaCached;
        } else if (edition.remoteBaseUrl && edition.classFiles?.[cls]) {
          const remoteBase = edition.remoteBaseUrl.endsWith('/') ? edition.remoteBaseUrl : `${edition.remoteBaseUrl}/`;
          const remoteDoc = await fetchJsonSafe(new URL(edition.classFiles[cls], remoteBase).href);
          if (remoteDoc && Array.isArray(remoteDoc.books)) {
            doc = remoteDoc;
            memoryClassDocs.set(cacheKey, remoteDoc);
            await cacheClassDoc(cacheKey, remoteDoc);
          }
        }
        if (!doc) {
          // OTA edition record synced via backup without cached file: gracefully fall back to local bundled pack
          edition = findEdition({ curriculum, classNo: cls, includeBundledOnly: true });
          cacheKey = `${edition.id}:c${cls}`;
          entry = loadedClasses.get(cacheKey);
        }
      }

      if (!entry && !doc) {
        const idx = await loadIndex();
        let relPath = null;
        if (Array.isArray(idx?.editions)) {
          const edEntry = idx.editions.find(e => e.id === edition.id)
            || idx.editions.find(e => e.curriculum === edition.curriculum && e.stream === edition.stream && e.status === 'active');
          relPath = edEntry?.classes?.find(c => c.classNo === cls)?.file || null;
        } else if (idx?.curriculum === edition.stream && Array.isArray(idx.classes)) {
          relPath = idx.classes.find(c => c.classNo === cls)?.file || null;
        }

        if (relPath) {
          doc = await fetchJsonSafe(new URL(relPath, dataRoot).href);
          if (doc) await cacheClassDoc(cacheKey, doc);
        }
        if (!doc) doc = await readCachedClassDoc(cacheKey);
      }

      if (!entry) {
        if (!doc || !Array.isArray(doc.books)) {
          // Do not cache transient offline/fetch misses in loadedClasses so retries succeed immediately
          return { edition, classNo: cls, books: [], nodes: [], available: false };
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
            paper: b.paper || detectPaperNo(b.bookTitle) || null,
            groups: Array.isArray(b.groups) && b.groups.length ? b.groups : null,
            structure: b.structure || '',
            maxDepth: b.maxDepth || 1,
            nodeCount: flat.length,
            leafCount: flat.filter(n => n.isLeaf).length,
            bookNotes: b.bookNotes || [],
            placeholder: Boolean(b.placeholder)
          };
          books.push(bookRow);
          booksTable.set(bookRow.id, bookRow);
          flat.forEach(n => {
            nodes.push(n);
            nodesTable.set(n.id, n);
          });
        }
        entry = { edition, classNo: cls, books, nodes, available: true };
        loadedClasses.set(cacheKey, entry);
      }
    }

    if (group) {
      const grpBooks = filterBooksByGroup(entry.books, group);
      const grpBookIds = new Set(grpBooks.map(b => b.id));
      return {
        ...entry,
        books: grpBooks,
        nodes: entry.nodes.filter(n => grpBookIds.has(n.bookId))
      };
    }
    return entry;
  }

  function makePackKey({ curriculum = 'madrasa', classNo = 1, group = '' } = {}) {
    const cur = normalizeCurriculum(curriculum);
    const cls = parseClassNo(classNo);
    const grp = cls >= 9 ? normalizeGroup(group) : 'general';
    return `${cur}:c${cls}:${grp}`;
  }

  function getClassPackStatus({ curriculum = 'madrasa', classNo = 1, group = '' } = {}) {
    const cur = normalizeCurriculum(curriculum);
    const cls = parseClassNo(classNo);
    const key = makePackKey({ curriculum: cur, classNo: cls, group });
    const edition = findEdition({ curriculum: cur, classNo: cls });
    const activeMeta = userState.activatedPacks?.[key] || null;
    return {
      packKey: key,
      activated: Boolean(activeMeta),
      activeMeta,
      edition
    };
  }

  async function activateClassPack({ curriculum = 'madrasa', classNo = 1, group = '' } = {}) {
    await init();
    const cur = normalizeCurriculum(curriculum);
    const cls = parseClassNo(classNo);
    const key = makePackKey({ curriculum: cur, classNo: cls, group });
    const loaded = await loadClassEdition({ curriculum: cur, classNo: cls, group });
    if (!loaded.available || !loaded.books?.length) {
      return { ok: false, reason: 'unavailable', status: getClassPackStatus({ curriculum: cur, classNo: cls, group }), loaded };
    }
    if (!userState.activatedPacks || typeof userState.activatedPacks !== 'object') userState.activatedPacks = {};
    userState.activatedPacks[key] = {
      packKey: key,
      curriculum: cur,
      classNo: cls,
      group: cls >= 9 ? normalizeGroup(group) : 'general',
      editionId: loaded.edition?.id || '',
      dataVersion: loaded.edition?.dataVersion || '2026-12-r1',
      academicYear: loaded.edition?.academicYear || 2026,
      bookCount: loaded.books?.length || 0,
      activatedAt: new Date().toISOString()
    };
    persistUserState();
    return { ok: true, status: getClassPackStatus({ curriculum: cur, classNo: cls, group }), loaded };
  }

  async function checkAndApplyRemoteCurriculumUpdates({
    remoteBaseUrl = 'https://robiul20202090.github.io/student-progress-tracker/data/curriculum/',
    curriculum = 'madrasa',
    classNo = 1,
    group = '',
    apply = true
  } = {}) {
    await init();
    if (!doFetch) return { ok: false, checked: false, reason: 'no-fetch' };
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return { ok: false, checked: false, reason: 'offline' };
    }
    const cur = normalizeCurriculum(curriculum);
    const cls = parseClassNo(classNo);
    const stream = streamFor(cur, cls);
    const localEdition = findEdition({ curriculum: cur, classNo: cls });
    const idxUrl = `${remoteBaseUrl.replace(/\/+$/, '')}/index.json?t=${Date.now()}`;
    const remoteIdx = await fetchJsonSafe(idxUrl);
    if (!remoteIdx) return { ok: false, checked: false, reason: 'fetch-failed' };

    const candidates = Array.isArray(remoteIdx.editions)
      ? remoteIdx.editions.filter(e => e.curriculum === cur && e.stream === stream && e.status === 'active')
      : (remoteIdx.curriculum === stream ? [remoteIdx] : []);
    candidates.sort((a, b) => (Number(b.academicYear || 0) - Number(a.academicYear || 0)));
    const remoteEdition = candidates[0] || null;
    const remoteClsEntry = remoteEdition?.classes?.find(c => c.classNo === cls) || null;
    const remoteVer = remoteEdition?.dataVersion || '';
    const remoteYear = Number(remoteEdition?.academicYear || 2026);
    const localVer = localEdition?.dataVersion || '';
    const localYear = Number(localEdition?.academicYear || 2026);

    const hasUpdate = Boolean(
      remoteEdition && remoteClsEntry?.file &&
      (remoteYear > localYear || (remoteVer && remoteVer !== localVer))
    );

    if (!hasUpdate || !apply) {
      return {
        ok: true,
        checked: true,
        updateAvailable: hasUpdate,
        applied: false,
        localVersion: localVer,
        remoteVersion: remoteVer || localVer,
        localYear,
        remoteYear
      };
    }

    const classUrl = new URL(remoteClsEntry.file, remoteBaseUrl.endsWith('/') ? remoteBaseUrl : `${remoteBaseUrl}/`).href + `?t=${Date.now()}`;
    const doc = await fetchJsonSafe(classUrl);
    if (!doc || !Array.isArray(doc.books)) {
      return { ok: false, checked: true, updateAvailable: true, applied: false, reason: 'invalid-class-doc' };
    }

    const editionId = remoteEdition.id || `${stream}-${remoteYear}`;
    const prevMeta = userState.editionsMeta?.[editionId];
    const nextEdition = {
      id: editionId,
      curriculum: cur,
      stream,
      academicYear: remoteYear,
      dataVersion: remoteVer || `${remoteYear}-ota`,
      status: 'active',
      classes: Array.isArray(remoteEdition.classes) ? remoteEdition.classes.map(c => c.classNo || c) : [cls],
      otaClasses: [...new Set([...(Array.isArray(prevMeta?.otaClasses) ? prevMeta.otaClasses : []), cls])],
      classFiles: { ...(prevMeta?.classFiles || {}), [cls]: remoteClsEntry.file },
      remoteBaseUrl: remoteBaseUrl.endsWith('/') ? remoteBaseUrl : `${remoteBaseUrl}/`,
      source: 'ota-remote'
    };
    const cacheKey = `${nextEdition.id}:c${cls}`;
    memoryClassDocs.set(cacheKey, doc);
    await cacheClassDoc(cacheKey, doc);
    registerEdition(nextEdition);
    loadedClasses.delete(cacheKey);
    const loaded = await loadClassEdition({ curriculum: cur, classNo: cls, academicYear: remoteYear, group });
    const key = makePackKey({ curriculum: cur, classNo: cls, group });
    userState.activatedPacks[key] = {
      ...(userState.activatedPacks?.[key] || {}),
      packKey: key,
      curriculum: cur,
      classNo: cls,
      group: cls >= 9 ? normalizeGroup(group) : 'general',
      editionId: nextEdition.id,
      dataVersion: nextEdition.dataVersion,
      academicYear: remoteYear,
      bookCount: loaded.books?.length || 0,
      activatedAt: new Date().toISOString()
    };
    persistUserState();
    return {
      ok: true,
      checked: true,
      updateAvailable: true,
      applied: true,
      localVersion: localVer,
      remoteVersion: nextEdition.dataVersion,
      localYear,
      remoteYear,
      bookCount: loaded.books?.length || 0
    };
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
    let bestKey = null;
    let bestLen = 0;
    for (const [key, aliases] of BUILTIN_SUBJECT_ALIASES) {
      for (const alias of aliases) {
        const norm = normalizeText(alias);
        if (!norm) continue;
        const isAsciiWord = /^[a-z0-9\s&-]+$/.test(norm);
        let matched = false;
        if (isAsciiWord) {
          const esc = norm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          matched = new RegExp(`(?:^|[^a-z0-9])${esc}(?:$|[^a-z0-9])`).test(clean);
        } else {
          matched = clean.includes(norm);
        }
        if (matched && norm.length > bestLen) {
          bestKey = key;
          bestLen = norm.length;
        }
      }
    }
    return bestKey;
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

  function detectPatternPackKey(subjectName = '', explicitSubjectKey = '', explicitPaper = null) {
    const key = explicitSubjectKey || resolveSubjectKey(subjectName) || '';
    const pNo = explicitPaper ?? detectPaperNo(subjectName);
    if (key === 'bangla') return pNo === 2 ? 'bangla-2nd' : 'bangla-1st';
    if (key === 'bangla-rapid') return 'bangla-1st';
    if (key === 'english') return pNo === 2 ? 'english-2nd' : 'english-1st';
    if (key === 'arabic') return pNo === 1 ? 'arabic-1st' : 'arabic-2nd';
    if (key === 'math' || key === 'higher-math') return 'math';
    if (key === 'accounting' || key === 'business-ent' || key === 'finance') return 'commerce-acct';
    if (key === 'quran-tajweed' || key === 'tajweed') return 'quran-tajweed';
    if (['science', 'physics', 'chemistry', 'biology', 'bgs', 'history', 'islamic-history', 'geography', 'economics', 'civics', 'ict', 'aqidah-fiqh', 'hindu-religion', 'agriculture', 'home-science', 'hadith'].includes(key)) return 'science-cq';
    return 'general-1st';
  }

  function getQuestionPatterns({ curriculum = 'madrasa', classNo = 1, subjectName = '', subjectKey = '', packKey = '' } = {}) {
    const cur = normalizeCurriculum(curriculum);
    const cls = parseClassNo(classNo);
    const resolvedKey = subjectKey || resolveSubjectKey(subjectName) || 'other';
    const resolvedPack = packKey || detectPatternPackKey(subjectName, resolvedKey);

    const builtinPack = BUILTIN_PATTERN_PACKS.find(p => p.packKey === resolvedPack)
      || BUILTIN_PATTERN_PACKS.find(p => p.packKey === 'general-1st');

    const builtinRows = (builtinPack?.items || [])
      .filter(it => (it.minClass ?? 1) <= cls && cls <= (it.maxClass ?? 10))
      .map(it => ({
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
    getClassPackStatus,
    activateClassPack,
    checkAndApplyRemoteCurriculumUpdates,
    resolveSubjectKey,
    setSubjectAlias,
    detectPatternPackKey,
    detectPaperNo,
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
        activatedPacks: incoming.activatedPacks && typeof incoming.activatedPacks === 'object' && !Array.isArray(incoming.activatedPacks) ? incoming.activatedPacks : {},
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
