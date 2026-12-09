/* ==========================================================================
   App shell: top bar, sidebar, router, shared page builders, action registry
   ========================================================================== */
(function () {
  const { esc, icon } = UI;
  const $ = (s, r = document) => r.querySelector(s);

  const NAV = [
    ["dashboard", "Dashboard", "dashboard"],
    ["classes", "Classes", "classes"],
    ["assignments", "Assignments", "assignments"],
    ["calendar", "Calendar", "calendar"],
    ["grades", "Grades", "grades"],
    ["reports", "Reports", "reports"],
    ["resources", "Resources", "resources"],
    ["profile", "Profile", "profile"],
  ];

  /* ---------- routing ---------- */
  function parseHash() {
    const h = location.hash.replace(/^#\/?/, "");
    const [path, qs] = h.split("?");
    const parts = path.split("/").filter(Boolean).map(decodeURIComponent);
    const query = Object.fromEntries(new URLSearchParams(qs || ""));
    return { parts, query, section: parts[0] || "dashboard" };
  }
  const hrefWith = (base, query) => {
    const q = Object.entries(query).filter(([, v]) => v != null && v !== "" && v !== "all");
    return "#/" + base + (q.length ? "?" + q.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&") : "");
  };
  const go = (href) => { if (location.hash === href) render(); else location.hash = href; };

  /* ---------- shared page builders ---------- */
  function pageHead({ crumbs = [], title, sub, actions = "", accent }) {
    const c = [["Home", "#/dashboard"], ...crumbs];
    return `<div class="page-head"${accent ? ` style="--accent-strip:${accent}"` : ""}>
      <nav class="crumbs" aria-label="Breadcrumb">${c.map(([l, h], i) => i === c.length - 1 || !h
        ? `<span>${esc(l)}</span>` : `<a href="${h}">${esc(l)}</a>`).join(`<span class="sep">${icon("right", 11)}</span>`)}</nav>
      <div class="title-row"><div class="titles">${accent ? '<span class="title-strip"></span>' : ""}<h1>${esc(title)}</h1>${sub ? `<div class="sub">${sub}</div>` : ""}</div>
      <div class="actions">${actions}</div></div></div>`;
  }
  function tabs(items, active) {
    return `<div class="tabs" role="tablist">${items.map(([key, label, href, count]) =>
      `<a role="tab" href="${href}" class="${key === active ? "active" : ""}" aria-selected="${key === active}">${esc(label)}${count != null ? `<span class="count">${count}</span>` : ""}</a>`).join("")}</div>`;
  }
  function panel(title, body, { actions = "", flush = false, cls = "", id = "" } = {}) {
    return `<section class="panel ${cls}"${id ? ` id="${id}"` : ""}>${title ? `<header class="panel-h"><h2>${title}</h2><div class="panel-actions">${actions}</div></header>` : ""}<div class="panel-b${flush ? " flush" : ""}">${body}</div></section>`;
  }
  function dl(rows) {
    return `<dl class="dl">${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v == null || v === "" ? '<span class="muted">—</span>' : v}</dd>`).join("")}</dl>`;
  }
  const btn = (label, { act, href, icon: ic, kind = "", data = "", title = "" } = {}) => href
    ? `<a class="btn ${kind}" href="${href}"${title ? ` title="${esc(title)}"` : ""}>${ic ? icon(ic, 14) : ""}${label ? `<span>${esc(label)}</span>` : ""}</a>`
    : `<button type="button" class="btn ${kind}" data-act="${act}" ${data}${title ? ` title="${esc(title)}"` : ""}>${ic ? icon(ic, 14) : ""}${label ? `<span>${esc(label)}</span>` : ""}</button>`;

  /* Sortable table: cols [{key, label, cls, sort: (row)=>value, render: (row)=>html}] */
  const sortState = {};
  const pageState = {};
  function table(id, cols, rows, { rowHref, emptyText = "Nothing to show.", foot = "", defaultSort, pageSize } = {}) {
    const st = sortState[id] || defaultSort || null;
    let data = rows.slice();
    if (st) {
      const col = cols.find((c) => c.key === st.key);
      if (col && col.sort) {
        data.sort((a, b) => {
          const x = col.sort(a), y = col.sort(b);
          if (x == null && y == null) return 0;
          if (x == null) return 1;
          if (y == null) return -1;
          return (x < y ? -1 : x > y ? 1 : 0) * (st.dir === "asc" ? 1 : -1);
        });
      }
    }
    let pager = "";
    if (pageSize && data.length > pageSize) {
      const pages = Math.ceil(data.length / pageSize);
      const p = Math.min(pageState[id] || 0, pages - 1);
      const from = p * pageSize;
      pager = `<div class="pager"><span>Showing ${from + 1}–${Math.min(from + pageSize, data.length)} of ${data.length}</span><span class="spacer"></span>
        <div class="btn-group"><button class="btn btn-sm${p === 0 ? " disabled" : ""}" data-act="page" data-table="${id}" data-p="${p - 1}">Previous</button>
        ${Array.from({ length: pages }, (_, i) => `<button class="btn btn-sm${i === p ? " current" : ""}" data-act="page" data-table="${id}" data-p="${i}">${i + 1}</button>`).join("")}
        <button class="btn btn-sm${p === pages - 1 ? " disabled" : ""}" data-act="page" data-table="${id}" data-p="${p + 1}">Next</button></div>
        <button class="btn btn-sm" data-act="page" data-table="${id}" data-p="-1">Show all</button></div>`;
      if (pageState[id] !== -1) data = data.slice(from, from + pageSize);
      else pager = `<div class="pager"><span>Showing all ${data.length}</span><span class="spacer"></span><button class="btn btn-sm" data-act="page" data-table="${id}" data-p="0">Show ${pageSize} per page</button></div>`;
    }
    const head = cols.map((c) => {
      const sorted = st && st.key === c.key;
      return c.sort
        ? `<th class="${c.cls || ""} sortable${sorted ? " sorted" : ""}" data-act="sort" data-table="${id}" data-key="${c.key}">${esc(c.label)}<span class="arrow">${sorted ? (st.dir === "asc" ? "▲" : "▼") : "↕"}</span></th>`
        : `<th class="${c.cls || ""}">${esc(c.label)}</th>`;
    }).join("");
    const body = data.length ? data.map((r) => `<tr${rowHref ? ` class="link-row" data-href="${rowHref(r)}"` : ""}>${cols.map((c) => `<td class="${c.cls || ""}">${c.render(r)}</td>`).join("")}</tr>`).join("")
      : `<tr class="empty-row"><td colspan="${cols.length}">${esc(emptyText)}</td></tr>`;
    return `<div class="table-wrap"><table class="tbl" data-table-id="${id}"><thead><tr>${head}</tr></thead><tbody>${body}</tbody>${foot}</table></div>${pager}`;
  }

  /* ---------- action registry (event delegation) ---------- */
  const actions = {
    sort(el) {
      const id = el.dataset.table, key = el.dataset.key;
      const cur = sortState[id];
      if (pageState[id] > 0) pageState[id] = 0;
      sortState[id] = cur && cur.key === key ? { key, dir: cur.dir === "asc" ? "desc" : "asc" } : { key, dir: "asc" };
      render(true);
    },
    page(el) { pageState[el.dataset.table] = +el.dataset.p; render(true); },
    navToggle() { document.body.classList.toggle("nav-open"); },
    navGroup(el) { el.closest(".nav-group").classList.toggle("collapsed"); },
    openAnnouncement(el) {
      const a = Store.state.announcements.find((x) => x.id === el.dataset.id);
      if (!a) return;
      a.read = true; Store.save();
      const c = a.classId && Store.cls(a.classId);
      UI.modal({
        title: a.title,
        html: `<div class="ann-meta">${c ? UI.classDot(c) + esc(c.name) + " · " : ""}${esc(a.author)} · ${D.fmt(a.date)}</div><p class="ann-body">${esc(a.body)}</p>`,
      });
      refreshChrome();
      render(true);
    },
    markAllRead() {
      Store.state.announcements.forEach((a) => (a.read = true));
      Store.save(); refreshChrome(); render(true); UI.toast("All announcements marked as read");
    },
  };
  document.addEventListener("click", (e) => {
    const a = e.target.closest("[data-act]");
    if (a && actions[a.dataset.act]) { e.preventDefault(); actions[a.dataset.act](a, e); return; }
    const row = e.target.closest("tr[data-href], .row-link[data-href]");
    if (row && !e.target.closest("a, button, input, select, textarea")) go(row.dataset.href);
  });
  document.addEventListener("change", (e) => {
    const el = e.target.closest("[data-change]");
    if (el && actions[el.dataset.change]) actions[el.dataset.change](el, e);
  });
  document.addEventListener("input", (e) => {
    const el = e.target.closest("[data-input]");
    if (el && actions[el.dataset.input]) actions[el.dataset.input](el, e);
  });

  /* ---------- chrome ---------- */
  function initials(name) { return name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase(); }

  function buildChrome() {
    $("#topbar").innerHTML = `
      <button class="icon-btn only-mobile" data-act="navToggle" aria-label="Menu">${icon("menu", 18)}</button>
      <a class="brand" href="#/dashboard"><span class="brand-mark" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22"><path d="M12 2.5 3 7v2h18V7z" fill="currentColor"/><path d="M5 10.5h2.2v7H5zM10.9 10.5h2.2v7h-2.2zM16.8 10.5H19v7h-2.2z" fill="currentColor" opacity=".85"/><path d="M3 19h18v2.5H3z" fill="currentColor"/></svg></span><span class="brand-name">Lyceum</span><span class="brand-school" id="brandSchool"></span></a>
      <div class="search dd" id="searchBox">
        ${icon("search", 15, "search-ic")}
        <input type="search" id="searchInput" placeholder="Search classes, assignments, resources…" autocomplete="off" aria-label="Search">
        <div class="dd-menu search-results" id="searchResults"></div>
      </div>
      <div class="top-right">
        <div class="term-pill" id="termPill"></div>
        <div class="dd" id="notifDd">
          <button class="icon-btn" data-dd aria-label="Notifications">${icon("bell", 18)}<span class="dot-count" id="notifCount"></span></button>
          <div class="dd-menu right notif-menu" id="notifMenu"></div>
        </div>
        <div class="dd" id="userDd">
          <button class="user-btn" data-dd><span class="avatar" id="avatar"></span><span class="user-name" id="userName"></span>${icon("down", 14)}</button>
          <div class="dd-menu right" id="userMenu"></div>
        </div>
      </div>`;

    const search = $("#searchInput");
    search.addEventListener("input", () => renderSearch(search.value));
    search.addEventListener("focus", () => { if (search.value) renderSearch(search.value); });
    search.addEventListener("keydown", (e) => {
      if (e.key === "Enter") { $("#searchBox").classList.remove("open"); go(hrefWith("assignments", { q: search.value.trim() })); search.blur(); }
    });
    refreshChrome();
  }

  function renderSearch(q) {
    const box = $("#searchBox"), out = $("#searchResults");
    q = q.trim().toLowerCase();
    if (!q) { box.classList.remove("open"); return; }
    const st = Store.state;
    const cls = st.classes.filter((c) => (c.name + " " + c.full + " " + c.code).toLowerCase().includes(q)).slice(0, 4);
    const ts = st.tasks.filter((t) => (t.title + " " + t.label).toLowerCase().includes(q)).slice(0, 7);
    const rs = st.resources.filter((r) => (r.title + " " + r.note).toLowerCase().includes(q)).slice(0, 3);
    const sec = (label, items) => items.length ? `<div class="dd-label">${label}</div>${items.join("")}` : "";
    out.innerHTML = (sec("Classes", cls.map((c) => `<a class="dd-item" href="#/classes/${c.id}">${UI.classDot(c)}<span>${esc(c.name)}</span><span class="muted small">${esc(c.code)}</span></a>`))
      + sec("Assignments", ts.map((t) => { const c = Store.cls(t.classId); return `<a class="dd-item" href="#/assignments/${t.id}">${UI.classDot(c)}<span class="ellipsis">${esc(t.title)}</span><span class="muted small">${esc(c.short)}</span></a>`; }))
      + sec("Resources", rs.map((r) => `<a class="dd-item" href="#/resources${r.classId ? "?class=" + r.classId : ""}">${icon(r.type === "Link" ? "link" : "file", 14)}<span class="ellipsis">${esc(r.title)}</span></a>`)))
      || `<div class="dd-empty">No matches for “${esc(q)}”.</div>`;
    out.innerHTML += `<a class="dd-foot" href="${hrefWith("assignments", { q })}">Search all assignments for “${esc(q)}”</a>`;
    box.classList.add("open");
  }
  document.addEventListener("click", (e) => {
    if (e.target.closest("#searchResults a")) { $("#searchBox").classList.remove("open"); $("#searchInput").value = ""; }
    else if (!e.target.closest("#searchBox")) { const b = $("#searchBox"); if (b) b.classList.remove("open"); }
  });

  function refreshChrome() {
    const st = Store.state;
    $("#brandSchool").textContent = st.student.school;
    $("#termPill").innerHTML = `${icon("calendar", 13)} ${esc(st.student.year)} · ${esc(st.student.term)}`;
    $("#avatar").textContent = initials(st.student.name);
    $("#userName").textContent = st.student.name;
    $("#userMenu").innerHTML = `<div class="dd-head"><b>${esc(st.student.name)}</b><span>${esc(st.student.grade)} · ${esc(st.student.homeroom || "")}</span></div>
      <a class="dd-item" href="#/profile">${icon("profile", 14)} My profile</a>
      <a class="dd-item" href="#/profile/timetable">${icon("clock", 14)} Timetable</a>
      <a class="dd-item" href="#/profile/preferences">${icon("filter", 14)} Preferences</a>
      <a class="dd-item" href="#/reports">${icon("reports", 14)} Semester report</a>
      <div class="dd-sep"></div>
      <a class="dd-item" href="#/profile/data">${icon("download", 14)} Export / import data</a>`;
    const unread = st.announcements.filter((a) => !a.read);
    $("#notifCount").textContent = unread.length || "";
    $("#notifCount").style.display = unread.length ? "" : "none";
    const recent = st.announcements.slice().sort((a, b) => (a.read - b.read) || b.date.localeCompare(a.date)).slice(0, 6);
    $("#notifMenu").innerHTML = `<div class="dd-head row"><b>Announcements</b>${unread.length ? '<a href="#" data-act="markAllRead">Mark all read</a>' : ""}</div>
      ${recent.map((a) => { const c = a.classId && Store.cls(a.classId); return `<a href="#" class="notif${a.read ? "" : " unread"}" data-act="openAnnouncement" data-id="${a.id}"><span class="n-title">${esc(a.title)}</span><span class="n-meta">${c ? esc(c.name) : esc(a.author)} · ${D.fmt(a.date, "short")}</span></a>`; }).join("")}`;

    // sidebar
    const { section, parts } = parseHash();
    $("#sidebar").innerHTML = `<nav class="nav">
      ${NAV.map(([key, label, ic]) => {
        const active = section === key;
        if (key === "classes") {
          return `<div class="nav-group${active ? " open" : ""}">
            <div class="nav-row"><a class="nav-item${active && !parts[1] ? " active" : active ? " parent-active" : ""}" href="#/classes">${icon(ic, 17)}<span>${label}</span></a><button class="nav-caret" data-act="navGroup" aria-label="Toggle classes">${icon("down", 13)}</button></div>
            <div class="nav-sub">${st.classes.map((c) => `<a class="nav-subitem${active && parts[1] === c.id ? " active" : ""}" href="#/classes/${c.id}">${UI.classDot(c)}<span>${esc(c.name)}</span></a>`).join("")}</div></div>`;
        }
        const badge = key === "assignments" ? st.tasks.filter((t) => S.bucket(t) === "overdue").length : 0;
        return `<a class="nav-item${active ? " active" : ""}" href="#/${key}">${icon(ic, 17)}<span>${label}</span>${badge ? `<span class="nav-badge" title="Overdue">${badge}</span>` : ""}</a>`;
      }).join("")}
      </nav>
      <div class="side-foot"><div>${esc(st.student.programme)}</div><div>${esc(st.student.year)}</div></div>`;
  }

  /* ---------- render ---------- */
  const pages = {};
  let lastKey = "";
  function render(keepScroll) {
    const r = parseHash();
    const fn = pages[r.section] || pages.dashboard;
    const page = $("#page");
    const html = fn(r);
    page.innerHTML = html;
    document.body.classList.remove("nav-open");
    const key = r.parts.join("/");
    if (!keepScroll && key !== lastKey) {
      window.scrollTo(0, 0);
      page.classList.remove("enter"); void page.offsetWidth; page.classList.add("enter");
    }
    lastKey = key;
    refreshChrome();
    document.title = (page.querySelector("h1") ? page.querySelector("h1").textContent + " · " : "") + "Lyceum";
    if (pages[r.section] && pages[r.section].after) pages[r.section].after(r);
  }
  window.addEventListener("hashchange", () => render());

  window.App = { pages, actions, render, go, parseHash, hrefWith, pageHead, tabs, panel, dl, btn, table, sortState, refreshChrome, initials };

  document.addEventListener("DOMContentLoaded", () => { buildChrome(); render(); });
})();
