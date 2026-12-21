"use strict";
/* OpsDeck — tickets, insights, the report and the shell (this file); the asset register and
   people are in assets.js, the fire alarm log in fire.js. Data comes from, and goes back to, the Python Api in it_hub.py
   (window.pywebview.api). Everything here is plain JS with no libraries. */

const PENDING = "Pending", WAITING = "Waiting on Support", COMPLETED = "Completed", NOT_REQUIRED = "Not Required";
const STATUSES = [PENDING, WAITING, COMPLETED, NOT_REQUIRED];
const isOpen = (t) => t.status === PENDING || t.status === WAITING;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const AVATAR_COLOURS = ["#ff9500", "#34c759", "#007aff", "#af52de", "#ff2d55", "#30b0c7", "#5856d6",
                        "#a2845e", "#ff3b30", "#00c7be", "#bf5af2", "#0a84ff"];

const S = {
  tickets: [], categories: [], path: "", prefix: "OPS-",
  work: { start: "09:00", end: "18:00", days: [0, 1, 2, 3, 4] }, overdueDays: 3,
  view: "all", q: "", category: "", period: "all", sort: { key: "logged", dir: -1 },
  selected: null, page: "tickets", insightsRange: "12m", conflicts: [],
  // assets (assets.js)
  assets: [], history: [], assetLists: {}, assetFields: [], assetPrefix: "Asset-", inactive: [], eventKinds: [],
  aView: "current", aType: "", aLoc: "", aQ: "", aSort: { key: "id", dir: 1 }, selAsset: null,
  pView: "staff", pShow: "all", pQ: "", selPerson: null, drawerKind: null,
};

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const api = () => window.pywebview.api;

const ICON = {
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
  x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>',
  edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
  copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/></svg>',
  spark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/></svg>',
  alert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16h.01"/></svg>',
  inbox: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/></svg>',
  ok: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/></svg>',
  clip: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="m21.4 11.1-9.2 9.2a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5"/></svg>',
  file: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/></svg>',
  mail: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>',
  report: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 17v-3M12 17v-6M15 17v-2"/></svg>',
  device: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M2 20h20"/></svg>',
};

/* ---------------------------------------------------------------- dates & formatting */

function toDate(iso) {
  if (!iso) return null;
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}
function today() { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
function addDays(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }
function isoOf(d) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; }
function daysBetween(a, b) { return Math.round((b - a) / 86400000); }
function fmtDate(iso, withYear) {
  const d = toDate(iso);
  if (!d) return "";
  const y = withYear || d.getFullYear() !== today().getFullYear() ? ` ${d.getFullYear()}` : "";
  return `${d.getDate()} ${MONTHS[d.getMonth()]}${y}`;
}
function fmtDay(iso) {
  const d = toDate(iso);
  if (!d) return "—";
  const n = daysBetween(d, today());
  if (n === 0) return "Today";
  if (n === 1) return "Yesterday";
  if (n > 1 && n < 7) return ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][d.getDay()];
  return fmtDate(iso);
}
function fmtMinutes(m, dayLength = workDayMinutes()) {
  // working minutes; a day is one working day (e.g. 8 hours), not 24 hours
  if (m === null || m === undefined) return "—";
  m = Math.round(m);
  if (m < 60) return `${m} min`;
  if (m < dayLength) { const h = Math.floor(m / 60), r = m % 60; return r ? `${h}h ${r}m` : `${h}h`; }
  const d = m / dayLength;
  const n = d < 10 ? d.toFixed(1).replace(/\.0$/, "") : String(Math.round(d));
  return `${n} ${dayLength === 1440 ? "" : "working "}day${n === "1" ? "" : "s"}`;
}
const clockText = (t) => (t.clock_minutes == null ? "" : `${fmtMinutes(t.clock_minutes, 1440)} on the clock`);
function hhmm(s) { const [h, m] = s.split(":").map(Number); return h * 60 + m; }
function workDayMinutes() { return hhmm(S.work.end) - hhmm(S.work.start); }
function workingDaysSince(iso) {
  // working days that have started since the ticket was logged (logged Friday, now Monday = 1)
  const from = toDate(iso), t0 = today();
  let n = 0;
  if (!from) return 0;
  for (let d = addDays(from, 1); d <= t0; d = addDays(d, 1)) if (S.work.days.includes((d.getDay() + 6) % 7)) n++;
  return n;
}
const isOverdue = (t) => t.status === PENDING && !!t.date_logged && workingDaysSince(t.date_logged) >= S.overdueDays;

