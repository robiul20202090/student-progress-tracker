/* Bengali-first display layer for built-in dashboard and batch copy. Teacher-entered values are not translated. */
(() => {
  const KEY = 'spt-language-v1';
  const dictionary = new Map([
    ['শিক্ষার্থীর অগ্রগতি','Student Progress'],['সহজ শিক্ষক কর্মক্ষেত্র','Simple teacher workspace'],['ড্যাশবোর্ড','Dashboard'],['শিক্ষার্থী','Students'],['ব্যাচ','Batches'],['অভিভাবক','Guardians'],
    ['ব্যাকআপ ও ডেটা','Backup & data'],['ব্যাকআপ সেটিংস','Backup settings'],['এখনই ব্যাকআপ নিন','Back up now'],['Guest / Offline','Guest / Offline'],['শিক্ষক কর্মক্ষেত্র','Teacher workspace'],
    ['আজকের প্রয়োজনীয় জায়গাগুলো এক নজরে','Today at a glance'],['একজন শিক্ষার্থী খুলে সরাসরি সাপ্তাহিক রিপোর্ট, চেকলিস্ট, অগ্রগতি ও পরীক্ষা লিখুন।','Open a student to record weekly reports, checklists, progress and exams.'],
    ['শিক্ষার্থী যোগ করুন','Add student'],['খুলুন →','Open →'],['＋ যোগ করুন','＋ Add'],
    ['নাম, রুটিন, সাপ্তাহিক শিট, চেকলিস্ট ও পরীক্ষা','Names, routines, weekly sheets, checklists & exams'],
    ['ব্যাচের পরিচয়, বিষয় ও সময়সূচি এক জায়গায়','Batch identity, subjects & schedule in one place'],
    ['অনুরোধ ও শেয়ার করা রুম এখানে দেখুন','Review requests and shared rooms here'],
    ['সাম্প্রতিক কাজ','Recent work'],['সর্বশেষ পরিবর্তন','Latest changes'],['শিক্ষার্থী দেখুন →','View students →'],
    ['অপেক্ষমান অনুরোধ','Pending requests'],['সব দেখুন →','View all →'],['কোনো অপেক্ষমান অনুরোধ নেই','No pending requests'],
    ['নতুন অনুরোধ এলে এখানে দেখা যাবে।','New requests will appear here.'],['ক্লাউড সিঙ্ক চালু থাকলে অনুমোদনের অনুরোধ এখানে দেখা যাবে।','When cloud sync is enabled, approval requests will appear here.'],
    ['এখনও কোনো কাজ নেই','No work recorded yet'],['প্রথম শিক্ষার্থী যোগ করলে সাম্প্রতিক কাজ এখানে দেখা যাবে।','Add a first student to see recent work here.'],
    ['নাম দিয়ে খুঁজুন, তারপর কর্মক্ষেত্র খুলুন','Search by name, then open the workspace'],
    ['প্রতিটি শিক্ষার্থীর সাপ্তাহিক শিট ও সিলেবাস আলাদাভাবে সংরক্ষিত থাকে।','Each student’s weekly sheet and syllabus are stored separately.'],
    ['শিক্ষার্থীর নাম দিয়ে খুঁজুন','Search by student name'],['পরিচয় তথ্য যোগ করা হয়নি','No details added yet'],['কর্মক্ষেত্র খুলুন','Open workspace'],
    ['ব্যাচের মাসিক ক্লাস, উপস্থিতি ও ফি','Monthly classes, attendance & fees'],['ব্যাচ যোগ করুন','Add batch'],['ব্যাচের নাম দিয়ে খুঁজুন','Search batch by name'],
    ['রুম, অনুরোধ ও শিক্ষক-নিয়ন্ত্রিত আপডেট','Rooms, requests & teacher-controlled updates'],['ফোনে পুশ নয়—প্রথম ধাপে অভিভাবক রুমের ভিতরের ফিড ও ব্যাজ ব্যবহার হবে।','No phone push in this phase—use the guardian room feed and badge.'],
    ['লিঙ্গ','Gender'],['ছেলে','Male'],['মেয়ে','Female'],['শ্রেণি','Class'],['শ্রেণি / লেভেল','Class / Level'],['বিদ্যালয়ের নাম','School name'],['বিদ্যালয়ের তথ্য যোগ করুন','Add school details'],['গ্রুপ','Group'],
    ['শিক্ষকের নাম','Teacher name'],['শিক্ষকের নোট','Teacher note'],['বিষয় নির্বাচন','Select subjects'],['বিষয় বেছে নিন','Choose subject'],
    ['যোগ করুন','Add'],['বাতিল','Cancel'],['বন্ধ','Close'],['বন্ধ করুন','Close'],['ঠিক আছে','OK'],['সংরক্ষণ','Save'],['সংরক্ষণ করুন','Save'],
    ['অনুমোদন','Approve'],['অবতার বদলান','Change avatar'],['নির্বাচিত','Selected'],['বেছে নিন','Choose'],['ফাঁকা শিট','Blank sheet'],['সম্পন্ন শিট','Completed sheet'],
    ['মাসিক সারসংক্ষেপ','Monthly summary'],['সারসংক্ষেপ মাস','Summary month'],['উপস্থিতি','Attendance'],['ফি','Fees'],['রুটিন','Routine'],['সম্পাদনা','Edit'],['প্রয়োগ করুন','Apply'],['মুছুন','Delete'],
    ['মাদরাসা','Madrasa'],['মাদরাসা (ইবতেদায়ী ও দাখিল)','Madrasa (Ibtedayee & Dakhil)'],['সাধারণ','General'],['সাধারণ (বাংলা মাধ্যম)','General (Bangla Medium)'],['ইংলিশ ভার্সন','English Version'],
    ['নতুন শিক্ষার্থী','New student'],['প্রয়োজনীয় তথ্য দিয়ে শুরু করুন','Start with key details'],['শিক্ষার্থী তথ্য সম্পাদনা','Edit student details'],
    ['শিক্ষার্থীর পরিচয়','Student profile'],['শিক্ষকের পরিচয়','Teacher profile'],['নাম ঠিক করুন','Set your name'],
    ['নিরাপদ ট্র্যাশ (৩০ দিন)','Safe Trash (30 days)'],['ট্র্যাশ খালি আছে','Trash is empty'],['কোনো শিক্ষার্থী বা ব্যাচ মুছলে ৩০ দিন পর্যন্ত এখানে থাকবে।','Deleted students or batches stay here for 30 days.'],
    ['ব্যাকআপ ও ডেটা','Backup & data'],['সম্পূর্ণ ডেটা নিরাপদে রাখুন','Keep full data backed up safely'],['সম্পূর্ণ ডেটা ডাউনলোড করুন','Download full data'],['v1 রোলব্যাক কপি','v1 rollback copy'],
    ['ব্যাকআপ রিমাইন্ডার','Backup reminder'],['ম্যানুয়াল / বন্ধ','Manual / Off'],['প্রতি ১ দিন','Every 1 day'],['প্রতি ৩ দিন','Every 3 days'],['প্রতি ১ সপ্তাহ','Every 1 week'],['আগামীকাল মনে করান','Remind tomorrow'],
    ['ডেটা ইমপোর্ট / রিস্টোর','Import / restore data'],['ইমপোর্টের আগে একটি নিরাপত্তা ব্যাকআপ স্বয়ংক্রিয়ভাবে ডাউনলোড হবে।','A safety backup downloads automatically before importing.'],
    ['বর্তমান ডেটার সঙ্গে একত্র করুন','Merge with existing data'],['বর্তমান ডেটা প্রতিস্থাপন করুন','Replace existing data'],
    ['ব্যাকআপ মনে করিয়ে দিচ্ছি','Backup reminder'],['সম্পূর্ণ ডেটার একটি কপি নিন','Download a backup copy'],['আপনার নির্ধারিত সময় পার হয়েছে।','Your reminder interval has passed.'],['এখন ব্যাকআপ নিন','Back up now'],
    ['অভিভাবক রুম','Guardian room'],['অভিভাবক HTML শেয়ার','Share guardian HTML'],['অনলাইন অভিভাবক রুম','Online guardian room'],
    ['শিক্ষার্থী তালিকা','Student list'],['অনলাইন অনুমোদন','Online approvals'],['অনলাইন অভিভাবক অনুমতি','Online guardian permissions'],['শিক্ষার্থীভিত্তিক অনুমোদন','Approvals by student'],
    ['কোনো শিক্ষার্থী নেই','No students yet'],['প্রথমে শিক্ষার্থী যোগ করলে এখান থেকে অভিভাবক প্রিভিউ ও HTML তৈরি করা যাবে।','Add a student first to preview Guardian View and export HTML.'],
    ['অনলাইন রুম তৈরি হয়নি','No online room created'],['রুম শেষ করুন','End room'],['ডিভাইস বাতিল','Revoke device'],['এখনও কোনো অভিভাবক অনুরোধ নেই।','No guardian requests yet.'],
    ['পুরোনো বনাম নতুন তুলনা','Compare Old vs New'],['পাশাপাশি দেখে যাচাই করুন','Inspect side by side'],['ডেটা লাইব্রেরি ও কোয়েরি','Data Library & Query Lab'],['কারিকুলাম ও Auto-Library','Curriculum & Auto-Library'],
    ['৩০ দিনের নিরাপদ পুনরুদ্ধার','30-day safe recovery'],['📄 পুরোনো','📄 Old'],['📱 নতুন','📱 New'],['⚖️ তুলনা','⚖️ Compare'],['অবতার','Avatar'],['ট্র্যাশে সরান','Move to Trash'],['পুনরুদ্ধার','Restore'],['স্থায়ী মুছুন','Delete permanently'],
    ['👁️ অভিভাবক প্রিভিউ','👁️ Guardian preview'],['📄 অফলাইন HTML','📄 Offline HTML'],['🌐 অনলাইন রুম','🌐 Online room'],['🔗 রুম লিংক কপি','🔗 Copy room link'],
    ['রুম, অফলাইন শেয়ার ও লাইভ প্রিভিউ','Rooms, offline share & live preview'],
    ['অভিভাবক ঠিক যা দেখতে পাবেন তা সরাসরি প্রিভিউ করুন, অফলাইন HTML পাঠান, অথবা অনলাইন রুম লিংক তৈরি করুন।','Preview exactly what parents see, export offline HTML, or create an online room link.'],
    ['পাঠ্যক্রম (কারিকুলাম)','Curriculum'],['ব্যাচ সিলেবাস অগ্রগতি','Batch syllabus progress'],['ব্যাচ কর্মক্ষেত্র','Batch workspace'],['ব্যাচে ফিরুন','Back to batches'],['← ব্যাচে ফিরুন','← Back to batches'],
    ['নামহীন ব্যাচ','Untitled batch'],['শ্রেণি উল্লেখ করা হয়নি','Class not specified'],['বিষয় নেই','No subjects'],['সময়সূচি যোগ করা হয়নি','Schedule not added'],
    ['মাসিক ক্লাস শিট','Monthly class sheet'],['শিক্ষার্থী ও উপস্থিতি','Learners & attendance'],['মাসিক ফি','Monthly fee'],['মাস নির্বাচন','Select month'],
    ['সক্রিয় রুটিন','Active routine'],['ফাঁকা শিট প্রিন্ট','Print blank sheet'],['সম্পন্ন শিট প্রিন্ট','Print completed sheet'],['মাসিক ক্লাস রেকর্ড','Monthly class record'],
    ['এই মাসে প্রয়োগ:','Applied this month:'],['এই মাসে প্রয়োগ','Applied this month'],
    ['কাগজ কম লাগবে? প্রয়োজন হলে PDF কম পৃষ্ঠায় সাজাতে পারেন। শেয়ার বা আপলোডের আগে শিক্ষার্থী তথ্য যাচাই করুন।','Need fewer pages? You may arrange the PDF into fewer pages if needed. Check learner information before sharing or uploading.'],
    ['এই মাসে রুটিনের কোনো ক্লাস নেই','No scheduled class this month'],['রুটিন থেকে ক্লাসের দিন ও বিষয় যোগ করুন।','Add class days and subjects from the routine.'],
    ['উপস্থিতি নিন','Record attendance'],['বিষয়','Subject'],['আজকের টপিক ও বই','Today’s topic & Book'],['আজকের টপিক','Today’s topic'],['গ্রুপ হোমওয়ার্ক','Group homework'],['পরের ক্লাস','Next class'],
    ['টপিক লিখুন','Write topic'],['হোমওয়ার্ক','Homework'],['পরের কাজ','Next task'],['পূর্ণ শিক্ষার্থী','Full student'],['শুধু ব্যাচে','Batch only'],['শুধু ব্যাচে নাম যোগ করুন','Add batch-only learner'],
    ['পূর্ণ','Full'],['খুলুন','Open'],['সরান','Remove'],['জন শিক্ষার্থী','learners'],['একই তালিকায় রাখা যায়।','can be kept in one list.'],['ড্যাশবোর্ড থেকে যোগ করুন','Add from dashboard'],
    ['নাম যোগ করুন','Add name'],['অনেক নাম একসাথে','Add many names at once'],['শিক্ষার্থীর নাম খুঁজুন','Search learner name'],['এখনও কোনো শিক্ষার্থী নেই','No learners yet'],
    ['নাম লিখে অথবা ড্যাশবোর্ড থেকে শিক্ষার্থী যোগ করুন।','Add a name or select a learner from the dashboard.'],
    ['প্রথম শিক্ষার্থী যোগ করলে এখানে তার পরিচয় ও বিষয় দেখা যাবে।','Add your first student to see their details and subjects here.'],
    ['ফি মাস','Fee month'],['প্রত্যাশিত মাসিক ফি','Expected monthly fee'],['যেমন: 1000','e.g. 1000'],['একবার লিখলে সব শিক্ষার্থীর জন্য দেখা যাবে।','Set it once to show it for every learner.'],
    ['এই মাসে প্রাপ্ত','Received this month'],['প্রত্যাশিত','Expected'],['পরিশোধিত','Paid'],['আংশিক','Partially paid'],['বাকি','Due'],['রেকর্ড হয়নি','Not recorded'],
    ['ফি রেকর্ডের জন্য শিক্ষার্থী যোগ করুন','Add learners to begin fee records'],['নির্ধারণ করা হয়নি','Not set'],['পেমেন্টের তারিখ এখনও রেকর্ড হয়নি','Payment date has not been recorded yet'],
    ['প্রাপ্ত টাকা','Received amount'],['ব্যক্তিগত নোট (ঐচ্ছিক)','Private note (optional)'],['শুধু শিক্ষক-ব্যবহারের ব্যক্তিগত রেকর্ড; এখানে কোনো টাকা গ্রহণ করা হয় না।','Private teacher record only; no money is collected here.'],
    ['উপস্থিতি চার্ট','Attendance chart'],['শিক্ষার্থীভিত্তিক মাসিক উপস্থিতি','Monthly attendance by learner'],['এই মাসে এখনও উপস্থিতি নেওয়া হয়নি','No attendance recorded this month'],
    ['উপস্থিত','Present'],['দেরি','Late'],['অনুপস্থিত','Absent'],['শুধু যে ক্লাসগুলোর উপস্থিতি নেওয়া হয়েছে, সেগুলোই দেখা যাচ্ছে।','Only classes with recorded attendance are shown.'],
    ['আগে শিক্ষার্থী ও উপস্থিতি রেকর্ড যোগ করুন।','Add learners and attendance records first.'],
    ['ফি চার্ট','Fee chart'],['প্রত্যাশিত ও প্রাপ্ত টাকা','Expected and received fees'],['প্রাপ্ত','Received'],
    ['উপস্থিতি, ফি ও সিলেবাস—সবই নির্বাচিত মাসের বাস্তব ব্যাচ রেকর্ড থেকে হিসাব করা হয়েছে।','Attendance, fees and syllabus are calculated from this month’s recorded batch data.'],
    ['ব্যাচ যোগ','Add batch'],['＋ ব্যাচ যোগ করুন','＋ Add batch'],['এখনও কোনো ব্যাচ নেই','No batches yet'],['প্রথম ব্যাচ যোগ করে মাসিক ক্লাস শিট শুরু করুন।','Add a first batch to start the monthly class sheet.'],
    ['নতুন ব্যাচ','New batch'],['ব্যাচের পরিচয় দিয়ে শুরু করুন','Start with the batch details'],['ব্যাচের নাম','Batch name'],['শ্রেণি নির্বাচন (ঐচ্ছিক)','Select class (optional)'],
    ['সর্বোচ্চ পাঁচটি বিষয় নির্বাচন করুন।','Select up to five subjects.'],['কমপক্ষে একটি বিষয় নির্বাচন করুন','Select at least one subject'],['অন্তত একটি বিষয় নির্বাচন করুন','Select at least one subject'],
    ['নিজের বিষয় লিখুন','Enter custom subject'],['ক্লাসের দিন','Class days'],['একটি ব্যাচে সর্বোচ্চ চারটি দিন নির্বাচন করুন।','Choose up to four class days for a batch.'],
    ['একটি ব্যাচে এক থেকে সাতটি দিন নির্বাচন করতে পারেন।','Choose 1 to 7 class days for a batch.'],['ক্লাসের সময়','Class time'],
    ['ঘড়ি থেকে সময় বেছে নিন। AM/PM প্রদর্শন আপনার ডিভাইসের ভাষা অনুযায়ী হতে পারে।','Pick a time from the clock. AM/PM follows your device locale.'],
    ['ব্যাচ তৈরি করুন','Create batch'],['ব্যাচ সম্পাদনা','Edit batch'],['ব্যাচের তথ্য সংরক্ষণ হয়েছে।','Batch details saved.'],
    ['রুটিন সংরক্ষণ','Save routine'],['নতুন রুটিন','New routine'],['রুটিনের নাম','Routine name'],['বিষয় যোগ করুন','Add subject'],['নিজের বিষয়','Custom subject'],
    ['প্রতি লাইনে একটি নাম','One name per line'],['নামগুলো যোগ করুন','Add names'],['ড্যাশবোর্ডে এখনো কোনো শিক্ষার্থী নেই। চাইলে শুধু ব্যাচে নাম যোগ করুন।','There are no dashboard learners yet. You can add a batch-only learner instead.'],
    ['নির্বাচিতদের যোগ করুন','Add selected learners'],['আজ সবাই উপস্থিত','Everyone present today'],['উপস্থিতি সংরক্ষণ','Save attendance'],
    ['তারপর শুধু অনুপস্থিত বা দেরি হওয়া শিক্ষার্থী বদলান।','Then adjust only absent or late learners.'],
    ['শিক্ষক মোড','Teacher mode'],['অফলাইন শিক্ষক · পরিবর্তন করুন','Offline teacher · Change'],['অনলাইন শিক্ষক · পরিবর্তন করুন','Online teacher · Change'],
    ['অ্যাপ ইনস্টল','Install app'],['হোম স্ক্রিনে রাখুন','Add to home screen'],
    ['কীভাবে ব্যবহার করবেন?','How would you like to use this app?'],['অফলাইন শিক্ষক','Offline teacher'],['ইন্টারনেট ছাড়াই স্থানীয়ভাবে কাজ করুন','Work locally without internet'],
    ['অনলাইন শিক্ষক','Online teacher'],['Google সাইন-ইন ও ক্লাউড ব্যাকআপ ব্যবহার করুন','Use Google Sign-In & Cloud Backup'],['পরে সিদ্ধান্ত নেব','Decide later'],['বর্তমান মোডে ফিরে যান','Return to current mode'],
    ['ক্লাউড সিঙ্ক প্রয়োজন','Cloud sync required'],['সংরক্ষিত রুম লিংক কপি হয়েছে।','Saved room link copied.'],
    ['রঙের থিম','Color palette'],['থিম মোড','Appearance'],['টিল পেপার','Warm Teal'],['ইন্ডিগো হোয়াইট','Cool Indigo'],
    ['আজকের ক্লাস রুটিন','Today’s schedule'],['আজ কোনো রুটিন ক্লাস নেই','No classes scheduled today'],['সব রুটিন ঠিকমতো চলবে — শিক্ষার্থী বা ব্যাচ খুলুন।','Open a student or batch workspace to configure weekly classes.'],
    ['শিক্ষার্থী রুটিন','Student routine'],['ব্যাচ রুটিন','Batch routine'],['আজকের ক্লাস','Today’s classes'],
    ['অভিভাবক / শিক্ষার্থী (শুধু দেখুন)','Guardian / Student (Read-Only)'],['শিক্ষকের শেয়ার করা লিংক, রুম আইডি বা অফলাইন HTML দিয়ে রিপোর্ট দেখুন','View reports via teacher invite link, Room ID or offline HTML'],
    ['অভিভাবক ও শিক্ষার্থী মোড','Guardian & Student Mode'],['লিংক বা রুম আইডি পেস্ট করুন','Paste invite link or Room ID'],['খুলুন','Open'],
    ['অফলাইন HTML রিপোর্ট ইমপোর্ট','Import offline HTML report'],['শিক্ষক মোডে ফিরুন','Switch to Teacher Mode'],
    ['সংরক্ষিত ও ইমপোর্ট করা রিপোর্ট','Saved & imported reports'],['রুম আইডি','Room ID'],['সবাই উপস্থিত','All Present'],
    ['গড় পরীক্ষা','Exam average'],['বই বনাম প্যাটার্ন','Book vs Pattern'],['সামগ্রিক অগ্রগতি','Overall progress'],['সতর্কবার্তা','Alerts'],
    ['টিল','Teal'],['ইন্ডিগো','Indigo'],['কর্মক্ষেত্র খুলুন →','Open workspace →'],['শীট খুলুন →','Open sheet →'],['শিক্ষার্থীর প্রোফাইল','Student profile'],
    ['এক ট্যাপে সরাসরি আজকের পাঠ ও উপস্থিতি খুলুন।','Tap any class card to open today’s lesson or attendance.'],
    ['আজ কোনো নির্ধারিত রুটিন পাওয়া যায়নি — শিক্ষার্থী বা ব্যাচ থেকে রুটিন সেট করুন।','No classes scheduled for today — set weekly routines inside a student or batch.'],
    ['আজ কোনো রুটিন ক্লাস নেই · শিক্ষার্থী বা ব্যাচ খুলে সাপ্তাহিক রুটিন যোগ করলে এখানে স্বয়ংক্রিয়ভাবে দেখাবে।','No scheduled classes today · add a weekly routine inside any student or batch to see it here automatically.'],
    ['শিক্ষক নিজের ডিভাইসে বা ক্লাউডে কাজ করতে পারেন, অথবা অভিভাবক ও শিক্ষার্থী সরাসরি পড়ার মোডে প্রবেশ করতে পারবেন।','Teachers can work offline or with cloud sync, or guardians and students can enter read-only report mode.'],
    ['অভিভাবক / শিক্ষার্থী মোড · পরিবর্তন করুন','Guardian / Student mode · Change'],['🌙 ডার্ক · বদলান','🌙 Dark · Switch'],['☀️ লাইট · বদলান','☀️ Light · Switch'],['◐ অটো · বদলান','◐ Auto · Switch'],
    ['পরিশোধিত / আংশিক','Paid / Partial'],['বাকি / অলিখিত','Due / Unrecorded'],['✓ সবাই উপস্থিত','✓ All Present'],
    ['অফলাইন · ডিভাইস','Offline · Device'],['ক্লাউড সিঙ্ক · Google','Cloud Sync · Google'],['শুধু দেখার জন্য','Read-Only'],['অভিভাবক / শিক্ষার্থী','Guardian / Student'],
    ['অ্যাপ ইনস্টল (Android APK)','Install App (Android APK)'],['সরাসরি .apk ডাউনলোড ও ইনস্টল','Direct .apk download & install'],
    ['📱 সরাসরি Android অ্যাপ (.apk) ডাউনলোড করুন','📱 Download Android App (.apk) directly'],['📱 Android APK ডাউনলোড','📱 Download Android APK'],
    ['সেটিংস ও লেআউট','Settings & Layout'],['টুলবার A/B/C, ফুটার ও ডিসপ্লে','Toolbar A/B/C, footer & display'],
    ['আপডেট খুঁজুন','Check for updates'],['সর্বশেষ সংস্করণ যাচাই করুন','Verify latest release version'],
    ['সমস্যা জানান','Report issue'],['বাগ রিপোর্ট বা পরামর্শ দিন','Send bug report or feedback'],['🐞 সমস্যা জানান','🐞 Report issue'],
    ['মাদরাসা (ইবতেদায়ী ও দাখিল)','Madrasa (Ibtedayee & Dakhil)'],['বিভাগ / গ্রুপ','Stream / Group'],['সাধারণ','General'],['বিজ্ঞান','Science'],['মানবিক','Humanities'],['ব্যবসায় শিক্ষা','Business Studies'],['ব্যবসায় শিক্ষা','Business Studies'],['মুজাব্বিদ / হিফজ','Muzabbid / Hifz'],
    ['✨ শ্রেণি ও গ্রুপের বিষয়','✨ Load Class & Stream Subjects'],['অফলাইন সিলেবাস প্যাক','Offline Syllabus Pack'],['📥 এখনই প্যাক চালু করুন','📥 Activate Pack Now'],['পরে করব','Later'],['⏳ চালু হচ্ছে…','⏳ Activating…'],
    ['পূর্ণ গাইড ও উদাহরণ','Full Guide & Examples'],['কোন বাটনের কী কাজ, উদাহরণ ও লাইভ ট্যুর','Feature manual, real examples & live tours'],['গাইড ও উদাহরণ','Guide & Examples'],['ব্যাচ গাইড','Batch Guide'],['❓ গাইড','❓ Guide'],
    ['ব্যাচ ট্যুর দেখতে আগে একটি ব্যাচ তৈরি করে খুলুন।','Create and open a batch first to view the Batch Workspace tour.'],
    ['এই শ্রেণি ও গ্রুপের সব বিষয় ইতিমধ্যেই যুক্ত আছে।','All subjects for this class & stream are already selected.'],
    ['এই শিক্ষার্থীর শ্রেণি ও বিভাগের পাঠ্যবই এবং প্রশ্নের ধরন এখনই অফলাইনে চালু করতে চান? চালু করলে চেকলিস্ট ও দৈনিক পাঠে দ্রুত বই/অধ্যায় ব্যবহার করা যাবে (পরে কর্মক্ষেত্র থেকেও চালু করা যাবে)।','Activate offline textbooks and question patterns for this student’s class and stream now? Once enabled, Checklist and Weekly Reports can pull chapters immediately (you can also activate later inside the workspace).'],
    ['প্যাক চালু করতে সমস্যা হয়েছে। পরে কর্মক্ষেত্র থেকে চেষ্টা করুন।','Could not activate pack right now. Please try from the student workspace later.']
  ]);

  const dataLabels = new Map([
    ['বাংলা','Bangla'],['বাংলা ১ম পত্র','Bangla Paper 1'],['বাংলা ২য় পত্র','Bangla Paper 2'],['বাংলা ২য় পত্র','Bangla Paper 2'],
    ['ইংরেজি','English'],['ইংরেজি ১ম পত্র','English Paper 1'],['ইংরেজি ২য় পত্র','English Paper 2'],['ইংরেজি ২য় পত্র','English Paper 2'],
    ['গণিত','Mathematics'],['উচ্চতর গণিত','Higher Mathematics'],['বিজ্ঞান','Science'],['পদার্থবিজ্ঞান','Physics'],['রসায়ন','Chemistry'],['রসায়ন','Chemistry'],['জীববিজ্ঞান','Biology'],
    ['তথ্য ও যোগাযোগ প্রযুক্তি','Information & Communication Technology'],['কম্পিউটার','Computer'],['বাংলাদেশ ও বিশ্বপরিচয়','Bangladesh & Global Studies'],['বাংলাদেশ ও বিশ্বপরিচয়','Bangladesh & Global Studies'],
    ['ইতিহাস','History'],['ভূগোল','Geography'],['অর্থনীতি','Economics'],['হিসাববিজ্ঞান','Accounting'],['ব্যবসায় উদ্যোগ','Business Entrepreneurship'],['কৃষিশিক্ষা','Agricultural Studies'],['গার্হস্থ্য বিজ্ঞান','Home Science'],['চারু ও কারুকলা','Arts & Crafts'],['শারীরিক শিক্ষা','Physical Education'],
    ['আরবি','Arabic'],['আরবি ১ম পত্র','Arabic Paper 1'],['আরবি ২য় পত্র','Arabic Paper 2'],['আরবি ২য় পত্র','Arabic Paper 2'],['কুরআন মাজীদ','Quran Majid'],['কুরআন মাজীদ ও তাজভীদ','Quran Majid & Tajweed'],
    ['ইসলাম ও নৈতিক শিক্ষা','Islam & Moral Education'],['হিন্দুধর্ম ও নৈতিক শিক্ষা','Hindu Religion & Moral Education'],['বৌদ্ধধর্ম ও নৈতিক শিক্ষা','Buddhist Religion & Moral Education'],['খ্রিস্টধর্ম ও নৈতিক শিক্ষা','Christian Religion & Moral Education'],['পুনরালোচনা','Revision'],
    ['শনিবার','Saturday'],['রবিবার','Sunday'],['সোমবার','Monday'],['মঙ্গলবার','Tuesday'],['বুধবার','Wednesday'],['বৃহস্পতিবার','Thursday'],['শুক্রবার','Friday'],
    ['শনি','Sat'],['রবি','Sun'],['সোম','Mon'],['মঙ্গল','Tue'],['বুধ','Wed'],['বৃহ','Thu'],['শুক্র','Fri'],
    ['জানুয়ারি','January'],['ফেব্রুয়ারি','February'],['মার্চ','March'],['এপ্রিল','April'],['মে','May'],['জুন','June'],['জুলাই','July'],['আগস্ট','August'],['সেপ্টেম্বর','September'],['অক্টোবর','October'],['নভেম্বর','November'],['ডিসেম্বর','December'],
    ['হোমওয়ার্ক হয়নি','Homework not done'],['হোমওয়ার্ক আংশিক','Homework partly done'],['হোমওয়ার্ক দেওয়া হয়নি','Homework not assigned'],
    ['মনোযোগ নেই','No attention'],['আংশিক মনোযোগ','Partial attention'],['অগ্রগতি হয়নি','No progress'],['আংশিক অগ্রগতি','Partial progress'],
    ['নতুন অনুমতির অনুরোধ','New access request'],['শিক্ষকের নাম','Teacher name'],['Guest শিক্ষক','Guest teacher'],['আরও বিকল্প','More options'],['＋ শিক্ষার্থী যোগ করুন','＋ Add student'],['সহায়তা বা মতামতের জন্য:','For help or feedback:'],
    ['ক্লাউড সংযুক্ত নয়','Cloud not connected'],['Google দিয়ে সাইন-ইন','Sign in with Google'],['ক্লাউড সিঙ্ক হয়েছে','Cloud synced'],['ক্লাউড সিঙ্ক হয়নি','Cloud sync failed'],['ক্লাউডে সংরক্ষণ হচ্ছে…','Saving to cloud…'],
    ['অফলাইন / ক্লাউড সিঙ্ক হয়নি','Cloud offline / sync failed'],['ক্লাউড অনুমতি সমস্যা','Cloud permission problem'],['এখনই সিঙ্ক করুন / ডেটা আনুন','Sync now / Fetch saved data'],['ক্লাউড থেকে লগ আউট','Sign out of cloud'],
    ['নতুন শিক্ষার্থী যোগ করা হয়েছে','New student added'],['শিক্ষার্থীর তথ্য পরিবর্তন হয়েছে','Student details updated'],['শিক্ষার্থীকে ট্র্যাশে সরানো হয়েছে','Student moved to Trash'],['ব্যাচকে ট্র্যাশে সরানো হয়েছে','Batch moved to Trash'],['ট্র্যাশ থেকে পুনরুদ্ধার করা হয়েছে','Restored from Trash'],['সম্পূর্ণ ডেটার ব্যাকআপ নেওয়া হয়েছে','Full backup downloaded'],['অভিভাবকের জন্য একটি আপডেট প্রস্তুত হয়েছে','Guardian update prepared'],['তথ্য হালনাগাদ হয়েছে','Data updated']
  ]);

  let locale = localStorage.getItem(KEY) === 'en' ? 'en' : 'bn';

  const translateCore = core => {
    const direct = dictionary.get(core) || dataLabels.get(core);
    if (direct) return direct;

    let m;
    if ((m = core.match(/^(\d+) টি অনুরোধ অপেক্ষায়$/))) return `${m[1]} pending request${m[1] === '1' ? '' : 's'}`;
    if ((m = core.match(/^(\d+) জন শিক্ষার্থী$/))) return `${m[1]} learner${m[1] === '1' ? '' : 's'}`;
    if ((m = core.match(/^(\d+) জন$/))) return `${m[1]}`;
    if ((m = core.match(/^(\d+) দিন বাকি$/))) return `${m[1]} day${m[1] === '1' ? '' : 's'} left`;
    if ((m = core.match(/^(পরিশোধিত|আংশিক|বাকি|রেকর্ড হয়নি) (\d+)$/))) return `${({পরিশোধিত:'Paid',আংশিক:'Partially paid',বাকি:'Due','রেকর্ড হয়নি':'Not recorded'}[m[1]])} ${m[2]}`;
    if ((m = core.match(/^প্রত্যাশিত ৳(.+)$/))) return `Expected ৳${m[1]}`;
    if ((m = core.match(/^সপ্তাহ (\d+)$/))) return `Week ${m[1]}`;
    if ((m = core.match(/^শ্রেণি (.+)$/))) return `Class ${m[1]}`;
    if ((m = core.match(/^শিক্ষক: (.+)$/))) return `Teacher: ${m[1]}`;
    if ((m = core.match(/^ট্র্যাশ \((\d+)\)$/))) return `Trash (${m[1]})`;
    if ((m = core.match(/^মুছে ফেলা শিক্ষার্থী ও ব্যাচ \((\d+)\)$/))) return `Deleted students & batches (${m[1]})`;
    if ((m = core.match(/^অভিভাবক রিপোর্ট ও শেয়ারিং \((\d+)\)$/))) return `Guardian reports & sharing (${m[1]})`;
    if ((m = core.match(/^রুম ও অপেক্ষমান অনুরোধ \((\d+)\)$/))) return `Rooms & pending requests (${m[1]})`;
    if ((m = core.match(/^রুম সক্রিয় \(কোড: ([^)]+)\)$/))) return `Room active (Code: ${m[1]})`;
    if ((m = core.match(/^শেষ ব্যাকআপ: (.+)$/))) return `Last backup: ${m[1]}`;
    if ((m = core.match(/^(.+) · মুছে ফেলা হয়েছে (.+)$/))) return `${({শিক্ষার্থী:'Student',ব্যাচ:'Batch'}[m[1]] || m[1])} · Deleted ${m[2]}`;
    if ((m = core.match(/^(\d+)টি শ্রেণিভিত্তিক বিষয় যুক্ত হয়েছে।$/))) return `Added ${m[1]} class & stream subjects.`;
    if ((m = core.match(/^শ্রেণি (\d+)-এর (\d+)টি বই ও ধরন অফলাইনে চালু হয়েছে!$/))) return `Activated ${m[2]} books & pattern packs offline for Class ${m[1]}!`;
    if ((m = core.match(/^(নতুন শিক্ষার্থী যোগ করা হয়েছে|শিক্ষার্থীর তথ্য পরিবর্তন হয়েছে|শিক্ষার্থীকে ট্র্যাশে সরানো হয়েছে|ব্যাচকে ট্র্যাশে সরানো হয়েছে|ট্র্যাশ থেকে পুনরুদ্ধার করা হয়েছে|সম্পূর্ণ ডেটার ব্যাকআপ নেওয়া হয়েছে|অভিভাবকের জন্য একটি আপডেট প্রস্তুত হয়েছে|তথ্য হালনাগাদ হয়েছে)\s*·\s*(.+)$/))) {
      return `${dataLabels.get(m[1]) || m[1]} · ${m[2]}`;
    }
    return null;
  };

  const replace = node => {
    if (locale !== 'en' || node.nodeType !== Node.TEXT_NODE) return;
    const text = node.nodeValue || '';
    const lead = text.match(/^\s*/)?.[0] || '';
    const tail = text.match(/\s*$/)?.[0] || '';
    const core = text.trim();
    if (!core) return;
    const translated = translateCore(core);
    if (translated) node.nodeValue = `${lead}${translated}${tail}`;
  };

  const translate = root => {
    document.documentElement.lang = locale === 'en' ? 'en' : 'bn';
    document.body.classList.toggle('lang-en', locale === 'en');
    document.title = locale === 'en' ? 'Student Progress' : 'শিক্ষার্থীর অগ্রগতি';
    if (locale === 'en') {
      const walk = document.createTreeWalker(root || document.body, NodeFilter.SHOW_TEXT);
      const nodes = [];
      while (walk.nextNode()) nodes.push(walk.currentNode);
      nodes.forEach(replace);
      (root?.querySelectorAll ? root : document).querySelectorAll('[placeholder]').forEach(el => {
        const old = el.getAttribute('placeholder') || '';
        const next = translateCore(old.trim());
        if (next) el.setAttribute('placeholder', next);
      });
      (root?.querySelectorAll ? root : document).querySelectorAll('[title]').forEach(el => {
        const old = el.getAttribute('title') || '';
        const next = translateCore(old.trim());
        if (next) el.setAttribute('title', next);
      });
      (root?.querySelectorAll ? root : document).querySelectorAll('[aria-label]').forEach(el => {
        const old = el.getAttribute('aria-label') || '';
        const next = translateCore(old.trim());
        if (next) el.setAttribute('aria-label', next);
      });
    }
    document.querySelectorAll('[data-language-choice]').forEach(btn => btn.classList.toggle('active', btn.dataset.languageChoice === locale));
  };

  const control = () => {
    const mount = document.querySelector('#headerLanguageSlot');
    if (!mount || mount.querySelector('.language-choice-wrap')) return;
    const wrap = document.createElement('div');
    wrap.className = 'language-choice-wrap';
    wrap.innerHTML = '<button type="button" class="language-choice" data-language-choice="bn">বাংলা</button><button type="button" class="language-choice" data-language-choice="en">EN</button>';
    wrap.addEventListener('click', event => {
      const target = event.target.closest('[data-language-choice]');
      if (!target) return;
      locale = target.dataset.languageChoice === 'en' ? 'en' : 'bn';
      localStorage.setItem(KEY, locale);
      localStorage.setItem('spt-workspace-language-v1', locale);
      location.reload();
    });
    mount.append(wrap);
  };

  const refresh = () => { control(); translate(document.body); };
  window.SPTLocale = {
    get: () => locale,
    set: value => {
      locale = value === 'en' ? 'en' : 'bn';
      localStorage.setItem(KEY, locale);
      localStorage.setItem('spt-workspace-language-v1', locale);
      location.reload();
    },
    translate
  };
  window.addEventListener('spt-render', () => setTimeout(refresh, 0));
  document.addEventListener('DOMContentLoaded', () => {
    setTimeout(refresh, 0);
    const observer = new MutationObserver(records => {
      if (locale !== 'en') return;
      records.forEach(record => record.addedNodes.forEach(node => {
        if (node.nodeType === Node.TEXT_NODE) replace(node);
        else if (node.nodeType === Node.ELEMENT_NODE) translate(node);
      }));
    });
    observer.observe(document.body, { childList: true, subtree: true });
  });
})();
