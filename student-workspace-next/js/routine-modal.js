/**
 * Full Weekly Routine Editor Modal (Stage 2)
 * Restores all original features (+ নতুন রুটিন, Rename, Sat-Fri subjects & time slots with AM/PM Bengali hint)
 * + Book-First Upgrades: auto-suggests subjects from CurriculumDB, common time quick-apply, and delete guard.
 */
import { DAYS } from './constants.js?v=stage1-1';
import { getLang } from './i18n.js?v=stage2-3';
import { makeId } from './model.js?v=stage2-3';
import { suggestStudentSubjects } from './checklist-sync.js?v=stage2-3';

function formatTimePeriod(timeStr) {
  const s = String(timeStr || '').trim().toUpperCase();
  const m = s.match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/);
  if (!m) return s || 'সময় নির্বাচন করুন';
  let h24 = Number(m[1]);
  if (m[3]) h24 = (h24 % 12) + (m[3] === 'PM' ? 12 : 0);
  const min = m[2];
  const h12 = h24 % 12 || 12;
  if (getLang() === 'en') {
    const label = h24 < 5 ? 'Night' : h24 < 12 ? 'Morning' : h24 < 16 ? 'Afternoon' : h24 < 20 ? 'Evening' : 'Night';
    return `${label} ${h12}:${min} ${h24 < 12 ? 'AM' : 'PM'}`;
  }
  const bn = h24 < 5 ? 'রাত' : h24 < 12 ? 'সকাল' : h24 < 16 ? 'দুপুর' : h24 < 18 ? 'বিকেল' : h24 < 20 ? 'সন্ধ্যা' : 'রাত';
  return `${bn} ${h12}:${min} বাজে`;
}

