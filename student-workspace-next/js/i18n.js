// Key-based & helper translations.
// Language preference is shared across Dashboard & Workspace: 'en' | (anything else = Bengali).
import { KEYS } from './constants.js?v=stage1-1';
import { formatMonthName } from '../../js/calendar-utils.js';

const D = {
  'app.name': ['শিক্ষার্থী প্রগতি', 'Student Progress'],
  'app.kicker': ['ব্যক্তিগত শিক্ষার্থী কর্মক্ষেত্র', 'Individual student workspace'],
  'nav.back': ['ড্যাশবোর্ডে ফিরুন', 'Back to dashboard'],
  'save.saved': ['স্থানীয়ভাবে সংরক্ষিত', 'Saved locally'],
  'save.saving': ['সংরক্ষণ করা হচ্ছে…', 'Saving…'],
  'save.error': ['সংরক্ষণ করা যায়নি', 'Could not save'],
  'save.readonly': ['শুধু দেখা যাবে', 'Read-only'],
  'tab.weekly': ['সাপ্তাহিক রিপোর্ট', 'Weekly report'],
  'tab.checklist': ['চেকলিস্ট', 'Checklist'],
  'tab.progress': ['সিলেবাস অগ্রগতি', 'Syllabus progress'],
  'tab.exams': ['পরীক্ষার ফলাফল', 'Exam results'],
  'teacher.line': ['শিক্ষক: {name}', 'Teacher: {name}'],
  'test.badge': ['পরীক্ষামূলক সংস্করণ', 'TEST VERSION'],
  'test.banner': ['এটি নতুন কর্মক্ষেত্রের পরীক্ষামূলক সংস্করণ। পুরোনো কর্মক্ষেত্রের তথ্য এখানে কপি করা হয়েছে। এখানকার পরিবর্তন পুরোনোটিতে যায় না, পুরোনোটির নতুন পরিবর্তনও এখানে আসে না।', 'This is the test version of the new workspace. Your data was copied from the old workspace. Changes here do not reach the old one, and new changes in the old one do not appear here.'],
  'stage.coming': ['বই-ভিত্তিক সিলেবাস, প্রশ্নের ধরন এবং স্বয়ংক্রিয় অগ্রগতিসহ পূর্ণাঙ্গ মডিউল।', 'Book-first syllabus, question patterns, and synced progress modules.'],
  'stat.month': ['সক্রিয় মাস', 'Active month'],
  'stat.weeks': ['সপ্তাহ', 'Weeks'],
  'stat.rows': ['মোট সারি', 'Total rows'],
  'stat.rated': ['স্কোর দেওয়া ঘর', 'Rated cells'],
  'stat.subjects': ['বিষয়', 'Subjects'],
  'stat.steps': ['ধাপ', 'Steps'],
  'stat.boxes': ['টিক-ঘর', 'Tick boxes'],
  'stat.exams': ['সংরক্ষিত পরীক্ষা', 'Saved exams'],
  'stat.overall': ['সামগ্রিক অগ্রগতি', 'Overall progress'],
  'panel.unavailable': ['এই তথ্য দেখানো যাচ্ছে না।', 'This data cannot be displayed.'],
  'stat.noneYet': ['এখনও কিছু যোগ করা হয়নি', 'Nothing added yet'],
  'exam.draft': ['ড্রাফট', 'Draft'],
  'exam.complete': ['সম্পন্ন', 'Complete'],
  'exam.noDate': ['তারিখ নেই', 'No date'],
  'result.veryGood': ['খুব ভালো', 'Very good'],
  'result.good': ['ভালো', 'Good'],
  'result.improving': ['উন্নতির পথে', 'Improving'],
  'result.canImprove': ['উন্নতির সুযোগ আছে', 'Room to improve'],
  'result.needsAttention': ['আরও মনোযোগ প্রয়োজন', 'Needs more attention'],
  'result.giveScore': ['স্কোর দিন', 'Add scores'],
  'result.addSubjects': ['বিষয় যোগ করুন', 'Add subjects'],
  'diag.title': ['পরীক্ষামূলক তথ্য ও যাচাই', 'Test data and checks'],
  'diag.from': ['তথ্যের উৎস', 'Data source'],
  'diag.from.fresh': ['নতুন শিক্ষার্থী (পুরোনো কোনো তথ্য ছিল না)', 'New student (no old data)'],
  'diag.from.old-v1': ['পুরোনো কর্মক্ষেত্র থেকে কপি করা', 'Copied from the old workspace'],
  'diag.from.old-unreadable': ['পুরোনো তথ্য পড়া যায়নি (কাঁচা লেখা সংরক্ষিত আছে)', 'Old data was unreadable (raw text is kept)'],
  'diag.copiedAt': ['কপির সময়', 'Copied at'],
  'diag.counts': ['কপি করা তথ্য', 'What was copied'],
  'diag.repairs': ['স্বয়ংক্রিয় মেরামত', 'Automatic repairs'],
  'diag.noRepairs': ['কোনো মেরামত লাগেনি', 'None needed'],
  'diag.extra': ['অচেনা ক্ষেত্র (সংরক্ষিত)', 'Unrecognised fields (kept)'],
  'diag.guardian': ['অভিভাবক রুমের তথ্য আছে', 'Guardian room data present'],
  'diag.keys': ['এই পাতা যে স্টোরেজ কী ব্যবহার করে', 'Storage key used by this page'],
  'diag.marker': ['পরিবর্তনের চিহ্ন (ড্যাশবোর্ডের জন্য)', 'Change marker (for the dashboard)'],
  'diag.export': ['তথ্য এক্সপোর্ট (JSON)', 'Export data (JSON)'],
  'diag.reimport': ['পুরোনো থেকে আবার কপি করুন', 'Copy again from the old workspace'],
  'diag.reimportConfirm': ['এই পরীক্ষামূলক কপির সব পরিবর্তন মুছে পুরোনো কর্মক্ষেত্র থেকে আবার কপি করা হবে। (একটি ব্যাকআপ রাখা হবে।) এগিয়ে যাবেন?', 'All changes in this test copy will be replaced by a fresh copy from the old workspace. (One backup is kept.) Continue?'],
  'banner.readonly': ['এই তথ্য শুধু দেখা যাবে — কোনো পরিবর্তন সংরক্ষণ হবে না। কারণ: {why}', 'This data is read-only — nothing will be saved. Reason: {why}'],
  'banner.external': ['অন্য ট্যাবে এই তথ্য বদলেছে।', 'This data was changed in another tab.'],
  'banner.reload': ['নতুন করে লোড করুন', 'Reload'],
  'banner.error': ['সংরক্ষণে সমস্যা: {why}', 'Problem saving: {why}'],
  'theme.auto': ['স্বয়ংক্রিয়', 'Auto'],
  'theme.light': ['হালকা', 'Light'],
  'theme.dark': ['গাঢ়', 'Dark'],
  'theme.label': ['রং: {mode}', 'Theme: {mode}'],
  'picker.title': ['শিক্ষার্থী নির্বাচন করুন', 'Choose a student'],
  'picker.kicker': ['নতুন কর্মক্ষেত্র — পরীক্ষামূলক', 'New workspace — test'],
  'picker.intro': ['কোনো শিক্ষার্থী বেছে নিন। তার পুরোনো তথ্য এখানে কপি হয়ে খুলবে; পুরোনো কর্মক্ষেত্রে কিছু বদলাবে না।', 'Pick a student. Their old data is copied here and opened; nothing changes in the old workspace.'],
  'picker.empty': ['কোনো শিক্ষার্থী পাওয়া যায়নি। প্রথমে ড্যাশবোর্ডে শিক্ষার্থী যোগ করুন, তারপর এই পাতাটি আবার খুলুন।', 'No students found. Add students on the dashboard first, then open this page again.'],
  'picker.open': ['নতুন কর্মক্ষেত্রে খুলুন', 'Open in the new workspace'],
  'picker.noGrade': ['শ্রেণি উল্লেখ নেই', 'No class given'],
  'picker.home': ['ড্যাশবোর্ড', 'Dashboard']
};

