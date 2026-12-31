/**
 * Unified App Settings & Layout Preferences
 * Stores Workspace Toolbar ('A' default | 'B' | 'C') and Footer ('1' default | '2' | '3')
 * variants in localStorage and renders an accessible Settings dialog from either Dashboard or Workspace.
 */
import { getFontScale, getMotionPreference, getPalette, getThemeMode, resolveMotionMode, setFontScale, setMotionPreference, setPalette, setThemeMode } from './theme-controller.js';
import { bindQuickRemarksEvents, renderQuickRemarksSectionHtml } from './quick-remarks.js';
import { bindGradingSettingsEvents, loadGradingConfig, renderGradingSettingsSection } from './grading-config.js';
import { bindTeacherPrefsSettingsEvents, COMMON_SUBJECT_CATALOG, loadTeacherPrefs, renderTeacherPrefsSettingsSection } from './teacher-prefs.js';

export const SETTINGS_KEYS = {
  toolbarVariant: 'spt-ws-toolbar-variant-v1',
  footerVariant: 'spt-ws-footer-variant-v1'
};

export const VALID_TOOLBAR_VARIANTS = ['A', 'B', 'C'];
export const VALID_FOOTER_VARIANTS = ['1', '2', '3'];

export function getToolbarVariant() {
  try {
    const v = localStorage.getItem(SETTINGS_KEYS.toolbarVariant);
    return VALID_TOOLBAR_VARIANTS.includes(v) ? v : 'A';
  } catch {
    return 'A';
  }
}

export function setToolbarVariant(next) {
  const val = VALID_TOOLBAR_VARIANTS.includes(next) ? next : 'A';
  try { localStorage.setItem(SETTINGS_KEYS.toolbarVariant, val); } catch { /* ignore */ }
  globalThis.dispatchEvent?.(new CustomEvent('spt-preferences-changed', {
    detail: { toolbarVariant: val, footerVariant: getFooterVariant() }
  }));
  return val;
}

export function getFooterVariant() {
  try {
    const v = localStorage.getItem(SETTINGS_KEYS.footerVariant);
    return VALID_FOOTER_VARIANTS.includes(v) ? v : '1';
  } catch {
    return '1';
  }
}

export function setFooterVariant(next) {
  const val = VALID_FOOTER_VARIANTS.includes(next) ? next : '1';
  try { localStorage.setItem(SETTINGS_KEYS.footerVariant, val); } catch { /* ignore */ }
  globalThis.dispatchEvent?.(new CustomEvent('spt-preferences-changed', {
    detail: { toolbarVariant: getToolbarVariant(), footerVariant: val }
  }));
  return val;
}

export function getWorkspaceLayoutPrefs() {
  return {
    toolbarVariant: getToolbarVariant(),
    footerVariant: getFooterVariant()
  };
}

export function resetWorkspaceLayoutPrefs() {
  setToolbarVariant('A');
  setFooterVariant('1');
  return getWorkspaceLayoutPrefs();
}

function getOrCreateModalElements() {
  const existingModal = document.getElementById('appModal');
  const existingBody = document.getElementById('modalBody');
  if (existingModal && existingBody) {
    return { modal: existingModal, body: existingBody, owned: false };
  }
  let dialog = document.getElementById('sptSharedSettingsDialog');
  if (!dialog) {
    dialog = document.createElement('dialog');
    dialog.id = 'sptSharedSettingsDialog';
    dialog.className = 'spt-shared-dialog';
    dialog.innerHTML = '<div id="sptSharedSettingsBody"></div>';
    document.body.appendChild(dialog);
  }
  return { modal: dialog, body: dialog.querySelector('#sptSharedSettingsBody'), owned: true };
}