export async function openRoutineEditor({ store, studentCurriculum = 'madrasa', studentClassNo = 1, onAfterSave }) {
  document.querySelector('[data-spt-routine-modal]')?.remove();

  const draftRoutines = JSON.parse(JSON.stringify(store.routines || []));
  if (!draftRoutines.length) {
    draftRoutines.push({
      id: makeId('routine'),
      name: 'রুটিন ১',
      times: Object.fromEntries(DAYS.map(d => [d, ''])),
      days: Object.fromEntries(DAYS.map(d => [d, []]))
    });
  }
  let selectedId = draftRoutines.some(r => r.id === store.data?.activeRoutineId)
    ? store.data.activeRoutineId
    : draftRoutines[0].id;

  const subjectSuggestions = await suggestStudentSubjects({
    data: store.data,
    routines: draftRoutines,
    curriculum: studentCurriculum,
    classNo: studentClassNo
  });

  const backdrop = document.createElement('div');
  backdrop.dataset.sptRoutineModal = '1';
  backdrop.className = 'spt-modal-backdrop';

  const dialog = document.createElement('section');
  dialog.className = 'spt-modal-card spt-routine-dialog';
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.setAttribute('aria-label', 'সাপ্তাহিক রুটিন সম্পাদনা');

  let escHandler = null;
  const close = () => {
    backdrop.remove();
    if (escHandler) {
      document.removeEventListener('keydown', escHandler);
      escHandler = null;
    }
  };
  escHandler = e => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', escHandler);
  backdrop.addEventListener('click', e => { if (e.target === backdrop) close(); });

  const currentRoutine = () => draftRoutines.find(r => r.id === selectedId) || draftRoutines[0];

  function renderBody() {
    const r = currentRoutine();
    dialog.innerHTML = '';

    const header = document.createElement('header');
    header.className = 'spt-modal-head';
    const hBox = document.createElement('div');
    const kicker = document.createElement('p');
    kicker.className = 'kicker';
    kicker.textContent = 'সাপ্তাহিক রুটিন ব্যবস্থাপনা';
    const title = document.createElement('h2');
    title.textContent = r.name || 'সাপ্তাহিক রুটিন';
    hBox.append(kicker, title);

    const xBtn = document.createElement('button');
    xBtn.type = 'button';
    xBtn.className = 'spt-close-btn';
    xBtn.textContent = '×';
    xBtn.setAttribute('aria-label', 'বন্ধ করুন');
    xBtn.onclick = close;
    header.append(hBox, xBtn);

    const topBar = document.createElement('div');
    topBar.className = 'spt-routine-topbar';

    const selWrap = document.createElement('label');
    selWrap.className = 'spt-field-lbl';
    selWrap.textContent = 'সংরক্ষিত রুটিন';
    const sel = document.createElement('select');
    sel.className = 'spt-input';
    draftRoutines.forEach(item => {
      const opt = document.createElement('option');
      opt.value = item.id;
      opt.textContent = item.name;
      opt.selected = item.id === r.id;
      sel.appendChild(opt);
    });
    sel.onchange = e => { selectedId = e.target.value; renderBody(); };
    selWrap.appendChild(sel);

    const newBtn = document.createElement('button');
    newBtn.type = 'button';
    newBtn.className = 'btn';
    newBtn.textContent = '＋ নতুন রুটিন';
    newBtn.onclick = () => {
      const fresh = {
        id: makeId('routine'),
        name: `রুটিন ${draftRoutines.length + 1}`,
        times: Object.fromEntries(DAYS.map(d => [d, ''])),
        days: Object.fromEntries(DAYS.map(d => [d, []]))
      };
      draftRoutines.push(fresh);
      selectedId = fresh.id;
      renderBody();
    };

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'btn warn';
    delBtn.textContent = '🗑️ রুটিন মুছুন';
    delBtn.disabled = draftRoutines.length <= 1;
    delBtn.onclick = () => {
      if (draftRoutines.length <= 1) return;
      if (!confirm(`"${r.name}" রুটিনটি মুছে ফেলবেন?`)) return;
      const idx = draftRoutines.findIndex(x => x.id === r.id);
      if (idx >= 0) draftRoutines.splice(idx, 1);
      selectedId = draftRoutines[0].id;
      renderBody();
    };
    topBar.append(selWrap, newBtn, delBtn);

    // Name + Common Time Toggle (Feature 2 in handoff)
    const metaGrid = document.createElement('div');
    metaGrid.className = 'spt-routine-meta';

    const nameLbl = document.createElement('label');
    nameLbl.className = 'spt-field-lbl';
    nameLbl.textContent = 'রুটিনের নাম';
    const nameInput = document.createElement('input');
    nameInput.className = 'spt-input';
    nameInput.value = r.name || '';
    nameInput.oninput = e => {
      r.name = e.target.value;
      title.textContent = r.name || 'সাপ্তাহিক রুটিন';
      const opt = [...sel.options].find(o => o.value === r.id);
      if (opt) opt.textContent = r.name || 'নামহীন রুটিন';
    };
    nameLbl.appendChild(nameInput);

    const commonWrap = document.createElement('div');
    commonWrap.className = 'spt-common-time-box';
    const commonLbl = document.createElement('span');
    commonLbl.className = 'spt-field-lbl';
    commonLbl.textContent = 'সব দিন একসাথে সময় দিন (ঐচ্ছিক)';
    const commonRow = document.createElement('div');
    commonRow.className = 'spt-inline-row';
    const commonTime = document.createElement('input');
    commonTime.type = 'time';
    commonTime.className = 'spt-input';
    const applyTimeBtn = document.createElement('button');
    applyTimeBtn.type = 'button';
    applyTimeBtn.className = 'btn';
    applyTimeBtn.textContent = 'সব দিনে দিন';
    applyTimeBtn.onclick = () => {
      if (!commonTime.value) return;
      DAYS.forEach(d => {
        if ((r.days?.[d] || []).length) r.times[d] = commonTime.value;
      });
      renderBody();
    };
    commonRow.append(commonTime, applyTimeBtn);
    commonWrap.append(commonLbl, commonRow);
    metaGrid.append(nameLbl, commonWrap);

    // Sat - Fri Days Grid
    const daysGrid = document.createElement('div');
    daysGrid.className = 'spt-routine-days';
    DAYS.forEach(day => {
      const card = document.createElement('article');
      card.className = 'spt-routine-day';

      const head = document.createElement('div');
      head.className = 'spt-routine-day-head';
      const strong = document.createElement('strong');
      strong.textContent = day;

      const timeBox = document.createElement('div');
      timeBox.className = 'spt-routine-time';
      const tInput = document.createElement('input');
      tInput.type = 'time';
      tInput.className = 'spt-input';
      tInput.value = r.times?.[day] || '';
      const tHint = document.createElement('small');
      tHint.textContent = formatTimePeriod(r.times?.[day]);
      tInput.onchange = e => {
        if (!r.times) r.times = {};
        r.times[day] = e.target.value;
        tHint.textContent = formatTimePeriod(e.target.value);
      };
      timeBox.append(tInput, tHint);
      head.append(strong, timeBox);

      const chips = document.createElement('div');
      chips.className = 'spt-routine-chips';
      const daySubjects = r.days?.[day] || [];
      if (!daySubjects.length) {
        const off = document.createElement('small');
        off.className = 'muted';
        off.textContent = 'ছুটির দিন / কোনো বিষয় নেই';
        chips.appendChild(off);
      } else {
        daySubjects.forEach((subj, idx) => {
          const chip = document.createElement('span');
          chip.className = 'spt-routine-chip';
          chip.textContent = subj + ' ';
          const rm = document.createElement('button');
          rm.type = 'button';
          rm.textContent = '×';
          rm.setAttribute('aria-label', `${subj} সরান`);
          rm.onclick = () => {
            r.days[day].splice(idx, 1);
            renderBody();
          };
          chip.appendChild(rm);
          chips.appendChild(chip);
        });
      }

      const addRow = document.createElement('div');
      addRow.className = 'spt-routine-add';
      const pick = document.createElement('select');
      pick.className = 'spt-input';
      const ph = document.createElement('option');
      ph.value = '';
      ph.textContent = 'বই / বিষয় বেছে নিন…';
      pick.appendChild(ph);
      subjectSuggestions.forEach(s => {
        const opt = document.createElement('option');
        opt.value = s.name;
        opt.textContent = s.source ? `${s.name} (${s.source})` : s.name;
        pick.appendChild(opt);
      });
      pick.onchange = e => {
        if (!e.target.value) return;
        if (!r.days[day]) r.days[day] = [];
        r.days[day].push(e.target.value);
        e.target.value = '';
        renderBody();
      };

      const customIn = document.createElement('input');
      customIn.className = 'spt-input';
      customIn.placeholder = 'বা নিজের বিষয়…';
      const addCustom = () => {
        const val = customIn.value.trim();
        if (!val) return;
        if (!r.days[day]) r.days[day] = [];
        r.days[day].push(val);
        customIn.value = '';
        renderBody();
      };
      customIn.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); addCustom(); } };
      const addBtn = document.createElement('button');
      addBtn.type = 'button';
      addBtn.className = 'btn';
      addBtn.textContent = '＋';
      addBtn.onclick = addCustom;
      addRow.append(pick, customIn, addBtn);

      card.append(head, chips, addRow);
      daysGrid.appendChild(card);
    });

    const footer = document.createElement('footer');
    footer.className = 'spt-modal-foot';
    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'btn';
    cancelBtn.textContent = 'বাতিল';
    cancelBtn.onclick = close;

    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 'btn primary';
    saveBtn.textContent = '✓ রুটিন সংরক্ষণ করুন';
    saveBtn.onclick = () => {
      draftRoutines.forEach((rt, idx) => {
        rt.name = String(rt.name || '').trim() || `রুটিন ${idx + 1}`;
      });
      store.updateRoutines(() => draftRoutines);
      store.update(draft => { draft.activeRoutineId = selectedId; }, { silent: true });
      store.flush();
      close();
      if (typeof onAfterSave === 'function') onAfterSave(selectedId);
    };
    footer.append(cancelBtn, saveBtn);

    dialog.append(header, topBar, metaGrid, daysGrid, footer);
  }

  renderBody();
  backdrop.appendChild(dialog);
  document.body.appendChild(backdrop);
}