const BUILTIN_EN = {
  'বাংলা': 'Bangla', 'বাংলা ১ম পত্র': 'Bangla 1st Paper', 'বাংলা ২য় পত্র': 'Bangla 2nd Paper', 'বাংলা ২য় পত্র': 'Bangla 2nd Paper',
  'ইংরেজি': 'English', 'ইংরেজি ১ম পত্র': 'English 1st Paper', 'ইংরেজি ২য় পত্র': 'English 2nd Paper', 'ইংরেজি ২য় পত্র': 'English 2nd Paper',
  'গণিত': 'Mathematics', 'উচ্চতর গণিত': 'Higher Mathematics', 'বিজ্ঞান': 'Science',
  'পদার্থবিজ্ঞান': 'Physics', 'রসায়ন': 'Chemistry', 'রসায়ন': 'Chemistry', 'জীববিজ্ঞান': 'Biology',
  'তথ্য ও যোগাযোগ প্রযুক্তি': 'ICT', 'কম্পিউটার': 'Computer',
  'বাংলাদেশ ও বিশ্বপরিচয়': 'Bangladesh & Global Studies', 'বাংলাদেশ ও বিশ্বপরিচয়': 'Bangladesh & Global Studies',
  'ইতিহাস': 'History', 'ভূগোল': 'Geography', 'অর্থনীতি': 'Economics', 'হিসাববিজ্ঞান': 'Accounting',
  'ব্যবসায় উদ্যোগ': 'Business Entrepreneurship', 'কৃষিশিক্ষা': 'Agricultural Studies', 'গার্হস্থ্য বিজ্ঞান': 'Home Science',
  'চারু ও কারুকলা': 'Arts & Crafts', 'শারীরিক শিক্ষা': 'Physical Education',
  'আরবি': 'Arabic', 'আরবি ১ম পত্র': 'Arabic 1st Paper', 'আরবি ২য় পত্র': 'Arabic 2nd Paper', 'আরবি ২য় পত্র': 'Arabic 2nd Paper',
  'কুরআন মাজীদ': 'Quran Majid', 'কুরআন মাজীদ ও তাজভীদ': 'Quran Majid & Tajweed',
  'ইসলাম ও নৈতিক শিক্ষা': 'Islam & Moral Education', 'হিন্দুধর্ম ও নৈতিক শিক্ষা': 'Hindu Religion & Moral Education',
  'বৌদ্ধধর্ম ও নৈতিক শিক্ষা': 'Buddhist Religion & Moral Education', 'খ্রিস্টধর্ম ও নৈতিক শিক্ষা': 'Christian Religion & Moral Education',
  'আকায়েদ ও ফিকহ': 'Aqaid & Fiqh', 'পুনরালোচনা': 'Revision', 'নিয়মিত রুটিন': 'Regular Routine',
  'শনিবার': 'Saturday', 'রবিবার': 'Sunday', 'সোমবার': 'Monday', 'মঙ্গলবার': 'Tuesday', 'বুধবার': 'Wednesday', 'বৃহস্পতিবার': 'Thursday', 'শুক্রবার': 'Friday',
  'জানুয়ারি': 'January', 'ফেব্রুয়ারি': 'February', 'মার্চ': 'March', 'এপ্রিল': 'April', 'মে': 'May', 'জুন': 'June',
  'জুলাই': 'July', 'আগস্ট': 'August', 'সেপ্টেম্বর': 'September', 'অক্টোবর': 'October', 'নভেম্বর': 'November', 'ডিসেম্বর': 'December',
  'হোমওয়ার্ক হয়নি': 'Homework not done', 'হোমওয়ার্ক আংশিক': 'Homework partial', 'হোমওয়ার্ক দেওয়া হয়নি': 'No homework assigned',
  'মনোযোগ নেই': 'No attention', 'আংশিক মনোযোগ': 'Partial attention',
  'অগ্রগতি হয়নি': 'No progress', 'আংশিক অগ্রগতি': 'Partial progress'
};

