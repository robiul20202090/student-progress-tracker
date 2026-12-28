/**
 * Custom Exam Grading Rubric, Pass-Mark Rules & Evaluation Metric Labels
 * Supports NCTB (33% Pass), Coaching Strict (50% Pass), or fully custom pass % and criteria names.
 */
import { safeLocalStorageSet } from './platform-adapter.js';

export const GRADING_CONFIG_KEY = 'spt-grading-rules-v1';

export const GRADING_PRESETS = {
  nctb: {
    id: 'nctb',
    labelBn: 'NCTB মানদণ্ড (পাস ৩৩%)',
    labelEn: 'NCTB Standard (33% Pass)',
    passMarkPct: 33,
    highMin: 80,
    midMin: 60,
    highBn: 'অসাধারণ',
    highEn: 'Excellent',
    midBn: 'ভালো',
    midEn: 'Good',
    passBn: 'উত্তীর্ণ',
    passEn: 'Pass',
    failBn: 'আরও অনুশীলন দরকার',
    failEn: 'Needs Work'
  },
  strict: {
    id: 'strict',
    labelBn: 'কোচিং কঠোর মান (পাস ৫০%)',
    labelEn: 'Coaching Strict (50% Pass)',
    passMarkPct: 50,
    highMin: 85,
    midMin: 70,
    highBn: 'চমৎকার',
    highEn: 'Outstanding',
    midBn: 'সন্তোষজনক',
    midEn: 'Satisfactory',
    passBn: 'উত্তীর্ণ',
    passEn: 'Pass',
    failBn: 'পুনঃপরীক্ষা প্রয়োজন',
    failEn: 'Needs Retest'
  }
};

const DEFAULT_EVAL_LABELS = {
  academic: { bn: 'একা.', en: 'Acad.', fullBn: 'একাডেমিক', fullEn: 'Academic' },
  homework: { bn: 'H.W', en: 'H.W', fullBn: 'হোমওয়ার্ক', fullEn: 'Homework' },
  attention: { bn: 'মনো.', en: 'Atten.', fullBn: 'মনোযোগ', fullEn: 'Attention' }
};

function defaultGradingConfig() {
  return {
    presetId: 'nctb',
    passMarkPct: 33,
    highMin: 80,
    midMin: 60,
    bandLabels: {
      highBn: 'অসাধারণ',
      highEn: 'Excellent',
      midBn: 'ভালো',
      midEn: 'Good',
      passBn: 'উত্তীর্ণ',
      passEn: 'Pass',
      failBn: 'আরও অনুশীলন দরকার',
      failEn: 'Needs Work'
    },
    evalLabels: {
      academic: { ...DEFAULT_EVAL_LABELS.academic },
      homework: { ...DEFAULT_EVAL_LABELS.homework },
      attention: { ...DEFAULT_EVAL_LABELS.attention }
    },
    updatedAt: 0
  };
}

function clampPct(val, fallback, min = 1, max = 99) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

export function normalizeGradingConfig(raw) {
  const base = defaultGradingConfig();
  if (!raw || typeof raw !== 'object') return base;
  const presetId = raw.presetId === 'strict' ? 'strict' : raw.presetId === 'custom' ? 'custom' : 'nctb';
  const passMarkPct = clampPct(raw.passMarkPct, base.passMarkPct, 1, 90);
  const midMin = Math.max(passMarkPct + 1, clampPct(raw.midMin, Math.max(passMarkPct + 10, base.midMin), 2, 95));
  const highMin = Math.max(midMin + 1, clampPct(raw.highMin, Math.max(midMin + 10, base.highMin), 3, 99));

  const cleanText = (v, fb) => {
    const s = String(v ?? '').trim().slice(0, 28);
    return s || fb;
  };
  const bIn = raw.bandLabels || {};
  const eIn = raw.evalLabels || {};

  const normEval = key => {
    const def = DEFAULT_EVAL_LABELS[key];
    const src = eIn[key] || {};
    const customFull = cleanText(src.fullBn, def.fullBn);
    const customShort = cleanText(src.bn, src.fullBn ? cleanText(src.fullBn, def.bn).slice(0, 8) : def.bn);
    const customFullEn = cleanText(src.fullEn, def.fullEn);
    const customShortEn = cleanText(src.en, src.fullEn ? cleanText(src.fullEn, def.en).slice(0, 8) : def.en);
    return {
      bn: customShort,
      en: customShortEn,
      fullBn: customFull,
      fullEn: customFullEn
    };
  };

  return {
    presetId,
    passMarkPct,
    highMin,
    midMin,
    bandLabels: {
      highBn: cleanText(bIn.highBn, base.bandLabels.highBn),
      highEn: cleanText(bIn.highEn, base.bandLabels.highEn),
      midBn: cleanText(bIn.midBn, base.bandLabels.midBn),
      midEn: cleanText(bIn.midEn, base.bandLabels.midEn),
      passBn: cleanText(bIn.passBn, base.bandLabels.passBn),
      passEn: cleanText(bIn.passEn, base.bandLabels.passEn),
      failBn: cleanText(bIn.failBn, base.bandLabels.failBn),
      failEn: cleanText(bIn.failEn, base.bandLabels.failEn)
    },
    evalLabels: {
      academic: normEval('academic'),
      homework: normEval('homework'),
      attention: normEval('attention')
    },
    updatedAt: Number(raw.updatedAt || 0) || 0
  };
}

