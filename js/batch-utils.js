/**
 * Pure Batch Workspace calculations, attendance/fee analytics, CT rankings,
 * and offline guardian message formatters (zero DOM dependencies).
 */

export const FEE_METHOD_LIST = [
  { id: 'cash', bn: 'নগদ', en: 'Cash' },
  { id: 'bkash', bn: 'bKash', en: 'bKash' },
  { id: 'nagad', bn: 'Nagad', en: 'Nagad' },
  { id: 'rocket', bn: 'Rocket', en: 'Rocket' },
  { id: 'bank', bn: 'ব্যাংক', en: 'Bank' }
];

export function moneyValue(value) {
  const n = Number(String(value ?? '').replace(/[^\d.-]/g, ''));
  return Number.isFinite(n) ? n : 0;
}

export function feeMethodLabel(methodId, lang = 'bn') {
  const hit = FEE_METHOD_LIST.find(m => m.id === methodId) || FEE_METHOD_LIST[0];
  return lang === 'en' ? hit.en : hit.bn;
}

/**
 * Effective monthly fee expected from a single learner after any custom override or discount.
 */
export function computeMemberExpectedFee(expectedDefault, record) {
  const base = Math.max(0, moneyValue(expectedDefault));
  if (record && record.customExpected !== undefined && record.customExpected !== '' && record.customExpected !== null) {
    return Math.max(0, moneyValue(record.customExpected));
  }
  const discount = Math.max(0, moneyValue(record?.discount));
  return Math.max(0, base - discount);
}

/**
 * Aggregates monthly expected, received, remaining, and status counts across a roster.
 */
export function computeFeeTotals(month, roster = []) {
  const defaultExpected = Math.max(0, moneyValue(month?.fees?.expected));
  const records = month?.fees?.records || {};
  let expected = 0;
  let received = 0;
  let paid = 0;
  let partial = 0;
  let due = 0;
  let notRecorded = 0;
  let discountCount = 0;
  const methodTotals = { cash: 0, bkash: 0, nagad: 0, rocket: 0, bank: 0 };

  roster.forEach(member => {
    const rec = records[member.id] || { status: 'notRecorded', amount: '', note: '' };
    const memberExpected = computeMemberExpectedFee(defaultExpected, rec);
    expected += memberExpected;
    if ((rec.customExpected !== undefined && rec.customExpected !== '' && rec.customExpected !== null) || moneyValue(rec.discount) > 0) {
      discountCount++;
    }

    const method = methodTotals[rec.method] !== undefined ? rec.method : 'cash';
    if (rec.status === 'paid') {
      paid++;
      const paidAmt = memberExpected;
      received += paidAmt;
      methodTotals[method] += paidAmt;
    } else if (rec.status === 'partial') {
      partial++;
      const partAmt = Math.max(0, moneyValue(rec.amount));
      received += partAmt;
      methodTotals[method] += partAmt;
    } else if (rec.status === 'due') {
      due++;
    } else {
      notRecorded++;
    }
  });

  return {
    expectedEach: defaultExpected,
    expected,
    received,
    remaining: Math.max(0, expected - received),
    paid,
    partial,
    due,
    notRecorded,
    discountCount,
    methodTotals
  };
}

/**
 * Computes attendance summary and trailing consecutive absences for a learner in a month.
 */
export function computeMemberAttendanceStats(attendanceMap = {}, memberId, holidaysMap = {}) {
  const dates = Object.keys(attendanceMap || {}).filter(d => !holidaysMap?.[d]).sort();
  const sessions = [];
  dates.forEach(date => {
    const status = attendanceMap[date]?.statuses?.[memberId] || '';
    if (status) sessions.push({ date, status });
  });

  const present = sessions.filter(s => s.status === 'present').length;
  const late = sessions.filter(s => s.status === 'late').length;
  const absent = sessions.filter(s => s.status === 'absent').length;
  const total = sessions.length;
  const effectivePresent = present + late;
  const percent = total ? Math.round((present / total) * 100) : 0;

  let consecutiveAbsences = 0;
  for (let i = sessions.length - 1; i >= 0; i--) {
    if (sessions[i].status === 'absent') consecutiveAbsences++;
    else break;
  }

  return { present, late, absent, total, effectivePresent, percent, consecutiveAbsences, sessions };
}

/**
 * Formats an individual fee due/partial reminder ready for WhatsApp or SMS.
 */