export const getLang = () => {
  try {
    const ws = localStorage.getItem(KEYS.language);
    if (ws === 'en' || ws === 'bn') return ws;
    return localStorage.getItem('spt-language-v1') === 'en' ? 'en' : 'bn';
  } catch {
    return 'bn';
  }
};
export const setLang = l => {
  const clean = l === 'en' ? 'en' : 'bn';
  try {
    localStorage.setItem(KEYS.language, clean);
    localStorage.setItem('spt-language-v1', clean);
  } catch { /* private mode */ }
  document.documentElement.lang = clean;
};
export const isEn = () => getLang() === 'en';
export const bi = (bn, en) => (getLang() === 'en' ? en : bn);
export const labelBuiltIn = val => {
  const raw = String(val ?? '');
  if (!isEn()) return BUILTIN_EN[raw] ? raw : formatMonthName(raw, 'bn');
  return BUILTIN_EN[raw] || formatMonthName(raw, 'en');
};

export function t(key, vars = {}) {
  const pair = D[key];
  const s = pair ? pair[getLang() === 'en' ? 1 : 0] : key;
  return s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? ''));
}
export const num = n => new Intl.NumberFormat(getLang() === 'en' ? 'en' : 'bn-BD', { maximumFractionDigits: 1 }).format(n);
export const hasKey = k => k in D;
