/* ==========================================================================
   Calendar, Reports, Resources, Profile
   ========================================================================== */
(function () {
  const { esc, icon } = UI;
  const { pageHead, tabs, panel, dl, btn, table, hrefWith } = App;
  const SH = App.shared;
  const A = App.actions;

  /* ======================= CALENDAR ======================= */
  const KINDS = [["deadline", "Deadlines"], ["exam", "Exams"], ["submission", "Submissions"], ["event", "Events"], ["holiday", "Holidays"]];
  const calFilter = { deadline: true, exam: true, submission: true, event: true, holiday: true };

  function itemsInRange(from, to) {
    const st = Store.state, out = {};
    const add = (iso, item) => { if (iso >= from && iso <= to && calFilter[item.kind]) (out[iso] = out[iso] || []).push(item); };
    st.tasks.forEach((t) => {
      const c = Store.cls(t.classId);
      if (t.date) {
        const exam = t.category === "End Sem" || t.category === "Mid Sem";
        add(t.date, { kind: exam ? "exam" : "deadline", title: t.title, color: c.color, cls: c, href: `#/assignments/${t.id}`, done: S.DONE.includes(t.status), sort: "1" });
      }
      if (t.submission && t.submission.at) add(t.submission.at, { kind: "submission", title: "Submitted: " + t.title, color: c.color, cls: c, href: `#/assignments/${t.id}`, sort: "2" });
    });
    st.events.forEach((e) => {
      let d = e.date; const end = e.end || e.date;
      const kind = e.type === "holiday" ? "holiday" : e.type === "exam" ? "exam" : "event";
      const c = e.classId && Store.cls(e.classId);
      let guard = 0;
      while (d <= end && guard++ < 400) {
        add(d, { kind, title: e.title, time: d === e.date ? e.time : "", id: e.id, color: c ? c.color : null, cls: c, multi: !!e.end, sort: e.time ? "3" + e.time : "0" });
        d = D.addDays(d, 1);
      }
    });
    Object.values(out).forEach((l) => l.sort((a, b) => a.sort.localeCompare(b.sort)));
    return out;
  }
  const chip = (it) => {
    const attrs = it.href ? `href="${it.href}"` : `href="#" data-act="editEvent" data-id="${it.id}"`;
    return `<a class="ev ev-${it.kind}${it.done ? " done" : ""}" ${attrs} title="${esc(it.title)}">${it.color ? `<i style="background:${it.color}"></i>` : ""}${it.time ? `<span class="ev-time">${D.time12(it.time)}</span>` : ""}<span class="ev-t">${esc(it.title)}</span></a>`;
  };

  App.pages.calendar = function (r) {
    const st = Store.state;
    const view = ["month", "week"].includes(r.parts[1]) ? r.parts[1] : st.prefs.calendarView;
    const cur = r.parts[2] && /^\d{4}-\d\d-\d\d$/.test(r.parts[2]) ? r.parts[2] : D.todayISO();
    const today = D.todayISO();
    const ws = +st.prefs.weekStart;
    const startOfWeek = (iso) => { const d = D.parse(iso); return D.addDays(iso, -((d.getDay() - ws + 7) % 7)); };
    const dow = Array.from({ length: 7 }, (_, i) => D.DAYS[(i + ws) % 7]);
    const cd = D.parse(cur);

    let title, prevISO, nextISO, from, to, body;
    if (view === "month") {
      const first = D.iso(new Date(cd.getFullYear(), cd.getMonth(), 1));
      const last = D.iso(new Date(cd.getFullYear(), cd.getMonth() + 1, 0));
      from = startOfWeek(first);
      to = D.addDays(startOfWeek(last), 6);
      title = `${D.MONTHS[cd.getMonth()]} ${cd.getFullYear()}`;
      prevISO = D.iso(new Date(cd.getFullYear(), cd.getMonth() - 1, 1));
      nextISO = D.iso(new Date(cd.getFullYear(), cd.getMonth() + 1, 1));
      const items = itemsInRange(from, to);
      let cells = "", d = from;
      while (d <= to) {
        const its = items[d] || [];
        const dd = D.parse(d);
        cells += `<div class="mc${d.slice(0, 7) !== first.slice(0, 7) ? " out" : ""}${d === today ? " today" : ""}${dd.getDay() === 0 || dd.getDay() === 6 ? " wknd" : ""}">
          <div class="mc-h"><a class="mc-num" href="#/calendar/week/${d}" title="Open week">${dd.getDate()}</a><button class="mc-add" data-act="addEvent" data-date="${d}" title="Add event on ${D.fmt(d)}">${icon("plus", 12)}</button></div>
          ${its.slice(0, 3).map(chip).join("")}${its.length > 3 ? `<a class="mc-more" href="#/calendar/week/${d}">+${its.length - 3} more</a>` : ""}</div>`;
        d = D.addDays(d, 1);
      }
      body = `<div class="month"><div class="mh">${dow.map((x) => `<div>${x}</div>`).join("")}</div><div class="mg">${cells}</div></div>`;
    } else {
      from = startOfWeek(cur); to = D.addDays(from, 6);
      const f = D.parse(from), t = D.parse(to);
      title = f.getMonth() === t.getMonth() ? `${f.getDate()} – ${t.getDate()} ${D.MONTHS[t.getMonth()]} ${t.getFullYear()}` : `${D.fmt(from, "short")} – ${D.fmt(to)}`;
      prevISO = D.addDays(from, -7); nextISO = D.addDays(from, 7);
      const items = itemsInRange(from, to);
      let cols = "";
      for (let i = 0; i < 7; i++) {
        const d = D.addDays(from, i), dd = D.parse(d);
        const its = items[d] || [];
        const periods = (st.timetable[D.DAYS[dd.getDay()]] || []).slice().sort((a, b) => a.start.localeCompare(b.start));
        const allDay = its.filter((x) => !x.time), timed = its.filter((x) => x.time);
        const slots = [...periods.map((p) => ({ t: p.start, html: `<a class="wk-period" href="#/classes/${p.classId}" style="--c:${Store.cls(p.classId).color}"><span>${D.time12(p.start)} – ${D.time12(p.end)}</span><b>${esc(Store.cls(p.classId).name)}</b>${p.room ? `<span>Room ${esc(p.room)}</span>` : ""}</a>` })),
          ...timed.map((x) => ({ t: x.time, html: chip(x) }))].sort((a, b) => a.t.localeCompare(b.t));
        cols += `<div class="wk-col${d === today ? " today" : ""}">
          <div class="wk-h"><span>${D.DAYS[dd.getDay()]}</span><b>${dd.getDate()}</b><button class="mc-add" data-act="addEvent" data-date="${d}" title="Add event">${icon("plus", 12)}</button></div>
          <div class="wk-all">${allDay.map(chip).join("") || ""}</div>
          <div class="wk-slots">${slots.map((s) => s.html).join("") || '<span class="wk-none">—</span>'}</div></div>`;
      }
      body = `<div class="week">${cols}</div>`;
    }

    const agendaItems = Object.entries(itemsInRange(from, to)).sort(([a], [b]) => a.localeCompare(b))
      .flatMap(([d, l]) => l.filter((x) => !(x.multi && x.id && d !== from && Store.state.events.find((e) => e.id === x.id).date !== d)).map((x) => ({ d, x })));
    const agenda = table("cal-agenda", [
      { key: "d", label: "Date", cls: "nowrap", render: ({ d, x }) => `${D.fmt(d)}${x.time ? ` <span class="muted small">${D.time12(x.time)}</span>` : ""}` },
      { key: "t", label: "Item", render: ({ x }) => x.href ? `<a class="strong-link" href="${x.href}">${esc(x.title)}</a>` : `<a class="strong-link" href="#" data-act="editEvent" data-id="${x.id}">${esc(x.title)}</a>` },
      { key: "c", label: "Course", render: ({ x }) => x.cls ? `<span class="nowrap">${UI.classDot(x.cls)}${esc(x.cls.name)}</span>` : '<span class="muted">—</span>' },
      { key: "k", label: "Type", render: ({ x }) => `<span class="kind-tag kind-${x.kind}">${esc(KINDS.find((k) => k[0] === x.kind)[1].replace(/s$/, ""))}</span>` },
    ], agendaItems, { emptyText: "Nothing scheduled in this period." });

    const toolbar = `<div class="cal-toolbar">
      <div class="btn-group"><a class="btn" href="#/calendar/${view}/${prevISO}" aria-label="Previous">${icon("left", 14)}</a><a class="btn" href="#/calendar/${view}/${today}">Today</a><a class="btn" href="#/calendar/${view}/${nextISO}" aria-label="Next">${icon("right", 14)}</a></div>
      <h2 class="cal-title">${title}</h2>
      <span class="spacer"></span>
      <div class="cal-filters">${KINDS.map(([k, l]) => `<label class="chk kind-${k}"><input type="checkbox" data-change="calFilter" data-kind="${k}"${calFilter[k] ? " checked" : ""}><span class="sw"></span>${l}</label>`).join("")}</div>
      <div class="seg"><a class="${view === "month" ? "active" : ""}" href="#/calendar/month/${cur}">Month</a><a class="${view === "week" ? "active" : ""}" href="#/calendar/week/${cur}">Week</a></div>
    </div>`;
    return pageHead({ crumbs: [["Calendar"]], title: "Calendar", sub: `${esc(st.student.year)} · deadlines, exams, events and submissions`, actions: btn("Add event", { act: "addEvent", icon: "plus", kind: "btn-primary", data: `data-date="${cur}"` }) })
      + `<section class="panel cal-panel">${toolbar}${body}</section>`
      + panel(`${view === "month" ? "This month" : "This week"} <span class="h-count">${agendaItems.length}</span>`, agenda, { flush: true });
  };
  A.calFilter = (el) => { calFilter[el.dataset.kind] = el.checked; App.render(true); };

  /* ======================= REPORTS ======================= */
  const REPORT_TABS = [["semester", "Semester Report"], ["subjects", "Subject Breakdown"], ["history", "Assessment History"], ["progress", "Progress Summary"]];

  App.pages.reports = function (r) {
    const st = Store.state;
    const tab = REPORT_TABS.some(([k]) => k === r.parts[1]) ? r.parts[1] : "semester";
    const head = pageHead({ crumbs: [["Reports"]], title: "Reports", sub: `${esc(st.student.term)} · ${esc(st.student.year)}`, actions: btn("Print", { act: "print", icon: "print" }) });
    return head + tabs(REPORT_TABS.map(([k, l]) => [k, l, `#/reports/${k}`]), tab) + `<div class="tab-body report">${REPORTS[tab]()}</div>`;
  };
  A.print = () => window.print();

  function reportHeader(title) {
    const st = Store.state;
    return `<div class="rep-head">
      <div class="rep-school"><span class="brand-mark sm" aria-hidden="true"><svg viewBox="0 0 24 24" width="18" height="18"><path d="M12 2.5 3 7v2h18V7z" fill="currentColor"/><path d="M5 10.5h2.2v7H5zM10.9 10.5h2.2v7h-2.2zM16.8 10.5H19v7h-2.2z" fill="currentColor"/><path d="M3 19h18v2.5H3z" fill="currentColor"/></svg></span><div><b>${esc(st.student.school)}</b><span>${esc(title)}</span></div></div>
      ${dl([["Student", esc(st.student.name)], ["Grade", `${esc(st.student.grade)}${st.student.homeroom ? " · " + esc(st.student.homeroom) : ""}`], ["Programme", esc(st.student.programme)], ["Reporting period", `${esc(st.student.term)}, ${esc(st.student.year)}`], ["Generated", D.fmt(D.todayISO())]])}
    </div>`;
  }
  const catCell = (cid, cat) => G.fmtPct(G.categoryAvg(cid, cat));

  const REPORTS = {
    semester() {
      const st = Store.state;
      const rows = st.classes.map((c) => `<tr><td><b>${esc(c.name)}</b><div class="cell-sub">${esc(c.full)}</div></td><td>${esc(c.teacher)}</td>
        <td class="r">${catCell(c.id, "Assessed Task")}</td><td class="r">${catCell(c.id, "Mid Sem")}</td><td class="r">${catCell(c.id, "End Sem")}</td>
        <td class="r"><b>${G.fmtPct(G.overall(c.id))}</b></td><td class="c">${UI.gradeChip(G.overallLetter(c.id))}</td></tr>`).join("");
      const overall = G.avg(st.classes.map((c) => G.overall(c.id)).filter((x) => x != null));
      const comments = st.classes.map((c) => {
        const fb = Store.tasksFor(c.id).flatMap((t) => (t.feedback || []).filter((f) => f.from === "Teacher").map((f) => ({ t, f }))).sort((a, b) => b.f.date.localeCompare(a.f.date));
        return `<div class="rep-comment"><div class="rc-h">${UI.classDot(c)}<b>${esc(c.name)}</b><span class="muted small">${esc(c.teacher)}</span><span class="spacer"></span>${UI.gradeChip(G.overallLetter(c.id))}</div>
          <p>${esc(SH.progressComment(c.id))}</p>
          ${fb.length ? `<div class="rc-fb"><span class="muted small">Teacher feedback</span>${fb.slice(0, 2).map(({ t, f }) => `<p>“${esc(f.text)}” <span class="muted small">— ${esc(t.title)}</span></p>`).join("")}</div>` : ""}</div>`;
      }).join("");
      return `<section class="panel report-sheet">${reportHeader("Semester Report")}
        <h3 class="rep-h">Academic performance</h3>
        <div class="table-wrap"><table class="tbl"><thead><tr><th>Subject</th><th>Teacher</th><th class="r">Assessed Tasks</th><th class="r">Mid Semester</th><th class="r">End Semester</th><th class="r">Overall</th><th class="c">Grade</th></tr></thead><tbody>${rows}</tbody>
        <tfoot><tr><td colspan="5"><b>Overall average</b></td><td class="r"><b>${G.fmtPct(overall)}</b></td><td></td></tr></tfoot></table></div>
        <p class="muted small pad">Overall is ${st.prefs.gradeMethod === "simple" ? "a simple average of summative work" : "weighted by category (default End Semester 50%, Mid Semester 30%, Assessed Tasks 20%)"}. Grades for subjects use Cambridge IGCSE June 2026 thresholds where available, otherwise an indicative scale.</p>
        <h3 class="rep-h">Subject comments</h3>${comments}
        <p class="muted small pad">Subject comments are generated from recorded marks; teacher feedback is shown where it has been recorded.</p></section>`;
    },
    subjects() {
      return Store.state.classes.map((c) => {
        const ts = Store.tasksFor(c.id).filter(G.marked).sort((a, b) => G.CATEGORIES.indexOf(a.category) - G.CATEGORIES.indexOf(b.category) || G.sortDate(a).localeCompare(G.sortDate(b)));
        return `<section class="panel report-sheet subj">
          <header class="panel-h"><h2>${UI.classDot(c)}${esc(c.name)} <span class="h-sub">${esc(c.code)} · ${esc(c.teacher)}</span></h2><div class="panel-actions"><b>${G.fmtPct(G.overall(c.id))}</b> ${UI.gradeChip(G.overallLetter(c.id))}</div></header>
          <div class="table-wrap"><table class="tbl compact"><thead><tr><th>Assessment</th><th>Type</th><th class="r">Marks</th><th class="r">Max</th><th class="r">%</th><th class="c">Grade</th></tr></thead><tbody>
          ${ts.map((t) => `<tr class="link-row" data-href="#/assignments/${t.id}"><td>${esc(t.title)}</td><td>${UI.catTag(t.category)}</td><td class="r">${G.fmtScore(t.score)}</td><td class="r">${G.fmtScore(t.total)}</td><td class="r">${G.fmtPct(G.pct(t))}</td><td class="c">${UI.gradeChip(G.letter(t), G.letterDerived(t))}</td></tr>`).join("") || '<tr class="empty-row"><td colspan="6">No marked work.</td></tr>'}
          </tbody></table></div></section>`;
      }).join("");
    },
    history() {
      return ["End Sem", "Mid Sem", "Assessed Task", "Formative", "Summative"].map((cat) => {
        const ts = Store.state.tasks.filter((t) => t.category === cat && G.marked(t)).sort((a, b) => Store.cls(a.classId).name.localeCompare(Store.cls(b.classId).name) || G.sortDate(a).localeCompare(G.sortDate(b)));
        if (!ts.length) return "";
        const avg = G.avg(ts.map(G.pct));
        return panel(`${esc(G.CATEGORY_NAMES[cat])} <span class="h-count">${ts.length}</span>`, `<div class="table-wrap"><table class="tbl compact"><thead><tr><th>Subject</th><th>Assessment</th><th>Date</th><th class="r">Marks</th><th class="r">Max</th><th class="r">%</th><th class="c">Grade</th></tr></thead><tbody>
          ${ts.map((t) => { const c = Store.cls(t.classId); return `<tr class="link-row" data-href="#/assignments/${t.id}"><td class="nowrap">${UI.classDot(c)}${esc(c.name)}</td><td>${esc(t.title)}</td><td class="nowrap">${D.fmt(t.date)}</td><td class="r">${G.fmtScore(t.score)}</td><td class="r">${G.fmtScore(t.total)}</td><td class="r">${G.fmtPct(G.pct(t))}</td><td class="c">${UI.gradeChip(G.letter(t), G.letterDerived(t))}</td></tr>`; }).join("")}
          </tbody><tfoot><tr><td colspan="5"><b>Average</b></td><td class="r"><b>${G.fmtPct(avg)}</b></td><td></td></tr></tfoot></table></div>`, { flush: true, cls: "report-sheet" });
      }).join("");
    },
    progress() {
      const st = Store.state;
      const rows = st.classes.map((c) => {
        const ms = G.categoryAvg(c.id, "Mid Sem"), es = G.categoryAvg(c.id, "End Sem");
        const at = Store.tasksFor(c.id).filter((t) => t.category === "Assessed Task" && G.marked(t)).sort((a, b) => G.sortDate(a).localeCompare(G.sortDate(b)));
        const at1 = at[0] ? G.pct(at[0]) : null, at2 = at.length > 1 ? G.pct(at[at.length - 1]) : null;
        const delta = (a, b) => a == null || b == null ? '<span class="muted">—</span>' : `<span class="delta ${b - a >= 0 ? "up" : "down"}">${b - a >= 0 ? "▲" : "▼"} ${Math.abs(b - a).toFixed(1)}</span>`;
        return { c, ms, es, at1, at2, d1: delta(ms, es), d2: delta(at1, at2), trend: ms != null && es != null ? es - ms : null };
      });
      const tbl = `<div class="table-wrap"><table class="tbl"><thead><tr><th>Subject</th><th class="r">Mid Sem</th><th class="r">End Sem</th><th class="r">Change</th><th class="r">First AT</th><th class="r">Latest AT</th><th class="r">Change</th><th class="r">Overall</th><th class="c">Grade</th></tr></thead><tbody>
        ${rows.map((x) => `<tr class="link-row" data-href="#/classes/${x.c.id}/history"><td>${UI.classDot(x.c)}<b>${esc(x.c.name)}</b></td><td class="r">${G.fmtPct(x.ms)}</td><td class="r">${G.fmtPct(x.es)}</td><td class="r">${x.d1}</td><td class="r">${G.fmtPct(x.at1)}</td><td class="r">${G.fmtPct(x.at2)}</td><td class="r">${x.d2}</td><td class="r"><b>${G.fmtPct(G.overall(x.c.id))}</b></td><td class="c">${UI.gradeChip(G.overallLetter(x.c.id))}</td></tr>`).join("")}
        </tbody></table></div>`;
      const ranked = st.classes.map((c) => [c, G.overall(c.id)]).filter(([, v]) => v != null).sort((a, b) => b[1] - a[1]);
      const improved = rows.filter((x) => x.trend != null && x.trend > 0).sort((a, b) => b.trend - a.trend);
      const dropped = rows.filter((x) => x.trend != null && x.trend < 0).sort((a, b) => a.trend - b.trend);
      const li = (arr) => arr.length ? `<ul class="plain">${arr.join("")}</ul>` : '<div class="muted small">None.</div>';
      const summary = `<div class="prog-grid">
        <div><h4>Strongest subjects</h4>${li(ranked.slice(0, 3).map(([c, v]) => `<li>${UI.classDot(c)}${esc(c.name)} <span class="muted">— ${G.fmtPct(v)}</span></li>`))}</div>
        <div><h4>Improved since Mid Semester</h4>${li(improved.map((x) => `<li>${UI.classDot(x.c)}${esc(x.c.name)} <span class="delta up">▲ ${x.trend.toFixed(1)}</span></li>`))}</div>
        <div><h4>Lower than Mid Semester</h4>${li(dropped.map((x) => `<li>${UI.classDot(x.c)}${esc(x.c.name)} <span class="delta down">▼ ${(-x.trend).toFixed(1)}</span></li>`))}</div>
        <div><h4>Needs attention</h4>${li(ranked.slice(-2).reverse().map(([c, v]) => `<li>${UI.classDot(c)}${esc(c.name)} <span class="muted">— ${G.fmtPct(v)}</span></li>`))}</div></div>`;
      return `<section class="panel report-sheet">${reportHeader("Progress Summary")}<h3 class="rep-h">Change across the semester</h3>${tbl}<h3 class="rep-h">Summary</h3>${summary}</section>`
        + st.classes.map((c) => panel(`${UI.classDot(c)}${esc(c.name)}`, `<p class="comment">${esc(SH.progressComment(c.id))}</p>`, { cls: "report-sheet tight" })).join("");
    },
  };

  /* ======================= RESOURCES ======================= */
  App.pages.resources = function (r) {
    const st = Store.state, q = r.query;
    const rows = st.resources.filter((x) => (!q.class || (q.class === "school" ? !x.classId : x.classId === q.class)) && (!q.type || x.type === q.type)
      && (!q.q || (x.title + " " + x.note).toLowerCase().includes(q.q.toLowerCase())));
    const counts = st.classes.map((c) => [c, st.resources.filter((x) => x.classId === c.id).length]);
    const side = `<ul class="side-filter">
      <li><a class="${!q.class ? "active" : ""}" href="${hrefWith("resources", Object.assign({}, q, { class: "" }))}">All resources<span>${st.resources.length}</span></a></li>
      <li><a class="${q.class === "school" ? "active" : ""}" href="${hrefWith("resources", Object.assign({}, q, { class: "school" }))}">School-wide<span>${st.resources.filter((x) => !x.classId).length}</span></a></li>
      ${counts.map(([c, n]) => `<li><a class="${q.class === c.id ? "active" : ""}" href="${hrefWith("resources", Object.assign({}, q, { class: c.id }))}">${UI.classDot(c)}${esc(c.name)}<span>${n}</span></a></li>`).join("")}</ul>`;
    const filters = `<div class="filter-bar">
      <label>Type <select data-change="resFilter" data-key="type"><option value="">All types</option>${["Link", "Document", "Video", "Note"].map((t) => `<option${q.type === t ? " selected" : ""}>${t}</option>`).join("")}</select></label>
      <label class="grow">Search <input type="search" value="${esc(q.q || "")}" placeholder="Title or description…" data-change="resFilter" data-key="q"></label></div>`;
    return pageHead({ crumbs: [["Resources"]], title: "Resources", sub: "Course materials, syllabuses and links", actions: btn("Add resource", { act: "addResource", icon: "plus", kind: "btn-primary", data: q.class && q.class !== "school" ? `data-class="${q.class}"` : "" }) })
      + `<div class="cols-side-main"><div class="col side">${panel("Courses", side, { flush: true })}</div><div class="col">${filters}${panel("", SH.resourceTable("res", rows), { flush: true, cls: "no-top" })}</div></div>`;
  };
  A.resFilter = (el) => { const r = App.parseHash(); App.go(hrefWith("resources", Object.assign({}, r.query, { [el.dataset.key]: el.value.trim() }))); };

  /* ======================= PROFILE ======================= */
  const PROFILE_TABS = [["details", "Personal Details"], ["timetable", "Timetable"], ["preferences", "Preferences"], ["data", "Data"]];
  App.pages.profile = function (r) {
    const st = Store.state;
    const tab = PROFILE_TABS.some(([k]) => k === r.parts[1]) ? r.parts[1] : "details";
    const head = pageHead({ crumbs: [["Profile"]], title: st.student.name, sub: `${esc(st.student.grade)} · ${esc(st.student.school)}` });
    return head + tabs(PROFILE_TABS.map(([k, l]) => [k, l, `#/profile${k === "details" ? "" : "/" + k}`]), tab) + `<div class="tab-body">${PROFILE[tab]()}</div>`;
  };
  const fld = (name, label, value, type = "text") => `<div class="form-row"><label for="p_${name}">${label}</label><input id="p_${name}" name="${name}" type="${type}" value="${esc(value)}"></div>`;

  const PROFILE = {
    details() {
      const s = Store.state.student;
      return `<div class="cols-main-side"><div class="col">${panel("Student information", `<form id="profileForm" class="form-grid two">
          ${fld("name", "Full name", s.name)}${fld("studentId", "Student ID", s.studentId)}
          ${fld("school", "School", s.school)}${fld("programme", "Programme", s.programme)}
          ${fld("grade", "Grade", s.grade)}${fld("homeroom", "Homeroom", s.homeroom)}
          ${fld("year", "Academic year", s.year)}
          <div class="form-row"><label for="p_term">Current term</label><select id="p_term" name="term">${["Semester 1", "Semester 2"].map((t) => `<option${s.term === t ? " selected" : ""}>${t}</option>`).join("")}</select></div>
          <div class="form-actions"><button class="btn btn-primary" type="submit">Save changes</button></div></form>`)}</div>
        <div class="col side">${panel("Enrolment", `<table class="tbl compact"><tbody>${Store.state.classes.map((c) => `<tr class="link-row" data-href="#/classes/${c.id}"><td>${UI.classDot(c)}${esc(c.name)}</td><td class="r mono">${esc(c.code)}</td></tr>`).join("")}</tbody></table>`, { flush: true })}</div></div>`;
    },
    timetable() {
      const st = Store.state;
      const days = ["Mon", "Tue", "Wed", "Thu", "Fri"];
      const rows = days.map((d) => {
        const ps = (st.timetable[d] || []).map((p, i) => ({ ...p, i })).sort((a, b) => a.start.localeCompare(b.start));
        return `<tr><th class="tt-day">${d}</th><td>${ps.length ? ps.map((p) => { const c = Store.cls(p.classId); return `<span class="tt-period" style="--c:${c.color}"><b>${D.time12(p.start)}–${D.time12(p.end)}</b> ${esc(c.name)}${p.room ? ` · ${esc(p.room)}` : ""}<button class="icon-btn xs" data-act="delPeriod" data-day="${d}" data-i="${p.i}" title="Remove period">${icon("close", 11)}</button></span>`; }).join("") : '<span class="muted small">No periods</span>'}</td></tr>`;
      }).join("");
      return `<div class="cols-main-side"><div class="col">${panel("Weekly timetable", `<table class="tbl tt"><tbody>${rows}</tbody></table>`, { flush: true, actions: btn("Add period", { act: "addPeriod", icon: "plus", kind: "btn-sm btn-primary" }) })}</div>
        <div class="col side">${panel("About the timetable", '<p class="small">Periods appear on the Dashboard under <b>Today</b>, on the Calendar week view, and in each class overview.</p>')}</div></div>`;
    },
    preferences() {
      const p = Store.state.prefs;
      const radio = (name, val, label, desc) => `<label class="radio"><input type="radio" name="${name}" value="${val}"${String(p[name]) === String(val) ? " checked" : ""} data-change="setPref"><span><b>${label}</b>${desc ? `<span class="muted small">${desc}</span>` : ""}</span></label>`;
      return panel("Grade calculation", radio("gradeMethod", "weighted", "Weighted by category", "Uses each class's category weights (default End Sem 50%, Mid Sem 30%, Assessed Tasks 20%). Weights can be changed in each class's Grades tab.")
          + radio("gradeMethod", "simple", "Simple average", "Mean percentage of all End Sem, Mid Sem and Assessed Task results."))
        + panel("Calendar", `<div class="pref-row"><span>Default view</span>${radio("calendarView", "month", "Month")}${radio("calendarView", "week", "Week")}</div>
          <div class="pref-row"><span>Week starts on</span>${radio("weekStart", "1", "Monday")}${radio("weekStart", "0", "Sunday")}</div>`);
    },
    data() {
      const st = Store.state;
      return `<div class="cols-main-side"><div class="col">
        ${panel("Saved data", dl([["Storage", "This browser (localStorage)"], ["Classes", st.classes.length], ["Assignments", st.tasks.length], ["Marked assessments", st.tasks.filter(G.marked).length], ["Calendar events", st.events.length], ["Resources", st.resources.length]]))}
        ${panel("Export and import", `<p class="small">Download everything as a JSON file to back it up or move it to another browser.</p>
          <div class="btn-row">${btn("Export data", { act: "exportData", icon: "download" })}<label class="btn">${icon("upload", 14)}<span>Import data</span><input type="file" accept="application/json,.json" data-change="importData" hidden></label></div>`)}
        ${panel("Reset", `<p class="small">Restore the original Semester 1 marks and remove every change made in this browser.</p><div class="btn-row">${btn("Reset to original data", { act: "resetData", kind: "btn-danger" })}</div>`)}
      </div></div>`;
    },
  };
  App.pages.profile.after = () => {
    const f = document.getElementById("profileForm");
    if (f) f.addEventListener("submit", (e) => {
      e.preventDefault();
      const d = Object.fromEntries(new FormData(f).entries());
      if (!d.name.trim()) { UI.toast("Name cannot be empty"); return; }
      Object.assign(Store.state.student, d); Store.save(); App.render(true); UI.toast("Profile saved");
    });
  };
  A.setPref = (el) => { Store.state.prefs[el.name] = el.name === "weekStart" ? +el.value : el.value; Store.save(); UI.toast("Preference saved"); App.render(true); };
  A.addPeriod = () => {
    UI.modal({
      title: "Add period",
      fields: [
        { name: "day", label: "Day", type: "select", options: ["Mon", "Tue", "Wed", "Thu", "Fri"], value: "Mon", half: true },
        { name: "classId", label: "Class", type: "select", options: Store.state.classes.map((c) => [c.id, c.name]), half: true },
        { name: "start", label: "Start", type: "time", value: "08:15", half: true, required: true },
        { name: "end", label: "End", type: "time", value: "09:00", half: true, required: true },
        { name: "room", label: "Room", value: "" },
      ],
      onSubmit: (d) => {
        if (d.end <= d.start) return "End time must be after the start time.";
        const tt = Store.state.timetable;
        (tt[d.day] = tt[d.day] || []).push({ start: d.start, end: d.end, classId: d.classId, room: d.room.trim() });
        Store.save(); App.render(true); UI.toast("Period added");
      },
    });
  };
  A.delPeriod = (el) => { Store.state.timetable[el.dataset.day].splice(+el.dataset.i, 1); Store.save(); App.render(true); UI.toast("Period removed"); };
  A.exportData = () => {
    const blob = new Blob([JSON.stringify(Store.state, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = `lyceum-portal-${D.todayISO()}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  A.importData = (el) => {
    const file = el.files[0];
    if (!file) return;
    file.text().then((txt) => {
      try {
        const s = JSON.parse(txt);
        if (!s || !Array.isArray(s.classes) || !Array.isArray(s.tasks) || !s.student) throw new Error("bad");
        s.version = window.SEED.version;
        Store.replace(s); App.render(); UI.toast("Data imported");
      } catch (e) { UI.toast("That file is not a valid portal export"); }
    });
  };
  A.resetData = () => UI.confirmBox("Reset all data", "This restores the original marks and removes every change made in this browser (new tasks, submissions, feedback, events, resources and settings).", () => { Store.reset(); App.render(); UI.toast("Data reset"); }, "Reset");
})();
