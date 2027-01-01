/**
 * Shared Motion & Micro-Interaction Utilities (GPU-composited + Lite Zero-Lag safe).
 * Implements: Button-to-Progress, Hold-to-Confirm (with Lite + keyboard fallbacks),
 * Skeleton Handoff, and Stateful Tab Pill Glide across container rebuilds.
 */

const lastGlideRects = new Map();
const observedGlideHosts = new WeakSet();

export function isLiteMotion() {
  return typeof document !== 'undefined' && document.documentElement.getAttribute('data-motion') === 'lite';
}

/**
 * Transitions an interactive button smoothly into a progress spinner lock and restores it.
 */
export function setButtonLoading(btn, isLoading, busyLabel) {
  if (!btn) return;
  if (isLoading) {
    btn.classList.add('spt-btn-loading');
    btn.disabled = true;
    btn.setAttribute('aria-busy', 'true');
    if (busyLabel) {
      if (btn.dataset.sptOrigHtml === undefined) btn.dataset.sptOrigHtml = btn.innerHTML;
      btn.textContent = '';
      const spin = document.createElement('span');
      spin.className = 'spt-spin';
      spin.setAttribute('aria-hidden', 'true');
      btn.append(spin, document.createTextNode(busyLabel));
    } else if (!btn.querySelector(':scope > .spt-spin-inline')) {
      const spin = document.createElement('span');
      spin.className = 'spt-spin spt-spin-inline';
      spin.setAttribute('aria-hidden', 'true');
      btn.prepend(spin);
    }
  } else {
    btn.classList.remove('spt-btn-loading');
    btn.disabled = false;
    btn.removeAttribute('aria-busy');
    btn.querySelectorAll(':scope > .spt-spin-inline').forEach(el => el.remove());
    if (btn.dataset.sptOrigHtml !== undefined) {
      btn.innerHTML = btn.dataset.sptOrigHtml;
      delete btn.dataset.sptOrigHtml;
    }
  }
}

/**
 * Renders compact shimmer skeleton placeholders strictly for genuine async loads (cloud/network).
 */
export function renderSkeletonLines(rows = 3) {
  const widths = ['86%', '68%', '92%', '74%'];
  const items = Array.from({ length: Math.max(1, rows) }, (_, i) =>
    `<div class="spt-skeleton-line" style="width:${widths[i % widths.length]}"></div>`
  ).join('');
  return `<div class="spt-skeleton-stack" aria-busy="true">${items}</div>`;
}

/**
 * Attaches "Hold to Confirm" press-and-hold fill safeguard on destructive buttons.
 * In Lite mode, keyboard activation, programmatic .click(), or early release (< holdMs),
 * falls back seamlessly to confirmText prompt so actions are always accessible.
 */
export function attachHoldToConfirm(btn, { holdMs = 700, confirmText = '', onConfirm } = {}) {
  if (!btn || typeof onConfirm !== 'function') return;
  if (btn.dataset.sptHoldBound === '1') return;
  btn.dataset.sptHoldBound = '1';
  btn.classList.add('spt-hold-btn');

  let timer = null;
  let didHoldConfirm = false;

  const cancelHold = () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    btn.classList.remove('is-holding');
    btn.style.removeProperty('--hold-ms');
  };

  const beginHold = ev => {
    if (isLiteMotion()) return;
    if (ev.button !== undefined && ev.button !== 0) return;
    didHoldConfirm = false;
    btn.style.setProperty('--hold-ms', `${holdMs}ms`);
    btn.classList.add('is-holding');
    clearTimeout(timer);
    timer = setTimeout(() => {
      didHoldConfirm = true;
      cancelHold();
      btn.classList.add('is-hold-done');
      setTimeout(() => btn.classList.remove('is-hold-done'), 260);
      onConfirm();
    }, holdMs);
  };

  btn.addEventListener('pointerdown', beginHold);
  btn.addEventListener('pointerup', () => { if (!didHoldConfirm) cancelHold(); });
  btn.addEventListener('pointerleave', cancelHold);
  btn.addEventListener('pointercancel', cancelHold);

  btn.addEventListener('click', ev => {
    if (didHoldConfirm) {
      ev.preventDefault();
      ev.stopImmediatePropagation();
      didHoldConfirm = false;
      return;
    }
    cancelHold();
    ev.preventDefault();
    if (!confirmText || confirm(confirmText)) onConfirm();
  });
}

/**
 * Updates a sliding tab indicator bar inside any single-row or multi-row grid tab container,
 * remembering the previous tab position across full DOM rebuilds so transitions glide smoothly.
 */
