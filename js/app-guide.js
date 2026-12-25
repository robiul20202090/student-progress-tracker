/**
 * Shared Interactive App Guide, Scenario Handbook & Spotlight Walkthrough Engine
 * Works across Dashboard, Batches, and Student Workspace Next (CSP-safe, zero dependencies).
 */

const GUIDE_SEEN_KEY = 'spt-guide-seen-v1';

const isEn = () => {
  if (location.pathname.includes('/student-workspace')) {
    return localStorage.getItem('spt-workspace-language-v1') === 'en';
  }
  return localStorage.getItem('spt-language-v1') === 'en';
};

const txt = (bn, en) => (isEn() ? en : bn);
const bnNum = n => (isEn() ? String(n) : String(n).replace(/\d/g, d => '০১২৩৪৫৬৭৮৯'[Number(d)]));

function readSeenMap() {
  try {
    const raw = JSON.parse(localStorage.getItem(GUIDE_SEEN_KEY) || '{}');
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  } catch {
    return {};
  }
}

export function markSceneSeen(sceneId) {
  if (!sceneId) return;
  const map = readSeenMap();
  map[sceneId] = true;
  try { localStorage.setItem(GUIDE_SEEN_KEY, JSON.stringify(map)); } catch { /* ignore */ }
}

export function hasSeenScene(sceneId) {
  return Boolean(readSeenMap()[sceneId]);
}

export function resetAllGuideTours() {
  try { localStorage.removeItem(GUIDE_SEEN_KEY); } catch { /* ignore */ }
}

