# 📱 Android APK & 💻 Desktop (Windows/macOS) Packaging Architecture

> **Current Phase:** Android-first clean web core inside `main-clone/`, leaving clean adapter boundaries for future Windows & macOS desktop installers without rewriting application logic or data schemas.

---

## 1. Why This Architecture Bridges All Platforms Cleanly

All platform-specific concerns live behind **`js/platform-adapter.js`** and **`js/curriculum-db.js`**:

```text
┌──────────────────────────────────────────────────────────┐
│  UI & Features (index.html, student-workspace-next/)     │
├──────────────────────────────────────────────────────────┤
│  Relational Query & Integrity Layer (js/curriculum-db.js)│
│  Tables: curricula, editions, books, nodes,              │
│          subjectAliases, customLibrary, lessonRecords    │
├──────────────────────┬───────────────────────────────────┤
│  Host Adapter        │ js/platform-adapter.js            │
├──────────────────────┼───────────────────────────────────┤
│  Today (Local/PWA)   │ IndexedDB + localStorage mirror   │
│  Android (.apk)      │ Capacitor 6/7 + SQLite plugin     │
│  Future Win / macOS  │ Tauri 2 (or Electron) + SQLite    │
└──────────────────────┴───────────────────────────────────┘
```

---

## 2. Phase A — Android APK Packaging Plan (Focus Next)

1. **Wrapper Choice:** **Capacitor** (bundles `main-clone/` assets directly inside the `.apk`—works 100% offline with no internet URL dependency unlike TWA).
2. **Pre-Packaging Checklist:**
   * Bundle local fonts (`Hind Siliguri`, `Noto Serif Bengali`, `DM Sans` `.woff2`) into `assets/fonts/` and replace Google Fonts CDN links so offline Android devices render Bengali crisply.
   * Keep Firebase optional (`online-firebase.js`)—replace `signInWithPopup` with `@capacitor-firebase/authentication` native Google Sign-In inside Android builds (`getCapabilities().supportsPopupAuth === false` already guards this).
   * Plug `@capacitor-community/sqlite` into `js/platform-adapter.js` using the exact DDL from `CurriculumDB.exportSQLSchema()`.
   * Wire `globalThis.SPTNativeExport` to Capacitor `Filesystem` + `Share` APIs for 1-tap JSON backup export on Android.
   * Finish rebuilding the remaining 3 tabs (`Checklist`, `Syllabus Progress`, `Exam Results`) + Revision inside `student-workspace-next/` so the APK ships without any dependency on the unmaintained legacy React bundle.

---

## 3. Phase B — Future Windows & macOS Room (Deferred Until Android Is Live)

* **Zero UI Rewrite Needed:** Wrap the exact same static directory with **Tauri 2** (lightweight native WebView, ~5–10 MB installer `.exe`/`.msi`/`.dmg`, matching low RAM/disk standards) or **Electron**.
* **Plugin Points Already Reserved in `js/platform-adapter.js`:**
  * `detectPlatform()` already detects `tauri-desktop` (`window.__TAURI_INTERNALS__`) and `electron-desktop` (`window.SPTDesktop`).
  * `saveExportFile()` already checks `globalThis.SPTNativeExport` so native OS save dialogs can replace browser downloads.
  * Desktop SQLite driver binds directly to the same DDL in `CurriculumDB.exportSQLSchema()`.
* **Desktop Print Bonus:** Windows/macOS WebViews support native `window.print()` PDF export seamlessly for your Blank & Completed sheets.

---

## 4. 2027 NCTB Curriculum Upgrade Workflow (Zero Data Loss)

1. Wait until `nctb.gov.bd` publishes the **2027** textbook index page (~January 2027).
2. Run an automated TOC extractor across the public Google Drive textbook PDFs (`nctb.gov.bd/pages/static-pages/...`) to generate `2027` JSON packs (`general`, `english_version`, `ibtedayee`, `dakhil`).
3. Register new editions (`general-2027`, `ibtedayee-2027`, `dakhil-2027`) in `data/curriculum/index.json` while keeping `ibtedayee-2026` archived—existing student `lessonRecords` retain `topicSnapshot` + `editionYear` and reconcile cleanly via `CurriculumDB.reconcileEdition()`.

