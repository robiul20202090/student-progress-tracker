# 📌 Student Progress Tracker — Master Project State & Agent Handoff

> **Use this file whenever starting a new chat, restarting the IDE, or handing off to any AI agent.**
> If this is a new conversation or a new agent, simply paste:
> `Read D:\app latest\anothr one\main\PROJECT-STATE-HANDOFF.md and SCRATCHPAD.md to get 100% context and resume our next step.`

---

## 1. Project Identity & Critical Rules of Engagement

* **Project:** Student Progress Tracker (শিক্ষার্থীর অগ্রগতি)
* **Type:** Bengali-first, local-first offline PWA for teachers and tutors in Bangladesh.
* **Active Working Directory (Clone):** `F:\app latest\anothr one\main-clone` *(frozen original preserved at `F:\app latest\anothr one\main`)*
* **Local HTTP Server:** `powershell -NoProfile -ExecutionPolicy Bypass -File .\server.ps1 -Port 8000`
* **Localhost URLs:** 
  * `http://localhost:8000/` (Root Dashboard)
  * `http://localhost:8000/student-workspace/` (Student Workspace)
  * LAN: `http://192.168.0.189:8000/`

### ⚠️ Non-Negotiable Standing Rules for AI Agents:
1. **ZERO TOUCH OF GITHUB OR FIREBASE:**
   * The AI agent MUST NEVER attempt to directly connect to, deploy to, or authenticate with GitHub or Firebase.
   * All GitHub commits/uploads and Firebase Console actions are performed manually by the teacher.
   * The agent provides verified local files and clear, step-by-step instructions only.
2. **ONE QUESTION AT A TIME:**
   * Never overwhelm the teacher with multiple open decisions at once.
   * Present one decision at a time with pros, cons, and a clear recommendation.
3. **CHANGED FILES ONLY (ASSET SAFETY):**
   * Never overwrite or package binary avatar webp files (`assets/avatars/male-*.webp`, `female-*.webp`) or brand logos. Deliver changed code/text files only.
4. **LOCAL-FIRST VERIFICATION:**
   * Always verify code locally and ensure HTTP 200 responses before advising the teacher to upload.

---

## 2. Physical File Locations on Your PC (Hard Drive)

**Your changes are 100% saved on your computer's physical disk (`D:\`), NOT inside AI memory or the cloud.** Even if the chat hangs, closes, or is deleted, all the following files are permanently on your hard drive:

| File Path | Description / Changes |
|---|---|
| `D:\app latest\anothr one\main\student-workspace\curriculum-picker.js` | **Smart Topic Picker (Solution 1):** Auto-detects student class and row subject, opens directly to book lessons, instant search filter, override book link. |
| `D:\app latest\anothr one\main\student-workspace\curriculum-picker.css` | Modal styling, search bar, list styling, animations for topic picker. |
| `D:\app latest\anothr one\main\student-workspace\index.html` | Injects picker script, CSS, phone-fix.css, service worker bump. |
| `D:\app latest\anothr one\main\student-workspace\sw.js` | Cache version `scholastic-ledger-workspace-v16-release3-curriculum-picker`. |
| `D:\app latest\anothr one\main\student-workspace\phone-fix.css` | **Release 2:** Fixes Syllabus Progress mobile table overflow into responsive stacked cards. |
| `D:\app latest\anothr one\main\scripts\dashboard-v5.js` | **Release 3:** Adds `curriculum` field to student model & Add Student form; adds full **Edit Student (শিক্ষার্থী সম্পাদনা)** modal; backs up and restores v1 and v2 teacher routines. |
| `D:\app latest\anothr one\main\index.html` | Script and CSS version bumps, cache-busting query strings. |
| `D:\app latest\anothr one\main\sw.js` | Cache version `student-progress-offline-v33-release3-data-safety`. |
| `D:\app latest\anothr one\main\styles\phone-fixes.css` | **Release 2:** Fixes Batch Monthly Fee card overflow on mobile screens. |
| `D:\app latest\anothr one\main\data\curriculum\ibtedayee\class-1.json` to `class-5.json` | NCTB Ibtedayee Madrashah curriculum database (Classes 1–5). |
| `D:\app latest\anothr one\main\server.ps1` | Native PowerShell HTTP server (no Python/Node required). |
| `D:\app latest\anothr one\main\SCRATCHPAD.md` | Complete chronological development scratchpad and verified decision history. |

