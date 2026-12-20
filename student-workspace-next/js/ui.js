// Shell UI (Stage 1): header, tabs, read-only data panels, diagnostics, student picker.
// All user/stored text is inserted with textContent (never innerHTML), so names cannot inject markup.
import { KEYS } from './constants.js?v=stage1-1';
import { t, num, getLang, setLang, bi } from './i18n.js?v=stage2-3';
import { tone } from './logic.js?v=stage2-3';
import { mountWorkspaceCloudBadge } from './cloud-badge.js';
import { createWeeklyReport } from './weekly-report.js?v=stage2-6';
import { createChecklistPanel } from './checklist-panel.js?v=stage2-4';
import { createProgressPanel } from './progress-panel.js?v=stage2-4';
import { createExamPanel } from './exam-panel.js?v=stage2-4';
import { downloadOfflineGuardianHtml } from '../../js/guardian-report-html.js';
import { openAppSettingsModal } from '../../js/app-settings.js';
import { openGuideModal, runSpotlightTour, scheduleAutoTour } from '../../js/app-guide.js?v=v1';
import { getCapabilities, saveExportFile } from '../../js/platform-adapter.js';
import { CurriculumDB, getGroupOptionsForClass, normalizeCurriculum, normalizeGroup } from '../../js/curriculum-db.js';
import {
  applyThemeAndPalette,
  cycleThemeMode,
  getPalette,
  getThemeMode,
  setPalette,
  setThemeMode
} from '../../js/theme-controller.js';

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
    name: params.get('name') || bi('নির্বাচিত শিক্ষার্থী', 'Selected Student'),
    grade: params.get('grade') || '1',
    curriculum: params.get('curriculum') || 'madrasa',
    group: params.get('group') || '',
    school: params.get('school') || bi('বিদ্যালয়ের তথ্য যোগ করুন', 'Add school details'),
    teacher: params.get('teacher') || bi('শিক্ষক', 'Teacher'),
    avatar: safeAvatar(params.get('avatar') || ''),
    back: safeBack(params.get('back') || '')
  };
}

function formatGroupLabel(curriculum, grade, rawGroup) {
  const clean = String(rawGroup || '').trim();
  if (!clean) return '';
  const norm = normalizeGroup(clean);
  const opts = getGroupOptionsForClass(normalizeCurriculum(curriculum || 'madrasa'), grade || 1);
  const match = opts.find(o => o.id === norm || o.nameBn === clean || o.nameEn === clean);
  return match ? bi(match.nameBn, match.nameEn) : clean;
}

