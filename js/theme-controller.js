/**
 * Shared Theme Palette & Light/Dark Controller across Dashboard, Student Workspace & Guardian View.
 * Stores user selection in localStorage so Warm Teal and Cool Indigo palettes can be compared live.
 */
export const THEME_KEYS = {
  palette: 'spt-theme-palette-v1', // 'warm-teal' | 'cool-indigo'
  mode: 'spt-theme-v1',            // 'auto' | 'light' | 'dark'
  fontScale: 'spt-font-scale-v1',  // 'sm' | 'md' | 'lg'
  motion: 'spt-motion-mode-v1'     // 'auto' | 'rich' | 'lite'
};

export function getMotionPreference() {
  try {
    const v = localStorage.getItem(THEME_KEYS.motion);
    return v === 'rich' || v === 'lite' ? v : 'auto';
  } catch {
    return 'auto';
  }
}

export function resolveMotionMode(pref = getMotionPreference()) {
  if (pref === 'lite' || pref === 'rich') return pref;
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) {
    return 'lite';
  }
  if (typeof navigator !== 'undefined') {
    if (Number.isFinite(navigator.deviceMemory) && navigator.deviceMemory <= 3) return 'lite';
    if (Number.isFinite(navigator.hardwareConcurrency) && navigator.hardwareConcurrency <= 4) return 'lite';
  }
  return 'rich';
}

export function setMotionPreference(pref) {
  const val = pref === 'rich' || pref === 'lite' ? pref : 'auto';
  try {
    if (val === 'auto') localStorage.removeItem(THEME_KEYS.motion);
    else localStorage.setItem(THEME_KEYS.motion, val);
  } catch { /* ignore */ }
  applyThemeAndPalette();
  window.dispatchEvent(new CustomEvent('spt-theme-changed', {
    detail: {
      palette: getPalette(),
      mode: getThemeMode(),
      fontScale: getFontScale(),
      motionPref: val,
      motionResolved: resolveMotionMode(val)
    }
  }));
  return val;
}

export function getFontScale() {
  try {
    const v = localStorage.getItem(THEME_KEYS.fontScale);
    return v === 'sm' || v === 'lg' ? v : 'md';
  } catch {
    return 'md';
  }
}

export function setFontScale(scale) {
  const val = scale === 'sm' || scale === 'lg' ? scale : 'md';
  try {
    if (val === 'md') localStorage.removeItem(THEME_KEYS.fontScale);
    else localStorage.setItem(THEME_KEYS.fontScale, val);
  } catch { /* ignore */ }
  applyThemeAndPalette();
  window.dispatchEvent(new CustomEvent('spt-theme-changed', {
    detail: { palette: getPalette(), mode: getThemeMode(), fontScale: val }
  }));
  return val;
}

export function getPalette() {
  try {
    return localStorage.getItem(THEME_KEYS.palette) === 'cool-indigo' ? 'cool-indigo' : 'warm-teal';
  } catch {
    return 'warm-teal';
  }
}

export function setPalette(next) {
  const val = next === 'cool-indigo' ? 'cool-indigo' : 'warm-teal';
  try { localStorage.setItem(THEME_KEYS.palette, val); } catch { /* ignore */ }
  applyThemeAndPalette();
  window.dispatchEvent(new CustomEvent('spt-theme-changed', { detail: { palette: val, mode: getThemeMode() } }));
  return val;
}

export function getThemeMode() {
  try {
    const v = localStorage.getItem(THEME_KEYS.mode);
    return v === 'light' || v === 'dark' ? v : 'auto';
  } catch {
    return 'auto';
  }
}

export function setThemeMode(mode) {
  const val = mode === 'light' || mode === 'dark' ? mode : 'auto';
  try {
    if (val === 'auto') localStorage.removeItem(THEME_KEYS.mode);
    else localStorage.setItem(THEME_KEYS.mode, val);
  } catch { /* ignore */ }
  applyThemeAndPalette();
  window.dispatchEvent(new CustomEvent('spt-theme-changed', { detail: { palette: getPalette(), mode: val } }));
  return val;
}

export function cycleThemeMode() {
  const next = { auto: 'light', light: 'dark', dark: 'auto' }[getThemeMode()];
  return setThemeMode(next);
}

export function applyThemeAndPalette() {
  const palette = getPalette();
  const mode = getThemeMode();
  const fontScale = getFontScale();
  const motionPref = getMotionPreference();
  const motionResolved = resolveMotionMode(motionPref);
  const doc = document.documentElement;
  doc.setAttribute('data-palette', palette);
  doc.setAttribute('data-font-scale', fontScale);
  doc.setAttribute('data-motion-pref', motionPref);
  doc.setAttribute('data-motion', motionResolved);
  if (mode === 'auto') doc.removeAttribute('data-theme');
  else doc.setAttribute('data-theme', mode);

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    const dark = mode === 'dark' || (mode === 'auto' && window.matchMedia?.('(prefers-color-scheme: dark)')?.matches);
    const color = palette === 'cool-indigo'
      ? (dark ? '#0f1629' : '#3730a3')
      : (dark ? '#0e1a18' : '#0f5b5a');
    metaTheme.setAttribute('content', color);
  }
}

// Auto-apply immediately when imported
if (typeof document !== 'undefined') {
  applyThemeAndPalette();
  if (typeof window !== 'undefined' && window.matchMedia) {
    try {
      window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener?.('change', () => {
        if (getMotionPreference() === 'auto') applyThemeAndPalette();
      });
    } catch { /* ignore */ }
  }
}

globalThis.SPTTheme = {
  getPalette,
  setPalette,
  getThemeMode,
  setThemeMode,
  cycleThemeMode,
  getFontScale,
  setFontScale,
  getMotionPreference,
  setMotionPreference,
  resolveMotionMode,
  applyThemeAndPalette
};

