/* ==========================================================================
   Core: persistent store, date helpers, grade calculations
   ========================================================================== */
(function () {
  const KEY = "lyceum.portal.v1";

  const clone = (o) => JSON.parse(JSON.stringify(o));
  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const s = JSON.parse(raw);
        if (s && s.version === window.SEED.version) return s;
      }
    } catch (e) { /* fall through to seed */ }
    return clone(window.SEED);
  }

  const Store = {
    state: load(),
    save() { try { localStorage.setItem(KEY, JSON.stringify(this.state)); } catch (e) { /* storage full / disabled */ } },
    reset() { this.state = clone(window.SEED); this.save(); },
    replace(s) { this.state = s; this.save(); },
    uid(prefix) { return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); },

    cls(id) { return this.state.classes.find((c) => c.id === id); },
    task(id) { return this.state.tasks.find((t) => t.id === id); },
    tasksFor(classId) { return this.state.tasks.filter((t) => t.classId === classId); },

    upsert(list, item) {
      const arr = this.state[list];
      const i = arr.findIndex((x) => x.id === item.id);
      if (i >= 0) arr[i] = item; else arr.push(item);
      this.save();
      return item;
    },
    remove(list, id) {
      this.state[list] = this.state[list].filter((x) => x.id !== id);
      this.save();
    },
  };

  /* ---------- dates ---------- */
  const pad = (n) => String(n).padStart(2, "0");
  const D = {
    todayISO() { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; },
    parse(iso) { if (!iso) return null; const [y, m, d] = iso.split("-").map(Number); return new Date(y, m - 1, d); },
    iso(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; },
    addDays(iso, n) { const d = D.parse(iso); d.setDate(d.getDate() + n); return D.iso(d); },
    diff(a, b) { return Math.round((D.parse(a) - D.parse(b)) / 864e5); },
    MONTHS: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
    DAYS: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
    fmt(iso, opts) {
      if (!iso) return "—";
      const d = D.parse(iso);
      const m = D.MONTHS[d.getMonth()].slice(0, 3);
      if (opts === "long") return `${D.DAYS[d.getDay()]}, ${d.getDate()} ${D.MONTHS[d.getMonth()]} ${d.getFullYear()}`;
      if (opts === "short") return `${d.getDate()} ${m}`;
      return `${d.getDate()} ${m} ${d.getFullYear()}`;
    },
    relative(iso) {
      if (!iso) return "";
      const n = D.diff(iso, D.todayISO());
      if (n === 0) return "Today";
      if (n === 1) return "Tomorrow";
      if (n === -1) return "Yesterday";
      return n > 0 ? `In ${n} days` : `${-n} days ago`;
    },
    time12(t) {
      if (!t) return "";
      const [h, m] = t.split(":").map(Number);
      return `${((h + 11) % 12) + 1}:${pad(m)} ${h < 12 ? "AM" : "PM"}`;
    },
  };

  /* ---------- grades ---------- */
  const CATEGORIES = ["End Sem", "Mid Sem", "Assessed Task", "Summative", "Formative"];
  const CATEGORY_NAMES = {
    "End Sem": "End of Semester Assessment", "Mid Sem": "Mid Semester Assessment",
    "Assessed Task": "Assessed Task", "Summative": "Summative", "Formative": "Formative",
  };
  const MAIN = ["End Sem", "Mid Sem", "Assessed Task"];
  const LETTERS = ["A*", "A", "B", "C", "D", "E", "F", "G", "U"];
  // Indicative scale for subjects without published thresholds in the data
  const GENERIC = { "A*": 90, A: 80, B: 70, C: 60, D: 50, E: 40, F: 30, G: 20 };

  const G = {
    CATEGORIES, CATEGORY_NAMES, MAIN, LETTERS,
    marked: (t) => t.score != null && t.total != null && t.total > 0,
    pct: (t) => (t.score / t.total) * 100,
    scale(classId) {
      const b = Store.state.BOUNDARIES[classId];
      if (b) return { src: `Cambridge IGCSE June 2026 thresholds (${b.src})`, cut: Object.fromEntries(Object.entries(b.g).map(([l, m]) => [l, (m / b.max) * 100])) };
      return { src: "Indicative scale (A* 90, A 80, B 70, C 60, D 50, E 40, F 30, G 20)", cut: GENERIC };
    },
    letterForPct(classId, p) {
      if (p == null) return "";
      const hit = Object.entries(G.scale(classId).cut).find(([, min]) => p >= min - 1e-9);
      return hit ? hit[0] : "U";
    },
    /* Teacher-given letter if present, else derived from the mark */
    letter(t) {
      if (t.grade) return t.grade;
      if (!G.marked(t)) return "";
      return G.letterForPct(t.classId, G.pct(t));
    },
    letterDerived: (t) => !t.grade && G.marked(t),
    /* Ordering key only (never displayed): some imported marks have no date,
       so they are placed where that category normally falls in the semester. */
    sortDate(t) {
      if (t.date) return t.date;
      if (t.category === "End Sem") return "2026-12-01";
      if (t.category === "Mid Sem") return "2026-09-10";
      if (t.category === "Assessed Task") return /2/.test(t.title) ? "2026-11-05" : "2026-08-15";
      return "2026-11-20";
    },
    avg: (arr) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null),
    categoryAvg(classId, cat) {
      return G.avg(Store.tasksFor(classId).filter((t) => t.category === cat && G.marked(t)).map(G.pct));
    },
    /* Overall %: weighted by category weights (default) or simple mean of summative work */
    overall(classId, method) {
      method = method || Store.state.prefs.gradeMethod;
      const c = Store.cls(classId);
      if (method === "simple") {
        return G.avg(Store.tasksFor(classId).filter((t) => MAIN.includes(t.category) && G.marked(t)).map(G.pct));
      }
      let sw = 0, sum = 0;
      CATEGORIES.forEach((cat) => {
        const w = +c.weights[cat] || 0;
        const a = G.categoryAvg(classId, cat);
        if (w > 0 && a != null) { sw += w; sum += w * a; }
      });
      return sw ? sum / sw : null;
    },
    overallLetter(classId) { return G.letterForPct(classId, G.overall(classId)); },
    fmtPct: (p, dp = 1) => (p == null ? "—" : p.toFixed(dp) + "%"),
    fmtScore: (n) => (n == null ? "—" : Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0+$/, "")),
  };

  /* ---------- assignment status ---------- */
  const S = {
    DONE: ["Graded", "Complete", "Submitted", "Not required"],
    bucket(t) {
      const today = D.todayISO();
      if (t.status === "Graded" || t.status === "Complete") return "completed";
      if (t.status === "Submitted") return "submitted";
      if (t.status === "Not submitted") return "overdue";
      if (t.status === "Pending") return t.date && t.date < today ? "overdue" : "upcoming";
      return "other";
    },
    label(t) {
      const b = S.bucket(t);
      if (b === "overdue") return "Overdue";
      if (t.status === "Pending") return "Not submitted";
      if (t.status === "Submitted") return "Submitted";
      return t.status;
    },
    tone(t) {
      const b = S.bucket(t);
      return { completed: "ok", submitted: "info", overdue: "bad", upcoming: "warn", other: "muted" }[b];
    },
  };

  window.Store = Store;
  window.D = D;
  window.G = G;
  window.S = S;
})();
