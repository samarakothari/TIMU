/* ==========================================================================
   Assignments list, Assignment detail, Gradebook
   ========================================================================== */
(function () {
  const { esc, icon } = UI;
  const { pageHead, tabs, panel, dl, btn, table, hrefWith } = App;
  const SH = App.shared;
  const A = App.actions;

  /* ======================= ASSIGNMENTS ======================= */
  const BUCKETS = [["all", "All"], ["upcoming", "Upcoming"], ["submitted", "Submitted"], ["completed", "Completed"], ["overdue", "Overdue"]];

  App.pages.assignments = function (r) {
    if (r.parts[1]) return detail(r.parts[1]);
    const st = Store.state, q = r.query;
    const tab = BUCKETS.some(([k]) => k === q.tab) ? q.tab : "all";
    const base = st.tasks.filter((t) =>
      (!q.class || t.classId === q.class) && (!q.cat || t.category === q.cat) && (!q.term || t.term === q.term) &&
      (!q.q || (t.title + " " + t.label + " " + Store.cls(t.classId).name).toLowerCase().includes(q.q.toLowerCase())));
    const by = (k) => (k === "all" ? base : base.filter((t) => S.bucket(t) === k));
    const rows = by(tab);
    const href = (patch) => hrefWith("assignments", Object.assign({}, q, patch));
    const filters = `<div class="filter-bar">
      <label>Course <select data-change="asgFilter" data-key="class"><option value="">All courses</option>${st.classes.map((c) => `<option value="${c.id}"${q.class === c.id ? " selected" : ""}>${esc(c.name)}</option>`).join("")}</select></label>
      <label>Category <select data-change="asgFilter" data-key="cat"><option value="">All categories</option>${G.CATEGORIES.map((c) => `<option value="${c}"${q.cat === c ? " selected" : ""}>${esc(G.CATEGORY_NAMES[c])}</option>`).join("")}</select></label>
      <label>Term <select data-change="asgFilter" data-key="term"><option value="">All terms</option>${["Semester 1", "Semester 2"].map((t) => `<option${q.term === t ? " selected" : ""}>${t}</option>`).join("")}</select></label>
      <label class="grow">Search <input type="search" value="${esc(q.q || "")}" placeholder="Title or label…" data-change="asgFilter" data-key="q"></label>
      ${(q.class || q.cat || q.term || q.q) ? `<a class="btn btn-sm" href="${hrefWith("assignments", { tab })}">Clear filters</a>` : ""}
    </div>`;
    return pageHead({ crumbs: [["Assignments"]], title: "Assignments", sub: `${base.length} task${base.length === 1 ? "" : "s"}${q.class ? " in " + esc(Store.cls(q.class).name) : " across all classes"}`, actions: btn("New assignment", { act: "newTask", icon: "plus", kind: "btn-primary", data: q.class ? `data-class="${q.class}"` : "" }) })
      + tabs(BUCKETS.map(([k, l]) => [k, l, href({ tab: k }), by(k).length]), tab)
      + filters
      + panel("", SH.assignmentTable("asg-" + tab, rows, { pageSize: 25 }), { flush: true, cls: "no-top" })
      + `<div class="table-note">† Letter derived from the class grade thresholds because the teacher recorded points only. Click a column heading to sort.</div>`;
  };
  A.asgFilter = (el) => {
    const r = App.parseHash();
    App.go(hrefWith("assignments", Object.assign({}, r.query, { [el.dataset.key]: el.value.trim() })));
  };

  /* ======================= ASSIGNMENT DETAIL ======================= */
  function detail(id) {
    const t = Store.task(id);
    if (!t) return pageHead({ crumbs: [["Assignments", "#/assignments"], ["Not found"]], title: "Assignment not found" }) + UI.empty("This assignment may have been deleted.");
    const c = Store.cls(t.classId);
    const siblings = Store.tasksFor(c.id).slice().sort((a, b) => G.sortDate(b).localeCompare(G.sortDate(a)));
    const i = siblings.indexOf(t);
    const prev = siblings[i + 1], next = siblings[i - 1];
    const bucket = S.bucket(t);

    const nav = `<div class="btn-group">${prev ? `<a class="btn" href="#/assignments/${prev.id}" title="Earlier: ${esc(prev.title)}">${icon("left", 14)}</a>` : `<span class="btn disabled">${icon("left", 14)}</span>`}${next ? `<a class="btn" href="#/assignments/${next.id}" title="Later: ${esc(next.title)}">${icon("right", 14)}</a>` : `<span class="btn disabled">${icon("right", 14)}</span>`}</div>`;
    const head = pageHead({
      crumbs: [["Classes", "#/classes"], [c.name, `#/classes/${c.id}`], ["Assignments", `#/classes/${c.id}/assignments`], [t.title]],
      title: t.title, accent: c.color,
      sub: `${UI.classDot(c)}<a href="#/classes/${c.id}">${esc(c.name)}</a> <span class="dot-sep">·</span> ${UI.catTag(t.category)} <span class="dot-sep">·</span> ${t.date ? `Due ${D.fmt(t.date, "long")}${bucket === "upcoming" || bucket === "overdue" ? ` <span class="muted">(${D.relative(t.date).toLowerCase()})</span>` : ""}` : '<span class="muted">No due date recorded</span>'}`,
      actions: nav + btn("Edit", { act: "editTask", icon: "edit", data: `data-id="${t.id}"` }) + btn("", { act: "deleteTask", icon: "trash", kind: "btn-danger-ghost", data: `data-id="${t.id}"`, title: "Delete assignment" }),
    });

    /* submission */
    let sub;
    if (t.submission) {
      sub = `<div class="submission done">
        <div class="sub-head">${icon("check", 16)}<b>Submitted</b><span class="muted small">${D.fmt(t.submission.at)}${t.date && t.submission.at > t.date ? ' · <span class="text-bad">late</span>' : ""}</span></div>
        ${t.submission.text ? `<div class="sub-text">${esc(t.submission.text)}</div>` : ""}
        ${t.submission.link ? `<div class="sub-link">${icon("link", 14)}<a href="${esc(t.submission.link)}" target="_blank" rel="noopener">${esc(t.submission.link)}</a></div>` : ""}
        ${t.status === "Submitted" ? `<div class="sub-actions">${btn("Withdraw submission", { act: "unsubmit", kind: "btn-sm", data: `data-id="${t.id}"` })}</div>` : ""}</div>`;
    } else if (["Pending", "Not submitted"].includes(t.status)) {
      sub = `<form class="sub-form" data-id="${t.id}">
        <div class="sub-state ${bucket}">${icon(bucket === "overdue" ? "alert" : "clock", 15)}${bucket === "overdue" ? "This task is overdue." : "Not submitted yet."}${t.date ? ` Due ${D.fmt(t.date)}.` : ""}</div>
        <div class="form-row"><label for="subText">Your response / notes</label><textarea id="subText" name="text" rows="4" placeholder="Type your response, or describe what you are handing in…"></textarea></div>
        <div class="form-row"><label for="subLink">Link to work (optional)</label><input id="subLink" name="link" type="url" placeholder="https://docs.google.com/…"></div>
        <div class="form-error"></div>
        <div class="sub-actions"><button class="btn btn-primary" type="submit">${icon("send", 14)}<span>Submit</span></button><button class="btn" type="button" data-act="markComplete" data-id="${t.id}">Mark complete without submitting</button></div></form>`;
    } else {
      const msg = { Graded: "Assessed — no online submission was recorded for this task.", Complete: "Marked as complete.", "Not required": "No submission required for this task.", "No status": "No submission status recorded.", Submitted: "Submitted (recorded by teacher)." }[t.status] || t.status;
      sub = `<div class="sub-state ${bucket}">${icon(bucket === "completed" ? "check" : "clock", 15)}${esc(msg)}</div>${t.status !== "Graded" ? `<div class="sub-actions pad-t">${btn("Reopen task", { act: "reopenTask", kind: "btn-sm", data: `data-id="${t.id}"` })}</div>` : ""}`;
    }

    /* assessment */
    const sc = G.scale(c.id);
    const assess = G.marked(t)
      ? `<div class="assess">
          <div><span>Marks</span><b>${G.fmtScore(t.score)}<small> / ${G.fmtScore(t.total)}</small></b></div>
          <div><span>Percentage</span><b>${G.fmtPct(G.pct(t))}</b></div>
          <div><span>Grade</span>${UI.gradeChip(G.letter(t), G.letterDerived(t))}</div>
          <div><span>Category weight</span><b>${c.weights[t.category] || 0}%</b></div>
        </div>
        <div class="pct-track big"><div class="pct-fill" style="width:${Math.min(100, G.pct(t))}%"></div></div>
        <div class="muted small pad">${G.letterDerived(t) ? `Grade derived from the mark using ${esc(sc.src)}.` : "Grade awarded by the teacher."}</div>`
      : `<div class="empty">Not assessed yet${t.total ? ` · out of ${G.fmtScore(t.total)} marks` : ""}. <a href="#" data-act="enterMarks" data-id="${t.id}">Enter marks</a></div>`;

    const fb = (t.feedback || []).slice().sort((a, b) => b.date.localeCompare(a.date)).map((f) => ({ t, f }));
    const details = dl([
      ["Course", `${UI.classDot(c)}<a href="#/classes/${c.id}">${esc(c.name)}</a>`],
      ["Teacher", esc(c.teacher)],
      ["Category", esc(G.CATEGORY_NAMES[t.category])],
      ["Task type", esc(t.label)],
      ["Term", esc(t.term)],
      ["Due date", t.date ? D.fmt(t.date) : ""],
      ["Status", UI.statusBadge(t)],
      ["Max marks", t.total != null ? G.fmtScore(t.total) : ""],
    ]);
    const lo = Math.max(0, Math.min(i - 3, siblings.length - 7));
    const others = siblings.slice(lo, lo + 7).filter((x) => x !== t).slice(0, 6);
    return head + `<div class="cols-main-side"><div class="col">
        ${panel("Task description", t.description ? `<p class="desc">${esc(t.description).replace(/\n/g, "<br>")}</p>` : `<div class="empty">No task description recorded. <a href="#" data-act="editTask" data-id="${t.id}">Add one</a></div>`)}
        ${panel("Submission", sub)}
        ${panel("Assessment", assess, { actions: G.marked(t) ? `<a href="#" data-act="enterMarks" data-id="${t.id}">Edit marks</a>` : "" })}
        ${panel(`Feedback <span class="h-count">${fb.length}</span>`, fb.length ? SH.feedbackList(fb, { showTask: false }) : '<div class="empty">No feedback recorded for this task.</div>', { flush: true, actions: btn("Add feedback", { act: "addFeedback", icon: "plus", kind: "btn-sm", data: `data-task="${t.id}"` }) })}
      </div><div class="col side">
        ${panel("Details", details)}
        ${panel(`Other tasks in ${esc(c.name)}`, `<ul class="mini-list">${others.map((o) => `<li><a href="#/assignments/${o.id}"><span class="ellipsis">${esc(o.title)}</span>${G.marked(o) ? UI.gradeChip(G.letter(o), G.letterDerived(o)) : UI.statusBadge(o)}</a></li>`).join("")}</ul>`, { flush: true, actions: `<a href="#/classes/${c.id}/assignments">All</a>` })}
      </div></div>`;
  }
  App.pages.assignments.after = (r) => {
    const f = document.querySelector(".sub-form");
    if (!f) return;
    f.addEventListener("submit", (e) => {
      e.preventDefault();
      const d = Object.fromEntries(new FormData(f).entries());
      if (!d.text.trim() && !d.link.trim()) { f.querySelector(".form-error").textContent = "Add a response or a link before submitting."; return; }
      if (d.link && !/^https?:\/\//i.test(d.link)) { f.querySelector(".form-error").textContent = "Links must start with http:// or https://"; return; }
      const t = Store.task(f.dataset.id);
      t.submission = { text: d.text.trim(), link: d.link.trim(), at: D.todayISO() };
      t.status = "Submitted";
      Store.save(); App.render(true); UI.toast("Work submitted");
    });
  };
  A.unsubmit = (el) => { const t = Store.task(el.dataset.id); t.submission = null; t.status = "Pending"; Store.save(); App.render(true); UI.toast("Submission withdrawn"); };
  A.markComplete = (el) => { const t = Store.task(el.dataset.id); t.status = "Complete"; Store.save(); App.render(true); UI.toast("Marked as complete"); };
  A.reopenTask = (el) => { const t = Store.task(el.dataset.id); t.status = "Pending"; t.submission = null; Store.save(); App.render(true); UI.toast("Task reopened"); };
  A.enterMarks = (el) => {
    const t = Store.task(el.dataset.id);
    UI.modal({
      title: "Enter marks",
      html: `<p class="muted small">${esc(t.title)}</p>`,
      fields: [
        { name: "score", label: "Marks obtained", type: "number", step: "any", min: 0, value: t.score, half: true },
        { name: "total", label: "Maximum marks", type: "number", step: "any", min: 0, value: t.total, half: true, required: true },
        { name: "grade", label: "Grade awarded by teacher", type: "select", options: [["", "— (derive from mark)"], ...G.LETTERS.map((l) => [l, l])], value: t.grade },
      ],
      danger: G.marked(t) ? "Clear marks" : null,
      onDanger: () => { t.score = null; t.grade = ""; t.status = t.submission ? "Submitted" : "Complete"; Store.save(); App.render(true); UI.toast("Marks cleared"); },
      onSubmit: (d) => {
        const total = +d.total, score = d.score === "" ? null : +d.score;
        if (!(total > 0)) return "Maximum marks must be greater than 0.";
        if (score != null && score > total) return "Marks obtained cannot be more than the maximum.";
        Object.assign(t, { score, total, grade: d.grade, status: score != null ? "Graded" : t.status });
        Store.save(); App.render(true); UI.toast("Marks saved");
      },
    });
  };

  /* ======================= GRADES ======================= */
  App.pages.grades = function (r) {
    const st = Store.state, q = r.query;
    const cid = r.parts[1] && Store.cls(r.parts[1]) ? r.parts[1] : "";
    const subjSel = `<div class="filter-bar">
      <label>Subject <select data-change="gradeSubject"><option value="">All subjects</option>${st.classes.map((c) => `<option value="${c.id}"${cid === c.id ? " selected" : ""}>${esc(c.name)}</option>`).join("")}</select></label>
      <label>Assessment type <select data-change="gradeFilter" data-key="cat"><option value="">All types</option>${G.CATEGORIES.map((c) => `<option value="${c}"${q.cat === c ? " selected" : ""}>${esc(G.CATEGORY_NAMES[c])}</option>`).join("")}</select></label>
      <label>Term <select data-change="gradeFilter" data-key="term"><option value="">All terms</option>${["Semester 1", "Semester 2"].map((t) => `<option${q.term === t ? " selected" : ""}>${t}</option>`).join("")}</select></label>
      <span class="spacer"></span>
      <span class="muted small">Overall: ${st.prefs.gradeMethod === "simple" ? "simple average of summative work" : "weighted by category"} · <a href="#/profile/preferences">change</a></span>
    </div>`;
    const marked = st.tasks.filter((t) => G.marked(t) && (!cid || t.classId === cid) && (!q.cat || t.category === q.cat) && (!q.term || t.term === q.term));
    const gradeTable = (id) => table(id, [
      { key: "t", label: "Assessment", sort: (t) => t.title.toLowerCase(), render: (t) => `<a class="strong-link" href="#/assignments/${t.id}">${esc(t.title)}</a><div class="cell-sub">${esc(t.label)}</div>` },
      !cid && { key: "s", label: "Subject", sort: (t) => Store.cls(t.classId).name, render: (t) => { const c = Store.cls(t.classId); return `<span class="nowrap">${UI.classDot(c)}${esc(c.name)}</span>`; } },
      { key: "c", label: "Type", sort: (t) => G.CATEGORIES.indexOf(t.category), render: (t) => UI.catTag(t.category) },
      { key: "d", label: "Date", cls: "nowrap", sort: (t) => t.date || null, render: (t) => D.fmt(t.date) },
      { key: "m", label: "Marks", cls: "r", sort: (t) => t.score, render: (t) => `<b>${G.fmtScore(t.score)}</b>` },
      { key: "x", label: "Max", cls: "r", sort: (t) => t.total, render: (t) => G.fmtScore(t.total) },
      { key: "p", label: "Percentage", cls: "w-pct", sort: (t) => G.pct(t), render: (t) => UI.pctBar(G.pct(t)) },
      { key: "g", label: "Grade", cls: "c", sort: (t) => G.LETTERS.indexOf(G.letter(t)), render: (t) => UI.gradeChip(G.letter(t), G.letterDerived(t)) },
    ].filter(Boolean), marked, { rowHref: (t) => `#/assignments/${t.id}`, defaultSort: { key: "s", dir: "asc" }, emptyText: "No marked assessments match these filters.", pageSize: 25 });

    if (!cid) {
      const cats = ["Assessed Task", "Mid Sem", "End Sem", "Formative"];
      const sumRows = st.classes.map((c) => {
        const cells = cats.map((cat) => G.categoryAvg(c.id, cat));
        return `<tr class="link-row" data-href="#/grades/${c.id}"><td class="nowrap"><a class="strong-link" href="#/grades/${c.id}">${UI.classDot(c)}${esc(c.name)}</a></td>
          ${cells.map((v) => `<td class="r">${G.fmtPct(v)}</td>`).join("")}
          <td class="r">${Store.tasksFor(c.id).filter(G.marked).length}</td>
          <td class="w-pct">${UI.pctBar(G.overall(c.id))}</td><td class="c">${UI.gradeChip(G.overallLetter(c.id))}</td></tr>`;
      }).join("");
      const avgOf = (fn) => G.avg(st.classes.map(fn).filter((x) => x != null));
      const foot = `<tfoot><tr><td><b>All subjects</b></td>${cats.map((cat) => `<td class="r"><b>${G.fmtPct(avgOf((c) => G.categoryAvg(c.id, cat)))}</b></td>`).join("")}<td class="r"><b>${st.tasks.filter(G.marked).length}</b></td><td class="w-pct"><b>${G.fmtPct(avgOf((c) => G.overall(c.id)))}</b></td><td></td></tr></tfoot>`;
      const summary = `<div class="table-wrap"><table class="tbl"><thead><tr><th>Subject</th><th class="r">Assessed Tasks</th><th class="r">Mid Semester</th><th class="r">End Semester</th><th class="r">Formative</th><th class="r">Marked</th><th class="w-pct">Overall</th><th class="c">Grade</th></tr></thead><tbody>${sumRows}</tbody>${foot}</table></div>`;
      const dist = {};
      st.tasks.filter(G.marked).forEach((t) => { const l = G.letter(t); dist[l] = (dist[l] || 0) + 1; });
      const totalMarked = st.tasks.filter(G.marked).length;
      const distHtml = `<table class="tbl compact"><thead><tr><th>Grade</th><th class="r">Count</th><th class="w-pct">Share</th></tr></thead><tbody>${G.LETTERS.filter((l) => dist[l]).map((l) => `<tr><td>${UI.gradeChip(l)}</td><td class="r">${dist[l]}</td><td class="w-pct">${UI.pctBar((dist[l] / totalMarked) * 100)}</td></tr>`).join("")}</tbody></table>`;
      return pageHead({ crumbs: [["Grades"]], title: "Gradebook", sub: `${esc(st.student.term)} · ${esc(st.student.year)}`, actions: btn("Semester report", { href: "#/reports", icon: "reports" }) })
        + subjSel
        + `<div class="cols-main-side"><div class="col">${panel("Subject summary", summary, { flush: true, actions: '<span class="muted small">Category averages are simple means of marked work in that category.</span>' })}</div>
           <div class="col side">${panel("Grade distribution <span class=\"h-sub\">all marked work</span>", distHtml, { flush: true })}</div></div>`
        + panel(`Assessment history <span class="h-count">${marked.length}</span>`, gradeTable("grades-all"), { flush: true })
        + `<div class="table-note">† Letter derived from Cambridge IGCSE June 2026 thresholds (or an indicative scale) because the teacher recorded points only.</div>`;
    }

    const c = Store.cls(cid);
    const ts = Store.tasksFor(cid);
    const catTable = `<table class="tbl"><thead><tr><th>Assessment type</th><th class="r">Marked</th><th class="r">Marks</th><th class="w-pct">Average</th><th class="r">Weight</th></tr></thead><tbody>
      ${G.CATEGORIES.map((cat) => { const items = ts.filter((t) => t.category === cat && G.marked(t)); if (!items.length) return ""; const sm = items.reduce((a, t) => a + t.score, 0), tm = items.reduce((a, t) => a + t.total, 0); return `<tr><td>${UI.catTag(cat)} <span class="muted small">${esc(G.CATEGORY_NAMES[cat])}</span></td><td class="r">${items.length}</td><td class="r">${G.fmtScore(sm)} / ${G.fmtScore(tm)}</td><td class="w-pct">${UI.pctBar(G.categoryAvg(cid, cat))}</td><td class="r">${c.weights[cat] || 0}%</td></tr>`; }).join("")}
      </tbody><tfoot><tr><td><b>Overall</b></td><td class="r"><b>${ts.filter(G.marked).length}</b></td><td></td><td class="w-pct"><b>${G.fmtPct(G.overall(cid))}</b></td><td class="r">${UI.gradeChip(G.overallLetter(cid))}</td></tr></tfoot></table>`;
    const pts = ts.filter((t) => G.marked(t) && G.MAIN.includes(t.category)).sort((a, b) => G.sortDate(a).localeCompare(G.sortDate(b)))
      .map((t) => ({ x: t.date ? D.fmt(t.date, "short") : t.category, y: G.pct(t), title: t.title, sub: G.letter(t), href: `#/assignments/${t.id}` }));
    return pageHead({ crumbs: [["Grades", "#/grades"], [c.name]], title: c.name, accent: c.color, sub: `Gradebook · ${esc(c.full)}`, actions: btn("Open class", { href: `#/classes/${c.id}`, icon: "classes" }) + btn("Edit weights", { href: `#/classes/${c.id}/grades`, icon: "edit" }) })
      + subjSel
      + `<div class="cols-main-side"><div class="col">${panel("Subject breakdown", catTable, { flush: true })}</div>
         <div class="col side">${panel("Standing", `<div class="standing"><div><span class="muted small">Overall</span><b>${G.fmtPct(G.overall(cid))}</b></div><div><span class="muted small">Grade</span>${UI.gradeChip(G.overallLetter(cid))}</div></div><p class="comment pad">${esc(App.shared.progressComment(cid))}</p>`, { flush: true })}</div></div>`
      + panel("Summative trend", UI.lineChart(pts, { label: `${c.name} trend` }))
      + panel(`Assessment history <span class="h-count">${marked.length}</span>`, gradeTable("grades-" + cid), { flush: true });
  };
  A.gradeSubject = (el) => { const q = App.parseHash().query; App.go(hrefWith("grades" + (el.value ? "/" + el.value : ""), q)); };
  A.gradeFilter = (el) => { const r = App.parseHash(); App.go(hrefWith(r.parts.join("/"), Object.assign({}, r.query, { [el.dataset.key]: el.value }))); };
})();
