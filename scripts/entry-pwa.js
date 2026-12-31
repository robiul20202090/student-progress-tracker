/* Offline-first entry and PWA controller for the isolated correction build. */
(() => {
  const MODE_KEY = 'spt-teacher-entry-mode-v1';
  const entry = () => localStorage.getItem(MODE_KEY) || '';
  const byId = id => document.getElementById(id);
  const guardianInvitation = () => new URLSearchParams(location.search).has('guardianInvite');
  const guardianPreview = () => new URLSearchParams(location.search).has('previewGuardian');
  const removeGate = () => {
    byId('teacherEntryGate')?.remove();
    document.body.classList.remove('entry-gated');
  };
  const whenSptOnline = fn => {
    const run = () => {
      if (window.SPTOnline) fn(window.SPTOnline);
      else setTimeout(run, 80);
    };
    run();
  };
  const openOnline = () => {
    whenSptOnline(online => {
      if (!online.signIn) return;
      localStorage.setItem(MODE_KEY, 'online');
      localStorage.removeItem('spt-guardian-last-invite-v1');
      removeGate();
      online.signIn();
      window.dispatchEvent(new Event('spt-render'));
    });
  };
  const openGuardianHub = () => {
    whenSptOnline(online => {
      localStorage.setItem(MODE_KEY, 'guardian');
      removeGate();
      online.openGuardianEntryHub?.();
    });
  };
  const modeLabel = () => {
    const mode = entry();
    if (mode === 'online') return 'অনলাইন শিক্ষক · পরিবর্তন করুন';
    if (mode === 'guardian') return 'অভিভাবক / শিক্ষার্থী মোড · পরিবর্তন করুন';
    return 'অফলাইন শিক্ষক · পরিবর্তন করুন';
  };
  const isNativeHost = () => Boolean(globalThis.Capacitor?.isNativePlatform?.() || globalThis.__TAURI_INTERNALS__ || globalThis.__TAURI__);
  const showApkDownloadModal = async (deferredPrompt = null, installBtn = null) => {
    const en = localStorage.getItem('spt-language-v1') === 'en';
    let meta = { version: '1.0.0', sizeMB: '', sha256: '', url: 'downloads/student-progress-tracker.apk' };
    try {
      const res = await fetch('./downloads/apk-meta.json', { cache: 'no-store' });
      if (res.ok) meta = { ...meta, ...(await res.json()) };
    } catch { /* fallback to defaults */ }
    const apkHref = meta.url || 'downloads/student-progress-tracker.apk';
    const sizeText = meta.sizeMB ? ` · ${meta.sizeMB} MB` : '';
    const markup = `<section class="modal-card apk-install-modal">
      <header>
        <div><p>Android App (.apk)</p><h2>${en ? 'Install on Android Phone' : 'অ্যান্ড্রয়েড ফোনে অ্যাপ ইনস্টল করুন'}</h2></div>
        <button class="close-button" data-close>×</button>
      </header>
      <div class="apk-meta-banner">
        <img src="pwa-icon-192-v2.png" alt="">
        <div>
          <strong>${en ? 'Student Progress Tracker' : 'শিক্ষার্থীর অগ্রগতি'} · v${meta.version || '1.0.0'}${sizeText}</strong>
          <small>${en ? 'Signed release build · Offline ready (Teachers, Batches & Guardians)' : 'স্বাক্ষরিত রিলিজ বিল্ড · সম্পূর্ণ অফলাইন (শিক্ষক, ব্যাচ ও অভিভাবক)'}</small>
        </div>
      </div>
      <div class="apk-download-actions">
        <a class="btn teal" href="${apkHref}" download="student-progress-tracker.apk">⬇ ${en ? 'Download Android APK' : 'Android APK ডাউনলোড করুন'}</a>
        <a class="btn outline" href="https://github.com/robiul20202090/student-progress-tracker/releases" target="_blank" rel="noopener noreferrer">${en ? 'GitHub Releases' : 'GitHub রিলিজ'}</a>
      </div>
      <div class="data-note apk-safe-note">
        <strong>${en ? '2-Step Safe Install Guide:' : 'সহজ ইনস্টল নির্দেশিকা:'}</strong>
        <ol style="margin:6px 0 0;padding-left:18px;line-height:1.5">
          <li>${en ? 'Open the downloaded .apk file and tap "Allow from this source" if prompted by Chrome.' : 'ডাউনলোড শেষে ফাইলটি খুলুন এবং ব্রাউজার চাইলে "Allow from this source" চালু করে Install চাপুন।'}</li>
          <li>${en ? 'If Google Play Protect asks on a new certificate, tap "Scan app" then "Install" — this app requests Internet permission only.' : 'প্রথমবার Google Play Protect দেখালে "Scan app" বা "More details → Install anyway" চাপুন — অ্যাপটি শুধু নিরাপদ ইন্টারনেট অনুমতি নেয়।'}</li>
        </ol>
        ${meta.sha256 ? `<small style="display:block;margin-top:8px;word-break:break-all;opacity:.85">SHA-256: ${meta.sha256}</small>` : ''}
      </div>
      <footer style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px">
        ${deferredPrompt ? `<button type="button" class="mini-add" data-fallback-pwa>${en ? 'Or add browser PWA' : 'বা ওয়েব শর্টকাট (PWA)'}</button>` : '<span></span>'}
        <button class="btn outline" type="button" data-close>${en ? 'Close' : 'বন্ধ করুন'}</button>
      </footer>
    </section>`;
    const modal = document.getElementById('appModal');
    const body = document.getElementById('modalBody');
    if (modal && body) {
      body.innerHTML = markup;
      if (!modal.open) modal.showModal();
      body.onclick = async e => {
        if (e.target.closest('[data-close]')) { modal.close(); body.innerHTML = ''; return; }
        if (e.target.closest('[data-fallback-pwa]') && deferredPrompt) {
          deferredPrompt.prompt();
          await deferredPrompt.userChoice;
          installBtn?.remove();
          modal.close();
        }
      };
    } else {
      const a = document.createElement('a');
      a.href = apkHref;
      a.download = 'student-progress-tracker.apk';
      document.body.append(a);
      a.click();
      a.remove();
    }
  };
  const showGate = (forced = false) => {
    // Guardian invitation links are anonymous, read-only portals; never place teacher onboarding over them.
    if (guardianInvitation() || guardianPreview()) { removeGate(); return; }
    if (!forced && entry()) {
      if (entry() === 'guardian') openGuardianHub();
      return;
    }
    byId('teacherEntryGate')?.remove();
    document.body.classList.add('entry-gated');
    const gate = document.createElement('section');
    gate.id = 'teacherEntryGate';
    gate.className = 'teacher-entry-gate';
    const apkGateBtn = isNativeHost() ? '' : `<button class="entry-apk-link" type="button" data-entry="download-apk">📱 সরাসরি Android অ্যাপ (.apk) ডাউনলোড করুন</button>`;
    gate.innerHTML = `<div class="entry-card">
      <div class="entry-brand-wrap"><img class="entry-brand-icon" src="pwa-icon-192-v2.png" alt="শিক্ষার্থীর অগ্রগতি"></div>
      <p class="entry-kicker">শিক্ষার্থীর অগ্রগতি</p>
      <h1>কীভাবে ব্যবহার করবেন?</h1>
      <p class="entry-copy">শিক্ষক নিজের ডিভাইসে বা ক্লাউডে কাজ করতে পারেন, অথবা অভিভাবক ও শিক্ষার্থী সরাসরি পড়ার মোডে প্রবেশ করতে পারবেন।</p>
      <div class="entry-choice-grid">
        <button class="entry-choice offline" type="button" data-entry="offline">
          <div class="entry-choice-top">
            <span class="entry-choice-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="2" width="14" height="20" rx="3"/><path d="M12 18h.01"/><path d="M9 7h6"/><path d="M9 11h4"/></svg></span>
            <span class="entry-choice-pill">অফলাইন · ডিভাইস</span>
          </div>
          <strong>অফলাইন শিক্ষক</strong>
          <span>ইন্টারনেট ছাড়াই স্থানীয়ভাবে কাজ করুন</span>
        </button>
        <button class="entry-choice online" type="button" data-entry="online">
          <div class="entry-choice-top">
            <span class="entry-choice-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/></svg></span>
            <span class="entry-choice-pill">ক্লাউড সিঙ্ক · Google</span>
          </div>
          <strong>অনলাইন শিক্ষক</strong>
          <span>Google সাইন-ইন ও ক্লাউড ব্যাকআপ ব্যবহার করুন</span>
        </button>
        <button class="entry-choice entry-choice-guardian" type="button" data-entry="guardian">
          <div class="entry-choice-top">
            <span class="entry-choice-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg></span>
            <span class="entry-choice-pill">শুধু দেখার জন্য</span>
          </div>
          <strong>অভিভাবক / শিক্ষার্থী</strong>
          <span>শিক্ষকের শেয়ার করা লিংক, রুম আইডি বা অফলাইন HTML দিয়ে রিপোর্ট দেখুন</span>
        </button>
      </div>
      ${apkGateBtn}
      <button class="entry-close" type="button" data-entry="close">${forced ? 'বর্তমান মোডে ফিরে যান' : 'পরে সিদ্ধান্ত নেব'}</button>
    </div>`;
    document.body.append(gate);
    gate.querySelector('[data-entry="offline"]').onclick = () => {
      gate.querySelector('.entry-card').innerHTML = `<div class="entry-brand-wrap"><img class="entry-brand-icon" src="pwa-icon-192-v2.png" alt=""></div><p class="entry-kicker">অফলাইন শিক্ষক</p><h1>ডেটা আপনার ডিভাইসে থাকবে</h1><p class="entry-copy warning-copy">ইন্টারনেট ছাড়াই সব স্থানীয় কাজ করা যাবে। তবে ব্রাউজারের ডেটা মুছে গেলে বা ডিভাইস হারালে তথ্য হারাতে পারেন। নিয়মিত সম্পূর্ণ JSON ব্যাকআপ ডাউনলোড করে নিরাপদ স্থানে রাখুন।</p><button class="entry-confirm-offline" type="button">ঝুঁকি বুঝেছি — অফলাইনে চালিয়ে যান</button><button class="entry-close" type="button">ফিরে যান</button>`;
      gate.querySelector('.entry-confirm-offline').onclick = () => {
        localStorage.setItem(MODE_KEY, 'offline');
        localStorage.removeItem('spt-guardian-last-invite-v1');
        document.querySelector('.guardian-portal')?.remove();
        removeGate();
        window.dispatchEvent(new Event('spt-render'));
      };
      gate.querySelector('.entry-close').onclick = () => showGate(true);
    };
    gate.querySelector('[data-entry="online"]').onclick = () => {
      gate.querySelector('.entry-card').innerHTML = `<div class="entry-brand-wrap"><img class="entry-brand-icon" src="pwa-icon-192-v2.png" alt=""></div><p class="entry-kicker">অনলাইন শিক্ষক</p><h1>Google দিয়ে সাইন-ইন করুন</h1><p class="entry-copy">আপনার স্থানীয় কাজ চলবে, আর ইন্টারনেট পেলে ক্লাউড ব্যাকআপ ও অনুমোদিত অভিভাবক রুম ব্যবহার করতে পারবেন।</p><button class="entry-confirm-online" type="button">Google দিয়ে সাইন-ইন</button><button class="entry-close" type="button">ফিরে যান</button>`;
      gate.querySelector('.entry-confirm-online').onclick = () => {
        localStorage.removeItem('spt-guardian-last-invite-v1');
        document.querySelector('.guardian-portal')?.remove();
        openOnline();
      };
      gate.querySelector('.entry-close').onclick = () => showGate(true);
    };
    gate.querySelector('[data-entry="guardian"]').onclick = openGuardianHub;
    gate.querySelector('[data-entry="download-apk"]')?.addEventListener('click', () => {
      removeGate();
      showApkDownloadModal();
    });
    gate.querySelector('[data-entry="close"]')?.addEventListener('click', () => {
      removeGate();
      if (entry() === 'guardian' && !document.querySelector('.guardian-portal')) openGuardianHub();
      else if (entry() !== 'guardian' && !document.querySelector('#appHeader')?.children.length) window.SPTDashboard?.render?.();
    });
  };
  const addHeaderActions = () => {
    const actions = document.querySelector('#headerModeSlot');
    if (!actions) return;
    let button = actions.querySelector('[data-entry-mode]');
    if (!button) {
      button = document.createElement('button');
      button.type = 'button'; button.className = 'overflow-menu-item mode-switch'; button.dataset.entryMode = '1';
      button.onclick = () => showGate(true);
      actions.append(button);
    }
    button.innerHTML = `<span>◌</span><div><b>শিক্ষক মোড</b><small>${modeLabel()}</small></div>`;
  };
  const addInstallHelp = () => {
    let deferredPrompt = null;
    window.addEventListener('beforeinstallprompt', event => { event.preventDefault(); deferredPrompt = event; addHeaderActions(); });
    window.addEventListener('appinstalled', () => { deferredPrompt = null; });
    window.addEventListener('spt-render', () => {
      addHeaderActions();
      const actions = document.querySelector('#headerInstallSlot');
      if (!actions || actions.querySelector('[data-install-app]')) return;
      if (isNativeHost()) return;
      const install = document.createElement('button');
      install.type = 'button'; install.className = 'overflow-menu-item install-app web-only-install'; install.dataset.installApp = '1';
      install.innerHTML = '<span>↓</span><div><b>অ্যাপ ইনস্টল (Android APK)</b><small>সরাসরি .apk ডাউনলোড ও ইনস্টল</small></div>';
      install.onclick = () => {
        const menu = document.getElementById('headerMoreMenu');
        if (menu) menu.hidden = true;
        showApkDownloadModal(deferredPrompt, install);
      };
      actions.append(install);
    });
  };
  window.SPTEntry = {
    getMode: entry,
    setMode: next => localStorage.setItem(MODE_KEY, next),
    showRoleGate: () => showGate(true),
    openGuardianHub,
    openApkDownloadModal: () => showApkDownloadModal()
  };
  if ('serviceWorker' in navigator && !isNativeHost()) {
    window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
  }
  addInstallHelp();
  document.addEventListener('DOMContentLoaded', () => {
    setTimeout(() => {
      const q = new URLSearchParams(location.search);
      if (q.get('downloadApk') === '1' && !isNativeHost()) {
        removeGate();
        showApkDownloadModal();
        const u = new URL(location.href);
        u.searchParams.delete('downloadApk');
        history.replaceState(null, '', u);
      } else {
        showGate(false);
      }
      if (isNativeHost()) {
        setTimeout(() => window.SPTAppSupport?.checkForAppUpdate?.({ manual: false }), 2800);
      }
    }, 0);
  });
})();
