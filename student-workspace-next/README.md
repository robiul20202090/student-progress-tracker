# student-workspace-next (Stage 1 — test version)

The rebuilt student workspace: plain JavaScript ES modules, **no build step**. These files are the source.
The live workspace (`../student-workspace/`) is untouched and keeps serving.

**Open it:** `<app address>/student-workspace-next/` → pick a student. (Or add `?student=<id>&name=…` like the old workspace.)

## What exists in Stage 1
- Shell: header, 4 tabs, language (bn/en), dark mode (design tokens), autosave status, student picker.
- Data layer: tolerant loader, migration from the old storage keys (old keys are **only read**), validation.
- Store: debounced save (420 ms), flush on page hide, durable change marker `spt-workspace-changed-v1`, read-only guard for newer/unreadable records, cross-tab change notice.
- Pure logic ported from the old bundle and differential-tested against it (`js/logic.js`).
- The four tabs only show a read-only summary. Real tabs arrive in later stages.

## Storage (does not collide with the old workspace)
- `scholastic-ledger.workspace-next.{studentId}.v2` — record `{schemaVersion, studentId, migration, legacy, data}`
- `scholastic-ledger.teacher-routines-next.v2` — routines (copied from the old global key on first use)
- `spt-workspace-changed-v1` — `{studentId, at, source, schemaVersion}` written on every save
- Never written here: `scholastic-ledger.workspace.{id}.v1`, `scholastic-ledger.teacher-routines.v1`

## Rules for editing these files
- Every relative import and asset tag carries `?v=stage1-1`. Change it everywhere together when you change a file, because the root service worker caches runtime files cache-first. A release also needs the root `sw.js` `CACHE_NAME` bumped.
- Insert stored/user text with `textContent`, never `innerHTML`.
- Do not change ids or storage keys without a migration.
