// Shell UI (Stage 1): header, tabs, read-only data panels, diagnostics, student picker.
// All user/stored text is inserted with textContent (never innerHTML), so names cannot inject markup.
import { KEYS } from './constants.js?v=stage1-1';
import { t, num, getLang, setLang } from './i18n.js?v=stage1-1';
import { checklistProgress, subjectProgress, tone, ratingsOf, examTotals, examLabelKey } from './logic.js?v=stage1-1';
import { countData } from './model.js?v=stage1-1';
import { createWeeklyReport } from './weekly-report.js?v=stage2-1';

export const VIEWS = ['weekly', 'checklist', 'progress', 'exams'];

/* ---------- tiny DOM helper ---------- */
export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'style' && typeof v === 'object') for (const [sk, sv] of Object.entries(v)) el.style.setProperty(sk, sv);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const kid of kids.flat()) { if (kid === null || kid === undefined || kid === false) continue; el.append(kid.nodeType ? kid : document.createTextNode(String(kid))); }
  return el;
}

/* ---------- params / safety ---------- */
export function readIdentity(params) {
  return {
    id: params.get('student') || '',
    name: params.get('name') || 'নির্বাচিত শিক্ষার্থী',
    grade: params.get('grade') || 'শ্রেণি উল্লেখ করা হয়নি',
    school: params.get('school') || 'বিদ্যালয়ের তথ্য যোগ করুন',
    teacher: params.get('teacher') || 'শিক্ষক',
    avatar: safeAvatar(params.get('avatar') || ''),
    back: safeBack(params.get('back') || '')
  };
}
// Only same-origin destinations are allowed (the old workspace navigated to any URL in ?back=).
export function safeBack(value) {
  if (!value) return '';
  try { const u = new URL(value, location.href); return u.origin === location.origin ? u.href : ''; } catch { return ''; }
}
export function safeAvatar(value) {
  if (!value) return '';
  const v = value.startsWith('assets/') ? '../' + value : value;
  try { const u = new URL(v, location.href); return u.origin === location.origin ? u.href : ''; } catch { return ''; }
}

/* ---------- theme ---------- */
export const getTheme = () => { try { const v = localStorage.getItem(KEYS.theme); return v === 'light' || v === 'dark' ? v : 'auto'; } catch { return 'auto'; } };
export function applyTheme(mode = getTheme()) {
  if (mode === 'auto') document.documentElement.removeAttribute('data-theme'); else document.documentElement.setAttribute('data-theme', mode);
}
export function cycleTheme() {
  const next = { auto: 'light', light: 'dark', dark: 'auto' }[getTheme()];
  try { if (next === 'auto') localStorage.removeItem(KEYS.theme); else localStorage.setItem(KEYS.theme, next); } catch { /* ignore */ }
  applyTheme(next); return next;
}

/* ---------- small components ---------- */
export function ring(percent, label, size = 72) {
  return h('div', { class: `ring tone-${tone(percent)}`, style: { '--p': Math.max(0, Math.min(100, percent)) + '%', '--size': size + 'px' }, role: 'img', 'aria-label': `${num(percent)}%` },
    h('div', { class: 'ring-hole' }, h('strong', { text: label ?? `${num(percent)}%` })));
}
const stat = (label, value) => h('div', { class: 'stat' }, h('span', { text: label }), h('strong', { text: value }));

