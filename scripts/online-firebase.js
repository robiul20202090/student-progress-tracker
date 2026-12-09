/* Online teacher sync and guardian portal: local-first data, teacher-approved device access, and no guardian edits. */
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { getFirestore, doc, getDoc, setDoc, onSnapshot, collection, addDoc, serverTimestamp, updateDoc, getDocs, query, where, writeBatch } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import {
  buildGuardianSnapshot,
  downloadOfflineGuardianHtml,
  guardianSafe as safe,
  renderChecklistHtml,
  renderExamsHtml,
  renderProgressHtml,
  renderWeeklyHtml
} from '../js/guardian-report-html.js';

const config = { apiKey: 'AIzaSyD7Qg8QLnIIhmSAyJUQUkDkgjvVH0nfXbo', authDomain: 'educational-progress--v3.firebaseapp.com', projectId: 'educational-progress--v3', storageBucket: 'educational-progress--v3.firebasestorage.app', messagingSenderId: '968211421497', appId: '1:968211421497:web:32e1665aeb6c09b09170e8' };
const app = initializeApp(config);
const auth = getAuth(app);
const db = getFirestore(app);
const ACCESS_INDEX_KEY = 'spt-guardian-access-index-v2';
const PORTAL_LANGUAGE_KEY = 'spt-guardian-locale-v2';
const GUARDIAN_LAST_INVITE_KEY = 'spt-guardian-last-invite-v1';
const SYNC_DIRTY_KEY = 'spt-cloud-local-dirty-v1';
const SYNC_FINGERPRINT_KEY = 'spt-cloud-last-fingerprint-v1';
let user = null;
let syncTimer = null;
let stopTeacherSnapshot = null;
let stopGuardianRequest = null;
let cloudState = { kind: 'offline', message: '', errorCode: '' };

const avatarUrl = student => student?.avatarId ? `assets/avatars/${student.avatarId}.webp` : '';
const displayBuiltIn = (value, lang) => { const raw = String(value ?? ''); if (lang !== 'en') return raw; return ({ 'বাংলা':'Bangla','বাংলা ১ম পত্র':'Bangla Paper 1','বাংলা ২য় পত্র':'Bangla Paper 2','ইংরেজি':'English','ইংরেজি ১ম পত্র':'English Paper 1','ইংরেজি ২য় পত্র':'English Paper 2','গণিত':'Mathematics','উচ্চতর গণিত':'Higher Mathematics','বিজ্ঞান':'Science','পদার্থবিজ্ঞান':'Physics','রসায়ন':'Chemistry','জীববিজ্ঞান':'Biology','তথ্য ও যোগাযোগ প্রযুক্তি':'Information & Communication Technology','কম্পিউটার':'Computer','বাংলাদেশ ও বিশ্বপরিচয়':'Bangladesh & Global Studies','ইতিহাস':'History','ভূগোল':'Geography','অর্থনীতি':'Economics','হিসাববিজ্ঞান':'Accounting','ব্যবসায় উদ্যোগ':'Business Entrepreneurship','কৃষিশিক্ষা':'Agricultural Studies','গার্হস্থ্য বিজ্ঞান':'Home Science','চারু ও কারুকলা':'Arts & Crafts','শারীরিক শিক্ষা':'Physical Education','আরবি ১ম পত্র':'Arabic Paper 1','আরবি ২য় পত্র':'Arabic Paper 2','কুরআন মাজীদ ও তাজভীদ':'Quran Majid & Tajweed','ইসলাম ও নৈতিক শিক্ষা':'Islam & Moral Education','পুনরালোচনা':'Revision','শনিবার':'Saturday','রবিবার':'Sunday','সোমবার':'Monday','মঙ্গলবার':'Tuesday','বুধবার':'Wednesday','বৃহস্পতিবার':'Thursday','শুক্রবার':'Friday','জানুয়ারি':'January','ফেব্রুয়ারি':'February','মার্চ':'March','এপ্রিল':'April','মে':'May','জুন':'June','জুলাই':'July','আগস্ট':'August','সেপ্টেম্বর':'September','অক্টোবর':'October','নভেম্বর':'November','ডিসেম্বর':'December' })[raw] || raw; };
const concernLabels = (tags, lang) => {
  const labels = {
    'homework-not-done': ['হোমওয়ার্ক হয়নি', 'Homework not done'], 'homework-partial': ['হোমওয়ার্ক আংশিক', 'Homework partly done'],
    'attention-none': ['মনোযোগ নেই', 'No attention'], 'attention-partial': ['আংশিক মনোযোগ', 'Partial attention'],
    'progress-none': ['অগ্রগতি হয়নি', 'No progress'], 'progress-partial': ['আংশিক অগ্রগতি', 'Partial progress']
  };
  return (tags || []).filter(tag => tag !== 'homework-not-assigned').map(tag => labels[tag]?.[lang === 'en' ? 1 : 0] || tag);
};
const scoreLabel = (score, lang) => {
  if (score === null || score === undefined || score === '') return '—';
  const numeric = Number(score);
  const words = lang === 'en' ? (numeric <= 1 ? 'Needs attention' : numeric <= 3 ? 'Fair' : 'Good') : (numeric <= 1 ? 'আরও মনোযোগ প্রয়োজন' : numeric <= 3 ? 'মোটামুটি' : 'ভালো');
  return `${numeric}/5 · ${words}`;
};
const extractRoutines = raw => (Array.isArray(raw) ? raw : Array.isArray(raw?.routines) ? raw.routines : null);

function publicSnapshot(studentId) {
  return buildGuardianSnapshot(studentId, full());
}

