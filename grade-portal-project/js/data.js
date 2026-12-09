/* ==========================================================================
   Seed data — Semester 1, 2026 (Grade 10, Cambridge IGCSE)
   These are the original marks from the StudyBoard project, carried over
   unchanged. Everything here can be edited in the app (changes are saved
   in the browser). Use Profile → Data → "Reset to original data" to restore.

   g(date, title, category, label, grade, score, total) -> marked assessment
   s(date, title, category, label, status)              -> unmarked task
   ========================================================================== */
(function () {
const g = (date, title, kind, label, grade, score, total) => ({ date, title, kind, label, grade, score, total });
const s = (date, title, kind, label, status) => ({ date, title, kind, label, status });

const RAW = [
  { name: "English", color: "#2f80ed", tasks: [
    g("", "End Semester Paper 1", "End Sem", "End Semester Assessment", "", 66, 80),
    g("", "End Semester Paper 2", "End Sem", "End Semester Assessment", "", 64, 80),
    g("", "Assessed Task - 2", "Assessed Task", "Assessed Task", "A", 28, 40),
    s("Oct 7", "Newspaper Report - The Duvall Family", "Summative", "Classwork", "Complete"),
    g("Sep 10", "Mid Semester Summative 1", "Mid Sem", "Mid Semester Summative Assessment", "A", 53, 75),
    g("Aug 12", "Assessed Task 1 - Writers' Effect_Paper 1", "Assessed Task", "Assessed Task", "B", 19, 30),
  ]},
  { name: "Economics", color: "#f2994a", tasks: [
    g("Dec 9", "ESA - Paper 2", "End Sem", "YEA Paper 1", "A*", 76, 80),
    g("Dec 9", "ESA - Paper 1", "End Sem", "YEA Paper 1", "A*", 38, 40),
    g("Nov 4", "Sem 1 - Assessed Task 2", "Assessed Task", "Semester 1 Assessed Task 2", "A*", 17, 20),
    s("Sep 30", "Past paper questions practice", "Formative", "Classwork", "Complete"),
    s("Sep 25", "Worksheet - Benefits of international trade", "Formative", "Classwork", "Complete"),
    s("Sep 23", "Socratic seminar - International trade and globalization", "Formative", "Classwork", "Complete"),
    g("Sep 8", "MID SEM PAPER 2", "Mid Sem", "Mid Semester Exam", "A*", 76, 80),
    s("Aug 19", "Worksheet_PED_Mixed Economy", "Formative", "Homework", "Complete"),
    g("Aug 5", "Sem 1 - Assessed Task 1", "Assessed Task", "Semester 1 Assessed Task 1", "A*", 20, 20),
    s("Aug 2", "Market Failure - homework", "Formative", "Homework", "—"),
  ]},
  { name: "Hindi", color: "#eb5757", tasks: [
    g("", "End Semester Assessment", "End Sem", "End Semester - paper 1 R&W + Listening", "A", 76.34, 100),
    g("Nov 14", "Assessed Task", "Assessed Task", "Assessed task", "A*", 28, 35),
    s("Oct 5", "पठन अभ्यास १,2,3", "Summative", "Formative Assessment", "Complete"),
    s("Sep 23", "vachan- Sudharatmak kaary patrika", "Formative", "Formative Assessment", "Not Assessed Yet"),
    g("Sep 9", "Mid Sem Assessment, Paper 2 - Listening", "Mid Sem", "Mid Semester Summative", "A*", 32, 40),
    g("Sep 9", "Mid Sem Assessment, Paper 1 - Reading And Writing", "Mid Sem", "Mid Semester Summative", "A", 46, 60),
    s("Aug 31", "classwork", "Summative", "Classwork", "Not Assessed Yet"),
    s("Aug 24", "sudharatmak - kary (Worksheet)", "Formative", "Home Work", "Complete"),
    s("Aug 19", "Writing-skill (Sudharatmak) Worksheet", "Formative", "Classwork", "Complete"),
    s("Aug 17", "weekend homework", "Summative", "Home Work", "Complete"),
    g("Aug 11", "Assessed task 1", "Assessed Task", "Assessed task", "B", 21, 30),
    g("Aug 5", "श्रवण अभ्यास Formative Assessment 2", "Formative", "Formative Assessment", "A", 30, 40),
    s("Jul 30", "पठन अभ्यास", "Summative", "Formative Assessment", "N/A"),
    s("Jul 27", "Weekend homework", "Summative", "Home Work", "Not Submitted"),
    s("Jul 21", "Reading exercise", "Summative", "Home Work", "—"),
  ]},
  { name: "Global Perspectives", color: "#56ccf2", tasks: [
    g("", "End Semester Assessment", "End Sem", "End Semester Assessment", "", 60, 70),
    g("Nov 6", "Assessed Task 2", "Assessed Task", "Assessed Task", "A*", 17, 20),
    s("Oct 9", "Individual Report Submission", "Formative", "Class Task", "Complete"),
    s("Sep 25", "Individual Report Final Submission", "Formative", "Class Task", "Complete"),
    g("Sep 7", "Mid Semester Assessment 1", "Mid Sem", "MSSA", "A", 30, 40),
    s("Aug 10", "Explanation of Research and Planning", "Assessed Task", "Assessed Task", "Submitted"),
  ]},
  { name: "Chemistry", color: "#27ae60", tasks: [
    g("", "End Semester Assessment 1", "End Sem", "End Semester Assessment", "", 27, 40),
    g("", "End Semester Assessment 2", "End Sem", "End Semester Assessment", "", 27, 40),
    g("", "End Semester Assessment 3", "End Sem", "End Semester Assessment", "", 68, 80),
    g("", "Pre-Assessment ESA P-4", "Formative", "Classwork", "A", 70, 80),
    g("Nov 12", "Pre-Assessment for ESA: Paper-2 (MCQ)", "Formative", "Formative", "A", 35, 40),
    g("Nov 6", "Assessed Task-2 (Sem-1): Chemistry IG-10", "Assessed Task", "Assessed Task", "B", 15, 20),
    s("Nov 6", "Additional Practice Question: Paper-6 Q-4 (Planning, Organic)", "Formative", "Homework", "N/A"),
    s("Nov 5", "Pre-Assessment for AT-2", "Formative", "Homework", "N/A"),
    s("Nov 2", "Practice Worksheet: Unit 16 (Organic Chemistry)", "Formative", "Homework", "N/A"),
    g("Sep 14", "IG-10 MSA P-4", "Mid Sem", "Mid-Semester Assessment Paper-4", "A", 51, 60),
    g("Sep 14", "IG-10 MSA P-2", "Mid Sem", "Mid-Semester Assessment Paper-2", "A", 34, 40),
    s("Sep 14", "Additional Practice Worksheet-2: Unit 13, 14, 15", "Formative", "Homework", "N/A"),
    g("Sep 11", "Pre-Assessment for MSA-1 Paper-4", "Formative", "Pre-Assessments", "A", 51, 65),
    g("Sep 10", "Pre-Assessment for MSA-1 Paper-2", "Formative", "Pre-Assessments", "A", 33, 40),
    s("Sep 3", "Additional Practice Worksheet-1: Unit 3-12", "Formative", "Formative", "N/A"),
    s("Aug 31", "Graded Formative-2: Unit 13, 14, 15", "Formative", "Formative", "N/A"),
    g("Aug 27", "Revision Worksheet-11: Unit 11, 12", "Formative", "Formative", "A*", 31, 32),
    g("Aug 24", "Revision Worksheet-10: Unit 8, 9, 10", "Formative", "Formative", "A", 32, 37),
    g("Aug 21", "Revision Worksheet-9: Unit 18, 19", "Formative", "Formative", "B", 39, 56),
    g("Aug 20", "Revision Worksheet-8: Unit 6, 7", "Formative", "Formative", "A", 31, 37),
    s("Aug 17", "Revision Worksheet-7: Unit 4, 5", "Formative", "Formative", "N/A"),
    g("Aug 14", "Graded Formative-1: Unit 13, 14", "Formative", "Formative", "C", 22, 36),
    s("Aug 13", "Unit 14.4-14.5: End of Topic Worksheet", "Formative", "Formative", "Complete"),
    g("Aug 13", "Assessed Task-1 (Sem-1): Chemistry/EVM Collab Project", "Assessed Task", "Assessed Task", "A*", 23, 25),
    s("Aug 10", "Unit 14: End of Topic Worksheet 14.2-14.3", "Formative", "Homework", "Complete"),
    s("Jul 31", "Practical Worksheet: WS-3: U-13", "Formative", "Formative", "N/A"),
    s("Jul 24", "End-of-unit Worksheet: WS-2 Unit-13", "Formative", "Formative", "Complete"),
    s("Jul 23", "End-of-unit Worksheet: WS-1: Unit-15", "Formative", "Formative", "Complete"),
    s("Jul 17", "Revision Worksheet (Grade-9 syllabus)", "Formative", "Formative", "—"),
  ]},
  { name: "Physics", color: "#9b51e0", tasks: [
    g("", "End Semester Assessment 1", "End Sem", "End Semester Assessment", "", 38, 40),
    g("", "End Semester Assessment 2", "End Sem", "End Semester Assessment", "", 35, 40),
    g("", "End Semester Assessment 3", "End Sem", "End Semester Assessment", "", 60, 80),
    g("", "Mid Semester Assessment 1", "Mid Sem", "Mid Semester Assessment", "", 51, 60),
    g("", "Mid Semester Assessment 2", "Mid Sem", "Mid Semester Assessment", "", 35, 40),
    g("", "Assessed Task 1", "Assessed Task", "Assessed Task", "", 17, 20),
    g("", "Assessed Task 2", "Assessed Task", "Assessed Task", "", 19, 20),
  ]},
  { name: "International Mathematics", color: "#2d9c9c", tasks: [
    g("", "End Semester Assessment 1", "End Sem", "End Semester Assessment", "", 45, 50),
    g("", "End Semester Assessment 2", "End Sem", "End Semester Assessment", "", 65, 80),
    g("", "End Semester Assessment 3", "End Sem", "End Semester Assessment", "", 63, 80),
    g("", "Mid Semester Assessment", "Mid Sem", "Mid Semester Assessment", "", 70, 75),
    g("", "Assessed Task 1", "Assessed Task", "Assessed Task", "", 27, 30),
    g("", "Assessed Task 2", "Assessed Task", "Assessed Task", "", 22, 30),
  ]},
  { name: "Computer Science", color: "#e2557b", tasks: [
    g("", "Paper 2 End Semester", "End Sem", "Semester_Paper 2", "A*", 66, 75),
    g("Nov 19", "Paper 1 End Semester", "End Sem", "Semester_Paper 1", "A*", 72, 75),
    g("Nov 6", "AT2 - Sem 1", "Assessed Task", "Assessed task", "A*", 20, 20),
    s("Nov 5", "15 marker breakdown - O/N 2024 qp 23", "Summative", "Classwork", "Complete"),
    s("Oct 6", "Paper 1 practise", "Summative", "Classwork", "Not Assessed Yet"),
    s("Sep 18", "Unit 8_2D arrays", "Summative", "Classwork", "Complete"),
    g("Sep 9", "Mid-Sem exam", "Mid Sem", "Mid-Sem", "A*", 45, 50),
    s("Aug 25", "Formative task_P2", "Summative", "Classwork", "Complete"),
    s("Aug 24", "IGCSE March 2026 P2", "Summative", "Homework", "Complete"),
    g("Aug 20", "AT1 - Sem 1", "Assessed Task", "Assessed task", "A*", 18, 20),
    s("Aug 18", "Paper 2 classwork", "Summative", "Classwork", "Complete"),
    s("Jul 30", "Paper practise", "Summative", "Classwork", "—"),
  ]},
];

/* Class details. teacher/room can be edited from each class's Overview tab. */
const META = {
  "English":                   { id: "eng",  code: "0500", full: "CAIE IGCSE First Language English", group: "Language and Literature", short: "ENG", color: "#2f6fb5", room: "10B" },
  "Economics":                 { id: "econ", code: "0455", full: "CAIE IGCSE Economics", group: "Individuals and Societies", short: "ECO", color: "#b86b1f", room: "" },
  "Hindi":                     { id: "hin",  code: "0549", full: "CAIE IGCSE Hindi as a Second Language", group: "Language Acquisition", short: "HIN", color: "#b8403a", room: "" },
  "Global Perspectives":       { id: "gp",   code: "0457", full: "CAIE IGCSE Global Perspectives", group: "Individuals and Societies", short: "GP", color: "#2a8a9e", room: "" },
  "Chemistry":                 { id: "chem", code: "0620", full: "CAIE IGCSE Chemistry (Extended)", group: "Sciences", short: "CHE", color: "#3c8a4a", room: "" },
  "Physics":                   { id: "phy",  code: "0625", full: "CAIE IGCSE Physics (Extended)", group: "Sciences", short: "PHY", color: "#6b4fa8", room: "" },
  "International Mathematics": { id: "math", code: "0607", full: "CAIE IGCSE Mathematics – International (Extended)", group: "Mathematics", short: "MAT", color: "#1f7a6e", room: "" },
  "Computer Science":          { id: "cs",   code: "0478", full: "CAIE IGCSE Computer Science", group: "Design and Technology", short: "CS", color: "#a3456b", room: "" },
};

/* Cambridge IGCSE grade thresholds, June 2026 (as used in the original project).
   Used to give a letter to work marked in points only, and for subject overall grades. */
const BOUNDARIES = {
  eng:  { src: "0500, papers 12 + 22", max: 160, g: { "A*": 107, A: 96, B: 85, C: 74, D: 63, E: 53, F: 41, G: 29 } },
  gp:   { src: "0457, components 02 + 03 + 12", max: 200, g: { "A*": 154, A: 139, B: 124, C: 109, D: 98, E: 87, F: 77, G: 67 } },
  chem: { src: "0620, papers 22 + 42 + 62", max: 200, g: { "A*": 169, A: 139, B: 109, C: 80, D: 68, E: 57, F: 46, G: 35 } },
  phy:  { src: "0625, papers 22 + 42 + 62", max: 200, g: { "A*": 161, A: 134, B: 107, C: 80, D: 70, E: 61, F: 51, G: 41 } },
  math: { src: "0607, papers 22 + 42 + 62", max: 250, g: { "A*": 219, A: 189, B: 145, C: 101, D: 81, E: 61 } },
};

const MON = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 };
const iso = (d) => {
  if (!d) return "";
  const [m, day] = d.split(" ");
  return `2026-${String(MON[m] + 1).padStart(2, "0")}-${String(+day).padStart(2, "0")}`;
};
const STATUS_MAP = { "Complete": "Complete", "Submitted": "Submitted", "Not Assessed Yet": "Submitted", "Not Submitted": "Not submitted", "N/A": "Not required", "—": "No status" };

const classes = [];
const tasks = [];
let n = 0;
RAW.forEach((c) => {
  const m = META[c.name];
  classes.push({
    id: m.id, name: c.name, full: m.full, code: m.code, group: m.group, short: m.short, color: m.color,
    teacher: c.name + " Department", room: m.room, year: "Grade 10", section: "IG-10",
    weights: { "End Sem": 50, "Mid Sem": 30, "Assessed Task": 20, "Summative": 0, "Formative": 0 },
  });
  c.tasks.forEach((t) => {
    const marked = t.total != null;
    tasks.push({
      id: "t" + (++n), classId: m.id, title: t.title, category: t.kind, label: t.label,
      date: iso(t.date), score: marked ? t.score : null, total: marked ? t.total : null, grade: t.grade || "",
      status: marked ? "Graded" : (STATUS_MAP[t.status] || "No status"),
      description: "", submission: null, feedback: [], term: "Semester 1",
    });
  });
});

/* A few upcoming pieces of work so Upcoming / Calendar have something in them.
   They are placeholders — edit or delete them freely. */
const upcoming = [
  ["hin",  "2026-12-11", "निबंध लेखन अभ्यास (Essay writing practice)", "Formative", "Home Work", 20, "Write a 200–250 word essay on one of the topics shared in class. Focus on paragraphing and connectives."],
  ["phy",  "2026-12-14", "Electromagnetic Induction Problem Set", "Formative", "Homework", 30, "Questions 1–12 from the Unit 4.5 problem set. Show all working, including units."],
  ["chem", "2026-12-15", "Paper 6 Practice: Planning an Investigation", "Formative", "Homework", 40, "Attempt the two planning questions. Include a variables table, method, and a results table template."],
  ["cs",   "2026-12-16", "Pseudocode Practice: Files and 2D Arrays", "Summative", "Classwork", 25, "Complete the three pseudocode tasks. Upload your solution as a text file or link."],
  ["math", "2026-12-18", "Past Paper 0607/42 Practice", "Formative", "Homework", 120, "Full paper under timed conditions (2 h 15 min). Mark using the scheme and note corrections."],
  ["eng",  "2027-01-08", "Winter Break Reading Log", "Formative", "Homework", 20, "Keep a reading log of at least two texts over the break, with a short reflection on the writer's effects for each."],
  ["econ", "2027-01-12", "Pre-reading: Economic Development", "Formative", "Homework", null, "Read the introduction to Unit 5 and make notes on indicators of living standards."],
  ["gp",   "2027-01-15", "Team Project: Research Log", "Assessed Task", "Assessed Task", 25, "Submit your individual research log for the team project, including sources and evaluation of each."],
];
upcoming.forEach(([cid, date, title, kind, label, total, desc]) => tasks.push({
  id: "t" + (++n), classId: cid, title, category: kind, label, date, score: null, total, grade: "",
  status: "Pending", description: desc, submission: null, feedback: [], term: kind === "Assessed Task" || date >= "2027" ? "Semester 2" : "Semester 1",
}));

const events = [
  { id: "e1", title: "End of Semester Assessments", date: "2026-11-17", end: "2026-12-09", type: "exam", time: "", notes: "End Semester Assessment window." },
  { id: "e2", title: "Semester 1 reports published", date: "2026-12-12", end: "", type: "event", time: "", notes: "" },
  { id: "e3", title: "Parent–Teacher Conferences", date: "2026-12-17", end: "", type: "event", time: "09:00", notes: "Sign up for slots with each subject teacher." },
  { id: "e4", title: "Winter Break", date: "2026-12-19", end: "2027-01-04", type: "holiday", time: "", notes: "" },
  { id: "e5", title: "Semester 2 begins", date: "2027-01-05", end: "", type: "event", time: "08:15", notes: "" },
  { id: "e6", title: "Diwali Break", date: "2026-11-07", end: "2026-11-11", type: "holiday", time: "", notes: "" },
  { id: "e7", title: "Mid Semester Assessments", date: "2026-09-07", end: "2026-09-14", type: "exam", time: "", notes: "" },
];

const announcements = [
  { id: "a1", classId: null, author: "School Office", date: "2026-12-08", title: "Semester 1 reports — publication date", body: "Semester 1 reports will be available in the Reports section from 12 December. Please review your subject comments before Parent–Teacher Conferences.", read: false },
  { id: "a2", classId: null, author: "Grade 10 Coordinator", date: "2026-12-04", title: "End Semester Assessments: papers returned", body: "Marked ESA papers are being returned in class this week. Check each subject's Assessment History and raise any queries with your teacher before 11 December.", read: false },
  { id: "a3", classId: null, author: "School Office", date: "2026-11-28", title: "Winter Break dates", body: "Winter Break runs from 19 December to 4 January. Semester 2 begins on Tuesday 5 January.", read: true },
  { id: "a4", classId: "gp", author: "Global Perspectives", date: "2026-12-05", title: "Team Project groups for Semester 2", body: "Team Project groups and topics will be confirmed in the first week of January. Start your research log over the break.", read: false },
  { id: "a5", classId: "chem", author: "Chemistry", date: "2026-12-03", title: "Paper 6 practice before the break", body: "A Paper 6 planning task has been set for 15 December. Use the planning checklist in Resources.", read: true },
  { id: "a6", classId: "math", author: "International Mathematics", date: "2026-12-02", title: "Calculator check", body: "Make sure your graphic display calculator is in exam mode for practice papers.", read: true },
];

const L = (classId, title, type, url, note) => ({ classId, title, type, url, note });
const resources = [
  L(null, "Cambridge IGCSE syllabus finder", "Link", "https://www.cambridgeinternational.org/programmes-and-qualifications/cambridge-upper-secondary/cambridge-igcse/subjects/", "Syllabus documents for every subject."),
  L(null, "Grade 10 assessment calendar", "Document", "", "Key assessment windows for the year — see Calendar."),
  L("eng", "0500 syllabus (2027–2029)", "Link", "https://www.cambridgeinternational.org/programmes-and-qualifications/cambridge-igcse-english-first-language-0500/", ""),
  L("eng", "Writer's effect: planning frame", "Document", "", "Use for Paper 1, Question 2(d)."),
  L("econ", "0455 syllabus", "Link", "https://www.cambridgeinternational.org/programmes-and-qualifications/cambridge-igcse-economics-0455/", ""),
  L("econ", "Diagram checklist: demand and supply", "Document", "", ""),
  L("hin", "0549 syllabus", "Link", "https://www.cambridgeinternational.org/programmes-and-qualifications/cambridge-igcse-hindi-as-a-second-language-0549/", ""),
  L("gp", "0457 syllabus", "Link", "https://www.cambridgeinternational.org/programmes-and-qualifications/cambridge-igcse-global-perspectives-0457/", ""),
  L("gp", "Team Project guide", "Document", "", "Stages, deadlines and assessment criteria for the Team Project."),
  L("chem", "0620 syllabus", "Link", "https://www.cambridgeinternational.org/programmes-and-qualifications/cambridge-igcse-chemistry-0620/", ""),
  L("chem", "Paper 6 planning checklist", "Document", "", "Variables, method, safety, results table, processing."),
  L("phy", "0625 syllabus", "Link", "https://www.cambridgeinternational.org/programmes-and-qualifications/cambridge-igcse-physics-0625/", ""),
  L("phy", "Formula and units sheet", "Document", "", ""),
  L("math", "0607 syllabus", "Link", "https://www.cambridgeinternational.org/programmes-and-qualifications/cambridge-igcse-mathematics-international-0607/", ""),
  L("cs", "0478 syllabus", "Link", "https://www.cambridgeinternational.org/programmes-and-qualifications/cambridge-igcse-computer-science-0478/", ""),
  L("cs", "Pseudocode guide for teachers and students", "Document", "", "Cambridge pseudocode conventions."),
].map((r, i) => ({ id: "r" + (i + 1), added: "2026-08-01", ...r }));

const timetable = {
  Mon: [], Tue: [], Thu: [], Fri: [],
  Wed: [
    { start: "08:15", end: "09:00", classId: "math", room: "" },
    { start: "09:20", end: "10:05", classId: "eng", room: "10B" },
    { start: "10:10", end: "10:55", classId: "eng", room: "10B" },
  ],
};

window.SEED = {
  version: 1,
  student: { name: "Samara Kothari", school: "RP Goenka International School", grade: "Grade 10", homeroom: "10B", studentId: "", programme: "Cambridge IGCSE", year: "2026 – 2027", term: "Semester 1" },
  prefs: { calendarView: "month", weekStart: 1, gradeMethod: "weighted" },
  classes, tasks, events, announcements, resources, timetable, BOUNDARIES,
};
})();
