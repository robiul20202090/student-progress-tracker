# Student Progress Tracker — Working Scratchpad

> **Purpose:** Single operational workbench for tracking tasks, local environment details, Firebase instructions, decisions, and progress during development sessions.

---

## 1. Local Environment & Server Details

* **Working Directory (Clone):** `F:\app latest\anothr one\main-clone` *(frozen original preserved at `F:\app latest\anothr one\main`)*
* **Local HTTP Server:** Running via `powershell -File .\server.ps1 -Port 8000`
* **Localhost URLs:**
  * Hostname: `http://localhost:8000/`
  * Loopback IP: `http://127.0.0.1:8000/`
* **Local Network (LAN) IPv4:** `192.168.0.189`
  * LAN Port: `8000` (Direct LAN URL: `http://192.168.0.189:8000/`)
* **Verified Endpoints:**
  * Root Dashboard: `http://localhost:8000/`
  * Student Workspace: `http://localhost:8000/student-workspace/`
  * Dashboard Scripts: `http://localhost:8000/scripts/dashboard-v5.js`

---

## 2. Firebase Protocol & Rules of Engagement

> [!IMPORTANT]
> **Strict Rule:** The AI agent does **not** touch Firebase directly. All Firebase Console actions, authentication settings, and rule deployments are handled manually by the teacher/owner.
> The agent will only provide clear, verified instructions for the teacher to copy/paste or configure.

### A. Firebase Authorized Domains (OAuth Level)
In **Firebase Console → Authentication → Settings → Authorized domains**:
* `localhost`
* `127.0.0.1`
* `192.168.0.189`
*(You have already added `localhost` and `127.0.0.1` here — this part is correct!)*

### B. Google Cloud API Key Restrictions (API Gateway Level — Cause of the 403 Error)
The error in your screenshot:
`GET https://identitytoolkit.googleapis.com/... 403 (Forbidden)`
`Firebase: Error (auth/requests-from-referer-http://localhost:8000-are-blocked.)`

This error is **not** from Firebase Auth Authorized Domains; it comes from **HTTP Referrer Restrictions on the Google Cloud API Key**.
To fix this:
1. Open **Google Cloud Console Credentials**:
   `https://console.cloud.google.com/apis/credentials?project=educational-progress--v3`
2. Under **API Keys**, click your active key:
   `AIzaSyD7Qg8QLnIIhmSAyJUQUkDkgjvVH0nfXbo` (often named "Browser key" or "Web API Key").
3. Scroll to **Set application restrictions** → **Websites (HTTP referrers)**.
4. Under **Website restrictions**, add:
   * `http://localhost:8000/*`
   * `http://127.0.0.1:8000/*`
   * `http://localhost/*`
   *(Or temporarily set application restrictions to "None" for local development).*
5. Click **Save** and wait 1–2 minutes for Google Cloud to propagate the change.

---

## 3. Comprehensive Project History & Package Ledger (from D:\)

### Chronological Timeline Across Agents & Versions
* **Pre-October 2026 (Live Base):** Original Student Progress Tracker on GitHub Pages. Teacher dashboard in vanilla JS; `student-workspace/` compiled in React/Vite (uncompiled source lost/unrecoverable).
* **Oct 2–4, 2026 (Problem Intake & Decision Gathering):** 
  * Real phone testing identified Problem 1 (cloud popup data overwrite), Problem 4 (fee keystroke redirect), Problem 2 (IME composition bug), and Problem 3 (Syllabus mobile overflow).
  * Manus confirmed no original React source exists.
  * Over 110 decisions recorded regarding NCTB tree format, 45 deletion/trash rules, and teaching/revision flow.
* **Oct 5, 2026 (Release 1 — Shipped & Live):** 
  * Problem 1 & Problem 4 fixed. Service worker cache reload fixed (`v31-release1-fresh-install`). Live on GitHub.
* **Oct 5, 2026 (Stage 1 Rebuild):** 
  * Clean-room vanilla JS scaffold created (`student-workspace-next/`) to rebuild `student-workspace` without React. Packaged in `stage1-student-workspace-next.zip`.
* **Oct 7, 2026 (Release 2 — Phone Fixes):** 
  * `release2.zip` prepared. Fixes Syllabus Progress mobile overflow and Batch Monthly Fee card width. Verified GO by Master Agent Claude, awaiting live upload.
* **Oct 7–9, 2026 (Curriculum Data Spec):** 
  * Detailed NCTB Ibtedayee Classes 1–5 specification authored.