export function syncTabGlideIndicator(container, activeSelector = '.active, .on, [aria-selected="true"]', glideKey = '') {
  if (!container) return;
  const key = glideKey || container.id || container.className || 'default';
  if (isLiteMotion()) {
    lastGlideRects.delete(key);
    container.querySelector(':scope > .spt-glide-bar')?.remove();
    return;
  }
  const active = container.querySelector(activeSelector);
  let bar = container.querySelector(':scope > .spt-glide-bar');
  if (!active) {
    if (bar) bar.style.opacity = '0';
    return;
  }
  if (!bar) {
    bar = document.createElement('span');
    bar.className = 'spt-glide-bar';
    bar.setAttribute('aria-hidden', 'true');
    container.classList.add('spt-glide-host');
    container.prepend(bar);
  }
  const cRect = container.getBoundingClientRect();
  const aRect = active.getBoundingClientRect();
  if (!cRect.width || !aRect.width) return;
  container.dataset.glideActiveSel = activeSelector;
  container.dataset.glideKey = key;
  if (!observedGlideHosts.has(container) && typeof ResizeObserver === 'function') {
    observedGlideHosts.add(container);
    let lastW = cRect.width;
    const ro = new ResizeObserver(() => {
      if (!container.isConnected) { ro.disconnect(); return; }
      const nextW = container.getBoundingClientRect().width;
      if (Math.abs(nextW - lastW) > 2) {
        lastW = nextW;
        lastGlideRects.delete(container.dataset.glideKey || key);
        syncTabGlideIndicator(container, container.dataset.glideActiveSel || activeSelector, container.dataset.glideKey || key);
      }
    });
    ro.observe(container);
  }

  const isCapsuleRow = container.classList.contains('tabs');
  const rawLeft = Math.round(aRect.left - cRect.left + container.scrollLeft);
  const rawWidth = Math.round(aRect.width);
  const width = isCapsuleRow ? Math.max(24, Math.round(rawWidth * 0.44)) : rawWidth;
  const left = isCapsuleRow ? Math.round(rawLeft + (rawWidth - width) / 2) : rawLeft;
  const top = Math.round(aRect.top - cRect.top + container.scrollTop + aRect.height - (isCapsuleRow ? 4 : 3));
  const nextRect = { left, top, width };
  const prevRect = lastGlideRects.get(key);
  lastGlideRects.set(key, nextRect);

  const applyPos = r => {
    bar.style.opacity = '1';
    bar.style.width = `${r.width}px`;
    bar.style.transform = `translate3d(${r.left}px, ${r.top}px, 0)`;
  };

  if (prevRect && (prevRect.left !== nextRect.left || prevRect.top !== nextRect.top || prevRect.width !== nextRect.width)) {
    bar.style.transition = 'none';
    applyPos(prevRect);
    void bar.offsetWidth; // commit starting transform before gliding to new tab
    bar.style.transition = '';
  }
  applyPos(nextRect);
}

/**
 * Hints Android/iOS soft keyboards (Gboard, Ridmik, Avro, Samsung) to keep
 * predictive suggestion bars enabled instead of stripping IME context.
 */
export function applyImeHints(el, {
  autocomplete = 'on',
  autocorrect = 'on',
  autocapitalize = 'sentences',
  spellcheck = true,
  inputmode = '',
  enterkeyhint = ''
} = {}) {
  if (!el) return el;
  el.setAttribute('autocomplete', autocomplete);
  el.setAttribute('autocorrect', autocorrect);
  el.setAttribute('autocapitalize', autocapitalize);
  el.setAttribute('spellcheck', spellcheck ? 'true' : 'false');
  if (inputmode) el.setAttribute('inputmode', inputmode);
  if (enterkeyhint) el.setAttribute('enterkeyhint', enterkeyhint);
  return el;
}

/**
 * Binds IME-composition-safe input syncing so phonetic word composition
 * (e.g. Avro/Ridmik "ami" -> "আমি") completes cleanly without DOM/clone stalls.
 */
export function bindImeInput(el, onCommit, hints) {
  if (!el || typeof onCommit !== 'function') return el;
  if (hints !== false) applyImeHints(el, hints || {});
  let composing = false;
  el.addEventListener('compositionstart', () => { composing = true; });
  el.addEventListener('compositionend', e => {
    composing = false;
    onCommit(el.value, e);
  });
  el.addEventListener('input', e => {
    if (composing || e.isComposing) return;
    onCommit(el.value, e);
  });
  return el;
}