function tidyReasons(t) {
  // what's missing or doubtful on a ticket, so the log stays useful for reports and fix suggestions
  const out = [];
  if (/^(n\/?a|none|unknown|tbc|-*|\?+)$/i.test(t.staff.trim())) out.push("No real requester");
  if (!t.category) out.push("No category");
  if (t.status === COMPLETED && !/[a-z0-9]/i.test(t.action)) out.push("No resolution");
  if (t.status === COMPLETED && !t.completed_date) out.push("No completed date");
  return out;
}
function ago(iso) {
  const n = daysBetween(toDate(iso), today());
  if (n <= 0) return "today";
  if (n === 1) return "yesterday";
  if (n < 30) return `${n} days ago`;
  const mo = Math.round(n / 30);
  return mo < 12 ? `${mo} month${mo > 1 ? "s" : ""} ago` : `${(n / 365).toFixed(1)} years ago`;
}
function initials(name) {
  const parts = String(name || "?").trim().split(/\s+/);
  return ((parts[0]?.[0] || "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "?";
}
function avatarColour(name) {
  let h = 0;
  for (const c of String(name).toLowerCase()) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return AVATAR_COLOURS[h % AVATAR_COLOURS.length];
}
function avatar(name, cls = "") {
  return `<span class="avatar ${cls}" style="--av:${avatarColour(name)}">${esc(initials(name))}</span>`;
}
function badge(status) {
  const cls = status === NOT_REQUIRED ? "Not" : status === WAITING ? "Waiting" : status;
  return `<span class="badge ${esc(cls)}" title="${esc(status)}">${esc(status === WAITING ? "Escalated" : status)}</span>`;
}
function plural(n, word) { return `${n} ${word}${n === 1 ? "" : "s"}`; }
function median(values) {
  const v = values.filter((x) => x !== null && x !== undefined).sort((a, b) => a - b);
  if (!v.length) return null;
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}
function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

/* ---------------------------------------------------------------- data */

function byNumber(n) { return S.tickets.find((t) => t.number === n); }
// the reference people see and quote: 229 -> OPS-0229 (the prefix comes from tickets_store.py)
function ref(n) { return `${S.prefix}${String(n).padStart(4, "0")}`; }

function periodStart(name) {
  const t = today();
  switch (name) {
    case "today": return t;
    case "7d": return addDays(t, -6);
    case "month": return new Date(t.getFullYear(), t.getMonth(), 1);
    case "30d": return addDays(t, -29);
    case "year": return new Date(t.getFullYear(), 0, 1);
    default: return null;
  }
}

function filtered({ ignoreView = false } = {}) {
  const words = S.q.toLowerCase().split(/\s+/).filter(Boolean);
  const start = periodStart(S.period);
  return S.tickets.filter((t) => {
    if (!ignoreView) {
      if (S.view === "open" && !isOpen(t)) return false;
      if (S.view === "waiting" && t.status !== WAITING) return false;
      if (S.view === "done" && t.status !== COMPLETED) return false;
      if (S.view === "notreq" && t.status !== NOT_REQUIRED) return false;
      if (S.view === "tidy" && !tidyReasons(t).length) return false;
    }
    if (S.category && t.category !== S.category) return false;
    if (start && (!t.date_logged || toDate(t.date_logged) < start)) return false;
    if (!words.length) return true;
    const hay = `${ref(t.number)} #${t.number} ${t.number} ${t.staff} ${t.issue} ${t.category} ${t.asset} ${t.action} ${t.notes} ${t.external_ref} ${t.status}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}

const SORTS = {
  id: (t) => t.number,
  issue: (t) => t.issue.toLowerCase(),
  staff: (t) => t.staff.toLowerCase(),
  status: (t) => STATUSES.indexOf(t.status),
  logged: (t) => `${t.date_logged || "0000"} ${t.time_logged || "00:00"} ${String(t.number).padStart(6, "0")}`,
};

function sorted(list) {
  const key = SORTS[S.sort.key] || SORTS.logged;
  return [...list].sort((a, b) => {
    const x = key(a), y = key(b);
    return (x < y ? -1 : x > y ? 1 : 0) * S.sort.dir || (b.number - a.number);
  });
}

function staffDirectory() {
  const map = new Map();
  for (const t of S.tickets) {
    if (!t.staff) continue;
    const e = map.get(t.staff) || { name: t.staff, count: 0, last: "" };
    e.count++;
    if ((t.date_logged || "") > e.last) e.last = t.date_logged || "";
    map.set(t.staff, e);
  }
  return [...map.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

function applyState(state) {
  S.tickets = state.tickets;
  S.categories = state.categories;
  S.path = state.path;
  if (state.prefix) S.prefix = state.prefix;
  if (state.work) S.work = state.work;
  if (state.overdue_days) S.overdueDays = state.overdue_days;
  if (state.conflicts) S.conflicts = state.conflicts;
  if (state.version) S.version = state.version;
  applyAssetState(state);
  applyFireState(state);
  applyContactsState(state);
  $("#meta").innerHTML = `${plural(S.tickets.length, "ticket")} · ${plural(S.assets.length, "asset")}<br>Saved in the data folder${S.version ? ` · v${esc(S.version)}` : ""}`;
}

/* ---------------------------------------------------------------- tickets page */

function buildTicketsPage() {
  const page = $("#page-tickets");
  page.innerHTML = `
    <div class="page-head">
      <div>
        <div class="eyebrow" id="greet-date"></div>
        <h1 id="greet"></h1>
        <div class="sub" id="greet-sub"></div>
      </div>
      <div class="actions">
        <button class="btn primary" id="btn-new">${ICON.plus} New ticket <span class="kbd">N</span></button>
      </div>
    </div>
    <div id="conflicts" class="conflicts-box"></div>
    <div class="kpis" id="kpis"></div>
    <div class="card">
      <div class="toolbar">
        <div class="tabs" id="tabs"></div>
        <select class="select" id="f-category"></select>
        <select class="select" id="f-period">
          <option value="all">All time</option><option value="today">Today</option><option value="7d">Last 7 days</option>
          <option value="month">This month</option><option value="30d">Last 30 days</option><option value="year">This year</option>
        </select>
        <div class="search">${ICON.search}<input class="input" id="f-search" placeholder="Search tickets, people, fixes…" autocomplete="off" spellcheck="false"><span class="kbd">/</span></div>
      </div>
      <div class="filter-note hidden" id="filter-note"></div>
      <table class="tickets">
        <colgroup><col class="col-id"><col><col class="col-who"><col class="col-status"><col class="col-when"></colgroup>
        <thead><tr>
          <th data-sort="id">Ticket</th><th data-sort="issue">Issue</th><th data-sort="staff">Requester</th>
          <th data-sort="status">Status</th><th data-sort="logged">Logged</th>
        </tr></thead>
        <tbody id="rows"></tbody>
      </table>
      <div id="empty"></div>
      <div class="table-foot" id="table-foot"></div>
    </div>`;

  $("#btn-new").onclick = () => openForm();
  $("#f-category").onchange = (e) => { S.category = e.target.value; renderTickets(); };
  $("#f-period").onchange = (e) => { S.period = e.target.value; renderTickets(); };
  $("#f-search").oninput = (e) => { S.q = e.target.value; renderTickets(); };
  $("#f-search").onkeydown = (e) => { if (e.key === "Escape" && S.q) { e.stopPropagation(); clearSearch(); } };
  $$("th[data-sort]").forEach((th) => th.onclick = () => {
    const k = th.dataset.sort;
    if (S.sort.key === k) S.sort.dir *= -1;
    else S.sort = { key: k, dir: k === "logged" || k === "id" ? -1 : 1 };
    renderTickets();
  });
  $("#rows").onclick = (e) => {
    const tr = e.target.closest("tr[data-n]");
    if (tr) openDrawer(Number(tr.dataset.n));
  };
}

function clearSearch() { S.q = ""; $("#f-search").value = ""; renderTickets(); }

function clearFilters() {
  S.q = ""; S.category = ""; S.period = "all"; S.view = "all";
  $("#f-search").value = ""; $("#f-period").value = "all";
  renderTickets();
}

function renderTickets() {
  const t0 = today();
  const open = S.tickets.filter(isOpen);
  const waiting = open.filter((t) => t.status === WAITING).length;
  const loggedToday = S.tickets.filter((t) => t.date_logged === isoOf(t0)).length;

  $("#greet").textContent = greeting();
  $("#greet-date").textContent = t0.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
  $("#greet-sub").innerHTML = open.length
    ? `You have <b>${plural(open.length, "open ticket")}</b>${waiting ? ` (${waiting} waiting on support)` : ""}${loggedToday ? ` · ${loggedToday} logged today` : ""}.`
    : `No open tickets — all caught up.${loggedToday ? ` ${loggedToday} logged today.` : ""}`;
  $("#nav-all").textContent = S.tickets.length;
  const navOpen = $("#nav-open");
  navOpen.textContent = open.length || "";
  navOpen.classList.toggle("alert", open.length > waiting);
  navOpen.classList.toggle("late", open.some(isOverdue));
  updateNav();

  renderKpis(open);
  renderConflicts();

  // category options (kept in sync with the list, which can grow)
  const cat = $("#f-category");
  const cats = [...new Set([...S.categories, ...S.tickets.map((t) => t.category).filter(Boolean)])];
  cat.innerHTML = `<option value="">All categories</option>` + cats.map((c) => `<option ${c === S.category ? "selected" : ""}>${esc(c)}</option>`).join("");

  // tabs, counted within the other filters
  const base = filtered({ ignoreView: true });
  const counts = {
    all: base.length,
    open: base.filter(isOpen).length,
    waiting: base.filter((t) => t.status === WAITING).length,
    done: base.filter((t) => t.status === COMPLETED).length,
    notreq: base.filter((t) => t.status === NOT_REQUIRED).length,
    tidy: base.filter((t) => tidyReasons(t).length).length,
  };
  const tabs = [["all", "All"], ["open", "Open"], ["waiting", "Waiting on Support"], ["done", "Completed"], ["notreq", "Not required"]];
  if (counts.tidy || S.view === "tidy") tabs.push(["tidy", "Tidy up"]);  // goes away once it's all fixed
  $("#tabs").innerHTML = tabs
    .map(([k, label]) => `<button class="tab ${S.view === k ? "on" : ""} ${k === "tidy" ? "warn" : ""}" data-view="${k}">${label} <span class="n">${counts[k]}</span></button>`).join("");
  $$("#tabs .tab").forEach((b) => b.onclick = () => { S.view = b.dataset.view; renderTickets(); });

  // headers
  $$("th[data-sort]").forEach((th) => {
    const on = th.dataset.sort === S.sort.key;
    th.innerHTML = th.textContent.replace(/[↑↓]/g, "").trim() + (on ? `<span class="arrow">${S.sort.dir > 0 ? "↑" : "↓"}</span>` : "");
  });

  const list = sorted(filtered());
  $("#rows").innerHTML = list.map(rowHtml).join("");
  const filtersOn = S.q || S.category || S.period !== "all";
  const note = $("#filter-note");
  note.classList.toggle("hidden", !filtersOn);
  if (filtersOn) {
    note.innerHTML = `Showing ${list.length} of ${S.tickets.length} tickets <button class="link" id="clear-f">Clear filters</button>`
      + (list.length ? ` · <button class="link" id="export-f">Export these to Excel</button>` : "");
    $("#clear-f").onclick = clearFilters;
    if ($("#export-f")) $("#export-f").onclick = () => exportTickets(list.map((t) => t.number));
  }
  $("#empty").innerHTML = list.length ? "" : `
    <div class="empty">${S.tickets.length ? ICON.search : ICON.inbox}
      <h3>${S.tickets.length ? "No tickets match" : "No tickets yet"}</h3>
      <div>${S.tickets.length ? "Try a different search or clear the filters." : "Press N to log your first ticket."}</div>
    </div>`;
  $("#table-foot").innerHTML = `<span>${plural(list.length, "ticket")}</span><span>Click a ticket to open it · N new · / search</span>`;
  markSelected();
}

function rowHtml(t) {
  const sub = t.category || S.view !== "tidy" ? [esc(t.category || "No category")] : [];
  if (t.asset) sub.push(esc(t.asset));
  if (t.external_ref) sub.push(`Ref ${esc(t.external_ref)}`);
  if (t.status === PENDING && t.date_logged) {
    const n = workingDaysSince(t.date_logged);
    if (n > 0) sub.push(isOverdue(t) ? `<span class="late">overdue · ${plural(n, "working day")}</span>` : `waiting ${plural(n, "working day")}`);
  }
  if (t.status === WAITING) {
    const n = workingDaysSince(t.escalated_date || t.date_logged);
    sub.push(n > 0 ? `with support ${plural(n, "working day")}` : "escalated today");
  }
  if (t.attachments?.length) sub.push(`<span class="clip">${ICON.clip}${t.attachments.length}</span>`);
  if (S.view === "tidy") sub.push(`<span class="late">${esc(tidyReasons(t).join(", "))}</span>`);
  return `<tr data-n="${t.number}">
    <td><span class="tid">${ref(t.number)}</span></td>
    <td><div class="issue-title" title="${esc(t.issue)}">${esc(t.issue)}</div>
        <div class="issue-sub">${sub.join('<span class="sep"></span>')}</div></td>
    <td><div class="who">${avatar(t.staff)}<span>${esc(t.staff)}</span></div></td>
    <td>${badge(t.status)}</td>
    <td class="when">${esc(fmtDay(t.date_logged))}<small>${esc(t.time_logged || "")}${t.date_logged && fmtDay(t.date_logged) !== fmtDate(t.date_logged) ? ` · ${fmtDate(t.date_logged)}` : ""}</small></td>
  </tr>`;
}

function renderConflicts() {
  // OneDrive makes "tickets-LAPTOP.csv" when both PCs saved before syncing: what's in it isn't in the app
  const html = S.conflicts.length ? `<div class="notice">${ICON.alert}<span><b>OneDrive made a conflict copy:</b> ${esc(S.conflicts.join(", "))}.
    Changes saved in it may be missing from the app. Compare it with the main file (tickets.csv, assets.csv or asset_history.csv),
    copy anything missing across, then delete the copy.</span>
    <button class="btn sm conflict-folder">Open data folder</button></div>` : "";
  $$(".conflicts-box").forEach((box) => { box.innerHTML = html; });
  $$(".conflict-folder").forEach((b) => b.onclick = () => api().open_data_folder());
}

function markSelected() {
  $$("#rows tr").forEach((tr) => tr.classList.toggle("sel", Number(tr.dataset.n) === S.selected));
}

function weekCounts(weeks) {
  // tickets logged in each of the last `weeks` 7-day windows, oldest first
  const t0 = today();
  return Array.from({ length: weeks }, (_, i) => {
    const end = addDays(t0, -7 * (weeks - 1 - i)), start = addDays(end, -6);
    return S.tickets.filter((t) => { const d = toDate(t.date_logged); return d && d >= start && d <= end; }).length;
  });
}

function sparkline(values) {
  const w = 96, h = 34, max = Math.max(1, ...values);
  const pts = values.map((v, i) => [i * (w / (values.length - 1)), h - 3 - (v / max) * (h - 6)]);
  const line = pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join("");
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">
    <path d="${line}L${w},${h}L0,${h}Z" fill="var(--brand-soft)"/>
    <path d="${line}" fill="none" stroke="var(--brand)" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
}

function delta(now, before, label) {
  if (!before && !now) return `<span>no change ${label}</span>`;
  const diff = now - before;
  if (diff === 0) return `<span>same as ${label}</span>`;
  return `<span class="delta ${diff > 0 ? "up" : "down"}">${diff > 0 ? "↑" : "↓"} ${Math.abs(diff)}</span><span>vs ${label}</span>`;
}

function renderKpis(open) {
  const t0 = today();
  const inRange = (from, to) => S.tickets.filter((t) => { const d = toDate(t.date_logged); return d && d >= from && d <= to; }).length;
  const thisWeek = inRange(addDays(t0, -6), t0), lastWeek = inRange(addDays(t0, -13), addDays(t0, -7));
  const mStart = new Date(t0.getFullYear(), t0.getMonth(), 1);
  const lmStart = new Date(t0.getFullYear(), t0.getMonth() - 1, 1);
  const lmSameDay = new Date(t0.getFullYear(), t0.getMonth() - 1, Math.min(t0.getDate(), new Date(t0.getFullYear(), t0.getMonth(), 0).getDate()));
  const thisMonth = inRange(mStart, t0), lastMonthSoFar = inRange(lmStart, lmSameDay);
  const done = S.tickets.filter((t) => t.status === COMPLETED);
  const recentDone = done.filter((t) => toDate(t.date_logged) >= addDays(t0, -90));
  const fixSet = recentDone.length >= 5 ? recentDone : done;
  const fix = median(fixSet.map((t) => t.minutes));
  const sameDay = done.length ? Math.round(100 * done.filter((t) => t.completed_date === t.date_logged).length / done.length) : null;
  const oldest = open.reduce((a, t) => (!a || t.date_logged < a ? t.date_logged : a), "");
  const overdue = open.filter(isOverdue).length;
  const waitingN = open.filter((t) => t.status === WAITING).length;

  $("#kpis").innerHTML = `
    <button class="kpi ${S.view === "open" ? "on" : ""}" id="kpi-open">
      <div class="kpi-label"><span class="dot" style="background:var(--pending-dot)"></span>Open tickets</div>
      <div class="kpi-value">${open.length}</div>
      <div class="kpi-foot"><span>${overdue ? `<span class="late">${overdue} overdue</span> · ` : ""}${waitingN ? `${waitingN} escalated · ` : ""}${open.length ? `oldest logged ${ago(oldest)}` : "nothing waiting"}</span></div>
    </button>
    <div class="kpi">
      <div class="kpi-label">Logged this week</div>
      <div class="kpi-value">${thisWeek}</div>
      <div class="kpi-foot">${delta(thisWeek, lastWeek, "last week")}</div>
      ${sparkline(weekCounts(12))}
    </div>
    <div class="kpi">
      <div class="kpi-label">Logged this month</div>
      <div class="kpi-value">${thisMonth}</div>
      <div class="kpi-foot">${delta(thisMonth, lastMonthSoFar, "same point last month")}</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Typical time to fix</div>
      <div class="kpi-value">${fmtMinutes(fix)}</div>
      <div class="kpi-foot">working hours, ${fixSet === recentDone ? "last 90 days" : "all time"}${sameDay === null ? "" : ` · ${sameDay}% same day`}</div>
    </div>`;
  $("#kpi-open").onclick = () => { S.view = S.view === "open" ? "all" : "open"; renderTickets(); };
}

/* ---------------------------------------------------------------- drawer */

function openDrawer(n) {
  const t = byNumber(n);
  if (!t) return;
  S.selected = n;
  S.drawerKind = "ticket";
  markSelected();
  const d = $("#drawer");
  const newestFirst = (a, b) => (b.date_logged || "").localeCompare(a.date_logged || "") || b.number - a.number;
  const history = S.tickets.filter((x) => x.staff === t.staff && x.number !== t.number).sort(newestFirst);
  const sameAsset = t.asset ? S.tickets.filter((x) => x.number !== t.number && sameDevice(x.asset, t.asset)).sort(newestFirst) : [];
  const open = isOpen(t);
  const withSupport = t.status === WAITING;
  const waiting = open && t.date_logged ? workingDaysSince(withSupport ? t.escalated_date || t.date_logged : t.date_logged) : 0;
  const files = t.attachments || [];
  const historyList = (list) => `<div class="bars" style="gap:0">${list.slice(0, 4).map((h) => `
          <button class="combo-item" data-n="${h.number}" style="border:0;background:none;width:100%;text-align:left;padding:8px 6px">
            <span class="tid">${ref(h.number)}</span><span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(h.issue)}</span>
            <span class="meta">${esc(fmtDate(h.date_logged))}</span></button>`).join("")}</div>`;
  const tidy = tidyReasons(t);

  d.innerHTML = `
    <div class="drawer-head">
      <span class="tid">${ref(t.number)}</span>${badge(t.status)}
      <button class="icon-btn" id="d-edit" title="Edit (E)">${ICON.edit}</button>
      <button class="icon-btn" id="d-close" title="Close (Esc)">${ICON.x}</button>
    </div>
    <div class="drawer-body">
      ${tidy.length ? `<div class="notice">${ICON.alert}<span><b>Needs tidy-up:</b> ${esc(tidy.join(", "))}.</span>
        <button class="btn sm" id="d-tidy">${ICON.edit} Fix</button></div>` : ""}
      ${isOverdue(t) ? `<div class="notice">${ICON.alert}<span><b>Overdue:</b> open for ${plural(waiting, "working day")}.</span></div>` : ""}
      <div class="drawer-title">${esc(t.issue)}</div>
      <div class="requester">${avatar(t.staff, "lg")}
        <div><div class="name"><button class="link name-link" data-open-person="${esc(t.staff)}" title="Their kit and tickets">${esc(t.staff)}</button></div>
        <div class="hist">${history.length ? `${plural(history.length, "other ticket")} · <button class="link" id="d-person">see all</button>` : "First ticket from this person"}${kitNote(t.staff)}</div></div>
      </div>
      <dl class="facts">
        <div class="fact"><dt>Category</dt><dd>${esc(t.category || "—")}</dd></div>
        <div class="fact"><dt>Logged</dt><dd>${esc(fmtDate(t.date_logged, true))}${t.time_logged ? ` · ${esc(t.time_logged)}` : ""}</dd></div>
        <div class="fact"><dt>${withSupport ? "With support" : open ? "Waiting" : "Completed"}</dt><dd>${open ? (waiting ? plural(waiting, "working day") : "Since today")
          : t.completed_date ? `${esc(fmtDate(t.completed_date, true))}${t.completed_time ? ` · ${esc(t.completed_time)}` : ""}` : "—"}</dd></div>
        <div class="fact" title="${t.status === COMPLETED ? esc(clockText(t)) : ""}"><dt>Time to fix · working hours</dt><dd>${t.status === COMPLETED ? fmtMinutes(t.minutes) : "—"}</dd></div>
        ${t.asset ? `<div class="fact"><dt>Device / asset</dt><dd>${assetLinkHtml(t.asset)}</dd></div>` : ""}
        ${t.external_ref || withSupport ? `<div class="fact"><dt>External ticket</dt><dd>${esc(t.external_ref || "No reference yet")}</dd></div>` : ""}
      </dl>
      <div class="section-label">Resolution</div>
      ${t.action ? `<div class="resolution prose">${esc(t.action)}</div>` : `<div class="prose placeholder">No resolution written yet.</div>`}
      ${t.notes ? `<div class="section-label">Notes</div><div class="prose">${esc(t.notes)}</div>` : ""}
      <div class="section-label with-action">Attachments <button class="btn sm" id="d-attach">${ICON.clip} Add files</button></div>
      ${files.length ? `<div class="files">${files.map((f, i) => `
        <div class="file-row"><button class="file-open" data-i="${i}" title="Open ${esc(f.name)}">${ICON.file}<span class="fname">${esc(f.name)}</span><span class="meta">${fmtSize(f.size)}</span></button>
          <button class="icon-btn file-remove" data-i="${i}" title="Remove">${ICON.x}</button></div>`).join("")}
        <button class="link" id="d-folder">Open the ticket's folder</button></div>`
        : `<div class="prose placeholder small">No files. Add a file, or press Ctrl+V to paste a screenshot.</div>`}
      <div class="section-label">Activity</div>
      <ul class="timeline">
        <li><div class="t1">Logged</div><div class="t2">${esc(fmtDate(t.date_logged, true))}${t.time_logged ? ` at ${esc(t.time_logged)}` : ""}</div></li>
        ${t.escalated_date ? `<li class="${withSupport ? "waiting" : ""}"><div class="t1">Escalated to external support</div><div class="t2">${esc(fmtDate(t.escalated_date, true))}${t.external_ref ? ` · reference ${esc(t.external_ref)}` : ""}</div></li>` : ""}
        ${withSupport ? `<li class="waiting"><div class="t1">Waiting on external support</div><div class="t2">${waiting ? `${plural(waiting, "working day")} so far` : "Since today"}</div></li>`
          : open ? `<li class="open"><div class="t1">Waiting for a fix</div><div class="t2">${waiting ? `${plural(waiting, "working day")} so far` : "Logged today"}</div></li>`
          : `<li class="${t.status === COMPLETED ? "done" : ""}"><div class="t1">${esc(t.status)}</div><div class="t2">${t.completed_date ? esc(fmtDate(t.completed_date, true)) + (t.completed_time ? ` at ${esc(t.completed_time)}` : "") : ""}${t.minutes != null && t.status === COMPLETED ? ` · took ${fmtMinutes(t.minutes)}` : ""}</div></li>`}
      </ul>
      ${sameAsset.length ? `<div class="section-label">Earlier on ${esc(t.asset)}</div>${historyList(sameAsset)}` : ""}
      ${history.length ? `<div class="section-label">Earlier from ${esc(t.staff.split(" ")[0])}</div>${historyList(history)}` : ""}
    </div>
    <div class="drawer-foot">
      <button class="btn ghost danger" id="d-delete" title="Delete this ticket">Delete</button>
      <button class="btn" id="d-reply" title="Copy a short message for ${esc(t.staff)} about this ticket">${ICON.copy} Copy reply</button>
      <button class="btn${t.status === COMPLETED ? " primary" : ""}" id="d-email" title="Open an email to ${esc(t.staff)} in Outlook with this message, ready to check and send">${ICON.mail} Email ${esc((t.staff || "").split(/\s+/)[0] || "them")}</button>
      ${open ? `<button class="btn" id="d-edit2">${ICON.edit} Edit</button>
                <button class="btn success" id="d-complete">${ICON.check} Mark completed</button>`
             : `<button class="btn" id="d-edit2">${ICON.edit} Edit</button>
                <button class="btn" id="d-again" title="New ticket with the same issue and fix">${ICON.copy} Log again</button>`}
    </div>`;

  $("#d-close").onclick = closeDrawer;
  if ($("#d-tidy")) $("#d-tidy").onclick = () => openForm(t, "edit");
  $("#d-edit").onclick = $("#d-edit2").onclick = () => openForm(t, "edit");
  if ($("#d-complete")) $("#d-complete").onclick = () => openForm(t, "complete");
  if ($("#d-again")) $("#d-again").onclick = () => openForm(t, "again");
  $("#d-delete").onclick = (e) => deleteTicket(t.number, e.currentTarget);
  if ($("#d-person")) $("#d-person").onclick = () => { closeDrawer(); showPage("tickets"); S.view = "all"; S.q = t.staff; $("#f-search").value = t.staff; renderTickets(); };
  $$(".drawer-body .combo-item[data-n]").forEach((b) => b.onclick = () => openDrawer(Number(b.dataset.n)));
  $("#d-reply").onclick = () => copyText(replyText(t), "Reply copied — paste it into Teams or an email");
  $("#d-email").onclick = () => emailReply(t);
  $("#d-attach").onclick = async () => attachmentResult(t.number, await api().attach(t.number));
  if ($("#d-folder")) $("#d-folder").onclick = () => api().open_attachments_folder(t.number);
  $$(".file-open").forEach((b) => b.onclick = async () => {
    const res = await api().open_attachment(t.number, files[Number(b.dataset.i)].name);
    if (!res.ok) toast(res.error, { err: true });
  });
  $$(".file-remove").forEach((b) => b.onclick = async () => {
    // first click arms, second click removes (the file goes to data\attachments\_removed, not for ever)
    if (!b.classList.contains("armed")) { b.classList.add("armed"); b.title = "Click again to remove"; setTimeout(() => b.classList.remove("armed"), 4000); return; }
    const name = files[Number(b.dataset.i)].name;
    const res = await api().remove_attachment(t.number, name);
    if (!res.ok) { toast(res.error, { err: true }); return; }
    applyState(res); renderTickets(); openDrawer(t.number);
    toast(`${name} removed`);
  });
  d.classList.add("show");
  $("#scrim").classList.add("show");
}

let deleteTimer = null;
async function deleteTicket(n, btn) {
  // the first click arms the button; a second click within 4 seconds deletes
  if (!btn.classList.contains("armed")) {
    btn.classList.add("armed");
    btn.textContent = `Click again to delete ${ref(n)}`;
    clearTimeout(deleteTimer);
    deleteTimer = setTimeout(() => { btn.classList.remove("armed"); btn.textContent = "Delete"; }, 4000);
    return;
  }
  clearTimeout(deleteTimer);
  btn.disabled = true;
  let res;
  try { res = await api().delete(n); }
  catch (e) { res = { ok: false, error: String(e) }; }
  if (!res.ok) { btn.disabled = false; toast(res.error, { err: true }); return; }
  applyState(res);
  closeDrawer();
  S.selected = null;
  renderTickets();
  toast(`${ref(n)} deleted`);
}

function fmtSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1048576).toFixed(1)} MB`;
}

function attachmentResult(n, res) {
  if (res.cancelled) return;
  if (!res.ok) { toast(res.error, { err: true }); return; }
  applyState(res);
  renderTickets();
  if (drawerOpen() && S.selected === n) openDrawer(n);
  toast(res.added.length === 1 ? `${res.added[0]} attached to ${ref(n)}` : `${res.added.length} files attached to ${ref(n)}`);
}

async function pasteScreenshot(e) {
  // Ctrl+V with an open ticket and an image on the clipboard attaches it as a screenshot
  if (!drawerOpen() || formOpen() || !S.selected || S.drawerKind !== "ticket") return;
  const item = [...(e.clipboardData?.items || [])].find((i) => i.kind === "file" && i.type.startsWith("image/"));
  if (!item) return;
  e.preventDefault();
  const blob = item.getAsFile();
  const data = await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(blob); });
  const d = new Date(), p2 = (x) => String(x).padStart(2, "0");
  const ext = (blob.type.split("/")[1] || "png").replace("jpeg", "jpg");
  const name = `Screenshot ${isoOf(d)} ${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}.${ext}`;
  const n = S.selected;
  attachmentResult(n, await api().paste_attachment(n, name, data));
}

function replyText(t) {
  // a short note to send back to the person, worded for where the ticket is
  const first = (t.staff || "").split(/\s+/)[0] || "there";
  const issue = t.issue.trim().replace(/\s+/g, " ");
  const what = issue.length > 90 ? issue.slice(0, 87).trimEnd() + "…" : issue;
  const lines = [`Hi ${first},`, ""];
  if (t.status === COMPLETED) {
    lines.push(`Your IT ticket ${ref(t.number)} (${what}) has been resolved.`, "", `What was done: ${t.action.trim()}`, "",
               `If it happens again, just reply and quote ${ref(t.number)}.`);
  } else if (t.status === WAITING) {
    lines.push(`Your IT ticket ${ref(t.number)} (${what}) has been escalated to our external IT support provider${t.external_ref ? ` (reference ${t.external_ref})` : ""}.`,
               "", "I'll let you know as soon as they've sorted it.");
  } else if (t.status === NOT_REQUIRED) {
    lines.push(`I've closed IT ticket ${ref(t.number)} (${what}) as no longer needed.`, "", "If you still need help with it, just reply and I'll reopen it.");
  } else {
    lines.push(`I've logged your IT request as ticket ${ref(t.number)} (${what}).`, "", "I'll be in touch once it's sorted. Please quote the ticket number if you chase it up.");
  }
  lines.push("", "Thanks,", "IT Support");
  return lines.join("\n");
}

function staffEmail(name) {
  // the person's email from the asset register (People), if it's known
  try { return peopleIndex().get(personKey(name))?.email || ""; } catch (e) { return ""; }
}

async function emailReply(t) {
  // opens a new email in Outlook to the person, with the reply filled in; nothing is sent by the app
  const to = staffEmail(t.staff);
  const issue = t.issue.trim().replace(/\s+/g, " ");
  const what = issue.length > 60 ? issue.slice(0, 57).trimEnd() + "…" : issue;
  const subject = `${t.status === COMPLETED ? "Resolved: " : ""}${ref(t.number)} – ${what}`;
  let res;
  try { res = await api().email_reply(to, subject, replyText(t)); }
  catch (e) { res = { ok: false, error: String(e) }; }
  if (!res.ok) { toast(res.error, { err: true }); return; }
  toast(to ? `Email to ${t.staff} opened in Outlook — check it and press Send`
           : `No email on record for ${t.staff}: add their address in Outlook (or on their kit in People) before sending`, { err: !to });
}

async function copyText(text, done) {
  try { await navigator.clipboard.writeText(text); }
  catch (e) {
    const ta = Object.assign(document.createElement("textarea"), { value: text });
    ta.style.cssText = "position:fixed;opacity:0";
    document.body.appendChild(ta); ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    if (!ok) { toast("Couldn't copy to the clipboard", { err: true }); return; }
  }
  toast(done);
}

function closeDrawer() {
  $("#drawer").classList.remove("show");
  $("#scrim").classList.remove("show");
}
const drawerOpen = () => $("#drawer").classList.contains("show");

/* ---------------------------------------------------------------- combobox */

function combo(input, { items, render, allowNew = false, showOnFocus = false, limit = 8, onPick }) {
  const wrap = input.parentElement;
  let list = null, active = -1, shown = [];

  function close() { list?.remove(); list = null; active = -1; }
  function pick(value) { input.value = value; close(); onPick?.(value); }
  function open() {
    const q = input.value.trim().toLowerCase();
    const all = items();
    if (!q && !showOnFocus) { close(); return; }
    const hay = (x) => (x.search || x.value).toLowerCase();  // items can be found by more than their value
    const starts = all.filter((x) => hay(x).startsWith(q));
    const words = all.filter((x) => !starts.includes(x) && hay(x).split(/[\s·]+/).some((w) => w.startsWith(q)));
    const contains = all.filter((x) => !starts.includes(x) && !words.includes(x) && hay(x).includes(q));
    shown = (q ? [...starts, ...words, ...contains] : all).slice(0, limit);
    if (!shown.length || (shown.length === 1 && shown[0].value.toLowerCase() === q)) { close(); return; }
    if (!list) { list = document.createElement("div"); list.className = "combo-list"; wrap.appendChild(list); }
    active = q ? 0 : -1;
    paint(q);
  }
  function paint(q) {
    const hi = (s) => {
      if (!q) return esc(s);
      const i = s.toLowerCase().indexOf(q);
      return i < 0 ? esc(s) : esc(s.slice(0, i)) + `<mark>${esc(s.slice(i, i + q.length))}</mark>` + esc(s.slice(i + q.length));
    };
    list.innerHTML = shown.map((x, i) => `<div class="combo-item ${i === active ? "on" : ""}" data-i="${i}">${render(x, hi)}</div>`).join("");
    $$(".combo-item", list).forEach((el) => el.onmousedown = (e) => { e.preventDefault(); pick(shown[Number(el.dataset.i)].value); });
    list.querySelector(".on")?.scrollIntoView({ block: "nearest" });
  }
  input.addEventListener("input", open);
  input.addEventListener("focus", () => showOnFocus && open());
  input.addEventListener("blur", () => setTimeout(close, 100));
  input.addEventListener("keydown", (e) => {
    if (!list) { if (e.key === "ArrowDown") { open(); e.preventDefault(); } return; }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      active = (active + (e.key === "ArrowDown" ? 1 : -1) + shown.length) % shown.length;
      paint(input.value.trim().toLowerCase());
      e.preventDefault();
    } else if ((e.key === "Enter" || e.key === "Tab") && active >= 0) {
      pick(shown[active].value);
      if (e.key === "Enter") e.preventDefault();
    } else if (e.key === "Escape") {
      close();
      e.stopPropagation();
    }
  });
  return { close };
}

/* ---------------------------------------------------------------- new / edit form */

let form = null;

function nowParts() {
  const d = new Date();
  return { date: isoOf(d), time: `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}` };
}

function openForm(ticket = null, mode = "new", preset = {}) {
  // mode: new | again (new, copied from ticket) | edit | complete (edit, set to Completed)
  // preset: {staff, asset} for a new ticket started from a person or a device; {issue, category} from the fire log
  const isNew = mode === "new" || mode === "again";
  const now = nowParts();
  const t = isNew
    ? { number: 0, staff: preset.staff || "", issue: ticket?.issue || preset.issue || "", category: ticket?.category || preset.category || "", action: ticket?.action || "",
        asset: ticket?.asset || preset.asset || "", notes: "", external_ref: "", date_logged: now.date, time_logged: now.time, status: PENDING, completed_date: "", completed_time: "" }
    : { ...ticket };
  if (mode === "complete") {
    t.status = COMPLETED;
    t.completed_date = t.completed_date || now.date;
    t.completed_time = t.completed_time || now.time;
  }
  form = { t, isNew, mode, status: t.status, saving: false, warned: false };

  const title = { new: "New ticket", again: "New ticket", edit: `Edit ${ref(t.number)}`, complete: `Complete ${ref(t.number)}` }[mode];
  const m = $("#modal");
  m.innerHTML = `
    <div class="modal-head"><h2>${esc(title)}</h2>${!isNew ? badge(ticket.status) : ""}
      <button class="icon-btn" id="m-close" title="Close (Esc)">${ICON.x}</button></div>
    <div class="modal-body">
      <div class="grid">
        <div class="field"><label for="m-staff">Requester</label>
          <div class="combo"><input class="input" id="m-staff" autocomplete="off" spellcheck="false" placeholder="Start typing a name…" value="${esc(t.staff)}"></div></div>
        <div class="field"><label for="m-category">Category</label>
          <div class="combo"><input class="input" id="m-category" autocomplete="off" spellcheck="false" placeholder="Choose or type a category" value="${esc(t.category)}"></div></div>
        <div class="field full"><label for="m-issue">Issue</label>
          <textarea class="input" id="m-issue" rows="3" placeholder="What's the problem?">${esc(t.issue)}</textarea>
          <div id="m-suggest"></div></div>
        <div class="field full"><label for="m-action">Resolution <span class="opt">— what you did to fix it</span></label>
          <textarea class="input" id="m-action" rows="3" placeholder="${isNew ? "Leave empty if you'll fix it later" : "What did you do?"}">${esc(t.action)}</textarea></div>
      </div>
      <div class="divider"></div>
      <div class="grid-4">
        <div class="field"><label for="m-date">Date logged</label><input class="input" type="date" id="m-date" value="${esc(t.date_logged)}"></div>
        <div class="field"><label for="m-time">Time</label><input class="input" type="time" id="m-time" value="${esc(t.time_logged)}"></div>
        <div class="field" style="grid-column: span 2"><label for="m-ref">External ticket ref <span class="opt">(if escalated)</span></label><input class="input" id="m-ref" autocomplete="off" value="${esc(t.external_ref)}"></div>
        ${!isNew ? `<div class="field" style="grid-column: 1 / -1"><label>Status</label>
          <div class="status-pick" id="m-status">${STATUSES.map((s) => `<button type="button" data-v="${s}" class="${s === t.status ? "on" : ""}">${s}</button>`).join("")}</div></div>` : ""}
        <div class="field" id="m-done-date-f"><label for="m-cdate">Completed</label><input class="input" type="date" id="m-cdate" value="${esc(t.completed_date)}"></div>
        <div class="field" id="m-done-time-f"><label for="m-ctime">Time</label><input class="input" type="time" id="m-ctime" value="${esc(t.completed_time)}"></div>
        <div class="field" style="grid-column: span 2"><label for="m-asset">Device / asset <span class="opt">(optional)</span></label>
          <div class="combo"><input class="input" id="m-asset" autocomplete="off" spellcheck="false" placeholder="Pick from the register, or type e.g. Reception printer" value="${esc(t.asset)}"></div></div>
        <div class="field" style="grid-column: span 2"><label for="m-notes">Notes <span class="opt">(optional)</span></label><input class="input" id="m-notes" value="${esc(t.notes)}"></div>
      </div>
      ${isNew ? `<div class="field"><div class="help">Completed date and time can be left empty — they're filled in with the time you complete the ticket.</div></div>` : ""}
      <div id="m-error"></div>
    </div>
    <div class="modal-foot">
      <span class="hint">${isNew ? "Ctrl+Enter to complete" : "Ctrl+Enter to save"}</span>
      <button class="btn ghost" id="m-cancel">Cancel</button>
      ${isNew ? `<button class="btn" id="m-pending">Save as pending</button>
                 <button class="btn success" id="m-complete">${ICON.check} Complete ticket</button>`
              : `<button class="btn primary" id="m-save">Save changes</button>`}
    </div>`;

  const staffDir = staffDirectory();
  combo($("#m-staff"), {
    items: () => staffDir.map((s) => ({ value: s.name, count: s.count })),
    render: (x, hi) => `${avatar(x.value)}<span>${hi(x.value)}</span><span class="meta">${plural(x.count, "ticket")}</span>`,
  });
  combo($("#m-category"), {
    items: () => S.categories.map((c) => ({ value: c })),
    render: (x, hi) => `<span>${hi(x.value)}</span>`,
    showOnFocus: true,
    limit: Infinity,
  });
  combo($("#m-asset"), {
    // the requester's own devices first, then the rest of the register, then names typed on old tickets
    items: () => ticketAssetChoices($("#m-staff").value),
    render: (x, hi) => `${x.icon || ""}<span class="combo-text">${hi(x.value)}</span><span class="meta">${esc(x.meta || "")}</span>`,
    showOnFocus: true,
    limit: 60,
  });

  $("#m-close").onclick = $("#m-cancel").onclick = closeForm;
  if (isNew) {
    // with an external ticket reference typed in, "pending" means it's escalated
    const pendingStatus = () => ($("#m-ref").value.trim() ? WAITING : PENDING);
    const relabel = () => { $("#m-pending").textContent = pendingStatus() === WAITING ? "Save as waiting on support" : "Save as pending"; };
    $("#m-ref").addEventListener("input", relabel);
    relabel();
    $("#m-pending").onclick = () => submitForm(pendingStatus());
    $("#m-complete").onclick = () => submitForm(COMPLETED);
  } else {
    $("#m-save").onclick = () => submitForm(form.status);
    $$("#m-status button").forEach((b) => b.onclick = () => setFormStatus(b.dataset.v));
  }
  $("#m-issue").addEventListener("input", scheduleSimilar);
  setFormStatus(t.status, true);

  $("#modal-wrap").classList.add("show");
  const focusEl = mode === "complete" ? $("#m-action") : isNew ? $("#m-staff") : $("#m-issue");
  const firstEmpty = isNew && preset.staff ? $("#m-category") : focusEl;
  setTimeout(() => { firstEmpty.focus(); if (firstEmpty.tagName === "TEXTAREA") firstEmpty.setSelectionRange(firstEmpty.value.length, firstEmpty.value.length); }, 30);
  if (t.issue) loadSimilar();
  form.snapshot = formSnapshot();
  $(".modal-body").addEventListener("input", () => { if (form) form.warned = false; });
}

const FORM_FIELDS = ["m-staff", "m-category", "m-issue", "m-action", "m-date", "m-time", "m-ref", "m-cdate", "m-ctime", "m-asset", "m-notes"];
function formSnapshot() {
  if (form.snap) return form.snap();  // the asset forms bring their own
  return JSON.stringify([...FORM_FIELDS.map((id) => $("#" + id).value), form.status]);
}
function formDirty() { return !!form && !form.report && formSnapshot() !== form.snapshot; }

function leaveForm() {
  // Esc or a click outside: close, unless that would throw away typing (then ask once)
  if (!formDirty() || form.warned) { closeForm(); return; }
  form.warned = true;
  formError("You have unsaved changes. Press Esc again to discard them, or Cancel.");
}

function setFormStatus(status, initial = false) {
  form.status = status;
  $$("#m-status button").forEach((b) => b.classList.toggle("on", b.dataset.v === status));
  const showDone = form.isNew || status === COMPLETED;
  $("#m-done-date-f").classList.toggle("hidden", !showDone);
  $("#m-done-time-f").classList.toggle("hidden", !showDone);
  if (!initial && status === COMPLETED && !form.isNew) {
    const now = nowParts();
    if (!$("#m-cdate").value) $("#m-cdate").value = now.date;
    if (!$("#m-ctime").value) $("#m-ctime").value = now.time;
    if (!$("#m-action").value.trim()) $("#m-action").focus();
  }
}

let similarTimer = null;
function scheduleSimilar() { clearTimeout(similarTimer); similarTimer = setTimeout(loadSimilar, 300); }

async function loadSimilar() {
  if (!form) return;
  const text = $("#m-issue").value;
  const box = $("#m-suggest");
  if (text.trim().length < 4) { box.innerHTML = ""; return; }
  let found;
  try { found = await api().similar(text, form.t.number || 0); } catch (e) { return; }
  if (!form || $("#m-issue").value !== text) return;
  box.innerHTML = found.length ? `
    <div class="suggest">
      <div class="suggest-head">${ICON.spark} Similar past tickets — reuse a fix</div>
      ${found.map((s, i) => `<div class="suggestion">
        <div class="s-issue">${ref(s.number)} · ${esc(s.staff)} · ${esc(fmtDate(s.date_logged))} — ${esc(s.issue)}</div>
        <div class="s-fix">${esc(s.action)}</div>
        <button class="btn sm" data-i="${i}">Use fix</button></div>`).join("")}
    </div>` : "";
  $$("#m-suggest .btn").forEach((b) => b.onclick = () => {
    const s = found[Number(b.dataset.i)];
    $("#m-action").value = s.action;
    if (!$("#m-category").value.trim()) $("#m-category").value = s.category;
    b.innerHTML = `${ICON.check} Used`;
    $("#m-action").focus();
  });
}

function formError(msg) {
  $("#m-error").innerHTML = msg ? `<div class="form-error">${ICON.alert}<span>${esc(msg)}</span></div>` : "";
}

async function submitForm(status) {
  if (!form || form.saving) return;  // Ctrl+Enter pressed twice must not log the ticket twice
  const data = {
    number: form.t.number || 0,
    staff: $("#m-staff").value, category: $("#m-category").value, issue: $("#m-issue").value,
    action: $("#m-action").value, notes: $("#m-notes").value, external_ref: $("#m-ref").value, asset: $("#m-asset").value,
    date_logged: $("#m-date").value, time_logged: $("#m-time").value,
    completed_date: $("#m-cdate").value, completed_time: $("#m-ctime").value, status,
  };
  // quick checks here so the right box gets the focus; Python checks everything again
  const need = [["m-staff", data.staff, "Who is the ticket for? Enter the requester."], ["m-category", data.category, "Choose a category."],
                ["m-issue", data.issue, "Describe the issue."]];
  if (status === COMPLETED) need.push(["m-action", /[a-z0-9]/i.test(data.action) ? data.action : "", "Write the resolution before completing the ticket."]);
  for (const [id, v, msg] of need) {
    if (!String(v).trim()) { formError(msg); $("#" + id).focus(); return; }
  }
  form.saving = true;
  $$(".modal-foot .btn").forEach((b) => b.disabled = true);
  let res;
  try { res = await api().save(data); }
  catch (e) { res = { ok: false, error: String(e) }; }
  if (form) form.saving = false;
  $$(".modal-foot .btn").forEach((b) => b.disabled = false);
  if (!res.ok) { formError(res.error); return; }
  const wasNew = form.isNew;
  applyState(res);
  closeForm();
  if (S.page === "tickets") {
    renderTickets();
    if (!$(`#rows tr[data-n="${res.saved}"]`)) clearFilters();
    S.selected = res.saved;
    markSelected();
    $(`#rows tr[data-n="${res.saved}"]`)?.scrollIntoView({ block: "nearest" });
  } else renderCurrent();
  if (drawerOpen()) { if (S.drawerKind === "ticket") openDrawer(res.saved); else reopenDrawer(); }
  const saved = byNumber(res.saved);
  toast(`${ref(res.saved)} ${wasNew ? "logged" : "updated"}${saved.status === COMPLETED ? " and completed" : saved.status === WAITING && wasNew ? " as waiting on support" : saved.status === PENDING && wasNew ? " as pending" : ""}`,
        { action: saved.status === COMPLETED && saved.staff
            ? { label: `Email ${saved.staff.split(/\s+/)[0]}`, fn: () => emailReply(saved) }
            : { label: "View", fn: () => { showPage("tickets"); openDrawer(res.saved); } } });
}

