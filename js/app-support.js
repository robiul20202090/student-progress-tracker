/**
 * App Support Module:
 * 1. Automatic / Manual Update Check (static apk-meta.json, browser download redirect)
 * 2. Privacy-Safe In-App Bug / Issue Reporter (GitHub Issue + Email + Copy/Share)
 */
import { getCapabilities, saveExportFile } from './platform-adapter.js';
import { getPalette, getThemeMode } from './theme-controller.js';

export const APP_VERSION_INFO = {
  version: '1.0.10',
  versionCode: 110,
  metaUrl: 'https://robiul20202090.github.io/student-progress-tracker/downloads/apk-meta.json',
  downloadPageUrl: 'https://robiul20202090.github.io/student-progress-tracker/?downloadApk=1',
  issuesUrl: 'https://github.com/robiul20202090/student-progress-tracker/issues/new',
  supportEmail: 'robiul20202090@proton.me'
};

const UPDATE_CHECK_AT_KEY = 'spt-last-update-check-at-v1';
const UPDATE_DISMISSED_CODE_KEY = 'spt-dismissed-update-code-v1';
const UPDATE_NOTIFIED_CODE_KEY = 'spt-notified-update-code-v1';
const CHECK_INTERVAL_MS = 12 * 60 * 60 * 1000;

function isTrustedUpdateUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    return u.protocol === 'https:' && (
      u.hostname === 'robiul20202090.github.io' ||
      (u.hostname === 'github.com' && u.pathname.startsWith('/robiul20202090/'))
    );
  } catch {
    return false;
  }
}

function getLang() {
  return localStorage.getItem('spt-language-v1') === 'en' ? 'en' : 'bn';
}

function safeHtml(v) {
  return String(v ?? '').replace(/[&<>'"]/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
  }[c]));
}

export function collectSafeDiagnostics(extra = {}) {
  const caps = getCapabilities();
  let cloudMeta = {};
  try { cloudMeta = JSON.parse(localStorage.getItem('spt-cloud-status-meta-v1') || '{}'); } catch { /* ignore */ }
  return {
    appVersion: APP_VERSION_INFO.version,
    versionCode: APP_VERSION_INFO.versionCode,
    platform: caps.platform,
    isNative: caps.isNativeApp,
    palette: getPalette(),
    themeMode: getThemeMode(),
    language: getLang(),
    screen: extra.screen || (location.pathname.includes('student-workspace-next') ? 'student-workspace-next' : 'dashboard'),
    cloudState: cloudMeta.kind || 'offline',
    cloudError: cloudMeta.errorCode || 'none',
    online: typeof navigator !== 'undefined' ? navigator.onLine : true,
    checkedAt: new Date().toISOString()
  };
}

export function openUpdateAvailableModal(remoteMeta) {
  const en = getLang() === 'en';
  const modal = document.getElementById('appModal');
  const body = document.getElementById('modalBody');
  const targetUrl = isTrustedUpdateUrl(APP_VERSION_INFO.downloadPageUrl)
    ? APP_VERSION_INFO.downloadPageUrl
    : 'https://robiul20202090.github.io/student-progress-tracker/?downloadApk=1';
  const ver = safeHtml(remoteMeta?.version || 'New');
  const size = remoteMeta?.sizeMB ? ` · ${safeHtml(remoteMeta.sizeMB)} MB` : '';
  const sha = remoteMeta?.sha256 ? safeHtml(remoteMeta.sha256) : '';

  if (!modal || !body) {
    if (confirm(en ? `New version v${ver} is available. Open browser to download?` : `নতুন সংস্করণ v${ver} এসেছে। ব্রাউজারে ডাউনলোড পেজ খুলবেন?`)) {
      window.open(targetUrl, '_blank', 'noopener,noreferrer');
    }
    return;
  }

  body.innerHTML = `<section class="modal-card apk-install-modal">
    <header>
      <div><p>${en ? 'App Update Available' : 'অ্যাপ আপডেট এসেছে'}</p><h2>${en ? `Version v${ver}` : `নতুন সংস্করণ v${ver}`}</h2></div>
      <button class="close-button" type="button" data-close>×</button>
    </header>
    <div class="apk-meta-banner">
      <img src="pwa-icon-192-v2.png" alt="">
      <div>
        <strong>${en ? `Installed: v${APP_VERSION_INFO.version} → Latest: v${ver}${size}` : `বর্তমান: v${APP_VERSION_INFO.version} → নতুন: v${ver}${size}`}</strong>
        <small>${en ? 'Updates install smoothly in place without deleting your saved students or batches.' : 'নতুন APK ইনস্টল করলে আপনার সংরক্ষিত শিক্ষার্থী ও ব্যাচ ডেটা সুরক্ষিত থাকবে।'}</small>
      </div>
    </div>
    <div class="apk-download-actions">
      <a class="btn teal" href="${targetUrl}" target="_blank" rel="noopener noreferrer" data-open-update>🌐 ${en ? 'Open Download Page in Browser' : 'ব্রাউজারে ডাউনলোড পেজ খুলুন'}</a>
    </div>
    ${sha ? `<p class="data-note" style="word-break:break-all;font-size:11.5px">SHA-256: ${sha}</p>` : ''}
    <footer style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap">
      <button type="button" class="mini-add" data-skip-ver>${en ? 'Skip this version' : 'পরে মনে করান'}</button>
      <button type="button" class="btn outline" data-close>${en ? 'Close' : 'বন্ধ করুন'}</button>
    </footer>
  </section>`;

  if (!modal.open) modal.showModal();
  body.onclick = e => {
    if (e.target.closest('[data-skip-ver]')) {
      try { localStorage.setItem(UPDATE_DISMISSED_CODE_KEY, String(remoteMeta?.versionCode || '')); } catch { /* ignore */ }
      modal.close();
      body.innerHTML = '';
      return;
    }
    if (e.target.closest('[data-open-update]')) {
      setTimeout(() => { if (modal.open) modal.close(); }, 300);
      return;
    }
    if (e.target.closest('[data-close]')) {
      modal.close();
      body.innerHTML = '';
    }
  };
}