export const GUIDE_SECTIONS = [
  {
    id: 'student-setup',
    cat: 'dashboard',
    tourId: 'dash-students',
    titleBn: '১. শিক্ষার্থী যোগ, পাঠ্যক্রম ও বিভাগ/গ্রুপ',
    titleEn: '1. Add Student, Curriculum & Stream/Group',
    summaryBn: 'মাদরাসা (ইবতেদায়ী ও দাখিল ১–১০), সাধারণ (বাংলা মাধ্যম ১–১০) এবং ইংলিশ ভার্সন (১–১০) অনুযায়ী আলাদা শিক্ষার্থী তৈরি করা যায়। ৯ম–১০ম শ্রেণি বাছাই করলে সাধারণ, বিজ্ঞান, মানবিক, ব্যবসায় শিক্ষা বা মুজাব্বিদ গ্রুপ স্বয়ংক্রিয়ভাবে আসে।',
    summaryEn: 'Create students across Madrasa (1–10), General (1–10), or English Version (1–10). Selecting Class 9–10 automatically unlocks Stream/Group options (General, Science, Humanities, Business, or Muzabbid).',
    exampleBn: 'একজন ক্লাস ৯ বিজ্ঞানের ছাত্রের প্রোফাইল খুলতে: "＋ শিক্ষার্থী যোগ করুন" → পাঠ্যক্রম দিন → শ্রেণি "9" → বিভাগ "বিজ্ঞান" বেছে "✨ শ্রেণি ও গ্রুপের বিষয়" বাটনে চাপুন; সাথে সাথে পদার্থবিজ্ঞান, রসায়ন, জীববিজ্ঞান ও উচ্চতর গণিত যুক্ত হবে।',
    exampleEn: 'Example (Class 9 Science student): Click "+ Add Student" -> select curriculum -> Class 9 -> Stream "Science" -> tap "Load Class & Stream Subjects" to auto-fill Physics, Chemistry, Biology & Higher Math.',
    bestBn: 'শিক্ষার্থী সংরক্ষণের পর পপ-আপে "📥 এখনই প্যাক চালু করুন" দিলে প্রথম দিন থেকেই অফলাইনে বই ও প্রশ্নের ধরন প্রস্তুত থাকবে।'
    ,bestEn: 'Confirming "Activate Pack Now" right after creating a student prepares all textbooks and question patterns offline immediately.'
  },
  {
    id: 'pack-and-ota',
    cat: 'dashboard',
    tourId: 'ws-weekly',
    titleBn: '২. শ্রেণির বই প্যাক চালু ও ২০২৭ আপডেট খুঁজুন বাটন',
    titleEn: '2. Dual-Purpose Class Pack Activate & Syllabus Update Button',
    summaryBn: 'শিক্ষার্থীর কর্মক্ষেত্রের উপরের এই একটি বাটন দুটি কাজ করে: প্যাক চালু না থাকলে "📥 শ্রেণির বই ও ধরন প্যাক চালু করুন" হিসেবে কাজ করে; চালু হওয়ার পর এটি "🔄 সিলেবাস আপডেট খুঁজুন" বাটনে বদলে যায়।',
    summaryEn: 'This smart button inside the student header serves two purposes: before activation it unlocks offline books & patterns; once activated it transforms into a live Syllabus/Book Update checker.',
    exampleBn: 'নতুন বছর (যেমন ২০২৭) NCTB নতুন বই বা অধ্যায় পরিবর্তন করলে পুরো APK আনইনস্টল না করেই শুধু "🔄 সিলেবাস আপডেট খুঁজুন" চাপুন—আপনার পুরোনো টিক-চিহ্ন অক্ষত রেখেই নতুন বই সিঙ্ক হয়ে যাবে।',
    exampleEn: 'Example (2027 NCTB textbook changes): Tap "Check Syllabus Updates" online without reinstalling the app—new chapters download cleanly while preserving all previous student ticks.',
    bestBn: 'প্রতি শিক্ষার্থীর জন্য শুধু সেই শ্রেণি ও গ্রুপের বই লোড হয় বলে ফোনের মেমরি হালকা থাকে এবং ইন্টারনেট ছাড়াই চলে।'
    ,bestEn: 'Only the selected class and stream pack is loaded per student, keeping storage lightweight and fast offline.'
  },
  {
    id: 'three-dot-menu',
    cat: 'dashboard',
    tourId: 'dash-overview',
    titleBn: '৩. উপরের ৩-ডট (⋮) মেনু ও সেটিংস',
    titleEn: '3. Top-Right Menu (⋮), Theme & Layout Settings',
    summaryBn: 'ড্যাশবোর্ডের ডান কোণে ⋮ বোতামে পাবেন: রঙ ও থিম (টিল / ইন্ডিগো · ডার্ক / লাইট), ব্যাকআপ JSON, ডেটা লাইব্রেরি, ৩০-দিনের ট্র্যাশ, অ্যাপ আপডেট যাচাই, সমস্যা রিপোর্ট ও এই পূর্ণ গাইড।',
    summaryEn: 'The top-right ⋮ menu houses Teal/Indigo themes, Full JSON Backup/Restore, Relational Data Library, 30-day Trash recovery, App Update check, Bug Report, and this Full Guide.',
    exampleBn: 'মুছে ফেলা শিক্ষার্থীর ডেটা ট্র্যাশ (🗑) থেকে ৩০ দিনের মধ্যে সব রিপোর্টসহ ফিরিয়ে আনা যায়। আর সাপ্তাহিক রিপোর্টের টুলবার/ফুটার স্টাইল পছন্দ করতে "⚙ সেটিংস ও লেআউট" ব্যবহার করুন।',
    exampleEn: 'Example: Accidentally deleted a student? Open Trash (🗑) in ⋮ to restore everything within 30 days. Use Settings (⚙) to pick your favorite Weekly Toolbar (A/B/C) & Footer (1/2/3).',
    bestBn: 'সপ্তাহে অন্তত একবার ⋮ → ব্যাকআপ ও ডেটা থেকে JSON ব্যাকআপ ডাউনলোড করে রাখলে ফোন নষ্ট হলেও কোনো তথ্য হারাবে না।'
    ,bestEn: 'Download a JSON backup weekly from ⋮ -> Backup & Data so zero student records are ever lost.'
  },
  {
    id: 'weekly-report',
    cat: 'workspace',
    tourId: 'ws-weekly',
    titleBn: '৪. সাপ্তাহিক রিপোর্ট, বই/ধাঁচ পিকার ও তাৎক্ষণিক অভিভাবক সতর্কতা',
    titleEn: '4. Weekly Report, Book/Pattern Picker & Parent Alerts',
    summaryBn: 'প্রতিদিনের বিষয়ের পাশে "📚 বই/ধাঁচ" চাপলে নির্দিষ্ট শ্রেণির বইয়ের অধ্যায় (১ম ও ২য় পত্র আলাদাভাবে), প্রশ্নের ধরন ও আপনার নিজস্ব Auto-Library চলে আসে। এক ক্লিকে "✓ সম্পন্ন" দিলে চেকলিস্ট ও অগ্রগতি আপডেট হয়।',
    summaryEn: 'Tap "Book/Pattern" on any subject to pick exact textbook chapters (1st/2nd paper matched automatically), question patterns, or Auto-Library lessons. Marking "✓ Done" syncs directly to Checklist & Progress.',
    exampleBn: 'কোনো ছাত্র পড়া না করলে বা হোমওয়ার্ক বাকি রাখলে ট্যাগ চিহ্ন দিন এবং মন্তব্য লিখে "অভিভাবককে জানান" টিক দিন—রিপোর্টের উপর লাল/হলুদ সতর্কতা হিসেবে সাথে সাথে যুক্ত হবে।',
    exampleEn: 'Example: If a student misses homework, select a status tag, write a brief note, and tick "Notify Guardian"—it appears in the parent report and offline HTML scorecard.',
    bestBn: 'বাস্তব মাস ও ক্যালেন্ডার অনুযায়ী "+ মাস" যোগ করলে প্রতিটি সপ্তাহ ও দিনের আসল তারিখ স্বয়ংক্রিয়ভাবে বসে যাবে।'
    ,bestEn: 'Use "+ Add Month" with real calendar month/year selection so week tabs show exact real dates automatically.'
  },
  {
    id: 'checklist-difficulty',
    cat: 'workspace',
    tourId: 'ws-checklist',
    titleBn: '৫. চেকলিস্ট, Auto-Library ও সহজ / মধ্যম / কঠিন ট্যাগ',
    titleEn: '5. Dual-Track Checklist & Easy / Medium / Hard Tags',
    summaryBn: 'চেকলিস্ট দুই ট্র্যাকে চলে: 📖 বইয়ের অধ্যায় (ধাপে ধাপে সাব-টপিকসহ) এবং 🎯 প্রশ্নের ধরন (যেমন বাংলা ২য় পত্র ব্যাকরণ, CQ/MCQ)। প্রতিটি অধ্যায় ও ধাপে আপনি শিক্ষার্থীভেদে "🟢 সহজ", "🟡 মধ্যম" বা "🔴 কঠিন" ট্যাগ বসাতে পারেন।',
    summaryEn: 'Tracks both 📖 Textbook Chapters and 🎯 Question Patterns (2nd paper grammar, CQ/MCQ). Click the "🏷️ Level" pill on any chapter or sub-step to tag it Easy (🟢), Medium (🟡), or Hard (🔴) per student.',
    exampleBn: 'একজন ছাত্র বীজগণিত সহজে পারে কিন্তু জ্যামিতি কঠিন মনে করে—তাই অন্য ছাত্রের বই না বদলে শুধু এই ছাত্রের চেকলিস্টে জ্যামিতিকে "🔴 কঠিন" ট্যাগ দিন; পরে "🔴 কঠিন" ফিল্টার চেপে দ্রুত রিভিশন দিন।',
    exampleEn: 'Example: A student finds Geometry tough. Tag Geometry sub-steps as "🔴 Hard" without changing textbook order; later tap the "🔴 Hard" filter chip before exams to focus revision.',
    bestBn: '"✨ বই ও ধরন থেকে স্বয়ংক্রিয় সিলেবাস" উইজার্ড দিয়ে পুরোনো টিক না মুছেই পুরো শ্রেণির অধ্যায় + প্রশ্নের ধরন একসাথে মার্জ করা যায়।'
    ,bestEn: 'Use the "Auto-Build Syllabus" wizard anytime to merge missing chapters and patterns safely without erasing existing ticks.'
  },
  {
    id: 'progress-and-exams',
    cat: 'workspace',
    tourId: 'ws-exams',
    titleBn: '৬. সিলেবাস অগ্রগতি চার্ট ও পরীক্ষা মূল্যায়ন',
    titleEn: '6. Syllabus Progress Charts & Exam Evaluation',
    summaryBn: 'চেকলিস্টের প্রতিটি টিক ও অনুশীলন বাক্স থেকে সিলেবাস অগ্রগতি স্বয়ংক্রিয়ভাবে হিসাব হয় (বই বনাম প্রশ্নের ধরন আলাদাভাবে)। পরীক্ষায় প্রাপ্ত নম্বর, মোট নম্বর ও সিলেবাসের কোন কোন অধ্যায় পরীক্ষার আওতাভুক্ত তা সংরক্ষণ করা যায়।',
    summaryEn: 'Syllabus Progress computes completion live from Checklist ticks and practice boxes (Book vs Pattern). Exams support multiple subjects, marks, and linking exact syllabus chapters covered.',
    exampleBn: 'মাসিক পরীক্ষার আগে "পরীক্ষার ফলাফল" ট্যাবে গিয়ে "+ নতুন পরীক্ষা" দিন এবং সিলেবাস স্কোপ থেকে অধ্যায় ২ ও ৩ নির্বাচন করে নম্বর তুলুন—অভিভাবক সহজেই বুঝবেন কোন অধ্যায়ে নম্বর কম বা বেশি।',
    exampleEn: 'Example: Create a Monthly Test under Exams, select covered chapters in Syllabus Scope, and enter marks so parents see exact performance context.',
    bestBn: 'প্রগ্রেস স্ক্রিনে প্রিন্ট বাটন চাপলে ইন্টারঅ্যাকটিভ বাটন লুকিয়ে পরিষ্কার ছাপার উপযোগী সারাংশ তৈরি হয়।'
    ,bestEn: 'Print directly from Progress or Checklist—interactive editing pills hide automatically on paper.'
  },
  {
    id: 'batch-sheets',
    cat: 'batches',
    tourId: 'dash-batches',
    titleBn: '৭. ব্যাচ ক্লাস শিট, উপস্থিতি, ক্লাস টেস্ট ও মাসিক ফি',
    titleEn: '7. Batch Class Sheets, 1-Tap Attendance, Class Tests & Fees',
    summaryBn: 'একই সাথে একাধিক শিক্ষার্থীর ব্যাচ তৈরি করে মাসিক ক্লাস শিট, ১-ট্যাপ উপস্থিতি, ক্লাস টেস্ট/মেধাক্রম এবং ১-ট্যাপ ফি ও বকেয়া রিমাইন্ডার পরিচালনা করুন।',
    summaryEn: 'Manage group batches with a fast Monthly Class Sheet, 1-tap attendance, Class Test (CT) rankings, and 1-tap fee & due reminder tools.',
    exampleBn: 'ক্লাসে ঢুকেই উপস্থিতির ঘরে "✓ সবাই উপস্থিত" চাপুন এবং শুধু যে ১–২ জন অনুপস্থিত বা দেরি করেছে তাদের বদলান—১০ সেকেন্ডে পুরো ব্যাচের হাজিরা হয়ে যাবে!',
    exampleEn: 'Example: Tap "✓ All Present" for the day, then adjust only the 1–2 absent or late learners—takes 10 seconds instead of marking everyone manually.',
    bestBn: 'রুটিন বদলালে আগে লেখা ক্লাস নষ্ট হয় না; নতুন মাসে রুটিন চালু করতে চাইলে ক্লাস শিট থেকে "প্রয়োগ করুন" চাপুন।'
    ,bestEn: 'Editing a routine never overwrites past written classes; click "Apply" when you want new empty slots filled.'
  },
  {
    id: 'cloud-backup-guardian',
    cat: 'cloud',
    tourId: 'dash-overview',
    titleBn: '৮. ক্লাউড সিঙ্ক, অফলাইন HTML ও অভিভাবক রুম',
    titleEn: '8. Cloud Sync, Offline Guardian HTML & Live Rooms',
    summaryBn: 'উপরে ক্লাউড আইকন দিয়ে Google সাইন-ইন করলে ডিভাইস বদলেও তথ্য সিঙ্ক থাকে। অভিভাবককে রিপোর্ট দিতে অফলাইন HTML ফাইল (ইন্টারনেট ছাড়াই ফোনে খোলে) অথবা অনলাইন রুম লিংক দিন।',
    summaryEn: 'Sign in with Google from the Cloud badge to keep multi-device sync safe. Share progress via standalone Offline Guardian HTML files or read-only Online Rooms.',
    exampleBn: 'অভিভাবকের ফোনে অ্যাপ না থাকলে কর্মক্ষেত্র থেকে "📄 অফলাইন অভিভাবক HTML" ডাউনলোড করে WhatsApp/Telegram-এ পাঠান; অভিভাবক ফাইলটি খুললেই সম্পূর্ণ রিপোর্ট দেখতে পাবেন (আপনার গোপন "সহজ/কঠিন" বা প্রাইভেট নোট ছাড়াই!)।',
    exampleEn: 'Example: Tap "Offline Guardian HTML" and send the file over WhatsApp—parents open a full interactive report card offline without seeing private teacher difficulty tags or unshared notes.',
    bestBn: 'ক্লাউড আইকন সবুজ মানে নিরাপদে সিঙ্ক হয়েছে, কালো মানে সিঙ্ক নেই/লগইন বাকি, আর লাল মানে নেটওয়ার্ক বা অনুমতি সমস্যা—ট্যাপ করেই "এখনই সিঙ্ক করুন" চালাতে পারবেন।'
    ,bestEn: 'Cloud indicator meanings: Green = synced, Dark/Grey = not connected, Red = error/offline. Tap it anytime for manual Sync Now.'
  }
];

