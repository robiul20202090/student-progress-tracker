/**
 * Shared Calendar & Month Localization Helpers (Zero-DOM pure ESM)
 * Used across Student Workspace, Dashboard, Offline Guardian HTML, and Online Guardian Room.
 * Uses Saturday -> Friday tutoring week alignment and local noon Dates to prevent UTC off-by-one shifts.
 */

export const MONTHS_BN = [
  'জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন',
  'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'
];

export const MONTHS_SHORT_BN = [
  'জানু', 'ফেব্রু', 'মার্চ', 'এপ্রিল', 'মে', 'জুন',
  'জুলাই', 'আগস্ট', 'সেপ্টে', 'অক্টো', 'নভে', 'ডিসে'
];

export const MONTHS_EN = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

export const MONTHS_SHORT_EN = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
];

export const WEEKDAYS_SHORT_BN = ['শনি', 'রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহ', 'শুক্র'];
export const WEEKDAYS_SHORT_EN = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'];

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
const EN_BY_BN_DIGIT = Object.fromEntries(BN_DIGITS.map((d, i) => [d, String(i)]));

export function toBnDigits(value) {
  return String(value ?? '').replace(/\d/g, d => BN_DIGITS[Number(d)] ?? d);
}

export function toAsciiDigits(value) {
  return String(value ?? '').replace(/[০-৯]/g, d => EN_BY_BN_DIGIT[d] ?? d);
}