function closeForm() {
  form = null;
  $("#modal").classList.remove("wide", "asset-form");
  clearTimeout(similarTimer);
  $("#modal-wrap").classList.remove("show");
}
const formOpen = () => $("#modal-wrap").classList.contains("show");

/* ---------------------------------------------------------------- insights */

function buildInsightsPage() {
  $("#page-insights").innerHTML = `
    <div class="page-head">
      <div><div class="eyebrow">Your IT support at a glance</div><h1>Insights</h1><div class="sub" id="ins-sub"></div></div>
      <div class="actions"><div class="tabs" id="ins-range">
        <button class="tab" data-r="12m">Last 12 months</button><button class="tab" data-r="year">This year</button><button class="tab" data-r="all">All time</button>
      </div><button class="btn" id="ins-report">${ICON.report} Report</button></div>
    </div>
    <div class="kpis" id="ins-kpis"></div>
    <div class="charts" id="ins-charts"></div>`;
  $$("#ins-range .tab").forEach((b) => b.onclick = () => { S.insightsRange = b.dataset.r; renderInsights(); });
  $("#ins-report").onclick = openReport;
}

function renderInsights() {
  const t0 = today();
  const from = S.insightsRange === "12m" ? new Date(t0.getFullYear(), t0.getMonth() - 11, 1)
             : S.insightsRange === "year" ? new Date(t0.getFullYear(), 0, 1) : null;
  const list = S.tickets.filter((t) => !from || (t.date_logged && toDate(t.date_logged) >= from));
  $$("#ins-range .tab").forEach((b) => b.classList.toggle("on", b.dataset.r === S.insightsRange));
  const first = S.tickets.map((t) => t.date_logged).filter(Boolean).sort()[0];
  $("#ins-sub").textContent = `${plural(list.length, "ticket")}${from ? ` since ${fmtDate(isoOf(from), true)}` : first ? ` since ${fmtDate(first, true)}` : ""}`;

  const done = list.filter((t) => t.status === COMPLETED);
  const sameDay = done.length ? Math.round(100 * done.filter((t) => t.completed_date === t.date_logged).length / done.length) : null;
  const people = new Set(list.map((t) => t.staff).filter(Boolean)).size;
  const months = monthSeries(from);
  const busiest = months.reduce((a, m) => (m.n > (a?.n ?? -1) ? m : a), null);
  $("#ins-kpis").innerHTML = `
    <div class="kpi"><div class="kpi-label">Tickets</div><div class="kpi-value">${list.length}</div>
      <div class="kpi-foot">${months.length ? `avg ${(list.length / months.length).toFixed(1)} a month` : ""}</div></div>
    <div class="kpi"><div class="kpi-label">Typical time to fix</div><div class="kpi-value">${fmtMinutes(median(done.map((t) => t.minutes)))}</div>
      <div class="kpi-foot">working hours, median of ${plural(done.filter((t) => t.minutes != null).length, "timed fix")}</div></div>
    <div class="kpi"><div class="kpi-label">Fixed the same day</div><div class="kpi-value">${sameDay === null ? "—" : sameDay + "%"}</div>
      <div class="kpi-foot">of ${plural(done.length, "completed ticket")}</div></div>
    <div class="kpi"><div class="kpi-label">People helped</div><div class="kpi-value">${people}</div>
      <div class="kpi-foot">${busiest && busiest.n ? `busiest month: ${MONTHS[busiest.d.getMonth()]} ${busiest.d.getFullYear()} (${busiest.n})` : ""}</div></div>`;

  const count = (fn) => {
    const m = new Map();
    for (const t of list) { const k = fn(t); if (k) m.set(k, (m.get(k) || 0) + 1); }
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  };
  const weekday = [1, 2, 3, 4, 5, 6, 0].map((d) => [["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"][(d + 6) % 7],
    list.filter((t) => t.date_logged && toDate(t.date_logged).getDay() === d).length]).filter(([, n], i) => i < 5 || n > 0);
  const hours = [];
  for (let h = 8; h <= 17; h++) hours.push([`${String(h).padStart(2, "0")}:00`, list.filter((t) => t.time_logged && Number(t.time_logged.slice(0, 2)) === h).length]);

  $("#ins-charts").innerHTML = `
    <div class="card chart-card wide"><h3>Tickets per month</h3><div class="chart-sub">Tickets logged each month${from ? "" : ", all time"}</div>
      <div class="col-chart">${columnChart(months)}</div></div>
    <div class="card chart-card"><h3>By category</h3><div class="chart-sub">What the work is</div>${barList(count((t) => t.category || "No category").slice(0, 10))}</div>
    <div class="card chart-card"><h3>Who asks most</h3><div class="chart-sub">Top requesters</div>${barList(count((t) => t.staff).slice(0, 10))}</div>
    <div class="card chart-card"><h3>Busiest days</h3><div class="chart-sub">Day of the week the ticket was logged</div>${barList(weekday)}</div>
    <div class="card chart-card"><h3>Time of day</h3><div class="chart-sub">Hour the ticket was logged</div>${barList(hours)}</div>
    <div class="card chart-card"><h3>Devices with most tickets</h3><div class="chart-sub">Repeat faults show up here — fill in Device / asset on tickets</div>${barList(count((t) => t.asset).slice(0, 10))}</div>
    <div class="card chart-card"><h3>Escalated to support</h3><div class="chart-sub">Escalated tickets by category</div>${barList(count((t) => (t.external_ref || t.escalated_date || t.status === WAITING) && (t.category || "No category")).slice(0, 10))}</div>`;
}