export const TOUR_SCENES = {
  'dash-overview': {
    labelBn: 'ড্যাশবোর্ড',
    labelEn: 'Dashboard',
    steps: [
      {
        selector: '[data-action="new-student"]',
        titleBn: 'এখান থেকে শুরু: নতুন শিক্ষার্থী যোগ করুন',
        titleEn: 'Start Here: Add a Student',
        bodyBn: 'নতুন শিক্ষার্থী তৈরি করতে এখানে চাপুন। পাঠ্যক্রম (মাদরাসা / সাধারণ / ইংলিশ ভার্সন), শ্রেণি ১–১০ এবং ৯ম–১০ম শ্রেণির বিভাগ (বিজ্ঞান/মানবিক/ব্যবসায়/মুজাব্বিদ) নির্ধারণ করা যায়।',
        bodyEn: 'Tap here to add a learner. Pick curriculum (Madrasa / General / English Version), Class 1–10, and Class 9–10 stream/group.',
        tipBn: 'টিপস: শিক্ষার্থী যোগ করার সাথে সাথেই ওই শ্রেণির বই প্যাক অফলাইনে চালু করার অপশন পাবেন।'
        ,tipEn: 'Tip: You can activate the offline textbook pack right after saving.'
      },
      {
        selector: '.launch-card.blue, [data-view="students"]',
        titleBn: 'শিক্ষার্থী কর্মক্ষেত্র',
        titleEn: 'Students & Workspaces',
        bodyBn: 'প্রতিটি শিক্ষার্থীর আলাদা সাপ্তাহিক রিপোর্ট, বই-ভিত্তিক চেকলিস্ট, অগ্রগতি চার্ট ও পরীক্ষার খাতা এখান থেকে খুলবেন।',
        bodyEn: 'Open each student’s individual Weekly Report, Checklist, Syllabus Progress, and Exam Tracker.',
        tipBn: 'উদাহরণ: কোনো ছাত্রের আজকের পড়া লিখতে চাইলে "শিক্ষার্থী" ট্যাবে গিয়ে "কর্মক্ষেত্র খুলুন →" চাপুন।',
        tipEn: 'Example: Open "Students" -> "Open workspace →" to record today’s lesson.'
      },
      {
        selector: '.launch-card.teal, [data-view="batches"]',
        titleBn: 'ব্যাচ, হাজিরা ও মাসিক ফি',
        titleEn: 'Batches, Attendance & Fees',
        bodyBn: 'একাধিক শিক্ষার্থী একসাথে পড়ালে এখান থেকে ব্যাচ বানিয়ে ১-ট্যাপ উপস্থিতি, মাসিক ক্লাস শিট এবং ব্যক্তিগত ফি হিসাব রাখুন।',
        bodyEn: 'Group multiple students in Batches for 1-tap attendance, monthly class sheets, and private fee ledgers.',
        tipBn: 'ড্যাশবোর্ডের পূর্ণ শিক্ষার্থীকেও সহজেই ব্যাচের তালিকায় যুক্ত করা যায়।',
        tipEn: 'Existing dashboard students can also be linked directly into a batch.'
      },
      {
        selector: '.launch-card.ochre, [data-view="guardians"]',
        titleBn: 'অভিভাবক রিপোর্ট ও শেয়ারিং',
        titleEn: 'Guardian Reports & Sharing',
        bodyBn: 'শিক্ষার্থীর অগ্রগতির প্রিভিউ দেখতে, অফলাইনে WhatsApp-এ HTML রিপোর্ট পাঠাতে বা অনলাইন রুম লিংক দিতে এখানে যান।',
        bodyEn: 'Preview guardian scorecards, export standalone offline HTML reports, or copy read-only room links.',
        tipBn: 'গোপন শিক্ষক-নোট ও "সহজ/কঠিন" ট্যাগ অভিভাবকের কাছে যায় না।',
        tipEn: 'Private teacher notes and difficulty tags stay strictly private.'
      },
      {
        selector: '#headerCloudSlot button, #headerCloudSlot',
        shape: 'circle',
        titleBn: 'ক্লাউড সিঙ্ক অবস্থা',
        titleEn: 'Cloud Sync Status',
        bodyBn: 'সবুজ মানে নিরাপদে Google ক্লাউডে সেভ হয়েছে; কালো মানে অফলাইন মোড; লাল হলে নেট বা অনুমতি দেখুন। ট্যাপ করলে তাৎক্ষণিক সিঙ্ক অপশন পাবেন।',
        bodyEn: 'Green means synced to Google cloud, dark means offline mode, red alerts sync issues. Tap to open manual Sync controls.',
        tipBn: 'ইন্টারনেট না থাকলেও আপনার সব ডেটা নিরাপদে ডিভাইসে জমা থাকে।',
        tipEn: 'Everything keeps saving locally offline even without internet.'
      },
      {
        selector: '[data-action="toggle-header-menu"]',
        shape: 'circle',
        titleBn: '৩-ডট মেনু: পূর্ণ গাইড, ব্যাকআপ ও সেটিংস',
        titleEn: 'More Menu: Full Guide, Backup & Settings',
        bodyBn: 'যেকোনো সময় পুরো অ্যাপের উদাহরণসহ গাইড দেখতে, JSON ব্যাকআপ নিতে, থিম (টিল/ইন্ডিগো) বা ভাষা (বাংলা/EN) বদলাতে এখানে চাপুন।',
        bodyEn: 'Open this ⋮ menu anytime for the complete Scenario Guide, JSON Backups, Theme/Language switch, Trash, and App Updates.',
        tipBn: 'এই মেনুর "📖 পূর্ণ গাইড ও উদাহরণ" থেকে যেকোনো ট্যুর আবার চালু করা যায়!',
        tipEn: 'You can replay any spotlight tour from "Full Guide & Examples" inside this menu.'
      }
    ]
  },
  'dash-students': {
    labelBn: 'শিক্ষার্থী তালিকা',
    labelEn: 'Students List',
    steps: [
      {
        selector: '[data-action="new-student"]',
        titleBn: 'নতুন শিক্ষার্থী ও স্ট্রিম নির্বাচন',
        titleEn: 'Add Student & Select Stream',
        bodyBn: 'এখান থেকে নতুন শিক্ষার্থী যোগ করুন। ক্লাস ৯–১০ হলে বিজ্ঞান/মানবিক/ব্যবসায়/মুজাব্বিদ বিভাগ বেছে নিলে বই ও বিষয় স্বয়ংক্রিয়ভাবে সেট হয়।',
        bodyEn: 'Add a learner with exact curriculum, Class 1–10, and Class 9–10 stream.',
        tipBn: 'উদাহরণ: পরের ক্লাসে উঠলে কার্ডের নিচে "সম্পাদনা" চেপে শ্রেণি পরিবর্তন করতে পারবেন।',
        tipEn: 'Tip: Use "Edit" on any card to promote a student next academic year.'
      },
      {
        selector: '.btn-primary-open, .student-card',
        titleBn: 'কর্মক্ষেত্র খুলুন',
        titleEn: 'Open Student Workspace',
        bodyBn: 'এই বাটনে চাপ দিলে শিক্ষার্থীর সাপ্তাহিক পড়া, বই-ভিত্তিক চেকলিস্ট, অগ্রগতি ও পরীক্ষার পূর্ণ কর্মক্ষেত্র খুলবে।',
        bodyEn: 'Opens the dedicated Weekly Report, Checklist, Progress, and Exam workspace for this learner.',
        tipBn: 'টিপ: সাপ্তাহিক রিপোর্ট ও চেকলিস্টের ভিউ চাইলে কর্মক্ষেত্রের ভেতর থেকেই বদলাতে পারবেন।',
        tipEn: 'Tip: You can switch between card and compact table weekly views inside the workspace.'
      }
    ]
  },
  'dash-batches': {
    labelBn: 'ব্যাচ তালিকা',
    labelEn: 'Batch List',
    steps: [
      {
        selector: '[data-batch-action="new-batch"]',
        titleBn: 'নতুন ব্যাচ তৈরি করুন',
        titleEn: 'Create a Batch',
        bodyBn: 'কোচিং বা গ্রুপ ব্যাচের জন্য নাম, পাঠ্যক্রম, শ্রেণি, সর্বোচ্চ ৫টি বিষয় ও সাপ্তাহিক সময়সূচি দিয়ে ব্যাচ খুলুন।',
        bodyEn: 'Create a coaching/group batch with curriculum, class, up to 5 subjects, and days.',
        tipBn: 'তৈরি হওয়ার পর ব্যাচ কার্ডে চাপ দিয়ে মাসিক শিট, হাজিরা ও ফি লিখতে পারবেন।',
        tipEn: 'Tap a batch card afterwards to manage attendance, fees, and monthly lessons.'
      },
      {
        selector: '.batch-launch',
        titleBn: 'ব্যাচ কর্মক্ষেত্র খুলুন',
        titleEn: 'Open Batch Sheet',
        bodyBn: 'ব্যাচের ভেতরে গিয়ে ১-ট্যাপ উপস্থিতি, বই/ধাঁচ থেকে টপিক নির্বাচন এবং ফি হিসাব করা যাবে।',
        bodyEn: 'Tap any batch card to open attendance, topic picker, and fee ledger.',
        tipBn: 'অ্যাক্টিভ না থাকলে আগে উপরের "+ ব্যাচ যোগ করুন" দিয়ে প্রথম ব্যাচ তৈরি করুন।',
        tipEn: 'Create your first batch above if none is listed yet.'
      }
    ]
  },
  'batch-workspace': {
    labelBn: 'ব্যাচ কর্মক্ষেত্র',
    labelEn: 'Batch Workspace',
    steps: [
      {
        selector: '.batch-tabs',
        titleBn: '৫টি ব্যাচ বিভাগ (গ্রিড / স্ক্রল প্রিভিউ)',
        titleEn: '5 Batch Tabs (Grid / Scroll Preview)',
        bodyBn: 'এখান থেকে মাসিক ক্লাস শিট, শিক্ষার্থী ও উপস্থিতি, মাসিক ফি, ক্লাস টেস্ট (CT) এবং মাসিক হাইলাইট দেখা যাবে। উপরের ট্যাব ভিউ থেকে সব ৫ ট্যাব একসাথে বা ১-সারি স্ক্রল পরীক্ষা করতে পারবেন।',
        bodyEn: 'Switch between Monthly Class Sheet, Learners & Attendance, Monthly Fees, Class Tests (CT), and Monthly Highlight.',
        tipBn: 'উপস্থিতি, বকেয়া ফি ও ক্লাস টেস্টের গড়-মেধাক্রম স্বয়ংক্রিয়ভাবে মাসিক হাইলাইটে যুক্ত হয়।',
        tipEn: 'Attendance, fee dues, and Class Test ranks automatically roll into Monthly Highlight.'
      },
      {
        selector: '.quick-att-all-btn',
        shape: 'pill',
        titleBn: '১ ট্যাপে সবাই উপস্থিত',
        titleEn: '1-Tap All Present',
        bodyBn: 'এক ক্লিকেই আজকের সব শিক্ষার্থীকে উপস্থিত সংরক্ষণ করুন; এরপর কেউ অনুপস্থিত থাকলে পাশের বাটন থেকে বদলে নিন।',
        bodyEn: 'Mark everyone present in one tap, then adjust individual absences if any.',
        tipBn: 'প্রতি ক্লাসে আলাদা করে নাম খোঁজার সময় বাঁচায়।',
        tipEn: 'Saves time during busy group sessions.'
      },
      {
        selector: '[data-batch-action="pick-topic"]',
        titleBn: 'বই ও প্রশ্নের ধরন থেকে টপিক',
        titleEn: 'Book & Pattern Topic Picker',
        bodyBn: 'হাতে টাইপ করার বদলে নির্ধারিত শ্রেণির NCTB অধ্যায় বা প্রশ্নের ধরন বেছে নিতে এখানে চাপুন।',
        bodyEn: 'Pick directly from textbook chapters or question patterns instead of typing manually.',
        tipBn: 'পাশের "☐ চলমান" বাটনে চাপ দিলে ব্যাচের সিলেবাস অগ্রগতিতে যুক্ত হয়ে যায়।',
        tipEn: 'Click "Ongoing" beside it to mark the topic completed for this batch.'
      }
    ]
  },
  'ws-weekly': {
    labelBn: 'সাপ্তাহিক রিপোর্ট',
    labelEn: 'Weekly Report',
    steps: [
      {
        selector: '#wsPackActionBtn',
        titleBn: 'শ্রেণির বই প্যাক চালু ও আপডেট বাটন',
        titleEn: 'Class Pack Activate & Update Button',
        bodyBn: 'প্যাক চালু না থাকলে এখানে চাপলে শিক্ষার্থীর শ্রেণি ও গ্রুপের পাঠ্যবই এবং প্রশ্নের ধরন অফলাইনে সক্রিয় হয়। চালু হয়ে গেলে বাটনটি "🔄 সিলেবাস আপডেট খুঁজুন" হিসেবে কাজ করে।',
        bodyEn: 'Activates this student’s offline class & stream books/patterns first; once activated, checks live GitHub data for 2027 textbook updates.',
        tipBn: 'নতুন বই এলে পুরো অ্যাপ বদলাতে হবে না—শুধু এই বাটনে চাপ দিলেই চলবে।',
        tipEn: 'No APK reinstall needed when new syllabus editions publish.'
      },
      {
        selector: '#wsGuideBtn',
        shape: 'circle',
        titleBn: 'যেকোনো সময় পূর্ণ গাইড ও উদাহরণ',
        titleEn: 'Open Full Guide Anytime',
        bodyBn: 'কোন বাটনের কী কাজ, বাস্তব উদাহরণ ও অন্য ট্যাবের ট্যুর দেখতে যেকোনো সময় এই গাইড বাটনে চাপুন।',
        bodyEn: 'Open the full scenario guide or replay walkthroughs for any screen anytime.',
        tipBn: 'একটি ট্যুর দেখা শেষ হলে বারবার বিরক্ত করবে না—শুধু চাইলে এখান থেকে চালাতে পারবেন।',
        tipEn: 'Completed tours won’t repeat automatically unless you launch them here.'
      },
      {
        selector: '.tabs',
        titleBn: 'কর্মক্ষেত্রের ৪টি ধাপ',
        titleEn: '4 Workspace Views',
        bodyBn: 'সাপ্তাহিক রিপোর্টে দৈনিক মূল্যায়ন, চেকলিস্টে অধ্যায় ও সহজ/কঠিন ট্যাগ, সিলেবাস অগ্রগতিতে গড় হিসাব এবং পরীক্ষায় নম্বর রাখা হয়।',
        bodyEn: 'Weekly Report (daily tracking), Checklist (chapters & difficulty tags), Progress Charts, and Exam grading.',
        tipBn: 'প্রথমবার প্রতিটি ট্যাব খুললে সেটির সংক্ষিপ্ত নির্দেশনা একবার দেখাবে।',
        tipEn: 'Each tab shows its brief tour the very first time you open it.'
      },
      {
        selector: '.ws-guardian-bar',
        titleBn: 'অভিভাবক রিপোর্ট ও প্যাক বার',
        titleEn: 'Guardian Share & Pack Bar',
        bodyBn: 'অভিভাবকের ভিউ দেখতে, অফলাইনে WhatsApp-এ পাঠানোর HTML ফাইল নামাতে বা অনলাইন রুম লিংক কপি করতে এখানকার বাটন ব্যবহার করুন।',
        bodyEn: 'Preview Guardian portal, export Offline HTML for WhatsApp, or copy Online Room links.',
        tipBn: 'অফলাইন HTML ফাইলে আপনার ব্যক্তিগত সহজ/কঠিন ট্যাগ বা অ-শেয়ারকৃত মন্তব্য যায় না।',
        tipEn: 'Offline HTML safely hides private teacher-only difficulty tags.'
      },
      {
        selector: '.wk-period-pill, .weekly-toolbar',
        titleBn: 'মাস, সপ্তাহ ও ক্যালেন্ডার নিয়ন্ত্রণ',
        titleEn: 'Month, Week & Layout Controls',
        bodyBn: 'বাস্তব ক্যালেন্ডার মাস ও রুটিন নির্বাচন করুন। টুলবার ও ফুটারের স্টাইল বদলাতে উপরের ⚙️ সেটিংস ব্যবহার করা যায়।',
        bodyEn: 'Switch real calendar months, weeks, and active routines. Customize toolbar A/B/C in ⚙️ Settings.',
        tipBn: 'প্রতিদিনের পাঠের ঘরে "বই / ধাঁচ" চাপলে শ্রেণির বই থেকে সরাসরি অধ্যায় আসবে।',
        tipEn: 'Inside subject cells, click Book/Pattern to pull chapters straight from your active pack.'
      }
    ]
  },
  'ws-checklist': {
    labelBn: 'চেকলিস্ট ও মান ট্যাগ',
    labelEn: 'Checklist & Difficulty',
    steps: [
      {
        selector: '.chk-header-card',
        titleBn: 'বই + প্রশ্নের ধরন স্বয়ংক্রিয় সিলেবাস',
        titleEn: 'Dual-Track Auto-Build Syllabus',
        bodyBn: 'হাতে প্রতিটি অধ্যায় না লিখে উপরের "✨ বই/ধাঁচ থেকে লোড" চাপুন—পাঠ্যবইয়ের সব অধ্যায় ও প্রশ্নের ধরন একসাথে যুক্ত হবে।',
        bodyEn: 'Use Auto-Build Wizard here to load textbook chapters and Question Patterns without erasing existing ticks.',
        tipBn: 'যে বিষয়গুলো ইতিমধ্যে আছে, সেগুলোর পুরোনো টিক-চিহ্ন নিরাপদ থাকে।',
        tipEn: 'Merging never overwrites completed boxes or existing checks.'
      },
      {
        selector: '.chk-diff-pill',
        shape: 'pill',
        titleBn: 'সহজ / মধ্যম / কঠিন ট্যাগ',
        titleEn: 'Easy / Medium / Hard Tag',
        bodyBn: 'যে কোনো অধ্যায় বা উপধাপের পাশে এই ট্যাগে ট্যাপ করলে "🟢 সহজ → 🟡 মধ্যম → 🔴 কঠিন" বদলায়। বইয়ের ক্রম কখনো উল্টাপাল্টা হয় না!',
        bodyEn: 'Tap this badge on any chapter or step to tag Easy (🟢), Medium (🟡), or Hard (🔴) for this student—book sequence stays untouched.',
        tipBn: 'উদাহরণ: দুর্বল ছাত্রের কঠিন অধ্যায়গুলো লাল ট্যাগ দিয়ে চিহ্নিত করে রাখুন।',
        tipEn: 'Example: Tag tough sub-steps Red to prioritize revision before tests.'
      },
      {
        selector: '.chk-control-bar',
        titleBn: 'ট্র্যাক ফিল্টার, মান ফিল্টার ও নতুন বিষয়',
        titleEn: 'Track Filter, Level Filter & Add Subject',
        bodyBn: 'শুধু বই বা শুধু প্রশ্নের ধরন কিংবা "🔴 কঠিন" অধ্যায়গুলো আলাদাভাবে দেখতে এখানকার ফিল্টার বাটন ব্যবহার করুন; ডানপাশে নতুন বিষয় যোগ করতে পারেন।',
        bodyEn: 'Filter by Book vs Pattern track or by Easy/Medium/Hard level, and add class/stream subjects on the right.',
        tipBn: 'ফিল্টার করলে শুধু মিল থাকা অধ্যায়গুলোই দেখাবে, ক্রম একই থাকবে।',
        tipEn: 'Filtering keeps exact textbook order intact.'
      }
    ]
  },
  'ws-progress': {
    labelBn: 'সিলেবাস অগ্রগতি',
    labelEn: 'Syllabus Progress',
    steps: [
      {
        selector: '.prog-root',
        titleBn: 'লাইভ সিলেবাস অগ্রগতি হিসাব',
        titleEn: 'Live Dual-Track Progress',
        bodyBn: 'চেকলিস্ট এবং সাপ্তাহিক রিপোর্টের "✓ সম্পন্ন" থেকে এখানে 📖 বইয়ের অধ্যায় ও 🎯 প্রশ্নের ধরনের গড় অগ্রগতি আলাদাভাবে হিসাব হয়।',
        bodyEn: 'Automatically aggregates Checklist completions and Weekly Report "Done" syncs across Book vs Pattern tracks.',
        tipBn: 'অগ্রগতির শতাংশ বাড়াতে চেকলিস্ট বা সাপ্তাহিক রিপোর্টে সম্পন্ন চিহ্ন দিন।',
        tipEn: 'Mark chapters or steps done in Checklist or Weekly Report to update these charts live.'
      }
    ]
  },
  'ws-exams': {
    labelBn: 'পরীক্ষার ফলাফল',
    labelEn: 'Exam Tracker',
    steps: [
      {
        selector: '.exam-layout',
        titleBn: 'পরীক্ষা, সিলেবাস স্কোপ ও নম্বর',
        titleEn: 'Exams, Syllabus Scope & Grading',
        bodyBn: 'একাধিক পরীক্ষা যোগ করুন, প্রতিটি পরীক্ষায় চেকলিস্ট থেকে কোন কোন অধ্যায় ছিল (স্কোপ) তা যুক্ত করুন এবং বিষয়ভিত্তিক নম্বর লিখুন।',
        bodyEn: 'Create exams, attach Syllabus Scope chapters from Checklist, and enter subject marks.',
        tipBn: 'সাপ্তাহিক বা মাসিক পরীক্ষার ফলাফল অভিভাবকের অফলাইন ও অনলাইন রিপোর্টে সুন্দরভাবে দেখায়।',
        tipEn: 'Published exam scores automatically show on guardian reports.'
      }
    ]
  }
};

