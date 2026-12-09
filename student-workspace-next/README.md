# student-workspace-next (Stage 2 — Mobile Sketch & Relational DB)

The rebuilt student workspace: plain JavaScript ES modules, **no build step**. These files are the source.
The live workspace (`../student-workspace/`) is untouched and keeps serving.

**Open it:** `<app address>/student-workspace-next/` → pick a student (or open `../compare.html` to compare Old vs New side-by-side).

## What exists in Stage 1 + Stage 2
- Shell: header, 4 tabs, language (bn/en), dark mode (design tokens), autosave status, student picker (`curriculum` + `avatar` preserved).
- Data layer: tolerant loader, migration from the old storage keys (old keys are **only read**), validation, durable change marker `spt-workspace-changed-v1`.
- Weekly Report (Stage 2): Mobile day-block sketch view (`34px` sideways sticky labels, 3-column 390px phone fit, floating popovers), Classic table view, Blank/Completed print, canonical `STATUS_TAGS` IDs, per-subject footer isolation, safe Routine Apply, and `CurriculumDB` (`../js/curriculum-db.js`) Auto-Library + Tag History.
- Checklist, Syllabus Progress, Exam Results tabs remain Stage 1 read-only summaries until Stage 3+.

## Storage (does not collide with the old workspace)
- `scholastic-ledger.workspace-next.{studentId}.v2` — record `{schemaVersion, studentId, migration, legacy, data}`
- `scholastic-ledger.teacher-routines-next.v2` — routines (copied from the old global key on first use)
- `scholastic-ledger.relational-db.v1` (+ IndexedDB `spt_relational_db_v1`) — `customLibrary`, `lessonRecords`, `customAliases`, `editionsMeta`
- `spt-workspace-changed-v1` — `{studentId, at, source, schemaVersion}` written on every save
- Never written here: `scholastic-ledger.workspace.{id}.v1`, `scholastic-ledger.teacher-routines.v1`

## Rules for editing these files
- Root `sw.js` fetches `/student-workspace-next/` network-first (`cache: 'no-store'`), and changed modules bump `?v=stage2-2`.
- Insert stored/user text with `textContent`, never `innerHTML`.
- Do not change ids or storage keys without a migration.