export function openAppSettingsModal({ lang, onChanged, onLanguageChange } = {}) {
  const { modal, body } = getOrCreateModalElements();
  if (!modal || !body) return;

  const getLang = () => lang || (localStorage.getItem('spt-language-v1') === 'en' ? 'en' : 'bn');
  const esc = v => String(v ?? '').replace(/[&<>'"]/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
  }[c]));

  const renderModal = () => {
    const en = getLang() === 'en';
    const tb = getToolbarVariant();
    const ft = getFooterVariant();
    const pal = getPalette();
    const mode = getThemeMode();
    const fontScale = getFontScale();
    const motionPref = getMotionPreference();
    const motionResolved = resolveMotionMode(motionPref);
    const tPrefs = loadTeacherPrefs();
    const gCfg = loadGradingConfig();

    const tbChoices = [
      ['A', en ? 'Option A · Focus Bar ★' : 'অপশন A · ফোকাস বার ★', en ? 'Clean month stepper, week tabs, and Actions menu (Default)' : 'সহজ মাস পরিবর্তন, সপ্তাহ ট্যাব এবং অপশন মেনু (ডিফল্ট)'],
      ['B', en ? 'Option B · Minimal Bar' : 'অপশন B · মিনিমাল বার', en ? 'Ultra-compact 1-row bar ideal for small phone screens' : 'ছোট মোবাইল স্ক্রিনের জন্য ১-সারির কম্প্যাক্ট বার'],
      ['C', en ? 'Option C · Expandable' : 'অপশন C · এক্সপ্যান্ডেবল', en ? '2 visible rows with an inline expand drawer for Routine & Print' : 'এক ক্লিকে রুটিন ও প্রিন্ট ড্রয়ার খোলার ব্যবস্থা']
    ];

    const ftChoices = [
      ['1', en ? 'Variant 1 · Smart Chips ★' : 'ভ্যারিয়েন্ট ১ · স্মার্ট চিপ ★', en ? 'Subject status pills that expand a focused note drawer on tap (Default)' : 'প্রতি বিষয়ের স্মার্ট চিপ — ট্যাপ করলেই নোট ও সতর্কতা ড্রয়ার (ডিফল্ট)'],
      ['2', en ? 'Variant 2 · Quick-Tag Bar' : 'ভ্যারিয়েন্ট ২ · কুইক-ট্যাগ বার', en ? 'One-tap subject dropdown + inline positive/negative feedback tags' : 'সরাসরি ভালো/নজর প্রয়োজন ট্যাগ চিপ ও মন্তব্য বক্স'],
      ['3', en ? 'Variant 3 · All Open Cards' : 'ভ্যারিয়েন্ট ৩ · সব কার্ড খোলা', en ? 'Every subject comment box and bell icon visible at once' : 'একসাথে প্রতিটি বিষয়ের মন্তব্য ও অভিভাবক আইকন খোলা থাকে']
    ];

    const cardChoiceHtml = (attr, currentVal, items) => items.map(([val, title, desc]) => `
      <button type="button" class="spt-pref-card ${currentVal === val ? 'active' : ''}" data-${attr}="${esc(val)}">
        <div>
          <strong>${esc(title)}</strong>
          <small>${esc(desc)}</small>
        </div>
        <span class="spt-pref-check">${currentVal === val ? '✓' : ''}</span>
      </button>
    `).join('');

    body.innerHTML = `<section class="spt-settings-modal modal-card wide">
      <header class="spt-modal-head">
        <div>
          <p class="spt-kicker">${en ? 'Preferences & Optimization' : 'সেটিংস ও অপ্টিমাইজেশন'}</p>
          <h2>${en ? 'Workspace Layout & Display' : 'কর্মক্ষেত্রের লেআউট ও ডিসপ্লে সেটিংস'}</h2>
        </div>
        <button class="spt-close-btn close-button" type="button" data-close aria-label="${en ? 'Close' : 'বন্ধ করুন'}">×</button>
      </header>

      <div class="spt-settings-body">
        <div class="spt-setting-group">
          <div class="spt-setting-head">
            <strong>${en ? 'Weekly Report Toolbar Layout' : 'সাপ্তাহিক রিপোর্ট টুলবার ধরন'}</strong>
            <span>${en ? 'Default: Option A' : 'ডিফল্ট: অপশন A'}</span>
          </div>
          <div class="spt-pref-grid">${cardChoiceHtml('pref-toolbar', tb, tbChoices)}</div>
        </div>

        <div class="spt-setting-group">
          <div class="spt-setting-head">
            <strong>${en ? 'Day-Card Footer & Notes Style' : 'প্রতিদিনের নোট ও ফুটার ধরন'}</strong>
            <span>${en ? 'Default: Variant 1' : 'ডিফল্ট: ভ্যারিয়েন্ট ১'}</span>
          </div>
          <div class="spt-pref-grid">${cardChoiceHtml('pref-footer', ft, ftChoices)}</div>
        </div>

        <div class="spt-setting-split">
          <div class="spt-setting-group">
            <div class="spt-setting-head"><strong>${en ? 'Color Palette' : 'রঙের প্যালেট'}</strong></div>
            <div class="spt-seg-row">
              <button type="button" class="spt-seg-btn ${pal === 'warm-teal' ? 'active' : ''}" data-pref-palette="warm-teal">${en ? 'Warm Teal' : 'ওয়ার্ম টিল'}</button>
              <button type="button" class="spt-seg-btn ${pal === 'cool-indigo' ? 'active' : ''}" data-pref-palette="cool-indigo">${en ? 'Soft Indigo' : 'সফট ইন্ডিগো'}</button>
            </div>
          </div>
          <div class="spt-setting-group">
            <div class="spt-setting-head"><strong>${en ? 'Brightness Mode' : 'থিম মোড'}</strong></div>
            <div class="spt-seg-row">
              <button type="button" class="spt-seg-btn ${mode === 'auto' ? 'active' : ''}" data-pref-theme="auto">${en ? '◐ Auto' : '◐ অটো'}</button>
              <button type="button" class="spt-seg-btn ${mode === 'light' ? 'active' : ''}" data-pref-theme="light">${en ? '☀ Light' : '☀ লাইট'}</button>
              <button type="button" class="spt-seg-btn ${mode === 'dark' ? 'active' : ''}" data-pref-theme="dark">${en ? '☾ Dark' : '☾ ডার্ক'}</button>
            </div>
          </div>
        </div>

        <div class="spt-setting-group">
          <div class="spt-setting-head">
            <strong>${en ? 'Reading Font Size' : 'পড়ার ফন্টের আকার'}</strong>
            <span>${en ? 'Default: Normal (16px)' : 'ডিফল্ট: স্বাভাবিক (১৬px)'}</span>
          </div>
          <div class="spt-seg-row">
            <button type="button" class="spt-seg-btn ${fontScale === 'sm' ? 'active' : ''}" data-pref-font="sm">${en ? 'A- Compact' : 'A- ছোট'}</button>
            <button type="button" class="spt-seg-btn ${fontScale === 'md' ? 'active' : ''}" data-pref-font="md">${en ? 'A Normal ★' : 'A স্বাভাবিক ★'}</button>
            <button type="button" class="spt-seg-btn ${fontScale === 'lg' ? 'active' : ''}" data-pref-font="lg">${en ? 'A+ Large' : 'A+ বড়'}</button>
          </div>
        </div>

        <div class="spt-setting-group">
          <div class="spt-setting-head">
            <strong>${en ? 'Speed & UI Motion' : 'স্পিড ও ইউআই মোশন'}</strong>
            <span>${en
              ? (motionPref === 'auto' ? `Smart Auto (${motionResolved === 'lite' ? 'Lite active' : 'Rich active'})` : `Active: ${motionResolved === 'lite' ? 'Lite Zero-Lag' : 'Rich Motion'}`)
              : `বর্তমানে: ${motionResolved === 'lite' ? 'লাইট জিরো-ল্যাগ' : 'রিচ মোশন'}`}</span>
          </div>
          <div class="spt-seg-row">
            <button type="button" class="spt-seg-btn ${motionPref === 'auto' ? 'active' : ''}" data-pref-motion="auto">${en ? '⚡ Smart Auto ★' : '⚡ স্মার্ট অটো ★'}</button>
            <button type="button" class="spt-seg-btn ${motionPref === 'rich' ? 'active' : ''}" data-pref-motion="rich">${en ? '✨ Rich Motion' : '✨ রিচ মোশন'}</button>
            <button type="button" class="spt-seg-btn ${motionPref === 'lite' ? 'active' : ''}" data-pref-motion="lite">${en ? '🚀 Lite Zero-Lag' : '🚀 লাইট জিরো-ল্যাগ'}</button>
          </div>
        </div>

        ${typeof onLanguageChange === 'function' ? `
        <div class="spt-setting-group">
          <div class="spt-setting-head"><strong>${en ? 'App Language' : 'ভাষা নির্বাচন'}</strong></div>
          <div class="spt-seg-row">
            <button type="button" class="spt-seg-btn ${!en ? 'active' : ''}" data-pref-lang="bn">বাংলা</button>
            <button type="button" class="spt-seg-btn ${en ? 'active' : ''}" data-pref-lang="en">English</button>
          </div>
        </div>` : ''}

        ${renderTeacherPrefsSettingsSection(tPrefs, COMMON_SUBJECT_CATALOG, null, en)}

        ${renderGradingSettingsSection(gCfg, en)}

        ${renderQuickRemarksSectionHtml(en ? 'en' : 'bn')}

        <p class="spt-setting-note">
          ${en
            ? 'All Toolbar and Footer layouts read and save the exact same student records, dates, and Guardian alerts—switching layouts never affects shared data.'
            : 'সবগুলো টুলবার ও ফুটার স্টাইল একই শিক্ষার্থী ডেটা, তারিখ ও অভিভাবক সতর্কতা ব্যবহার করে—লেআউট বদলালেও শেয়ার করা কোনো তথ্য নষ্ট হবে না।'}
        </p>
      </div>

      <footer class="spt-modal-foot">
        <button type="button" class="spt-btn-ghost" data-pref-reset>${en ? 'Reset Defaults (A + 1)' : 'ডিফল্ট ফিরিয়ে আনুন (A + ১)'}</button>
        <button type="button" class="spt-btn-primary btn teal" data-close>${en ? 'Done' : 'সম্পন্ন'}</button>
      </footer>
    </section>`;
    bindQuickRemarksEvents(body.querySelector('[data-remarks-manager]'), {
      onChanged: () => {
        renderModal();
        onChanged?.(getWorkspaceLayoutPrefs());
      }
    });
    bindTeacherPrefsSettingsEvents(body, {
      renderModal,
      onChanged: () => onChanged?.(getWorkspaceLayoutPrefs())
    });
    bindGradingSettingsEvents(body, {
      en,
      renderModal,
      onChanged: () => onChanged?.(getWorkspaceLayoutPrefs())
    });
  };

  renderModal();
  if (!modal.open) modal.showModal();

  body.onclick = e => {
    const close = e.target.closest('[data-close]');
    if (close) {
      modal.close();
      body.innerHTML = '';
      body.onclick = null;
      return;
    }
    const tbBtn = e.target.closest('[data-pref-toolbar]');
    if (tbBtn) {
      setToolbarVariant(tbBtn.dataset.prefToolbar);
      renderModal();
      onChanged?.(getWorkspaceLayoutPrefs());
      return;
    }
    const ftBtn = e.target.closest('[data-pref-footer]');
    if (ftBtn) {
      setFooterVariant(ftBtn.dataset.prefFooter);
      renderModal();
      onChanged?.(getWorkspaceLayoutPrefs());
      return;
    }
    const palBtn = e.target.closest('[data-pref-palette]');
    if (palBtn) {
      setPalette(palBtn.dataset.prefPalette);
      renderModal();
      onChanged?.(getWorkspaceLayoutPrefs());
      return;
    }
    const themeBtn = e.target.closest('[data-pref-theme]');
    if (themeBtn) {
      setThemeMode(themeBtn.dataset.prefTheme);
      renderModal();
      onChanged?.(getWorkspaceLayoutPrefs());
      return;
    }
    const fontBtn = e.target.closest('[data-pref-font]');
    if (fontBtn) {
      setFontScale(fontBtn.dataset.prefFont);
      renderModal();
      onChanged?.(getWorkspaceLayoutPrefs());
      return;
    }
    const motBtn = e.target.closest('[data-pref-motion]');
    if (motBtn) {
      setMotionPreference(motBtn.dataset.prefMotion);
      renderModal();
      onChanged?.(getWorkspaceLayoutPrefs());
      return;
    }
    const langBtn = e.target.closest('[data-pref-lang]');
    if (langBtn && typeof onLanguageChange === 'function') {
      lang = langBtn.dataset.prefLang === 'en' ? 'en' : 'bn';
      onLanguageChange(lang);
      renderModal();
      return;
    }
    if (e.target.closest('[data-pref-reset]')) {
      resetWorkspaceLayoutPrefs();
      setFontScale('md');
      setMotionPreference('auto');
      renderModal();
      onChanged?.(getWorkspaceLayoutPrefs());
    }
  };
}