export function loadGradingConfig() {
  try {
    const raw = localStorage.getItem(GRADING_CONFIG_KEY);
    return normalizeGradingConfig(raw ? JSON.parse(raw) : null);
  } catch {
    return defaultGradingConfig();
  }
}

export function saveGradingConfig(nextOrPatch, { silentSync = false } = {}) {
  const cur = loadGradingConfig();
  const merged = typeof nextOrPatch === 'function' ? nextOrPatch(cur) : { ...cur, ...nextOrPatch };
  const normalized = normalizeGradingConfig({ ...merged, updatedAt: Date.now() });
  const res = safeLocalStorageSet(GRADING_CONFIG_KEY, JSON.stringify(normalized));
  if (!res.ok) {
    try { localStorage.setItem(GRADING_CONFIG_KEY, JSON.stringify(normalized)); } catch { /* ignore */ }
  }
  if (!silentSync) {
    safeLocalStorageSet('spt-cloud-local-dirty-v1', '1');
    try { globalThis.SPTOnline?.queue?.(); } catch { /* ignore */ }
  }
  try {
    globalThis.dispatchEvent?.(new CustomEvent('spt-grading-changed', { detail: normalized }));
  } catch { /* ignore */ }
  return normalized;
}

export function applyGradingPreset(presetId) {
  const p = GRADING_PRESETS[presetId] || GRADING_PRESETS.nctb;
  return saveGradingConfig(cur => ({
    ...cur,
    presetId: p.id,
    passMarkPct: p.passMarkPct,
    highMin: p.highMin,
    midMin: p.midMin,
    bandLabels: {
      highBn: p.highBn,
      highEn: p.highEn,
      midBn: p.midBn,
      midEn: p.midEn,
      passBn: p.passBn,
      passEn: p.passEn,
      failBn: p.failBn,
      failEn: p.failEn
    }
  }));
}

export function resetGradingConfig() {
  return saveGradingConfig(defaultGradingConfig());
}

/**
 * Classifies a percentage mark according to active grading rules.
 */
export function classifyScore(percent, hasFull = true, lang = 'bn', cfg = loadGradingConfig()) {
  if (!hasFull || !Number.isFinite(Number(percent))) {
    return {
      passed: null,
      tone: 'muted',
      grade: '—',
      label: lang === 'en' ? 'No full marks yet' : 'পূর্ণ নম্বর নির্ধারিত নয়',
      passMarkPct: cfg.passMarkPct
    };
  }
  const p = Math.max(0, Math.round(Number(percent)));
  const en = lang === 'en';
  if (p >= cfg.highMin) {
    return { passed: true, tone: 'green', grade: 'A+', label: en ? cfg.bandLabels.highEn : cfg.bandLabels.highBn, passMarkPct: cfg.passMarkPct };
  }
  if (p >= cfg.midMin) {
    return { passed: true, tone: 'teal', grade: 'A', label: en ? cfg.bandLabels.midEn : cfg.bandLabels.midBn, passMarkPct: cfg.passMarkPct };
  }
  if (p >= cfg.passMarkPct) {
    return { passed: true, tone: 'amber', grade: 'B', label: en ? cfg.bandLabels.passEn : cfg.bandLabels.passBn, passMarkPct: cfg.passMarkPct };
  }
  return { passed: false, tone: 'red', grade: 'F', label: en ? cfg.bandLabels.failEn : cfg.bandLabels.failBn, passMarkPct: cfg.passMarkPct };
}