/* ---------- panels (read-only in Stage 1) ---------- */
function panelWeekly(data) {
  const month = data.months.find(m => m.id === data.activeMonthId) || data.months[0];
  const rows = month.weeks.flatMap(k => data.weeks[k] || []);
  return [h('div', { class: 'stats' }, stat(t('stat.month'), month.name), stat(t('stat.weeks'), num(month.weeks.length)), stat(t('stat.rows'), num(rows.length)), stat(t('stat.rated'), num(ratingsOf(rows).length)))];
}
function panelChecklist(data) {
  const p = checklistProgress(data.checklist), c = countData(data);
  if (!data.checklist.length) return [h('p', { class: 'muted', text: t('stat.noneYet') })];
  return [
    h('div', { class: 'overall' }, ring(p.percent, null, 96), h('div', {}, h('strong', { text: `${num(p.done)}/${num(p.total)}` }), h('span', { class: 'muted', text: t('stat.overall') }))),
    h('div', { class: 'stats' }, stat(t('stat.subjects'), num(c.subjects)), stat(t('stat.steps'), num(c.steps)), stat(t('stat.boxes'), num(c.boxes)))
  ];
}
function panelProgress(data) {
  if (!data.checklist.length) return [h('p', { class: 'muted', text: t('stat.noneYet') })];
  const p = checklistProgress(data.checklist);
  const rows = data.checklist.map(s => ({ s, p: subjectProgress(s) })).sort((a, b) => a.p.percent - b.p.percent); // least progress first, as before
  return [
    h('div', { class: 'overall' }, ring(p.percent, null, 96), h('div', {}, h('strong', { text: `${num(p.percent)}%` }), h('span', { class: 'muted', text: t('stat.overall') }))),
    h('ul', { class: 'list' }, rows.map(({ s, p: sp }) => h('li', {}, h('span', { class: 'grow', text: s.name }), h('b', { class: `status-${tone(sp.percent)}`, text: `${num(sp.done)}/${num(sp.total)} · ${num(sp.percent)}%` }))))
  ];
}
function panelExams(data) {
  if (!data.exams.length) return [h('p', { class: 'muted', text: t('stat.noneYet') })];
  return [h('ul', { class: 'list' }, data.exams.map(e => {
    const tot = examTotals(e), complete = e.status === 'complete';
    return h('li', {}, h('span', { class: 'grow' }, h('strong', { text: e.title || '—' }), h('small', { text: ` ${e.date || t('exam.noDate')} · ${num((e.subjects || []).length)}` })),
      h('span', { class: `pill ${complete ? 'status-green' : 'status-amber'}`, text: t(complete ? 'exam.complete' : 'exam.draft') }),
      h('b', { class: `status-${tone(tot.percent)}`, text: tot.full ? `${num(tot.percent)}% · ${t(examLabelKey(tot.percent, tot.full))}` : '—' }));
  }))];
}
const PANELS = { weekly: panelWeekly, checklist: panelChecklist, progress: panelProgress, exams: panelExams };

// Data from a damaged/newer record may not have the expected shape. Show what we can; never crash the page.
function displayData(store) {
  const d = store.data || {};
  return {
    activeMonthId: d.activeMonthId || '',
    months: Array.isArray(d.months) && d.months.length ? d.months : [{ id: '', name: '—', weeks: [] }],
    weeks: d.weeks && typeof d.weeks === 'object' ? d.weeks : {},
    checklist: Array.isArray(d.checklist) ? d.checklist : [],
    exams: Array.isArray(d.exams) ? d.exams : []
  };
}
function safePanel(view, store, identity) {
  try {
    if (view === 'weekly') {
      const c = document.createElement('div');
      c.id = 'weekly-report-container';
      createWeeklyReport({ store, identity, container: c });
      return [c];
    }
    return PANELS[view](displayData(store));
  }
  catch (err) { console.warn('panel could not render', err); return [h('p', { class: 'muted', id: 'panel-unavailable', text: t('panel.unavailable') })]; }
}