---

## 3. What Has Been Completed & Verified (Current Milestone)

* [x] **Release 1 (Shipped & Live on GitHub Pages):** Problem 1 (cloud popup data overwrite) and Problem 4 (fee keystroke redirect) fixed.
* [x] **Release 2 (Phone Fixes — Verified Locally):**
  * Syllabus Progress mobile table overflow fixed via `student-workspace/phone-fix.css`.
  * Batch Monthly Fee card width fixed via `styles/phone-fixes.css`.
  * Both verified by the teacher on local server.
* [x] **Release 3 Data Safety (Verified Locally):**
  * `curriculum` ('madrasa', 'general', 'english_version') added to student model.
  * **Edit Student (শিক্ষার্থী সম্পাদনা)** modal implemented and working.
  * Routine keys (`scholastic-ledger.teacher-routines.v1` and `v2`) safely included in cloud/local exports and restores.
* [x] **Option C — Smart Topic Picker (Solution 1 — Verified Locally):**
  * Opens directly to the student's class and subject book per Master Handoff Section 9.12.
  * Tested and confirmed working smoothly by the teacher!
* [x] **Stage 2 Screens — Mobile Weekly Report & Relational Data Ecosystem (Built inside `main-clone`):**
  * **Relational Data & Query Engine (`js/curriculum-db.js` + `js/platform-adapter.js`):** Normalized 7-table architecture (`curricula`, `editions`, `books`, `nodes`, `subjectAliases`, `customLibrary`, `lessonRecords`) persisted in IndexedDB + `localStorage` mirror (`scholastic-ledger.relational-db.v1`), supporting Madrasa/General/English Version Classes 1–10, year-versioned editions (`2026`/`2027`/`2028`), SQLite DDL export, and platform adapters for future Android APK (Capacitor) & Desktop (Tauri/Electron).
  * **Data Library & Query Lab (`data-explorer.html`):** Visual query console, Auto-Library tester, SQLite DDL viewer, and built-in self-test runner.
  * **Cloud Sync & Soft-Delete Trash (`scripts/online-firebase.js`, `scripts/dashboard-v5.js`, `scripts/batch-workspace.js`):** Fixed cloud restore to preserve `v2` workspaces, `v1`/`v2` routines, and `relationalDB`; added 30-day soft-delete Trash for students & batches.
  * **Mobile Weekly Report Overhaul (`student-workspace-next/`):** Rebuilt vertical day-block view matching the sketch (`34px` sideways sticky labels, `3`-subject fit at `390px` phones, floating non-clipped rating/status/tag-history popovers, canonical status IDs, per-subject isolation, Blank/Completed print, and Auto-Library picker).
  * **Old vs. New Comparison (`compare.html`):** Side-by-side desktop (`390px` toggle) & 1-tap mobile switcher with safe `v2` sandbox and 1-click "Sync Old → New".
  * **Android & Desktop Roadmap:** Documented in `docs/ANDROID-AND-DESKTOP-ROADMAP.md`.

---


## 4. Why Antigravity UI Hangs / Spins (And How to Fix It)

### The Reason:
When a chat session runs for a long time with many file views, tool outputs, terminal logs, and uploaded images/audio, the chat history log (`transcript.jsonl`) reaches thousands of lines. When you restart the IDE or re-open the chat, Antigravity attempts to render this entire massive DOM tree at once. This causes the UI renderer to freeze or spin indefinitely ("loading and loading").

