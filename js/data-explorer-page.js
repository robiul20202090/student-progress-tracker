import { getCapabilities } from './platform-adapter.js';
import { createCurriculumDB, CurriculumDB, normalizeText } from './curriculum-db.js';

const TABLES = [
  ['nodes', 'পাঠ/নোড (Nodes)'],
  ['books', 'বই (Books)'],
  ['editions', 'সংস্করণ (Editions 2026/2027)'],
  ['customLibrary', 'Auto-Library (Custom)'],
  ['patternLibrary', 'প্রশ্নের ধরন (Question Patterns)'],
  ['subjectAliases', 'বিষয় ম্যাপিং (Aliases)'],
  ['lessonRecords', 'শিক্ষার্থী মূল্যায়ন (Records)'],
  ['curricula', 'কারিকুলাম (Streams)']
];

let activeTable = 'nodes';
const clsSelects = [document.getElementById('fClass'), document.getElementById('cCls')];
for (let i = 1; i <= 10; i++) {
  clsSelects.forEach(sel => {
    const opt = document.createElement('option');
    opt.value = String(i);
    opt.textContent = `শ্রেণি ${i}`;
    sel.appendChild(opt);
  });
}

const caps = getCapabilities();
document.getElementById('platformLine').textContent =
  `হোস্ট: ${caps.platform} · স্টোরেজ: ${caps.storageBackend} · ভবিষ্যৎ টার্গেট: ${caps.futureDrivers.join(', ')}`;

function renderTabs() {
  const host = document.getElementById('tableTabs');
  host.innerHTML = '';
  TABLES.forEach(([id, label]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `tab ${id === activeTable ? 'active' : ''}`;
    b.textContent = label;
    b.onclick = () => { activeTable = id; renderTabs(); renderQuery(); };
    host.appendChild(b);
  });
}

async function renderStats() {
  const diag = await CurriculumDB.verifyIntegrity();
  const s = diag.stats;
  const cards = [
    ['কারিকুলাম স্ট্রিম', s.curricula],
    ['সংস্করণ (2026/2027)', s.editions],
    ['লোডকৃত বই', s.books],
    ['মোট নোড / পাতা', `${s.nodes} / ${s.leaves}`],
    ['ফ্ল্যাগড আইটেম', s.flagged],
    ['Auto-Library পাঠ', s.customTopics],
    ['প্রশ্নের ধরন', s.patternItems || 0],
    ['মূল্যায়ন রেকর্ড', s.lessonRecords]
  ];
  const grid = document.getElementById('statsGrid');
  grid.innerHTML = '';
  cards.forEach(([k, v]) => {
    const d = document.createElement('div');
    d.className = 'stat-card';
    const sp = document.createElement('span'); sp.textContent = k;
    const st = document.createElement('strong'); st.textContent = String(v);
    d.append(sp, st);
    grid.appendChild(d);
  });
}

function renderQuery() {
  const cur = document.getElementById('fCurriculum').value;
  const cls = document.getElementById('fClass').value ? Number(document.getElementById('fClass').value) : null;
  const subjRaw = document.getElementById('fSubject').value.trim();
  const subj = subjRaw ? (CurriculumDB.resolveSubjectKey(subjRaw) || normalizeText(subjRaw)) : '';
  const search = document.getElementById('fSearch').value;
  const flaggedOnly = document.getElementById('fFlagged').value === 'flagged';

  const rows = CurriculumDB.query({
    table: activeTable,
    search,
    limit: 250,
    where: row => {
      if (cur && row.curriculum && row.curriculum !== cur) return false;
      if (cls && row.classNo && row.classNo !== cls) return false;
      if (subj && row.subjectKey && row.subjectKey !== subj) return false;
      if (flaggedOnly && (!row.flags || !row.flags.length)) return false;
      return true;
    }
  });

  document.getElementById('resultMeta').textContent = `দেখানো হচ্ছে ${rows.length} টি সারি (সর্বোচ্চ ২৫০টি প্রদর্শিত)`;
  const host = document.getElementById('tableHost');
  if (!rows.length) {
    host.innerHTML = '<p style="padding:16px;margin:0;color:var(--muted)">এই ফিল্টারে কোনো সারি পাওয়া যায়নি।</p>';
    return;
  }

  const cols = Object.keys(rows[0]).filter(k => !['ancestorIds', 'normalizedTitle'].includes(k)).slice(0, 8);
  const table = document.createElement('table');
  const thead = document.createElement('thead');
  const htr = document.createElement('tr');
  cols.forEach(c => { const th = document.createElement('th'); th.textContent = c; htr.appendChild(th); });
  thead.appendChild(htr);
  table.appendChild(thead);

  const tbody = document.createElement('tbody');
  rows.forEach(r => {
    const tr = document.createElement('tr');
    cols.forEach(c => {
      const td = document.createElement('td');
      const v = r[c];
      td.textContent = Array.isArray(v) ? v.join(', ') : (v === null || v === undefined ? '—' : typeof v === 'object' ? JSON.stringify(v) : String(v));
      tr.appendChild(td);
    });
    tbody.appendChild(tr);
  });
  table.appendChild(tbody);
  host.innerHTML = '';
  host.appendChild(table);
}