/* ---------- diagnostics ---------- */
function download(name, text) {
  const a = h('a', { href: URL.createObjectURL(new Blob([text], { type: 'application/json' })), download: name });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function diagnostics(store, id, rerender) {
  const m = store.record?.migration, row = (k, v) => h('tr', {}, h('th', { text: k }), h('td', { text: v }));
  const counts = m && m.counts ? Object.entries(m.counts).map(([k, v]) => `${k}: ${num(v)}`).join(' · ') : '—';
  const marker = (() => { try { return localStorage.getItem(KEYS.changedMarker) || '—'; } catch { return '—'; } })();
  return h('details', { class: 'card diag', id: 'diagnostics' },
    h('summary', { text: t('diag.title') }),
    h('table', {}, h('tbody', {},
      row(t('diag.from'), m && m.from ? t('diag.from.' + m.from) : '—'),
      row(t('diag.copiedAt'), m?.at ? new Date(m.at).toLocaleString(getLang() === 'en' ? 'en' : 'bn-BD') : '—'),
      row(t('diag.counts'), counts),
      row(t('diag.repairs'), m?.repairs?.length ? [...new Set(m.repairs.map(r => r.code))].join(', ') : t('diag.noRepairs')),
      row(t('diag.extra'), m?.extraFields?.length ? m.extraFields.join(', ') : '—'),
      row(t('diag.guardian'), m?.hasGuardianRoom ? '✓' : '—'),
      row(t('diag.keys'), KEYS.newWorkspace(id)),
      row(t('diag.marker'), marker))),
    h('div', { class: 'actions' },
      h('button', { class: 'btn', type: 'button', onclick: () => download(`workspace-next-${id}.json`, store.exportJson()) , text: t('diag.export') }),
      h('button', { class: 'btn warn', type: 'button', onclick: () => { if (confirm(t('diag.reimportConfirm'))) { store.reimport(); rerender(); } }, text: t('diag.reimport') })));
}

/* ---------- the workspace page ---------- */
export function renderWorkspace(root, { store, identity, view, onView, onTheme, onLang }) {
  root.replaceChildren();
  const theme = getTheme();
  const initial = [...(identity.name.trim() || '?')][0];
  const header = h('header', { class: 'ws-header' },
    h('div', { class: 'topline' },
      h('button', { class: 'back', type: 'button', id: 'back', onclick: () => (identity.back ? (location.href = identity.back) : history.back()) }, '←', h('span', { text: ' ' + t('nav.back') })),
      h('span', { class: 'autosave', id: 'autosave', role: 'status', 'aria-live': 'polite' }),
      h('div', { class: 'controls' },
        h('a', { class: 'chip', href: '../student-workspace/' + location.search, style: { fontSize: '11px', textDecoration: 'none', padding: '4px 8px' }, title: 'ক্লাসিক React ওয়ার্কস্পেসে যান', text: '🔙 ক্লাসিক অ্যাপ' }),
        h('button', { class: 'chip', type: 'button', id: 'theme', onclick: onTheme, 'aria-label': t('theme.label', { mode: t('theme.' + theme) }), text: theme === 'dark' ? '☾' : theme === 'light' ? '☀' : '◐' }),
        h('div', { class: 'lang', role: 'group', 'aria-label': 'Language' },
          h('button', { type: 'button', class: getLang() === 'bn' ? 'on' : '', 'data-lang': 'bn', onclick: () => onLang('bn'), text: 'বাংলা' }),
          h('button', { type: 'button', class: getLang() === 'en' ? 'on' : '', 'data-lang': 'en', onclick: () => onLang('en'), text: 'EN' })))),
    h('div', { class: 'identity' },
      identity.avatar ? h('img', { class: 'avatar', src: identity.avatar, alt: '' }) : h('div', { class: 'avatar initial', 'aria-hidden': 'true', text: initial }),
      h('div', {}, h('p', { class: 'kicker', text: t('app.kicker') }), h('h1', { id: 'student-name', text: identity.name }),
        h('p', { class: 'sub', text: `${identity.grade} · ${identity.school}` }), h('p', { class: 'sub', text: t('teacher.line', { name: identity.teacher }) }))));

  const banners = h('div', { id: 'banners' });
  const test = h('div', { class: 'test-banner', id: 'test-banner' }, h('b', { text: t('test.badge') }), h('span', { text: ' ' + t('test.banner') }));
  const tabs = h('nav', { class: 'tabs', 'aria-label': 'Workspace sections' }, VIEWS.map(v =>
    h('button', { type: 'button', class: v === view ? 'tab on' : 'tab', 'data-view': v, 'aria-current': v === view ? 'page' : null, onclick: () => onView(v), text: t('tab.' + v) })));
  const main = h('main', { class: 'main', id: 'panel' },
    h('h2', { text: t('tab.' + view) }),
    view === 'weekly' ? null : h('p', { class: 'muted', text: t('stage.coming') }),
    h('section', { class: 'card', id: `panel-${view}` }, safePanel(view, store, identity)));
  root.append(header, test, banners, tabs, main);
  if (store.record) root.append(diagnostics(store, identity.id, () => onView(view)));
  paintStatus(store);
}

// Status text + dynamic banners (called often; does not rebuild the page)
export function paintStatus(store) {
  const el = document.getElementById('autosave'); if (!el) return;
  el.textContent = t('save.' + store.status);
  el.dataset.state = store.status;
  const box = document.getElementById('banners'); if (!box) return;
  box.replaceChildren();
  if (store.readOnly) box.append(h('div', { class: 'banner warn', role: 'alert', text: t('banner.readonly', { why: store.error || '' }) }));
  else if (store.status === 'error') box.append(h('div', { class: 'banner warn', role: 'alert', text: t('banner.error', { why: store.error || '' }) }));
  if (store.external) box.append(h('div', { class: 'banner info', role: 'alert' }, t('banner.external') + ' ', h('button', { class: 'btn', type: 'button', id: 'reload', onclick: () => { store.reloadFromStorage(); }, text: t('banner.reload') })));
}

/* ---------- student picker (opened when ?student= is missing) ---------- */
export function renderPicker(root) {
  root.replaceChildren();
  let students = [], profile = {};
  try { const s = JSON.parse(localStorage.getItem(KEYS.dashboard) || '{}'); students = Array.isArray(s.students) ? s.students : []; profile = s.profile || {}; } catch { /* leave empty */ }
  const here = location.href.split('?')[0];
  const link = s => {
    const u = new URL('./', location.href);
    [['student', s.id], ['name', s.name], ['grade', s.grade || 'শ্রেণি উল্লেখ করা হয়নি'], ['school', s.school || 'বিদ্যালয়ের তথ্য যোগ করুন'], ['teacher', s.teacherName || profile.name || 'শিক্ষক'], ['back', here]].forEach(([k, v]) => u.searchParams.set(k, v));
    return u.href;
  };
  root.append(
    h('header', { class: 'ws-header' },
      h('div', { class: 'topline' }, h('a', { class: 'back', href: '../', text: '← ' + t('picker.home') }),
        h('div', { class: 'controls' }, h('div', { class: 'lang' },
          h('button', { type: 'button', class: getLang() === 'bn' ? 'on' : '', 'data-lang': 'bn', onclick: () => { setLang('bn'); renderPicker(root); }, text: 'বাংলা' }),
          h('button', { type: 'button', class: getLang() === 'en' ? 'on' : '', 'data-lang': 'en', onclick: () => { setLang('en'); renderPicker(root); }, text: 'EN' })))),
      h('p', { class: 'kicker', text: t('picker.kicker') }), h('h1', { text: t('picker.title') })),
    h('main', { class: 'main' }, h('p', { class: 'muted', text: t('picker.intro') }),
      students.length ? h('ul', { class: 'list picker', id: 'picker-list' }, students.map(s =>
        h('li', {}, h('span', { class: 'avatar initial small', 'aria-hidden': 'true', text: [...(String(s.name || '?').trim() || '?')][0] }),
          h('span', { class: 'grow' }, h('strong', { text: s.name || '—' }), h('small', { text: ' ' + (s.grade || t('picker.noGrade')) })),
          h('a', { class: 'btn primary', href: link(s), text: t('picker.open') }))))
        : h('p', { class: 'card', id: 'picker-empty', text: t('picker.empty') })));
}
