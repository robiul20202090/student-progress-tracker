# Weekly Report — new mobile-friendly format (teacher's sketch)
**Project:** Student Progress Tracker · **Screen:** individual student workspace → Weekly Report tab
**Source:** a hand-drawn sketch by the teacher: `weekly-mobile-format-sketch.jpg` (the labels in the left column are written sideways). **Written by:** the master agent, from the sketch and the teacher's spoken explanation.
**Status:** DESIGN INTENT, partly unconfirmed. Everything under "What the sketch shows" is read directly from the drawing. Everything under "Open questions" is **not decided** — **do not invent answers; ask the teacher.**

---

## 1. Why this exists
Today the Weekly Report is a wide table: **one row per subject**, with 8 columns (day, time, subject, today's topic, three ratings, status). It is hard to use on a phone. The teacher wants the same information in a **format that fits a phone**, by turning the table on its side: **one block per day, the subjects as columns, the fields as rows.**

## 2. What the sketch shows (confirmed reading)
One block, for one day (the sketch shows **রবিবার**, Sunday). A narrow label column on the left names each row once, so the cells do not repeat labels.

```
┌────┬───────────────────────────────────────────────────┐
│    │                    রবিবার                         │  ← DATE row: the day, spanning all columns
│ D  ├───────────────┬─────────────────┬─────────────────┤
│ a  │    বাংলা      │      গণিত       │     English     │  ← SUBJECT row: one column per subject
│ t  ├───────────────┼─────────────────┼─────────────────┤
│ e  │ ┈┈┈┈┈┈┈┈┈┈┈┈ │                 │                 │
│    │ ┈┈┈┈┈┈┈┈┈┈┈┈ │                 │                 │  ← TOPIC row: written lines
│Topic│ (Tag) (Tag) ( ) │                 │                 │     then rounded chips ("Tag")
├────┼───────────────┼─────────────────┼─────────────────┤
│Acad.│ [5] ━━━━━━━━━ │                 │                 │  ← rating row 1: number box + bar
├────┼───────────────┼─────────────────┼─────────────────┤
│ H.W │ [2] ━━━━      │                 │                 │  ← rating row 2
├────┼───────────────┼─────────────────┼─────────────────┤
│Atten│ [ ]           │                 │                 │  ← rating row 3 (empty: not rated yet)
└────┴───────────────┴─────────────────┴─────────────────┘
```
Only the first subject column (বাংলা) is drawn in detail; the other two columns are meant to repeat the same structure.

What each part means (read from the drawing):
1. **Date row** — the day name written once across the top of the block. Seven such blocks stack vertically for a week, in the app's existing order (Saturday first).
2. **Subject row** — one column per subject of that day. The sketch has three subjects (বাংলা, গণিত, English), which matches the routine (most days have three subjects).
3. **Topic row** — a writing area (dashed lines) for today's topic. **Below the lines are rounded chips labelled "Tag"** (two filled, one empty). The teacher will explain tags in a separate message; until then treat a tag as "a small rounded chip attached to the topic".
4. **Three rating rows** — the first label is scribbled and hard to read; the other two read **H.W.** and **Attention** (মনোযোগ). This matches the app's three existing 0–5 ratings: **একাডেমিক, হোমওয়ার্ক, মনোযোগ**. Each rating cell has a **small number box and a bar beside it. The bar is longer for 5 and shorter for 2, and absent for an empty rating** — this is the app's existing rating rail (n/5 of the width), not a new element.
5. **The left label column is written once**, sideways, so each subject column keeps its full width for content.

## 3. How this differs from the current screen
| | Current | Sketch |
|---|---|---|
| Orientation | one row per subject | **one block per day, subjects across** |
| Day | a row group | the block's header row |
| Labels | column headings repeated per table | **left label column, once** |
| Topic | single free-text box | writing area **plus tag chips** |
| Ratings | three columns, each a dropdown + bar | three rows, each a box + bar |
| Status tags, comment, guardian notify | present | **not drawn — see open question 4** |

## 4. Data
No existing stored field needs to change for the rows in the sketch: `day`, `subject` come from the routine; `topic`, `academic`, `homework`, `attention` already exist on every weekly entry. **Tags are new**: if added, they must be an **additive** field on the entry (for example `tags: []`), never renaming or removing an existing field, and the weekly entry must keep loading from the migrated v2 data. Statuses, comment and `notifyGuardian` already exist and must not be lost, whatever the new layout does with them.

## 5. Requirements carried over from the master handoff (not optional)
- **Phone first:** must fit a 390 px phone with **no sideways scrolling of the page and no forced minimum widths** (the old Syllabus Progress screen failed exactly this). Check at 390 px and at 768 px.
- **Dark and light** themes from the colour tokens already in the new workspace; no hard-coded colours.
- **English and Bengali interface text through keys**, not hard-coded strings.
- **Curriculum picker:** tapping the Topic area of a subject column opens the picker **directly on that student's class and that subject's book** (no class or book question), with the existing free-text entry always available as a fallback. Tag chips relate to the picked lesson.
- **Print:** the Weekly Report has a blank/filled print pair (ফাঁকা শিট / সম্পন্ন শিট). Whether print uses this new layout is open question 9; until answered, **keep the existing print layouts working.**
- Must read and write the same v2 data and keep the stage's tests passing; add tests for the new layout at phone width, including the longest realistic topic text and a day with more than three subjects.
- Real student data must never appear in tests or screenshots.

## 6. Open questions — NOT decided (the teacher must answer; do not guess)
1. **What is a "tag"?** Where do tags come from (a fixed list, per subject, from the curriculum, typed by the teacher), can there be many, and what does tapping one do? *(The teacher said they will describe it next.)*
2. The first rating label is scribbled. **Is it Academic (একাডেমিক)?** (Assumed yes.)
3. **Does the Date row show only the weekday, or the weekday plus the calendar date?** (Assumed weekday plus date, because routine dates are already planned.)
4. **Where do the status tags (e.g. "homework not done"), the teacher's comment, "notify guardian" and the day's result ring go?** They are not in the sketch and they matter (guardian notification depends on them).
5. **A day with more than three subjects:** scroll sideways inside the block with the label column fixed, wrap into a second row of columns, or stack the subjects? (Not decided; do not choose.)
6. **The topic area:** is it one free-text box, or can it hold several topics? How does it show a picked curriculum lesson?
7. **How is a rating entered?** (Assumed: tap the number box, choose 0–5.)
8. **Phones only, or every screen size?** And do the week and month selectors stay above the day blocks as today?
9. **Print:** should the printed sheet use this layout too?
10. **The batch monthly class sheet** (subject, today's topic, homework, next class) — does it get the same format? (Out of scope until answered.)

## 7. Where this fits in the build
It is part of the **Weekly Report screen** in the **screens package** (see the master handoff, Section 0.6). The coding agent should not start until questions 1, 4 and 5 are answered, because they change the cell structure.
