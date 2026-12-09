// Key-based translations. Unlike the old workspace (30 text swaps), every visible string goes through t().
// Language preference is shared with the old workspace: localStorage 'spt-workspace-language-v1' = 'en' | (anything else = Bengali).
import { KEYS } from './constants.js?v=stage1-1';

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
  'stage.coming': ['এই অংশটি পরবর্তী ধাপে তৈরি হবে। নিচে এই শিক্ষার্থীর বর্তমান তথ্য শুধু দেখার জন্য দেখানো হয়েছে।', 'This part is built in a later stage. Below is this student’s current data, shown read-only.'],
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

export const getLang = () => { try { return localStorage.getItem(KEYS.language) === 'en' ? 'en' : 'bn'; } catch { return 'bn'; } };
export const setLang = l => { try { localStorage.setItem(KEYS.language, l); } catch { /* private mode */ } document.documentElement.lang = l; };
export function t(key, vars = {}) {
  const pair = D[key];
  const s = pair ? pair[getLang() === 'en' ? 1 : 0] : key;
  return s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? ''));
}
export const num = n => new Intl.NumberFormat(getLang() === 'en' ? 'en' : 'bn-BD', { maximumFractionDigits: 1 }).format(n);
export const hasKey = k => k in D;
