/* Global boot and runtime crash guard (strict CSP safe, zero external dependencies). */
(() => {
  const MAX_ERRORS = 12;
  const errors = [];
  let bannerShown = false;

  const isEn = () => {
    try { return localStorage.getItem('spt-language-v1') === 'en'; } catch { return false; }
  };

  const isIgnorableMessage = msg => {
    const s = String(msg || '').toLowerCase();
    if (!s) return true;
    if (s.includes('gstatic.com') || s.includes('googleapis.com') || s.includes('firebase')) return true;
    if (s.includes('failed to fetch') && !s.includes('module')) return true;
    return s.includes('resizeobserver loop') ||
      s === 'script error.' ||
      s.includes('networkerror') ||
      s.includes('load failed') ||
      s.includes('cancelled') ||
      s.includes('aborterror');
  };

  const safeParseJson = raw => {
    try { return JSON.parse(raw); } catch { return { _corruptRaw: String(raw || '') }; }
  };

  const buildEmergencyBackup = () => {
    const workspaces = {};
    const workspacesNext = {};
    const extraKeys = {};
    let dashboard = { version: 5, profile: { name: 'Emergency Export' }, students: [], batches: [], trash: [] };
    let routines = null;
    let routinesNext = null;
    let relationalDB = null;
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k) continue;
        const raw = localStorage.getItem(k);
        if (k === 'spt-dashboard-v5-data') dashboard = safeParseJson(raw);
        else if (k.startsWith('scholastic-ledger.workspace.') && k.endsWith('.v1')) {
          const id = k.slice('scholastic-ledger.workspace.'.length, -'.v1'.length);
          workspaces[id] = safeParseJson(raw);
        } else if (k.startsWith('scholastic-ledger.workspace-next.') && k.endsWith('.v2')) {
          const id = k.slice('scholastic-ledger.workspace-next.'.length, -'.v2'.length);
          workspacesNext[id] = safeParseJson(raw);
        } else if (k === 'scholastic-ledger.teacher-routines.v1') routines = safeParseJson(raw);
        else if (k === 'scholastic-ledger.teacher-routines-next.v2') routinesNext = safeParseJson(raw);
        else if (k === 'scholastic-ledger.relational-db.v1') relationalDB = safeParseJson(raw);
        else extraKeys[k] = raw;
      }
    } catch { /* keep partial state */ }
    return {
      format: 'student-progress-full-backup',
      version: 2,
      emergencyExport: true,
      exportedAt: new Date().toISOString(),
      dashboard,
      workspaces,
      workspacesNext,
      routines,
      routinesNext,
      relationalDB,
      extraKeys,
      capturedErrors: errors.slice(-MAX_ERRORS)
    };
  };

  const exportEmergencyJson = async () => {
    const payload = buildEmergencyBackup();
    const json = JSON.stringify(payload, null, 2);
    const filename = `student-progress-emergency-${new Date().toISOString().slice(0, 10)}.json`;
    if (typeof globalThis.SPTNativeExport === 'function') {
      try { return await globalThis.SPTNativeExport({ filename, content: json, mimeType: 'application/json' }); } catch { /* fallback below */ }
    }
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1200);
    return { ok: true, filename };
  };

  const resetAppCacheAndReload = async () => {
    try {
      if ('caches' in globalThis) {
        const names = await caches.keys();
        await Promise.all(names.filter(n => n.startsWith('student-progress-offline-')).map(n => caches.delete(n)));
      }
      if (navigator.serviceWorker?.getRegistrations) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map(r => r.unregister().catch(() => {})));
      }
    } catch { /* ignore cache clear error */ }
    location.reload();
  };

  const showRecovery = reason => {
    if (bannerShown || !document.body) return;
    bannerShown = true;
    const en = isEn();
    const bar = document.createElement('aside');
    bar.id = 'sptCrashGuardBanner';
    bar.setAttribute('role', 'alert');
    bar.style.cssText = 'position:fixed;inset:auto 12px 12px 12px;z-index:99999;background:#2b1111;color:#fff7f5;border:1px solid #f09b92;border-radius:14px;padding:14px 16px;box-shadow:0 18px 48px rgba(0,0,0,.35);font-family:system-ui,sans-serif;max-width:680px;margin:0 auto;';

    const title = document.createElement('strong');
    title.style.cssText = 'display:block;font-size:15px;margin-bottom:4px;';
    title.textContent = en
      ? 'Offline Recovery Mode — An unexpected script or storage error occurred'
      : 'নিরাপদ পুনরুদ্ধার মোড — অ্যাপে একটি অপ্রত্যাশিত ত্রুটি দেখা দিয়েছে';

    const desc = document.createElement('p');
    desc.style.cssText = 'margin:0 0 10px;font-size:13px;opacity:.92;line-height:1.45;';
    desc.textContent = en
      ? `Your student records stay safe on this device. You can download an emergency JSON backup or reset cached app files without erasing data. (${String(reason || 'boot').slice(0, 120)})`
      : `আপনার শিক্ষার্থী ও ব্যাচের সব তথ্য ডিভাইসে সুরক্ষিত আছে। ডেটা না হারিয়েই জরুরি ব্যাকআপ ডাউনলোড বা অ্যাপ ক্যাশ রিসেট করতে পারবেন। (${String(reason || 'boot').slice(0, 120)})`;

    const row = document.createElement('div');
    row.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;align-items:center;';

    const mkBtn = (label, bg, fg, handler) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = label;
      btn.style.cssText = `border:0;border-radius:9px;padding:8px 12px;font-weight:700;font-size:12.5px;cursor:pointer;background:${bg};color:${fg};`;
      btn.addEventListener('click', handler);
      return btn;
    };

    row.append(
      mkBtn(en ? '⬇ Emergency JSON Backup' : '⬇ জরুরি JSON ব্যাকআপ', '#0f5b5a', '#ffffff', () => { exportEmergencyJson(); }),
      mkBtn(en ? '↻ Clear App Cache & Reload' : '↻ ক্যাশ রিসেট ও রিলোড', '#fff3cd', '#3d2c00', () => { resetAppCacheAndReload(); }),
      mkBtn(en ? 'Dismiss' : 'বন্ধ করুন', 'rgba(255,255,255,.14)', '#ffffff', () => { bar.remove(); bannerShown = false; })
    );

    bar.append(title, desc, row);
    document.body.append(bar);
  };

  const recordError = (kind, reason) => {
    const msg = String(reason?.message || reason || '').trim();
    if (!msg || isIgnorableMessage(msg)) return;
    errors.push({ kind, msg: msg.slice(0, 220), at: Date.now() });
    if (errors.length > MAX_ERRORS) errors.shift();
    if (/quota|out of memory|chunk|module|syntaxerror|referenceerror|typeerror/i.test(msg)) {
      const appMain = document.getElementById('appMain');
      const root = document.getElementById('root');
      const mounted = (appMain && !appMain.classList.contains('hidden')) || (root && root.children.length > 0) || document.querySelector('.wrap');
      if (!mounted) showRecovery(msg);
    }
  };

  globalThis.addEventListener('error', event => {
    recordError('error', event?.error || event?.message);
  });

  globalThis.addEventListener('unhandledrejection', event => {
    recordError('rejection', event?.reason);
  });

  document.addEventListener('DOMContentLoaded', () => {
    setTimeout(() => {
      if (errors.length === 0) return;
      const appMain = document.getElementById('appMain');
      const root = document.getElementById('root');
      const startup = document.getElementById('startup');
      const stalledDash = appMain && appMain.classList.contains('hidden') && startup && !startup.classList.contains('leaving');
      const stalledWs = root && root.children.length === 0;
      if (stalledDash || stalledWs) {
        showRecovery(errors[errors.length - 1]?.msg || 'startup-stalled');
      }
    }, 4500);
  });

  globalThis.__sptCrashGuard = {
    getErrors: () => errors.slice(),
    buildEmergencyBackup,
    exportEmergencyJson,
    resetAppCacheAndReload,
    showRecovery
  };
})();