function contactFooter(lang = portalLocale()) { return `<footer class="guardian-contact-note">${lang === 'en' ? 'The latest information is shown from the teacher’s saved online update.' : 'সর্বশেষ তথ্য শিক্ষকের সংরক্ষিত অনলাইন আপডেট থেকে দেখানো হচ্ছে।'}</footer>`; }
function checklistHtml(snapshot, lang) { return renderChecklistHtml(snapshot, lang, t(lang, 'noData')); }
function progressHtml(snapshot, lang) { return renderProgressHtml(snapshot, lang, t(lang, 'noData')); }
function routineHtml(snapshot, lang) {
  const space = snapshot.workspace || {}, routine = (space.routines || []).find(item => item.id === space.activeRoutineId) || (space.routines || [])[0];
  if (!routine) return `<p class="guardian-empty">${t(lang, 'noData')}</p>`;
  return `<article class="guardian-routine-card"><h3>${safe(routine.name)}</h3><div class="guardian-routine-grid">${Object.entries(routine.days || {}).map(([day, subjects]) => `<div><b>${safe(displayBuiltIn(day, lang))}</b><span>${(subjects || []).map(subject => safe(displayBuiltIn(subject, lang))).join(' · ') || '—'}</span></div>`).join('')}</div></article>`;
}
function examsHtml(snapshot, lang) { return renderExamsHtml(snapshot, lang, t(lang, 'noData')); }
function weeklyHtml(snapshot, monthId, weekKey, lang) { return renderWeeklyHtml(snapshot, monthId, weekKey, lang, t(lang, 'week'), t(lang, 'noData')); }
function updateCards(snapshot, token, seen, lang) {
  const updates = snapshot.updates || [];
  if (!updates.length) return `<p class="guardian-update-clear">${t(lang, 'clear')}</p>`;
  return updates.map(update => `<article class="guardian-alert ${seen.includes(update.id) ? 'seen' : 'unseen'}" data-update-id="${safe(update.id)}" data-month="${safe(update.monthId)}" data-week="${safe(update.weekKey)}"><div><p>${safe(displayBuiltIn(update.day, lang))} · ${safe(displayBuiltIn(update.subject, lang))}</p><h3>${t(lang, 'concern')}</h3><div class="guardian-alert-tags">${concernLabels(update.tags, lang).map(label => `<span>${safe(label)}</span>`).join('')}</div>${update.note ? `<p class="guardian-alert-note">${safe(update.note)}</p>` : ''}</div><button type="button" data-open-week="${safe(update.id)}">${t(lang, 'openReport')}</button></article>`).join('');
}
function accessIndex() { try { return JSON.parse(localStorage.getItem(ACCESS_INDEX_KEY) || '[]'); } catch { return []; } }
function saveAccessIndex(items) { localStorage.setItem(ACCESS_INDEX_KEY, JSON.stringify(items)); }
function seenUpdates(token) { try { return JSON.parse(localStorage.getItem(`spt-guardian-seen-${token}`) || '[]'); } catch { return []; } }
function saveSeen(token, updates) { localStorage.setItem(`spt-guardian-seen-${token}`, JSON.stringify([...new Set(updates)])); }
function portalLocale() { return localStorage.getItem(PORTAL_LANGUAGE_KEY) === 'en' ? 'en' : 'bn'; }
function setPortalLocale(next) { localStorage.setItem(PORTAL_LANGUAGE_KEY, next); }