export function openGuideModal({ context = 'dashboard', initialCat = 'all', onTourStart } = {}) {
  document.querySelector('[data-spt-guide-modal]')?.remove();
  closeSpotlightTour({ markSeen: false });

  const en = isEn();
  const cats = [
    ['all', txt('সবাই', 'All Topics')],
    ['dashboard', txt('ড্যাশবোর্ড ও শিক্ষার্থী', 'Dashboard & Students')],
    ['workspace', txt('দৈনিক পড়া ও চেকলিস্ট', 'Weekly & Checklist')],
    ['batches', txt('ব্যাচ ও ফি', 'Batches & Fees')],
    ['cloud', txt('ক্লাউড, ব্যাকআপ ও অভিভাবক', 'Cloud, Backup & Guardian')]
  ];

  const backdrop = document.createElement('div');
  backdrop.dataset.sptGuideModal = '1';
  backdrop.className = 'spt-guide-modal-backdrop';

  const modal = document.createElement('section');
  modal.className = 'spt-guide-modal';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');

  const closeModal = () => {
    document.removeEventListener('keydown', onEsc);
    backdrop.remove();
  };
  const onEsc = e => { if (e.key === 'Escape') closeModal(); };
  document.addEventListener('keydown', onEsc);

  const head = document.createElement('header');
  head.className = 'spt-guide-modal-head';
  const headText = document.createElement('div');
  const kicker = document.createElement('p');
  kicker.textContent = txt('সহায়িকা ও ব্যবহার নির্দেশিকা', 'App Handbook & Interactive Guide');
  const title = document.createElement('h2');
  title.textContent = txt('কোন বাটন কী কাজ করে — উদাহরণ ও সেরা টিপস', 'What Every Feature Does — Examples & Best Tips');
  const sub = document.createElement('small');
  sub.textContent = txt('নতুন শিক্ষক বা শিক্ষার্থীর জন্য ধাপে ধাপে পরিচিতি ও বাস্তব সমাধান।', 'Step-by-step feature guide, real scenarios, and live screen spotlights.');
  headText.append(kicker, title, sub);

  const closeX = document.createElement('button');
  closeX.type = 'button';
  closeX.className = 'spt-guide-close-x';
  closeX.setAttribute('aria-label', txt('বন্ধ করুন', 'Close'));
  closeX.textContent = '×';
  closeX.onclick = closeModal;
  head.append(headText, closeX);

  const controls = document.createElement('div');
  controls.className = 'spt-guide-modal-controls';

  // Interactive Tour Launcher Strip
  const tourStrip = document.createElement('div');
  tourStrip.className = 'spt-guide-tour-strip';
  const tourLabel = document.createElement('strong');
  tourLabel.style.fontSize = '12.5px';
  tourLabel.textContent = txt('🎯 লাইভ স্ক্রিন ট্যুর:', '🎯 Live Screen Tours:');
  tourStrip.appendChild(tourLabel);

  const contextScenes = context === 'workspace'
    ? ['ws-weekly', 'ws-checklist', 'ws-progress', 'ws-exams']
    : ['dash-overview', 'dash-students', 'dash-batches', 'batch-workspace'];

  const startScene = sceneId => {
    closeModal();
    if (typeof onTourStart === 'function') {
      onTourStart(sceneId);
    } else {
      runSpotlightTour(sceneId, { force: true });
    }
  };

  contextScenes.forEach((scId, idx) => {
    const sc = TOUR_SCENES[scId];
    if (!sc) return;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `spt-guide-tour-pill ${idx === 0 ? 'primary' : ''}`;
    b.textContent = `▶ ${en ? sc.labelEn : sc.labelBn}`;
    b.onclick = () => startScene(scId);
    tourStrip.appendChild(b);
  });

  const resetBtn = document.createElement('button');
  resetBtn.type = 'button';
  resetBtn.className = 'spt-guide-tour-pill reset';
  resetBtn.textContent = txt('🔄 সব প্রথম-বার ট্যুর রিসেট', '🔄 Reset First-Time Tours');
  resetBtn.onclick = () => {
    resetAllGuideTours();
    resetBtn.textContent = txt('✓ রিসেট হয়েছে! এখন নতুন স্ক্রিন খুললে আবার চলবে', '✓ Reset! Auto-tours re-armed');
  };
  tourStrip.appendChild(resetBtn);

  // Filter + Search
  const filterRow = document.createElement('div');
  filterRow.className = 'spt-guide-filter-row';
  const searchInp = document.createElement('input');
  searchInp.type = 'search';
  searchInp.className = 'spt-guide-search';
  searchInp.placeholder = txt('খুঁজুন: যেমন প্যাক, কঠিন, ক্লাউড, রুটিন, HTML…', 'Search: pack, hard, cloud, routine, HTML…');

  const catsWrap = document.createElement('div');
  catsWrap.className = 'spt-guide-cats';
  let activeCat = initialCat;

  filterRow.append(searchInp, catsWrap);
  controls.append(tourStrip, filterRow);

  const body = document.createElement('div');
  body.className = 'spt-guide-body';

  const renderCats = () => {
    catsWrap.innerHTML = '';
    cats.forEach(([id, label]) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `spt-guide-cat-btn ${activeCat === id ? 'active' : ''}`;
      btn.textContent = label;
      btn.onclick = () => { activeCat = id; renderCats(); renderCards(); };
      catsWrap.appendChild(btn);
    });
  };

  const renderCards = () => {
    body.innerHTML = '';
    const q = searchInp.value.trim().toLowerCase();
    const catLabels = Object.fromEntries(cats);
    const items = GUIDE_SECTIONS.filter(item => {
      if (activeCat !== 'all' && item.cat !== activeCat) return false;
      if (!q) return true;
      const hay = [item.titleBn, item.titleEn, item.summaryBn, item.summaryEn, item.exampleBn, item.exampleEn, item.bestBn, item.bestEn].join(' ').toLowerCase();
      return hay.includes(q);
    });

    if (!items.length) {
      const p = document.createElement('p');
      p.style.textAlign = 'center';
      p.style.padding = '24px 8px';
      p.textContent = txt('এই অনুসন্ধানে কোনো গাইড অংশ মেলেনি।', 'No guide entries matched your search.');
      body.appendChild(p);
      return;
    }

    items.forEach(item => {
      const card = document.createElement('article');
      card.className = 'spt-guide-card';

      const ch = document.createElement('div');
      ch.className = 'spt-guide-card-head';
      const h3 = document.createElement('h3');
      h3.textContent = en ? item.titleEn : item.titleBn;
      const badgeWrap = document.createElement('div');
      badgeWrap.style.display = 'flex';
      badgeWrap.style.gap = '6px';
      badgeWrap.style.alignItems = 'center';

      const catTag = document.createElement('span');
      catTag.className = 'spt-guide-card-cat';
      catTag.textContent = catLabels[item.cat] || '';
      badgeWrap.appendChild(catTag);

      if (item.tourId && TOUR_SCENES[item.tourId]) {
        const isCurrentContext = context === 'workspace' ? item.tourId.startsWith('ws-') : !item.tourId.startsWith('ws-');
        if (isCurrentContext) {
          const runBtn = document.createElement('button');
          runBtn.type = 'button';
          runBtn.className = 'spt-inline-help-btn';
          runBtn.textContent = txt('🎯 পর্দায় দেখুন', '🎯 Show on Screen');
          runBtn.onclick = () => startScene(item.tourId);
          badgeWrap.appendChild(runBtn);
        }
      }

      ch.append(h3, badgeWrap);

      const summary = document.createElement('p');
      summary.textContent = en ? item.summaryEn : item.summaryBn;

      const example = document.createElement('div');
      example.className = 'spt-guide-example';
      const exB = document.createElement('strong');
      exB.textContent = txt('বাস্তব উদাহরণ: ', 'Real Example: ');
      example.append(exB, document.createTextNode(en ? item.exampleEn : item.exampleBn));

      const best = document.createElement('div');
      best.className = 'spt-guide-best';
      const bestB = document.createElement('strong');
      bestB.textContent = txt('সেরা ব্যবহার টিপস: ', 'Best Practice: ');
      best.append(bestB, document.createTextNode(en ? item.bestEn : item.bestBn));

      card.append(ch, summary, example, best);
      body.appendChild(card);
    });
  };

  searchInp.oninput = renderCards;
  renderCats();
  renderCards();

  modal.append(head, controls, body);
  backdrop.appendChild(modal);
  backdrop.addEventListener('click', e => { if (e.target === backdrop) closeModal(); });
  document.body.appendChild(backdrop);
}

