// The workspace store: loads (migrating if needed), applies edits, saves with a short debounce,
// flushes when the page is hidden/closed, and leaves a DURABLE marker in localStorage so the dashboard page
// can always tell that this device's data changed (window events do not cross pages).
import { KEYS, SCHEMA_VERSION, SAVE_DEBOUNCE_MS } from './constants.js?v=stage1-1';
import { makeId, validateData } from './model.js?v=stage2-3';
import { migrateStudent, commitMigration, loadRoutines } from './migration.js?v=stage2-3';

const clone = v => JSON.parse(JSON.stringify(v));

export function createStore({ studentId, storage = globalThis.localStorage, win = globalThis.window, doc = globalThis.document, debounceMs = SAVE_DEBOUNCE_MS, idgen = makeId, now = () => Date.now() }) {
  const newKey = KEYS.newWorkspace(studentId);
  const listeners = new Set();
  let record = null, routines = [], readOnly = false, status = 'saved', error = null, external = false;
  let dirty = false, routinesDirty = false, timer = null, lastWritten = null, initResult = null;

  const emit = e => listeners.forEach(fn => { try { fn(e); } catch (err) { console.error(err); } });
  const setStatus = (s, err = null) => { status = s; error = err; emit({ type: 'status', status, error }); };

  function init() {
    initResult = migrateStudent(studentId, storage, { idgen });
    routines = initResult.routinesLoad.record.routines;
    readOnly = initResult.readOnly;
    record = initResult.record;
    if (readOnly) { status = 'readonly'; error = (initResult.problems || []).join('; '); return initResult; }
    if (initResult.needsWrite) {
      const w = commitMigration(studentId, storage, initResult);
      if (!w.ok) { status = 'error'; error = w.error; dirty = true; routinesDirty = initResult.routinesLoad.needsWrite; }
      else lastWritten = w.text;
    } else lastWritten = storage.getItem(newKey);
    return initResult;
  }

  function writeNow() {
    if (readOnly) return false;
    if (!dirty && !routinesDirty) return true;
    try {
      if (dirty) {
        const text = JSON.stringify(record);
        storage.setItem(newKey, text); lastWritten = text; dirty = false;
      }
      if (routinesDirty) { storage.setItem(KEYS.newRoutines, JSON.stringify({ schemaVersion: SCHEMA_VERSION, routines })); routinesDirty = false; }
      // Durable markers: any page can read these to learn "workspace data changed on this device".
      storage.setItem(KEYS.changedMarker, JSON.stringify({ studentId, at: now(), source: 'workspace-next', schemaVersion: SCHEMA_VERSION }));
      storage.setItem('spt-cloud-local-dirty-v1', '1');
      if (win?.dispatchEvent && win.CustomEvent) {
        win.dispatchEvent(new win.CustomEvent('spt-workspace-saved', { detail: { studentId } }));
        win.dispatchEvent(new win.CustomEvent('spt-workspace-next-saved', { detail: { studentId } }));
      }
      setStatus('saved');
      return true;
    } catch (err) {
      setStatus('error', String(err?.message || err)); // data stays in memory and "dirty"; next edit/flush retries
      return false;
    }
  }
  const schedule = () => { setStatus('saving'); clearTimeout(timer); timer = setTimeout(writeNow, debounceMs); };

  const api = {
    init,
    get initResult() { return initResult; },
    get record() { return record; },
    get data() { return record?.data; },
    get routines() { return routines; },
    get status() { return status; },
    get error() { return error; },
    get readOnly() { return readOnly; },
    get external() { return external; },
    on(fn) { listeners.add(fn); return () => listeners.delete(fn); },

    // mutator receives a deep copy it may change in place or replace by returning a new object.
    update(mutator, opts = {}) {
      if (readOnly) return false;
      const draft = clone(record.data);
      const next = mutator(draft) ?? draft;
      const problems = validateData(next);
      if (problems.length) { setStatus('error', 'rejected edit: ' + problems[0]); return false; }
      record = { ...record, data: next, updatedAt: new Date(now()).toISOString() };
      dirty = true; schedule(); emit({ type: 'data', ...opts });
      return true;
    },
    updateRoutines(mutator) {
      if (readOnly) return false;
      const draft = clone(routines);
      routines = mutator(draft) ?? draft; routinesDirty = true; schedule(); emit({ type: 'routines' });
      return true;
    },
    flush() { clearTimeout(timer); return writeNow(); },

    // Test-version helpers
    exportJson() { return JSON.stringify({ exportedAt: new Date(now()).toISOString(), studentId, record, routines }, null, 2); },
    reimport() {
      // Keep one backup of what is there, then rebuild from the OLD data again. Old keys are never written.
      if (!record && !readOnly) return null;
      clearTimeout(timer);
      const current = storage.getItem(newKey);
      if (current !== null) storage.setItem(newKey + '.bak', current);
      storage.removeItem(newKey);
      dirty = false; routinesDirty = false; readOnly = false; external = false;
      const r = init(); emit({ type: 'data' }); emit({ type: 'status', status, error }); return r;
    },
    reloadFromStorage() { external = false; const r = init(); emit({ type: 'data' }); emit({ type: 'status', status, error }); return r; },
    destroy() { clearTimeout(timer); api.flush(); handlers.forEach(([t, f, target]) => target.removeEventListener(t, f)); listeners.clear(); }
  };

  const handlers = [];
  const hook = (target, type, fn) => { if (target?.addEventListener) { target.addEventListener(type, fn); handlers.push([type, fn, target]); } };
  hook(win, 'pagehide', () => api.flush());
  hook(doc, 'visibilitychange', () => { if (doc.visibilityState === 'hidden') api.flush(); });
  hook(win, 'storage', ev => { if (ev.key === newKey && ev.newValue !== lastWritten) { external = true; emit({ type: 'external' }); } });
  return api;
}