async function markUpdateSeen(token, updateId) {
  const current = seenUpdates(token); if (current.includes(updateId)) return;
  saveSeen(token, [...current, updateId]);
  try { await addDoc(collection(db, 'guardianViews', token, 'items'), { openedAt: serverTimestamp(), updateId }); } catch (error) { console.error(error); }
}
async function loadDeviceAccess() {
  const index = accessIndex(); const valid = [];
  for (const item of index) { try { const snap = await getDoc(doc(db, 'guardianAccess', item.token)); if (snap.exists()) valid.push({ ...item, record: snap.data() }); } catch (_) {} }
  if (valid.length !== index.length) saveAccessIndex(valid.map(({ inviteId, token }) => ({ inviteId, token })));
  return valid;
}
function portalShell() {
  const appRoot = document.querySelector('#app'); if (appRoot) { const startup = document.createElement('section'); startup.id = 'startup'; startup.hidden = true; appRoot.replaceChildren(startup); } document.querySelector('.guardian-portal')?.remove();
  const shell = document.createElement('main'); shell.className = 'guardian-portal'; document.body.append(shell); return shell;
}
async function renderGuardianHub() {
  const shell = portalShell(), lang = portalLocale(), access = await loadDeviceAccess();
  shell.innerHTML = `<section class="guardian-portal-card"><header class="guardian-portal-top"><div><p class="portal-kicker">${t(lang, 'viewOnly')}</p><h1>${t(lang, 'children')}</h1><p>${t(lang, 'privacy')}</p></div><div class="language-choice-wrap"><button class="language-choice ${lang === 'bn' ? 'active' : ''}" data-portal-language="bn">বাংলা</button><button class="language-choice ${lang === 'en' ? 'active' : ''}" data-portal-language="en">EN</button></div></header><section class="guardian-child-grid">${access.length ? access.map(({ token, record }) => { const student = record.snapshot?.student || {}, unseen = (record.snapshot?.updates || []).filter(update => !seenUpdates(token).includes(update.id)).length; return `<button class="guardian-child-card" data-open-child="${safe(token)}"><img src="${safe(avatarUrl(student))}" alt="" onerror="this.remove()"><div><p>${safe([student.school, student.grade, student.group].filter(Boolean).join(' · '))}</p><h2>${safe(student.name || '—')}</h2><div class="guardian-subject-tags">${(student.subjects || []).slice(0, 3).map(subject => `<span>${safe(subject)}</span>`).join('')}${(student.subjects || []).length > 3 ? `<span>+${student.subjects.length - 3}</span>` : ''}</div><small>${t(lang, 'latest')}: ${safe(dateText(record.updatedAt || record.snapshot?.updatedAt, lang))}</small></div>${unseen ? `<b class="guardian-unread-badge">${unseen} ${t(lang, 'newUpdate')}</b>` : ''}</button>`; }).join('') : `<p class="guardian-empty">${t(lang, 'noAccess')}</p>`}</section>${contactFooter()}</section>`;
  shell.querySelectorAll('[data-portal-language]').forEach(button => button.onclick = () => { setPortalLocale(button.dataset.portalLanguage); renderGuardianHub(); });
  shell.querySelectorAll('[data-open-child]').forEach(button => button.onclick = async () => { const entry = access.find(item => item.token === button.dataset.openChild); if (entry) renderGuardianWorkspace(entry.token, entry.record); });
}
function renderGuardianWorkspace(token, record, options = {}) {
  const shell = document.querySelector('.guardian-portal'); if (!shell) return;
  const previewMode = Boolean(options.previewMode);
  const previewStudentId = options.studentId || record?.snapshot?.student?.id || '';
  const lang = portalLocale(), snapshot = record.snapshot || {}, months = snapshot.workspace?.months || [], selected = { month: snapshot.workspace?.activeMonthId || months[months.length - 1]?.id || '', week: '' };
  const initialMonth = months.find(item => item.id === selected.month) || months[months.length - 1]; selected.month = initialMonth?.id || ''; selected.week = initialMonth?.weeks?.[initialMonth.weeks.length - 1] || '';
  let view = 'weekly';
  const draw = () => {
    const student = snapshot.student || {}, month = months.find(item => item.id === selected.month) || months[0], seen = seenUpdates(token), updates = snapshot.updates || [];
    const panels = { weekly: weeklyHtml(snapshot, selected.month, selected.week, lang), routine: routineHtml(snapshot, lang), checklist: checklistHtml(snapshot, lang), progress: progressHtml(snapshot, lang), exams: examsHtml(snapshot, lang) };
    const previewBanner = previewMode ? `<div class="guardian-preview-ribbon"><span>🧪 ${lang === 'en' ? `Guardian Preview (${snapshot.sourceVersion || 'local'}) — read-only parent view` : `অভিভাবক ভিউ প্রিভিউ (${snapshot.sourceVersion || 'স্থানীয়'}) — পিতামাতা ঠিক এই স্ক্রিনটি দেখতে পাবেন`}</span><div style="display:flex;gap:6px;flex-wrap:wrap"><button type="button" class="mini-add" data-preview-download="${safe(previewStudentId)}">📄 HTML ডাউনলোড</button><button type="button" class="btn teal" data-preview-exit>← শিক্ষক ড্যাশবোর্ডে ফিরুন</button></div></div>` : '';
    shell.innerHTML = `<section class="guardian-portal-card guardian-workspace">${previewBanner}<header class="guardian-workspace-head"><button class="guardian-back" type="button" data-back-children>← ${previewMode ? (lang === 'en' ? 'Exit guardian preview' : 'প্রিভিউ বন্ধ করুন') : t(lang, 'back')}</button><div class="guardian-portal-top"><div class="guardian-identity">${avatarUrl(student) ? `<img src="${safe(avatarUrl(student))}" alt="">` : ''}<div><p class="portal-kicker">${t(lang, 'viewOnly')}</p><h1>${safe(student.name || '—')}</h1><p>${safe([student.school, student.grade ? `শ্রেণি ${student.grade}` : '', student.group].filter(Boolean).join(' · '))}</p><small>${t(lang, 'latest')}: ${safe(dateText(record.updatedAt || snapshot.updatedAt, lang))}</small></div></div><div class="language-choice-wrap"><button class="language-choice ${lang === 'bn' ? 'active' : ''}" data-portal-language="bn">বাংলা</button><button class="language-choice ${lang === 'en' ? 'active' : ''}" data-portal-language="en">EN</button></div></div><p class="guardian-readonly-chip">${t(lang, 'privacy')}</p></header><section class="guardian-update-section"><header><div><p>${t(lang, 'updates')}</p><h2>${t(lang, 'concern')}</h2></div><small>${updates.filter(update => !seen.includes(update.id)).length} ${t(lang, 'newUpdate')}</small></header>${updateCards(snapshot, token, seen, lang)}</section><nav class="guardian-report-tabs" aria-label="Guardian report sections">${[['weekly', t(lang, 'weekly')], ['routine', t(lang, 'routine')], ['checklist', t(lang, 'checklist')], ['progress', t(lang, 'progress')], ['exams', t(lang, 'exams')]].map(([id, label]) => `<button class="${view === id ? 'active' : ''}" data-guardian-view="${id}">${label}</button>`).join('')}</nav><section class="guardian-workspace-panel">${view === 'weekly' ? `<div class="guardian-history-controls"><label>${t(lang, 'month')}<select data-guardian-month>${months.map(item => `<option value="${safe(item.id)}" ${item.id === month?.id ? 'selected' : ''}>${safe(displayBuiltIn(item.name, lang))}</option>`).join('')}</select></label><label>${t(lang, 'week')}<select data-guardian-week>${(month?.weeks || []).map((key, index) => `<option value="${safe(key)}" ${key === selected.week ? 'selected' : ''}>${t(lang, 'week')} ${index + 1}</option>`).join('')}</select></label></div>` : ''}${panels[view]}</section>${contactFooter(lang)}</section>`;
    const exitPreview = () => {
      if (options.backUrl) { location.href = options.backUrl; return; }
      shell.remove();
      const u = new URL(location.href);
      u.searchParams.delete('previewGuardian');
      history.replaceState(null, '', u);
    };
    shell.querySelector('[data-preview-exit]')?.addEventListener('click', exitPreview);
    shell.querySelector('[data-preview-download]')?.addEventListener('click', () => {
      if (previewStudentId) downloadOfflineGuardianHtml(previewStudentId, lang);
    });
    shell.querySelector('[data-back-children]').onclick = () => (previewMode ? exitPreview() : renderGuardianHub());
    shell.querySelectorAll('[data-portal-language]').forEach(button => button.onclick = () => { setPortalLocale(button.dataset.portalLanguage); renderGuardianWorkspace(token, record, options); });
    shell.querySelectorAll('[data-guardian-view]').forEach(button => button.onclick = () => { view = button.dataset.guardianView; draw(); });
    shell.querySelector('[data-guardian-month]')?.addEventListener('change', event => { selected.month = event.target.value; const found = months.find(item => item.id === selected.month); selected.week = found?.weeks?.[found.weeks.length - 1] || ''; draw(); });
    shell.querySelector('[data-guardian-week]')?.addEventListener('change', event => { selected.week = event.target.value; draw(); });
    shell.querySelectorAll('[data-open-week]').forEach(button => button.onclick = async () => { const update = updates.find(item => item.id === button.dataset.openWeek); if (!update) return; if (!previewMode) await markUpdateSeen(token, update.id); selected.month = update.monthId; selected.week = update.weekKey; view = 'weekly'; draw(); });
  };
  draw();
}

