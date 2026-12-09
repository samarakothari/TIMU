/* ==========================================================================
   Dashboard, Classes list, Class workspace
   ========================================================================== */
(function () {
  const { esc, icon } = UI;
  const { pageHead, tabs, panel, dl, btn, table } = App;
  const SH = App.shared;
  const A = App.actions;

  const recentGraded = (rows, n) => rows.filter(G.marked).sort((a, b) => G.sortDate(b).localeCompare(G.sortDate(a))).slice(0, n);
  const pending = (rows) => rows.filter((t) => ["upcoming", "overdue"].includes(S.bucket(t)))
    .sort((a, b) => (a.date || "9999").localeCompare(b.date || "9999"));
  const DAYKEYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  function eventsBetween(from, to) {
    return Store.state.events.filter((e) => (e.end || e.date) >= from && e.date <= to).sort((a, b) => a.date.localeCompare(b.date));
  }

  /* ======================= DASHBOARD ======================= */
  App.pages.dashboard = function () {
    const st = Store.state, today = D.todayISO();
    const overallAll = G.avg(st.classes.map((c) => G.overall(c.id)).filter((x) => x != null));
    const due = pending(st.tasks);
    const overdue = due.filter((t) => S.bucket(t) === "overdue");

    const studentStrip = `<section class="student-strip">
      <div class="avatar lg">${App.initials(st.student.name)}</div>
      <div class="ss-main"><div class="ss-name">${esc(st.student.name)}</div><div class="ss-sub">${esc(st.student.school)}</div></div>
      <div class="ss-facts">
        <div><span>Grade</span><b>${esc(st.student.grade)}</b></div>
        <div><span>Homeroom</span><b>${esc(st.student.homeroom || "—")}</b></div>
        <div><span>Programme</span><b>${esc(st.student.programme)}</b></div>
        <div><span>Academic year</span><b>${esc(st.student.year)}</b></div>
        <div><span>Term</span><b>${esc(st.student.term)}</b></div>
        <div><span>Overall average</span><b>${G.fmtPct(overallAll)}</b></div>
      </div></section>`;

    const deadlines = table("dash-due", [
      { key: "d", label: "Due", cls: "nowrap w-due", render: (t) => `<div class="due-date ${S.bucket(t)}"><b>${t.date ? D.fmt(t.date, "short") : "—"}</b><span>${t.date ? D.relative(t.date) : ""}</span></div>` },
      { key: "t", label: "Assignment", render: (t) => { const c = Store.cls(t.classId); return `<a class="strong-link" href="#/assignments/${t.id}">${esc(t.title)}</a><div class="cell-sub">${UI.classDot(c)}${esc(c.name)} · ${esc(t.category)}</div>`; } },
      { key: "s", label: "Status", cls: "r", render: (t) => UI.statusBadge(t) },
    ], due.slice(0, 7), { rowHref: (t) => `#/assignments/${t.id}`, emptyText: "No upcoming or overdue work. You're all caught up." });

    const recent = table("dash-recent", [
      { key: "t", label: "Assessment", render: (t) => { const c = Store.cls(t.classId); return `<a class="strong-link" href="#/assignments/${t.id}">${esc(t.title)}</a><div class="cell-sub">${UI.classDot(c)}${esc(c.name)}</div>`; } },
      { key: "c", label: "Category", render: (t) => UI.catTag(t.category) },
      { key: "m", label: "Marks", cls: "r nowrap", render: (t) => `${G.fmtScore(t.score)} / ${G.fmtScore(t.total)}` },
      { key: "p", label: "%", cls: "r", render: (t) => G.fmtPct(G.pct(t)) },
      { key: "g", label: "Grade", cls: "c", render: (t) => UI.gradeChip(G.letter(t), G.letterDerived(t)) },
    ], recentGraded(st.tasks, 7), { rowHref: (t) => `#/assignments/${t.id}` });

    const myClasses = table("dash-classes", [
      { key: "n", label: "Class", render: (c) => `<a class="strong-link" href="#/classes/${c.id}">${UI.classDot(c)}${esc(c.name)}</a><div class="cell-sub">${esc(c.full)}</div>` },
      { key: "t", label: "Teacher", render: (c) => esc(c.teacher) },
      { key: "u", label: "Due", cls: "c", render: (c) => { const n = pending(Store.tasksFor(c.id)).length; return n ? `<span class="pill">${n}</span>` : '<span class="muted">0</span>'; } },
      { key: "o", label: "Overall", cls: "r", render: (c) => G.fmtPct(G.overall(c.id)) },
      { key: "g", label: "Grade", cls: "c", render: (c) => UI.gradeChip(G.overallLetter(c.id)) },
    ], st.classes, { rowHref: (c) => `#/classes/${c.id}` });

    const dayKey = DAYKEYS[new Date().getDay()];
    const periods = (st.timetable[dayKey] || []).slice().sort((a, b) => a.start.localeCompare(b.start));
    const todayEvents = eventsBetween(today, today);
    const todayBlock = (periods.length || todayEvents.length)
      ? `<ul class="schedule">${todayEvents.map((e) => `<li><span class="sch-time">${e.time ? D.time12(e.time) : "All day"}</span><span class="sch-what"><b>${esc(e.title)}</b><span class="muted small">${esc(SH.EVENT_TYPES.find((x) => x[0] === e.type)[1])}</span></span></li>`).join("")}
        ${periods.map((p) => { const c = Store.cls(p.classId); return `<li><span class="sch-time">${D.time12(p.start)} – ${D.time12(p.end)}</span><span class="sch-what"><a href="#/classes/${c.id}">${UI.classDot(c)}${esc(c.name)}</a><span class="muted small">${p.room ? "Room " + esc(p.room) : ""}</span></span></li>`; }).join("")}</ul>`
      : `<div class="empty">No classes or events scheduled for today. <a href="#/profile/timetable">Edit timetable</a></div>`;

    const anns = st.announcements.slice().sort((a, b) => b.date.localeCompare(a.date)).slice(0, 4);
    const annBlock = `<ul class="ann-list">${anns.map((a) => { const c = a.classId && Store.cls(a.classId); return `<li class="${a.read ? "" : "unread"}"><a href="#" data-act="openAnnouncement" data-id="${a.id}"><span class="ann-title">${esc(a.title)}</span><span class="ann-meta">${c ? UI.classDot(c) + esc(c.name) : esc(a.author)} · ${D.fmt(a.date, "short")}</span></a></li>`; }).join("")}</ul>`;

    const updates = [];
    if (overdue.length) updates.push(`<li class="upd bad">${icon("alert", 14)}<span><a href="#/assignments?tab=overdue">${overdue.length} overdue task${overdue.length > 1 ? "s" : ""}</a> need${overdue.length > 1 ? "" : "s"} attention.</span></li>`);
    eventsBetween(today, D.addDays(today, 30)).slice(0, 5).forEach((e) => updates.push(`<li class="upd">${icon("calendar", 14)}<span><a href="#/calendar/month/${e.date}">${esc(e.title)}</a><span class="muted small"> · ${D.fmt(e.date, "short")}${e.end ? " – " + D.fmt(e.end, "short") : ""} (${e.date < today ? "until " + D.fmt(e.end, "short") : D.relative(e.date).toLowerCase()})</span></span></li>`));
    const best = st.classes.map((c) => [c, G.overall(c.id)]).filter(([, v]) => v != null).sort((a, b) => b[1] - a[1])[0];
    if (best) updates.push(`<li class="upd">${icon("grades", 14)}<span>Highest current average: <a href="#/classes/${best[0].id}/grades">${esc(best[0].name)}</a> at ${G.fmtPct(best[1])}.</span></li>`);
    updates.push(`<li class="upd">${icon("reports", 14)}<span><a href="#/reports">${esc(st.student.term)} report</a> is available to view and print.</span></li>`);

    const quick = `<ul class="quick">
      <li><a href="#/grades">${icon("grades", 15)}Gradebook</a></li>
      <li><a href="#/reports">${icon("reports", 15)}Semester report</a></li>
      <li><a href="#/calendar">${icon("calendar", 15)}Calendar</a></li>
      <li><a href="#" data-act="newTask">${icon("plus", 15)}New assignment</a></li>
      <li><a href="#" data-act="addEvent">${icon("plus", 15)}Add event</a></li>
      <li><a href="#/resources">${icon("resources", 15)}Resources</a></li>
      <li><a href="#/profile/timetable">${icon("clock", 15)}Timetable</a></li>
      <li><a href="https://www.cambridgeinternational.org/programmes-and-qualifications/cambridge-upper-secondary/cambridge-igcse/subjects/" target="_blank" rel="noopener">${icon("external", 15)}IGCSE syllabuses</a></li>
    </ul>`;

    return pageHead({ title: "Dashboard", sub: `${D.fmt(today, "long")}` })
      + studentStrip
      + `<div class="cols-main-side">
          <div class="col">
            ${panel(`Upcoming deadlines <span class="h-count">${due.length}</span>`, deadlines, { flush: true, actions: `<a href="#/assignments?tab=upcoming">View all</a>` })}
            ${panel("Recent grades", recent, { flush: true, actions: `<a href="#/grades">Gradebook</a>` })}
            ${panel("My classes", myClasses, { flush: true, actions: `<a href="#/classes">All classes</a>` })}
          </div>
          <div class="col side">
            ${panel(`Today <span class="h-sub">${D.DAYS[new Date().getDay()]} ${D.fmt(today, "short")}</span>`, todayBlock, { flush: true, actions: `<a href="#/calendar/week">Week</a>` })}
            ${panel("Announcements", annBlock, { flush: true, actions: st.announcements.some((a) => !a.read) ? `<a href="#" data-act="markAllRead">Mark all read</a>` : "" })}
            ${panel("Academic updates", `<ul class="upd-list">${updates.join("")}</ul>`, { flush: true })}
            ${panel("Quick links", quick, { flush: true })}
          </div></div>`;
  };

  /* ======================= CLASSES LIST ======================= */
  App.pages.classes = function (r) {
    if (r.parts[1]) return classWorkspace(r);
    const st = Store.state;
    const rows = table("classes", [
      { key: "n", label: "Class", sort: (c) => c.name, render: (c) => `<div class="cls-cell"><span class="cls-bar" style="background:${c.color}"></span><div><a class="strong-link" href="#/classes/${c.id}">${esc(c.name)}</a><div class="cell-sub">${esc(c.full)}</div></div></div>` },
      { key: "code", label: "Code", sort: (c) => c.code, render: (c) => `<span class="mono">${esc(c.code)}</span>` },
      { key: "g", label: "Subject group", sort: (c) => c.group, render: (c) => esc(c.group) },
      { key: "t", label: "Teacher", sort: (c) => c.teacher, render: (c) => esc(c.teacher) },
      { key: "tasks", label: "Tasks", cls: "r", sort: (c) => Store.tasksFor(c.id).length, render: (c) => Store.tasksFor(c.id).length },
      { key: "gr", label: "Marked", cls: "r", sort: (c) => Store.tasksFor(c.id).filter(G.marked).length, render: (c) => Store.tasksFor(c.id).filter(G.marked).length },
      { key: "due", label: "Due", cls: "r", sort: (c) => pending(Store.tasksFor(c.id)).length, render: (c) => { const n = pending(Store.tasksFor(c.id)).length; return n ? `<span class="pill">${n}</span>` : '<span class="muted">0</span>'; } },
      { key: "o", label: "Overall", cls: "w-pct", sort: (c) => G.overall(c.id), render: (c) => UI.pctBar(G.overall(c.id)) },
      { key: "l", label: "Grade", cls: "c", sort: (c) => G.LETTERS.indexOf(G.overallLetter(c.id)), render: (c) => UI.gradeChip(G.overallLetter(c.id)) },
    ], st.classes, { rowHref: (c) => `#/classes/${c.id}` });
    return pageHead({ crumbs: [["Classes"]], title: "Classes", sub: `${esc(st.student.grade)} · ${esc(st.student.year)} · ${st.classes.length} classes` })
      + panel("Enrolled classes", rows, { flush: true, actions: `<span class="muted small">Overall uses ${st.prefs.gradeMethod === "simple" ? "a simple average of summative work" : "category weights"} · <a href="#/profile/preferences">change</a></span>` });
  };

  /* ======================= CLASS WORKSPACE ======================= */
  const CLASS_TABS = [["overview", "Overview"], ["assignments", "Assignments"], ["resources", "Resources"], ["history", "Assessment History"], ["announcements", "Announcements"], ["feedback", "Teacher Feedback"], ["grades", "Grades"]];

  function classWorkspace(r) {
    const c = Store.cls(r.parts[1]);
    if (!c) return pageHead({ crumbs: [["Classes", "#/classes"], ["Not found"]], title: "Class not found" }) + UI.empty("This class does not exist.");
    const tab = CLASS_TABS.some(([k]) => k === r.parts[2]) ? r.parts[2] : "overview";
    const ts = Store.tasksFor(c.id);
    const counts = {
      assignments: ts.length,
      resources: Store.state.resources.filter((x) => x.classId === c.id).length,
      announcements: Store.state.announcements.filter((a) => a.classId === c.id).length,
      feedback: ts.reduce((n, t) => n + (t.feedback || []).length, 0),
    };
    const head = pageHead({
      crumbs: [["Classes", "#/classes"], [c.name, tab === "overview" ? null : `#/classes/${c.id}`], ...(tab !== "overview" ? [[CLASS_TABS.find(([k]) => k === tab)[1]]] : [])],
      title: c.name, accent: c.color,
      sub: `${esc(c.full)} <span class="dot-sep">·</span> <span class="mono">${esc(c.code)}</span> <span class="dot-sep">·</span> ${esc(c.teacher)}`,
      actions: btn("New task", { act: "newTask", icon: "plus", data: `data-class="${c.id}"` }) + btn("", { act: "editClass", icon: "edit", data: `data-id="${c.id}"`, title: "Edit class details" }),
    });
    const tabBar = tabs(CLASS_TABS.map(([k, l]) => [k, l, `#/classes/${c.id}${k === "overview" ? "" : "/" + k}`, counts[k]]), tab);
    return head + tabBar + `<div class="tab-body">${CLASS_VIEWS[tab](c, ts, r)}</div>`;
  }

  A.editClass = (el) => {
    const c = Store.cls(el.dataset.id);
    UI.modal({
      title: `Edit class details — ${c.name}`,
      fields: [
        { name: "teacher", label: "Teacher", value: c.teacher, required: true },
        { name: "room", label: "Room", value: c.room, half: true },
        { name: "section", label: "Section", value: c.section, half: true },
        { name: "full", label: "Course title", value: c.full },
        { name: "color", label: "Class colour", type: "color", value: c.color, half: true },
      ],
      onSubmit: (d) => { Object.assign(c, d); Store.save(); App.render(true); UI.toast("Class details saved"); },
    });
  };

  const CLASS_VIEWS = {
    overview(c, ts) {
      const up = pending(ts);
      const periods = Object.entries(Store.state.timetable).flatMap(([day, ps]) => ps.filter((p) => p.classId === c.id).map((p) => ({ day, ...p })));
      const anns = Store.state.announcements.filter((a) => a.classId === c.id).sort((a, b) => b.date.localeCompare(a.date));
      const catRows = G.CATEGORIES.map((cat) => [cat, G.categoryAvg(c.id, cat), ts.filter((t) => t.category === cat && G.marked(t)).length]).filter(([, , n]) => n);
      return `<div class="cols-main-side"><div class="col">
        ${panel("About this class", dl([
          ["Course", esc(c.full)], ["Syllabus code", `<span class="mono">${esc(c.code)}</span>`], ["Subject group", esc(c.group)],
          ["Teacher", esc(c.teacher)], ["Room", esc(c.room)], ["Year / section", `${esc(c.year)} · ${esc(c.section)}`],
          ["Schedule", periods.length ? periods.map((p) => `${p.day} ${D.time12(p.start)}–${D.time12(p.end)}`).join("<br>") : '<span class="muted">Not on timetable</span> · <a href="#/profile/timetable">add</a>'],
        ]), { actions: `<a href="#" data-act="editClass" data-id="${c.id}">Edit</a>` })}
        ${panel(`Upcoming work <span class="h-count">${up.length}</span>`, SH.assignmentTable("cls-up-" + c.id, up, { showClass: false, emptyText: "Nothing due in this class." }), { flush: true, actions: `<a href="#/classes/${c.id}/assignments">All assignments</a>` })}
        ${panel("Recent assessments", SH.assignmentTable("cls-rec-" + c.id, recentGraded(ts, 6), { showClass: false }), { flush: true, actions: `<a href="#/classes/${c.id}/history">Assessment history</a>` })}
      </div><div class="col side">
        ${panel("Current standing", `<div class="standing"><div><span class="muted small">Overall</span><b>${G.fmtPct(G.overall(c.id))}</b></div><div><span class="muted small">Grade</span>${UI.gradeChip(G.overallLetter(c.id))}</div><div><span class="muted small">Marked</span><b>${ts.filter(G.marked).length}</b></div></div>
          <table class="tbl compact"><thead><tr><th>Category</th><th class="r">Avg</th><th class="r">Weight</th></tr></thead><tbody>
          ${catRows.map(([cat, a]) => `<tr><td>${UI.catTag(cat)}</td><td class="r">${G.fmtPct(a)}</td><td class="r">${c.weights[cat] || 0}%</td></tr>`).join("") || '<tr class="empty-row"><td colspan="3">No marked work yet.</td></tr>'}</tbody></table>`, { flush: true, actions: `<a href="#/classes/${c.id}/grades">Grades</a>` })}
        ${panel("Class announcements", anns.length ? `<ul class="ann-list">${anns.slice(0, 3).map((a) => `<li class="${a.read ? "" : "unread"}"><a href="#" data-act="openAnnouncement" data-id="${a.id}"><span class="ann-title">${esc(a.title)}</span><span class="ann-meta">${esc(a.author)} · ${D.fmt(a.date, "short")}</span></a></li>`).join("")}</ul>` : UI.empty("No class announcements."), { flush: true, actions: `<a href="#/classes/${c.id}/announcements">All</a>` })}
        ${panel("Progress comment", `<p class="comment">${esc(SH.progressComment(c.id))}</p><div class="muted small">Generated from recorded marks.</div>`)}
      </div></div>`;
    },

    assignments(c, ts, r) {
      const f = r.query.status || "all";
      const groups = { all: ts, upcoming: ts.filter((t) => S.bucket(t) === "upcoming"), submitted: ts.filter((t) => S.bucket(t) === "submitted"), completed: ts.filter((t) => S.bucket(t) === "completed"), overdue: ts.filter((t) => S.bucket(t) === "overdue") };
      const seg = `<div class="seg">${Object.keys(groups).map((k) => `<a class="${k === f ? "active" : ""}" href="${App.hrefWith(`classes/${c.id}/assignments`, { status: k })}">${k[0].toUpperCase() + k.slice(1)} <span>${groups[k].length}</span></a>`).join("")}</div>`;
      return `<div class="toolbar">${seg}<span class="spacer"></span>${btn("New task", { act: "newTask", icon: "plus", kind: "btn-primary", data: `data-class="${c.id}"` })}</div>`
        + panel("", SH.assignmentTable("cls-asg-" + c.id, groups[f] || ts, { showClass: false, pageSize: 25 }), { flush: true });
    },

    resources(c) {
      const rows = Store.state.resources.filter((x) => x.classId === c.id);
      return `<div class="toolbar"><span class="muted small">${rows.length} resource${rows.length === 1 ? "" : "s"} for ${esc(c.name)}</span><span class="spacer"></span>${btn("Add resource", { act: "addResource", icon: "plus", kind: "btn-primary", data: `data-class="${c.id}"` })}</div>`
        + panel("", SH.resourceTable("cls-res-" + c.id, rows, { showClass: false }), { flush: true });
    },

    history(c, ts) {
      const rows = ts.filter(G.marked).sort((a, b) => G.sortDate(a).localeCompare(G.sortDate(b)));
      const summ = rows.filter((t) => G.MAIN.includes(t.category));
      const pts = summ.map((t) => ({ x: t.date ? D.fmt(t.date, "short") : t.category, y: G.pct(t), title: t.title, sub: G.letter(t), href: `#/assignments/${t.id}` }));
      let prev = null;
      const withDelta = rows.map((t) => { const d = prev == null ? null : G.pct(t) - prev; prev = G.pct(t); return { t, d }; }).reverse();
      const tbl = table("cls-hist-" + c.id, [
        { key: "date", label: "Date", cls: "nowrap", render: ({ t }) => t.date ? D.fmt(t.date) : '<span class="muted" title="No date recorded">—</span>' },
        { key: "t", label: "Assessment", render: ({ t }) => `<a class="strong-link" href="#/assignments/${t.id}">${esc(t.title)}</a><div class="cell-sub">${esc(t.label)}</div>` },
        { key: "c", label: "Type", render: ({ t }) => UI.catTag(t.category) },
        { key: "m", label: "Marks", cls: "r", render: ({ t }) => G.fmtScore(t.score) },
        { key: "x", label: "Max", cls: "r", render: ({ t }) => G.fmtScore(t.total) },
        { key: "p", label: "Percentage", cls: "w-pct", render: ({ t }) => UI.pctBar(G.pct(t)) },
        { key: "g", label: "Grade", cls: "c", render: ({ t }) => UI.gradeChip(G.letter(t), G.letterDerived(t)) },
        { key: "d", label: "Change", cls: "r nowrap", render: ({ d }) => d == null ? '<span class="muted">—</span>' : `<span class="delta ${d >= 0 ? "up" : "down"}">${d >= 0 ? "▲" : "▼"} ${Math.abs(d).toFixed(1)}</span>` },
      ], withDelta, { rowHref: ({ t }) => `#/assignments/${t.id}` });
      return panel("Summative trend <span class=\"h-sub\">End Sem, Mid Sem and Assessed Tasks, in semester order</span>", UI.lineChart(pts, { label: `${c.name} summative assessment percentages` }))
        + panel(`Assessment history <span class="h-count">${rows.length}</span>`, tbl, { flush: true, actions: '<span class="muted small">Change is against the previous marked assessment. † letter derived from thresholds.</span>' });
    },

    announcements(c) {
      const anns = Store.state.announcements.filter((a) => a.classId === c.id || a.classId === null).sort((a, b) => b.date.localeCompare(a.date));
      return panel("Announcements", anns.length ? `<ul class="ann-full">${anns.map((a) => `<li class="${a.read ? "" : "unread"}">
          <div class="af-head"><a href="#" data-act="openAnnouncement" data-id="${a.id}" class="ann-title">${esc(a.title)}</a>${a.classId ? "" : UI.badge("School-wide", "muted")}${a.read ? "" : UI.badge("New", "info")}</div>
          <div class="ann-meta">${esc(a.author)} · ${D.fmt(a.date, "long")}</div><p>${esc(a.body)}</p></li>`).join("")}</ul>` : UI.empty("No announcements."), { flush: true, actions: `<a href="#" data-act="markAllRead">Mark all read</a>` });
    },

    feedback(c, ts) {
      const entries = ts.flatMap((t) => (t.feedback || []).map((f) => ({ t, f }))).sort((a, b) => b.f.date.localeCompare(a.f.date));
      const list = entries.length ? SH.feedbackList(entries) : `<div class="empty">No feedback recorded yet. Use <b>Record feedback</b> to keep your teacher's comments with the work they refer to.</div>`;
      const summ = ts.filter((t) => G.marked(t) && G.MAIN.includes(t.category)).sort((a, b) => G.sortDate(b).localeCompare(G.sortDate(a)));
      return `<div class="cols-main-side"><div class="col">
        ${panel(`Feedback <span class="h-count">${entries.length}</span>`, list, { flush: true, actions: btn("Record feedback", { act: "addFeedback", icon: "plus", kind: "btn-sm", data: `data-class="${c.id}"` }) })}
        ${panel("Summative assessments", table("cls-fb-" + c.id, [
          { key: "t", label: "Assessment", render: (t) => `<a class="strong-link" href="#/assignments/${t.id}">${esc(t.title)}</a>` },
          { key: "g", label: "Result", cls: "nowrap", render: (t) => `${UI.gradeChip(G.letter(t), G.letterDerived(t))} <span class="muted small">${G.fmtPct(G.pct(t))}</span>` },
          { key: "f", label: "Feedback", cls: "r", render: (t) => (t.feedback || []).length ? `<span class="pill">${t.feedback.length}</span>` : `<button class="link-btn" data-act="addFeedback" data-task="${t.id}">Add</button>` },
        ], summ), { flush: true })}
      </div><div class="col side">
        ${panel("Progress comment", `<p class="comment">${esc(SH.progressComment(c.id))}</p><div class="muted small">Generated from recorded marks. This updates automatically when marks change.</div>`)}
      </div></div>`;
    },

    grades(c, ts) {
      const method = Store.state.prefs.gradeMethod;
      const sc = G.scale(c.id);
      let totalW = 0;
      const catRows = G.CATEGORIES.map((cat) => {
        const items = ts.filter((t) => t.category === cat && G.marked(t));
        const a = G.categoryAvg(c.id, cat);
        const w = +c.weights[cat] || 0;
        if (a != null && w > 0) totalW += w;
        return { cat, items, a, w };
      });
      const rows = catRows.map(({ cat, items, a, w }) => `<tr>
          <td>${UI.catTag(cat)} <span class="muted small">${esc(G.CATEGORY_NAMES[cat])}</span></td>
          <td class="r"><input class="weight-in" type="number" min="0" max="100" step="1" value="${w}" data-cat="${cat}" aria-label="Weight for ${cat}">%</td>
          <td class="r">${items.length}</td>
          <td class="w-pct">${UI.pctBar(a)}</td>
          <td class="r">${a != null && w > 0 && totalW ? ((w / totalW) * a).toFixed(1) : '<span class="muted">—</span>'}</td></tr>`).join("");
      const weighted = G.overall(c.id, "weighted"), simple = G.overall(c.id, "simple");
      const catTable = `<table class="tbl"><thead><tr><th>Category</th><th class="r">Weight</th><th class="r">Marked</th><th class="w-pct">Average</th><th class="r">Contribution</th></tr></thead><tbody>${rows}</tbody>
        <tfoot><tr><td><b>Weighted overall</b> ${method === "weighted" ? UI.badge("In use", "info") : ""}</td><td class="r"></td><td class="r"></td><td class="w-pct"><b>${G.fmtPct(weighted)}</b></td><td class="r">${UI.gradeChip(G.letterForPct(c.id, weighted))}</td></tr>
        <tr><td>Simple average of summative work ${method === "simple" ? UI.badge("In use", "info") : ""}</td><td></td><td></td><td class="w-pct">${G.fmtPct(simple)}</td><td class="r">${UI.gradeChip(G.letterForPct(c.id, simple))}</td></tr></tfoot></table>`;
      const scaleTbl = `<table class="tbl compact"><thead><tr><th>Grade</th><th class="r">From</th></tr></thead><tbody>${Object.entries(sc.cut).map(([l, m]) => `<tr><td>${UI.gradeChip(l)}</td><td class="r">${m.toFixed(1)}%</td></tr>`).join("")}<tr><td>${UI.gradeChip("U")}</td><td class="r">below</td></tr></tbody></table><div class="muted small pad">${esc(sc.src)}</div>`;
      const all = ts.filter(G.marked);
      return `<div class="cols-main-side"><div class="col">
        ${panel("Category weighting", catTable, { flush: true, actions: `${btn("Reset", { act: "resetWeights", kind: "btn-sm", data: `data-id="${c.id}"` })}${btn("Save weights", { act: "saveWeights", kind: "btn-sm btn-primary", data: `data-id="${c.id}"` })}` })}
        ${panel(`Marked work <span class="h-count">${all.length}</span>`, App.table("cls-grades-" + c.id, [
          { key: "t", label: "Assessment", sort: (t) => t.title, render: (t) => `<a class="strong-link" href="#/assignments/${t.id}">${esc(t.title)}</a>` },
          { key: "c", label: "Type", sort: (t) => G.CATEGORIES.indexOf(t.category), render: (t) => UI.catTag(t.category) },
          { key: "d", label: "Date", cls: "nowrap", sort: (t) => t.date || null, render: (t) => D.fmt(t.date) },
          { key: "m", label: "Marks", cls: "r", sort: (t) => t.score, render: (t) => G.fmtScore(t.score) },
          { key: "x", label: "Max", cls: "r", sort: (t) => t.total, render: (t) => G.fmtScore(t.total) },
          { key: "p", label: "%", cls: "r", sort: (t) => G.pct(t), render: (t) => G.fmtPct(G.pct(t)) },
          { key: "g", label: "Grade", cls: "c", sort: (t) => G.LETTERS.indexOf(G.letter(t)), render: (t) => UI.gradeChip(G.letter(t), G.letterDerived(t)) },
        ], all, { rowHref: (t) => `#/assignments/${t.id}`, defaultSort: { key: "c", dir: "asc" } }), { flush: true })}
      </div><div class="col side">
        ${panel("Overall", `<div class="standing"><div><span class="muted small">Overall</span><b>${G.fmtPct(G.overall(c.id))}</b></div><div><span class="muted small">Grade</span>${UI.gradeChip(G.overallLetter(c.id))}</div></div><div class="muted small pad">Calculated with ${method === "simple" ? "a simple average" : "category weights"}. <a href="#/profile/preferences">Change method</a></div>`, { flush: true })}
        ${panel("Grade thresholds", scaleTbl, { flush: true })}
      </div></div>`;
    },
  };

  A.saveWeights = (el) => {
    const c = Store.cls(el.dataset.id);
    document.querySelectorAll(".weight-in").forEach((i) => { c.weights[i.dataset.cat] = Math.max(0, Math.min(100, +i.value || 0)); });
    if (!Object.values(c.weights).some((w) => w > 0)) { UI.toast("At least one category needs a weight above 0"); return; }
    Store.save(); App.render(true); UI.toast("Weights saved — overall grade recalculated");
  };
  A.resetWeights = (el) => {
    Store.cls(el.dataset.id).weights = { "End Sem": 50, "Mid Sem": 30, "Assessed Task": 20, "Summative": 0, "Formative": 0 };
    Store.save(); App.render(true); UI.toast("Weights reset to 50 / 30 / 20");
  };

  App.pending = pending;
  App.recentGraded = recentGraded;
  App.eventsBetween = eventsBetween;
})();