function monthSeries(from) {
  const t0 = today();
  let start = from;
  if (!start) {
    const first = S.tickets.map((t) => t.date_logged).filter(Boolean).sort()[0];
    start = first ? toDate(first) : t0;
  }
  const out = [];
  for (let d = new Date(start.getFullYear(), start.getMonth(), 1); d <= t0; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) {
    const y = d.getFullYear(), m = d.getMonth();
    out.push({ d, n: S.tickets.filter((t) => { const x = toDate(t.date_logged); return x && x.getFullYear() === y && x.getMonth() === m; }).length });
  }
  return out;
}

function columnChart(series) {
  // plain HTML columns (not a stretched SVG), so the numbers and month names keep their shape
  if (!series.length) return "";
  const max = Math.max(1, ...series.map((s) => s.n));
  const t0 = today();
  return `<div class="cols">${series.map((s, i) => {
    const cur = s.d.getFullYear() === t0.getFullYear() && s.d.getMonth() === t0.getMonth();
    const label = `${MONTHS[s.d.getMonth()]}${series.length > 12 || s.d.getMonth() === 0 || i === 0 ? ` ${String(s.d.getFullYear()).slice(2)}` : ""}`;
    return `<div class="col" title="${MONTHS[s.d.getMonth()]} ${s.d.getFullYear()}: ${plural(s.n, "ticket")}">
      <div class="plot"><span class="v">${s.n || ""}</span>${s.n ? `<span class="b ${cur ? "cur" : ""}" style="height:${(100 * s.n / max).toFixed(1)}%"></span>` : ""}</div>
      <span class="m">${label}</span></div>`;
  }).join("")}</div>`;
}