export function toneForPercent(percent, cfg = loadGradingConfig()) {
  if (!Number.isFinite(Number(percent))) return 'muted';
  const p = Number(percent);
  if (p >= cfg.highMin) return 'green';
  if (p >= cfg.midMin) return 'teal';
  if (p >= cfg.passMarkPct) return 'amber';
  return 'red';
}

export function getEvalCriterionLabel(key, lang = 'bn', compact = false, cfg = loadGradingConfig()) {
  const row = cfg?.evalLabels?.[key] || DEFAULT_EVAL_LABELS[key];
  if (!row) return key;
  if (lang === 'en') return compact ? (row.en || row.fullEn) : (row.fullEn || row.en);
  return compact ? (row.bn || row.fullBn) : (row.fullBn || row.bn);
}

function safeHtml(v) {
  return String(v ?? '').replace(/[&<>'"]/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
  }[c]));
}

export function renderGradingSettingsSection(cfg, en) {
  const c = normalizeGradingConfig(cfg);
  return `<div class="app-settings-section" style="padding:12px;border:1px solid var(--line);border-radius:12px;background:var(--surface);">
    <strong style="display:block;font-size:13px;color:var(--teal);margin-bottom:4px;">📐 ${en ? 'Exam Grading & Evaluation Criteria' : 'পরীক্ষা গ্রেডিং ও মূল্যায়ন সূচক'}</strong>
    <p style="margin:0 0 8px;font-size:11.5px;color:var(--muted);">${en ? 'Choose pass-mark rules and customize weekly evaluation names (Acad / HW / Atten).' : 'পাস নম্বর ও গ্রেড নিয়ম বেছে নিন এবং সাপ্তাহিক মূল্যায়নের ৩টি সূচকের নাম নিজের মতো দিন।'}</p>
    <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin-bottom:8px;">
      <button type="button" data-grading-preset="nctb" style="padding:7px 8px;border-radius:9px;border:1.5px solid ${c.presetId === 'nctb' ? 'var(--teal)' : 'var(--line)'};background:${c.presetId === 'nctb' ? 'var(--accent-soft)' : 'var(--paper)'};color:var(--ink);font:700 11.5px/1.2 var(--font-body);cursor:pointer;">NCTB (33%)</button>
      <button type="button" data-grading-preset="strict" style="padding:7px 8px;border-radius:9px;border:1.5px solid ${c.presetId === 'strict' ? 'var(--teal)' : 'var(--line)'};background:${c.presetId === 'strict' ? 'var(--accent-soft)' : 'var(--paper)'};color:var(--ink);font:700 11.5px/1.2 var(--font-body);cursor:pointer;">${en ? 'Strict (50%)' : 'কঠোর (৫০%)'}</button>
      <button type="button" data-grading-preset="custom" style="padding:7px 8px;border-radius:9px;border:1.5px solid ${c.presetId === 'custom' ? 'var(--teal)' : 'var(--line)'};background:${c.presetId === 'custom' ? 'var(--accent-soft)' : 'var(--paper)'};color:var(--ink);font:700 11.5px/1.2 var(--font-body);cursor:pointer;">${en ? 'Custom' : 'নিজস্ব'}</button>
    </div>
    <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin-bottom:8px;">
      <label style="display:grid;gap:3px;font-size:11px;font-weight:700;color:var(--muted);">${en ? 'Pass %' : 'পাস (%)'}<input id="setGradePass" type="number" min="1" max="90" value="${c.passMarkPct}" style="padding:6px 8px;border:1px solid var(--line);border-radius:8px;background:var(--paper);color:var(--ink);font:inherit;width:100%;box-sizing:border-box;"></label>
      <label style="display:grid;gap:3px;font-size:11px;font-weight:700;color:var(--muted);">${en ? 'Good %' : 'ভালো (%)'}<input id="setGradeMid" type="number" min="2" max="95" value="${c.midMin}" style="padding:6px 8px;border:1px solid var(--line);border-radius:8px;background:var(--paper);color:var(--ink);font:inherit;width:100%;box-sizing:border-box;"></label>
      <label style="display:grid;gap:3px;font-size:11px;font-weight:700;color:var(--muted);">${en ? 'Best %' : 'সেরা (%)'}<input id="setGradeHigh" type="number" min="3" max="99" value="${c.highMin}" style="padding:6px 8px;border:1px solid var(--line);border-radius:8px;background:var(--paper);color:var(--ink);font:inherit;width:100%;box-sizing:border-box;"></label>
    </div>
    <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin-bottom:8px;">
      <label style="display:grid;gap:3px;font-size:11px;font-weight:700;color:var(--muted);">${en ? 'Metric 1' : 'সূচক ১'}<input id="setEvalAcad" type="text" maxlength="20" value="${safeHtml(en ? c.evalLabels.academic.fullEn : c.evalLabels.academic.fullBn)}" style="padding:6px 8px;border:1px solid var(--line);border-radius:8px;background:var(--paper);color:var(--ink);font:inherit;width:100%;box-sizing:border-box;"></label>
      <label style="display:grid;gap:3px;font-size:11px;font-weight:700;color:var(--muted);">${en ? 'Metric 2' : 'সূচক ২'}<input id="setEvalHw" type="text" maxlength="20" value="${safeHtml(en ? c.evalLabels.homework.fullEn : c.evalLabels.homework.fullBn)}" style="padding:6px 8px;border:1px solid var(--line);border-radius:8px;background:var(--paper);color:var(--ink);font:inherit;width:100%;box-sizing:border-box;"></label>
      <label style="display:grid;gap:3px;font-size:11px;font-weight:700;color:var(--muted);">${en ? 'Metric 3' : 'সূচক ৩'}<input id="setEvalAtt" type="text" maxlength="20" value="${safeHtml(en ? c.evalLabels.attention.fullEn : c.evalLabels.attention.fullBn)}" style="padding:6px 8px;border:1px solid var(--line);border-radius:8px;background:var(--paper);color:var(--ink);font:inherit;width:100%;box-sizing:border-box;"></label>
    </div>
    <div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;">
      <button type="button" id="setGradeResetBtn" style="padding:6px 10px;border-radius:8px;border:1px solid var(--line);background:var(--paper);color:var(--muted);font:700 11.5px/1 var(--font-body);cursor:pointer;">↺ ${en ? 'Reset' : 'রিসেট'}</button>
      <button type="button" id="setGradeSaveBtn" style="padding:6px 12px;border-radius:8px;border:1px solid var(--teal);background:var(--teal);color:#fff;font:700 11.5px/1 var(--font-body);cursor:pointer;">✓ ${en ? 'Save Rubric' : 'গ্রেডিং সেভ'}</button>
    </div>
  </div>`;
}