function paintPackActionButton(btn, status) {
  if (!btn) return;
  if (status?.activated) {
    const yr = status.activeMeta?.academicYear || status.edition?.academicYear || 2026;
    btn.className = 'chk-mini-btn ws-pack-btn is-activated';
    btn.textContent = bi(`🔄 সিলেবাস আপডেট খুঁজুন (${num(yr)})`, `🔄 Check Syllabus Updates (${yr})`);
    btn.title = bi('অনলাইন থেকে সর্বশেষ বই/সিলেবাস আপডেট যাচাই করুন', 'Check online for latest textbook/syllabus updates');
  } else {
    btn.className = 'chk-mini-btn ws-pack-btn is-pending';
    btn.textContent = bi('📥 শ্রেণির বই ও ধরন প্যাক চালু করুন', '📥 Activate Class Pack');
    btn.title = bi('এই শ্রেণি ও গ্রুপের পাঠ্যবই ও প্রশ্নের ধরন অফলাইনে চালু করুন', 'Activate offline textbook & question pattern pack for this class');
  }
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

/* ---------- theme & palette ---------- */
export const getTheme = () => getThemeMode();
export function applyTheme(mode = getThemeMode()) {
  if (mode !== getThemeMode()) setThemeMode(mode);
  else applyThemeAndPalette();
}
export function cycleTheme() {
  return cycleThemeMode();
}

/* ---------- small components ---------- */
export function ring(percent, label, size = 72) {
  return h('div', { class: `ring tone-${tone(percent)}`, style: { '--p': Math.max(0, Math.min(100, percent)) + '%', '--size': size + 'px' }, role: 'img', 'aria-label': `${num(percent)}%` },
    h('div', { class: 'ring-hole' }, h('strong', { text: label ?? `${num(percent)}%` })));
}

function safePanel(view, store, identity) {
  try {
    if (view === 'weekly') {
      const c = document.createElement('div');
      c.id = 'weekly-report-container';
      createWeeklyReport({ store, identity, container: c });
      return [c];
    }
    if (view === 'checklist') {
      const c = document.createElement('div');
      c.id = 'checklist-panel-container';
      createChecklistPanel({ store, identity, container: c });
      return [c];
    }
    if (view === 'progress') {
      const c = document.createElement('div');
      c.id = 'progress-panel-container';
      createProgressPanel({ store, identity, container: c });
      return [c];
    }
    if (view === 'exams') {
      const c = document.createElement('div');
      c.id = 'exam-panel-container';
      createExamPanel({ store, identity, container: c });
      return [c];
    }
    return [h('p', { class: 'muted', id: 'panel-unavailable', text: t('panel.unavailable') })];
  }
  catch (err) { console.warn('panel could not render', err); return [h('p', { class: 'muted', id: 'panel-unavailable', text: t('panel.unavailable') })]; }
}

/* ---------- diagnostics ---------- */
function download(name, text) {
  saveExportFile(name, text, 'application/json');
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
  const palette = getPalette();
  const caps = getCapabilities();
  const initial = [...(identity.name.trim() || '?')][0];
  const cloudSlot = h('div', { id: 'wsCloudSlot', class: 'ws-cloud-slot' });
  const compareLinks = caps.isNativeApp ? [] : [
    h('a', { class: 'chip web-compare-only', href: '../compare.html' + location.search, style: { fontSize: '11px', textDecoration: 'none', padding: '4px 10px', display: 'inline-flex', alignItems: 'center' }, title: bi('পুরোনো ও নতুন একসাথে তুলনা করুন', 'Compare old & new side by side'), text: bi('⚖️ তুলনা', '⚖️ Compare') }),
    h('a', { class: 'chip web-compare-only', href: '../student-workspace/index.html' + location.search, style: { fontSize: '11px', textDecoration: 'none', padding: '4px 10px', display: 'inline-flex', alignItems: 'center' }, title: bi('ক্লাসিক React ওয়ার্কস্পেসে যান', 'Open Classic React workspace'), text: bi('🔙 পুরোনো', '🔙 Classic') })
  ];
  const paletteToggle = h('div', { class: 'ws-palette', role: 'group', 'aria-label': bi('রঙের থিম', 'Color palette') },
    h('button', { type: 'button', class: palette === 'warm-teal' ? 'on' : '', onclick: () => { setPalette('warm-teal'); renderWorkspace(root, { store, identity, view, onView, onTheme, onLang }); }, text: bi('টিল', 'Teal') }),
    h('button', { type: 'button', class: palette === 'cool-indigo' ? 'on' : '', onclick: () => { setPalette('cool-indigo'); renderWorkspace(root, { store, identity, view, onView, onTheme, onLang }); }, text: bi('ইন্ডিগো', 'Indigo') }));
  const header = h('header', { class: 'ws-header' },
    h('div', { class: 'topline' },
      h('button', { class: 'back', type: 'button', id: 'back', onclick: () => (identity.back ? (location.href = identity.back) : history.back()) }, '←', h('span', { text: ' ' + t('nav.back') })),
      h('span', { class: 'autosave', id: 'autosave', role: 'status', 'aria-live': 'polite' }),
      cloudSlot,
      h('div', { class: 'controls' },
        ...compareLinks,
        paletteToggle,
        h('button', {
          class: 'chip',
          type: 'button',
          id: 'wsGuideBtn',
          title: bi('পূর্ণ গাইড ও লাইভ ট্যুর', 'App Guide & Live Tours'),
          'aria-label': bi('পূর্ণ গাইড ও লাইভ ট্যুর', 'App Guide & Live Tours'),
          onclick: () => openGuideModal({
            context: 'workspace',
            initialCat: 'workspace',
            onTourStart: scId => {
              const targetView = scId.replace(/^ws-/, '');
              if (VIEWS.includes(targetView) && targetView !== view) {
                onView(targetView);
                setTimeout(() => runSpotlightTour(scId, { force: true }), 140);
              } else {
                runSpotlightTour(scId, { force: true });
              }
            }
          }),
          text: '📖'
        }),
        h('button', {
          class: 'chip',
          type: 'button',
          id: 'wsSettingsBtn',
          title: bi('সেটিংস ও লেআউট', 'Settings & Layout'),
          'aria-label': bi('সেটিংস ও লেআউট', 'Settings & Layout'),
          onclick: () => openAppSettingsModal({
            lang: getLang(),
            onChanged: () => renderWorkspace(root, { store, identity, view, onView, onTheme, onLang }),
            onLanguageChange: nextLang => onLang(nextLang)
          }),
          text: '⚙️'
        }),
        h('button', { class: 'chip', type: 'button', id: 'theme', onclick: onTheme, 'aria-label': t('theme.label', { mode: t('theme.' + theme) }), text: theme === 'dark' ? '☾' : theme === 'light' ? '☀' : '◐' }),
        h('div', { class: 'lang', role: 'group', 'aria-label': 'Language' },
          h('button', { type: 'button', class: getLang() === 'bn' ? 'on' : '', 'data-lang': 'bn', onclick: () => onLang('bn'), text: 'বাংলা' }),
          h('button', { type: 'button', class: getLang() === 'en' ? 'on' : '', 'data-lang': 'en', onclick: () => onLang('en'), text: 'EN' })))),
    h('div', { class: 'identity' },
      identity.avatar ? h('img', { class: 'avatar', src: identity.avatar, alt: '' }) : h('div', { class: 'avatar initial', 'aria-hidden': 'true', text: initial }),
      h('div', {}, h('p', { class: 'kicker', text: t('app.kicker') }), h('h1', { id: 'student-name', text: identity.name }),
        h('p', { class: 'sub', text: [`${bi('শ্রেণি ', 'Class ')}${identity.grade}`, formatGroupLabel(identity.curriculum, identity.grade, identity.group), identity.school].filter(Boolean).join(' · ') }), h('p', { class: 'sub', text: t('teacher.line', { name: identity.teacher }) }))),
    h('div', { class: 'ws-guardian-bar no-print' },
      h('button', {
        type: 'button',
        class: 'chk-mini-btn',
        onclick: () => {
          store.flush();
          const target = new URL('../index.html', location.href);
          target.searchParams.set('previewGuardian', identity.id);
          target.searchParams.set('from', location.href);
          location.href = target.href;
        },
        text: getLang() === 'en' ? '👁️ Guardian Preview' : '👁️ অভিভাবক প্রিভিউ'
      }),
      h('button', {
        type: 'button',
        class: 'chk-mini-btn',
        onclick: () => {
          store.flush();
          const ok = downloadOfflineGuardianHtml(identity.id, getLang());
          if (!ok) alert(getLang() === 'en' ? 'Add a topic or record first.' : 'অভিভাবক রিপোর্ট তৈরির আগে একটি পাঠ বা তথ্য যোগ করুন।');
        },
        text: getLang() === 'en' ? '📄 Offline Guardian HTML' : '📄 অফলাইন অভিভাবক HTML'
      }),
      h('button', {
        type: 'button',
        class: 'chk-mini-btn',
        onclick: async () => {
          store.flush();
          let dash = {};
          try { dash = JSON.parse(localStorage.getItem(KEYS.dashboard) || '{}'); } catch { /* ignore */ }
          const st = (dash.students || []).find(s => s.id === identity.id);
          if (st?.room?.inviteId) {
            const roomBase = (globalThis.Capacitor?.isNativePlatform?.() && location.hostname === 'localhost')
              ? 'https://robiul20202090.github.io/student-progress-tracker/'
              : new URL('../index.html', location.href).href;
            const roomHref = `${roomBase}?guardianInvite=${encodeURIComponent(st.room.inviteId)}`;
            try {
              await navigator.clipboard?.writeText(roomHref);
              alert((getLang() === 'en' ? 'Copied Guardian Room link:\n' : 'অভিভাবক রুম লিংক কপি হয়েছে:\n') + roomHref);
            } catch {
              prompt(getLang() === 'en' ? 'Guardian Room Link:' : 'অভিভাবক রুম লিংক:', roomHref);
            }
          } else if (confirm(getLang() === 'en' ? 'Online rooms require Google cloud sync on the Dashboard Guardians tab. Open Dashboard now?' : 'অনলাইন অভিভাবক রুম ড্যাশবোর্ডের "অভিভাবক" ট্যাব (ক্লাউড সিঙ্ক) থেকে তৈরি হয়। ড্যাশবোর্ডে যাবেন?')) {
            location.href = '../index.html';
          }
        },
        text: getLang() === 'en' ? '🌐 Online Guardian Room' : '🌐 অনলাইন অভিভাবক রুম'
      }),
      (() => {
        const packBtn = h('button', {
          type: 'button',
          id: 'wsPackActionBtn',
          class: 'chk-mini-btn ws-pack-btn is-pending',
          text: bi('📥 শ্রেণির বই ও ধরন প্যাক চালু করুন', '📥 Activate Class Pack')
        });
        const packCtx = { curriculum: identity.curriculum, classNo: identity.grade, group: identity.group };
        CurriculumDB.init().then(() => {
          if (packBtn.isConnected) paintPackActionButton(packBtn, CurriculumDB.getClassPackStatus(packCtx));
        }).catch(() => {});
        packBtn.onclick = async () => {
          packBtn.disabled = true;
          try {
            await CurriculumDB.init();
            const currentStatus = CurriculumDB.getClassPackStatus(packCtx);
            if (!currentStatus.activated) {
              packBtn.textContent = bi('⏳ প্যাক চালু হচ্ছে…', '⏳ Activating pack…');
              const res = await CurriculumDB.activateClassPack(packCtx);
              paintPackActionButton(packBtn, res.status);
              if (!res.ok) {
                alert(bi(
                  'এই শ্রেণির বই ও প্রশ্নের ধরন লোড করা যায়নি। দয়া করে ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।',
                  'Could not load books and patterns for this class offline right now. Check connection and try again.'
                ));
                return;
              }
              const count = res.loaded?.books?.length || 0;
              if (view !== 'checklist' && !(store.data?.checklist || []).length) {
                if (confirm(bi(
                  `শ্রেণি ${num(identity.grade)}-এর ${num(count)}টি বই ও প্রশ্নের ধরন অফলাইনে চালু হয়েছে!\n\nএখন কি চেকলিস্ট খুলে অধ্যায় ও প্রশ্নের ধরন যুক্ত করবেন?`,
                  `Activated ${count} offline books & patterns for Class ${identity.grade}!\n\nOpen Checklist now to load chapters and patterns?`
                ))) {
                  onView('checklist');
                  return;
                }
              } else {
                alert(bi(
                  `শ্রেণি ${num(identity.grade)}-এর ${num(count)}টি বই ও প্রশ্নের ধরন অফলাইনে চালু হয়েছে!`,
                  `Activated ${count} offline books & patterns for Class ${identity.grade}!`
                ));
              }
              onView(view);
            } else {
              packBtn.textContent = bi('🔎 আপডেট খোঁজা হচ্ছে…', '🔎 Checking updates…');
              const upd = await CurriculumDB.checkAndApplyRemoteCurriculumUpdates({ ...packCtx, apply: true });
              paintPackActionButton(packBtn, CurriculumDB.getClassPackStatus(packCtx));
              if (!upd.ok) {
                alert(upd.reason === 'offline'
                  ? bi('আপনি অফলাইনে আছেন। আপডেট খুঁজতে ইন্টারনেট চালু করুন—বর্তমান অফলাইন প্যাক নিরাপদ আছে।', 'You are offline. Connect to internet to check updates — your offline pack stays intact.')
                  : bi('সার্ভার থেকে সিলেবাস আপডেট তালিকা পাওয়া যায়নি। কিছুক্ষণ পর চেষ্টা করুন।', 'Could not reach curriculum updates server right now. Try again shortly.'));
              } else if (upd.applied) {
                alert(bi(
                  `নতুন সিলেবাস আপডেট (${num(upd.remoteYear)} · ${upd.remoteVersion}) সফলভাবে যুক্ত হয়েছে!`,
                  `Curriculum updated cleanly (${upd.remoteYear} · ${upd.remoteVersion})!`
                ));
                onView(view);
              } else {
                alert(bi(
                  `আপনি ইতিমধ্যেই সর্বশেষ সিলেবাস (${num(upd.localYear)} · ${upd.localVersion}) ব্যবহার করছেন।`,
                  `Already running the latest curriculum (${upd.localYear} · ${upd.localVersion}).`
                ));
              }
            }
          } finally {
            packBtn.disabled = false;
            paintPackActionButton(packBtn, CurriculumDB.getClassPackStatus(packCtx));
          }
        };
        return packBtn;
      })()));

  const banners = h('div', { id: 'banners' });
  const tabs = h('nav', { class: 'tabs', 'aria-label': 'Workspace sections' }, VIEWS.map(v =>
    h('button', { type: 'button', class: v === view ? 'tab on' : 'tab', 'data-view': v, 'aria-current': v === view ? 'page' : null, onclick: () => onView(v), text: t('tab.' + v) })));
  const main = h('main', { class: 'main', id: 'panel' },
    h('h2', { text: t('tab.' + view) }),
    h('section', { class: 'card', id: `panel-${view}` }, safePanel(view, store, identity)));
  root.append(header, banners, tabs, main);
  if (store.record) root.append(diagnostics(store, identity.id, () => onView(view)));
  mountWorkspaceCloudBadge(cloudSlot);
  paintStatus(store);
  scheduleAutoTour(`ws-${view}`, 520);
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
    const u = new URL('./index.html', location.href);
    const av = s.avatarId && s.gender ? `assets/avatars/${s.avatarId}.webp` : '';
    [['student', s.id], ['name', s.name], ['grade', s.grade || '1'], ['curriculum', s.curriculum || 'madrasa'], ['group', s.group || ''], ['school', s.school || 'বিদ্যালয়ের তথ্য যোগ করুন'], ['teacher', s.teacherName || profile.name || 'শিক্ষক'], ['avatar', av], ['back', here]].forEach(([k, v]) => u.searchParams.set(k, v));
    return u.href;
  };
  root.append(
    h('header', { class: 'ws-header' },
      h('div', { class: 'topline' }, h('a', { class: 'back', href: '../index.html', text: '← ' + t('picker.home') }),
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