function barList(rows) {
  if (!rows.length || rows.every(([, n]) => !n)) return `<div class="prose placeholder">Nothing in this period.</div>`;
  const max = Math.max(1, ...rows.map(([, n]) => n));
  return `<div class="bars">${rows.map(([label, n]) => `
    <div class="bar-row" title="${esc(label)}: ${n}"><span class="lbl">${esc(label)}</span>
      <span class="track"><span class="fill" style="width:${(100 * n / max).toFixed(1)}%"></span></span>
      <span class="val">${n}</span></div>`).join("")}</div>`;
}

/* ---------------------------------------------------------------- report */
/* A month's, quarter's or year's summary for management. The page below is built here, shown as a
   preview, and saved as a PDF by Python (Edge prints it, hidden). */

let reportLogo = "";
async function loadReportLogo() {
  // the dark logo, for white paper, inlined so the saved page needs nothing else
  if (reportLogo) return reportLogo;
  try {
    const blob = await (await fetch("logo-dark.png")).blob();
    reportLogo = await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(blob); });
  } catch (e) { reportLogo = ""; }
  return reportLogo;
}

const FULL_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

function reportPeriods() {
  const t0 = today(), y = t0.getFullYear(), m = t0.getMonth();
  const end = (d) => (d > t0 ? t0 : d);
  const p = (group, key, label, from, to, prevFrom, prevTo, prevLabel) =>
    ({ group, key, label, from: isoOf(from), to: isoOf(end(to)), soFar: to > t0, prevFrom: isoOf(prevFrom), prevTo: isoOf(prevTo), prevLabel });
  const out = [];
  for (let i = 0; i < 13; i++) {
    const a = new Date(y, m - i, 1), b = new Date(y, m - i + 1, 0);
    out.push(p("Months", `m${i}`, `${FULL_MONTHS[a.getMonth()]} ${a.getFullYear()}`, a, b,
      new Date(y, m - i - 1, 1), new Date(y, m - i, 0), FULL_MONTHS[new Date(y, m - i - 1, 1).getMonth()]));
  }
  const q0 = Math.floor(m / 3);
  for (let i = 0; i < 6; i++) {
    const a = new Date(y, (q0 - i) * 3, 1), b = new Date(y, (q0 - i) * 3 + 3, 0);
    out.push(p("Quarters", `q${i}`, `${MONTHS[a.getMonth()]}–${MONTHS[b.getMonth()]} ${b.getFullYear()}`, a, b,
      new Date(y, (q0 - i - 1) * 3, 1), new Date(y, (q0 - i) * 3, 0), "the quarter before"));
  }
  const fy = m >= 3 ? y : y - 1;  // financial year April to March
  for (let i = 0; i < 2; i++) {
    const a = new Date(fy - i, 3, 1), b = new Date(fy - i + 1, 2, 31);
    out.push(p("Years", `f${i}`, `Financial year ${fy - i}/${String(fy - i + 1).slice(2)}`, a, b,
      new Date(fy - i - 1, 3, 1), new Date(fy - i, 2, 31), "the year before"));
  }
  for (let i = 0; i < 2; i++) {
    out.push(p("Years", `y${i}`, `${y - i}`, new Date(y - i, 0, 1), new Date(y - i, 11, 31),
      new Date(y - i - 1, 0, 1), new Date(y - i - 1, 11, 31), String(y - i - 1)));
  }
  return out;
}

