/**
 * Customizable 1-Tap Quick-Remark Chips Store & Manager
 * Shared across Dashboard Settings, Student Weekly Reports, Batch Class Sheets,
 * JSON Backups, and Cloud Sync.
 */
import { safeLocalStorageSet } from './platform-adapter.js';

export const CUSTOM_REMARKS_KEY = 'spt-custom-remarks-v1';

export const DEFAULT_QUICK_REMARKS = Object.freeze([
  { id: 'pos-good', tone: 'pos', bn: 'পড়া ভালো করেছে', en: 'Did well today' },
  { id: 'pos-excellent', tone: 'pos', bn: 'অসাধারণ অগ্রগতি', en: 'Excellent progress' },
  { id: 'pos-attentive', tone: 'pos', bn: 'ক্লাসে খুবই মনোযোগী', en: 'Very attentive in class' },
  { id: 'pos-hw', tone: 'pos', bn: 'নিয়মিত হোমওয়ার্ক করছে', en: 'Consistent with homework' },
  { id: 'neg-revision', tone: 'neg', bn: 'বাসায় পুনরালোচনা প্রয়োজন', en: 'Needs revision at home' },
  { id: 'neg-hw-care', tone: 'neg', bn: 'হোমওয়ার্কে আরও যত্ন প্রয়োজন', en: 'Needs more care with homework' },
  { id: 'neg-writing', tone: 'neg', bn: 'হাতের লেখা / উপস্থাপনা অনুশীলন দরকার', en: 'Practice neatness / handwriting' }
]);

const DEFAULT_ID_SET = new Set(DEFAULT_QUICK_REMARKS.map(x => x.id));
const esc = v => String(v ?? '').replace(/[&<>'"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[c]));

export function normalizeRemarksState(raw) {
  const hiddenSet = new Set();
  if (Array.isArray(raw?.hiddenDefaults)) {
    raw.hiddenDefaults.forEach(id => {
      const s = String(id || '').trim();
      if (DEFAULT_ID_SET.has(s)) hiddenSet.add(s);
    });
  }
  const seenText = new Set();
  const custom = [];
  if (Array.isArray(raw?.custom)) {
    for (const item of raw.custom) {
      if (!item || typeof item !== 'object') continue;
      const text = String(item.text || item.bn || item.en || '').replace(/\s+/g, ' ').trim().slice(0, 120);
      if (!text) continue;
      const fold = text.toLowerCase();
      if (seenText.has(fold)) continue;
      seenText.add(fold);
      const rawId = String(item.id || '').trim();
      const id = /^[A-Za-z0-9_-]{3,60}$/.test(rawId) && !DEFAULT_ID_SET.has(rawId)
        ? rawId
        : `cr-${custom.length + 1}-${Math.abs(fold.split('').reduce((a, c) => ((a << 5) - a + c.charCodeAt(0)) | 0, 0)).toString(36)}`;
      custom.push({
        id,
        tone: item.tone === 'neg' ? 'neg' : 'pos',
        text,
        createdAt: Number(item.createdAt) || Date.now()
      });
      if (custom.length >= 30) break;
    }
  }
  return {
    version: 1,
    hiddenDefaults: [...hiddenSet],
    custom,
    updatedAt: Number(raw?.updatedAt) || 0
  };
}

export function loadRemarksState() {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(CUSTOM_REMARKS_KEY) || 'null');
    if (raw && typeof raw === 'object') return normalizeRemarksState(raw);
  } catch { /* fallback to defaults */ }
  return { version: 1, hiddenDefaults: [], custom: [], updatedAt: 0 };
}

export function saveRemarksState(next, { silentSync = false } = {}) {
  const clean = { ...normalizeRemarksState(next), updatedAt: Date.now() };
  safeLocalStorageSet(CUSTOM_REMARKS_KEY, JSON.stringify(clean));
  globalThis.dispatchEvent?.(new CustomEvent('spt-remarks-changed', { detail: clean }));
  if (!silentSync) globalThis.SPTOnline?.queue?.();
  return clean;
}