export function isoDateLocal(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseIsoLocal(isoStr) {
  const match = String(isoStr || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const dt = new Date(y, m - 1, d, 12, 0, 0);
  if (Number.isNaN(dt.getTime()) || dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) {
    return null;
  }
  return dt;
}

export function addDaysIso(isoStr, daysOffset) {
  const dt = parseIsoLocal(isoStr);
  if (!dt) return null;
  dt.setDate(dt.getDate() + Number(daysOffset || 0));
  return isoDateLocal(dt);
}

/**
 * Given year & monthIndex (0..11), returns the Saturday (0..6 mapped Sat=0..Fri=6)
 * options for Week 1 start:
 * - weekOfFirst: Saturday of the week containing day 1 (guaranteed Day 1 sits in Week 1)
 * - firstSatInMonth: First Saturday >= day 1
 */
export function getCalendarStartOptions(year, monthIndex) {
  const first = new Date(year, monthIndex, 1, 12, 0, 0);
  const satOffset = (first.getDay() + 1) % 7; // Sat=0, Sun=1, ..., Fri=6
  const weekOfFirstDate = new Date(year, monthIndex, 1 - satOffset, 12, 0, 0);
  const firstSatDate = satOffset === 0
    ? new Date(weekOfFirstDate)
    : new Date(year, monthIndex, 1 + (7 - satOffset), 12, 0, 0);
  return {
    satOffset,
    weekOfFirstIso: isoDateLocal(weekOfFirstDate),
    firstSatInMonthIso: isoDateLocal(firstSatDate)
  };
}

export function buildMonthWeekStarts(year, monthIndex, week1StartIso = '', count = 5) {
  const opts = getCalendarStartOptions(year, monthIndex);
  const baseIso = parseIsoLocal(week1StartIso) ? week1StartIso : opts.weekOfFirstIso;
  return Array.from({ length: count }, (_, idx) => addDaysIso(baseIso, idx * 7));
}

export function buildCalendarMonthCells(year, monthIndex) {
  const opts = getCalendarStartOptions(year, monthIndex);
  const daysInMonth = new Date(year, monthIndex + 1, 0, 12, 0, 0).getDate();
  const totalCells = Math.ceil((opts.satOffset + daysInMonth) / 7) * 7;
  const startDt = parseIsoLocal(opts.weekOfFirstIso);
  const cells = [];
  for (let i = 0; i < totalCells; i++) {
    const dt = new Date(startDt);
    dt.setDate(startDt.getDate() + i);
    cells.push({
      iso: isoDateLocal(dt),
      day: dt.getDate(),
      monthIndex: dt.getMonth(),
      year: dt.getFullYear(),
      inMonth: dt.getMonth() === monthIndex && dt.getFullYear() === year,
      satWeekdayIdx: i % 7
    });
  }
  return cells;
}

export function resolveMonthWeekStarts(month) {
  if (Array.isArray(month?.weekStarts) && month.weekStarts.length) {
    return month.weekStarts;
  }
  if (Number.isInteger(month?.year) && Number.isInteger(month?.monthIndex)) {
    return buildMonthWeekStarts(month.year, month.monthIndex, month.week1StartIso || '', (month.weeks || []).length || 5);
  }
  return null;
}

export function getDayIsoForMonthWeek(month, weekIndex, dayIndex) {
  const starts = resolveMonthWeekStarts(month);
  if (!starts || !starts[weekIndex]) return null;
  return addDaysIso(starts[weekIndex], dayIndex);
}

export function formatShortDayDate(isoStr, lang = 'bn') {
  const dt = parseIsoLocal(isoStr);
  if (!dt) return '';
  if (lang === 'en') {
    return `${MONTHS_SHORT_EN[dt.getMonth()]} ${dt.getDate()}`;
  }
  return `${toBnDigits(dt.getDate())} ${MONTHS_SHORT_BN[dt.getMonth()]}`;
}

export function formatWeekDateRange(startIso, lang = 'bn') {
  const start = parseIsoLocal(startIso);
  const endIso = addDaysIso(startIso, 6);
  const end = parseIsoLocal(endIso);
  if (!start || !end) return '';
  const sameMonth = start.getMonth() === end.getMonth() && start.getFullYear() === end.getFullYear();
  if (lang === 'en') {
    return sameMonth
      ? `${MONTHS_SHORT_EN[start.getMonth()]} ${start.getDate()}–${end.getDate()}`
      : `${MONTHS_SHORT_EN[start.getMonth()]} ${start.getDate()}–${MONTHS_SHORT_EN[end.getMonth()]} ${end.getDate()}`;
  }
  return sameMonth
    ? `${toBnDigits(start.getDate())}–${toBnDigits(end.getDate())} ${MONTHS_SHORT_BN[start.getMonth()]}`
    : `${toBnDigits(start.getDate())} ${MONTHS_SHORT_BN[start.getMonth()]}–${toBnDigits(end.getDate())} ${MONTHS_SHORT_BN[end.getMonth()]}`;
}

export function isTodayIso(isoStr, now = new Date()) {
  if (!isoStr) return false;
  return isoStr === isoDateLocal(now);
}

export function parseMonthYearFromLabel(raw) {
  const txt = toAsciiDigits(String(raw ?? '')).trim();
  if (!txt) return null;
  const parts = txt.split(/\s+/);
  if (!parts.length) return null;
  const monthToken = parts[0].toLowerCase();
  let mi = MONTHS_BN.findIndex(m => toAsciiDigits(m).toLowerCase() === monthToken || m === parts[0]);
  if (mi < 0) mi = MONTHS_EN.findIndex(m => m.toLowerCase() === monthToken);
  if (mi < 0) return null;
  const yearNum = parts[1] && /^\d{4}$/.test(parts[1]) ? Number(parts[1]) : null;
  return { monthIndex: mi, year: yearNum };
}

export function formatMonthName(monthOrName, lang = 'bn') {
  if (monthOrName && typeof monthOrName === 'object') {
    if (Number.isInteger(monthOrName.monthIndex) && monthOrName.monthIndex >= 0 && monthOrName.monthIndex < 12) {
      const mName = (lang === 'en' ? MONTHS_EN : MONTHS_BN)[monthOrName.monthIndex];
      if (Number.isInteger(monthOrName.year)) {
        return `${mName} ${lang === 'en' ? monthOrName.year : toBnDigits(monthOrName.year)}`;
      }
      return mName;
    }
    return formatMonthName(monthOrName.name || '', lang);
  }
  const parsed = parseMonthYearFromLabel(monthOrName);
  if (!parsed) return String(monthOrName ?? '');
  const mName = (lang === 'en' ? MONTHS_EN : MONTHS_BN)[parsed.monthIndex];
  if (parsed.year) {
    return `${mName} ${lang === 'en' ? parsed.year : toBnDigits(parsed.year)}`;
  }
  return mName;
}

export function makeCalendarMonthId(year, monthIndex) {
  return `cal-${year}-${String(monthIndex + 1).padStart(2, '0')}`;
}