### How to Fix / Overcome:
1. **Quick UI Reload:** Press `Ctrl + Shift + P` in Antigravity, type `Developer: Reload Window`, and press Enter. This restarts the UI renderer without losing files.
2. **Start a Fresh Chat at Every Major Milestone:** 
   * This is the recommended industry best practice.
   * Because you have this **`PROJECT-STATE-HANDOFF.md`** file, you do not need to keep a bloated 500-message chat alive!
   * Whenever a chat becomes slow, simply click **New Chat (+)** and say:
     > *"Please read `D:\app latest\anothr one\main\PROJECT-STATE-HANDOFF.md` and resume our next step."*
   * The new agent will instantly have 100% full memory and context in less than 2 seconds, without any lag!

---

## 5. Active Design Intake (Mobile Weekly Report — Teacher's Sketch)

* **Source Files:**
  * Hand-drawn sketch: `docs/design/weekly-mobile-format-sketch.jpg` (copied from Downloads)
  * Design brief: `docs/design/Weekly-Report-Mobile-Format-Brief.md` (copied from Downloads)
* **Design Concept:**
  * Replaces wide desktop table on phone with **vertical day blocks (শনিবার, রবিবার...)**.
  * Fixed sideways/stacked label column on left: `Date`, `Subject`, `Topic`, `Acade.`, `H.W`, `Atten.`.
  * Subjects run as columns across (`বাংলা`, `গণিত`, `English`).
  * **Topic & Sub-topic Chips (Confirmed by Teacher):**
    * The chips directly under the topic lines represent **Syllabus Sub-topics / Sections** (e.g., `4.1`, `4.2`, `অনুশীলনী ৩.১`, etc.).
    * Auto-populated from curriculum database when available + teacher can add/type custom sub-tags.
    * Designed for future Tag Indexing: tapping a sub-topic tag like `4.1` will show all past dates/days it was practiced (e.g., `রবিবার, ১২ অক্টোবর ২০২৬`).
  * **Status Tags & Day Controls (Confirmed by Teacher — Option 1):**
    * Positioned in a clean **Day Card Footer** directly beneath each day's subject columns.
    * Keeps the subject grid strictly focused on Topic & Ratings without button collisions.
    * Contains per-subject status tags (e.g., *"পড়া শিখেছে"*, *"এইচডব্লিউ বাকি"*), teacher's overall day comment box, and guardian notification switch.
  * **Coexistence & View Switcher (Confirmed by Teacher):**
    * Modern Mobile View (from sketch) and Classic Table View coexist side-by-side with a toggle at the top (`[ 📱 আধুনিক ভিউ | 📄 ক্লাসিক ভিউ ]`).
    * Both share the exact same underlying data model — zero data loss, bidirectional instant synchronization.
  * **Timing Integration (Confirmed by Teacher):**
    * Supports both Unified Time (single continuous session for all subjects of that day, e.g. `বিকাল ৪:০০ - ৫:৩০`) displayed prominently in the Day Header, and Individual Time per subject displayed below the subject name.
  * **Dashboard & Workspace Seamless Routing:**
    * Every student card on the dashboard features a direct **`[ 📱 নতুন ভিউ ]`** button that opens `student-workspace-next/` directly.
    * The legacy `student-workspace/` includes a top banner and floating button to transition to `student-workspace-next/`.
    * Cache bumped to v34 in root and v17 in workspace.
---




## 6. Immediate Next Steps / Roadmap

1. **GitHub Release Preparation:**
   * Package only the changed text/code files (preserving binary avatars) into a clean zip or upload folder for the teacher to push to GitHub Pages.
   * Provide exact commit/upload instructions.
2. **Weekly Report Mobile Redesign & Screens Package (student-workspace-next):**
   * Finalize the open design questions from the sketch (one at a time with teacher).
   * Implement in vanilla JS clean-room workspace (`student-workspace-next/`).