export async function checkForAppUpdate({ manual = false } = {}) {
  const en = getLang() === 'en';
  const toast = (m, kind) => globalThis.SPTDashboard?.toast?.(m, kind);
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    if (manual) toast?.(en ? 'No internet connection. Connect to check for updates.' : 'ইন্টারনেট সংযোগ নেই। আপডেট দেখতে ইন্টারনেট চালু করুন।', 'error');
    return { checked: false, reason: 'offline' };
  }

  if (!manual) {
    const caps = getCapabilities();
    if (!caps.isNativeApp) return { checked: false, reason: 'web-skip' };
    try {
      const last = Number(localStorage.getItem(UPDATE_CHECK_AT_KEY) || 0);
      if (Date.now() - last < CHECK_INTERVAL_MS) return { checked: false, reason: 'throttled' };
    } catch { /* ignore */ }
  }

  try {
    localStorage.setItem(UPDATE_CHECK_AT_KEY, String(Date.now()));
  } catch { /* ignore */ }

  try {
    const res = await fetch(`${APP_VERSION_INFO.metaUrl}?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const remote = await res.json();
    const remoteCode = Number(remote?.versionCode || 0);
    if (remoteCode > APP_VERSION_INFO.versionCode) {
      const dismissed = Number(localStorage.getItem(UPDATE_DISMISSED_CODE_KEY) || 0);
      const notified = Number(localStorage.getItem(UPDATE_NOTIFIED_CODE_KEY) || 0);
      if (!manual && notified !== remoteCode && typeof globalThis.SPTNativeNotify === 'function') {
        try { localStorage.setItem(UPDATE_NOTIFIED_CODE_KEY, String(remoteCode)); } catch { /* ignore */ }
        globalThis.SPTNativeNotify({
          channel: 'app_updates',
          id: 20000 + remoteCode,
          title: en ? `New app update: v${remote.version}` : `নতুন অ্যাপ আপডেট এসেছে (v${remote.version})`,
          body: en ? 'Tap to download the latest APK safely without losing data.' : 'ট্যাপ করে সর্বশেষ সংস্করণ ডাউনলোড করুন (আপনার ডেটা সুরক্ষিত থাকবে)।',
          action: 'update'
        });
      }
      if (manual || dismissed !== remoteCode) {
        openUpdateAvailableModal(remote);
      }
      return { checked: true, updateAvailable: true, remote };
    }
    if (manual) {
      toast?.(en ? `You are on the latest version (v${APP_VERSION_INFO.version}).` : `আপনি সর্বশেষ সংস্করণ (v${APP_VERSION_INFO.version}) ব্যবহার করছেন।`);
    }
    return { checked: true, updateAvailable: false, remote };
  } catch (err) {
    if (manual) {
      toast?.(en ? 'Could not check updates right now. Please try again later.' : 'এই মুহূর্তে আপডেট যাচাই করা যায়নি।', 'error');
    }
    return { checked: false, reason: String(err?.message || err) };
  }
}

export function openBugReportModal(extraContext = {}) {
  const en = getLang() === 'en';
  const modal = document.getElementById('appModal');
  const body = document.getElementById('modalBody');
  if (!modal || !body) return;
  const diag = collectSafeDiagnostics(extraContext);
  const diagBlock = [
    `Version: v${diag.appVersion} (${diag.versionCode})`,
    `Platform: ${diag.platform}`,
    `Palette/Theme: ${diag.palette} / ${diag.themeMode}`,
    `Language: ${diag.language}`,
    `Screen: ${diag.screen}`,
    `Cloud: ${diag.cloudState}${diag.cloudError && diag.cloudError !== 'none' ? ` (${diag.cloudError})` : ''}`
  ].join('\n');

  body.innerHTML = `<section class="modal-card wide">
    <header>
      <div><p>${en ? 'Feedback & Bug Report' : 'মতামত ও সমস্যা প্রতিবেদন'}</p><h2>${en ? 'Report an issue cleanly' : 'কোনো সমস্যা বা পরামর্শ জানান'}</h2></div>
      <button class="close-button" type="button" data-close>×</button>
    </header>
    <form id="bugReportForm">
      <label>${en ? 'Category' : 'বিষয়'}
        <select id="bugCat">
          <option value="UI / Layout">${en ? 'UI / Layout issue' : 'ডিজাইন / লেআউট সমস্যা'}</option>
          <option value="Student Workspace">${en ? 'Student Workspace' : 'শিক্ষার্থী কর্মক্ষেত্র'}</option>
          <option value="Batch Panel">${en ? 'Batch Panel' : 'ব্যাচ প্যানেল'}</option>
          <option value="Cloud Sync & Guardian">${en ? 'Cloud Sync / Guardian' : 'ক্লাউড সিঙ্ক / অভিভাবক রুম'}</option>
          <option value="Suggestion">${en ? 'Feature Suggestion' : 'নতুন ফিচারের পরামর্শ'}</option>
        </select>
      </label>
      <label>${en ? 'What happened? (or what would make it better?)' : 'কী সমস্যা হয়েছে বা কী উন্নতি চান?'}
        <textarea id="bugDetails" rows="4" required placeholder="${en ? 'Describe the steps or screen clearly...' : 'কোন স্ক্রিনে গিয়ে কী সমস্যা হয়েছে তা সংক্ষেপে লিখুন...'}"></textarea>
      </label>
      <div class="data-note" style="font-size:12px">
        <strong>${en ? 'Privacy-safe technical info attached (no student/batch names):' : 'শুধু কারিগরি তথ্য যুক্ত হবে (কোনো শিক্ষার্থীর নাম বা ব্যক্তিগত তথ্য নয়):'}</strong>
        <pre style="margin:6px 0 0;white-space:pre-wrap;font-size:11px;opacity:.9">${safeHtml(diagBlock)}</pre>
      </div>
      <footer style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end">
        <button type="button" class="btn outline" data-bug-copy>📋 ${en ? 'Copy / Share' : 'কপি / শেয়ার'}</button>
        <button type="button" class="btn outline" data-bug-email>✉️ ${en ? 'Email' : 'ইমেইল'}</button>
        <button type="submit" class="btn teal">🐞 ${en ? 'Open GitHub Issue' : 'GitHub-এ জানান'}</button>
      </footer>
    </form>
  </section>`;

  const buildPayload = () => {
    const cat = body.querySelector('#bugCat')?.value || 'Issue';
    const desc = body.querySelector('#bugDetails')?.value.trim() || '';
    const title = `[${cat}] ${(desc.split('\n')[0] || 'User Report').slice(0, 72)}`;
    const fullBody = `### Description\n${desc || '(No details provided)'}\n\n### Technical Diagnostics\n\`\`\`\n${diagBlock}\n\`\`\``;
    return { title, fullBody };
  };

  if (!modal.open) modal.showModal();
  body.onclick = async e => {
    if (e.target.closest('[data-close]')) { modal.close(); body.innerHTML = ''; return; }
    if (e.target.closest('[data-bug-email]')) {
      const { title, fullBody } = buildPayload();
      location.href = `mailto:${APP_VERSION_INFO.supportEmail}?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(fullBody)}`;
      return;
    }
    if (e.target.closest('[data-bug-copy]')) {
      const { title, fullBody } = buildPayload();
      const text = `${title}\n\n${fullBody}`;
      try {
        if (getCapabilities().isNativeApp && globalThis.Capacitor?.Plugins?.Share?.share) {
          await globalThis.Capacitor.Plugins.Share.share({ title, text });
        } else if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(text);
          globalThis.SPTDashboard?.toast?.(en ? 'Report copied to clipboard.' : 'প্রতিবেদন কপি করা হয়েছে — এখন WhatsApp বা মেসেজে পাঠাতে পারেন।');
        } else {
          await saveExportFile('spt-bug-report.txt', text, 'text/plain;charset=utf-8');
        }
      } catch { /* ignore user cancel */ }
    }
  };
  body.querySelector('#bugReportForm')?.addEventListener('submit', e => {
    e.preventDefault();
    const { title, fullBody } = buildPayload();
    const url = `${APP_VERSION_INFO.issuesUrl}?title=${encodeURIComponent(title)}&body=${encodeURIComponent(fullBody)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
    modal.close();
  });
}

globalThis.SPTAppSupport = {
  APP_VERSION_INFO,
  collectSafeDiagnostics,
  checkForAppUpdate,
  openUpdateAvailableModal,
  openBugReportModal
};

