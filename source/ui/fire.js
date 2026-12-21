"use strict";
/* OpsDeck — the fire alarm log (Fire alarm page, an entry's side sheet, the log form, the call
   points form and their labels, and the log book PDF). Loaded after app.js and assets.js and uses their
   helpers. The entries come from data/fire_log.csv through fire_store.py. */

Object.assign(ICON, {
  flame: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22c4.4 0 7-2.9 7-6.6 0-3.1-1.8-5.3-3.6-7.2-.4 1.6-1.2 2.7-2.4 3.3.3-3.4-1-6.6-3.9-8.5.1 3.1-1.4 5-3 6.8C4.6 11.5 5 13.6 5 15.4 5 19.1 7.6 22 12 22z"/></svg>',
  bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/></svg>',
  pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/></svg>',
});

const F_TEST = "Weekly test", F_ACT = "Activation", F_SERVICE = "Service visit", F_DRILL = "Drill / training";
const F_PASS = "Pass", F_FAIL = "Fail", F_MISSED = "Not carried out";
const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];  // 0 = Monday, as in settings.json
Object.assign(S, { fire: [], fireSet: { call_points: [], test_day: 1 }, fireKinds: [], fireOutcomes: [], fireLists: {},
                   fView: "all", fQ: "", selFire: null });

function applyFireState(state) {
  if (!state.fire) return;
  S.fire = state.fire;
  S.fireSet = state.fire_settings || S.fireSet;
  S.fireKinds = state.fire_kinds || [];
  S.fireOutcomes = state.fire_outcomes || [];
  S.fireLists = state.fire_lists || {};
}

/* ---------------------------------------------------------------- helpers */

const fireById = (id) => S.fire.find((e) => String(e.id) === String(id));
const weekdayOf = (d) => (d.getDay() + 6) % 7;  // 0 = Monday
const weekStart = (d) => addDays(d, -weekdayOf(d));
const isTest = (e) => e.kind === F_TEST;
const tested = (e) => isTest(e) && (e.outcome === F_PASS || e.outcome === F_FAIL);  // the alarm was actually sounded
const fireNewest = (a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`) || Number(b.id) - Number(a.id);
const cpWhere = (id) => (S.fireSet.call_points.find((c) => c.id === id) || {}).where || "";
const cpText = (id) => (id ? (cpWhere(id) ? `${id} · ${cpWhere(id)}` : id) : "");

function lastTestOf(cpId) {
  return S.fire.filter((e) => tested(e) && e.call_point === cpId).sort(fireNewest)[0] || null;
}

// the call point to use next: one never tested, otherwise the one tested longest ago
function nextCallPoint() {
  const list = S.fireSet.call_points.map((c, i) => ({ ...c, i, last: lastTestOf(c.id) }));
  list.sort((a, b) => (a.last?.date || "").localeCompare(b.last?.date || "") || a.i - b.i);
  return list[0] || null;
}

// this week's test (weeks run Monday to Sunday; the test is due on the test day)
function weekStatus() {
  const t0 = today(), ws = weekStart(t0), due = addDays(ws, S.fireSet.test_day);
  const thisWeek = S.fire.filter((e) => isTest(e) && e.date >= isoOf(ws)).sort(fireNewest);
  const done = thisWeek.find(tested);
  const dayName = WEEKDAYS[S.fireSet.test_day];
  if (done) return { state: "done", value: done.outcome === F_FAIL ? "Failed" : "Done", entry: done,
                     text: `Tested ${fmtDay(done.date).toLowerCase()}${done.call_point ? ` at ${done.call_point}` : ""}${done.outcome === F_FAIL ? ": failed" : ""}` };
  if (thisWeek.length) return { state: "missed", value: "Missed", entry: thisWeek[0], text: "Not carried out this week" };
  if (t0 < due) return { state: "due", value: `Due ${dayName.slice(0, 3)}`, text: `This week's test is due on ${dayName}` };
  if (+t0 === +due) return { state: "today", value: "Due today", text: "This week's test is due today", alert: true };
  return { state: "late", value: "Overdue", late: true, alert: true, text: `This week's test was due on ${dayName} (${fmtDate(isoOf(due))})` };
}

// the next planned service, from the latest visit that set one
function serviceStatus() {
  const withDue = S.fire.filter((e) => e.kind === F_SERVICE && e.next_due).sort(fireNewest)[0];
  if (!withDue) return null;
  const d = daysTo(withDue.next_due);
  return { date: withDue.next_due, days: d, late: d < 0, soon: d >= 0 && d <= 30,
           text: d < 0 ? `Alarm service overdue (was due ${fmtDate(withDue.next_due, true)})` : `Alarm service due ${inDays(d)}` };
}

// weeks (Monday to Sunday) from `from` to `to`, each with its tests; only weeks since the log began
function testWeeks(from, to) {
  const first = S.fire.filter(isTest).map((e) => e.date).sort()[0];
  if (!first) return [];
  let ws = weekStart(toDate(from > first ? from : first));
  const out = [], end = toDate(to);
  for (; ws <= end; ws = addDays(ws, 7)) {
    const a = isoOf(ws), b = isoOf(addDays(ws, 6));
    if (toDate(a) > today()) break;
    out.push({ start: a, tests: S.fire.filter((e) => isTest(e) && e.date >= a && e.date <= b).sort((x, y) => x.date.localeCompare(y.date)),
               current: b >= isoOf(today()) });
  }
  return out;
}

function fireAlerts() {
  const out = [], w = weekStatus(), s = serviceStatus();
  if (w.alert) out.push({ text: w.state === "late" ? "Weekly fire alarm test overdue" : "Weekly fire alarm test due today", late: !!w.late });
  if (s && (s.late || s.soon)) out.push({ text: s.text, late: s.late });
  return out;
}

