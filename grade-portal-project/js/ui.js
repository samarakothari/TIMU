/* ==========================================================================
   UI helpers: escaping, icons, badges, modal dialogs, toasts, dropdowns,
   form helpers and small SVG charts
   ========================================================================== */
(function () {
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const P = {
    dashboard: '<rect x="3" y="3" width="7" height="8" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="15" width="7" height="6" rx="1"/>',
    classes: '<path d="M4 5a2 2 0 0 1 2-2h13v15H6a2 2 0 0 0-2 2z"/><path d="M4 20a2 2 0 0 0 2 2h13v-4"/><path d="M8 7h7M8 11h5"/>',
    assignments: '<rect x="5" y="4" width="14" height="17" rx="1.5"/><path d="M9 4V3h6v1M9 10h6M9 14h6M9 18h3"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="1.5"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    grades: '<path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/>',
    reports: '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h7M9 9h3"/>',
    resources: '<path d="M3 6a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/>',
    profile: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4.5-6 8-6s7 2 8 6"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l5 5"/>',
    bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
    down: '<path d="M6 9l6 6 6-6"/>',
    right: '<path d="M9 6l6 6-6 6"/>',
    left: '<path d="M15 6l-6 6 6 6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13 7l4 4"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1"/><path d="M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1"/>',
    file: '<path d="M6 3h8l5 5v13H6z"/><path d="M14 3v5h5"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
    alert: '<path d="M12 3l9.5 17h-19z"/><path d="M12 10v4M12 17.5v.01"/>',
    print: '<path d="M7 9V3h10v6M7 17H4v-7h16v7h-3"/><rect x="7" y="14" width="10" height="7"/>',
    download: '<path d="M12 4v11M7 10l5 5 5-5M4 20h16"/>',
    upload: '<path d="M12 20V9M7 14l5-5 5 5M4 4h16"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    megaphone: '<path d="M4 10v4h3l8 4V6L7 10z"/><path d="M18 9.5a3.5 3.5 0 0 1 0 5M8 14l1 5h2.5"/>',
    comment: '<path d="M4 5h16v11H9l-5 4z"/>',
    note: '<path d="M5 4h14v12l-4 4H5z"/><path d="M15 20v-4h4M8 9h8M8 13h5"/>',
    logout: '<path d="M10 4H5v16h5M14 8l4 4-4 4M18 12H9"/>',
    help: '<circle cx="12" cy="12" r="8.5"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5v.7M12 17v.01"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    external: '<path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/>',
    filter: '<path d="M4 5h16l-6 8v6l-4-2v-4z"/>',
    send: '<path d="M4 12l16-8-6 16-2.5-6.5z"/>',
  };
  const icon = (name, size = 16, cls = "") =>
    `<svg class="ic ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || ""}</svg>`;

  const badge = (text, tone = "muted") => `<span class="badge badge-${tone}">${esc(text)}</span>`;
  const statusBadge = (t) => badge(S.label(t), S.tone(t));
  const gradeChip = (letter, derived) => letter
    ? `<span class="grade-chip g-${letter.replace("*", "s")}"${derived ? ' title="Derived from mark using grade thresholds"' : ""}>${esc(letter)}${derived ? "<sup>†</sup>" : ""}</span>`
    : '<span class="muted">—</span>';
  const classDot = (c) => `<span class="cls-dot" style="background:${c.color}"></span>`;
  const catTag = (cat) => `<span class="cat-tag cat-${cat.replace(/\s+/g, "")}">${esc(cat)}</span>`;
  const pctBar = (p) => p == null ? '<span class="muted">—</span>'
    : `<div class="pct-cell"><span>${p.toFixed(1)}%</span><div class="pct-track"><div class="pct-fill" style="width:${Math.min(100, p)}%"></div></div></div>`;
  const empty = (text) => `<div class="empty">${esc(text)}</div>`;

  /* ---------- toast ---------- */
  function toast(msg) {
    const el = document.createElement("div");
    el.className = "toast";
    el.innerHTML = `${icon("check", 14)} ${esc(msg)}`;
    document.getElementById("toasts").appendChild(el);
    setTimeout(() => el.classList.add("out"), 2400);
    setTimeout(() => el.remove(), 2800);
  }

  /* ---------- modal ----------
     fields: [{name, label, type: text|textarea|select|date|time|number|url, options, value, required, half, help}] */
  function field(f) {
    const id = "f_" + f.name;
    const v = f.value == null ? "" : f.value;
    let input;
    if (f.type === "textarea") input = `<textarea id="${id}" name="${f.name}" rows="${f.rows || 4}">${esc(v)}</textarea>`;
    else if (f.type === "select") input = `<select id="${id}" name="${f.name}">${f.options.map((o) => {
      const [val, lab] = Array.isArray(o) ? o : [o, o];
      return `<option value="${esc(val)}"${String(val) === String(v) ? " selected" : ""}>${esc(lab)}</option>`;
    }).join("")}</select>`;
    else input = `<input id="${id}" name="${f.name}" type="${f.type || "text"}" value="${esc(v)}"${f.step ? ` step="${f.step}"` : ""}${f.min != null ? ` min="${f.min}"` : ""}${f.placeholder ? ` placeholder="${esc(f.placeholder)}"` : ""}>`;
    return `<div class="form-row${f.half ? " half" : ""}"><label for="${id}">${esc(f.label)}${f.required ? ' <span class="req">*</span>' : ""}</label>${input}${f.help ? `<div class="help">${esc(f.help)}</div>` : ""}</div>`;
  }

  function modal({ title, fields, html, submit = "Save", onSubmit, danger, onDanger, wide }) {
    closeModal();
    const wrap = document.createElement("div");
    wrap.className = "modal-backdrop";
    wrap.innerHTML = `<form class="modal${wide ? " wide" : ""}" novalidate>
      <div class="modal-head"><h3>${esc(title)}</h3><button type="button" class="icon-btn" data-close aria-label="Close">${icon("close")}</button></div>
      <div class="modal-body">${html || ""}${fields ? `<div class="form-grid">${fields.map(field).join("")}</div>` : ""}<div class="form-error"></div></div>
      <div class="modal-foot">
        ${danger ? `<button type="button" class="btn btn-danger-ghost" data-danger>${esc(danger)}</button>` : ""}
        <span class="spacer"></span>
        <button type="button" class="btn" data-close>Cancel</button>
        ${onSubmit ? `<button type="submit" class="btn btn-primary">${esc(submit)}</button>` : ""}
      </div></form>`;
    document.body.appendChild(wrap);
    const form = wrap.querySelector("form");
    wrap.addEventListener("mousedown", (e) => { if (e.target === wrap) closeModal(); });
    wrap.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", closeModal));
    if (danger) wrap.querySelector("[data-danger]").addEventListener("click", () => { onDanger(); closeModal(); });
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const data = Object.fromEntries(new FormData(form).entries());
      const missing = (fields || []).filter((f) => f.required && !String(data[f.name] || "").trim());
      if (missing.length) {
        form.querySelector(".form-error").textContent = `Please fill in: ${missing.map((f) => f.label).join(", ")}.`;
        form.querySelector(`[name="${missing[0].name}"]`).focus();
        return;
      }
      const err = onSubmit(data, form);
      if (typeof err === "string") { form.querySelector(".form-error").textContent = err; return; }
      closeModal();
    });
    const first = form.querySelector("input, textarea, select");
    if (first) setTimeout(() => first.focus(), 30);
    return form;
  }
  function closeModal() { document.querySelectorAll(".modal-backdrop").forEach((m) => m.remove()); }
  function confirmBox(title, text, ok, label = "Delete") {
    modal({ title, html: `<p>${esc(text)}</p>`, submit: label, onSubmit: () => { ok(); } });
    document.querySelector(".modal .btn-primary").classList.add("btn-danger");
  }

  /* ---------- dropdowns (any [data-dd] toggles its next .dd-menu) ---------- */
  document.addEventListener("click", (e) => {
    const t = e.target.closest("[data-dd]");
    document.querySelectorAll(".dd.open").forEach((d) => { if (!t || d !== t.closest(".dd")) d.classList.remove("open"); });
    if (t) { e.preventDefault(); t.closest(".dd").classList.toggle("open"); }
    else if (!e.target.closest(".dd-menu.keep")) document.querySelectorAll(".dd.open").forEach((d) => d.classList.remove("open"));
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { closeModal(); document.querySelectorAll(".dd.open").forEach((d) => d.classList.remove("open")); }
  });

  /* ---------- line chart of assessment % over time (single series) ---------- */
  function lineChart(points, opts = {}) {
    // points: [{x: label, y: pct, title, href}]
    if (points.length < 2) return empty("Not enough dated, marked assessments to plot a trend yet.");
    const W = 640, H = opts.height || 200, L = 36, R = 12, T = 12, B = 26;
    const iw = W - L - R, ih = H - T - B;
    const lo = Math.max(0, Math.floor(Math.min(...points.map((p) => p.y)) / 10) * 10 - 10);
    const x = (i) => L + (points.length === 1 ? iw / 2 : (i / (points.length - 1)) * iw);
    const y = (v) => T + ih - ((v - lo) / (100 - lo)) * ih;
    const ticks = [];
    for (let v = lo; v <= 100; v += lo <= 40 ? 20 : 10) ticks.push(v);
    const path = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.y).toFixed(1)}`).join("");
    const xl = points.map((p, i) => (points.length <= 8 || i % Math.ceil(points.length / 8) === 0 || i === points.length - 1)
      ? `<text x="${x(i)}" y="${H - 8}" text-anchor="middle">${esc(p.x)}</text>` : "").join("");
    return `<div class="chart" data-chart>
      <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${esc(opts.label || "Assessment trend")}">
        ${ticks.map((v) => `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text class="ytick" x="${L - 6}" y="${y(v) + 3.5}" text-anchor="end">${v}%</text>`).join("")}
        <path class="line" d="${path}"/>
        ${points.map((p, i) => `<circle class="pt" cx="${x(i)}" cy="${y(p.y)}" r="4"/>`).join("")}
        <g class="xt">${xl}</g>
        ${points.map((p, i) => {
          const w = iw / Math.max(1, points.length - 1);
          return `<rect class="hit" x="${x(i) - w / 2}" y="${T}" width="${w}" height="${ih}" data-tip="${esc(`<b>${p.title}</b><br>${p.x} · ${p.y.toFixed(1)}%${p.sub ? " · " + p.sub : ""}`)}" data-cx="${x(i)}" data-cy="${y(p.y)}"${p.href ? ` data-href="${esc(p.href)}"` : ""}/>`;
        }).join("")}
      </svg><div class="chart-tip"></div><div class="chart-cross"></div></div>`;
  }
  // hover layer for charts
  document.addEventListener("mousemove", (e) => {
    const hit = e.target.closest && e.target.closest(".chart .hit");
    document.querySelectorAll(".chart.hover").forEach((c) => { if (!hit || !c.contains(hit)) c.classList.remove("hover"); });
    if (!hit) return;
    const chart = hit.closest(".chart");
    const svg = chart.querySelector("svg");
    const box = svg.getBoundingClientRect();
    const vb = svg.viewBox.baseVal;
    const px = (+hit.dataset.cx / vb.width) * box.width;
    const py = (+hit.dataset.cy / vb.height) * box.height;
    const tip = chart.querySelector(".chart-tip");
    tip.innerHTML = hit.dataset.tip;
    chart.classList.add("hover");
    tip.style.left = Math.min(Math.max(px, 90), box.width - 90) + "px";
    tip.style.top = py + "px";
    const cross = chart.querySelector(".chart-cross");
    cross.style.left = px + "px";
  });
  document.addEventListener("click", (e) => {
    const hit = e.target.closest && e.target.closest(".chart .hit[data-href]");
    if (hit) location.hash = hit.dataset.href;
  });

  window.UI = { esc, icon, badge, statusBadge, gradeChip, classDot, catTag, pctBar, empty, toast, modal, closeModal, confirmBox, lineChart };
})();
