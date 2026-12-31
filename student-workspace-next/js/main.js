// Entry point. No ?student= -> student picker. With ?student= -> the workspace shell.
import { createStore } from './storage.js?v=stage2-4';
import { readIdentity, renderWorkspace, renderPicker, paintStatus, applyTheme, cycleTheme, VIEWS } from './ui.js?v=v1.4.2-phase2';
import { getLang, setLang } from './i18n.js?v=stage2-3';

const root = document.getElementById('root');
applyTheme();
document.documentElement.lang = getLang();
const params = new URLSearchParams(location.search);

if (!params.get('student')) {
  renderPicker(root);
} else {
  const identity = readIdentity(params);
  document.title = `${identity.name} · ${getLang() === 'en' ? 'Student Progress' : 'শিক্ষার্থী প্রগতি'}`;
  const store = createStore({ studentId: identity.id });
  store.init();
  let view = VIEWS.includes(params.get('view')) ? params.get('view') : 'weekly';

  const draw = () => renderWorkspace(root, {
    store, identity, view,
    onView: v => { view = v; const u = new URL(location.href); u.searchParams.set('view', v); history.replaceState(null, '', u); draw(); },
    onTheme: () => { cycleTheme(); draw(); },
    onLang: l => { setLang(l); draw(); }
  });
  store.on(e => {
    if (e.type === 'status') paintStatus(store);
    else if (e.type === 'external') { paintStatus(store); draw(); }
    else if (e.silent) { paintStatus(store); }
    else if (document.activeElement && (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'TEXTAREA')) {
      paintStatus(store);
    } else {
      draw();
    }
  });
  draw();
  window.addEventListener('spt-grading-changed', () => draw());
  window.__sptNext = { store }; // handle for tests and diagnostics
}
