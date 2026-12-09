/* ==========================================================================
   Shared domain pieces used by several pages:
   assignment table, task / event / feedback / resource forms, generated
   progress comments
   ========================================================================== */
(function () {
  const { esc, icon } = UI;
  const A = App.actions;

  /* ---------- assignment table ---------- */
  function assignmentTable(id, rows, { showClass = true, emptyText, pageSize } = {}) {
    const cols = [
      { key: "title", label: "Assignment", sort: (t) => t.title.toLowerCase(),
        render: (t) => `<a class="strong-link" href="#/assignments/${t.id}">${esc(t.title)}</a><div class="cell-sub">${esc(t.label)}</div>` },
      showClass && { key: "class", label: "Course", sort: (t) => Store.cls(t.classId).name,
        render: (t) => { const c = Store.cls(t.classId); return `<span class="nowrap">${UI.classDot(c)}${esc(c.name)}</span>`; } },
      { key: "cat", label: "Category", sort: (t) => G.CATEGORIES.indexOf(t.category), render: (t) => UI.catTag(t.category) },
      { key: "due", label: "Due date", cls: "nowrap", sort: (t) => t.date || null,
        render: (t) => t.date ? `${D.fmt(t.date)}${S.bucket(t) === "upcoming" ? `<div class="cell-sub">${D.relative(t.date)}</div>` : ""}` : '<span class="muted" title="No date recorded">—</span>' },
      { key: "status", label: "Status", sort: (t) => S.label(t), render: (t) => UI.statusBadge(t) },
      { key: "grade", label: "Grade", cls: "c", sort: (t) => { const l = G.letter(t); return l ? G.LETTERS.indexOf(l) : null; },
        render: (t) => UI.gradeChip(G.letter(t), G.letterDerived(t)) },
      { key: "marks", label: "Marks", cls: "r nowrap", sort: (t) => (G.marked(t) ? G.pct(t) : null),
        render: (t) => G.marked(t) ? `<b>${G.fmtScore(t.score)}</b> / ${G.fmtScore(t.total)}` : t.total ? `<span class="muted">– / ${G.fmtScore(t.total)}</span>` : '<span class="muted">—</span>' },
      { key: "max", label: "Max", cls: "r", sort: (t) => t.total, render: (t) => t.total != null ? G.fmtScore(t.total) : '<span class="muted">—</span>' },
    ].filter(Boolean);
    return App.table(id, cols, rows, { rowHref: (t) => `#/assignments/${t.id}`, emptyText: emptyText || "No assignments match these filters.", defaultSort: { key: "due", dir: "desc" }, pageSize });
  }

  /* ---------- task form ---------- */
  function taskForm(t, presetClass) {
    const isNew = !t;
    t = t || { classId: presetClass || Store.state.classes[0].id, title: "", category: "Formative", label: "Homework", date: D.todayISO(), score: null, total: null, grade: "", status: "Pending", description: "", term: Store.state.student.term };
    UI.modal({
      title: isNew ? "New assignment" : "Edit assignment",
      wide: true,
      fields: [
        { name: "title", label: "Title", value: t.title, required: true },
        { name: "classId", label: "Course", type: "select", options: Store.state.classes.map((c) => [c.id, c.name]), value: t.classId, half: true },
        { name: "category", label: "Assessment category", type: "select", options: G.CATEGORIES.map((c) => [c, G.CATEGORY_NAMES[c]]), value: t.category, half: true },
        { name: "label", label: "Task type / label", value: t.label, half: true, placeholder: "e.g. Homework, Classwork" },
        { name: "date", label: "Due date", type: "date", value: t.date, half: true },
        { name: "status", label: "Status", type: "select", options: ["Pending", "Submitted", "Complete", "Graded", "Not submitted", "Not required", "No status"], value: t.status, half: true },
        { name: "term", label: "Term", type: "select", options: ["Semester 1", "Semester 2"], value: t.term || "Semester 1", half: true },
        { name: "score", label: "Marks obtained", type: "number", step: "any", min: 0, value: t.score, half: true },
        { name: "total", label: "Maximum marks", type: "number", step: "any", min: 0, value: t.total, half: true },
        { name: "grade", label: "Grade awarded by teacher", type: "select", options: [["", "— (derive from mark)"], ...G.LETTERS.map((l) => [l, l])], value: t.grade, half: true, help: "Leave blank to derive the letter from grade thresholds." },
        { name: "description", label: "Description", type: "textarea", value: t.description, rows: 4 },
      ],
      danger: isNew ? null : "Delete assignment",
      onDanger: () => deleteTask(t),
      onSubmit: (d) => {
        const score = d.score === "" ? null : +d.score, total = d.total === "" ? null : +d.total;
        if (score != null && (total == null || total <= 0)) return "Enter the maximum marks for a marked assignment.";
        if (score != null && score > total) return "Marks obtained cannot be more than the maximum marks.";
        let status = d.status;
        if (score != null && ["Pending", "Submitted", "No status"].includes(status)) status = "Graded";
        if (score == null && status === "Graded") status = "Complete";
        const item = Object.assign({}, t, {
          id: t.id || Store.uid("t"), title: d.title.trim(), classId: d.classId, category: d.category, label: d.label.trim(),
          date: d.date, status, term: d.term, score, total, grade: d.grade, description: d.description.trim(),
          submission: t.submission || null, feedback: t.feedback || [],
        });
        Store.upsert("tasks", item);
        UI.toast(isNew ? "Assignment created" : "Assignment saved");
        if (isNew) App.go("#/assignments/" + item.id); else App.render(true);
      },
    });
  }
  function deleteTask(t) {
    UI.confirmBox("Delete assignment", `Delete “${t.title}”? Its marks, submission and feedback will be removed.`, () => {
      Store.remove("tasks", t.id);
      UI.toast("Assignment deleted");
      const r = App.parseHash();
      if (r.section === "assignments" && r.parts[1] === t.id) App.go("#/assignments"); else App.render(true);
    });
  }
  A.newTask = (el) => taskForm(null, el.dataset.class);
  A.editTask = (el) => taskForm(Store.task(el.dataset.id));
  A.deleteTask = (el) => deleteTask(Store.task(el.dataset.id));

  /* ---------- feedback ---------- */
  function feedbackForm(taskId, fb, presetClass) {
    const isNew = !fb;
    const choices = (presetClass ? Store.tasksFor(presetClass) : Store.state.tasks).slice().sort((a, b) => G.sortDate(b).localeCompare(G.sortDate(a)));
    UI.modal({
      title: isNew ? "Record feedback" : "Edit feedback",
      fields: [
        !taskId && { name: "taskId", label: "Assignment", type: "select", options: choices.map((t) => [t.id, `${Store.cls(t.classId).short} · ${t.title}`]), required: true },
        { name: "from", label: "From", type: "select", options: ["Teacher", "Self-reflection", "Peer"], value: fb ? fb.from : "Teacher", half: true },
        { name: "date", label: "Date", type: "date", value: fb ? fb.date : D.todayISO(), half: true },
        { name: "text", label: "Feedback", type: "textarea", value: fb ? fb.text : "", required: true, rows: 5 },
      ].filter(Boolean),
      danger: isNew ? null : "Delete",
      onDanger: () => { const t = Store.task(taskId); t.feedback = t.feedback.filter((f) => f.id !== fb.id); Store.save(); App.render(true); UI.toast("Feedback deleted"); },
      onSubmit: (d) => {
        const t = Store.task(taskId || d.taskId);
        const entry = { id: fb ? fb.id : Store.uid("f"), from: d.from, date: d.date, text: d.text.trim() };
        t.feedback = (t.feedback || []).filter((f) => f.id !== entry.id).concat(entry);
        Store.save(); App.render(true); UI.toast("Feedback saved");
      },
    });
  }
  A.addFeedback = (el) => feedbackForm(el.dataset.task || null, null, el.dataset.class);
  A.editFeedback = (el) => { const t = Store.task(el.dataset.task); feedbackForm(t.id, t.feedback.find((f) => f.id === el.dataset.id)); };

  function feedbackList(entries, { showTask = true } = {}) {
    if (!entries.length) return "";
    return `<ul class="fb-list">${entries.map(({ t, f }) => `<li>
      <div class="fb-head"><span class="fb-from fb-${f.from.replace(/\W/g, "")}">${esc(f.from)}</span>${showTask ? `<a href="#/assignments/${t.id}">${esc(t.title)}</a>` : ""}<span class="muted small">${D.fmt(f.date)}</span>
      <button class="icon-btn sm" data-act="editFeedback" data-task="${t.id}" data-id="${f.id}" title="Edit">${icon("edit", 13)}</button></div>
      <p>${esc(f.text)}</p></li>`).join("")}</ul>`;
  }

  /* ---------- generated progress comment ---------- */
  function progressComment(classId) {
    const c = Store.cls(classId);
    const marked = Store.tasksFor(classId).filter(G.marked);
    if (!marked.length) return `No marked work has been recorded in ${c.name} yet.`;
    const o = G.overall(classId), l = G.overallLetter(classId);
    const parts = [`Overall standing in ${c.name} is ${G.fmtPct(o)} (${l}), based on ${marked.length} marked piece${marked.length > 1 ? "s" : ""} of work.`];
    const ms = G.categoryAvg(classId, "Mid Sem"), es = G.categoryAvg(classId, "End Sem");
    if (ms != null && es != null) {
      const d = es - ms;
      parts.push(Math.abs(d) < 2
        ? `Performance was consistent between Mid Semester (${G.fmtPct(ms)}) and End of Semester (${G.fmtPct(es)}) assessments.`
        : d > 0 ? `End of Semester assessments (${G.fmtPct(es)}) improved on Mid Semester (${G.fmtPct(ms)}) by ${d.toFixed(1)} points.`
          : `End of Semester assessments (${G.fmtPct(es)}) were ${(-d).toFixed(1)} points below Mid Semester (${G.fmtPct(ms)}).`);
    }
    const summ = marked.filter((t) => G.MAIN.includes(t.category));
    if (summ.length >= 2) {
      const best = summ.reduce((a, b) => (G.pct(b) > G.pct(a) ? b : a));
      const worst = summ.reduce((a, b) => (G.pct(b) < G.pct(a) ? b : a));
      if (best !== worst) parts.push(`Strongest result: ${best.title} (${G.fmtPct(G.pct(best))}). Main area to revisit: ${worst.title} (${G.fmtPct(G.pct(worst))}).`);
    }
    const missing = Store.tasksFor(classId).filter((t) => S.bucket(t) === "overdue").length;
    if (missing) parts.push(`${missing} task${missing > 1 ? "s are" : " is"} marked as not submitted or overdue.`);
    return parts.join(" ");
  }

  /* ---------- events ---------- */
  const EVENT_TYPES = [["event", "School event"], ["exam", "Exam / assessment"], ["holiday", "Holiday"], ["meeting", "Meeting"], ["personal", "Personal"]];
  function eventForm(ev, presetDate) {
    const isNew = !ev;
    ev = ev || { title: "", date: presetDate || D.todayISO(), end: "", time: "", type: "personal", notes: "", classId: "" };
    UI.modal({
      title: isNew ? "Add event" : "Edit event",
      fields: [
        { name: "title", label: "Title", value: ev.title, required: true },
        { name: "date", label: "Date", type: "date", value: ev.date, required: true, half: true },
        { name: "end", label: "End date (optional)", type: "date", value: ev.end, half: true },
        { name: "time", label: "Start time (optional)", type: "time", value: ev.time, half: true },
        { name: "type", label: "Type", type: "select", options: EVENT_TYPES, value: ev.type, half: true },
        { name: "classId", label: "Course (optional)", type: "select", options: [["", "— None —"], ...Store.state.classes.map((c) => [c.id, c.name])], value: ev.classId || "" },
        { name: "notes", label: "Notes", type: "textarea", value: ev.notes, rows: 3 },
      ],
      danger: isNew ? null : "Delete event",
      onDanger: () => { Store.remove("events", ev.id); App.render(true); UI.toast("Event deleted"); },
      onSubmit: (d) => {
        if (d.end && d.end < d.date) return "The end date must be on or after the start date.";
        Store.upsert("events", Object.assign({}, ev, d, { id: ev.id || Store.uid("e"), title: d.title.trim(), end: d.end === d.date ? "" : d.end }));
        App.render(true); UI.toast(isNew ? "Event added" : "Event saved");
      },
    });
  }
  A.addEvent = (el) => eventForm(null, el.dataset.date);
  A.editEvent = (el) => eventForm(Store.state.events.find((e) => e.id === el.dataset.id));

  /* ---------- resources ---------- */
  function resourceForm(r, presetClass) {
    const isNew = !r;
    r = r || { title: "", type: "Link", url: "", note: "", classId: presetClass || "" };
    UI.modal({
      title: isNew ? "Add resource" : "Edit resource",
      fields: [
        { name: "title", label: "Title", value: r.title, required: true },
        { name: "classId", label: "Course", type: "select", options: [["", "School-wide"], ...Store.state.classes.map((c) => [c.id, c.name])], value: r.classId || "", half: true },
        { name: "type", label: "Type", type: "select", options: ["Link", "Document", "Video", "Note"], value: r.type, half: true },
        { name: "url", label: "URL", type: "url", value: r.url, placeholder: "https://…" },
        { name: "note", label: "Description", type: "textarea", value: r.note, rows: 3 },
      ],
      danger: isNew ? null : "Delete resource",
      onDanger: () => { Store.remove("resources", r.id); App.render(true); UI.toast("Resource deleted"); },
      onSubmit: (d) => {
        if (d.url && !/^https?:\/\//i.test(d.url)) return "Links must start with http:// or https://";
        Store.upsert("resources", Object.assign({}, r, d, { id: r.id || Store.uid("r"), classId: d.classId || null, added: r.added || D.todayISO(), title: d.title.trim() }));
        App.render(true); UI.toast(isNew ? "Resource added" : "Resource saved");
      },
    });
  }
  A.addResource = (el) => resourceForm(null, el.dataset.class);
  A.editResource = (el) => resourceForm(Store.state.resources.find((r) => r.id === el.dataset.id));

  function resourceTable(id, rows, { showClass = true } = {}) {
    return App.table(id, [
      { key: "title", label: "Title", sort: (r) => r.title.toLowerCase(), render: (r) => `<span class="res-title">${icon(r.type === "Link" ? "link" : r.type === "Note" ? "note" : "file", 15)}${r.url ? `<a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.title)}</a>` : `<b>${esc(r.title)}</b>`}</span>${r.note ? `<div class="cell-sub">${esc(r.note)}</div>` : ""}` },
      showClass && { key: "class", label: "Course", sort: (r) => (r.classId ? Store.cls(r.classId).name : ""), render: (r) => { const c = r.classId && Store.cls(r.classId); return c ? `<span class="nowrap">${UI.classDot(c)}${esc(c.name)}</span>` : '<span class="muted">School-wide</span>'; } },
      { key: "type", label: "Type", sort: (r) => r.type, render: (r) => esc(r.type) },
      { key: "added", label: "Added", cls: "nowrap", sort: (r) => r.added, render: (r) => D.fmt(r.added) },
      { key: "act", label: "", cls: "r nowrap", render: (r) => `${r.url ? `<a class="icon-btn sm" href="${esc(r.url)}" target="_blank" rel="noopener" title="Open link">${icon("external", 13)}</a>` : ""}<button class="icon-btn sm" data-act="editResource" data-id="${r.id}" title="Edit">${icon("edit", 13)}</button>` },
    ].filter(Boolean), rows, { emptyText: "No resources have been added here yet." });
  }

  App.shared = { assignmentTable, taskForm, feedbackList, progressComment, eventForm, EVENT_TYPES, resourceTable };
})();