function reportHtml(period, logo) {
  const { from, to } = period;
  const inP = (iso) => !!iso && iso >= from && iso <= to;
  const logged = S.tickets.filter((t) => inP(t.date_logged));
  const before = S.tickets.filter((t) => t.date_logged && t.date_logged >= period.prevFrom && t.date_logged <= period.prevTo).length;
  const completed = S.tickets.filter((t) => t.status === COMPLETED && inP(t.completed_date));
  const sameDay = completed.length ? Math.round(100 * completed.filter((t) => t.completed_date === t.date_logged).length / completed.length) : null;
  const timed = completed.filter((t) => t.minutes != null);
  const fix = median(timed.map((t) => t.minutes));
  const escalated = S.tickets.filter((t) => inP(t.escalated_date) || (!t.escalated_date && t.external_ref && inP(t.date_logged)));
  const closedBy = (t, iso) => (t.status === COMPLETED || t.status === NOT_REQUIRED) && (!t.completed_date || t.completed_date <= iso);
  const openAtEnd = S.tickets.filter((t) => t.date_logged && t.date_logged <= to && !closedBy(t, to));
  const byNum = (a, b) => a.number - b.number;

  const tally = (list, fn) => {
    const m = new Map();
    for (const t of list) { const k = fn(t); if (k) m.set(k, (m.get(k) || 0) + 1); }
    return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  };
  const cats = tally(logged, (t) => t.category || "No category");
  const people = tally(logged, (t) => t.staff);
  const devices = tally(logged, (t) => t.asset).filter(([, n]) => n > 1);

  const months = [];
  for (let d = toDate(from); isoOf(d) <= to; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) {
    const key = isoOf(d).slice(0, 7);
    months.push([`${MONTHS[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`, logged.filter((t) => t.date_logged.startsWith(key)).length]);
  }

  const bars = (rows, total) => {
    const max = Math.max(1, ...rows.map(([, n]) => n));
    return `<table class="bars">${rows.map(([label, n]) => `<tr><td class="lbl">${esc(label)}</td>
      <td class="track"><span style="width:${(100 * n / max).toFixed(1)}%"></span></td><td class="num">${n}</td>
      ${total ? `<td class="pct">${Math.round(100 * n / total)}%</td>` : ""}</tr>`).join("")}</table>`;
  };
  const statusCell = (t) => `<span class="st ${t.status === COMPLETED ? "done" : isOpen(t) ? "open" : ""}">${esc(t.status)}</span>`;
  const day = (iso) => (iso ? esc(fmtDate(iso, true)) : "—");
  const diff = logged.length - before;
  const vs = before || logged.length ? (diff === 0 ? `same as ${period.prevLabel}` : `${diff > 0 ? "up" : "down"} ${Math.abs(diff)} on ${period.prevLabel} (${before})`) : "";

  const summary = [
    `${plural(logged.length, "ticket")} ${logged.length === 1 ? "was" : "were"} logged${period.soFar ? " so far" : ""}${vs ? `, ${vs}` : ""}.`,
    completed.length ? `${plural(completed.length, "ticket")} ${completed.length === 1 ? "was" : "were"} completed${sameDay !== null ? `, ${sameDay}% of them on the day they were logged` : ""}.` : "",
    cats.length ? `The biggest category was ${esc(cats[0][0])} (${cats[0][1]}).` : "",
    escalated.length ? `${plural(escalated.length, "ticket")} escalated to external IT support.` : "No tickets needed external escalation.",
    openAtEnd.length ? `${plural(openAtEnd.length, "ticket")} ${openAtEnd.length === 1 ? "was" : "were"} still open at ${period.soFar ? "the time of this report" : "the end of the period"}.` : "Nothing was left open.",
  ].filter(Boolean).join(" ");

  const css = `
    @page { size: A4; margin: 14mm 14mm 16mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body { font: 10pt/1.45 "Segoe UI", system-ui, sans-serif; color: #1d1d1f; margin: 0; background: #fff; }
    .sheet { max-width: 182mm; margin: 0 auto; padding: 8mm 0; }
    header { display: flex; align-items: center; gap: 16px; border-bottom: 2px solid #e8823f; padding-bottom: 12px; margin-bottom: 18px; }
    header img { height: 44px; }
    header .t { flex: 1; text-align: right; }
    h1 { font-size: 20pt; margin: 0; letter-spacing: -.01em; }
    .period { color: #555; font-size: 10.5pt; }
    h2 { font-size: 12.5pt; margin: 22px 0 8px; break-after: avoid; }
    .kpis { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
    .kpi { border: 1px solid #e3e3e6; border-radius: 8px; padding: 9px 12px; }
    .kpi .l { color: #666; font-size: 8.5pt; text-transform: uppercase; letter-spacing: .04em; }
    .kpi .v { font-size: 19pt; font-weight: 700; line-height: 1.2; }
    .kpi .f { color: #666; font-size: 8.5pt; }
    .summary { background: #fdf3ec; border-radius: 8px; padding: 10px 14px; margin: 14px 0 0; }
    .two { display: grid; grid-template-columns: 1fr 1fr; gap: 22px; }
    table { width: 100%; border-collapse: collapse; }
    table.bars td { padding: 3px 0; vertical-align: middle; }
    table.bars .lbl { width: 46%; padding-right: 8px; }
    table.bars .track span { display: block; height: 9px; border-radius: 3px; background: #e8823f; min-width: 2px; }
    table.bars .num { width: 30px; text-align: right; font-weight: 600; }
    table.bars .pct { width: 36px; text-align: right; color: #777; }
    .cols { display: flex; align-items: flex-end; gap: 6px; height: 110px; border-bottom: 1px solid #ccc; }
    .cols div { flex: 1; text-align: center; font-size: 8pt; display: flex; flex-direction: column; justify-content: flex-end; height: 100%; }
    .cols i { display: block; background: #e8823f; border-radius: 3px 3px 0 0; margin: 2px 4px 0; }
    .colm { display: flex; gap: 6px; font-size: 8pt; color: #666; } .colm span { flex: 1; text-align: center; }
    table.list { font-size: 8.8pt; }
    table.list th { text-align: left; color: #666; font-weight: 600; border-bottom: 1px solid #ccc; padding: 4px 6px 4px 0; }
    table.list td { border-bottom: 1px solid #eee; padding: 4px 6px 4px 0; vertical-align: top; }
    table.list tr { break-inside: avoid; }
    table.list .ref { white-space: nowrap; font-weight: 600; }
    table.list .nw { white-space: nowrap; }
    .st { white-space: nowrap; } .st.done { color: #1b7a35; } .st.open { color: #b25000; }
    .none { color: #777; }
    footer { margin-top: 26px; color: #888; font-size: 8pt; border-top: 1px solid #e3e3e6; padding-top: 6px; }`;

  const listTable = (rows, cols) => rows.length ? `<table class="list"><thead><tr>${cols.map(([h]) => `<th>${h}</th>`).join("")}</tr></thead>
    <tbody>${rows.map((t) => `<tr>${cols.map(([, f]) => `<td>${f(t)}</td>`).join("")}</tr>`).join("")}</tbody></table>` : `<p class="none">None.</p>`;
  const cRef = ["Ticket", (t) => `<span class="ref">${ref(t.number)}</span>`];
  const cLogged = ["Logged", (t) => `<span class="nw">${day(t.date_logged)}</span>`];
  const cWho = ["Requester", (t) => esc(t.staff)];
  const cIssue = ["Issue", (t) => esc(t.issue)];

  const monthsMax = Math.max(1, ...months.map(([, n]) => n));
  const range = `${fmtDate(from, true)} – ${fmtDate(to, true)}`;
  return `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><title>IT Support Report – ${esc(period.label)}</title><style>${css}</style></head>
<body><div class="sheet">
  <header>${logo ? `<img src="${logo}" alt="OpsDeck">` : "<b>OpsDeck</b>"}
    <div class="t"><h1>IT Support Report</h1><div class="period">${esc(period.label)}${period.soFar ? " (so far)" : ""} · ${esc(range)}</div></div></header>

  <div class="kpis">
    <div class="kpi"><div class="l">Tickets logged</div><div class="v">${logged.length}</div><div class="f">${esc(vs) || "&nbsp;"}</div></div>
    <div class="kpi"><div class="l">Tickets completed</div><div class="v">${completed.length}</div><div class="f">completed in the period</div></div>
    <div class="kpi"><div class="l">Fixed the same day</div><div class="v">${sameDay === null ? "—" : sameDay + "%"}</div><div class="f">of completed tickets</div></div>
    <div class="kpi"><div class="l">Typical time to fix</div><div class="v">${fmtMinutes(fix)}</div><div class="f">median, working hours (${S.work.start}–${S.work.end})</div></div>
    <div class="kpi"><div class="l">Escalated to support</div><div class="v">${escalated.length}</div><div class="f">passed to external IT support</div></div>
    <div class="kpi"><div class="l">Open at ${period.soFar ? "report date" : "period end"}</div><div class="v">${openAtEnd.length}</div><div class="f">not yet resolved</div></div>
  </div>
  <p class="summary">${summary}</p>

  ${months.length > 1 ? `<h2>Tickets logged each month</h2>
    <div class="cols">${months.map(([, n]) => `<div>${n || ""}<i style="height:${(85 * n / monthsMax).toFixed(1)}%"></i></div>`).join("")}</div>
    <div class="colm">${months.map(([l]) => `<span>${esc(l)}</span>`).join("")}</div>` : ""}

  <div class="two">
    <div><h2>By category</h2>${cats.length ? bars(cats, logged.length) : `<p class="none">No tickets.</p>`}</div>
    <div><h2>Who asked most</h2>${people.length ? bars(people.slice(0, 10)) : `<p class="none">No tickets.</p>`}</div>
  </div>

  ${devices.length ? `<h2>Devices with more than one ticket</h2>${bars(devices.slice(0, 10))}` : ""}

  <h2>Escalated to external support</h2>
  ${listTable(escalated.sort(byNum), [cRef, cLogged, cWho, cIssue, ["External ref", (t) => esc(t.external_ref || "—")], ["Status now", statusCell]])}

  <h2>Open at ${period.soFar ? "the time of this report" : `the end of the period (${esc(fmtDate(to, true))})`}</h2>
  ${listTable(openAtEnd.sort(byNum), [cRef, cLogged, cWho, cIssue, ["Status now", (t) => isOpen(t) ? statusCell(t) : `<span class="st done">Done ${day(t.completed_date)}</span>`]])}

  <h2>All tickets logged (${logged.length})</h2>
  ${listTable([...logged].sort(byNum), [cRef, cLogged, cWho, ["Category", (t) => esc(t.category || "—")], cIssue, ["Status", statusCell]])}

  <footer>Produced ${esc(fmtDate(isoOf(today()), true))} from OpsDeck. Time to fix counts working hours only.</footer>
</div></body></html>`;
}

