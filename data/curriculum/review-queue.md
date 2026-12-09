# Review queue — Ebtedayee curriculum data

dataVersion 2026-10-r1. Nothing here has been changed in the data; these are items for a human to check against the printed book.

Flagged nodes: 44. Known issues listed by hand: 13.

## Known issues (hand-listed)

- **c1-quran-row23-blurry** (class 1, quran-tajweed, 1 node): Source note: row 23's topic was blurry in the screenshot; written from the visible text (low confidence).
- **c2-aqidah-section3-wrong-heading** (class 2, aqidah-fiqh, 1 node): Third section is headed "কিয়ামত ও আখিরাত" but every row under it is about তাহারাত/অজু — probable wrong heading.
- **c2-aqidah-duplicated-word** (class 2, aqidah-fiqh, 1 node): Title repeats a word ("পবিত্রতা ও পবিত্রতা") — probable transcription slip.
- **c2-aqidah-sala-row-incomplete** (class 2, aqidah-fiqh, 1 node): In the সালাত section: a row with no lesson number and no page, titled "আল্লাহর ও দোয়া" — looks incomplete.
- **c2-quran-duplicate-suras** (class 2, quran-tajweed, 4 nodes): Entries 15 and 19 both read "সূরাতুন নাস"; entries 16 and 18 are two spellings of the same sura (probable duplicate).
- **c2-no-structure-lines** (class 2, *, 0 nodes): Class 2 source has no structure lines and no inline marks; the `structure` string of each Class 2 book is derived by the converter (and says so).
- **c3-aqidah-duplicate-lessons** (class 3, aqidah-fiqh, 6 nodes): In the first section পাঠ-১, পাঠ-২ and পাঠ-৩ each appear twice with different topics (6 nodes; ids carry -b suffixes).
- **c3-arabic-sem2-page-order** (class 3, arabic, 3 nodes): Second-semester pages run …65, 66, 67, 95, 93, 94 — probable digit misreads.
- **c3-arabic-semester-jump** (class 3, arabic, 1 node): Page drops from 84 (end of semester 1) to 48 (start of semester 2); this may be genuine separate pagination, not an error.
- **c4-arabic-sem1-pages** (class 4, arabic, 7 nodes): Semester 1 pages read 5, 55, 62, 26, 51, 59, 68 — badly out of order; probable digit misreads.
- **c4-english-units-only** (class 4, english, 0 nodes): The Class 4 English book lists units only, with no lessons — that is how the book prints it, not an error.
- **c5-truncated-entry** (class 5, arabic, 1 node): One entry is cut off with "..." in the source (kept, flagged truncated).
- **c5-fiqh-heading-level** (class 5, aqidah-fiqh, 0 nodes): The "# ফিকহ" heading is level 1 where its sibling is level 2 (formatting only); the converter treats it as level 2.

## Flagged nodes

