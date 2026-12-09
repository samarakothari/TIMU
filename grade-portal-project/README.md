# Lyceum — student portal

A school-management-style student portal for Grade 10 (Cambridge IGCSE), Semester 1 2026.
Plain HTML/CSS/JS with no build step: open `index.html` in a browser, or serve the folder
(`python3 -m http.server`) and visit `http://localhost:8000`.

## Sections
- **Dashboard** – student details, upcoming deadlines, recent grades, classes, today's schedule, announcements, academic updates, quick links
- **Classes** – a workspace per subject: Overview, Assignments, Resources, Assessment History, Announcements, Teacher Feedback, Grades (editable category weights)
- **Assignments** – All / Upcoming / Submitted / Completed / Overdue, filters, sorting, paging; each task has its own page (submit work, enter marks, feedback, edit/delete)
- **Calendar** – month and week views with deadlines, exams, submissions, events and holidays; add and edit events
- **Grades** – gradebook with subject summary, grade distribution, per-subject breakdown and trend
- **Reports** – semester report, subject breakdown, assessment history and progress summary (printable)
- **Resources** – per-course and school-wide links and documents
- **Profile** – personal details, timetable, preferences (grade method, calendar), export / import / reset

## Data
- Seed data (all original marks for the 8 subjects) is in `js/data.js`.
- Changes are saved in the browser's localStorage. Profile → Data can export, import or reset.
- Letters for work marked in points only use the Cambridge IGCSE June 2026 thresholds where available
  (marked † in tables); other subjects use an indicative scale.
- Overall subject grades default to weighted categories: End Sem 50%, Mid Sem 30%, Assessed Tasks 20%.