async function openReport(kind = "support") {
  closeDrawer();
  const periods = reportPeriods();
  // early in a month, last month is the one wanted; later on, this one
  const def = kind === "fire" ? "f0" : today().getDate() <= 20 ? "m1" : "m0";
  form = { report: true };
  const m = $("#modal");
  m.classList.add("wide");
  const groups = [...new Set(periods.map((p) => p.group))];
  m.innerHTML = `
    <div class="modal-head"><h2>Report</h2>
      <div class="tabs" id="r-kind"><button class="tab" data-k="support">IT support</button><button class="tab" data-k="assets">Asset register</button><button class="tab" data-k="fire">Fire alarm log book</button></div>
      <select class="select" id="r-period">${groups.map((g) => `<optgroup label="${g}">${periods.filter((p) => p.group === g)
        .map((p) => `<option value="${p.key}" ${p.key === def ? "selected" : ""}>${esc(p.label)}${p.soFar ? " (so far)" : ""}</option>`).join("")}</optgroup>`).join("")}</select>
      <button class="icon-btn" id="m-close" title="Close (Esc)">${ICON.x}</button></div>
    <div class="modal-body"><iframe class="report-preview" id="r-frame" title="Report preview"></iframe></div>
    <div class="modal-foot">
      <span class="hint" id="r-hint"></span>
      <button class="btn ghost" id="m-cancel">Close</button>
      <button class="btn primary" id="r-save">${ICON.report} Save as PDF</button>
    </div>`;
  const logo = await loadReportLogo();
  const current = () => periods.find((p) => p.key === $("#r-period").value);
  const html = () => (kind === "assets" ? assetReportHtml(logo) : kind === "fire" ? fireReportHtml(current(), logo) : reportHtml(current(), logo));
  const fileName = () => (kind === "assets" ? `IT Asset Register ${isoOf(today())}.pdf`
    : `${kind === "fire" ? "Fire Alarm Log Book" : "IT Support Report"} ${current().label.replace(/[\/–]/g, "-")}.pdf`);
  const paint = () => {
    $$("#r-kind .tab").forEach((b) => b.classList.toggle("on", b.dataset.k === kind));
    $("#r-period").classList.toggle("hidden", kind === "assets");
    $("#r-hint").textContent = kind === "assets" ? "Every current asset, who has it and where, with what needs attention. Saved as a PDF."
      : kind === "fire" ? "Every week's test (and any week missed), activations, servicing and drills: the record for an inspection. Saved as a PDF."
      : "A one-page summary with the full ticket list after it. Saved as a PDF.";
    $("#r-frame").srcdoc = html();
  };
  $$("#r-kind .tab").forEach((b) => b.onclick = () => { kind = b.dataset.k; paint(); });
  $("#r-period").onchange = paint;
  $("#m-close").onclick = $("#m-cancel").onclick = closeForm;
  $("#r-save").onclick = async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    btn.textContent = "Saving…";
    let res;
    try { res = await api().save_report(html(), fileName()); }
    catch (err) { res = { ok: false, error: String(err) }; }
    btn.disabled = false;
    btn.innerHTML = `${ICON.report} Save as PDF`;
    if (res.cancelled) return;
    if (!res.ok) { toast(res.error, { err: true }); return; }
    toast(res.html ? "Saved as a web page (PDF wasn't possible): open it and print to PDF" : "Report saved as PDF",
          { action: { label: "Open", fn: () => api().open_path(res.path) } });
  };
  paint();
  $("#modal-wrap").classList.add("show");
}