export function buildDueReminderText({ batchName, monthLabel, memberName, expectedAmount, paidAmount = 0, lang = 'bn' }) {
  const dueAmt = Math.max(0, Number(expectedAmount || 0) - Number(paidAmount || 0));
  if (lang === 'en') {
    const paidPart = paidAmount > 0 ? ` (৳${paidAmount} received, remaining ৳${dueAmt})` : ` (৳${dueAmt} due)`;
    return `Assalamu Alaikum. Friendly reminder from "${batchName}": ${memberName}'s batch fee for ${monthLabel}${paidPart}. Please settle at your convenience. Thank you.`;
  }
  const paidPart = paidAmount > 0 ? ` (৳${paidAmount} জমা হয়েছে, বাকি ৳${dueAmt})` : ` (৳${dueAmt} বাকি রয়েছে)`;
  return `আসসালামু আলাইকুম। "${batchName}" ব্যাচ থেকে বিনীত রিমাইন্ডার: ${monthLabel} মাসের জন্য ${memberName}-এর ফি${paidPart}। সুবিধামতো পরিশোধ করার অনুরোধ রইল। ধন্যবাদ।`;
}

/**
 * Formats a concise due summary list across all unpaid learners in the selected month.
 */
export function buildAllDuesSummaryText({ batchName, monthLabel, items = [], lang = 'bn' }) {
  if (!items.length) {
    return lang === 'en'
      ? `${batchName} (${monthLabel}): No pending dues.`
      : `${batchName} (${monthLabel}): কোনো বকেয়া ফি নেই।`;
  }
  const lines = items.map((it, idx) =>
    lang === 'en'
      ? `${idx + 1}. ${it.name} — Due ৳${it.remaining} (${it.statusLabel})`
      : `${idx + 1}. ${it.name} — বাকি ৳${it.remaining} (${it.statusLabel})`
  );
  const totalDue = items.reduce((sum, it) => sum + Number(it.remaining || 0), 0);
  const head = lang === 'en'
    ? `📋 ${batchName} · ${monthLabel} Due List (${items.length} learners · Total ৳${totalDue})`
    : `📋 ${batchName} · ${monthLabel} বকেয়া তালিকা (${items.length} জন · মোট বাকি ৳${totalDue})`;
  return [head, ...lines].join('\n');
}

/**
 * Formats an absence notice ready to paste to guardian WhatsApp/SMS.
 */
export function buildAbsentReminderText({ batchName, dateLabel, absentNames = [], lang = 'bn' }) {
  if (!absentNames.length) return '';
  if (absentNames.length === 1) {
    const name = absentNames[0];
    return lang === 'en'
      ? `Assalamu Alaikum. Notice from "${batchName}": ${name} was absent from class on ${dateLabel}. Please let us know if everything is okay.`
      : `আসসালামু আলাইকুম। "${batchName}" ব্যাচ থেকে জানানো যাচ্ছে: আজ (${dateLabel}) ${name} ক্লাসে অনুপস্থিত ছিল। অনুগ্রহ করে কারণ জানালে উপকৃত হব।`;
  }
  const joined = absentNames.join(', ');
  return lang === 'en'
    ? `📋 "${batchName}" Absent List (${dateLabel} · ${absentNames.length} learners):\n${joined}`
    : `📋 "${batchName}" অনুপস্থিত তালিকা (${dateLabel} · ${absentNames.length} জন):\n${joined}`;
}

/**
 * Computes CT / Class Test analytics and sorted merit rankings (ties share rank).
 */
export function computeExamStats(exam, roster = []) {
  const fullMarks = Math.max(1, Number(exam?.fullMarks || 20));
  const scoresMap = exam?.scores || {};
  const scoredRows = [];
  const absentRows = [];
  const pendingRows = [];

  roster.forEach(member => {
    const raw = scoresMap[member.id];
    if (raw === 'ABSENT') {
      absentRows.push({ member, mark: null, absent: true, pct: 0, rank: null });
      return;
    }
    if (raw === undefined || raw === '' || raw === null) {
      pendingRows.push({ member, mark: null, absent: false, pct: null, rank: null });
      return;
    }
    const mark = Number(raw);
    if (!Number.isFinite(mark)) {
      pendingRows.push({ member, mark: null, absent: false, pct: null, rank: null });
      return;
    }
    const pct = Math.max(0, Math.round((mark / fullMarks) * 100));
    scoredRows.push({ member, mark, absent: false, pct, rank: 1 });
  });

  scoredRows.sort((a, b) => b.mark - a.mark || String(a.member.name).localeCompare(String(b.member.name)));
  let currentRank = 1;
  scoredRows.forEach((row, idx) => {
    if (idx > 0 && row.mark < scoredRows[idx - 1].mark) currentRank = idx + 1;
    row.rank = currentRank;
  });

  const enteredCount = scoredRows.length;
  const highest = enteredCount ? scoredRows[0].mark : 0;
  const lowest = enteredCount ? scoredRows[enteredCount - 1].mark : 0;
  const average = enteredCount
    ? Math.round((scoredRows.reduce((sum, r) => sum + r.mark, 0) / enteredCount) * 10) / 10
    : 0;
  const avgPct = enteredCount ? Math.round((average / fullMarks) * 100) : 0;

  return {
    fullMarks,
    enteredCount,
    absentCount: absentRows.length,
    pendingCount: pendingRows.length,
    highest,
    lowest,
    average,
    avgPct,
    scoredRows,
    absentRows,
    pendingRows
  };
}

