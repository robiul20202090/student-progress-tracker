// Migration from the old workspace storage (v1) to the new record (v2).
// RULES (master handoff 9.6): old keys are only ever READ here. Nothing is written until validation passes.
// Anything we cannot understand is kept (legacy.extra / legacy.unparsedRaw) rather than discarded.
import { KEYS, SCHEMA_VERSION } from './constants.js?v=stage1-1';
import { makeId, normalizeRoutines, normalizeWorkspace, createWorkspace, defaultRoutine, validateData, countData } from './model.js?v=stage1-1';

const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
export function fingerprint(text) { let h = 5381; for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) >>> 0; return h.toString(16).padStart(8, '0'); }
const tryParse = text => { try { return { ok: true, value: JSON.parse(text) }; } catch (error) { return { ok: false, error: String(error.message || error) }; } };
const iso = () => new Date().toISOString();

// Routines are global (shared by all students). New key first; otherwise copy from the old key; otherwise default.
export function loadRoutines(storage, { idgen = makeId } = {}) {
  const nextRaw = storage.getItem(KEYS.newRoutines);
  if (nextRaw !== null) {
    const p = tryParse(nextRaw);
    if (p.ok && isObj(p.value) && Array.isArray(p.value.routines)) {
      return { source: 'next', record: { schemaVersion: SCHEMA_VERSION, routines: normalizeRoutines(p.value.routines, idgen) }, needsWrite: false, warnings: [] };
    }
  }
  const oldRaw = storage.getItem(KEYS.oldRoutines);
  const warnings = [];
  if (oldRaw !== null) {
    const p = tryParse(oldRaw);
    if (p.ok && Array.isArray(p.value)) return { source: 'old', record: { schemaVersion: SCHEMA_VERSION, routines: normalizeRoutines(p.value, idgen) }, needsWrite: true, warnings };
    warnings.push('old-routines-unreadable');
  }
  return { source: 'default', record: { schemaVersion: SCHEMA_VERSION, routines: [defaultRoutine()] }, needsWrite: true, warnings };
}

// Decide what the student's record should be. Pure with respect to storage writes.
export function migrateStudent(studentId, storage, { idgen = makeId, now = new Date() } = {}) {
  const routinesLoad = loadRoutines(storage, { idgen });
  const routines = routinesLoad.record.routines;
  const newKey = KEYS.newWorkspace(studentId), oldKey = KEYS.oldWorkspace(studentId);

  // 1) a v2 record already exists -> never overwrite it
  const newRaw = storage.getItem(newKey);
  if (newRaw !== null) {
    const p = tryParse(newRaw);
    if (!p.ok || !isObj(p.value) || !isObj(p.value.data)) {
      return { status: 'new-unreadable', readOnly: true, record: null, rawText: newRaw, routinesLoad, summary: null, problems: [p.ok ? 'record has no data' : p.error] };
    }
    if ((p.value.schemaVersion || 0) > SCHEMA_VERSION) {
      return { status: 'newer-schema', readOnly: true, record: p.value, routinesLoad, summary: p.value.migration || null, problems: [`stored schemaVersion ${p.value.schemaVersion} is newer than this page (${SCHEMA_VERSION})`] };
    }
    return { status: 'existing', readOnly: false, record: p.value, routinesLoad, summary: p.value.migration || null, problems: [] };
  }

  // 2) migrate from the old key, or start fresh
  const oldRaw = storage.getItem(oldKey);
  let data, extra = {}, notes = [], source = 'fresh', unparsedRaw, sourceBytes = 0, sourceFingerprint = null, warnings = [...routinesLoad.warnings];
  if (oldRaw === null) {
    data = createWorkspace(routines[0], idgen, now);
  } else {
    source = 'old-v1'; sourceBytes = oldRaw.length; sourceFingerprint = fingerprint(oldRaw);
    const p = tryParse(oldRaw);
    if (!p.ok) {
      source = 'old-unreadable'; unparsedRaw = oldRaw; warnings.push('old-data-unreadable');
      data = createWorkspace(routines[0], idgen, now);
    } else {
      const res = normalizeWorkspace(p.value, routines, { idgen, now });
      data = res.data; extra = res.extra; notes = res.notes;
    }
  }
  const problems = validateData(data);
  if (problems.length) return { status: 'invalid', readOnly: true, record: null, routinesLoad, summary: null, problems };

  const summary = {
    from: source, sourceKey: oldRaw === null ? null : oldKey, sourceBytes, sourceFingerprint, at: iso(),
    counts: countData(data), repairs: notes, extraFields: Object.keys(extra), warnings,
    routines: { source: routinesLoad.source, count: routines.length },
    hasGuardianRoom: !!data.guardianRoom
  };
  const record = { schemaVersion: SCHEMA_VERSION, studentId, createdAt: iso(), updatedAt: iso(), migration: summary, legacy: { extra, ...(unparsedRaw ? { unparsedRaw } : {}) }, data };
  return { status: source === 'fresh' ? 'fresh' : source === 'old-unreadable' ? 'old-unreadable' : 'migrated', readOnly: false, record, routinesLoad, summary, problems: [], needsWrite: true };
}

// Write the new record (and routines if they were copied/created), then read back and compare.
// Only ever touches the NEW keys.
export function commitMigration(studentId, storage, result) {
  try {
    const text = JSON.stringify(result.record);
    storage.setItem(KEYS.newWorkspace(studentId), text);
    if (storage.getItem(KEYS.newWorkspace(studentId)) !== text) return { ok: false, error: 'read-back mismatch' };
    if (result.routinesLoad.needsWrite) {
      const rt = JSON.stringify(result.routinesLoad.record);
      storage.setItem(KEYS.newRoutines, rt);
      if (storage.getItem(KEYS.newRoutines) !== rt) return { ok: false, error: 'routines read-back mismatch' };
    }
    return { ok: true, text };
  } catch (error) {
    return { ok: false, error: String(error?.message || error) };
  }
}