/* ---------------------------------------------------------------- shell */

async function exportTickets(numbers) {
  // numbers: null for the whole log, or the tickets the filters are showing
  const res = await api().export(numbers, null, "tickets");
  if (res.cancelled) return;
  if (!res.ok) { toast(res.error, { err: true }); return; }
  toast(`Exported ${plural(res.count, "ticket")} to Excel`, { action: { label: "Open", fn: () => api().open_path(res.path) } });
}

function showPage(page) {
  if (S.page !== page) closeDrawer();
  S.page = page;
  $$(".main .page").forEach((p) => p.classList.toggle("hidden", p.id !== `page-${page}`));
  renderCurrent();
}

function renderCurrent() {
  // the tickets page always (it keeps the sidebar counts), plus whichever page is showing
  renderTickets();
  if (S.page === "insights") renderInsights();
  if (S.page === "assets") renderAssets();
  if (S.page === "people") renderPeople();
  if (S.page === "fire") renderFire();
  if (S.page === "contacts") renderContacts();
}

function updateNav() {
  $$(".nav-item[data-page]").forEach((b) => {
    const p = b.dataset.page, v = b.dataset.view;
    let on = S.page === p;
    if (on && p === "tickets") on = v ? S.view === "open" : S.view !== "open";
    if (on && p === "assets") on = v ? S.aView === "attention" : S.aView !== "attention";
    b.classList.toggle("active", on);
  });
  updateAssetNav();
  updateFireNav();
  updateContactsNav();
}

function reopenDrawer() {
  // after a save or a refresh: show the same ticket, asset or person again, or close if it's gone
  if (!drawerOpen()) return;
  if (S.drawerKind === "ticket") { if (byNumber(S.selected)) openDrawer(S.selected); else closeDrawer(); }
  else if (S.drawerKind === "asset") { if (assetById(S.selAsset)) openAssetDrawer(S.selAsset); else closeDrawer(); }
  else if (S.drawerKind === "person") openPersonDrawer(S.selPerson);
  else if (S.drawerKind === "fire") { if (fireById(S.selFire)) openFireDrawer(S.selFire); else closeDrawer(); }
}

// arrow keys and Enter move through whichever list is showing
const LISTS = {
  tickets: { rows: "#rows tr[data-n]", key: (r) => Number(r.dataset.n), get: () => S.selected, kind: "ticket",
             set: (k) => { S.selected = k; markSelected(); }, open: (k) => openDrawer(k) },
  assets: { rows: "#a-rows tr[data-id]", key: (r) => r.dataset.id, get: () => S.selAsset, kind: "asset",
            set: (k) => { S.selAsset = k; markAssetSelected(); }, open: (k) => openAssetDrawer(k) },
  people: { rows: "#p-rows tr[data-p]", key: (r) => r.dataset.p, get: () => S.selPerson, kind: "person",
            set: (k) => { S.selPerson = k; markPersonSelected(); }, open: (k) => openPersonDrawer(k) },
  fire: { rows: "#fl-rows tr[data-f]", key: (r) => r.dataset.f, get: () => S.selFire, kind: "fire",
          set: (k) => { S.selFire = k; markFireSelected(); }, open: (k) => openFireDrawer(k) },
};
function listMove(step) {
  const L = LISTS[S.page];
  const rows = $$(L.rows);
  if (!rows.length) return;
  let i = rows.findIndex((r) => L.key(r) === L.get());
  i = i < 0 ? 0 : Math.max(0, Math.min(rows.length - 1, i + step));
  const k = L.key(rows[i]);
  rows[i].scrollIntoView({ block: "nearest" });
  if (drawerOpen() && S.drawerKind === L.kind) L.open(k); else L.set(k);
}

function toast(msg, { err = false, action = null } = {}) {
  const el = document.createElement("div");
  el.className = `toast ${err ? "err" : ""}`;
  el.innerHTML = `${err ? ICON.alert : ICON.ok}<span>${esc(msg)}</span>${action ? `<button class="link">${esc(action.label)}</button>` : ""}`;
  if (action) $(".link", el).onclick = () => { action.fn(); el.remove(); };
  $("#toasts").appendChild(el);
  setTimeout(() => el.remove(), 5000);
}

async function toggleFullscreen() {
  let res;
  try { res = await api().toggle_fullscreen(); }
  catch (e) { res = { ok: false, error: String(e) }; }
  if (!res.ok) { toast(res.error, { err: true }); return; }
  $("#full-label").textContent = res.on ? "Exit full screen" : "Full screen";
  if (res.on) toast("Full screen on: press F11 (or Tools > Exit full screen) to come out");
}

const THEMES = ["system", "light", "dark"];
function applyTheme(choice) {
  const dark = choice === "dark" || (choice === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  const root = document.documentElement;
  root.classList.add("no-anim");  // switch colours instantly, not via each element's transition
  root.dataset.theme = dark ? "dark" : "light";
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove("no-anim")));
  $("#theme-label").textContent = `Theme: ${choice[0].toUpperCase()}${choice.slice(1)}`;
}
function currentTheme() { try { return localStorage.getItem("theme") || "system"; } catch (e) { return "system"; } }

function wireShell() {
  $$(".nav-item[data-page]").forEach((b) => b.onclick = () => {
    if (b.dataset.page === "tickets") S.view = b.dataset.view === "open" ? "open" : "all";
    if (b.dataset.page === "assets") S.aView = b.dataset.view === "attention" ? "attention" : "current";
    showPage(b.dataset.page);
  });
  $("#nav-export").onclick = exportAll;
  $("#nav-report").onclick = () => openReport(S.page === "assets" ? "assets" : S.page === "fire" ? "fire" : "support");
  // links to a device or a person anywhere in the side sheet
  $("#drawer").addEventListener("click", (e) => {
    const a = e.target.closest("[data-open-asset]"), p = e.target.closest("[data-open-person]");
    if (a) { e.preventDefault(); openAssetDrawer(a.dataset.openAsset); }
    else if (p) { e.preventDefault(); openPersonDrawer(p.dataset.openPerson); }
  });
  document.addEventListener("paste", pasteScreenshot);
  // pick up tickets logged on the other PC (OneDrive syncs the file) when the window comes back to the front
  window.addEventListener("focus", refreshFromDisk);
  setInterval(() => { if (document.visibilityState === "visible") refreshFromDisk(); }, 120000);
  $("#nav-folder").onclick = () => api().open_data_folder();
  $("#nav-theme").onclick = () => {
    const next = THEMES[(THEMES.indexOf(currentTheme()) + 1) % THEMES.length];
    try { localStorage.setItem("theme", next); } catch (e) {}
    applyTheme(next);
    api().set_theme(next);
  };
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => applyTheme(currentTheme()));
  $("#scrim").onclick = closeDrawer;
  $("#modal-wrap").onmousedown = (e) => { if (e.target.id === "modal-wrap") leaveForm(); };

  $("#nav-full").onclick = toggleFullscreen;
  document.addEventListener("keydown", (e) => {
    if (e.key === "F11") { toggleFullscreen(); e.preventDefault(); return; }
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName);
    if (formOpen()) {
      if (form?.report) { if (e.key === "Escape") { closeForm(); e.preventDefault(); } return; }
      if (e.key === "Escape") { leaveForm(); e.preventDefault(); }
      else if (e.key === "Enter" && e.ctrlKey) { if (form?.submit) form.submit(); else submitForm(form.isNew ? COMPLETED : form.status); e.preventDefault(); }
      return;
    }
    if (e.key === "Escape") {
      if (drawerOpen()) closeDrawer();
      else if (S.page === "tickets" && S.q) clearSearch();
      else if (S.page === "fire" && S.fQ) clearFireSearch();
      else if (S.page === "contacts" && S.cQ) clearContactSearch();
      else clearAssetSearches();
      return;
    }
    if (typing) return;
    if (e.key === "n" || e.key === "N") { if (S.page === "assets") openAssetForm(); else if (S.page === "fire") openFireForm(); else if (S.page === "contacts") openContactForm(); else openForm(); e.preventDefault(); }
    else if (e.key === "/" || (e.key === "f" && e.ctrlKey)) {
      if (S.page === "insights") showPage("tickets");
      $({ assets: "#a-search", people: "#p-search", fire: "#f-fsearch", contacts: "#c-search" }[S.page] || "#f-search").focus();
      e.preventDefault();
    } else if ((e.key === "e" || e.key === "E") && drawerOpen()) {
      if (S.drawerKind === "ticket" && S.selected) openForm(byNumber(S.selected), "edit");
      else if (S.drawerKind === "asset" && S.selAsset) openAssetForm(assetById(S.selAsset));
      else if (S.drawerKind === "fire" && fireById(S.selFire)) openFireForm(fireById(S.selFire));
      e.preventDefault();
    } else if ((e.key === "ArrowDown" || e.key === "ArrowUp") && LISTS[S.page]) {
      listMove(e.key === "ArrowDown" ? 1 : -1);
      e.preventDefault();
    } else if (e.key === "Enter" && LISTS[S.page]?.get()) { LISTS[S.page].open(LISTS[S.page].get()); e.preventDefault(); }
  });
}

let refreshing = false;
async function refreshFromDisk() {
  if (refreshing || !window.pywebview?.api) return;
  refreshing = true;
  try {
    const res = await api().refresh();
    if (!res.ok) return;
    if (res.unchanged) {
      if (JSON.stringify(res.conflicts) !== JSON.stringify(S.conflicts)) { S.conflicts = res.conflicts; renderConflicts(); }
      return;
    }
    const before = S.tickets.length;
    applyState(res);
    renderCurrent();
    reopenDrawer();
    const diff = S.tickets.length - before;
    toast(diff > 0 ? `${plural(diff, "new ticket")} from your other PC` : "Updated from your other PC");
  } catch (e) { /* try again next time */ }
  finally { refreshing = false; }
}

async function start() {
  applyTheme(currentTheme());
  buildTicketsPage();
  buildInsightsPage();
  buildAssetsPage();
  buildPeoplePage();
  buildFirePage();
  buildContactsPage();
  wireShell();
  const res = await api().load();
  if (!res.ok) {
    $("#page-tickets").innerHTML = `<div class="empty">${ICON.alert}<h3>The data couldn't be opened</h3><div>${esc(res.error)}</div></div>`;
    return;
  }
  applyState(res);
  renderCurrent();
  startupAssetToast();
  startupFireToast();
  const overdue = S.tickets.filter(isOverdue).length;
  if (overdue) toast(`${plural(overdue, "ticket")} open for ${S.overdueDays}+ working days`, { err: true,
    action: { label: "Show", fn: () => { S.view = "open"; showPage("tickets"); } } });
}

// start() is called at the end of contacts.js, once all four scripts have loaded