/**
 * Dynamically reads Batch Attendance, Fee Status, and Class Test (CT) records
 * for any full Student linked inside Dashboard Batches (zero duplicate writes).
 */
export function extractStudentBatchLinks(studentId, batches = []) {
  if (!studentId || !Array.isArray(batches) || !batches.length) {
    return { batches: [], attendanceSummary: { present: 0, late: 0, absent: 0, total: 0, percent: 0 }, exams: [] };
  }
  const linkedBatches = [];
  const allExams = [];
  let sumPresent = 0, sumLate = 0, sumAbsent = 0, sumTotal = 0;

  batches.forEach(batch => {
    const ws = batch?.workspace;
    const members = Array.isArray(ws?.members) ? ws.members : [];
    const member = members.find(m => m && m.source === 'full' && m.studentId === studentId);
    if (!member) return;

    let bPresent = 0, bLate = 0, bAbsent = 0, bTotal = 0;
    const monthsObj = ws?.months || {};
    const monthKeys = Object.keys(monthsObj).sort();

    monthKeys.forEach(mk => {
      const mObj = monthsObj[mk];
      if (!mObj || typeof mObj !== 'object') return;
      const att = computeMemberAttendanceStats(mObj.attendance || {}, member.id, mObj.holidays || {});
      bPresent += att.present;
      bLate += att.late;
      bAbsent += att.absent;
      bTotal += att.total;

      const roster = Array.isArray(mObj.members) && mObj.members.length ? mObj.members : members;
      (Array.isArray(mObj.exams) ? mObj.exams : []).forEach(ex => {
        const rawScore = ex?.scores?.[member.id];
        if (rawScore === undefined || rawScore === '' || rawScore === null) return;
        const stats = computeExamStats(ex, roster);
        const hit = stats.scoredRows.find(r => r.member?.id === member.id);
        const isAbs = rawScore === 'ABSENT';
        if (!hit && !isAbs) return;
        allExams.push({
          batchId: batch.id,
          batchName: batch.name || 'ব্যাচ',
          monthKey: mk,
          examId: ex.id,
          title: ex.title || 'ক্লাস টেস্ট',
          subject: ex.subject || 'সাধারণ',
          date: ex.date || '',
          fullMarks: stats.fullMarks,
          obtained: isAbs ? 'ABSENT' : hit.mark,
          absent: isAbs,
          pct: isAbs ? 0 : hit.pct,
          rank: isAbs ? null : hit.rank,
          enteredCount: stats.enteredCount
        });
      });
    });

    sumPresent += bPresent;
    sumLate += bLate;
    sumAbsent += bAbsent;
    sumTotal += bTotal;

    const latestMk = (ws?.selectedMonth && monthsObj[ws.selectedMonth]) ? ws.selectedMonth : monthKeys[monthKeys.length - 1];
    const latestMonth = latestMk ? monthsObj[latestMk] : null;
    const feeRec = latestMonth?.fees?.records?.[member.id];
    const expected = feeRec ? computeMemberExpectedFee(latestMonth?.fees?.expected, feeRec) : 0;

    linkedBatches.push({
      batchId: batch.id,
      batchName: batch.name || 'ব্যাচ',
      memberId: member.id,
      attendance: {
        present: bPresent,
        late: bLate,
        absent: bAbsent,
        total: bTotal,
        percent: bTotal ? Math.round((bPresent / bTotal) * 100) : 0
      },
      latestFee: feeRec ? { monthKey: latestMk, status: feeRec.status || 'notRecorded', amount: moneyValue(feeRec.amount), expected } : null
    });
  });

  allExams.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  return {
    batches: linkedBatches,
    attendanceSummary: {
      present: sumPresent,
      late: sumLate,
      absent: sumAbsent,
      total: sumTotal,
      percent: sumTotal ? Math.round((sumPresent / sumTotal) * 100) : 0
    },
    exams: allExams
  };
}