let activeTourCleanup = null;

export function closeSpotlightTour({ markSeen = false, sceneId = '' } = {}) {
  if (typeof activeTourCleanup === 'function') {
    activeTourCleanup();
    activeTourCleanup = null;
  }
  if (markSeen && sceneId) markSceneSeen(sceneId);
}

const isVisibleEl = el => {
  if (!el || !el.isConnected) return false;
  if (el.closest('[hidden]')) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0;
};

export function runSpotlightTour(sceneId, { force = false } = {}) {
  const scene = TOUR_SCENES[sceneId];
  if (!scene) return false;
  if (!force && hasSeenScene(sceneId)) return false;

  const resolvedSteps = scene.steps
    .map(st => {
      const candidates = [...document.querySelectorAll(st.selector)];
      const hit = candidates.find(isVisibleEl) || null;
      return hit ? { ...st, el: hit } : null;
    })
    .filter(Boolean);

  if (!resolvedSteps.length) return false;

  closeSpotlightTour({ markSeen: false });

  let index = 0;
  const shield = document.createElement('div');
  shield.className = 'spt-guide-shield';

  const spotlight = document.createElement('div');
  spotlight.className = 'spt-guide-spotlight';

  const popover = document.createElement('section');
  popover.className = 'spt-guide-popover';
  popover.setAttribute('role', 'dialog');
  popover.setAttribute('aria-modal', 'true');

  const positionStep = () => {
    const step = resolvedSteps[index];
    if (!step || !step.el.isConnected) return finish(true);

    const rect = step.el.getBoundingClientRect();
    const pad = step.shape === 'circle' ? 8 : 6;
    let sx = Math.max(4, rect.left - pad);
    let sy = Math.max(4, rect.top - pad);
    let sw = rect.width + pad * 2;
    let sh = rect.height + pad * 2;

    if (step.shape === 'circle') {
      const side = Math.max(sw, sh);
      sx = rect.left + rect.width / 2 - side / 2;
      sy = rect.top + rect.height / 2 - side / 2;
      sw = side;
      sh = side;
      spotlight.classList.add('is-circle');
    } else {
      spotlight.classList.remove('is-circle');
    }

    spotlight.style.left = `${Math.round(sx)}px`;
    spotlight.style.top = `${Math.round(sy)}px`;
    spotlight.style.width = `${Math.round(sw)}px`;
    spotlight.style.height = `${Math.round(sh)}px`;

    // Position popover comfortably below or above target inside viewport bounds
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const popRect = popover.getBoundingClientRect();
    const pw = Math.min(350, vw - 24);
    const ph = popRect.height || 220;

    let left = Math.max(12, Math.min(vw - pw - 12, sx + sw / 2 - pw / 2));
    let top;
    const spaceBelow = vh - (sy + sh + 12);
    const spaceAbove = sy - 12;

    if (spaceBelow >= ph + 12) {
      top = sy + sh + 12;
    } else if (spaceAbove >= ph + 12) {
      top = sy - ph - 12;
    } else {
      top = Math.max(12, Math.min(vh - ph - 12, vh / 2 - ph / 2));
    }

    popover.style.left = `${Math.round(left)}px`;
    popover.style.top = `${Math.round(top)}px`;
  };

  const renderStep = () => {
    const step = resolvedSteps[index];
    if (!step) return finish(true);
    try { step.el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' }); } catch { /* ignore */ }

    const en = isEn();
    popover.innerHTML = '';

    const topBar = document.createElement('div');
    topBar.className = 'spt-guide-pop-top';
    const countPill = document.createElement('span');
    countPill.className = 'spt-guide-step-pill';
    countPill.textContent = `${bnNum(index + 1)} / ${bnNum(resolvedSteps.length)} · ${en ? scene.labelEn : scene.labelBn}`;

    const skipBtn = document.createElement('button');
    skipBtn.type = 'button';
    skipBtn.className = 'spt-guide-skip-link';
    skipBtn.textContent = txt('এড়িয়ে যান ✕', 'Skip Tour ✕');
    skipBtn.onclick = () => finish(true);
    topBar.append(countPill, skipBtn);

    const h3 = document.createElement('h3');
    h3.className = 'spt-guide-pop-title';
    h3.textContent = en ? step.titleEn : step.titleBn;

    const p = document.createElement('p');
    p.className = 'spt-guide-pop-body';
    p.textContent = en ? step.bodyEn : step.bodyBn;

    popover.append(topBar, h3, p);

    const tipText = en ? step.tipEn : step.tipBn;
    if (tipText) {
      const tipBox = document.createElement('div');
      tipBox.className = 'spt-guide-pop-tip';
      tipBox.textContent = tipText;
      popover.appendChild(tipBox);
    }

    const foot = document.createElement('div');
    foot.className = 'spt-guide-pop-foot';
    const openManualBtn = document.createElement('button');
    openManualBtn.type = 'button';
    openManualBtn.className = 'spt-guide-btn subtle';
    openManualBtn.textContent = txt('📖 পূর্ণ গাইড', '📖 Handbook');
    openManualBtn.onclick = () => {
      const ctx = sceneId.startsWith('ws-') ? 'workspace' : 'dashboard';
      finish(true);
      openGuideModal({ context: ctx });
    };

    const btns = document.createElement('div');
    btns.className = 'spt-guide-pop-btns';
    if (index > 0) {
      const backBtn = document.createElement('button');
      backBtn.type = 'button';
      backBtn.className = 'spt-guide-btn';
      backBtn.textContent = txt('← পেছনে', '← Back');
      backBtn.onclick = () => { index -= 1; renderStep(); };
      btns.appendChild(backBtn);
    }
    const nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'spt-guide-btn primary';
    const isLast = index >= resolvedSteps.length - 1;
    nextBtn.textContent = isLast ? txt('ঠিক আছে ✓', 'Done ✓') : txt('পরবর্তী →', 'Next →');
    nextBtn.onclick = () => {
      if (isLast) finish(true);
      else { index += 1; renderStep(); }
    };
    btns.appendChild(nextBtn);
    foot.append(openManualBtn, btns);
    popover.appendChild(foot);

    requestAnimationFrame(positionStep);
  };

  const onResizeOrScroll = () => requestAnimationFrame(positionStep);
  const onEsc = e => { if (e.key === 'Escape') finish(true); };
  shield.addEventListener('click', e => { e.stopPropagation(); });
  window.addEventListener('resize', onResizeOrScroll);
  window.addEventListener('scroll', onResizeOrScroll, true);
  document.addEventListener('keydown', onEsc);

  const cleanup = () => {
    window.removeEventListener('resize', onResizeOrScroll);
    window.removeEventListener('scroll', onResizeOrScroll, true);
    document.removeEventListener('keydown', onEsc);
    shield.remove();
    spotlight.remove();
    popover.remove();
  };

  function finish(saveSeen = true) {
    if (saveSeen) markSceneSeen(sceneId);
    if (activeTourCleanup === cleanup) activeTourCleanup = null;
    cleanup();
  }

  activeTourCleanup = cleanup;
  document.body.append(shield, spotlight, popover);
  renderStep();
  return true;
}

export function isTourBlocked() {
  if (typeof window !== 'undefined' && window.self !== window.top) return true;
  if (document.querySelector('#teacherEntryGate, .guardian-portal')) return true;
  if (document.querySelector('dialog[open]')) return true;
  if (document.querySelector('[data-spt-guide-modal], [data-spt-curriculum-modal], [data-spt-routine-modal], [data-spt-settings-modal], [data-spt-feedback-modal]')) return true;
  if (document.querySelector('.spt-guide-popover')) return true;
  return false;
}

let pendingTimer = null;
let gateObserver = null;

export function scheduleAutoTour(sceneId, delayMs = 480) {
  if (!sceneId || hasSeenScene(sceneId)) return;
  if (typeof window !== 'undefined' && window.self !== window.top) return;

  if (pendingTimer) { clearTimeout(pendingTimer); pendingTimer = null; }

  const attempt = () => {
    if (hasSeenScene(sceneId)) return;
    if (document.querySelector('#teacherEntryGate')) {
      // Wait cleanly until the Role Gate disappears instead of competing with it
      if (!gateObserver && document.body) {
        gateObserver = new MutationObserver(() => {
          if (!document.querySelector('#teacherEntryGate')) {
            gateObserver.disconnect();
            gateObserver = null;
            scheduleAutoTour(sceneId, 380);
          }
        });
        gateObserver.observe(document.body, { childList: true });
      }
      return;
    }
    if (isTourBlocked()) return;
    runSpotlightTour(sceneId, { force: false });
  };

  pendingTimer = setTimeout(attempt, delayMs);
}

const api = {
  GUIDE_SECTIONS,
  TOUR_SCENES,
  hasSeenScene,
  markSceneSeen,
  resetAllGuideTours,
  openGuideModal,
  runSpotlightTour,
  closeSpotlightTour,
  scheduleAutoTour,
  isTourBlocked
};

globalThis.SPTAppGuide = api;
export default api;