function previewGuardian(studentId, backUrl = '') {
  const snap = buildGuardianSnapshot(studentId, full());
  if (!snap) {
    toast(teacherLocale() === 'en' ? 'Open or add a weekly/checklist record first to preview Guardian view.' : 'অভিভাবক ভিউ দেখতে আগে এই শিক্ষার্থীর কর্মক্ষেত্র খুলুন বা অন্তত একটি পাঠ লিখুন।', 'error');
    return false;
  }
  portalShell();
  renderGuardianWorkspace(`preview-${studentId}`, { updatedAt: snap.updatedAt, snapshot: snap }, { previewMode: true, studentId, backUrl });
  return true;
}

const roomUrl = inviteIdVal => `${new URL('./', location.href).href}?guardianInvite=${encodeURIComponent(inviteIdVal)}`;
async function createOrGetRoom(studentId) {
  if (!user) throw new Error('sign-in-required');
  const dash = dashboard();
  const state = dash?.getState?.();
  const st = (state?.students || []).find(s => s.id === studentId);
  if (!st) throw new Error('student-not-found');
  if (st.room?.inviteId) return roomUrl(st.room.inviteId);
  const newInviteId = randomId('i');
  const code = String(Math.floor(1e5 + Math.random() * 9e5));
  await setDoc(doc(db, 'guardianInvites', newInviteId), { ownerUid: user.uid, studentId, active: true, createdAt: serverTimestamp(), code });
  st.room = { inviteId: newInviteId, code, active: true, createdAt: Date.now() };
  dash.setState(state);
  await push();
  return roomUrl(newInviteId);
}
async function guardianPortal(inviteId) {
  const shell = portalShell();
  localStorage.setItem(GUARDIAN_LAST_INVITE_KEY, inviteId);
  const direct = accessIndex().find(item => item.inviteId === inviteId);
  if (direct) { try { const access = await getDoc(doc(db, 'guardianAccess', direct.token)); if (access.exists() && access.data()?.inviteId === inviteId) return renderGuardianWorkspace(direct.token, access.data()); } catch (_) {} }
  const lang = portalLocale();
  shell.innerHTML = `<section class="guardian-portal-card"><header class="guardian-portal-top"><div><p class="portal-kicker">${t(lang, 'room')}</p><h1>${lang === 'en' ? 'Student guardian access' : 'শিক্ষার্থী অভিভাবক প্রবেশ'}</h1></div><div class="language-choice-wrap"><button class="language-choice ${lang === 'bn' ? 'active' : ''}" data-portal-language="bn">বাংলা</button><button class="language-choice ${lang === 'en' ? 'active' : ''}" data-portal-language="en">EN</button></div></header><div id="guardianPortalContent"></div>${contactFooter()}</section>`;
  shell.querySelectorAll('[data-portal-language]').forEach(button => button.onclick = () => { setPortalLocale(button.dataset.portalLanguage); guardianPortal(inviteId); });
  const outlet = shell.querySelector('#guardianPortalContent'); let invite;
  try { const snap = await getDoc(doc(db, 'guardianInvites', inviteId)); invite = snap.exists() ? snap.data() : null; } catch (error) { console.error(error); }
  if (!invite?.active) { localStorage.removeItem(GUARDIAN_LAST_INVITE_KEY); outlet.innerHTML = `<p class="guardian-warning">${t(lang, 'noAccess')}</p>`; return; }
  const requestKey = `spt-guardian-request-${inviteId}`;
  const requestId = localStorage.getItem(requestKey);
  if (!requestId) {
    outlet.innerHTML = `<p>${lang === 'en' ? 'Request access to this read-only student workspace.' : 'এই শুধুমাত্র দেখার শিক্ষার্থী কর্মক্ষেত্রের অনুমতি চান।'}</p><p class="guardian-warning">${t(lang, 'help')}</p><label>${t(lang, 'name')}<input id="guardianName" maxlength="80" autocomplete="name"></label><label>${lang === 'en' ? 'Relationship (optional)' : 'সম্পর্ক (ঐচ্ছিক)'}<select id="guardianRelationship"><option value="">${lang === 'en' ? 'Not specified' : 'উল্লেখ নেই'}</option><option value="mother">${lang === 'en' ? 'Mother' : 'মা'}</option><option value="father">${lang === 'en' ? 'Father' : 'বাবা'}</option><option value="guardian">${lang === 'en' ? 'Guardian' : 'অভিভাবক'}</option><option value="other">${lang === 'en' ? 'Other' : 'অন্যান্য'}</option></select></label><button class="btn teal" id="guardianRequest">${t(lang, 'request')}</button>`;
    outlet.querySelector('#guardianRequest').onclick = async () => { try { const guardianName = outlet.querySelector('#guardianName').value.trim(), relationship = outlet.querySelector('#guardianRelationship').value; if (!guardianName) return; const ref = await addDoc(collection(db, 'guardianRequests', inviteId, 'items'), { guardianName, relationship, state: 'pending', requestedAt: serverTimestamp() }); localStorage.setItem(requestKey, ref.id); guardianPortal(inviteId); } catch (error) { console.error(error); alert(lang === 'en' ? 'Could not send request. Please try again.' : 'অনুরোধ পাঠানো যায়নি। আবার চেষ্টা করুন।'); } };
    return;
  }
  outlet.innerHTML = `<p class="guardian-warning">${t(lang, 'pending')}</p>`;
  stopGuardianRequest?.();
  stopGuardianRequest = onSnapshot(doc(db, 'guardianRequests', inviteId, 'items', requestId), async snap => {
    try {
      const request = snap.data(); if (!request) return;
      if (request.state === 'rejected' || request.state === 'revoked') { outlet.innerHTML = `<p class="guardian-warning">${t(lang, 'rejected')}</p>`; return; }
      if (request.state === 'approved' && request.accessToken) { const access = await getDoc(doc(db, 'guardianAccess', request.accessToken)); if (!access.exists()) return; const all = accessIndex().filter(item => item.inviteId !== inviteId); saveAccessIndex([...all, { inviteId, token: request.accessToken }]); stopGuardianRequest?.(); renderGuardianWorkspace(request.accessToken, access.data()); }
    } catch (error) { console.error(error); }
  }, error => console.error(error));
}

