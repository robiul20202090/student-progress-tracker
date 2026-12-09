// Constants recovered from the old workspace bundle (Stage 0). Do not edit casually: stored data refers to these ids.
export const SCHEMA_VERSION = 2;
export const WEEKS_PER_MONTH = 5;
export const SAVE_DEBOUNCE_MS = 420;
export const DAYS = ["শনিবার", "রবিবার", "সোমবার", "মঙ্গলবার", "বুধবার", "বৃহস্পতিবার", "শুক্রবার"];
export const MONTHS_BN = ["জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর"];
export const STATUS_TAGS = [{"id": "homework-not-done", "label": "হোমওয়ার্ক হয়নি", "tone": "urgent"}, {"id": "attention-none", "label": "মনোযোগ নেই", "tone": "urgent"}, {"id": "progress-none", "label": "অগ্রগতি হয়নি", "tone": "urgent"}, {"id": "homework-partial", "label": "হোমওয়ার্ক আংশিক", "tone": "followup"}, {"id": "attention-partial", "label": "আংশিক মনোযোগ", "tone": "followup"}, {"id": "progress-partial", "label": "আংশিক অগ্রগতি", "tone": "followup"}, {"id": "homework-not-assigned", "label": "হোমওয়ার্ক দেওয়া হয়নি", "tone": "neutral"}];
export const CHECKLIST_SUBJECTS = ["বাংলা", "ইংরেজি", "গণিত", "বিজ্ঞান", "পদার্থবিজ্ঞান", "রসায়ন", "জীববিজ্ঞান", "তথ্য ও যোগাযোগ প্রযুক্তি", "কম্পিউটার", "বাংলাদেশ ও বিশ্বপরিচয়", "ইতিহাস", "ভূগোল", "হিসাববিজ্ঞান", "কৃষিশিক্ষা", "চারু ও কারুকলা", "শারীরিক শিক্ষা", "আরবি", "কুরআন মাজীদ ও তাজভীদ", "ইসলাম ও নৈতিক শিক্ষা"];
export const EXAM_SUBJECTS = ["বাংলা", "বাংলা ১ম পত্র", "বাংলা ২য় পত্র", "ইংরেজি", "ইংরেজি ১ম পত্র", "ইংরেজি ২য় পত্র", "গণিত", "উচ্চতর গণিত", "বিজ্ঞান", "পদার্থবিজ্ঞান", "রসায়ন", "জীববিজ্ঞান", "তথ্য ও যোগাযোগ প্রযুক্তি", "কম্পিউটার", "বাংলাদেশ ও বিশ্বপরিচয়", "ইতিহাস", "ভূগোল", "অর্থনীতি", "হিসাববিজ্ঞান", "ব্যবসায় উদ্যোগ", "কৃষিশিক্ষা", "গার্হস্থ্য বিজ্ঞান", "চারু ও কারুকলা", "শারীরিক শিক্ষা", "আরবি ১ম পত্র", "আরবি ২য় পত্র", "কুরআন মাজীদ ও তাজভীদ", "ইসলাম ও নৈতিক শিক্ষা", "হিন্দুধর্ম ও নৈতিক শিক্ষা", "বৌদ্ধধর্ম ও নৈতিক শিক্ষা", "খ্রিস্টধর্ম ও নৈতিক শিক্ষা", "পুনরালোচনা"];
export const DEFAULT_ROUTINE = {"id": "routine-1", "name": "রুটিন ১", "times": {"শনিবার": "", "রবিবার": "", "সোমবার": "", "মঙ্গলবার": "", "বুধবার": "", "বৃহস্পতিবার": "", "শুক্রবার": ""}, "days": {"শনিবার": ["কুরআন মাজীদ", "বাংলা", "গণিত"], "রবিবার": ["ইংরেজি", "বিজ্ঞান", "কম্পিউটার"], "সোমবার": ["আরবি ১ম পত্র", "বাংলা", "বিজ্ঞান"], "মঙ্গলবার": ["গণিত", "ইংরেজি", "আরবি ২য় পত্র"], "বুধবার": ["বাংলা", "বিজ্ঞান", "ইংরেজি"], "বৃহস্পতিবার": ["পুনরালোচনা"], "শুক্রবার": []}};
export const KEYS = {
  oldWorkspace: id => `scholastic-ledger.workspace.${id}.v1`,
  oldRoutines: 'scholastic-ledger.teacher-routines.v1',
  newWorkspace: id => `scholastic-ledger.workspace-next.${id}.v2`,
  newRoutines: 'scholastic-ledger.teacher-routines-next.v2',
  changedMarker: 'spt-workspace-changed-v1',
  dashboard: 'spt-dashboard-v5-data',
  language: 'spt-workspace-language-v1',
  theme: 'spt-theme-v1'
};
export const VERSION_TAG = 'stage1-1';