- class 1 · quran-tajweed · `ibtedayee-c1-quran-tajweed-ch1-s2-l13` · কুরআন মাজিদ পঠন শিক্ষা > হরকত, সুকুন ও তানভীন > যবরযুক্ত হরফের পর সুকুনযুক্ত ৩ ও ৬ এর ব্যবহার · page ৩০ · **needs-photo-check**
- class 1 · quran-tajweed · `ibtedayee-c1-quran-tajweed-p4` · নমুনা প্রশ্ন · page ৪৩ · **unclassified-kind**
- class 1 · quran-tajweed · `ibtedayee-c1-quran-tajweed-p5` · শিক্ষক নির্দেশিকা · page ৪৪ · **unclassified-kind**
- class 1 · aqidah-fiqh · `ibtedayee-c1-aqidah-fiqh-p4` · শিক্ষক নির্দেশিকা · page ২৮ · **unclassified-kind**
- class 1 · arabic · `ibtedayee-c1-arabic-p3` · শিক্ষক নির্দেশিকা · page ৬৬ · **unclassified-kind**
- class 2 · quran-tajweed · `ibtedayee-c2-quran-tajweed-ch2-l2` · তাজভিদ ও লেখা > সূরাতুন নাস · page ২৫ · **needs-photo-check**
- class 2 · quran-tajweed · `ibtedayee-c2-quran-tajweed-ch2-l3` · তাজভিদ ও লেখা > সূরাতুল ফালাক · page ২৫ · **needs-photo-check**
- class 2 · quran-tajweed · `ibtedayee-c2-quran-tajweed-ch2-l5` · তাজভিদ ও লেখা > সূরাতুল ফিলাক · page ২৬ · **needs-photo-check**
- class 2 · quran-tajweed · `ibtedayee-c2-quran-tajweed-ch2-l6` · তাজভিদ ও লেখা > সূরাতুন নাস · page ২৭ · **needs-photo-check**
- class 2 · quran-tajweed · `ibtedayee-c2-quran-tajweed-p4` · নমুনা প্রশ্ন · page ৪১ · **unclassified-kind**
- class 2 · quran-tajweed · `ibtedayee-c2-quran-tajweed-p5` · শিক্ষক নির্দেশিকা · page ৪৩ · **unclassified-kind**
- class 2 · aqidah-fiqh · `ibtedayee-c2-aqidah-fiqh-g3` · কিয়ামত ও আখিরাত · page — · **needs-photo-check**
- class 2 · aqidah-fiqh · `ibtedayee-c2-aqidah-fiqh-g3-l3` · কিয়ামত ও আখিরাত > পবিত্রতা ও পবিত্রতা · page ১৪ · **needs-photo-check**
- class 2 · aqidah-fiqh · `ibtedayee-c2-aqidah-fiqh-g5-p4` · সালাত > আল্লাহর ও দোয়া · page — · **needs-photo-check**
- class 2 · aqidah-fiqh · `ibtedayee-c2-aqidah-fiqh-p8` · শিক্ষক নির্দেশিকা · page ৩৫ · **unclassified-kind**
- class 2 · arabic · `ibtedayee-c2-arabic-p1-p1` · প্রথম অধ্যায়/সেমিস্টার > — · page ১ · **empty-title**
- class 2 · arabic · `ibtedayee-c2-arabic-p3` · শিক্ষক নির্দেশিকা · page ৯৮ · **unclassified-kind**
- class 3 · quran-tajweed · `ibtedayee-c3-quran-tajweed-s1-n3` · প্রথম পরিচ্ছেদ > বিভিন্ন কলাম/মাখরাজ সম্পর্কিত বিধান · page ৫ · **uncertain** (uncertain)
- class 3 · quran-tajweed · `ibtedayee-c3-quran-tajweed-s2-n32` · দ্বিতীয় পরিচ্ছেদ > কুরআন মাজিদ পরিচিতি · page ৩১ · **uncertain, page-order** (uncertain placement/title) — page ৩১ is lower than the previous leaf's page ৩৮
- class 3 · aqidah-fiqh · `ibtedayee-c3-aqidah-fiqh-p1-g1-l1` · আকাইদ > প্রথম > আকাইদ · page ১ · **duplicate-number, needs-photo-check**
- class 3 · aqidah-fiqh · `ibtedayee-c3-aqidah-fiqh-p1-g1-l1-b` · আকাইদ > প্রথম > তাওহিদ · page ২ · **duplicate-number, needs-photo-check**
- class 3 · aqidah-fiqh · `ibtedayee-c3-aqidah-fiqh-p1-g1-l2` · আকাইদ > প্রথম > কালিমা তাইয়্যিবা · page ২ · **duplicate-number, needs-photo-check**
- class 3 · aqidah-fiqh · `ibtedayee-c3-aqidah-fiqh-p1-g1-l2-b` · আকাইদ > প্রথম > শাহাদাত · page ৩ · **duplicate-number, needs-photo-check**
- class 3 · aqidah-fiqh · `ibtedayee-c3-aqidah-fiqh-p1-g1-l3` · আকাইদ > প্রথম > ঈমান · page ৪ · **duplicate-number, needs-photo-check**
- class 3 · aqidah-fiqh · `ibtedayee-c3-aqidah-fiqh-p1-g1-l3-b` · আকাইদ > প্রথম > আকাইদুল ঈমান · page ৪ · **duplicate-number, needs-photo-check**
- class 3 · arabic · `ibtedayee-c3-arabic-p2-p1` · الفصل الدراسي الثاني > أسرتي · page ٤٨ · **page-order** — page ٤٨ is lower than the previous leaf's page ٨٤
- class 3 · arabic · `ibtedayee-c3-arabic-p2-p8` · الفصل الدراسي الثاني > الإسلام والثقافة · page ٩٥ · **needs-photo-check**
- class 3 · arabic · `ibtedayee-c3-arabic-p2-p9` · الفصل الدراسي الثاني > في حديقة الحيوانات · page ٩٣ · **page-order, needs-photo-check** — page ٩٣ is lower than the previous leaf's page ٩٥
- class 3 · arabic · `ibtedayee-c3-arabic-p2-p10` · الفصل الدراسي الثاني > المفردات الهامة · page ٩٤ · **needs-photo-check**
- class 4 · aqidah-fiqh · `ibtedayee-c4-aqidah-fiqh-p2-p4-p1-l1` · ফিকহ > আখলাক ও দোয়া > আখলাক > আখলাকে হামানাহ · page ৪৮ · **uncertain** (uncertain)
- class 4 · aqidah-fiqh · `ibtedayee-c4-aqidah-fiqh-p3` · শিক্ষক নির্দেশিকা · page ৬৩ · **unclassified-kind**
- class 4 · arabic · `ibtedayee-c4-arabic-p1-p1` · الفصل الدراسي الأول > أَحِبُّ الله · page ٥ · **needs-photo-check**
- class 4 · arabic · `ibtedayee-c4-arabic-p1-p2` · الفصل الدراسي الأول > الدُّعَاء · page ٥٥ · **needs-photo-check**
- class 4 · arabic · `ibtedayee-c4-arabic-p1-p3` · الفصل الدراسي الأول > الشُّمْسُ لا تَنَامُ · page ٦٢ · **needs-photo-check**
- class 4 · arabic · `ibtedayee-c4-arabic-p1-p4` · الفصل الدراسي الأول > آدَابُ الطَّعَام · page ٢٦ · **page-order, needs-photo-check** — page ٢٦ is lower than the previous leaf's page ٦٢
- class 4 · arabic · `ibtedayee-c4-arabic-p1-p5` · الفصل الدراسي الأول > نِعْمَةُ الرَّسُولِ - صَلَّى اللهُ عَلَيْهِ وَسَلَّمَ - · page ٥١ · **needs-photo-check**
- class 4 · arabic · `ibtedayee-c4-arabic-p1-p6` · الفصل الدراسي الأول > هَوَايَةُ مَرْيَم · page ٥٩ · **needs-photo-check**
- class 4 · arabic · `ibtedayee-c4-arabic-p1-p7` · الفصل الدراسي الأول > الأَلْفَاظُ الهَامَّة · page ٦٨ · **uncertain, needs-photo-check** (uncertain)
- class 4 · arabic · `ibtedayee-c4-arabic-p2-p6` · الفصل الدراسي الثاني > التَّرْجَمَةُ لِلْمَدْرَسَة · page ٩٥ · **uncertain, page-order** (uncertain) — page ٩٥ is lower than the previous leaf's page ٩٦
- class 4 · arabic · `ibtedayee-c4-arabic-p3` · শিক্ষক নির্দেশিকা · page ٩٨ · **unclassified-kind**
- class 5 · quran-tajweed · `ibtedayee-c5-quran-tajweed-p5` · নমুনা প্রশ্ন · page ৯১ · **unclassified-kind**
- class 5 · quran-tajweed · `ibtedayee-c5-quran-tajweed-p6` · শিক্ষক নির্দেশিকা · page ৯২ · **unclassified-kind**
- class 5 · aqidah-fiqh · `ibtedayee-c5-aqidah-fiqh-p4` · শিক্ষক নির্দেশিকা · page ৮৪ · **unclassified-kind**
- class 5 · arabic · `ibtedayee-c5-arabic-p2-p11` · قواعد اللغة العربية > الفعل المضارع المنصوب بلن ومجموعة من... · page ١٣٥ · **truncated**

## Notes from the converter

- class 1 · aqidah-fiqh: depth-vs-structure-line: class 1 aqidah-fiqh: structure line implies 2 level(s) but the data nests 3
- class 2 · bangla: structure string derived because the source has no structure line
- class 2 · english: structure string derived because the source has no structure line
- class 2 · math: structure string derived because the source has no structure line
- class 2 · quran-tajweed: structure string derived because the source has no structure line
- class 2 · aqidah-fiqh: structure string derived because the source has no structure line
- class 2 · arabic: structure string derived because the source has no structure line
- class 3 · aqidah-fiqh: depth-vs-structure-line: class 3 aqidah-fiqh: structure line implies 2 level(s) but the data nests 3
- class 4 · aqidah-fiqh: depth-vs-structure-line: class 4 aqidah-fiqh: structure line implies 3 level(s) but the data nests 4
- class 5 · aqidah-fiqh: unnumbered level-1 heading "ফিকহ" treated as level 2 (formatting only)