function fireTitle(e) {
  if (e.kind === F_TEST) return e.outcome === F_MISSED ? "Weekly test not carried out" : `Weekly test${e.call_point ? ` · ${e.call_point}` : ""}`;
  if (e.kind === F_ACT) return `Alarm went off${e.alarm_type ? `: ${e.alarm_type.toLowerCase()}` : ""}`;
  if (e.kind === F_SERVICE) return `${e.contractor || "Service"} visit${e.visit_type ? ` · ${e.visit_type.toLowerCase()}` : ""}`;
  return "Fire drill / training";
}
function fireSub(e) {
  const bits = [];
  if (e.kind === F_TEST) { if (e.call_point) bits.push(cpWhere(e.call_point)); bits.push(e.outcome === F_MISSED ? e.notes : e.action || e.notes); }
  else if (e.kind === F_ACT) bits.push(e.location, e.cause, e.fire_service === "Yes" ? "fire service attended" : "", e.evacuated === "Yes" ? "evacuated" : "");
  else if (e.kind === F_SERVICE) bits.push(e.action, e.next_due ? `next service ${fmtDate(e.next_due, true)}` : "");
  else bits.push(e.action || e.notes, e.people ? `${e.people} people` : "");
  return bits.filter(Boolean);
}
function fireBadge(e) {
  if (e.kind === F_TEST) {
    const cls = e.outcome === F_PASS ? "f-pass" : e.outcome === F_FAIL ? "f-fail" : "f-missed";
    return `<span class="badge ${cls}">${esc(e.outcome === F_MISSED ? "Missed" : e.outcome)}</span>`;
  }
  const [cls, label] = e.kind === F_ACT ? ["f-act", "Activation"] : e.kind === F_SERVICE ? ["f-svc", "Service"] : ["f-drill", "Drill"];
  return `<span class="badge ${cls}">${label}</span>`;
}

/* ---------------------------------------------------------------- page */

const F_VIEWS = [
  ["all", "All", () => true],
  ["tests", "Weekly tests", isTest],
  ["acts", "Activations", (e) => e.kind === F_ACT],
  ["service", "Servicing", (e) => e.kind === F_SERVICE],
  ["drills", "Drills", (e) => e.kind === F_DRILL],
  ["issues", "Faults", (e) => (isTest(e) && e.outcome === F_FAIL) || (isTest(e) && !!e.action) || e.kind === F_ACT],
];

function buildFirePage() {
  $("#page-fire").innerHTML = `
    <div class="page-head">
      <div><div class="eyebrow" id="f-site">Facilities</div><h1>Fire alarm</h1><div class="sub" id="f-sub"></div></div>
      <div class="actions">
        <button class="btn" id="f-points" title="Where each call point is, the test day and the site's details">${ICON.pin} Call points</button>
        <button class="btn" id="f-report">${ICON.report} Log book (PDF)</button>
        <button class="btn" id="f-other">${ICON.plus} Log something else</button>
        <button class="btn primary" id="f-new">${ICON.bell} Log weekly test <span class="kbd">N</span></button>
      </div>
    </div>
    <div class="conflicts-box"></div>
    <div class="kpis" id="f-kpis"></div>
    <div class="card">
      <div class="toolbar">
        <div class="tabs" id="f-tabs"></div>
        <div class="search">${ICON.search}<input class="input" id="f-fsearch" placeholder="Search the fire log…" autocomplete="off" spellcheck="false"><span class="kbd">/</span></div>
      </div>
      <table class="tickets fire">
        <colgroup><col class="col-when"><col><col class="col-status"><col class="col-by"></colgroup>
        <thead><tr><th>Date</th><th>Entry</th><th>Result</th><th>By</th></tr></thead>
        <tbody id="fl-rows"></tbody>
      </table>
      <div id="f-empty"></div>
      <div class="table-foot" id="f-foot"></div>
    </div>`;
  $("#f-new").onclick = () => openFireForm(null, F_TEST);
  $("#f-other").onclick = () => openFireForm(null, F_ACT);
  $("#f-points").onclick = openCallPoints;
  $("#f-report").onclick = () => openReport("fire");
  $("#f-fsearch").oninput = (e) => { S.fQ = e.target.value; renderFire(); };
  $("#f-fsearch").onkeydown = (e) => { if (e.key === "Escape" && S.fQ) { e.stopPropagation(); clearFireSearch(); } };
  $("#fl-rows").onclick = (e) => { const tr = e.target.closest("tr[data-f]"); if (tr) openFireDrawer(tr.dataset.f); };
}

function clearFireSearch() { S.fQ = ""; $("#f-fsearch").value = ""; renderFire(); }