export function bindGradingSettingsEvents(body, { en, renderModal, onChanged }) {
  body.querySelectorAll('[data-grading-preset]').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-grading-preset');
      if (id === 'nctb' || id === 'strict') {
        applyGradingPreset(id);
      } else {
        saveGradingConfig({ presetId: 'custom' });
      }
      renderModal();
      onChanged?.();
    });
  });

  body.querySelector('#setGradeSaveBtn')?.addEventListener('click', () => {
    const passMarkPct = body.querySelector('#setGradePass')?.value;
    const midMin = body.querySelector('#setGradeMid')?.value;
    const highMin = body.querySelector('#setGradeHigh')?.value;
    const ac = (body.querySelector('#setEvalAcad')?.value || '').trim();
    const hw = (body.querySelector('#setEvalHw')?.value || '').trim();
    const at = (body.querySelector('#setEvalAtt')?.value || '').trim();
    saveGradingConfig(cur => {
      const nextEval = {
        academic: { ...cur.evalLabels.academic },
        homework: { ...cur.evalLabels.homework },
        attention: { ...cur.evalLabels.attention }
      };
      const putName = (obj, val) => {
        if (!val) return;
        if (en) { obj.fullEn = val; obj.en = val.slice(0, 8); }
        else { obj.fullBn = val; obj.bn = val.slice(0, 8); }
      };
      putName(nextEval.academic, ac);
      putName(nextEval.homework, hw);
      putName(nextEval.attention, at);
      return {
        ...cur,
        presetId: 'custom',
        passMarkPct,
        midMin,
        highMin,
        evalLabels: nextEval
      };
    });
    renderModal();
    onChanged?.();
  });

  body.querySelector('#setGradeResetBtn')?.addEventListener('click', () => {
    resetGradingConfig();
    renderModal();
    onChanged?.();
  });
}