async function pushGuardianSnapshots() {
  if (!user) return;
  const access = await getDocs(query(collection(db, 'guardianAccess'), where('ownerUid', '==', user.uid)));
  if (access.empty) return;
  const batch = writeBatch(db); access.docs.forEach(item => { const current = item.data(), snapshot = publicSnapshot(current.studentId); if (snapshot) batch.update(item.ref, { snapshot, updatedAt: serverTimestamp() }); }); await batch.commit();
}
async function approveGuardianRequest(inviteId, requestId) {
  if (!user) return;
  try {
    const inviteSnap = await getDoc(doc(db, 'guardianInvites', inviteId)), invite = inviteSnap.data();
    if (!invite || invite.ownerUid !== user.uid) return;
    const token = randomId('g'), batch = writeBatch(db), requestRef = doc(db, 'guardianRequests', inviteId, 'items', requestId);
    batch.set(doc(db, 'guardianAccess', token), { ownerUid: user.uid, studentId: invite.studentId, inviteId, requestId, snapshot: publicSnapshot(invite.studentId), createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    batch.update(requestRef, { state: 'approved', accessToken: token, approvedAt: serverTimestamp() }); await batch.commit(); toast(teacherLocale() === 'en' ? 'Guardian request approved.' : 'অভিভাবকের অনুরোধ অনুমোদন হয়েছে।'); guardianManager();
  } catch (error) { console.error(error); toast(teacherLocale() === 'en' ? 'Could not approve request.' : 'অনুরোধ অনুমোদন করা যায়নি।', 'error'); }
}
async function rejectGuardianRequest(inviteId, requestId) { if (!user) return; try { await updateDoc(doc(db, 'guardianRequests', inviteId, 'items', requestId), { state: 'rejected', rejectedAt: serverTimestamp() }); guardianManager(); } catch (error) { console.error(error); toast(teacherLocale() === 'en' ? 'Action failed.' : 'কাজটি সম্পন্ন হয়নি।', 'error'); } }
async function revokeGuardianAccess(inviteId, requestId, token) { if (!user) return; try { const batch = writeBatch(db); if (token) batch.delete(doc(db, 'guardianAccess', token)); batch.update(doc(db, 'guardianRequests', inviteId, 'items', requestId), { state: 'revoked', revokedAt: serverTimestamp(), accessToken: null }); await batch.commit(); guardianManager(); } catch (error) { console.error(error); toast(teacherLocale() === 'en' ? 'Could not revoke device.' : 'ডিভাইস বাতিল করা যায়নি।', 'error'); } }
async function endGuardianRoom(inviteId, studentId) {
  if (!user || !confirm(teacherLocale() === 'en' ? 'End this guardian room and remove all approved devices?' : 'এই অভিভাবক রুম শেষ করে সব অনুমোদিত ডিভাইস বাতিল করবেন?')) return;
  try {
    const access = await getDocs(query(collection(db, 'guardianAccess'), where('ownerUid', '==', user.uid))), batch = writeBatch(db);
    batch.update(doc(db, 'guardianInvites', inviteId), { active: false, endedAt: serverTimestamp() }); access.docs.filter(item => item.data().inviteId === inviteId).forEach(item => batch.delete(item.ref)); await batch.commit();
    const state = dashboard()?.getState?.(), student = state?.students?.find(item => item.id === studentId); if (student) { student.room = null; dashboard().setState(state); } guardianManager();
  } catch (error) { console.error(error); toast(teacherLocale() === 'en' ? 'Could not end guardian room.' : 'অভিভাবক রুম শেষ করা যায়নি।', 'error'); }
}
async function guardianManager() {
  const target = document.querySelector('#appMain'); if (!target || !user) return;
  target.querySelector('#onlineGuardianManager')?.remove(); const state = dashboard()?.getState?.(), rooms = (state?.students || []).filter(student => student.room?.inviteId); if (!rooms.length) return;
  const panel = document.createElement('section'); panel.id = 'onlineGuardianManager'; panel.className = 'surface-panel online-guardian-manager'; const chunks = [], pending = [];
  for (const student of rooms) { const inviteId = student.room.inviteId; try { const requestSnap = await getDocs(collection(db, 'guardianRequests', inviteId, 'items')); const rows = requestSnap.docs.map(item => ({ id: item.id, ...item.data() })); pending.push(...rows.filter(row => row.state === 'pending').map(row => ({ ...row, studentName: student.name }))); chunks.push(`<article class="guardian-report-row"><strong>${safe(student.name)}</strong><small> · ${safe(student.room.code || '')}</small><div class="guardian-card-actions"><button class="mini-add" data-end-room="${safe(inviteId)}" data-student="${safe(student.id)}">রুম শেষ করুন</button></div>${rows.length ? rows.map(row => `<div class="request-row"><span>${safe((row.guardianName || '?').slice(0, 2))}</span><div><strong>${safe(row.guardianName || '—')}</strong><small>${safe([row.relationship, row.state || 'pending'].filter(Boolean).join(' · '))}</small></div>${row.state === 'pending' ? `<button class="mini-add" data-approve="${safe(inviteId)}" data-request="${safe(row.id)}">অনুমোদন</button><button class="mini-add" data-reject="${safe(inviteId)}" data-request="${safe(row.id)}">বাতিল</button>` : row.state === 'approved' ? `<button class="mini-add" data-revoke="${safe(inviteId)}" data-request="${safe(row.id)}" data-token="${safe(row.accessToken || '')}">ডিভাইস বাতিল</button>` : ''}</div>`).join('') : '<p class="guardian-empty">এখনও কোনো অভিভাবক অনুরোধ নেই।</p>'}</article>`); } catch (error) { console.error(error); } }
  if (target.classList.contains('view-dashboard')) { const card = target.querySelector('.launch-card.ochre .launch-top strong'); if (card) card.textContent = String(pending.length); const summary = target.querySelector('.dashboard-columns > .surface-panel:last-child'); if (summary) summary.innerHTML = `<header><div><p>অভিভাবক</p><h2>অপেক্ষমান অনুরোধ</h2></div><button class="text-button" data-view="guardians">সব দেখুন →</button></header>${pending.length ? `<div class="request-list">${pending.slice(0, 3).map(row => `<article class="request-row"><span>${safe((row.guardianName || '?').slice(0, 2))}</span><div><strong>${safe(row.guardianName || '—')}</strong><small>${safe(row.studentName || '')}</small></div></article>`).join('')}</div>` : '<div class="empty-state"><strong>কোনো অপেক্ষমান অনুরোধ নেই</strong><p>নতুন অনুরোধ এলে এখানে দেখা যাবে।</p></div>'}`; }
  if (!target.classList.contains('view-guardians')) return;
  panel.innerHTML = `<header><div><p>অনলাইন অভিভাবক অনুমতি</p><h2>শিক্ষার্থীভিত্তিক অনুমোদন</h2></div></header>${chunks.join('')}`; target.querySelector('.dashboard-contact')?.before(panel);
  panel.querySelectorAll('[data-approve]').forEach(button => button.onclick = () => approveGuardianRequest(button.dataset.approve, button.dataset.request));
  panel.querySelectorAll('[data-reject]').forEach(button => button.onclick = () => rejectGuardianRequest(button.dataset.reject, button.dataset.request));
  panel.querySelectorAll('[data-revoke]').forEach(button => button.onclick = () => revokeGuardianAccess(button.dataset.revoke, button.dataset.request, button.dataset.token));
  panel.querySelectorAll('[data-end-room]').forEach(button => button.onclick = () => endGuardianRoom(button.dataset.endRoom, button.dataset.student));
}
function cloudCopy() { const lang = teacherLocale(), email = user?.email || ''; if (!user) return { title: lang === 'en' ? 'Cloud not connected' : 'ক্লাউড সংযুক্ত নয়', detail: lang === 'en' ? 'Sign in with Google' : 'Google দিয়ে সাইন-ইন' }; if (cloudState.kind === 'ok') return { title: lang === 'en' ? 'Cloud synced' : 'ক্লাউড সিঙ্ক হয়েছে', detail: email }; if (cloudState.kind === 'wait') return { title: lang === 'en' ? 'Saving to cloud…' : 'ক্লাউডে সংরক্ষণ হচ্ছে…', detail: email }; if (cloudState.errorCode === 'permission-denied') return { title: lang === 'en' ? 'Cloud permission problem' : 'ক্লাউড অনুমতি সমস্যা', detail: email || (lang === 'en' ? 'Local data remains available' : 'স্থানীয় তথ্য ব্যবহার করা যাবে') }; return { title: lang === 'en' ? 'Cloud sync failed' : 'ক্লাউড সিঙ্ক হয়নি', detail: email || (lang === 'en' ? 'Local data remains available' : 'স্থানীয় তথ্য ব্যবহার করা যাবে') }; }
function renderCloudControl() { const mount = document.querySelector('#headerCloudSlot'); if (!mount) return; const copy = cloudCopy(), kind = cloudState.kind, icon = `<span class="cloud-icon-status ${kind}" aria-hidden="true"><svg viewBox="0 0 48 36" focusable="false"><path d="M14.5 29.5h20.3a8.2 8.2 0 0 0 1.2-16.3A12.5 12.5 0 0 0 12.2 16a6.8 6.8 0 0 0 2.3 13.5Z"/></svg><i class="cloud-dot"></i></span>`; mount.innerHTML = `<button class="profile-chip cloud-status-button cloud-status-${kind}" type="button" data-online-auth title="${safe(copy.title)}" aria-label="${safe(`${copy.title}. ${copy.detail}`)}">${icon}<div class="cloud-status-copy"><strong>${safe(copy.title)}</strong><small class="cloud-email">${safe(copy.detail)}</small></div></button>`; mount.querySelector('[data-online-auth]').onclick = () => { if (!user) { signIn(); return; } if (confirm(teacherLocale() === 'en' ? 'Do you want to log out from cloud sync?' : 'আপনি কি ক্লাউড সিঙ্ক থেকে লগ আউট করতে চান?')) signOut(auth); }; }
function refreshGuardianRoomButtons() { const ready = Boolean(user && cloudState.kind === 'ok'); document.querySelectorAll('[data-guardian-room]').forEach(button => { button.disabled = !ready; button.textContent = ready ? t(teacherLocale(), 'room') : 'ক্লাউড সিঙ্ক প্রয়োজন'; button.title = ready ? '' : 'আগে Google সাইন-ইন ও ক্লাউড সিঙ্ক সম্পন্ন করুন'; }); }
function decorate() { renderCloudControl(); refreshGuardianRoomButtons(); }
function setStatus(kind, text = '', errorCode = '') { cloudState = { kind, message: text, errorCode }; document.querySelectorAll('.online-status').forEach(element => { element.className = `online-status ${kind}`; element.textContent = text || cloudCopy().title; }); renderCloudControl(); refreshGuardianRoomButtons(); }
function syncError(error) { const code = String(error?.code || '').replace(/^firestore\//, ''); return code === 'permission-denied' ? 'permission-denied' : code; }
const stableData = value => {
  if (Array.isArray(value)) return value.map(stableData);
  if (value && typeof value === 'object') return Object.keys(value).sort().reduce((out, key) => { if (key !== 'exportedAt') out[key] = stableData(value[key]); return out; }, {});
  return value;
};
const fingerprint = value => JSON.stringify(stableData(value || {}));
const markLocalDirty = () => localStorage.setItem(SYNC_DIRTY_KEY, '1');
const clearLocalDirty = () => localStorage.removeItem(SYNC_DIRTY_KEY);
const localIsDirty = () => localStorage.getItem(SYNC_DIRTY_KEY) === '1';
const downloadCloudBackup = remote => {
  if (!remote) return false;
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([JSON.stringify(remote, null, 2)], { type: 'application/json' }));
  link.download = `student-progress-cloud-before-local-upload-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  return true;
};
const downloadLocalBackup = () => {
  const payload = full();
  if (!payload) return false;
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }));
  link.download = `student-progress-local-before-cloud-replace-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  return true;
};
const applyCloudPayload = remote => {
  dashboard().setState(remote.dashboard);
  Object.entries(remote.workspaces || {}).forEach(([id, data]) => localStorage.setItem(workspaceKey(id), JSON.stringify(data)));
  Object.entries(remote.workspacesNext || {}).forEach(([id, data]) => localStorage.setItem(workspaceNextKey(id), JSON.stringify(data)));
  if (remote.routines !== undefined && remote.routines !== null) localStorage.setItem(ROUTINES_V1_KEY, JSON.stringify(remote.routines));
  if (remote.routinesNext !== undefined && remote.routinesNext !== null) localStorage.setItem(ROUTINES_V2_KEY, JSON.stringify(remote.routinesNext));
  if (remote.relationalDB !== undefined && remote.relationalDB !== null) {
    localStorage.setItem(RELATIONAL_DB_KEY, JSON.stringify(remote.relationalDB));
    localStorage.setItem('scholastic-ledger.relational-db.force-mirror', '1');
  }
  if (remote.changedMarker !== undefined && remote.changedMarker !== null) localStorage.setItem(WORKSPACE_CHANGED_KEY, JSON.stringify(remote.changedMarker));
  localStorage.setItem(SYNC_FINGERPRINT_KEY, fingerprint(remote));
  localStorage.setItem(LAST_CLOUD_SYNC_AT_KEY, String(Date.now()));
  clearLocalDirty();
};
async function push() { if (!user || !dashboard()) return; const payload = full(); if (!payload) return; try { await setDoc(doc(db, 'teachers', user.uid, 'snapshots', 'current'), { ownerUid: user.uid, savedAt: new Date().toISOString(), payload }); await pushGuardianSnapshots(); localStorage.setItem(SYNC_FINGERPRINT_KEY, fingerprint(payload)); localStorage.setItem(LAST_CLOUD_SYNC_AT_KEY, String(Date.now())); clearLocalDirty(); setStatus('ok', t(teacherLocale(), 'synced')); } catch (error) { console.error(error); markLocalDirty(); const code = syncError(error); setStatus('err', t(teacherLocale(), 'failed'), code); toast(code === 'permission-denied' ? (teacherLocale() === 'en' ? 'Cloud permission was denied. Local data is still safe on this device.' : 'ক্লাউড অনুমতি পাওয়া যায়নি। স্থানীয় তথ্য এই ডিভাইসে নিরাপদে আছে।') : (teacherLocale() === 'en' ? 'Cloud sync failed. Local data is still available.' : 'ক্লাউড সিঙ্ক হয়নি। স্থানীয় তথ্য ব্যবহার করা যাবে।'), 'error'); } }
function queue() { markLocalDirty(); if (!user) return; clearTimeout(syncTimer); setStatus('wait', t(teacherLocale(), 'saving')); syncTimer = setTimeout(push, 1200); }
const hasTeacherData = payload => Boolean(
  (payload?.dashboard?.students || []).length ||
  (payload?.dashboard?.batches || []).length ||
  (payload?.dashboard?.trash || []).length ||
  Object.keys(payload?.workspaces || {}).length ||
  Object.keys(payload?.workspacesNext || {}).length ||
  (payload?.routines || []).length ||
  (extractRoutines(payload?.routinesNext) || []).length
);
function checkCrossPageWorkspaceChange() {
  try {
    const marker = JSON.parse(localStorage.getItem(WORKSPACE_CHANGED_KEY) || 'null');
    const lastSyncAt = Number(localStorage.getItem(LAST_CLOUD_SYNC_AT_KEY) || 0);
    if (marker?.at && Number(marker.at) > lastSyncAt) markLocalDirty();
  } catch { /* ignore */ }
}
async function syncOnLogin() {
  if (!user) return;
  checkCrossPageWorkspaceChange();
  const reference = doc(db, 'teachers', user.uid, 'snapshots', 'current');
  setStatus('wait', t(teacherLocale(), 'saving'));
  try {
    const remoteSnap = await getDoc(reference);
    const local = full();
    const remote = remoteSnap.exists() ? remoteSnap.data()?.payload : null;
    if (remote && hasTeacherData(remote) && local && hasTeacherData(local)) {
      const localFingerprint = fingerprint(local);
      const remoteFingerprint = fingerprint(remote);
      const baseFingerprint = localStorage.getItem(SYNC_FINGERPRINT_KEY) || '';
      if (localFingerprint === remoteFingerprint) {
        localStorage.setItem(SYNC_FINGERPRINT_KEY, localFingerprint);
        clearLocalDirty();
      } else if (baseFingerprint && remoteFingerprint === baseFingerprint) {
        // Cloud has not changed since the last sync, so this device holds the newer work (for example edits made inside the student workspace page).
        // Upload it automatically. No popup, and nothing on this device is replaced.
        await push();
      } else {
        // The cloud copy changed since the last sync. Never guess: ask, with clear wording. Backups are downloaded before anything is replaced.
        const localChanged = !baseFingerprint || localFingerprint !== baseFingerprint;
        const en = teacherLocale() === 'en';
        const useCloud = confirm(localChanged
          ? (en
            ? 'This device and the cloud both have different data.\n\nOK = bring the cloud data to this device (a backup of this device is downloaded first).\nCancel = keep this device data and upload it to the cloud (a backup of the cloud copy is downloaded first).'
            : 'এই ডিভাইস ও ক্লাউড—দুই জায়গাতেই আলাদা তথ্য আছে।\n\nঠিক আছে = ক্লাউডের তথ্য এই ডিভাইসে আনুন (আগে এই ডিভাইসের ব্যাকআপ ডাউনলোড হবে)।\nবাতিল = এই ডিভাইসের তথ্য রাখুন ও ক্লাউডে আপলোড করুন (আগে ক্লাউডের ব্যাকআপ ডাউনলোড হবে)।')
          : (en
            ? 'The cloud has newer data, and this device has no changes since the last sync.\n\nOK = bring the cloud data to this device (a backup of this device is downloaded first).\nCancel = leave this device as it is.'
            : 'ক্লাউডে নতুন তথ্য আছে, আর শেষ সিঙ্কের পর এই ডিভাইসে কোনো পরিবর্তন হয়নি।\n\nঠিক আছে = ক্লাউডের তথ্য এই ডিভাইসে আনুন (আগে এই ডিভাইসের ব্যাকআপ ডাউনলোড হবে)।\nবাতিল = এই ডিভাইস যেমন আছে তেমনই থাকবে।'));
        if (useCloud) {
          downloadLocalBackup();
          applyCloudPayload(remote);
        } else if (localChanged) {
          downloadCloudBackup(remote);
          await push();
        }
      }
    } else if (remote && hasTeacherData(remote) && (!local || !hasTeacherData(local))) {
      applyCloudPayload(remote);
      toast(teacherLocale() === 'en' ? 'Cloud backup restored to this browser.' : 'ক্লাউড ব্যাকআপ এই ব্রাউজারে পুনরুদ্ধার হয়েছে।');
    } else if ((!remote || !hasTeacherData(remote)) && local && hasTeacherData(local)) {
      await push();
    }
    stopTeacherSnapshot?.();
    stopTeacherSnapshot = onSnapshot(reference, () => {}, error => { console.error(error); setStatus('err', t(teacherLocale(), 'failed'), syncError(error)); });
    if (cloudState.kind !== 'err') setStatus('ok', t(teacherLocale(), 'synced'));
  } catch (error) {
    console.error(error);
    const code = syncError(error);
    setStatus('err', t(teacherLocale(), 'failed'), code);
    toast(code === 'permission-denied' ? (teacherLocale() === 'en' ? 'Firebase denied this account’s cloud access. Check the published Firestore rules and project.' : 'Firebase এই অ্যাকাউন্টের ক্লাউড অনুমতি দেয়নি। Firestore Rules ও প্রকল্প যাচাই করুন।') : (teacherLocale() === 'en' ? 'Cloud sync could not start.' : 'ক্লাউড সিঙ্ক শুরু করা যায়নি।'), 'error');
  }
}

// Google is the only supported cloud provider. A function declaration (not a const) is used so
// the header control and the entry gate can both reach it regardless of evaluation order.
async function signIn() {
  const isNative = Boolean(globalThis.Capacitor?.isNativePlatform?.() || globalThis.__TAURI_INTERNALS__ || globalThis.__TAURI__);
  if (isNative) {
    toast(teacherLocale() === 'en' ? 'Packaged app uses local offline storage first; native OAuth bridge is configured at build time.' : 'প্যাকেজড অ্যাপে স্থানীয় স্টোরেজ সক্রিয় আছে; নেটিভ Google সাইন-ইন আলাদা বিল্ড অ্যাডাপ্টারে যুক্ত হবে।', 'error');
    return;
  }
  try {
    await signInWithPopup(auth, new GoogleAuthProvider());
  } catch (error) {
    console.error('Google sign-in failed', error);
    const code = String(error?.code || '').replace(/^auth\//, '');
    // Closing the Google window is a normal user choice, not a sync failure.
    if (code === 'popup-closed-by-user' || code === 'cancelled-popup-request' || code === 'user-cancelled') { setStatus('offline'); return; }
    setStatus('err', t(teacherLocale(), 'failed'), code);
    toast(code === 'unauthorized-domain' ? (teacherLocale() === 'en' ? 'This site address is not authorised in Firebase Authentication.' : 'এই সাইট ঠিকানাটি Firebase Authentication-এ অনুমোদিত নয়।') : code === 'popup-blocked' ? (teacherLocale() === 'en' ? 'The browser blocked the Google sign-in window. Allow pop-ups and try again.' : 'ব্রাউজার Google সাইন-ইন উইন্ডো আটকে দিয়েছে। পপ-আপ অনুমতি দিয়ে আবার চেষ্টা করুন।') : (teacherLocale() === 'en' ? 'Google sign-in could not be completed. Local data is still safe on this device.' : 'Google সাইন-ইন সম্পন্ন হয়নি। স্থানীয় তথ্য এই ডিভাইসে নিরাপদে আছে।'), 'error');
  }
}

const urlParams = new URLSearchParams(location.search);
const inviteId = urlParams.get('guardianInvite');
const previewStudentId = urlParams.get('previewGuardian');
const previewBackUrl = urlParams.get('from') || '';

const resumeGuardian = async () => {
  if (user || inviteId || previewStudentId) return;
  const rememberedInvite = localStorage.getItem(GUARDIAN_LAST_INVITE_KEY);
  if (rememberedInvite) return guardianPortal(rememberedInvite);
  const access = await loadDeviceAccess();
  if (access.length === 1) renderGuardianWorkspace(access[0].token, access[0].record);
  else if (access.length > 1) renderGuardianHub();
};

window.SPTGuardianWorkspace = {
  createOrGetRoom,
  roomUrl,
  signedIn: () => Boolean(user)
};

// Publish the public bridge before registering callbacks so a callback error cannot hide the API.
window.SPTOnline = {
  queue,
  signIn,
  signedIn: () => Boolean(user),
  createOrGetRoom,
  previewGuardian,
  downloadOfflineGuardianHtml,
  approveGuardianRequest,
  rejectGuardianRequest,
  revokeGuardianAccess,
  endGuardianRoom
};

// Guardian entry or explicit local preview must win over teacher boot.
if (previewStudentId) {
  setTimeout(() => {
    const ok = previewGuardian(previewStudentId, previewBackUrl);
    if (!ok) {
      const shell = portalShell();
      shell.innerHTML = '<section class="guardian-portal-card"><h1>প্রিভিউ তৈরি করা যায়নি</h1><p>প্রথমে শিক্ষার্থীর কর্মক্ষেত্র একবার খুলুন বা একটি সাপ্তাহিক/চেকলিস্ট তথ্য যোগ করুন।</p><p><button type="button" class="btn teal" onclick="history.back()">ফিরে যান</button></p></section>';
    }
  }, 50);
} else if (inviteId) {
  Promise.resolve(guardianPortal(inviteId)).catch(error => {
    console.error('Guardian entry failed', error);
    const shell = document.querySelector('.guardian-portal');
    if (shell) shell.innerHTML = '<section class="guardian-portal-card"><h1>Guardian access could not open</h1><p>Please open the complete invitation link again.</p></section>';
  });
}

try {
  onAuthStateChanged(auth, next => {
    try {
      user = next;
      // A Guardian invitation or local preview is independent of teacher sign-in.
      if (inviteId || previewStudentId) return;
      if (!user) cloudState = { kind: 'offline', message: '', errorCode: '' };
      setTimeout(() => {
        decorate();
        if (user) syncOnLogin();
        else Promise.resolve(resumeGuardian()).catch(error => console.error('Resume guardian failed', error));
        guardianManager();
      }, 0);
    } catch (error) {
      console.error('Cloud startup callback failed', error);
      setStatus('err', t(teacherLocale(), 'failed'), 'startup-error');
    }
  });
} catch (error) {
  console.error('Cloud auth listener failed', error);
  setStatus('err', t(teacherLocale(), 'failed'), 'startup-error');
}

window.addEventListener('spt-render', () => {
  setTimeout(() => {
    if (!inviteId) {
      decorate();
      guardianManager();
    }
  }, 0);
});
window.addEventListener('spt-workspace-saved', () => {
  if (!inviteId) queue();
});