function fireFiltered({ ignoreView = false } = {}) {
  const words = S.fQ.toLowerCase().split(/\s+/).filter(Boolean);
  const view = F_VIEWS.find(([k]) => k === S.fView) || F_VIEWS[0];
  return S.fire.filter((e) => {
    if (!ignoreView && !view[2](e)) return false;
    if (!words.length) return true;
    const hay = [e.id, e.kind, e.date, fmtDate(e.date, true), e.call_point, cpWhere(e.call_point), e.outcome, e.by, e.alarm_type, e.location,
                 e.cause, e.contractor, e.visit_type, e.parts, e.action, e.ref, e.notes].join(" ").toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}

function renderFire() {
  updateNav();
  const w = weekStatus(), cp = nextCallPoint(), svc = serviceStatus();
  $("#f-site").textContent = `Facilities${S.fireSet.site ? ` · ${S.fireSet.site}` : ""}`;
  $("#f-sub").innerHTML = `${w.late ? `<span class="late">${esc(w.text)}.</span>` : esc(w.text) + "."}`
    + (cp && w.state !== "done" ? ` Use <b>${esc(cp.id)}</b> (${esc(cp.where)}) next.` : "");
  renderFireKpis(w, cp, svc);
  renderConflicts();

  const base = fireFiltered({ ignoreView: true });
  $("#f-tabs").innerHTML = F_VIEWS.filter(([k, , f]) => k === "all" || k === "tests" || k === S.fView || base.some(f))
    .map(([k, label, f]) => `<button class="tab ${S.fView === k ? "on" : ""}" data-v="${k}">${label} <span class="n">${base.filter(f).length}</span></button>`).join("");
  $$("#f-tabs .tab").forEach((b) => b.onclick = () => { S.fView = b.dataset.v; renderFire(); });

  const list = fireFiltered().sort(fireNewest);
  $("#fl-rows").innerHTML = list.map(fireRowHtml).join("");
  $("#f-empty").innerHTML = list.length ? "" : `<div class="empty">${S.fire.length ? ICON.search : ICON.bell}
      <h3>${S.fire.length ? "Nothing matches" : "Nothing logged yet"}</h3>
      <div>${S.fire.length ? "Try a different search or tab." : "Press N to log this week's test."}</div></div>`;
  $("#f-foot").innerHTML = `<span>${plural(list.length, "entry").replace("entrys", "entries")}</span><span>Click an entry to open it · N log weekly test · / search</span>`;
  markFireSelected();
}

function renderFireKpis(w, cp, svc) {
  const weeks = testWeeks(isoOf(addDays(weekStart(today()), -7 * 12)), isoOf(addDays(weekStart(today()), -1)));  // the last 12 full weeks
  const done = weeks.filter((x) => x.tests.some(tested)).length;
  const dot = (c) => `<span class="dot" style="background:${c}"></span>`;
  const last = S.fire.filter(tested).sort(fireNewest)[0];
  const acts = S.fire.filter((e) => e.kind === F_ACT && e.date >= isoOf(addDays(today(), -365)));
  $("#f-kpis").innerHTML = `
    <button class="kpi" id="fk-week">
      <div class="kpi-label">${dot(w.late ? "#ff3b30" : w.state === "done" ? "var(--done-dot)" : "var(--pending-dot)")}This week's test</div>
      <div class="kpi-value ${w.late ? "late" : ""}">${esc(w.value)}</div>
      <div class="kpi-foot">${last ? `Last tested ${esc(fmtDate(last.date))}${last.by ? ` by ${esc(last.by)}` : ""}` : "No test logged yet"}</div>
    </button>
    <button class="kpi" id="fk-cp">
      <div class="kpi-label">${dot("var(--brand)")}Next call point</div>
      <div class="kpi-value">${cp ? esc(cp.id) : "—"}</div>
      <div class="kpi-foot"><span>${cp ? `${esc(cp.where)} · ${cp.last ? `used ${esc(ago(cp.last.date))}` : "never tested"}` : "Add the call points"}</span></div>
    </button>
    <button class="kpi ${S.fView === "tests" ? "on" : ""}" id="fk-weeks">
      <div class="kpi-label">${dot(done < weeks.length ? "var(--pending-dot)" : "var(--done-dot)")}Last 12 weeks</div>
      <div class="kpi-value">${weeks.length ? `${done}<span class="kpi-of">/${weeks.length}</span>` : "—"}</div>
      <div class="kpi-foot">${weeks.length ? (done < weeks.length ? `<span class="soon">${plural(weeks.length - done, "week")} not tested</span>` : "tested every week") : "weeks with a test"}</div>
    </button>
    <button class="kpi ${S.fView === "service" ? "on" : ""}" id="fk-svc">
      <div class="kpi-label">${dot(svc?.late ? "#ff3b30" : svc?.soon ? "var(--pending-dot)" : "var(--waiting-dot)")}Next alarm service</div>
      <div class="kpi-value ${svc?.late ? "late" : ""}">${svc ? esc(fmtDate(svc.date)) : "Not set"}</div>
      <div class="kpi-foot">${svc ? `<span class="${svc.late ? "late" : svc.soon ? "soon" : ""}">${esc(svc.late ? "overdue" : inDays(svc.days))}</span> · ${esc(S.fireSet.contractor || "")}`
        : "log a service visit with its next date"}${acts.length ? ` · ${plural(acts.length, "activation")} in a year` : ""}</div>
    </button>`;
  $("#fk-week").onclick = () => (w.entry ? openFireDrawer(w.entry.id) : openFireForm(null, F_TEST));
  $("#fk-cp").onclick = openCallPoints;
  $("#fk-weeks").onclick = () => { S.fView = S.fView === "tests" ? "all" : "tests"; renderFire(); };
  $("#fk-svc").onclick = () => { S.fView = S.fView === "service" ? "all" : "service"; renderFire(); };
}

function fireRowHtml(e) {
  const sub = fireSub(e).map((s) => esc(s.length > 140 ? s.slice(0, 140) + "…" : s));
  if (e.ref) sub.push(`Ref ${esc(e.ref)}`);
  const d = toDate(e.date);
  return `<tr data-f="${esc(e.id)}">
    <td class="when">${esc(fmtDate(e.date, true))}<small>${d ? WEEKDAYS[weekdayOf(d)] : ""}${e.time ? ` ${esc(e.time)}` : ""}</small></td>
    <td><div class="dev"><span class="type-icon f-${e.kind === F_TEST ? "test" : e.kind === F_ACT ? "act" : e.kind === F_SERVICE ? "svc" : "drill"}">${e.kind === F_SERVICE ? ICON.wrench : e.kind === F_DRILL ? ICON.user : e.kind === F_ACT ? ICON.flame : ICON.bell}</span>
      <div class="dev-text"><div class="issue-title">${esc(fireTitle(e))}</div><div class="issue-sub">${sub.join('<span class="sep"></span>')}</div></div></div></td>
    <td>${fireBadge(e)}</td>
    <td>${e.by ? esc(e.by) : `<span class="dim">—</span>`}</td>
  </tr>`;
}

function markFireSelected() { $$("#fl-rows tr").forEach((tr) => tr.classList.toggle("sel", tr.dataset.f === String(S.selFire))); }

function updateFireNav() {
  const el = $("#nav-fire");
  if (!el) return;
  const alerts = fireAlerts();
  el.textContent = alerts.length || "";
  el.classList.toggle("alert", alerts.length > 0);
  el.classList.toggle("late", alerts.some((a) => a.late));
}

function startupFireToast() {
  const late = fireAlerts().filter((a) => a.late);
  if (late.length) toast(late.map((a) => a.text).join(" · "), { err: true, action: { label: "Show", fn: () => showPage("fire") } });
}

/* ---------------------------------------------------------------- side sheet */

function openFireDrawer(id) {
  const e = fireById(id);
  if (!e) return;
  S.selFire = e.id;
  S.drawerKind = "fire";
  markFireSelected();
  const fact = (label, v, wide = false) => (v ? `<div class="fact ${wide || String(v).length > 30 ? "wide" : ""}"><dt>${esc(label)}</dt><dd>${esc(v)}</dd></div>` : "");
  const d0 = toDate(e.date);
  let facts = fact("Date", `${d0 ? WEEKDAYS[weekdayOf(d0)] + " " : ""}${fmtDate(e.date, true)}${e.time ? `, ${e.time}` : ""}`);
  if (e.kind === F_TEST) facts += fact("Result", e.outcome) + fact("Call point", cpText(e.call_point), true) + fact("Tested by", e.by);
  if (e.kind === F_ACT) facts += fact("What set it off", e.alarm_type) + fact("Where", e.location, true) + fact("Cause", e.cause)
    + fact("Building evacuated", e.evacuated) + fact("Fire service attended", e.fire_service) + fact("Reset by", e.by);
  if (e.kind === F_SERVICE) facts += fact("Company", e.contractor) + fact("Visit", e.visit_type) + fact("Parts replaced", e.parts)
    + fact("Next service due", e.next_due ? fmtDate(e.next_due, true) : "") + fact("Signed off by", e.by);
  if (e.kind === F_DRILL) facts += fact("People taking part", e.people) + fact("Led by", e.by);
  facts += fact("Ticket / report ref", e.ref);
  const actionLabel = e.kind === F_TEST ? "Faults found and action taken" : e.kind === F_SERVICE ? "Work done" : e.kind === F_DRILL ? "What was done and how it went" : "Action taken";
  const raise = (e.kind === F_TEST && e.outcome === F_FAIL) || e.kind === F_ACT || (e.kind === F_TEST && e.action);
  const d = $("#drawer");
  d.innerHTML = `
    <div class="drawer-head">
      <span class="tid">${esc(e.kind)} #${esc(e.id)}</span>${fireBadge(e)}
      <button class="icon-btn" id="fd-edit" title="Edit (E)">${ICON.edit}</button>
      <button class="icon-btn" id="fd-close" title="Close (Esc)">${ICON.x}</button>
    </div>
    <div class="drawer-body">
      <div class="drawer-title">${esc(fireTitle(e))}</div>
      <dl class="facts">${facts}</dl>
      ${e.action ? `<div class="section-label">${esc(actionLabel)}</div><div class="prose">${esc(e.action)}</div>` : ""}
      ${e.notes ? `<div class="section-label">${e.outcome === F_MISSED ? "Why it wasn't done" : "Notes"}</div><div class="prose">${esc(e.notes)}</div>` : ""}
      <div class="more dim" style="margin-top:22px">Last changed ${esc(fmtWhen(e.updated))}</div>
    </div>
    <div class="drawer-foot">
      <button class="btn ghost danger" id="fd-delete" title="Delete this entry">Delete</button>
      ${raise ? `<button class="btn" id="fd-ticket">${ICON.plus} Raise a ticket</button>` : ""}
      <button class="btn primary" id="fd-edit2">${ICON.edit} Edit</button>
    </div>`;
  $("#fd-close").onclick = closeDrawer;
  $("#fd-edit").onclick = $("#fd-edit2").onclick = () => openFireForm(e);
  if ($("#fd-ticket")) $("#fd-ticket").onclick = () => fireTicket(e);
  $("#fd-delete").onclick = (ev) => deleteFire(e, ev.currentTarget);
  d.classList.add("show");
  $("#scrim").classList.add("show");
}

function fireTicket(e) {
  // a fault found on a test, or an activation, followed up as a ticket
  const what = e.kind === F_ACT ? `Fire alarm went off ${fmtDate(e.date, true)}${e.location ? ` (${e.location})` : ""}${e.cause ? `: ${e.cause}` : ""}.`
    : `Fire alarm weekly test ${fmtDate(e.date, true)}${e.call_point ? ` at ${e.call_point}` : ""}: ${e.outcome === F_FAIL ? "failed" : "fault found"}.`;
  openForm(null, "new", { issue: [what, e.action].filter(Boolean).join("\n"), category: "Fire Safety" });
}

let fireDeleteTimer = null;
async function deleteFire(e, btn) {
  if (!btn.classList.contains("armed")) {
    btn.classList.add("armed");
    btn.textContent = "Click again to delete";
    clearTimeout(fireDeleteTimer);
    fireDeleteTimer = setTimeout(() => { btn.classList.remove("armed"); btn.textContent = "Delete"; }, 4000);
    return;
  }
  const res = await api().delete_fire(e.id);
  if (!res.ok) { toast(res.error, { err: true }); return; }
  applyState(res);
  closeDrawer();
  renderCurrent();
  toast(`${fireTitle(e)} (${fmtDate(e.date, true)}) deleted`);
}

/* ---------------------------------------------------------------- log form */

function lastBy() {
  return (S.fire.filter((e) => e.by && e.by !== "-").sort(fireNewest)[0] || {}).by || "";
}

function openFireForm(entry = null, kind = F_TEST) {
  const isNew = !entry;
  const now = nowParts();
  const e = entry ? { ...entry } : { kind, date: now.date, time: kind === F_TEST || kind === F_ACT ? now.time : "", by: lastBy(),
                                     outcome: F_PASS, call_point: nextCallPoint()?.id || "", contractor: S.fireSet.contractor || "" };
  form = { kind: "fire", e, isNew, saving: false, warned: false, submit: submitFire };
  const m = $("#modal");
  m.innerHTML = `
    <div class="modal-head"><h2>${isNew ? "Log for the fire alarm" : `Edit ${esc(entry.kind.toLowerCase())} #${esc(entry.id)}`}</h2>
      <button class="icon-btn" id="m-close" title="Close (Esc)">${ICON.x}</button></div>
    <div class="modal-body">
      ${isNew ? `<div class="status-pick f-kinds" id="ff-kind">${S.fireKinds.map((k) => `<button type="button" data-v="${esc(k)}">${esc(k)}</button>`).join("")}</div>` : ""}
      <div id="ff-fields"></div>
      <div id="m-error"></div>
    </div>
    <div class="modal-foot">
      <span class="hint" id="ff-hint">Ctrl+Enter to save</span>
      <button class="btn ghost" id="m-cancel">Cancel</button>
      <button class="btn primary" id="ff-save">${ICON.check} Save</button>
    </div>`;
  $("#m-close").onclick = $("#m-cancel").onclick = closeForm;
  $("#ff-save").onclick = submitFire;
  $$("#ff-kind button").forEach((b) => b.onclick = () => { Object.assign(form.e, readFireFields()); form.e.kind = b.dataset.v; renderFireFields(); });
  renderFireFields();
  form.snap = () => JSON.stringify(readFireFields());
  form.snapshot = form.snap();
  $(".modal-body").addEventListener("input", () => { if (form) form.warned = false; });
  $("#modal-wrap").classList.add("show");
}

function renderFireFields() {
  const e = form.e, k = e.kind;
  $$("#ff-kind button").forEach((b) => b.classList.toggle("on", b.dataset.v === k));
  const v = (key) => esc(e[key] || "");
  const text = (key, label, opt = "", ph = "") => `<div class="field"><label for="ff-${key}">${label}${opt ? ` <span class="opt">${opt}</span>` : ""}</label>
      <div class="combo"><input class="input" id="ff-${key}" autocomplete="off" value="${v(key)}" placeholder="${esc(ph)}"></div></div>`;
  const area = (key, label, opt = "", ph = "") => `<div class="field full" id="ff-${key}-f"><label for="ff-${key}" id="ff-${key}-l">${label}${opt ? ` <span class="opt">${opt}</span>` : ""}</label>
      <textarea class="input" id="ff-${key}" rows="3" placeholder="${esc(ph)}">${v(key)}</textarea></div>`;
  const yesNo = (key, label) => `<div class="field"><label>${label}</label><div class="status-pick yn" data-k="${key}">${["Yes", "No"].map((x) =>
      `<button type="button" data-v="${x}" class="${e[key] === x ? "on" : ""}">${x}</button>`).join("")}</div></div>`;
  const when = `<div class="field"><label for="ff-date">Date</label><input class="input" type="date" id="ff-date" value="${v("date")}" max="${isoOf(today())}"></div>
      <div class="field"><label for="ff-time">Time <span class="opt">(optional)</span></label><input class="input" type="time" id="ff-time" value="${v("time")}"></div>`;
  let html = "";
  if (k === F_TEST) {
    const next = nextCallPoint();
    const cps = S.fireSet.call_points;
    const known = !e.call_point || cps.some((c) => c.id === e.call_point);
    html = `
      <div class="field" style="margin-top:18px"><label>Result</label>
        <div class="status-pick f-outcome" id="ff-outcome">${S.fireOutcomes.map((o) => `<button type="button" data-v="${esc(o)}" class="${e.outcome === o ? "on" : ""}">${esc(o)}</button>`).join("")}</div></div>
      <div class="field" id="ff-cp-f" style="margin-top:16px"><label>Call point used</label>
        <div class="cp-pick" id="ff-cp">${cps.map((c) => { const last = lastTestOf(c.id); return `<button type="button" data-v="${esc(c.id)}" class="${e.call_point === c.id ? "on" : ""}">
          <b>${esc(c.id)}</b><span>${esc(c.where)}</span><small>${last ? `used ${esc(ago(last.date))}` : "never tested"}${next && next.id === c.id ? " · next in turn" : ""}</small></button>`; }).join("")}
          ${known ? "" : `<button type="button" data-v="${esc(e.call_point)}" class="on"><b>${esc(e.call_point)}</b><span>as logged</span></button>`}</div>
        <div class="help">Use a different call point each week, in turn. <button class="link" id="ff-cps" type="button">Change the call points</button></div></div>
      <div class="grid" style="margin-top:16px">
        ${when}
        ${text("by", "Tested by", "", "Your name or initials")}
        ${text("ref", "Ticket / report ref", "(optional)")}
        ${area("action", "Faults found and action taken", "(if any)", "e.g. Door release didn't work; call raised with alarm contractor")}
        ${area("notes", "Notes", "(optional)")}
      </div>`;
  } else if (k === F_ACT) {
    html = `<div class="grid" style="margin-top:18px">
        ${when}
        ${text("alarm_type", "What set it off", "", "Pick or type")}
        ${text("location", "Where (zone or room)", "", "e.g. 2nd floor store room")}
        ${text("cause", "Cause", "(if known)")}
        ${text("by", "Reset by")}
        ${yesNo("evacuated", "Building evacuated?")}
        ${yesNo("fire_service", "Fire service attended?")}
        ${area("action", "Action taken", "", "e.g. Silenced and reset the panel; job raised with alarm contractor")}
        ${text("ref", "Ticket / job ref", "(optional)")}
        ${area("notes", "Notes", "(optional)")}
      </div>`;
  } else if (k === F_SERVICE) {
    html = `<div class="grid" style="margin-top:18px">
        ${when}
        ${text("contractor", "Company")}
        <div class="field"><label for="ff-visit_type">Visit</label><select class="select" id="ff-visit_type">${(S.fireLists.visit_types || []).map((x) =>
          `<option ${e.visit_type === x ? "selected" : ""}>${esc(x)}</option>`).join("")}</select></div>
        ${area("action", "Work done", "", "e.g. Six-monthly service; all devices tested")}
        ${text("parts", "Parts replaced", "(if any)")}
        ${text("ref", "Report / certificate no.", "(optional)")}
        <div class="field"><label for="ff-next_due">Next service due <span class="opt">(optional)</span></label><input class="input" type="date" id="ff-next_due" value="${v("next_due")}"></div>
        ${text("by", "Signed off by")}
        ${area("notes", "Notes", "(optional)")}
      </div>`;
  } else {
    html = `<div class="grid" style="margin-top:18px">
        ${when}
        ${text("by", "Led by")}
        ${text("people", "People taking part", "(optional)", "e.g. 12")}
        ${text("ref", "Ref", "(optional)")}
        ${area("action", "What was done and how it went", "", "e.g. Fire drill; building cleared in 3 minutes; no issues")}
        ${area("notes", "Notes", "(optional)")}
      </div>`;
  }
  $("#ff-fields").innerHTML = html;

  if (k === F_TEST) {
    const setOutcome = (o) => {
      e.outcome = o;
      $$("#ff-outcome button").forEach((b) => b.classList.toggle("on", b.dataset.v === o));
      $("#ff-cp-f").classList.toggle("hidden", o === F_MISSED);
      $("#ff-action-f").classList.toggle("hidden", o === F_MISSED);
      $("#ff-notes-l").innerHTML = o === F_MISSED ? "Why it wasn't carried out" : `Notes <span class="opt">(optional)</span>`;
      $("#ff-action-l").innerHTML = o === F_FAIL ? "What was wrong and what's being done" : `Faults found and action taken <span class="opt">(if any)</span>`;
      $("#ff-hint").textContent = o === F_FAIL ? "After saving you can raise a ticket for the fault" : "Ctrl+Enter to save";
    };
    $$("#ff-outcome button").forEach((b) => b.onclick = () => setOutcome(b.dataset.v));
    $$("#ff-cp button").forEach((b) => b.onclick = () => { e.call_point = b.dataset.v; $$("#ff-cp button").forEach((x) => x.classList.toggle("on", x === b)); });
    $("#ff-cps").onclick = () => { if (!formDirty() || confirmLeave()) openCallPoints(); };
    setOutcome(e.outcome || F_PASS);
  }
  $$(".yn").forEach((g) => $$("button", g).forEach((b) => b.onclick = () => {
    const on = !b.classList.contains("on");
    $$("button", g).forEach((x) => x.classList.remove("on"));
    if (on) b.classList.add("on");
  }));
  const suggest = (key, extra = []) => {
    const el = $(`#ff-${key}`);
    if (!el) return;
    combo(el, { items: () => [...new Set([...extra, ...S.fire.map((x) => x[key])].filter(Boolean))].map((value) => ({ value })),
                render: (x, hi) => `<span class="combo-text">${hi(x.value)}</span>`, showOnFocus: extra.length > 0, limit: 12 });
  };
  suggest("by");
  suggest("alarm_type", S.fireLists.alarm_types || []);
  suggest("cause", S.fireLists.causes || []);
  suggest("location", S.fireSet.call_points.map((c) => c.where));
  suggest("contractor", [S.fireSet.contractor].filter(Boolean));
  const first = k === F_TEST ? null : $(k === F_ACT ? "#ff-alarm_type" : "#ff-action");
  if (first) setTimeout(() => first.focus(), 30);
}

function confirmLeave() {
  // the form has typing in it: ask once (a second click goes ahead)
  if (form.warned) return true;
  form.warned = true;
  formError("You have unsaved changes. Click again to leave this form without saving them.");
  return false;
}

function readFireFields() {
  if (!form || !$("#ff-fields")) return {};
  const out = { kind: form.e.kind, outcome: form.e.outcome || "", call_point: form.e.call_point || "" };
  $$("#ff-fields input[id^='ff-'], #ff-fields textarea, #ff-fields select").forEach((el) => { out[el.id.slice(3)] = el.value; });
  $$("#ff-fields .yn").forEach((g) => { out[g.dataset.k] = $("button.on", g)?.dataset.v || ""; });
  return out;
}

async function submitFire() {
  if (!form || form.saving || form.kind !== "fire") return;
  const data = { ...form.e, ...readFireFields() };
  if (data.kind !== F_TEST) { delete data.outcome; delete data.call_point; }
  if (data.kind === F_TEST && data.outcome === F_MISSED) data.call_point = "";
  form.saving = true;
  $$(".modal-foot .btn").forEach((b) => b.disabled = true);
  let res;
  try { res = await api().save_fire(data); } catch (err) { res = { ok: false, error: String(err) }; }
  if (form) form.saving = false;
  $$(".modal-foot .btn").forEach((b) => b.disabled = false);
  if (!res.ok) { formError(res.error); return; }
  const wasNew = form.isNew;
  applyState(res);
  closeForm();
  S.selFire = res.saved;
  if (S.page !== "fire") showPage("fire"); else renderCurrent();
  if (drawerOpen() && S.drawerKind === "fire") openFireDrawer(res.saved);
  const e = fireById(res.saved);
  const followUp = wasNew && ((isTest(e) && e.outcome === F_FAIL) || e.kind === F_ACT);
  toast(`${fireTitle(e)} ${wasNew ? "logged" : "updated"}`, followUp ? { action: { label: "Raise a ticket", fn: () => fireTicket(e) } }
    : { action: { label: "View", fn: () => openFireDrawer(e.id) } });
}

/* ---------------------------------------------------------------- call points and site details */

function openCallPoints() {
  closeDrawer();
  const set = S.fireSet;
  const rows = set.call_points.map((c) => ({ ...c }));
  form = { kind: "callpoints", saving: false, warned: false, submit: () => saveCallPoints() };
  const m = $("#modal");
  m.classList.add("wide");
  const paint = () => {
    $("#cp-rows").innerHTML = rows.map((c, i) => { const last = c.id ? lastTestOf(c.id) : null; return `<tr>
        <td><input class="input mono" data-i="${i}" data-k="id" value="${esc(c.id)}" placeholder="CP${i + 1}" spellcheck="false"></td>
        <td><input class="input" data-i="${i}" data-k="where" value="${esc(c.where)}" placeholder="e.g. 1st floor, by the stairs"></td>
        <td class="dim">${last ? esc(fmtDate(last.date, true)) : "never"}</td>
        <td><button class="icon-btn" data-rm="${i}" title="Remove">${ICON.x}</button></td></tr>`; }).join("");
    $$("#cp-rows input").forEach((el) => el.oninput = () => { rows[Number(el.dataset.i)][el.dataset.k] = el.value; });
    $$("#cp-rows [data-rm]").forEach((b) => b.onclick = () => { rows.splice(Number(b.dataset.rm), 1); paint(); });
  };
  m.innerHTML = `
    <div class="modal-head"><h2>Call points and site</h2><button class="icon-btn" id="m-close" title="Close (Esc)">${ICON.x}</button></div>
    <div class="modal-body">
      <div class="help" style="margin-bottom:12px">Number each manual call point (the red "break glass" boxes) with a label: CP1, CP2… The app suggests
        which one to use each week, in turn, and the log shows where each test was done. Print the labels from here.</div>
      <table class="cp-table"><thead><tr><th>Label</th><th>Where it is</th><th>Last tested</th><th></th></tr></thead><tbody id="cp-rows"></tbody></table>
      <button class="btn sm" id="cp-add" style="margin-top:10px">${ICON.plus} Add a call point</button>
      <div class="divider"></div>
      <div class="grid">
        <div class="field full"><label for="cp-site">Site</label><input class="input" id="cp-site" value="${esc(set.site || "")}"></div>
        <div class="field"><label for="cp-contractor">Alarm company</label><input class="input" id="cp-contractor" value="${esc(set.contractor || "")}"></div>
        <div class="field"><label for="cp-contract">Contract number</label><input class="input" id="cp-contract" value="${esc(set.contract_no || "")}"></div>
        <div class="field"><label for="cp-day">Weekly test day</label><select class="select" id="cp-day">${WEEKDAYS.map((d, i) =>
          `<option value="${i}" ${i === set.test_day ? "selected" : ""}>${d}</option>`).join("")}</select></div>
      </div>
      <div id="m-error"></div>
    </div>
    <div class="modal-foot">
      <select class="select" id="cp-sheet" title="Which Avery label sheet">${["L7163", "L7651"].map((n) => `<option value="${n}">Avery ${n} · ${LABEL_SHEETS[n].size}</option>`).join("")}</select>
      <button class="btn" id="cp-labels">${ICON.tag} Labels (PDF)</button>
      <span class="hint"></span>
      <button class="btn ghost" id="m-cancel">Cancel</button>
      <button class="btn primary" id="cp-save">Save</button>
    </div>`;
  paint();
  $("#cp-add").onclick = () => {
    const n = Math.max(0, ...rows.map((c) => Number(String(c.id).replace(/\D/g, "")) || 0)) + 1;
    rows.push({ id: `CP${n}`, where: "" });
    paint();
    $(`#cp-rows input[data-i="${rows.length - 1}"][data-k="where"]`).focus();
  };
  $("#m-close").onclick = $("#m-cancel").onclick = closeForm;
  $("#cp-save").onclick = () => saveCallPoints();
  $("#cp-labels").onclick = async () => {
    const points = rows.filter((c) => c.id && c.where);
    if (!points.length) { formError("Add the call points first."); return; }
    const logo = await loadReportLogo();
    const res = await api().save_report(callPointLabelsHtml(points, $("#cp-sheet").value, logo), "Fire alarm call point labels.pdf");
    if (res.cancelled) return;
    if (!res.ok) { toast(res.error, { err: true }); return; }
    toast("Labels saved as PDF: print at actual size (100%)", { action: { label: "Open", fn: () => api().open_path(res.path) } });
  };
  form.rows = rows;
  form.snap = () => JSON.stringify([rows, $("#cp-site").value, $("#cp-contractor").value, $("#cp-contract").value, $("#cp-day").value]);
  form.snapshot = form.snap();
  $("#modal-wrap").classList.add("show");
}

async function saveCallPoints() {
  if (!form || form.saving || form.kind !== "callpoints") return;
  const data = { call_points: form.rows, site: $("#cp-site").value, contractor: $("#cp-contractor").value,
                 contract_no: $("#cp-contract").value, test_day: Number($("#cp-day").value) };
  form.saving = true;
  let res;
  try { res = await api().save_fire_settings(data); } catch (e) { res = { ok: false, error: String(e) }; }
  if (form) form.saving = false;
  if (!res.ok) { formError(res.error); return; }
  applyState(res);
  closeForm();
  renderCurrent();
  toast("Call points saved");
}

function callPointLabelsHtml(points, sheet, logo) {
  // one label per call point: its number big, so it can be read from across the room
  const sh = LABEL_SHEETS[sheet] || LABEL_SHEETS.L7163, n = perSheet(sh);
  const pages = [];
  for (let i = 0; i < points.length; i += n) pages.push(points.slice(i, i + n));
  const big = sheet === "L7163";
  const one = (c, i) => {
    const col = i % sh.across, row = Math.floor(i / sh.across);
    return `<div class="lab" style="left:${(sh.left + col * sh.pitchX).toFixed(2)}mm;top:${(sh.top + row * sh.pitchY).toFixed(2)}mm">
      <div class="id">${esc(c.id)}</div><div class="txt"><div class="kind">Fire alarm call point</div><div class="where">${esc(c.where)}</div>
      ${big && logo ? `<img class="logo" src="${logo}" alt="">` : ""}</div></div>`;
  };
  const css = `
    @page { size: 210mm 297mm; margin: 0; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    html, body { margin: 0; padding: 0; background: #fff; font-family: "Segoe UI", system-ui, sans-serif; color: #1d1d1f; }
    .page { position: relative; width: 210mm; height: 297mm; overflow: hidden; break-after: page; }
    .page:last-child { break-after: auto; }
    .lab { position: absolute; width: ${sh.w}mm; height: ${sh.h}mm; display: flex; align-items: center; gap: ${big ? 4 : 1.5}mm; padding: 0 ${big ? 5 : 1.8}mm; overflow: hidden; }
    .id { flex: none; background: #d70015; color: #fff; font-weight: 800; border-radius: ${big ? 2.5 : 1.2}mm; padding: ${big ? "2mm 3mm" : ".8mm 1.2mm"};
          font-size: ${big ? 26 : 10}pt; line-height: 1; letter-spacing: -.01em; }
    .txt { flex: 1; min-width: 0; }
    .kind { font-size: ${big ? 8 : 5}pt; text-transform: uppercase; letter-spacing: .05em; color: #6e6e73; font-weight: 600; }
    .where { font-size: ${big ? 11 : 6.2}pt; font-weight: 600; line-height: 1.2; margin-top: .4mm; }
    .logo { height: 4.5mm; margin-top: 1.6mm; display: block; }
    @media screen { html { background: #d4d4d9; } body { padding: 14px 0; } .page { margin: 0 auto 14px; box-shadow: 0 1px 6px rgba(0,0,0,.22); background: #fff; }
      .lab { outline: .25mm dashed #c7c7cc; outline-offset: -.12mm; } }`;
  return `<!doctype html><html><head><meta charset="utf-8"><title>Call point labels</title><style>${css}</style></head>
    <body>${pages.map((p) => `<div class="page">${p.map(one).join("")}</div>`).join("")}</body></html>`;
}

/* ---------------------------------------------------------------- log book (PDF) */

function fireReportHtml(period, logo) {
  const { from, to } = period;
  const inP = (e) => e.date >= from && e.date <= to;
  const entries = S.fire.filter(inP);
  const weeks = testWeeks(from, to);
  const fullWeeks = weeks.filter((w) => !w.current);
  const done = fullWeeks.filter((w) => w.tests.some(tested)).length;
  const fails = entries.filter((e) => isTest(e) && e.outcome === F_FAIL);
  const acts = entries.filter((e) => e.kind === F_ACT), svc = entries.filter((e) => e.kind === F_SERVICE), drills = entries.filter((e) => e.kind === F_DRILL);
  const s = serviceStatus();
  const day = (iso) => (iso ? esc(fmtDate(iso, true)) : "—");
  const cell = (v) => (v ? esc(v) : `<span class="none">—</span>`);
  const firstLogged = S.fire.filter(isTest).map((e) => e.date).sort()[0];
  const css = `
    @page { size: A4; margin: 14mm 13mm 16mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body { font: 9.5pt/1.4 "Segoe UI", system-ui, sans-serif; color: #1d1d1f; margin: 0; background: #fff; }
    .sheet { max-width: 184mm; margin: 0 auto; padding: 8mm 0; }
    header { display: flex; align-items: center; gap: 16px; border-bottom: 2px solid #d70015; padding-bottom: 12px; margin-bottom: 14px; }
    header img { height: 44px; } header .t { flex: 1; text-align: right; }
    h1 { font-size: 20pt; margin: 0; } .period { color: #555; font-size: 10.5pt; }
    h2 { font-size: 12.5pt; margin: 22px 0 8px; break-after: avoid; }
    .site { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px 16px; font-size: 9pt; margin-bottom: 14px; }
    .site b { display: block; color: #666; font-weight: 600; font-size: 8pt; text-transform: uppercase; letter-spacing: .04em; }
    .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
    .kpi { border: 1px solid #e3e3e6; border-radius: 8px; padding: 8px 11px; }
    .kpi .l { color: #666; font-size: 8pt; text-transform: uppercase; letter-spacing: .04em; }
    .kpi .v { font-size: 17pt; font-weight: 700; line-height: 1.2; } .kpi .f { color: #666; font-size: 8pt; }
    table { width: 100%; border-collapse: collapse; }
    table.list { font-size: 8.6pt; } table.list th { text-align: left; color: #666; font-weight: 600; border-bottom: 1px solid #ccc; padding: 4px 6px 4px 0; }
    table.list td { border-bottom: 1px solid #eee; padding: 4px 6px 4px 0; vertical-align: top; } table.list tr { break-inside: avoid; }
    .nw { white-space: nowrap; } .pass { color: #1b7a35; font-weight: 600; } .fail { color: #b00020; font-weight: 600; } .miss { color: #b25000; font-weight: 600; }
    .none { color: #888; } .note { color: #666; font-size: 8.5pt; margin: 4px 0 0; }
    footer { margin-top: 26px; color: #888; font-size: 8pt; border-top: 1px solid #e3e3e6; padding-top: 6px; }`;
  const resultCell = (e) => `<span class="${e.outcome === F_PASS ? "pass" : e.outcome === F_FAIL ? "fail" : "miss"}">${esc(e.outcome)}</span>`;
  const weekRows = weeks.slice().reverse().map((w) => {
    const label = `<td class="nw">w/c ${day(w.start)}</td>`;
    if (!w.tests.length) return `<tr>${label}<td colspan="5">${w.current ? `<span class="none">Not yet tested this week</span>` : `<span class="miss">No test recorded this week</span>`}</td></tr>`;
    return w.tests.map((e, i) => `<tr>${i ? "<td></td>" : label}<td class="nw">${day(e.date)}${e.time ? ` ${esc(e.time)}` : ""}</td><td>${cell(cpText(e.call_point))}</td>
      <td>${resultCell(e)}</td><td>${cell(e.by)}</td><td>${esc([e.action, e.outcome === F_MISSED ? e.notes : e.notes ? e.notes : "", e.ref ? `Ref ${e.ref}` : ""].filter(Boolean).join(" · ")) || `<span class="none">—</span>`}</td></tr>`).join("");
  }).join("");
  const list = (rows, cols) => (rows.length ? `<table class="list"><thead><tr>${cols.map(([h]) => `<th>${h}</th>`).join("")}</tr></thead>
    <tbody>${rows.sort((a, b) => a.date.localeCompare(b.date)).map((e) => `<tr>${cols.map(([, f]) => `<td>${f(e)}</td>`).join("")}</tr>`).join("")}</tbody></table>` : `<p class="none">None in this period.</p>`);
  const range = `${fmtDate(from, true)} – ${fmtDate(to, true)}`;
  return `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><title>Fire Alarm Log Book – ${esc(period.label)}</title><style>${css}</style></head>
<body><div class="sheet">
  <header>${logo ? `<img src="${logo}" alt="OpsDeck">` : "<b>OpsDeck</b>"}
    <div class="t"><h1>Fire Alarm Log Book</h1><div class="period">${esc(period.label)}${period.soFar ? " (so far)" : ""} · ${esc(range)}</div></div></header>
  <div class="site">
    <div><b>Site</b>${cell(S.fireSet.site)}</div>
    <div><b>Alarm company</b>${cell(S.fireSet.contractor)}${S.fireSet.contract_no ? ` (contract ${esc(S.fireSet.contract_no)})` : ""}</div>
    <div><b>Next service due</b>${s ? `${day(s.date)}${s.late ? ` <span class="fail">overdue</span>` : ""}` : `<span class="none">not recorded</span>`}</div>
  </div>
  <div class="kpis">
    <div class="kpi"><div class="l">Weeks tested</div><div class="v">${fullWeeks.length ? `${done}/${fullWeeks.length}` : "—"}</div><div class="f">${fullWeeks.length ? `${Math.round(100 * done / fullWeeks.length)}% of weeks` : "&nbsp;"}</div></div>
    <div class="kpi"><div class="l">Tests failed</div><div class="v">${fails.length}</div><div class="f">alarm didn't work as it should</div></div>
    <div class="kpi"><div class="l">Activations</div><div class="v">${acts.length}</div><div class="f">alarm went off</div></div>
    <div class="kpi"><div class="l">Service visits</div><div class="v">${svc.length}</div><div class="f">by the alarm company</div></div>
  </div>

  <h2>Call points</h2>
  <table class="list"><thead><tr><th>Label</th><th>Where</th><th>Tests in period</th><th>Last tested</th></tr></thead><tbody>
    ${S.fireSet.call_points.map((c) => { const n = entries.filter((e) => tested(e) && e.call_point === c.id).length, last = lastTestOf(c.id);
      return `<tr><td class="nw"><b>${esc(c.id)}</b></td><td>${esc(c.where)}</td><td>${n}</td><td class="nw">${last ? day(last.date) : `<span class="miss">never</span>`}</td></tr>`; }).join("")}
  </tbody></table>

  <h2>Weekly tests</h2>
  ${weeks.length ? `<table class="list"><thead><tr><th>Week</th><th>Tested</th><th>Call point</th><th>Result</th><th>By</th><th>Faults, action and notes</th></tr></thead><tbody>${weekRows}</tbody></table>
    ${firstLogged && firstLogged > from ? `<p class="note">The log starts on ${day(firstLogged)}; earlier weeks aren't listed.</p>` : ""}` : `<p class="none">No weekly tests in this period.</p>`}

  <h2>Activations</h2>
  ${list(acts, [["Date", (e) => `<span class="nw">${day(e.date)}${e.time ? ` ${esc(e.time)}` : ""}</span>`], ["What set it off", (e) => cell(e.alarm_type)], ["Where", (e) => cell(e.location)],
    ["Cause", (e) => cell(e.cause)], ["Evacuated", (e) => cell(e.evacuated)], ["Fire service", (e) => cell(e.fire_service)], ["Action taken", (e) => cell([e.action, e.notes].filter(Boolean).join(" · "))], ["Reset by", (e) => cell(e.by)]])}

  <h2>Servicing and repairs</h2>
  ${list(svc, [["Date", (e) => `<span class="nw">${day(e.date)}</span>`], ["Company", (e) => cell(e.contractor)], ["Visit", (e) => cell(e.visit_type)], ["Work done", (e) => cell([e.action, e.parts ? `Parts: ${e.parts}` : "", e.notes].filter(Boolean).join(" · "))],
    ["Report", (e) => cell(e.ref)], ["Next due", (e) => `<span class="nw">${day(e.next_due)}</span>`], ["Signed off", (e) => cell(e.by)]])}

  <h2>Fire drills and training</h2>
  ${list(drills, [["Date", (e) => `<span class="nw">${day(e.date)}</span>`], ["What was done", (e) => cell([e.action, e.notes].filter(Boolean).join(" · "))], ["People", (e) => cell(e.people)], ["Led by", (e) => cell(e.by)]])}

  <footer>Produced ${esc(fmtDate(isoOf(today()), true))} from OpsDeck. Weeks run Monday to Sunday; the test is due each ${esc(WEEKDAYS[S.fireSet.test_day])}.</footer>
</div></body></html>`;
}