export function getActiveQuickRemarks(lang = 'bn') {
  const st = loadRemarksState();
  const hidden = new Set(st.hiddenDefaults);
  const en = lang === 'en';
  const list = [];
  for (const d of DEFAULT_QUICK_REMARKS) {
    if (hidden.has(d.id)) continue;
    list.push({
      id: d.id,
      isDefault: true,
      tone: d.tone,
      label: en ? d.en : d.bn,
      altLabel: en ? d.bn : d.en
    });
  }
  for (const c of st.custom) {
    list.push({
      id: c.id,
      isDefault: false,
      tone: c.tone,
      label: c.text,
      altLabel: c.text
    });
  }
  return list;
}

export function addCustomQuickRemark({ text, tone = 'pos' } = {}) {
  const cleanText = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 120);
  if (!cleanText) return { ok: false, reason: 'empty' };
  const st = loadRemarksState();
  const fold = cleanText.toLowerCase();
  const dupCustom = st.custom.some(c => c.text.toLowerCase() === fold);
  if (dupCustom) return { ok: false, reason: 'duplicate' };
  // If user adds text identical to a hidden default, unhide that default cleanly
  const matchedDefault = DEFAULT_QUICK_REMARKS.find(d => d.bn.toLowerCase() === fold || d.en.toLowerCase() === fold);
  if (matchedDefault) {
    if (st.hiddenDefaults.includes(matchedDefault.id)) {
      st.hiddenDefaults = st.hiddenDefaults.filter(id => id !== matchedDefault.id);
      return { ok: true, state: saveRemarksState(st), item: matchedDefault };
    }
    return { ok: false, reason: 'duplicate' };
  }
  if (st.custom.length >= 30) return { ok: false, reason: 'limit' };
  const item = {
    id: `cr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    tone: tone === 'neg' ? 'neg' : 'pos',
    text: cleanText,
    createdAt: Date.now()
  };
  st.custom.push(item);
  return { ok: true, state: saveRemarksState(st), item };
}

export function removeQuickRemark(id) {
  const cleanId = String(id || '').trim();
  if (!cleanId) return loadRemarksState();
  const st = loadRemarksState();
  if (DEFAULT_ID_SET.has(cleanId)) {
    if (!st.hiddenDefaults.includes(cleanId)) st.hiddenDefaults.push(cleanId);
  } else {
    st.custom = st.custom.filter(c => c.id !== cleanId);
  }
  return saveRemarksState(st);
}

export function restoreDefaultQuickRemarks() {
  const st = loadRemarksState();
  return saveRemarksState({ ...st, hiddenDefaults: [] });
}

export function togglePhraseInText(currentText, phrase, altPhrase = '') {
  const cleanPhrase = String(phrase || '').trim();
  if (!cleanPhrase) return String(currentText || '');
  const parts = String(currentText || '').split(/\s*[;·]\s*/).map(s => s.trim()).filter(Boolean);
  const idx = parts.findIndex(p => p === cleanPhrase || (altPhrase && p === altPhrase));
  if (idx >= 0) parts.splice(idx, 1);
  else parts.push(cleanPhrase);
  return parts.join(' · ');
}

export function textContainsPhrase(currentText, phrase, altPhrase = '') {
  const raw = String(currentText || '');
  if (!raw) return false;
  return Boolean((phrase && raw.includes(phrase)) || (altPhrase && raw.includes(altPhrase)));
}

export function renderQuickRemarksSectionHtml(lang = 'bn') {
  const en = lang === 'en';
  const st = loadRemarksState();
  const active = getActiveQuickRemarks(lang);
  return `<div class="spt-setting-group spt-remarks-section" data-remarks-manager>
    <div class="spt-setting-head">
      <strong>${en ? 'Custom Quick-Remark Chips' : '১-ট্যাপ দ্রুত মন্তব্য ট্যাগ'}</strong>
      ${st.hiddenDefaults.length ? `<button type="button" class="spt-inline-link" data-remark-restore>${en ? 'Restore defaults' : 'ডিফল্ট ফিরান'}</button>` : `<span>${active.length} ${en ? 'active' : 'টি সক্রিয়'}</span>`}
    </div>
    <div class="spt-remarks-chip-list">
      ${active.length ? active.map(item => `<span class="spt-remark-pill tone-${item.tone} ${item.isDefault ? 'is-default' : 'is-custom'}"><span>${item.tone === 'pos' ? '👍' : '⚠️'} ${esc(item.label)}</span><button type="button" data-remark-del="${esc(item.id)}" aria-label="${en ? 'Remove' : 'সরান'}">×</button></span>`).join('') : `<small class="spt-remarks-empty">${en ? 'No active chips. Add one below or restore defaults.' : 'সব ট্যাগ লুকানো আছে। নিচে যোগ করুন বা ডিফল্ট ফিরিয়ে আনুন।'}</small>`}
    </div>
    <div class="spt-remark-add-row">
      <input type="text" maxlength="120" data-remark-input placeholder="${en ? 'Add custom tag (e.g. Bring geometry box)' : 'নিজস্ব ট্যাগ লিখুন (যেমন: জ্যামিতি বক্স আনবে)'}">
      <select data-remark-tone aria-label="${en ? 'Tone' : 'ধরন'}">
        <option value="pos">👍 ${en ? 'Good' : 'ভালো'}</option>
        <option value="neg">⚠️ ${en ? 'Focus' : 'নজর'}</option>
      </select>
      <button type="button" class="spt-seg-btn active" data-remark-add>＋ ${en ? 'Add' : 'যোগ'}</button>
    </div>
  </div>`;
}

export function bindQuickRemarksEvents(container, { onChanged } = {}) {
  if (!container) return;
  const triggerAdd = () => {
    const inp = container.querySelector('[data-remark-input]');
    const toneSel = container.querySelector('[data-remark-tone]');
    const res = addCustomQuickRemark({ text: inp?.value || '', tone: toneSel?.value || 'pos' });
    if (res.ok) {
      if (inp) inp.value = '';
      onChanged?.();
    } else if (res.reason === 'duplicate') {
      inp?.setCustomValidity?.('Duplicate');
      setTimeout(() => inp?.setCustomValidity?.(''), 1200);
    }
  };
  container.addEventListener('click', e => {
    const delBtn = e.target.closest('[data-remark-del]');
    if (delBtn) {
      removeQuickRemark(delBtn.dataset.remarkDel);
      onChanged?.();
      return;
    }
    if (e.target.closest('[data-remark-restore]')) {
      restoreDefaultQuickRemarks();
      onChanged?.();
      return;
    }
    if (e.target.closest('[data-remark-add]')) {
      triggerAdd();
    }
  });
  container.addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target.matches('[data-remark-input]')) {
      e.preventDefault();
      triggerAdd();
    }
  });
}

export function openQuickRemarksModal({ lang = 'bn', onChanged } = {}) {
  let dialog = document.getElementById('sptQuickRemarksDialog');
  if (!dialog) {
    dialog = document.createElement('dialog');
    dialog.id = 'sptQuickRemarksDialog';
    dialog.className = 'spt-shared-dialog';
    document.body.appendChild(dialog);
  }
  const en = lang === 'en';
  const draw = () => {
    dialog.innerHTML = `<section class="spt-settings-modal modal-card wide">
      <header class="spt-modal-head">
        <div>
          <p class="spt-kicker">${en ? '1-Tap Feedback Tags' : '১-ট্যাপ দ্রুত মন্তব্য'}</p>
          <h2>${en ? 'Customize Quick-Remark Chips' : 'নিজস্ব দ্রুত মন্তব্য ট্যাগ সাজান'}</h2>
        </div>
        <button type="button" class="spt-close-btn close-button" data-qr-close aria-label="${en ? 'Close' : 'বন্ধ করুন'}">×</button>
      </header>
      <div class="spt-settings-body">${renderQuickRemarksSectionHtml(lang)}</div>
      <footer class="spt-modal-foot">
        <span></span>
        <button type="button" class="spt-btn-primary btn teal" data-qr-close>${en ? 'Done' : 'সম্পন্ন'}</button>
      </footer>
    </section>`;
    const box = dialog.querySelector('[data-remarks-manager]');
    bindQuickRemarksEvents(box, {
      onChanged: () => {
        draw();
        onChanged?.();
      }
    });
    dialog.querySelectorAll('[data-qr-close]').forEach(btn => {
      btn.addEventListener('click', () => {
        dialog.close();
        dialog.innerHTML = '';
      });
    });
  };
  draw();
  if (!dialog.open) dialog.showModal();
  dialog.onclick = e => {
    if (e.target === dialog) {
      dialog.close();
      dialog.innerHTML = '';
    }
  };
}