document.getElementById('btnAddCustom').onclick = async () => {
  const title = document.getElementById('cTitle').value.trim();
  if (!title) return;
  const subs = document.getElementById('cSubs').value.split(',').map(x => x.trim()).filter(Boolean);
  CurriculumDB.upsertCustomTopic({
    curriculum: document.getElementById('cCur').value,
    classNo: Number(document.getElementById('cCls').value || 1),
    subjectKey: document.getElementById('cSubj').value,
    title,
    subtopics: subs,
    academicYear: 2027
  });
  document.getElementById('cTitle').value = '';
  document.getElementById('cSubs').value = '';
  activeTable = 'customLibrary';
  renderTabs();
  await renderStats();
  renderQuery();
};

document.getElementById('btnShowSchema').onclick = () => {
  const box = document.getElementById('sqlBox');
  box.textContent = CurriculumDB.exportSQLSchema();
  box.hidden = !box.hidden;
};

document.getElementById('btnRunTests').onclick = async () => {
  const out = [];
  const diag = await CurriculumDB.verifyIntegrity();
  diag.checks.forEach(c => out.push(c));

  // Isolated sandbox DB test (does not pollute real user data)
  const sandbox = createCurriculumDB({ ephemeral: true });
  await sandbox.init();
  sandbox.importUserState({ customAliases: {}, customLibrary: [], lessonRecords: [] });
  const t1 = sandbox.upsertCustomTopic({ curriculum: 'general', classNo: 8, subjectKey: 'গণিত', title: 'অধ্যায় ৪', subtopics: ['4.1'] });
  const t2 = sandbox.upsertCustomTopic({ curriculum: 'general', classNo: 8, subjectKey: 'অংক', title: 'অধ্যায়  ৪', subtopics: ['4.2'] });
  out.push({
    name: 'Auto-Library duplicate-clash guard & alias merge (গণিত == অংক)',
    ok: Boolean(t1 && t2 && t1.id === t2.id && t2.usageCount === 2 && t2.subtopics.length === 2),
    detail: t2 ? `id=${t2.id}, usage=${t2.usageCount}, subs=[${t2.subtopics.join(',')}]` : 'failed'
  });

  const rec = sandbox.recordEvaluation({
    studentId: 'test-stu',
    weekKey: 'w-1',
    entry: { id: 'e-1', subject: 'আমার বাংলা বই', topic: 'আমার পরিচয়', subtopics: ['1.1'], nodeId: 'ibtedayee-c1-bangla-l1', academic: 5, homework: 4, attention: 5 },
    curriculum: 'madrasa',
    classNo: 1,
    editionYear: 2026
  });
  const rec2 = sandbox.recordEvaluation({
    studentId: 'test-stu',
    weekKey: 'w-1',
    entry: { id: 'e-1', subject: 'আমার বাংলা বই', topic: 'আমার পরিচয়', subtopics: ['1.1', '1.2'], nodeId: 'ibtedayee-c1-bangla-l1', academic: 5, homework: 5, attention: 5 },
    curriculum: 'madrasa',
    classNo: 1,
    editionYear: 2026
  });
  const reconciled = await sandbox.reconcileEdition('test-stu', 'madrasa', 1, 2026);
  out.push({
    name: 'Idempotent re-evaluation & 2026→2027 edition reconciliation safety',
    ok: Boolean(rec && rec2 && rec.id === rec2.id && rec2.evaluations.length === 2 && reconciled[0]?.status === 'exact-id-match'),
    detail: `evals=${rec2?.evaluations?.length}, reconcile=${reconciled[0]?.status}`
  });

  const pat1 = sandbox.upsertPatternItem({ curriculum: 'general', classNo: 9, subjectName: 'ইংরেজি ২য় পত্র', category: 'Grammar', title: 'Right Form of Verbs' });
  const pat2 = sandbox.upsertPatternItem({ curriculum: 'general', classNo: 9, subjectName: 'English 2nd Paper', category: 'Grammar', title: 'Right Form  of Verbs', subtopics: ['Sheet 1'] });
  out.push({
    name: 'Question-Pattern Auto-Library deduplication & 2nd-paper routing',
    ok: Boolean(pat1 && pat2 && pat1.id === pat2.id && pat2.usageCount === 2 && sandbox.detectPatternPackKey('বাংলা ২য় পত্র') === 'bangla-2nd'),
    detail: pat2 ? `pack=${pat2.packKey}, usage=${pat2.usageCount}, subs=[${pat2.subtopics.join(',')}]` : 'failed'
  });

  const host = document.getElementById('testResults');
  host.innerHTML = '';
  out.forEach(item => {
    const div = document.createElement('div');
    div.className = 'test-row';
    const left = document.createElement('div');
    const strong = document.createElement('strong'); strong.textContent = item.name;
    const small = document.createElement('div'); small.style.fontSize = '0.78rem'; small.style.color = 'var(--muted)'; small.textContent = item.detail || '';
    left.append(strong, small);
    const badge = document.createElement('span');
    badge.className = `pill ${item.ok ? 'ok' : 'err'}`;
    badge.textContent = item.ok ? 'PASS' : 'FAIL';
    div.append(left, badge);
    host.appendChild(div);
  });
};

['fCurriculum', 'fClass', 'fSubject', 'fSearch', 'fFlagged'].forEach(id => {
  document.getElementById(id).addEventListener('input', renderQuery);
  document.getElementById(id).addEventListener('change', renderQuery);
});

await CurriculumDB.init();
await renderStats();
renderTabs();
renderQuery();