* **Oct 10, 2026 (Manus AI Release 3 + Curriculum Pipeline + Picker):** 
  * Built complete Node converter (`tools/build-curriculum.mjs`), class JSONs (`data/curriculum/ibtedayee/class-1.json` to `5.json`), `REVIEW-QUEUE.md`, `tools/known-issues.json`, and `tests/curriculum.test.mjs`.
  * Built Release 3 data safety in root scripts (v2 routines and student-workspace-next keys included in backup/restore/cloud).
  * Built `curriculum-picker.js` directly into the existing compiled `student-workspace/` (giving a "সিলেবাস থেকে" topic picker button in the weekly report).
  * Packaged into `student-progress-tracker-release3-curriculum-picker.zip` in `D:\app latest\manus new\`.
* **Oct 11–12, 2026 (Master Handoff 2):** 
  * Claude Master Agent compiled problem ledger (23 problems: 6 done, 1 delivered awaiting upload, 16 open) in `D:\app latest\hadoff 2\Student-Progress-Tracker-MASTER-HANDOFF.md`.
* **Oct 14, 2026 (Current Session — Local Setup & Verification):** 
  * Workspace `d:\app latest\anothr one\main` upgraded locally to **Release 2** (`v32-release2-phone-fixes`) + **Release 3 Data Safety** + **Smart Curriculum Topic Picker (Solution 1)**.
  * Verified local server serving updated endpoints: `styles/phone-fixes.css`, `student-workspace/phone-fix.css`, `student-workspace/curriculum-picker.js`, `data/curriculum/ibtedayee/*.json` (all 200 OK).
  * Firebase Google sign-in unblocked by teacher updating API key referrer restrictions.
  * Integrated **Option B**:
    * Added `curriculum` field to Student creation form and `student()` normalizer.
    * Added **Edit Student (শিক্ষার্থী সম্পাদনা)** screen to update name, gender, class, curriculum, school, teacher, notes, and subjects.
    * Routine keys (`scholastic-ledger.teacher-routines.v1`) and `v2` keys backed up and restored.
  * Integrated **Option C (Solution 1 — Smart Auto-Detect)**:
    * Tap "সিলেবাস থেকে" on any row: automatically identifies the student's class and subject from the row, opening directly to that book's lessons.
    * Search filter input to type and quickly find lessons.
    * "বই বা শ্রেণি পরিবর্তন" toggle link to switch class or book for exceptions.
    * Clicking a topic writes it into the topic box and triggers auto-save.

---

## 4. Package & Archive Map on D:\

| Package / Folder | Location | Contents & Purpose | State |
|---|---|---|---|
| **Active Workspace** | `D:\app latest\anothr one\main` | Release 2 + Release 3 Root Safety + Smart Curriculum Picker | **Active Local Testbed on Port 8000** |
| **`release2.zip`** | `D:\app latest\anothr one\`, `D:\download` | 6 files: Syllabus mobile stack + Fee card width fix | Integrated & Verified |
| **`curriculum-release.zip`** | `D:\app latest\anothr one\` | Classes 1–5 NCTB JSONs, parser tools, fixtures, tests | Integrated into `data/curriculum/` |
| **`stage1-student-workspace-next.zip`** | `D:\app latest\anothr one\`, `D:\app\apla` | Clean-room vanilla JS student workspace base | Verified, safe parallel folder |
| **`student-progress-tracker-release3-curriculum-picker.zip`** | `D:\app latest\manus new\` | Manus delivery base | Sourced and adapted with Smart Picker (Solution 1) |
| **Master Handoffs** | `D:\app latest\hadoff 2\`, `D:\app latest\handof\` | Complete 476-line problem ledger, architecture, and roadmaps | Ground truth reference |

---

## 5. Master Roadmap & Testing Guide for Teacher
### Testing Verification Results (Completed Oct 14, 2026):
* [x] **Release 2 Phone Fixes:** Tested and verified on mobile viewport.
* [x] **Release 3 Edit Student & Curriculum Model:** Tested and verified.
* [x] **Smart Curriculum Picker (Solution 1):** Tested and confirmed working smoothly by the teacher!

---

## 6. Master Agent Handoff & Persistence

* For any new chat session or fresh agent, reference:
  * [PROJECT-STATE-HANDOFF.md](file:///d:/app%20latest/anothr%20one/main/PROJECT-STATE-HANDOFF.md)
  * [SCRATCHPAD.md](file:///d:/app%20latest/anothr%20one/main/SCRATCHPAD.md)

---

## 8. Mobile Weekly Report Design Intake (Oct 14, 2026)

* **Artifacts Preserved:**
  * Sketch: `docs/design/weekly-mobile-format-sketch.jpg` (verified: header is **শনিবার**)
  * Brief: `docs/design/Weekly-Report-Mobile-Format-Brief.md`
* **Internal Resolution on Open Questions:**
  * **Q2 (First rating label):** Resolved internally → **একাডেমিক (Academic)** (app standard: একাডেমিক, হোমওয়ার্ক, মনোযোগ).
  * **Q3 (Date row):** Resolved internally → **Weekday + Calendar Date** (e.g. "শনিবার · ১২ অক্টোবর").
  * **Q7 (Rating input):** Resolved internally → Tap number box opens compact 0–5 stepper/popover, bar updates automatically.
  * **Q8 (Responsiveness):** Resolved internally → Mobile viewport gets new vertical day-block cards; desktop maintains responsive layout.
  * **Q9 (Print):** Resolved internally → Existing print layouts remain untouched.
  * **Q10 (Batch class sheet):** Resolved internally → Out of scope for this task.
* **Q1 (What are the Tags):** Resolved by Teacher →
  * The chips under the topic are **Syllabus Sub-topics / Sections** (e.g., `4.1`, `4.2`, `অনুশীলনী ৩.১`), populated from curriculum or teacher input.
  * Tied to future Tag Indexing: clicking a tag reveals all dates it was taught.
  * **Status Tags (পড়া শিখেছে, এইচডব্লিউ করেনি)**: Also preserved, but kept separate from sub-topic tags to avoid clutter.
* **Q4 (Status & Day Controls Placement):** Resolved by Teacher (Option 1) →
  * Status tags, teacher comments, and guardian notify reside in a dedicated **Day Card Footer** beneath the subject columns.
  * Keeps the main grid clean and prevents button crowding on mobile phones.
* **Q5 (Days with >3 subjects):** Resolved by Teacher (Option A) →
  * Left label column (`Date, Subject, Topic, Acade...`) stays frozen/sticky on the left.
  * Subject columns swipe horizontally within the day card without overflowing the page.
* **View Switcher Requirement:**
  * Modern View (sketch) and Classic View (table) both live together with a top toggle.
  * Shared data model: editing one immediately updates the other, zero data loss.
* **Timing Integration Requirement:**
  * Support Unified Time (one continuous session for all subjects of the day) in the Day Header, plus fallback to individual subject times.
* **Status & Safety Rollback (Oct 14, 2026 - Critical Directive):**
  * **Traditional Workspace 100% Restored & Sealed:**
    * Removed all injected buttons, banners, and routing changes from `student-workspace/index.html`, `student-workspace/curriculum-picker.js`, `student-workspace/sw.js`, root `index.html`, root `sw.js`, and `scripts/dashboard-v5.js`.
    * All 9 traditional files verified 100% byte-for-byte identical to `backup-release2-and-smartpicker-verified.zip`.
    * Zero touch rule reaffirmed: The traditional workspace is sacred and will never be modified.
  * **Teacher Feedback on New Mobile Sketch View (`student-workspace-next/`):**
    * Concept is welcomed ("at least it's good"), but reported: *"Many things is collapsing with each another, okay. So many things need again reconsideration."*
    * Teacher directive: Don't touch the traditional workspace; refine the new view purely inside `student-workspace-next/`; ask questions **one at a time**.
  * **Current Focus (Dec 2026 — `main-clone`):**
    * **Target Evolution:** Android-first installable app (Capacitor-ready modular core + IndexedDB/SQLite schema) with architectural room reserved for future Windows/macOS wrappers (`docs/ANDROID-AND-DESKTOP-ROADMAP.md`).
    * **Built in `main-clone`:** Relational Curriculum/Auto-Library DB (`js/curriculum-db.js`), Platform Adapter (`js/platform-adapter.js`), Data Explorer & Self-Test Lab (`data-explorer.html`), Old vs New Comparison Hub (`compare.html`), Cloud Sync `v2`/routines restore fix (`online-firebase.js`), 30-day Soft-Delete Trash (`dashboard-v5.js`, `batch-workspace.js`), and rebuilt 390px Mobile Weekly Report + Auto-Library Picker (`student-workspace-next/`).
    * **2027 Curriculum Waiting Plan:** Verified `https://nctb.gov.bd/` (`HTTP 200`, public Google Drive PDFs) still lists 2026 books only; wait for Jan 2027 official books and auto-extract TOCs into `2027` edition packs while Auto-Library covers immediate teaching.
    * **Localhost Preview (`main-clone`):** `http://localhost:8000/` | `http://localhost:8000/compare.html` | `http://localhost:8000/data-explorer.html` | `http://localhost:8000/student-workspace-next/`.








