"use strict";
/* OpsDeck — the asset register (Assets page, an asset's side sheet, the asset, hand-over and
   repair/note forms), the People page and the asset register report. Loaded after app.js and uses
   its helpers: $, $$, esc, ICON, S, api, toast, combo, avatar, plural, fmtDate, toDate, today... */

Object.assign(ICON, {
  wrench: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a4 4 0 0 0 5 5L21 13l-8 8-3-3 1.3-1.3a4 4 0 0 0-5-5L3 10l3-3 2.7 2.7a4 4 0 0 0 6-3.4z"/></svg>',
  swap: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3l4 4-4 4"/><path d="M3 7h18"/><path d="M7 21l-4-4 4-4"/><path d="M21 17H3"/></svg>',
  user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>',
  list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6h12M9 12h12M9 18h12M4 6h.01M4 12h.01M4 18h.01"/></svg>',
  tag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><path d="M7.5 7.5h.01"/></svg>',
  site: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21h18"/><path d="M5 21V8l7-5 7 5v13"/><path d="M9 10h.01M15 10h.01M9 14h.01M15 14h.01"/><path d="M10 21v-3h4v3"/></svg>',
});

const TYPE_SVG = {
  desktop: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
  laptop: '<rect x="4" y="5" width="16" height="11" rx="1.5"/><path d="M2 19h20"/>',
  tablet: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M11 18h2"/>',
  phone: '<rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M11 18.5h2"/>',
  sim: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><rect x="8.5" y="11" width="7" height="6" rx="1"/><path d="M12 11v6M8.5 14h7"/>',
  monitor: '<rect x="2" y="4" width="20" height="13" rx="2"/><path d="M9 21h6M12 17v4"/>',
  printer: '<path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M6 14h12v7H6z"/>',
  router: '<rect x="3" y="13" width="18" height="7" rx="2"/><path d="M7 16.5h.01M11 16.5h.01M12 13V9M8.5 7.5a5 5 0 0 1 7 0M6 5a8.5 8.5 0 0 1 12 0"/>',
  server: '<rect x="3" y="3" width="18" height="8" rx="2"/><rect x="3" y="13" width="18" height="8" rx="2"/><path d="M7 7h.01M7 17h.01"/>',
  dock: '<rect x="3" y="8" width="18" height="8" rx="2"/><path d="M7 12h2M13 12h4"/>',
  headset: '<path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1v-6h3zM3 19a2 2 0 0 0 2 2h1v-6H3z"/>',
  other: '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/>',
  deskphone: '<rect x="3" y="9" width="18" height="12" rx="2"/><path d="M7 9V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v4"/><path d="M8 13h.01M12 13h.01M16 13h.01M8 17h.01M12 17h.01M16 17h.01"/>',
  line: '<path d="M2 12h4l3-7 4 14 3-7h6"/>',
};
const TYPE_ICON_OF = {
  Desktop: "desktop", Laptop: "laptop", Tablet: "tablet", "Mobile Phone": "phone", "SIM Card": "sim", Monitor: "monitor",
  Printer: "printer", Router: "router", Switch: "router", "Access Point": "router", Server: "server", Dock: "dock", Headset: "headset",
  "Internet Line": "line", "Phone System": "deskphone", "Desk Phone": "deskphone",
};
// which fields a kind of asset has
const PROFILE_OF = {
  Desktop: "computer", Laptop: "computer", Server: "computer", "Mobile Phone": "mobile", Tablet: "mobile", "SIM Card": "sim",
  Printer: "printer", Router: "network", Switch: "network", "Access Point": "network",
  "Internet Line": "line", "Phone System": "line",  // a service on a contract: provider, plan, monthly cost, renewal date
  "Desk Phone": "deskphone",  // a handset on the phone system: extension, direct line, MAC address
};
const profile = (type) => PROFILE_OF[type] || "other";

const A_FIELDS = {
  type: { label: "Type" },
  make: { label: "Make", kind: "suggest", ph: "e.g. Dell" },
  model: { label: "Model", kind: "suggest", wide: true },
  serial: { label: "Serial number", mono: true },
  device_name: { label: "Device name", mono: true, ph: "e.g. OPS-LT-07" },
  imei: { label: "IMEI", mono: true },
  phone_number: { label: "Phone number", ph: "07…" },
  network: { label: "Network", kind: "suggest", list: "networks" },
  sim_number: { label: "SIM number (ICCID)", mono: true },
  plan: { label: "Plan / tariff", kind: "suggest" },
  monthly_cost: { label: "Monthly cost (£)", kind: "money" },
  contract_end: { label: "Contract ends", kind: "date" },
  account: { label: "Account signed in with", ph: "e.g. the Google or Apple account", wide: true },
  ip: { label: "IP address", mono: true },
  mac: { label: "MAC address", mono: true },
  purchase_date: { label: "Purchased", kind: "date" },
  supplier: { label: "Purchased from", kind: "suggest" },
  cost: { label: "Purchase cost (£)", kind: "money" },
  warranty_end: { label: "Warranty ends", kind: "date" },
  user: { label: "Assigned to", kind: "person", ph: "Start typing a name…" },
  email: { label: "Their email" },
  status: { label: "Status", kind: "select", list: "statuses" },
  location: { label: "Location", kind: "suggest", list: "locations" },
  room: { label: "Floor / room", kind: "suggest" },
  os: { label: "Operating system", kind: "suggest" },
  cpu: { label: "Processor", kind: "suggest", wide: true },
  ram: { label: "RAM", kind: "suggest" },
  storage: { label: "Storage", kind: "suggest" },
  licence: { label: "Microsoft 365 licence", kind: "suggest", list: "licences" },
  condition: { label: "Condition", kind: "select", list: "conditions", blank: true },
  pat_date: { label: "Last PAT test", kind: "date" },
  pat_due: { label: "Next PAT test due", kind: "date" },
  service_date: { label: "Last service", kind: "date" },
  service_due: { label: "Next service due", kind: "date" },
  contractor: { label: "Maintenance contractor", kind: "suggest" },
  linked: { label: "Linked to", kind: "asset", wide: true },
  notes: { label: "Notes", kind: "textarea" },
};
const SECTIONS = {
  computer: [["Device", ["make", "model", "serial", "device_name"]], ["Specification", ["os", "cpu", "ram", "storage", "licence", "mac", "account"]]],
  mobile: [["Device", ["make", "model", "serial", "imei"]], ["Specification", ["os", "storage", "account", "licence"]]],
  sim: [["SIM and contract", ["phone_number", "network", "sim_number", "plan", "monthly_cost", "contract_end", "linked"]]],
  printer: [["Device", ["make", "model", "serial", "device_name"]], ["Network", ["ip", "mac"]], ["Maintenance", ["contractor", "service_date", "service_due"]]],
  network: [["Device", ["make", "model", "serial", "device_name"]], ["Network", ["ip", "mac"]], ["Maintenance", ["contractor", "service_date", "service_due"]]],
  deskphone: [["Device", ["make", "model", "serial", "mac"]], ["Line", ["device_name", "phone_number", "linked"]]],
  line: [["Service and contract", ["make", "model", "plan", "monthly_cost", "contract_end", "account", "linked"]], ["Network", ["ip"]]],
  other: [["Device", ["make", "model", "serial", "linked"]]],
};
const WHO = ["Who and where", ["user", "email", "status", "location", "room", "condition"]];
const PURCHASE = ["Purchase", ["purchase_date", "supplier", "cost", "warranty_end"]];
const PAT = ["Safety (PAT)", ["pat_date", "pat_due"]];

function sectionsFor(type) {
  const p = profile(type), own = SECTIONS[p];
  const out = [own[0], WHO, ...own.slice(1)];
  if (p !== "sim") out.push(PURCHASE);
  if (!["sim", "mobile", "line", "deskphone"].includes(p)) out.push(PAT);
  return out;
}
const linkedLabel = (type) => (profile(type) === "sim" ? "In which phone or tablet" : profile(type) === "deskphone" ? "Phone system" : "Used with");
// a field's name for this kind of asset (a desk phone's device name is its extension)
function fieldLabel(key, type) {
  const p = profile(type);
  if (key === "linked") return linkedLabel(type);
  if (key === "make" && p === "line") return "Provider";
  if (p === "deskphone" && key === "device_name") return "Extension";
  if (p === "deskphone" && key === "phone_number") return "Direct line";
  return A_FIELDS[key].label;
}

const SPARE = ["Spare", "In Storage"], REPAIR = ["Sent for Repair", "Damaged"];
const PERSONAL = ["Laptop", "Mobile Phone", "Tablet"];  // given to one person, not shared
// kit that stays at a site and is shared, not given to a person: these start as "at a site" on new assets.
// Any asset can be site kit, though (the reception PC, the CCTV monitor): status Assigned with no person.
const SITE_TYPES = ["Printer", "Router", "Switch", "Access Point", "Server", "TV", "Display", "AV System", "Franking Machine", "Doorbell",
                    "Internet Line", "Phone System"];
const isSiteType = (type) => SITE_TYPES.includes(type);
const atSite = (a) => a.status === "Assigned" && !a.user;  // in use, in place at its location, nobody's own
const siteText = (a) => [a.room, a.location].filter(Boolean).join(", ") || "location not set";
const siteAvatar = (cls = "") => `<span class="avatar none site ${cls}">${ICON.site}</span>`;

/* ---------------------------------------------------------------- data helpers */

function applyAssetState(state) {
  if (!state.assets) return;
  S.assets = state.assets;
  S.history = state.history || [];
  S.assetLists = state.asset_lists || {};
  S.assetFields = state.asset_fields || [];
  S.assetPrefix = state.asset_prefix || S.assetPrefix;
  S.inactive = state.inactive_statuses || [];
  S.eventKinds = state.event_kinds || [];
  if (state.people_groups) S.peopleGroups = state.people_groups;
}

const isCurrent = (a) => !S.inactive.includes(a.status);
const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
function normId(id) {
  const n = parseInt(String(id || "").replace(/\D/g, ""), 10);
  return n ? `${S.assetPrefix}${String(n).padStart(4, "0")}` : "";
}
function idIn(text) {
  const m = String(text || "").match(new RegExp(reEsc(S.assetPrefix) + "\\d+", "i"));
  return m ? normId(m[0]) : "";
}
function assetById(id) { const k = normId(id); return k ? S.assets.find((a) => a.id === k) : undefined; }
function sameDevice(x, y) { const a = idIn(x), b = idIn(y); return a || b ? a === b : x === y; }
function ticketsFor(a) { return S.tickets.filter((t) => idIn(t.asset) === a.id); }

function assetTitle(a) {
  if (profile(a.type) === "sim") return a.phone_number || [a.network, "SIM"].filter(Boolean).join(" ") || "SIM card";
  let mm = [a.make, a.model].filter(Boolean).join(" ");
  if (a.make && a.model && a.model.toLowerCase().startsWith(a.make.toLowerCase())) mm = a.model;  // not "HP HP Pavilion"
  return mm || a.type || "Asset";
}
const assetLabel = (a) => `${a.id} · ${assetTitle(a)}`;  // what a ticket stores as its device
function identText(a) {
  if (profile(a.type) === "deskphone" && a.device_name) return `Ext ${a.device_name}`;
  if (a.serial) return `S/N ${a.serial}`;
  if (a.imei) return `IMEI ${a.imei.split(/[\s&,/]+/)[0]}`;
  if (a.sim_number) return `ICCID …${a.sim_number.slice(-6)}`;
  return "";
}
function typeIcon(type, size = "") {
  const p = profile(type);
  return `<span class="ticon t-${p} ${size}" title="${esc(type || "")}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${TYPE_SVG[TYPE_ICON_OF[type] || "other"]}</svg></span>`;
}
function typePlural(type, n) {
  const one = { "Mobile Phone": "phone", "SIM Card": "SIM", "Access Point": "access point", Other: "other item" }[type] || String(type || "item").toLowerCase();
  if (n === 1) return `1 ${one}`;
  return `${n} ${/(ch|sh|s|x)$/.test(one) ? one + "es" : one + "s"}`;
}
function typeSummary(list, max = 4) {
  const m = new Map();
  for (const a of list) m.set(a.type, (m.get(a.type) || 0) + 1);
  const parts = [...m.entries()].sort((a, b) => b[1] - a[1]).map(([t, n]) => typePlural(t, n));
  return parts.length > max ? parts.slice(0, max).join(", ") + "…" : parts.join(", ");
}
function aStatusClass(s) {
  if (s === "Assigned") return "a-on";
  if (REPAIR.includes(s)) return "a-repair";
  if (S.inactive.includes(s)) return "a-off";
  return "a-spare";
}
function aBadge(s, a = null) {
  // site kit is "Assigned" in the data (in use) but shows as "At site", as nobody has it
  if (a && atSite(a)) return `<span class="badge a-on" title="Assigned: shared kit, kept at ${esc(siteText(a))}">At site</span>`;
  return `<span class="badge ${aStatusClass(s)}" title="${esc(s)}">${esc(s || "No status")}</span>`;
}
// who has it, for a list: the person, or the site for shared kit
function holderText(a) { return a.user || (atSite(a) ? `Shared: ${siteText(a)}` : ""); }
function money(v) { const n = parseFloat(v); return isNaN(n) ? "" : `£${n.toLocaleString("en-GB", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`; }
const daysTo = (iso) => daysBetween(today(), toDate(iso));
function inDays(d) { return d === 0 ? "today" : d === 1 ? "tomorrow" : d < 0 ? `${plural(-d, "day")} ago` : `in ${plural(d, "day")}`; }
function ageText(iso) {
  const days = daysBetween(toDate(iso), today());
  if (days < 0) return "—";
  if (days < 365) { const m = Math.max(0, Math.round(days / 30.4)); return m < 1 ? "Under a month" : plural(m, "month"); }
  const y = days / 365.25;
  return `${y < 10 ? y.toFixed(1).replace(/\.0$/, "") : Math.round(y)} years`;
}
function fmtWhen(when) {
  const [d, t] = String(when || "").split(" ");
  return d ? `${fmtDate(d, true)}${t ? ` at ${t}` : ""}` : "";
}
function labelOfHeader(header) {
  const k = (S.assetFields.find(([, h]) => h === header) || [])[0];
  return k && A_FIELDS[k] ? A_FIELDS[k].label.replace(/ \(£\)$/, "") : header;
}

/* what needs doing (dates), and what's missing or contradictory (tidy up) */
function assetAlerts(a) {
  if (!isCurrent(a)) return [];
  const out = [];
  const check = (iso, soon, late, upcoming, days) => {
    if (!iso) return;
    const d = daysTo(iso);
    if (d < 0) out.push({ late: true, text: late(d) });
    else if (d <= days) out.push({ text: upcoming(d) });
  };
  check(a.pat_due, null, () => `PAT test overdue (was due ${fmtDate(a.pat_due, true)})`, (d) => `PAT test due ${inDays(d)}`, 30);
  check(a.service_due, null, () => `Service overdue (was due ${fmtDate(a.service_due, true)})`, (d) => `Service due ${inDays(d)}`, 30);
  check(a.contract_end, null, () => `Contract ended ${fmtDate(a.contract_end, true)}`, (d) => `Contract ends ${inDays(d)}`, 60);
  if (a.warranty_end) { const d = daysTo(a.warranty_end); if (d >= 0 && d <= 60) out.push({ text: `Warranty ends ${inDays(d)}` }); }
  if (a.status === "Sent for Repair") out.push({ text: "Away for repair" });
  if (a.status === "Damaged") out.push({ text: "Damaged: repair or retire it" });
  return out;
}
function assetTidy(a) {
  if (!isCurrent(a)) return [];
  const out = [], p = profile(a.type);
  if (a.user && SPARE.includes(a.status)) out.push(`${a.status} but still assigned to ${a.user}`);
  if (a.user && !SPARE.includes(a.status) && isFormer(a.user, a.email)) out.push(`Still with ${a.user}, who has left`);
  if (a.status === "Assigned" && !a.user && PERSONAL.includes(a.type)) out.push("Assigned, but not to anyone");
  if (["computer", "mobile", "printer", "network"].includes(p) && !a.serial && !a.imei) out.push("No serial number");
  if (p === "sim" && !a.phone_number) out.push("No phone number");
  if (p !== "sim" && !a.location) out.push("No location");
  return out;
}

/* ---------------------------------------------------------------- people */

const NOT_A_PERSON = /^(-+|n\/?a|none|unknown|tbc|\?+)$/i;
const personKey = (name) => String(name || "").trim().toLowerCase();
function peopleIndex() {
  const map = new Map();
  const get = (name) => {
    const k = personKey(name);
    if (!k || NOT_A_PERSON.test(k)) return null;
    if (!map.has(k)) map.set(k, { key: k, name: String(name).trim(), email: "", assets: [], tickets: [] });
    return map.get(k);
  };
  for (const a of S.assets) {
    if (!a.user || !isCurrent(a)) continue;
    const p = get(a.user);
    if (p) { p.assets.push(a); if (a.email && !p.email) p.email = a.email; }
  }
  for (const t of S.tickets) { const p = get(t.staff); if (p) p.tickets.push(t); }
  return map;
}
/* who a name is: current staff, former staff, a team or shared item (Finance Team, Office Mobile), or external
   (a managed supplier or contractor). Set on the person's sheet; until then it's a guess from their email and name. */
const PERSON_GROUPS = [["staff", "Staff"], ["former", "Former staff"], ["team", "Teams & shared"], ["external", "External"]];
const groupLabel = (g) => (PERSON_GROUPS.find(([k]) => k === g) || [, "Staff"])[1];
function personGroup(name, email = "") {
  const key = personKey(name);
  const set = (S.peopleGroups || {})[key];
  if (set) return set;
  if (/@example\.org$/i.test(email || "")) return "staff";
  if (/\b(team|office|mobile|reception|room)\b/i.test(name)) return "team";
  const firms = new Set(S.assets.flatMap((a) => [a.supplier, a.contractor]).filter(Boolean).map(personKey));
  if (firms.has(key) || /\(.+\)/.test(name)) return "external";
  return "staff";
}
const isFormer = (name, email) => !!name && personGroup(name, email) === "former";

function kitNote(staff) {
  const p = peopleIndex().get(personKey(staff));
  return p?.assets.length ? ` · <button class="link" data-open-person="${esc(p.name)}">${plural(p.assets.length, "device")}</button>` : "";
}
function assetLinkHtml(text) {
  const a = assetById(idIn(text));
  return a ? `<button class="link" data-open-asset="${a.id}" title="Open ${a.id}">${esc(text)}</button>` : esc(text);
}
function ticketAssetChoices(staff) {
  // for the ticket form: the requester's devices first, then the register, then devices typed on old tickets
  const key = personKey(staff), mine = [], rest = [];
  for (const a of S.assets) {
    if (!isCurrent(a)) continue;
    const item = { value: assetLabel(a), search: `${assetLabel(a)} · ${a.user} · ${a.type} · ${a.serial} · ${a.room}`,
                   icon: typeIcon(a.type, "sm"), meta: a.user || a.room || a.location || a.status };
    (key && personKey(a.user) === key ? mine : rest).push(item);
  }
  const counts = new Map();
  for (const t of S.tickets) if (t.asset && !idIn(t.asset)) counts.set(t.asset, (counts.get(t.asset) || 0) + 1);
  const typed = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([value, n]) => ({ value, meta: plural(n, "ticket") }));
  return [...mine, ...rest, ...typed];
}

/* ---------------------------------------------------------------- assets page */

const A_VIEWS = [
  ["current", "Current", isCurrent],
  ["inuse", "In use", (a) => a.status === "Assigned"],
  ["site", "At sites", atSite],
  ["spare", "Spare", (a) => SPARE.includes(a.status)],
  ["repair", "Repair", (a) => REPAIR.includes(a.status)],
  ["gone", "Retired", (a) => !isCurrent(a)],
  ["attention", "Needs attention", (a) => assetAlerts(a).length > 0],
  ["tidy", "Tidy up", (a) => assetTidy(a).length > 0],
];

function buildAssetsPage() {
  $("#page-assets").innerHTML = `
    <div class="page-head">
      <div><div class="eyebrow">IT asset register</div><h1>Assets</h1><div class="sub" id="a-sub"></div></div>
      <div class="actions">
        <button class="btn" id="a-pcinfo" title="Fill in PC details collected by Collect PC info.bat">${ICON.device} Import PC info</button>
        <button class="btn" id="a-labels" title="Sticky labels for Avery L7163 sheets">${ICON.tag} Labels</button>
        <button class="btn" id="a-report">${ICON.report} Register (PDF)</button>
        <button class="btn primary" id="a-new">${ICON.plus} New asset <span class="kbd">N</span></button>
      </div>
    </div>
    <div class="conflicts-box"></div>
    <div class="kpis" id="a-kpis"></div>
    <div class="card">
      <div class="toolbar">
        <div class="tabs" id="a-tabs"></div>
        <select class="select" id="a-type"></select>
        <select class="select" id="a-loc"></select>
        <div class="search">${ICON.search}<input class="input" id="a-search" placeholder="Search assets, people, serials…" autocomplete="off" spellcheck="false"><span class="kbd">/</span></div>
      </div>
      <div class="filter-note hidden" id="a-note"></div>
      <table class="tickets assets">
        <colgroup><col class="col-aid"><col><col class="col-who"><col class="col-status"><col class="col-loc"></colgroup>
        <thead><tr><th data-asort="id">Asset</th><th data-asort="device">Device</th><th data-asort="user">Assigned to</th>
          <th data-asort="status">Status</th><th data-asort="location">Location</th></tr></thead>
        <tbody id="a-rows"></tbody>
      </table>
      <div id="a-empty"></div>
      <div class="table-foot" id="a-foot"></div>
    </div>`;
  $("#a-new").onclick = () => openAssetForm();
  $("#a-report").onclick = () => openReport("assets");
  $("#a-labels").onclick = () => openLabels();
  $("#a-pcinfo").onclick = openPcImport;
  $("#a-type").onchange = (e) => { S.aType = e.target.value; renderAssets(); };
  $("#a-loc").onchange = (e) => { S.aLoc = e.target.value; renderAssets(); };
  $("#a-search").oninput = (e) => { S.aQ = e.target.value; renderAssets(); };
  $("#a-search").onkeydown = (e) => { if (e.key === "Escape" && S.aQ) { e.stopPropagation(); clearAssetSearches(); } };
  $$("th[data-asort]").forEach((th) => th.onclick = () => {
    const k = th.dataset.asort;
    if (S.aSort.key === k) S.aSort.dir *= -1; else S.aSort = { key: k, dir: 1 };
    renderAssets();
  });
  $("#a-rows").onclick = (e) => { const tr = e.target.closest("tr[data-id]"); if (tr) openAssetDrawer(tr.dataset.id); };
}

function clearAssetSearches() {
  if (S.page === "assets" && S.aQ) { S.aQ = ""; $("#a-search").value = ""; renderAssets(); }
  if (S.page === "people" && S.pQ) { S.pQ = ""; $("#p-search").value = ""; renderPeople(); }
}
function clearAssetFilters() {
  S.aQ = ""; S.aType = ""; S.aLoc = ""; S.aView = "current";
  $("#a-search").value = "";
  renderAssets();
}

function assetsFiltered({ ignoreView = false } = {}) {
  const words = S.aQ.toLowerCase().split(/\s+/).filter(Boolean);
  const view = A_VIEWS.find(([k]) => k === S.aView) || A_VIEWS[0];
  return S.assets.filter((a) => {
    if (!ignoreView && !view[2](a)) return false;
    if (S.aType && a.type !== S.aType) return false;
    if (S.aLoc && a.location !== S.aLoc) return false;
    if (!words.length) return true;
    const hay = [a.id, a.type, a.make, a.model, a.serial, a.imei, a.phone_number, a.sim_number, a.network, a.user, a.email,
                 a.location, a.room, a.notes, a.device_name, a.os, a.supplier, a.status, a.ip, a.mac].join(" ").toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}

const A_SORTS = {
  id: (a) => normId(a.id),
  device: (a) => `${a.type} ${assetTitle(a)}`.toLowerCase(),
  user: (a) => (a.user || (atSite(a) ? `￾ ${siteText(a)}` : "￿")).toLowerCase(),  // people, then site kit, then nobody
  status: (a) => { const i = (S.assetLists.statuses || []).indexOf(a.status); return String(i < 0 ? 99 : i).padStart(2, "0"); },
  location: (a) => `${a.location || "￿"} ${a.room}`.toLowerCase(),
};

function renderAssets() {
  updateNav();
  const cur = S.assets.filter(isCurrent);
  $("#a-sub").innerHTML = cur.length ? `<b>${plural(cur.length, "current asset")}</b> · ${esc(typeSummary(cur))}` : "Nothing in the register yet.";
  renderAssetKpis(cur);
  renderConflicts();

  const base = assetsFiltered({ ignoreView: true });
  const tabs = A_VIEWS.filter(([k, , f]) => ["current", "inuse", "site", "spare"].includes(k) || S.aView === k || base.some(f));
  $("#a-tabs").innerHTML = tabs.map(([k, label, f]) => `<button class="tab ${S.aView === k ? "on" : ""} ${k === "tidy" || k === "attention" ? "warn" : ""}" data-v="${k}">${label} <span class="n">${base.filter(f).length}</span></button>`).join("");
  $$("#a-tabs .tab").forEach((b) => b.onclick = () => { S.aView = b.dataset.v; renderAssets(); });

  const counted = (key) => { const m = new Map(); for (const a of S.assets) if (a[key]) m.set(a[key], (m.get(a[key]) || 0) + 1); return m; };
  const types = counted("type"), locs = counted("location");
  const typeNames = [...new Set([...(S.assetLists.types || []).filter((t) => types.has(t)), ...types.keys()])];
  $("#a-type").innerHTML = `<option value="">All types</option>` + typeNames.map((t) => `<option value="${esc(t)}" ${t === S.aType ? "selected" : ""}>${esc(t)} (${types.get(t)})</option>`).join("");
  const locNames = [...new Set([...(S.assetLists.locations || []).filter((l) => locs.has(l)), ...locs.keys()])];
  $("#a-loc").innerHTML = `<option value="">All locations</option>` + locNames.map((l) => `<option value="${esc(l)}" ${l === S.aLoc ? "selected" : ""}>${esc(l)}</option>`).join("");

  $$("th[data-asort]").forEach((th) => {
    const on = th.dataset.asort === S.aSort.key;
    th.innerHTML = th.textContent.replace(/[↑↓]/g, "").trim() + (on ? `<span class="arrow">${S.aSort.dir > 0 ? "↑" : "↓"}</span>` : "");
  });
  const key = A_SORTS[S.aSort.key] || A_SORTS.id;
  const list = assetsFiltered().sort((x, y) => { const a = key(x), b = key(y); return (a < b ? -1 : a > b ? 1 : 0) * S.aSort.dir || (x.id < y.id ? -1 : 1); });
  $("#a-rows").innerHTML = list.map(assetRowHtml).join("");

  const filtersOn = S.aQ || S.aType || S.aLoc;
  const note = $("#a-note");
  note.classList.toggle("hidden", !filtersOn);
  if (filtersOn) {
    note.innerHTML = `Showing ${list.length} of ${S.assets.length} assets <button class="link" id="a-clear">Clear filters</button>`
      + (list.length ? ` · <button class="link" id="a-export">Export these to Excel</button>` : "");
    $("#a-clear").onclick = clearAssetFilters;
    if ($("#a-export")) $("#a-export").onclick = () => exportAssets(list.map((a) => a.id));
  }
  $("#a-empty").innerHTML = list.length ? "" : `
    <div class="empty">${S.assets.length ? ICON.search : ICON.device}
      <h3>${S.assets.length ? (S.aView === "attention" ? "Nothing needs attention" : S.aView === "tidy" ? "Nothing to tidy up" : "No assets match") : "No assets yet"}</h3>
      <div>${S.assets.length ? (S.aView === "attention" || S.aView === "tidy" ? "All caught up." : "Try a different search or clear the filters.") : "Press N to add the first one."}</div>
    </div>`;
  $("#a-foot").innerHTML = `<span>${plural(list.length, "asset")}</span><span>Click an asset to open it · N new asset · / search</span>`;
  markAssetSelected();
}

function renderAssetKpis(cur) {
  const inUse = cur.filter((a) => a.status === "Assigned");
  const spare = cur.filter((a) => SPARE.includes(a.status));
  const att = cur.filter((a) => assetAlerts(a).length);
  const late = att.filter((a) => assetAlerts(a).some((x) => x.late)).length;
  const sims = cur.filter((a) => profile(a.type) === "sim");
  const monthly = sims.reduce((s, a) => s + (parseFloat(a.monthly_cost) || 0), 0);
  const holders = new Set(inUse.map((a) => personKey(a.user)).filter(Boolean)).size;
  const shared = inUse.filter(atSite).length;
  const inUseFoot = [holders ? `${plural(holders, "person").replace("persons", "people")}` : "", shared ? `${shared} shared at sites` : ""].filter(Boolean).join(" · ");
  $("#a-kpis").innerHTML = `
    <button class="kpi ${S.aView === "inuse" ? "on" : ""}" data-v="inuse">
      <div class="kpi-label"><span class="dot" style="background:var(--done-dot)"></span>In use</div>
      <div class="kpi-value">${inUse.length}</div>
      <div class="kpi-foot">${inUseFoot ? (holders ? `with ${inUseFoot}` : inUseFoot) : "nothing handed out"}</div>
    </button>
    <button class="kpi ${S.aView === "spare" ? "on" : ""}" data-v="spare">
      <div class="kpi-label"><span class="dot" style="background:var(--brand)"></span>Spare to hand out</div>
      <div class="kpi-value">${spare.length}</div>
      <div class="kpi-foot"><span>${spare.length ? esc(typeSummary(spare, 3)) : "nothing spare"}</span></div>
    </button>
    <button class="kpi ${S.aView === "attention" ? "on" : ""}" data-v="attention">
      <div class="kpi-label"><span class="dot" style="background:${late ? "#ff3b30" : "var(--pending-dot)"}"></span>Needs attention</div>
      <div class="kpi-value">${att.length}</div>
      <div class="kpi-foot">${late ? `<span class="late">${late} overdue</span>&nbsp;· ` : ""}warranties, PAT tests, contracts</div>
    </button>
    <div class="kpi">
      <div class="kpi-label"><span class="dot" style="background:var(--waiting-dot)"></span>Mobile lines</div>
      <div class="kpi-value">${sims.length}</div>
      <div class="kpi-foot">${monthly ? `${money(monthly.toFixed(2))} a month` : sims.length ? "add monthly costs to see the total" : "add SIM cards to track numbers and contracts"}</div>
    </div>`;
  $$("#a-kpis button.kpi").forEach((b) => b.onclick = () => { S.aView = S.aView === b.dataset.v ? "current" : b.dataset.v; renderAssets(); });
}

function assetRowHtml(a) {
  const sub = [esc(a.type)];
  const ident = identText(a);
  if (ident) sub.push(esc(ident));
  const into = a.linked ? assetById(a.linked) : null;
  if (into) sub.push(profile(a.type) === "sim" ? `in ${esc(assetTitle(into))}` : `with ${esc(into.id)}`);
  const sims = S.assets.filter((x) => x.linked === a.id && profile(x.type) === "sim");
  if (sims.length) sub.push(`SIM ${esc(sims.map((x) => x.phone_number || x.id).join(", "))}`);
  const n = ticketsFor(a).length;
  if (n) sub.push(plural(n, "ticket"));
  for (const al of assetAlerts(a)) sub.push(`<span class="${al.late ? "late" : "soon"}">${esc(al.text)}</span>`);
  if (S.aView === "tidy") sub.push(`<span class="late">${esc(assetTidy(a).join(", "))}</span>`);
  return `<tr data-id="${a.id}">
    <td><span class="tid">${a.id}</span></td>
    <td><div class="dev">${typeIcon(a.type)}<div class="dev-text"><div class="issue-title" title="${esc(assetTitle(a))}">${esc(assetTitle(a))}</div>
      <div class="issue-sub">${sub.join('<span class="sep"></span>')}</div></div></div></td>
    <td>${a.user ? `<div class="who">${avatar(a.user)}<span>${esc(a.user)}</span></div>`
      : atSite(a) ? `<div class="who" title="Shared kit, kept at the site">${siteAvatar("sm")}<div><span class="site-name">Shared</span><small>${esc(a.room || a.location || "location not set")}</small></div></div>`
      : `<span class="dim">—</span>`}</td>
    <td>${aBadge(a.status, a)}</td>
    <td class="when">${esc(a.location || "—")}<small>${esc(a.room || "")}</small></td>
  </tr>`;
}

function markAssetSelected() { $$("#a-rows tr").forEach((tr) => tr.classList.toggle("sel", tr.dataset.id === S.selAsset)); }

function updateAssetNav() {
  const cur = S.assets.filter(isCurrent);
  $("#nav-assets").textContent = cur.length || "";
  const att = cur.filter((a) => assetAlerts(a).length);
  const el = $("#nav-attention");
  el.textContent = att.length || "";
  el.classList.toggle("alert", att.length > 0);
  el.classList.toggle("late", att.some((a) => assetAlerts(a).some((x) => x.late)));
  $("#nav-people").textContent = peopleIndex().size || "";
}

function startupAssetToast() {
  const late = S.assets.filter((a) => assetAlerts(a).some((x) => x.late)).length;
  if (late) toast(`${plural(late, "asset")} overdue for a PAT test, service or contract renewal`, {
    err: true, action: { label: "Show", fn: () => { S.aView = "attention"; showPage("assets"); } } });
}

/* ---------------------------------------------------------------- asset side sheet */

function factHtml(key, a) {
  const f = A_FIELDS[key], v = a[key];
  if (!v) return "";
  let shown = esc(v), cls = f.mono ? "mono" : "";
  if (f.kind === "date") {
    shown = esc(fmtDate(v, true));
    const d = daysTo(v);
    if (["pat_due", "service_due", "contract_end", "warranty_end"].includes(key) && d >= 0 && d <= 400) shown += ` <span class="dim">(${inDays(d)})</span>`;
    if (["pat_due", "service_due", "contract_end"].includes(key) && d < 0) shown += ` <span class="late">(overdue)</span>`;
  }
  if (f.kind === "money") shown = esc(money(v)) + (key === "monthly_cost" ? " a month" : "");
  if (key === "email") shown = `<a class="link" href="mailto:${esc(v)}">${esc(v)}</a>`;
  if (key === "linked") { const t = assetById(v); shown = t ? `<button class="link" data-open-asset="${t.id}">${esc(assetLabel(t))}</button>` : esc(v); }
  const label = fieldLabel(key, a.type).replace(/ \(£\)$/, "");
  return `<div class="fact ${String(v).length > 30 ? "wide" : ""}"><dt>${esc(label)}</dt><dd class="${cls}">${shown}</dd></div>`;
}

function historyHtml(entries, { withAsset = false } = {}) {
  // newest first; the field changes of one save show together
  const sorted = [...entries].sort((x, y) => y.when.localeCompare(x.when));
  const groups = [];
  for (const h of sorted) {
    const last = groups[groups.length - 1];
    if (last && h.kind === "Changed" && last.kind === "Changed" && last.when === h.when && last.asset === h.asset) last.items.push(h);
    else groups.push({ kind: h.kind, when: h.when, asset: h.asset, items: [h] });
  }
  if (!groups.length) return `<div class="prose placeholder small">Nothing yet.</div>`;
  const by = (h) => (withAsset ? ` · <button class="link" data-open-asset="${esc(h.asset)}">${esc(h.asset)}</button>` : "");
  return `<ul class="timeline">${groups.map((g) => {
    const h = g.items[0];
    let cls = "", t1 = "", t3 = "";
    if (g.kind === "Added") { cls = "done"; t1 = "Added to the register"; t3 = h.details; }
    else if (g.kind === "Deleted") { t1 = "Deleted"; t3 = h.details; }
    else if (g.kind === "Assigned") {
      cls = "assign";
      // taken off a person with the status left at Assigned: it became shared kit at the site, not returned
      const toSite = !h.new && !entries.some((e) => e.asset === h.asset && e.when === h.when && e.kind === "Status");
      t1 = !h.old ? `Given to ${h.new}` : !h.new ? (toSite ? `Moved from ${h.old} to shared use at the site` : `Returned by ${h.old}`) : `Moved from ${h.old} to ${h.new}`;
      t3 = h.details;
    } else if (g.kind === "Status") { t1 = `Status: ${h.old || "—"} → ${h.new || "—"}`; cls = REPAIR.includes(h.new) ? "open" : ""; }
    else if (g.kind === "Changed") {
      t1 = g.items.length === 1 ? `${labelOfHeader(h.field)} changed` : "Details changed";
      t3 = g.items.map((x) => `${labelOfHeader(x.field)}: ${x.old || "—"} → ${x.new || "—"}`).join("\n");
    } else {
      cls = g.kind === "Repair" ? "open" : g.kind === "Note" ? "" : "done";
      t1 = `${g.kind}${h.cost ? ` · ${money(h.cost)}` : ""}${h.supplier ? ` · ${h.supplier}` : ""}`;
      t3 = h.details;
    }
    const removable = S.eventKinds.includes(g.kind) && !withAsset;
    return `<li class="${cls}"><div class="t1">${esc(t1)}${removable ? ` <button class="link tl-remove" data-h="${esc(JSON.stringify([h.when, h.asset, h.kind, h.details]))}" title="Remove this entry">remove</button>` : ""}</div>
      <div class="t2">${esc(fmtWhen(h.when))}${by(h)}</div>${t3 ? `<div class="t3">${esc(t3.length > 600 ? t3.slice(0, 600) + "…" : t3)}</div>` : ""}</li>`;
  }).join("")}</ul>`;
}

function ticketListHtml(list, max = 5) {
  if (!list.length) return "";
  return `<div class="kit">${list.slice(0, max).map((h) => `
    <button class="kit-row" data-n="${h.number}"><span class="tid">${ref(h.number)}</span>
      <span class="kt"><span class="kt1">${esc(h.issue)}</span></span>${badge(h.status)}<span class="meta">${esc(fmtDate(h.date_logged))}</span></button>`).join("")}</div>
    ${list.length > max ? `<div class="more dim">and ${plural(list.length - max, "more")}</div>` : ""}`;
}
function kitListHtml(list) {
  return `<div class="kit">${list.map((a) => `
    <button class="kit-row" data-open-asset="${a.id}">${typeIcon(a.type, "sm")}
      <span class="kt"><span class="kt1">${esc(assetTitle(a))}</span><small>${esc([a.id, a.type, identText(a)].filter(Boolean).join(" · "))}</small></span>${aBadge(a.status, a)}</button>`).join("")}</div>`;
}

function openAssetDrawer(id) {
  const a = assetById(id);
  if (!a) return;
  S.selAsset = a.id;
  S.drawerKind = "asset";
  markAssetSelected();
  const alerts = assetAlerts(a), tidy = assetTidy(a);
  const newest = (x, y) => (y.date_logged || "").localeCompare(x.date_logged || "") || y.number - x.number;
  const tickets = ticketsFor(a).sort(newest);
  const linkedHere = S.assets.filter((x) => x.linked === a.id);
  const hist = S.history.filter((h) => h.asset === a.id);
  const others = a.user ? S.assets.filter((x) => personKey(x.user) === personKey(a.user) && x.id !== a.id && isCurrent(x)) : [];
  const siteMates = atSite(a) && a.location ? S.assets.filter((x) => x.id !== a.id && atSite(x) && x.location === a.location) : [];
  const sections = sectionsFor(a.type);
  const shownKeys = new Set(["user", "email", "status"]);
  let empty = 0;
  const sectionHtml = sections.map(([title, keys]) => {
    const facts = keys.filter((k) => !shownKeys.has(k)).map((k) => { if (!a[k]) empty++; return factHtml(k, a); }).join("");
    const extra = title === "Purchase" && a.purchase_date ? `<div class="fact"><dt>Age</dt><dd>${esc(ageText(a.purchase_date))}</dd></div>` : "";
    return facts || extra ? `<div class="section-label">${esc(title)}</div><dl class="facts tight">${facts}${extra}</dl>` : "";
  }).join("");

  const d = $("#drawer");
  d.innerHTML = `
    <div class="drawer-head">
      <span class="tid">${a.id}</span>${aBadge(a.status, a)}
      <button class="icon-btn" id="ad-label" title="Print a label">${ICON.tag}</button>
      <button class="icon-btn" id="ad-dup" title="New asset like this one">${ICON.copy}</button>
      <button class="icon-btn" id="ad-edit" title="Edit (E)">${ICON.edit}</button>
      <button class="icon-btn" id="ad-close" title="Close (Esc)">${ICON.x}</button>
    </div>
    <div class="drawer-body">
      ${alerts.map((x) => `<div class="notice ${x.late ? "" : "soft"}">${ICON.alert}<span><b>${esc(x.text)}</b></span>
        ${/PAT/.test(x.text) ? `<button class="btn sm" data-log="PAT test">Log PAT test</button>` : /Service/.test(x.text) ? `<button class="btn sm" data-log="Service">Log service</button>` : ""}</div>`).join("")}
      ${tidy.length ? `<div class="notice soft">${ICON.alert}<span><b>Needs tidy-up:</b> ${esc(tidy.join(", "))}.</span><button class="btn sm" id="ad-tidy">${ICON.edit} Fix</button></div>` : ""}
      <div class="drawer-title with-icon">${typeIcon(a.type, "lg")}<div><div>${esc(assetTitle(a))}</div>
        <div class="drawer-subtitle">${esc([a.type, profile(a.type) === "deskphone" ? "" : a.device_name, identText(a)].filter(Boolean).join(" · "))}</div></div></div>
      <div class="requester">
        ${a.user ? `${avatar(a.user, "lg")}<div><div class="name"><button class="link name-link" data-open-person="${esc(a.user)}" title="Their kit and tickets">${esc(a.user)}</button></div>
          <div class="hist">${a.email ? esc(a.email) : "No email"}${others.length ? ` · also has ${plural(others.length, "other device")}` : ""}</div></div>`
        : atSite(a) ? `${siteAvatar("lg")}<div><div class="name">Shared kit at ${a.location ? `<button class="link name-link" id="ad-site" title="Everything at ${esc(a.location)}">${esc(a.location)}</button>` : "a site (location not set)"}</div>
          <div class="hist">${a.room ? `${esc(a.room)} · ` : ""}not assigned to a person${siteMates.length ? ` · ${plural(siteMates.length, "other shared item")} there` : ""}</div></div>`
        : `<span class="avatar lg none">${ICON.user}</span><div><div class="name">Not assigned to anyone</div>
          <div class="hist">${esc([a.status, a.location, a.room].filter(Boolean).join(" · ") || "No location")}</div></div>`}
      </div>
      ${sectionHtml}
      ${empty ? `<div class="more dim">${plural(empty, "detail")} not filled in · <button class="link" id="ad-fill">Fill in</button></div>` : ""}
      ${linkedHere.length ? `<div class="section-label">${linkedHere.every((x) => profile(x.type) === "sim") ? "SIM card" : "Used with this"}</div>${kitListHtml(linkedHere)}` : ""}
      ${a.notes ? `<div class="section-label">Notes</div><div class="prose">${esc(a.notes)}</div>` : ""}
      <div class="section-label with-action">Tickets <button class="btn sm" id="ad-ticket">${ICON.plus} New ticket</button></div>
      ${tickets.length ? ticketListHtml(tickets) : `<div class="prose placeholder small">No tickets logged against this device. Pick it under Device / asset on a ticket and it shows here.</div>`}
      <div class="section-label with-action">History <button class="btn sm" id="ad-log">${ICON.wrench} Log repair / note</button></div>
      ${historyHtml(hist)}
    </div>
    <div class="drawer-foot">
      <button class="btn ghost danger" id="ad-delete" title="Delete this asset">Delete</button>
      <button class="btn" id="ad-assign">${ICON.swap} ${a.user ? "Reassign or return" : atSite(a) ? "Move or give to someone" : "Give to someone or a site"}</button>
      <button class="btn primary" id="ad-edit2">${ICON.edit} Edit</button>
    </div>`;

  $("#ad-close").onclick = closeDrawer;
  $("#ad-edit").onclick = $("#ad-edit2").onclick = () => openAssetForm(a);
  if ($("#ad-tidy")) $("#ad-tidy").onclick = () => openAssetForm(a);
  if ($("#ad-fill")) $("#ad-fill").onclick = () => openAssetForm(a);
  $("#ad-dup").onclick = () => openAssetForm(null, { copyFrom: a });
  $("#ad-label").onclick = () => openLabels([a.id]);
  $("#ad-assign").onclick = () => openAssignForm(a);
  if ($("#ad-site")) $("#ad-site").onclick = () => { closeDrawer(); S.aQ = ""; S.aType = ""; S.aLoc = a.location; S.aView = "site"; showPage("assets"); $("#a-search").value = ""; renderAssets(); };
  $("#ad-log").onclick = () => openEventForm(a);
  $$("[data-log]", d).forEach((b) => b.onclick = () => openEventForm(a, b.dataset.log));
  $("#ad-ticket").onclick = () => openForm(null, "new", { staff: a.user, asset: assetLabel(a) });
  $("#ad-delete").onclick = (e) => deleteAsset(a, e.currentTarget);
  $$(".kit-row[data-n]", d).forEach((b) => b.onclick = () => openDrawer(Number(b.dataset.n)));
  wireHistoryRemove(d, a.id);
  d.classList.add("show");
  $("#scrim").classList.add("show");
}

function wireHistoryRemove(root, reopenId) {
  $$(".tl-remove", root).forEach((b) => b.onclick = async () => {
    if (!b.classList.contains("armed")) { b.classList.add("armed"); b.textContent = "click again to remove"; setTimeout(() => { b.classList.remove("armed"); b.textContent = "remove"; }, 4000); return; }
    const [when, asset, kind, details] = JSON.parse(b.dataset.h);
    const res = await api().delete_asset_event(when, asset, kind, details);
    if (!res.ok) { toast(res.error, { err: true }); return; }
    applyState(res); renderCurrent(); openAssetDrawer(reopenId);
    toast(`${kind} entry removed`);
  });
}

let assetDeleteTimer = null;
async function deleteAsset(a, btn) {
  if (!btn.classList.contains("armed")) {
    btn.classList.add("armed");
    btn.textContent = `Click again to delete ${a.id}`;
    btn.title = "Usually better: Edit and set the status to Retired or Disposed, which keeps its history";
    clearTimeout(assetDeleteTimer);
    assetDeleteTimer = setTimeout(() => { btn.classList.remove("armed"); btn.textContent = "Delete"; }, 4000);
    return;
  }
  clearTimeout(assetDeleteTimer);
  btn.disabled = true;
  let res;
  try { res = await api().delete_asset(a.id); } catch (e) { res = { ok: false, error: String(e) }; }
  if (!res.ok) { btn.disabled = false; toast(res.error, { err: true }); return; }
  applyState(res);
  closeDrawer();
  S.selAsset = null;
  renderCurrent();
  toast(`${a.id} deleted`);
}

/* ---------------------------------------------------------------- asset form */

function suggestions(key) {
  const f = A_FIELDS[key], seen = new Map();
  for (const a of S.assets) if (a[key]) seen.set(a[key], (seen.get(a[key]) || 0) + 1);
  const listed = f.list ? S.assetLists[f.list] || [] : [];
  const values = [...new Set([...listed, ...[...seen.entries()].sort((a, b) => b[1] - a[1]).map(([v]) => v)])];
  return values.map((value) => ({ value, meta: seen.get(value) ? plural(seen.get(value), "asset") : "" }));
}
function peopleChoices() {
  const idx = peopleIndex();
  return [...idx.values()].filter((p) => !isFormer(p.name, p.email)).sort((a, b) => b.assets.length + b.tickets.length - a.assets.length - a.tickets.length || a.name.localeCompare(b.name))
    .map((p) => ({ value: p.name, email: p.email, meta: p.assets.length ? plural(p.assets.length, "device") : plural(p.tickets.length, "ticket") }));
}
function wirePersonCombo(input, emailInput) {
  combo(input, {
    items: peopleChoices,
    render: (x, hi) => `${avatar(x.value)}<span class="combo-text">${hi(x.value)}</span><span class="meta">${esc(x.meta)}</span>`,
    onPick: (v) => { const p = peopleIndex().get(personKey(v)); if (emailInput && p?.email && !emailInput.value.trim()) emailInput.value = p.email; },
  });
  if (emailInput) input.addEventListener("change", () => { const p = peopleIndex().get(personKey(input.value)); if (p?.email && !emailInput.value.trim()) emailInput.value = p.email; });
}

function fieldHtml(key, value, type) {
  const f = A_FIELDS[key], id = `af-${key}`;
  const label = fieldLabel(key, type);
  const v = key === "linked" && value && assetById(value) ? assetLabel(assetById(value)) : value || "";
  let input;
  if (f.kind === "date") input = `<input class="input" type="date" id="${id}" data-k="${key}" value="${esc(v)}">`;
  else if (f.kind === "select") {
    const opts = [...new Set([...(f.blank ? [""] : []), ...(S.assetLists[f.list] || []), ...(v ? [v] : [])])];
    input = `<select class="select" id="${id}" data-k="${key}">${opts.map((o) => `<option value="${esc(o)}" ${o === v ? "selected" : ""}>${esc(o || "—")}</option>`).join("")}</select>`;
  } else if (f.kind === "textarea") input = `<textarea class="input" rows="3" id="${id}" data-k="${key}" placeholder="Anything worth knowing about it">${esc(v)}</textarea>`;
  else {
    const attrs = `class="input ${f.mono ? "mono" : ""}" id="${id}" data-k="${key}" autocomplete="off" spellcheck="false" placeholder="${esc(f.ph || "")}" value="${esc(v)}"`;
    input = f.kind === "money" ? `<input ${attrs} inputmode="decimal">` : `<div class="combo"><input ${attrs}></div>`;
  }
  return `<div class="field ${f.wide ? "span2" : ""} ${key === "notes" ? "full" : ""}"><label for="${id}">${esc(label)}</label>${input}</div>`;
}

function blankAsset() { const a = {}; for (const [k] of S.assetFields) a[k] = ""; return a; }

function openAssetForm(asset = null, { copyFrom = null } = {}) {
  const isNew = !asset;
  let values;
  if (asset) values = { ...asset };
  else if (copyFrom) {
    // a second one of the same thing: keep what's shared, not what identifies it or who has it
    values = blankAsset();
    for (const k of ["type", "make", "model", "os", "cpu", "ram", "storage", "licence", "supplier", "purchase_date", "cost", "warranty_end",
                     "location", "network", "plan", "monthly_cost", "contract_end", "contractor", "condition"]) values[k] = copyFrom[k] || "";
    values.status = "Spare";
  } else {
    values = blankAsset();
    values.type = S.aType || "Laptop";
    values.status = "Spare";
    values.location = (S.assetLists.locations || [])[0] || "";
  }
  form = { kind: "asset", values, isNew, type: values.type, saving: false, warned: false, submit: submitAssetForm };
  const types = [...new Set([...(S.assetLists.types || []), ...(values.type ? [values.type] : [])])];
  const m = $("#modal");
  m.innerHTML = `
    <div class="modal-head"><h2>${isNew ? (copyFrom ? `New asset like ${esc(copyFrom.id)}` : "New asset") : `Edit ${esc(asset.id)}`}</h2>${!isNew ? aBadge(asset.status) : ""}
      <button class="icon-btn" id="m-close" title="Close (Esc)">${ICON.x}</button></div>
    <div class="modal-body">
      <div class="field"><label>What is it?</label>
        <div class="type-pick" id="af-types">${types.map((t) => `<button type="button" data-t="${esc(t)}" class="${t === values.type ? "on" : ""}">${typeIcon(t, "sm")}${esc(t)}</button>`).join("")}
          <button type="button" data-t="" class="other-type" title="A type that isn't in the list">${ICON.plus}New type…</button></div>
        <input class="input hidden" id="af-newtype" placeholder="Type a new kind of asset, e.g. Projector" autocomplete="off"></div>
      <div id="af-fields"></div>
      ${!isNew ? `<div class="field" style="margin-top:16px"><label for="af-note">What changed? <span class="opt">(optional, goes in the history)</span></label>
        <input class="input" id="af-note" autocomplete="off" placeholder="e.g. Screen replaced, moved to Regional Office"></div>` : ""}
      <div id="m-error"></div>
    </div>
    <div class="modal-foot">
      <span class="hint">Ctrl+Enter to save · only the type is required</span>
      <button class="btn ghost" id="m-cancel">Cancel</button>
      <button class="btn primary" id="m-save">${isNew ? `${ICON.plus} Add asset` : "Save changes"}</button>
    </div>`;
  m.classList.add("asset-form");
  $("#m-close").onclick = $("#m-cancel").onclick = closeForm;
  $("#m-save").onclick = submitAssetForm;
  $$("#af-types button").forEach((b) => b.onclick = () => {
    collectAsset();
    if (!b.dataset.t) { $("#af-newtype").classList.remove("hidden"); $("#af-newtype").focus(); return; }
    $("#af-newtype").classList.add("hidden");
    form.type = b.dataset.t;
    $$("#af-types button").forEach((x) => x.classList.toggle("on", x === b));
    renderAssetFields();
  });
  $("#af-newtype").oninput = (e) => { form.type = e.target.value.trim(); $$("#af-types button").forEach((x) => x.classList.remove("on")); renderAssetFields(); };
  renderAssetFields();
  form.snap = () => JSON.stringify([collectAsset(), form.type, $("#af-note")?.value || ""]);
  form.snapshot = form.snap();
  $(".modal-body").addEventListener("input", () => { if (form) form.warned = false; });
  $("#modal-wrap").classList.add("show");
  setTimeout(() => ($(isNew ? "#af-fields input" : "#af-fields input") || $("#m-save")).focus(), 30);
}

function renderAssetFields() {
  const type = form.type;
  const html = sectionsFor(type).map(([title, keys]) =>
    `<div class="form-section">${esc(title)}</div><div class="grid-3">${keys.map((k) => fieldHtml(k, form.values[k], type)).join("")}</div>`).join("")
    + `<div class="grid-3" style="margin-top:18px">${fieldHtml("notes", form.values.notes, type)}</div>`;
  $("#af-fields").innerHTML = html;
  for (const el of $$("#af-fields [data-k]")) {
    const k = el.dataset.k, f = A_FIELDS[k];
    if (f.kind === "suggest") combo(el, { items: () => suggestions(k), render: (x, hi) => `<span class="combo-text">${hi(x.value)}</span><span class="meta">${esc(x.meta)}</span>`, showOnFocus: !!f.list, limit: 30 });
    if (f.kind === "person") wirePersonCombo(el, $("#af-email"));
    if (f.kind === "asset") combo(el, {
      items: () => S.assets.filter((x) => isCurrent(x) && x.id !== form.values.id && (profile(type) !== "sim" || profile(x.type) === "mobile"))
        .map((x) => ({ value: assetLabel(x), search: `${assetLabel(x)} · ${x.user}`, icon: typeIcon(x.type, "sm"), meta: x.user || x.location })),
      render: (x, hi) => `${x.icon}<span class="combo-text">${hi(x.value)}</span><span class="meta">${esc(x.meta || "")}</span>`,
      showOnFocus: true, limit: 40,
    });
  }
  // giving it to someone makes it Assigned; clearing the name makes it Spare, except for site kit
  // (a router, printer, franking machine...), which stays Assigned: in use at its location, nobody's own
  const user = $("#af-user"), status = $("#af-status");
  if (!user || !status) return;
  const site = isSiteType(type);
  if (form.isNew && site && !user.value.trim() && status.value === "Spare" && !form.statusTouched) status.value = "Assigned";
  if (form.isNew && !site && !user.value.trim() && status.value === "Assigned" && !form.statusTouched) status.value = "Spare";
  status.addEventListener("change", () => { form.statusTouched = true; showSiteHelp(); });
  user.addEventListener("change", () => {
    if (user.value.trim() && SPARE.includes(status.value)) status.value = "Assigned";
    if (!user.value.trim() && status.value === "Assigned" && !site) status.value = "Spare";
    showSiteHelp();
  });
  user.closest(".field").insertAdjacentHTML("beforeend", `<div class="help" id="af-site-help"></div>`);
  const showSiteHelp = () => {
    const shared = status.value === "Assigned" && !user.value.trim();
    $("#af-site-help").textContent = shared ? "Blank: shared kit at the location below"
      : site && !user.value.trim() ? "Leave blank for shared kit, status Assigned" : "";
  };
  showSiteHelp();
}

function collectAsset() {
  if (!form || form.kind !== "asset") return {};
  for (const el of $$("#af-fields [data-k]")) form.values[el.dataset.k] = el.value;
  form.values.type = form.type;
  return { ...form.values };
}

async function submitAssetForm() {
  if (!form || form.kind !== "asset" || form.saving) return;
  const data = collectAsset();
  if (!data.type) { formError("Choose what kind of asset this is."); return; }
  const note = $("#af-note")?.value || "";
  form.saving = true;
  $$(".modal-foot .btn").forEach((b) => b.disabled = true);
  let res;
  try { res = await api().save_asset(data, note); } catch (e) { res = { ok: false, error: String(e) }; }
  if (form) form.saving = false;
  $$(".modal-foot .btn").forEach((b) => b.disabled = false);
  if (!res.ok) { formError(res.error); return; }
  const wasNew = form.isNew;
  applyState(res);
  closeForm();
  afterAssetSave(res.saved);
  toast(`${res.saved} ${wasNew ? "added" : "updated"}`, { action: { label: "View", fn: () => { showPage("assets"); openAssetDrawer(res.saved); } } });
}

function afterAssetSave(id) {
  S.selAsset = id;
  renderCurrent();
  if (S.page === "assets" && !$(`#a-rows tr[data-id="${id}"]`)) clearAssetFilters();
  $(`#a-rows tr[data-id="${id}"]`)?.scrollIntoView({ block: "nearest" });
  if (drawerOpen() && S.drawerKind === "person") reopenDrawer();
  else if (drawerOpen() || S.page === "assets") openAssetDrawer(id);
}

/* ---------------------------------------------------------------- give / return */

function openAssignForm(asset = null, person = "") {
  const a = asset;
  // "person": give it to someone; "site": shared kit put in place at a location (a router, printer, franking machine)
  const startMode = a && !person && (atSite(a) || (!a.user && isSiteType(a.type))) ? "site" : "person";
  form = { kind: "assign", mode: startMode, saving: false, warned: false, submit: () => submitAssign("give") };
  const m = $("#modal");
  const now = a ? (a.user ? ` · with ${esc(a.user)} now` : atSite(a) ? ` · shared at ${esc(siteText(a))} now` : ` · ${esc(a.status)}`) : "";
  m.innerHTML = `
    <div class="modal-head"><h2 id="g-title"></h2>
      <button class="icon-btn" id="m-close" title="Close (Esc)">${ICON.x}</button></div>
    <div class="modal-body">
      ${a ? `<div class="assign-what">${typeIcon(a.type)}<div><b>${esc(assetTitle(a))}</b><div class="dim">${esc([a.type, identText(a)].filter(Boolean).join(" · "))}${now}</div></div></div>`
          : `<div class="field"><label for="g-asset">Asset</label><div class="combo"><input class="input" id="g-asset" autocomplete="off" spellcheck="false" placeholder="Start typing: laptop, Dell, Asset-00…"></div>
             <div class="help">Spare and in-storage kit is listed first.</div></div>`}
      ${person ? "" : `<div class="field" style="margin-top:16px"><label>Who has it?</label>
        <div class="status-pick mode-pick" id="g-mode">
          <button type="button" data-v="person">${ICON.user} A person</button>
          <button type="button" data-v="site">${ICON.site} A site (shared, not anyone's own)</button></div></div>`}
      <div class="grid" style="margin-top:16px">
        <div class="field g-person"><label for="g-user">Give to</label><div class="combo"><input class="input" id="g-user" autocomplete="off" spellcheck="false" placeholder="Start typing a name…" value="${esc(person)}"></div></div>
        <div class="field g-person"><label for="g-email">Their email</label><input class="input" id="g-email" autocomplete="off" spellcheck="false" value="${esc(peopleIndex().get(personKey(person))?.email || "")}"></div>
        <div class="field"><label for="g-loc">Location</label><div class="combo"><input class="input" id="g-loc" autocomplete="off" value="${esc(a?.location || (S.assetLists.locations || [])[0] || "")}"></div></div>
        <div class="field"><label for="g-room">Floor / room <span class="opt">(optional)</span></label><div class="combo"><input class="input" id="g-room" autocomplete="off" value="${esc(a?.room || "")}"></div></div>
        <div class="field full"><label for="g-note">Note <span class="opt">(optional, goes in the history)</span></label><input class="input" id="g-note" autocomplete="off"></div>
      </div>
      <div id="m-error"></div>
    </div>
    <div class="modal-foot">
      <span class="hint">The change is kept in the asset's history</span>
      <button class="btn ghost" id="m-cancel">Cancel</button>
      ${a?.user || (a && atSite(a)) ? `<button class="btn" id="g-return" title="Take it back: nobody has it, status Spare">Return to spare</button>` : ""}
      <button class="btn primary" id="g-give"></button>
    </div>`;
  form.asset = a;
  const setMode = (mode) => {
    form.mode = mode;
    $$("#g-mode button").forEach((b) => b.classList.toggle("on", b.dataset.v === mode));
    $$(".g-person").forEach((el) => el.classList.toggle("hidden", mode === "site"));
    const site = mode === "site";
    $("#g-title").textContent = a
      ? (site ? (atSite(a) ? `Move ${a.id}` : `Put ${a.id} in place at a site`) : a.user ? `Reassign ${a.id}` : `Give ${a.id} to someone`)
      : site ? "Put an asset in place at a site" : `Give an asset to ${person || "someone"}`;
    $("#g-give").innerHTML = `${site ? ICON.site : ICON.swap} ${site ? (a && atSite(a) ? "Move it" : "Put it there") : a?.user ? "Move to them" : "Give to them"}`;
    $("#g-note").placeholder = site ? "e.g. Installed by contractor, moved to the 1st floor" : "e.g. New starter, replacing a broken laptop";
  };
  $$("#g-mode button").forEach((b) => b.onclick = () => { setMode(b.dataset.v); (b.dataset.v === "site" ? $("#g-loc") : $("#g-user")).focus(); });
  setMode(startMode);
  $("#m-close").onclick = $("#m-cancel").onclick = closeForm;
  $("#g-give").onclick = () => submitAssign("give");
  if ($("#g-return")) $("#g-return").onclick = () => submitAssign("return");
  wirePersonCombo($("#g-user"), $("#g-email"));
  combo($("#g-loc"), { items: () => suggestions("location"), render: (x, hi) => `<span class="combo-text">${hi(x.value)}</span>`, showOnFocus: true });
  combo($("#g-room"), {
    // rooms already used at the chosen location first
    items: () => { const loc = $("#g-loc").value.trim(); return suggestions("room").sort((x, y) => S.assets.some((z) => z.room === y.value && z.location === loc) - S.assets.some((z) => z.room === x.value && z.location === loc)); },
    render: (x, hi) => `<span class="combo-text">${hi(x.value)}</span>`, showOnFocus: true,
  });
  if (!a) combo($("#g-asset"), {
    items: () => S.assets.filter(isCurrent).sort((x, y) => (SPARE.includes(y.status) - SPARE.includes(x.status)) || (x.id < y.id ? -1 : 1))
      .map((x) => ({ value: assetLabel(x), search: `${assetLabel(x)} · ${x.type} · ${x.user} · ${x.serial}`, icon: typeIcon(x.type, "sm"), meta: holderText(x) || x.status })),
    render: (x, hi) => `${x.icon}<span class="combo-text">${hi(x.value)}</span><span class="meta">${esc(x.meta)}</span>`,
    showOnFocus: true, limit: 50,
    onPick: (v) => {
      const x = assetById(idIn(v));
      if (!x) return;
      $("#g-loc").value = x.location || $("#g-loc").value; $("#g-room").value = x.room || "";
      if (!person && isSiteType(x.type) && !x.user) setMode("site");
    },
  });
  form.snap = () => JSON.stringify($$("#modal input").map((i) => i.value));
  form.snapshot = form.snap();
  $(".modal-body").addEventListener("input", () => { if (form) form.warned = false; });
  $("#modal-wrap").classList.add("show");
  setTimeout(() => ($("#g-asset") || (person ? $("#g-note") : $("#g-user"))).focus(), 30);
}

async function submitAssign(mode) {
  if (!form || form.saving) return;
  const a = form.asset || assetById(idIn($("#g-asset")?.value));
  if (!a) { formError("Pick the asset from the list."); $("#g-asset")?.focus(); return; }
  const site = mode === "give" && form.mode === "site";
  const user = site ? "" : $("#g-user").value.trim();
  const location = $("#g-loc").value.trim(), room = $("#g-room").value.trim();
  if (site && !location) { formError("Which site is it at? Enter the location."); $("#g-loc").focus(); return; }
  if (site && atSite(a) && location === a.location && room === a.room) { formError(`${a.id} is already shared at ${siteText(a)}.`); return; }
  if (mode === "give" && !site && !user) { formError("Who is it going to? Enter their name."); $("#g-user").focus(); return; }
  if (mode === "give" && !site && personKey(user) === personKey(a.user)) { formError(`${a.id} is already with ${a.user}.`); return; }
  const data = mode === "give"
    ? { ...a, user, email: site ? "" : $("#g-email").value.trim(), location, room, status: "Assigned" }
    : { ...a, user: "", email: "", location, room, status: "Spare" };
  form.saving = true;
  $$(".modal-foot .btn").forEach((b) => b.disabled = true);
  let res;
  try { res = await api().save_asset(data, $("#g-note").value); } catch (e) { res = { ok: false, error: String(e) }; }
  if (form) form.saving = false;
  $$(".modal-foot .btn").forEach((b) => b.disabled = false);
  if (!res.ok) { formError(res.error); return; }
  applyState(res);
  closeForm();
  afterAssetSave(a.id);
  toast(mode === "return" ? `${a.id} returned and marked spare` : site ? `${a.id} shared at ${[room, location].filter(Boolean).join(", ")}` : `${a.id} given to ${user}`);
}

/* ---------------------------------------------------------------- repair / service / PAT / note */

function openEventForm(a, kind = "Repair") {
  form = { kind: "event", ev: kind, saving: false, warned: false, submit: submitEvent };
  const m = $("#modal");
  m.innerHTML = `
    <div class="modal-head"><h2>Log for ${esc(a.id)}</h2><span class="dim">${esc(assetTitle(a))}</span>
      <button class="icon-btn" id="m-close" title="Close (Esc)">${ICON.x}</button></div>
    <div class="modal-body">
      <div class="status-pick" id="e-kind">${S.eventKinds.map((k) => `<button type="button" data-v="${esc(k)}" class="${k === kind ? "on" : ""}">${esc(k)}</button>`).join("")}</div>
      <div class="grid" style="margin-top:18px">
        <div class="field full"><label for="e-details" id="e-details-l">What was done</label><textarea class="input" id="e-details" rows="3"></textarea></div>
        <div class="field"><label for="e-when">Date</label><input class="input" type="date" id="e-when" value="${isoOf(today())}"></div>
        <div class="field" id="e-due-f"><label for="e-due" id="e-due-l">Next due</label><input class="input" type="date" id="e-due"></div>
        <div class="field"><label for="e-cost">Cost (£) <span class="opt">(optional)</span></label><input class="input" id="e-cost" inputmode="decimal" autocomplete="off"></div>
        <div class="field"><label for="e-supplier">Done by <span class="opt">(company or engineer)</span></label><div class="combo"><input class="input" id="e-supplier" autocomplete="off" value="${esc(a.contractor || "")}"></div></div>
      </div>
      <div id="m-error"></div>
    </div>
    <div class="modal-foot">
      <span class="hint" id="e-hint"></span>
      <button class="btn ghost" id="m-cancel">Cancel</button>
      <button class="btn primary" id="e-save">Save to history</button>
    </div>`;
  form.asset = a;
  $("#m-close").onclick = $("#m-cancel").onclick = closeForm;
  $("#e-save").onclick = submitEvent;
  combo($("#e-supplier"), {
    items: () => [...new Set([...S.assets.map((x) => x.contractor), ...S.assets.map((x) => x.supplier), ...S.history.map((h) => h.supplier)].filter(Boolean))].map((value) => ({ value })),
    render: (x, hi) => `<span class="combo-text">${hi(x.value)}</span>`,
  });
  const setKind = (k) => {
    form.ev = k;
    $$("#e-kind button").forEach((b) => b.classList.toggle("on", b.dataset.v === k));
    $("#e-details-l").innerHTML = k === "Note" ? "Note" : k === "Repair" ? "What was wrong and what was done" : `Details <span class="opt">(optional)</span>`;
    $("#e-due-f").classList.toggle("hidden", k !== "PAT test" && k !== "Service");
    $("#e-due-l").textContent = k === "PAT test" ? "Next PAT test due" : "Next service due";
    const when = toDate($("#e-when").value) || today();
    $("#e-due").placeholder = "";
    if (k === "PAT test" && !$("#e-due").value) $("#e-due").value = isoOf(new Date(when.getFullYear() + 1, when.getMonth(), when.getDate()));
    $("#e-hint").textContent = k === "PAT test" ? "Updates the asset's last and next PAT test dates" : k === "Service" ? "Updates the asset's last service date" : "Kept in the asset's history";
  };
  $$("#e-kind button").forEach((b) => b.onclick = () => setKind(b.dataset.v));
  setKind(kind);
  form.snap = () => JSON.stringify([$("#e-details").value, $("#e-cost").value]);
  form.snapshot = form.snap();
  $(".modal-body").addEventListener("input", () => { if (form) form.warned = false; });
  $("#modal-wrap").classList.add("show");
  setTimeout(() => $("#e-details").focus(), 30);
}

async function submitEvent() {
  if (!form || form.saving) return;
  const a = form.asset, kind = form.ev;
  const data = { asset: a.id, kind, when: $("#e-when").value, details: $("#e-details").value, cost: $("#e-cost").value,
                 supplier: $("#e-supplier").value, next_due: $("#e-due-f").classList.contains("hidden") ? "" : $("#e-due").value };
  if ((kind === "Repair" || kind === "Note") && !data.details.trim()) { formError(kind === "Note" ? "Write the note." : "Write what was done."); $("#e-details").focus(); return; }
  form.saving = true;
  $$(".modal-foot .btn").forEach((b) => b.disabled = true);
  let res;
  try { res = await api().log_asset_event(data); } catch (e) { res = { ok: false, error: String(e) }; }
  if (form) form.saving = false;
  $$(".modal-foot .btn").forEach((b) => b.disabled = false);
  if (!res.ok) { formError(res.error); return; }
  applyState(res);
  closeForm();
  renderCurrent();
  if (drawerOpen() && S.drawerKind === "asset") openAssetDrawer(a.id);
  toast(`${kind} logged for ${a.id}`);
}

/* ---------------------------------------------------------------- people page */

function buildPeoplePage() {
  $("#page-people").innerHTML = `
    <div class="page-head">
      <div><div class="eyebrow">Staff, their kit and their tickets</div><h1>People</h1><div class="sub" id="p-sub"></div></div>
      <div class="actions"><button class="btn primary" id="p-give">${ICON.swap} Give an asset</button></div>
    </div>
    <div class="card">
      <div class="toolbar">
        <div class="tabs" id="p-tabs"></div>
        <select class="select" id="p-show"><option value="all">Anyone</option><option value="kit">With kit</option><option value="open">With open tickets</option></select>
        <div class="search">${ICON.search}<input class="input" id="p-search" placeholder="Search people…" autocomplete="off" spellcheck="false"><span class="kbd">/</span></div>
      </div>
      <table class="tickets people">
        <colgroup><col><col class="col-kit"><col class="col-n"><col class="col-n"><col class="col-when"></colgroup>
        <thead><tr><th>Person</th><th>Kit</th><th>Open tickets</th><th>Tickets</th><th>Last ticket</th></tr></thead>
        <tbody id="p-rows"></tbody>
      </table>
      <div id="p-empty"></div>
      <div class="table-foot" id="p-foot"></div>
    </div>`;
  $("#p-give").onclick = () => openAssignForm(null, "");
  $("#p-show").onchange = (e) => { S.pShow = e.target.value; renderPeople(); };
  $("#p-search").oninput = (e) => { S.pQ = e.target.value; renderPeople(); };
  $("#p-search").onkeydown = (e) => { if (e.key === "Escape" && S.pQ) { e.stopPropagation(); clearAssetSearches(); } };
  $("#p-rows").onclick = (e) => { const tr = e.target.closest("tr[data-p]"); if (tr) openPersonDrawer(tr.dataset.p); };
}

function renderPeople() {
  updateNav();
  const all = [...peopleIndex().values()];
  for (const p of all) p.group = personGroup(p.name, p.email);
  // tabs: which group (OpsDeck staff by default); the drop-down: anyone, with kit, with open tickets
  const views = [...PERSON_GROUPS.map(([k, l]) => [k, l, (p) => p.group === k]), ["all", "Everyone", () => true]];
  const shows = { all: () => true, kit: (p) => p.assets.length > 0, open: (p) => p.tickets.some(isOpen) };
  const words = S.pQ.toLowerCase().split(/\s+/).filter(Boolean);
  const base = all.filter((p) => (shows[S.pShow] || shows.all)(p) && words.every((w) => `${p.name} ${p.email}`.toLowerCase().includes(w)));
  $("#p-show").value = S.pShow;
  $("#p-tabs").innerHTML = views.filter(([k, , f]) => k === "staff" || k === "all" || k === S.pView || all.some(f)).map(([k, l, f]) =>
    `<button class="tab ${S.pView === k ? "on" : ""} ${k === "former" && all.some((p) => f(p) && p.assets.length) ? "warn" : ""}" data-v="${k}">${l} <span class="n">${base.filter(f).length}</span></button>`).join("");
  $$("#p-tabs .tab").forEach((b) => b.onclick = () => { S.pView = b.dataset.v; renderPeople(); });
  const list = base.filter((views.find(([k]) => k === S.pView) || views[0])[2]).sort((a, b) => a.name.localeCompare(b.name));
  const staff = all.filter((p) => p.group === "staff");
  const formerKit = all.filter((p) => p.group === "former" && p.assets.length).length;
  $("#p-sub").innerHTML = `<b>${plural(staff.length, "member")} of staff</b> · ${staff.filter((p) => p.assets.length).length} with kit`
    + (formerKit ? ` · <span class="late">${plural(formerKit, "former member")} of staff still ${formerKit === 1 ? "has" : "have"} kit</span>` : "");
  const last = (p) => p.tickets.reduce((m, t) => (t.date_logged > m ? t.date_logged : m), "");
  $("#p-rows").innerHTML = list.map((p) => {
    const open = p.tickets.filter(isOpen).length;
    const kinds = new Map();
    for (const a of p.assets) kinds.set(a.type, (kinds.get(a.type) || 0) + 1);
    const l = last(p);
    return `<tr data-p="${esc(p.name)}">
      <td><div class="who">${avatar(p.name)}<div><div class="pname">${esc(p.name)}${S.pView === "all" && p.group !== "staff" ? ` <span class="dim">· ${esc(groupLabel(p.group))}</span>` : ""}</div><small>${esc(p.email || "")}</small></div></div></td>
      <td><div class="kit-icons">${[...kinds.entries()].map(([t, n]) => `<span class="kit-chip" title="${esc(typePlural(t, n))}">${typeIcon(t, "sm")}${n > 1 ? n : ""}</span>`).join("") || `<span class="dim">—</span>`}</div></td>
      <td>${open ? `<span class="badge Pending">${open} open</span>` : `<span class="dim">—</span>`}</td>
      <td class="num">${p.tickets.length || `<span class="dim">—</span>`}</td>
      <td class="when">${l ? esc(fmtDay(l)) : `<span class="dim">—</span>`}</td></tr>`;
  }).join("");
  $("#p-empty").innerHTML = list.length ? "" : `<div class="empty">${ICON.search}<h3>No one matches</h3><div>Try a different search.</div></div>`;
  $("#p-foot").innerHTML = `<span>${plural(list.length, "person").replace("persons", "people")}</span><span>From the asset register and the ticket log · click a person to see their kit and tickets</span>`;
  markPersonSelected();
}

function markPersonSelected() { $$("#p-rows tr").forEach((tr) => tr.classList.toggle("sel", tr.dataset.p === S.selPerson)); }

function openPersonDrawer(name) {
  const key = personKey(name);
  const p = peopleIndex().get(key) || { name: String(name || "").trim(), email: "", assets: [], tickets: [] };
  const group = personGroup(p.name, p.email);
  S.selPerson = p.name;
  S.drawerKind = "person";
  markPersonSelected();
  const newest = (x, y) => (y.date_logged || "").localeCompare(x.date_logged || "") || y.number - x.number;
  const open = p.tickets.filter(isOpen).sort(newest), done = p.tickets.filter((t) => !isOpen(t)).sort(newest);
  const heldIds = new Set(p.assets.map((a) => a.id));
  const previous = [...new Set(S.history.filter((h) => h.kind === "Assigned" && personKey(h.old) === key).map((h) => h.asset))]
    .filter((id) => !heldIds.has(id)).map(assetById).filter(Boolean);
  const last = p.tickets.reduce((m, t) => (t.date_logged > m ? t.date_logged : m), "");
  const d = $("#drawer");
  d.innerHTML = `
    <div class="drawer-head"><span class="tid">Person</span>
      <button class="icon-btn" id="pd-close" title="Close (Esc)" style="margin-left:auto">${ICON.x}</button></div>
    <div class="drawer-body">
      <div class="requester person-head">${avatar(p.name, "lg")}<div><div class="drawer-title" style="margin:0">${esc(p.name)}</div>
        <div class="hist">${p.email ? `<a class="link" href="mailto:${esc(p.email)}">${esc(p.email)}</a>` : "No email on record"}</div></div></div>
      <div class="status-pick mode-pick person-group" id="pd-group" title="Which list they show in on the People page">
        ${PERSON_GROUPS.map(([k, l]) => `<button type="button" data-v="${k}" class="${k === group ? "on" : ""}">${esc(l)}</button>`).join("")}</div>
      ${group === "former" && p.assets.length ? `<div class="notice">${ICON.alert}<span><b>Has left but still holds ${plural(p.assets.length, "item")}.</b> Return or reassign each one below (Copy kit list gives the leaver's checklist).</span></div>` : ""}
      <dl class="facts">
        <div class="fact"><dt>Kit they hold</dt><dd>${p.assets.length ? esc(typeSummary(p.assets, 3)) : "None"}</dd></div>
        <div class="fact"><dt>Tickets</dt><dd>${p.tickets.length}${open.length ? ` · <span class="late">${open.length} open</span>` : ""}</dd></div>
        <div class="fact"><dt>Last ticket</dt><dd>${last ? esc(fmtDate(last, true)) : "—"}</dd></div>
        <div class="fact"><dt>Kit value</dt><dd>${(() => { const v = p.assets.reduce((s, a) => s + (parseFloat(a.cost) || 0), 0); return v ? esc(money(v.toFixed(2))) : "—"; })()}</dd></div>
      </dl>
      <div class="section-label with-action">Kit <button class="btn sm" id="pd-give">${ICON.plus} Give an asset</button></div>
      ${p.assets.length ? kitListHtml(p.assets) : `<div class="prose placeholder small">Nothing assigned to ${esc(p.name.split(" ")[0])} in the register.</div>`}
      ${previous.length ? `<div class="section-label">Had before</div>${kitListHtml(previous)}` : ""}
      ${open.length ? `<div class="section-label">Open tickets</div>${ticketListHtml(open, 10)}` : ""}
      <div class="section-label">${open.length ? "Earlier tickets" : "Tickets"}</div>
      ${done.length ? ticketListHtml(done, 6) : `<div class="prose placeholder small">No ${open.length ? "earlier " : ""}tickets.</div>`}
      ${p.tickets.length > 6 ? `<button class="link" id="pd-all" style="margin-top:8px">See all ${p.tickets.length} tickets</button>` : ""}
    </div>
    <div class="drawer-foot">
      <button class="btn" id="pd-copy" title="A list of what they hold, e.g. for a leaver's checklist">${ICON.list} Copy kit list</button>
      <button class="btn primary" id="pd-ticket">${ICON.plus} New ticket</button>
    </div>`;
  $("#pd-close").onclick = closeDrawer;
  $$("#pd-group button").forEach((b) => b.onclick = async () => {
    if (b.dataset.v === group) return;
    const res = await api().set_person_group(p.name, b.dataset.v);
    if (!res.ok) { toast(res.error, { err: true }); return; }
    applyState(res); renderCurrent(); openPersonDrawer(p.name);
    toast(`${p.name}: ${groupLabel(b.dataset.v).toLowerCase()}`);
  });
  $("#pd-give").onclick = () => openAssignForm(null, p.name);
  $("#pd-ticket").onclick = () => openForm(null, "new", { staff: p.name });
  $("#pd-copy").onclick = () => copyText(kitListText(p), p.assets.length ? "Kit list copied" : "Copied: nothing assigned");
  if ($("#pd-all")) $("#pd-all").onclick = () => { closeDrawer(); S.view = "all"; S.q = p.name; showPage("tickets"); $("#f-search").value = p.name; renderTickets(); };
  $$(".kit-row[data-n]", d).forEach((b) => b.onclick = () => openDrawer(Number(b.dataset.n)));
  d.classList.add("show");
  $("#scrim").classList.add("show");
}

function kitListText(p) {
  const lines = [`${p.name}: IT equipment held (${fmtDate(isoOf(today()), true)})`, ""];
  if (!p.assets.length) lines.push("Nothing assigned in the asset register.");
  for (const a of p.assets) lines.push(`- ${[a.id, a.type, assetTitle(a), identText(a), a.phone_number && profile(a.type) !== "sim" ? a.phone_number : ""].filter(Boolean).join(" | ")}`);
  return lines.join("\n");
}

/* ---------------------------------------------------------------- export & report */

async function exportAll() {
  const res = await api().export(null, null, "all");
  if (res.cancelled) return;
  if (!res.ok) { toast(res.error, { err: true }); return; }
  toast(`Exported ${plural(res.count, "ticket")}, ${plural(res.assets, "asset")} and the fire alarm log to Excel`, { action: { label: "Open", fn: () => api().open_path(res.path) } });
}
async function exportAssets(ids) {
  const res = await api().export(null, ids, "assets");
  if (res.cancelled) return;
  if (!res.ok) { toast(res.error, { err: true }); return; }
  toast(`Exported ${plural(res.assets, "asset")} to Excel`, { action: { label: "Open", fn: () => api().open_path(res.path) } });
}

function assetReportHtml(logo) {
  const cur = S.assets.filter(isCurrent);
  const gone = S.assets.filter((a) => !isCurrent(a));
  const inUse = cur.filter((a) => a.status === "Assigned"), spare = cur.filter((a) => SPARE.includes(a.status));
  const att = cur.filter((a) => assetAlerts(a).length);
  const sims = cur.filter((a) => profile(a.type) === "sim");
  const monthly = sims.reduce((s, a) => s + (parseFloat(a.monthly_cost) || 0), 0);
  const value = cur.reduce((s, a) => s + (parseFloat(a.cost) || 0), 0);
  const tally = (list, fn) => { const m = new Map(); for (const a of list) { const k = fn(a); if (k) m.set(k, (m.get(k) || 0) + 1); } return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])); };
  const bars = (rows) => { const max = Math.max(1, ...rows.map(([, n]) => n)); return `<table class="bars">${rows.map(([l, n]) => `<tr><td class="lbl">${esc(l)}</td><td class="track"><span style="width:${(100 * n / max).toFixed(1)}%"></span></td><td class="num">${n}</td></tr>`).join("")}</table>`; };
  const order = [...(S.assetLists.types || [])];
  const byType = [...new Set([...order.filter((t) => cur.some((a) => a.type === t)), ...cur.map((a) => a.type)])];
  const row = (a) => `<tr><td class="ref">${esc(a.id)}</td><td>${esc(assetTitle(a))}</td><td class="nw">${esc(identText(a).replace(/^S\/N /, ""))}</td><td>${esc(a.user || (atSite(a) ? "Shared (site)" : "—"))}</td><td>${esc([a.location, a.room].filter(Boolean).join(", ") || "—")}</td><td class="nw">${esc(a.status)}</td></tr>`;
  const head = `<thead><tr><th>Asset</th><th>Device</th><th>Serial / IMEI</th><th>Assigned to</th><th>Location</th><th>Status</th></tr></thead>`;
  const css = `
    @page { size: A4; margin: 14mm 12mm 16mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body { font: 9.5pt/1.4 "Segoe UI", system-ui, sans-serif; color: #1d1d1f; margin: 0; background: #fff; }
    .sheet { max-width: 186mm; margin: 0 auto; padding: 8mm 0; }
    header { display: flex; align-items: center; gap: 16px; border-bottom: 2px solid #e8823f; padding-bottom: 12px; margin-bottom: 18px; }
    header img { height: 44px; } header .t { flex: 1; text-align: right; }
    h1 { font-size: 20pt; margin: 0; } .period { color: #555; font-size: 10.5pt; }
    h2 { font-size: 12.5pt; margin: 22px 0 8px; break-after: avoid; }
    .kpis { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
    .kpi { border: 1px solid #e3e3e6; border-radius: 8px; padding: 9px 12px; }
    .kpi .l { color: #666; font-size: 8.5pt; text-transform: uppercase; letter-spacing: .04em; }
    .kpi .v { font-size: 19pt; font-weight: 700; line-height: 1.2; } .kpi .f { color: #666; font-size: 8.5pt; }
    .summary { background: #fdf3ec; border-radius: 8px; padding: 10px 14px; margin: 14px 0 0; }
    .two { display: grid; grid-template-columns: 1fr 1fr; gap: 22px; }
    table { width: 100%; border-collapse: collapse; }
    table.bars td { padding: 3px 0; vertical-align: middle; } table.bars .lbl { width: 50%; padding-right: 8px; }
    table.bars .track span { display: block; height: 9px; border-radius: 3px; background: #e8823f; min-width: 2px; }
    table.bars .num { width: 30px; text-align: right; font-weight: 600; }
    table.list { font-size: 8.4pt; } table.list th { text-align: left; color: #666; font-weight: 600; border-bottom: 1px solid #ccc; padding: 4px 6px 4px 0; }
    table.list td { border-bottom: 1px solid #eee; padding: 4px 6px 4px 0; vertical-align: top; } table.list tr { break-inside: avoid; }
    .ref { white-space: nowrap; font-weight: 600; } .nw { white-space: nowrap; } .late { color: #b00020; font-weight: 600; }
    h3 { font-size: 10.5pt; margin: 16px 0 4px; break-after: avoid; } .none { color: #777; }
    footer { margin-top: 26px; color: #888; font-size: 8pt; border-top: 1px solid #e3e3e6; padding-top: 6px; }`;
  const summary = [
    `The register holds ${plural(cur.length, "current asset")}: ${esc(typeSummary(cur, 6))}.`,
    `${inUse.length} ${inUse.length === 1 ? "is" : "are"} in use and ${spare.length} ${spare.length === 1 ? "is" : "are"} spare or in storage.`,
    att.length ? `${plural(att.length, "asset")} ${att.length === 1 ? "needs" : "need"} attention (warranty, PAT test, service or contract dates, or repair).` : "Nothing needs attention.",
    gone.length ? `${plural(gone.length, "asset")} ${gone.length === 1 ? "has" : "have"} been retired, disposed of or lost.` : "",
  ].filter(Boolean).join(" ");
  return `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><title>IT Asset Register – ${esc(fmtDate(isoOf(today()), true))}</title><style>${css}</style></head>
<body><div class="sheet">
  <header>${logo ? `<img src="${logo}" alt="OpsDeck">` : "<b>OpsDeck</b>"}
    <div class="t"><h1>IT Asset Register</h1><div class="period">As at ${esc(fmtDate(isoOf(today()), true))}</div></div></header>
  <div class="kpis">
    <div class="kpi"><div class="l">Current assets</div><div class="v">${cur.length}</div><div class="f">${value ? `${esc(money(value.toFixed(2)))} recorded purchase cost` : "&nbsp;"}</div></div>
    <div class="kpi"><div class="l">In use</div><div class="v">${inUse.length}</div><div class="f">${inUse.filter((a) => a.user).length} with staff, ${inUse.filter(atSite).length} shared at sites</div></div>
    <div class="kpi"><div class="l">Spare / in storage</div><div class="v">${spare.length}</div><div class="f">${spare.length ? esc(typeSummary(spare, 3)) : "&nbsp;"}</div></div>
    <div class="kpi"><div class="l">Needs attention</div><div class="v">${att.length}</div><div class="f">dates due or in repair</div></div>
    <div class="kpi"><div class="l">Mobile lines</div><div class="v">${sims.length}</div><div class="f">${monthly ? `${esc(money(monthly.toFixed(2)))} a month` : "SIM cards in the register"}</div></div>
    <div class="kpi"><div class="l">Retired / disposed</div><div class="v">${gone.length}</div><div class="f">kept for the record</div></div>
  </div>
  <p class="summary">${summary}</p>
  <div class="two">
    <div><h2>By type</h2>${cur.length ? bars(tally(cur, (a) => a.type)) : `<p class="none">None.</p>`}</div>
    <div><h2>By location</h2>${cur.length ? bars(tally(cur, (a) => a.location || "No location")) : `<p class="none">None.</p>`}</div>
  </div>
  <h2>Needs attention</h2>
  ${att.length ? `<table class="list"><thead><tr><th>Asset</th><th>Device</th><th>Assigned to</th><th>What</th></tr></thead><tbody>${att.map((a) => `<tr><td class="ref">${esc(a.id)}</td><td>${esc(assetTitle(a))}</td><td>${esc(a.user || (atSite(a) ? "Shared (site)" : "—"))}</td><td>${assetAlerts(a).map((x) => `<span class="${x.late ? "late" : ""}">${esc(x.text)}</span>`).join("<br>")}</td></tr>`).join("")}</tbody></table>` : `<p class="none">Nothing.</p>`}
  <h2>The register</h2>
  ${byType.map((t) => { const list = cur.filter((a) => a.type === t).sort((x, y) => (x.id < y.id ? -1 : 1)); return `<h3>${esc(t)} (${list.length})</h3><table class="list">${head}<tbody>${list.map(row).join("")}</tbody></table>`; }).join("") || `<p class="none">No assets.</p>`}
  ${gone.length ? `<h2>Retired, disposed or lost (${gone.length})</h2><table class="list">${head}<tbody>${gone.map(row).join("")}</tbody></table>` : ""}
  <footer>Produced ${esc(fmtDate(isoOf(today()), true))} from OpsDeck.</footer>
</div></body></html>`;
}

/* ---------------------------------------------------------------- asset labels */
/* Sticky labels for Avery A4 label sheets, saved as a PDF like the reports. It has to be printed at actual
   size (100%), not "fit to page". Sizes and positions (mm) are Avery's, as in LibreOffice's label list:
   label width and height, first label's left and top edge, and the step to the next label across and down.
   L7163 is for big kit (desktops, printers, routers); L7651 and L7656 are small enough for laptops,
   phones and tablets. Each label is centred: logo, asset ID, device and serial, less on the small ones. */

const LABEL_SHEETS = {
  L7163: { name: "L7163", size: "99.1 × 38.1 mm", across: 2, down: 7, w: 99.06, h: 38.1, left: 4.67, top: 15.15, pitchX: 101.6, pitchY: 38.1, fit: "Desktops, printers, routers" },
  L7651: { name: "L7651", size: "38.1 × 21.2 mm", across: 5, down: 13, w: 38.1, h: 21.17, left: 4.67, top: 10.9, pitchX: 40.64, pitchY: 21.17, fit: "Laptops, tablets, phones" },
  L7656: { name: "L7656", size: "46 × 11.1 mm", across: 4, down: 21, w: 46, h: 11.11, left: 6, top: 15.95, pitchX: 50.67, pitchY: 12.7, fit: "Phones, small kit" },
};
const perSheet = (sh) => sh.across * sh.down;
// what goes on each size, and how big
const LABEL_STYLE = {
  L7163: `.lab { padding: 0 6mm; }
    .logo { height: 6mm; margin-bottom: 1.8mm; }
    .id { font-size: 20pt; }
    .dev, .sn { font-size: 8.5pt; } .dev { margin-top: .8mm; }
    .foot { font-size: 6.5pt; margin-top: 1.4mm; }`,
  L7651: `.lab { padding: 0 1.8mm; }
    .logo { height: 3.4mm; margin-bottom: .9mm; }
    .id { font-size: 9.5pt; }
    .dev, .sn { font-size: 5.6pt; } .dev { margin-top: .3mm; }`,
  L7656: `.lab { padding: 0 2mm; }
    .id { font-size: 9pt; line-height: 1.05; }
    .sn { font-size: 5.8pt; margin-top: .2mm; }`,
};

function labelsHtml(list, { sheet = "L7163", logo, start = 1, copies = 1, edges = false }) {
  const sh = LABEL_SHEETS[sheet] || LABEL_SHEETS.L7163, n = perSheet(sh);
  const items = [];
  for (const a of list) for (let i = 0; i < copies; i++) items.push(a);
  const slots = [...Array(Math.max(0, start - 1)).fill(null), ...items];
  const pages = [];
  for (let i = 0; i < slots.length; i += n) pages.push(slots.slice(i, i + n));
  if (!pages.length) pages.push([]);
  const one = (a, i) => {
    const col = i % sh.across, row = Math.floor(i / sh.across);
    const pos = `left:${(sh.left + col * sh.pitchX).toFixed(2)}mm;top:${(sh.top + row * sh.pitchY).toFixed(2)}mm`;
    if (!a) return `<div class="lab used" style="${pos}"></div>`;
    const device = profile(a.type) === "sim" ? [a.type, a.phone_number, a.network].filter(Boolean).join(" · ")
      : [a.type, assetTitle(a) !== a.type ? assetTitle(a) : ""].filter(Boolean).join(" · ");
    const ident = identText(a);
    const parts = sheet === "L7656"
      ? [`<div class="id">${esc(a.id)}</div>`, ident ? `<div class="sn">${esc(ident)}</div>` : ""]
      : [logo ? `<img class="logo" src="${logo}" alt="">` : `<div class="org">OpsDeck</div>`,
         `<div class="id">${esc(a.id)}</div>`, `<div class="dev">${esc(device)}</div>`,
         ident ? `<div class="sn">${esc(ident)}</div>` : "",
         sheet === "L7163" ? `<div class="foot">Company Property · please do not remove this label</div>` : ""];
    return `<div class="lab" style="${pos}"><div class="txt">${parts.join("")}</div></div>`;
  };
  const css = `
    @page { size: 210mm 297mm; margin: 0; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    html, body { margin: 0; padding: 0; background: #fff; }
    body { font-family: "Segoe UI", system-ui, sans-serif; color: #1d1d1f; }
    .page { position: relative; width: 210mm; height: 297mm; overflow: hidden; break-after: page; }
    .page:last-child { break-after: auto; }
    .lab { position: absolute; width: ${sh.w}mm; height: ${sh.h}mm; display: flex; align-items: center; justify-content: center; overflow: hidden; }
    .edges .lab { outline: .2mm solid #9a9aa0; outline-offset: -.1mm; }
    .txt { flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: center; text-align: center; }
    .txt > div { max-width: 100%; }
    .logo { width: auto; }
    .org { font-size: 7pt; font-weight: 600; color: #e8823f; margin-bottom: 1.4mm; }
    .id { font-weight: 700; letter-spacing: -.01em; line-height: 1.1; white-space: nowrap; }
    .dev, .sn { line-height: 1.3; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .sn { font-family: Consolas, "Cascadia Mono", monospace; }
    .foot { color: #6e6e73; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    ${LABEL_STYLE[sheet] || LABEL_STYLE.L7163}
    @media screen {
      html { background: #d4d4d9; }
      body { padding: 14px 0; }
      .page { margin: 0 auto 14px; background: #fff; box-shadow: 0 1px 6px rgba(0,0,0,.22); }
      .lab { outline: .25mm dashed #c7c7cc; outline-offset: -.12mm; }
      .edges .lab { outline-style: solid; }
      .lab.used { background: repeating-linear-gradient(45deg, #f2f2f4 0 2mm, #e6e6ea 2mm 4mm); }
    }`;
  return `<!doctype html><html><head><meta charset="utf-8"><title>Asset labels</title><style>${css}</style></head>
    <body class="${edges ? "edges" : ""}">${pages.map((p) => `<div class="page">${p.map(one).join("")}</div>`).join("")}</body></html>`;
}

async function openLabels(ids = null) {
  closeDrawer();
  const list = S.assets.filter((a) => isCurrent(a) || (ids && ids.includes(a.id))).sort((x, y) => x.id.localeCompare(y.id));
  const shown = new Set(assetsFiltered().map((a) => a.id));
  // from an asset: just that one; from the page: what the list shows, less SIM cards (they live inside phones)
  const ticked = new Set(ids || list.filter((a) => shown.has(a.id) && profile(a.type) !== "sim").map((a) => a.id));
  let sheet = "L7163";
  try { sheet = localStorage.getItem("labelSheet") || sheet; } catch (e) { /* default */ }
  if (!LABEL_SHEETS[sheet]) sheet = "L7163";
  const st = { q: "", type: "", start: 1, copies: 1, edges: false, sheet };
  form = { report: true };
  const m = $("#modal");
  m.classList.add("wide");
  const types = [...new Set(list.map((a) => a.type))].sort();
  m.innerHTML = `
    <div class="modal-head"><h2>Asset labels</h2><select class="select lbl-paper" id="lbl-sheet-type" title="Which Avery label sheet">${Object.values(LABEL_SHEETS).map((x) =>
        `<option value="${x.name}" ${x.name === st.sheet ? "selected" : ""}>Avery ${x.name} · ${x.size} · ${perSheet(x)} a sheet (${x.fit.toLowerCase()})</option>`).join("")}</select>
      <button class="icon-btn" id="m-close" title="Close (Esc)">${ICON.x}</button></div>
    <div class="modal-body lbl-body">
      <div class="lbl-side">
        <div class="lbl-filter">
          <div class="search">${ICON.search}<input class="input" id="lbl-q" placeholder="Find assets…" autocomplete="off" spellcheck="false"></div>
          <select class="select" id="lbl-type"><option value="">All types</option>${types.map((t) => `<option>${esc(t)}</option>`).join("")}</select>
        </div>
        <div class="lbl-bulk"><span id="lbl-count"></span><button class="link" id="lbl-all">Tick these</button><button class="link" id="lbl-none">Untick these</button></div>
        <div class="lbl-list" id="lbl-list"></div>
        <div class="lbl-opts">
          <div><div class="lbl-cap">Start at label</div><div class="lbl-sheet" id="lbl-sheet" title="For a sheet that's been used already: click the first free label"></div></div>
          <div class="lbl-more">
            <label class="lbl-cap" for="lbl-copies">Copies of each</label>
            <select class="select" id="lbl-copies">${[1, 2, 3, 4].map((n) => `<option>${n}</option>`).join("")}</select>
            <label class="lbl-check"><input type="checkbox" id="lbl-edges"> Print label outlines<span class="dim">For a test on plain paper: hold it against a label sheet to check it lines up.</span></label>
          </div>
        </div>
      </div>
      <iframe class="report-preview lbl-frame" id="lbl-frame" title="Label preview"></iframe>
    </div>
    <div class="modal-foot">
      <span class="hint" id="lbl-hint"></span>
      <button class="btn ghost" id="m-cancel">Close</button>
      <button class="btn primary" id="lbl-save">${ICON.report} Save as PDF</button>
    </div>`;
  $("#m-close").onclick = $("#m-cancel").onclick = closeForm;
  $("#modal-wrap").classList.add("show");

  const logo = await loadReportLogo();
  if (!form || !$("#lbl-frame")) return;  // closed while loading

  const visible = () => {
    const words = st.q.toLowerCase().split(/\s+/).filter(Boolean);
    return list.filter((a) => (!st.type || a.type === st.type)
      && words.every((w) => [a.id, a.type, a.make, a.model, a.serial, a.imei, a.user, a.location, a.room, a.device_name].join(" ").toLowerCase().includes(w)));
  };
  const chosen = () => list.filter((a) => ticked.has(a.id));
  const html = () => labelsHtml(chosen(), { sheet: st.sheet, logo, start: st.start, copies: st.copies, edges: st.edges });
  const fitPreview = () => {
    const f = $("#lbl-frame"), doc = f?.contentDocument;
    if (doc?.body) doc.body.style.zoom = Math.min(1, (f.clientWidth - 28) / 794).toFixed(3);  // 210 mm at 96 dpi
  };
  $("#lbl-frame").onload = fitPreview;
  const paintList = () => {
    const vis = visible();
    $("#lbl-list").innerHTML = vis.length ? vis.map((a) => `<label class="lbl-row"><input type="checkbox" data-id="${esc(a.id)}" ${ticked.has(a.id) ? "checked" : ""}>
        ${typeIcon(a.type, "sm")}<span class="lbl-row-t"><b>${esc(a.id)}</b> ${esc(assetTitle(a))}<span class="dim">${esc([a.user || a.status, a.location].filter(Boolean).join(" · "))}</span></span></label>`).join("")
      : `<div class="dim lbl-none">No assets match.</div>`;
    $$("#lbl-list input").forEach((b) => b.onchange = () => { b.checked ? ticked.add(b.dataset.id) : ticked.delete(b.dataset.id); paint(); });
  };
  const paint = () => {
    const sh = LABEL_SHEETS[st.sheet], per = perSheet(sh);
    const n = chosen().length * st.copies, used = st.start - 1;
    const sheets = Math.ceil((n + used) / per);
    $("#lbl-count").textContent = `${ticked.size} ticked`;
    // a small map of the sheet, the same shape as the real one: click the first free label
    const grid = $("#lbl-sheet"), cellH = Math.max(6, Math.min(17, Math.floor(150 / sh.down) - 3));
    grid.style.gridTemplateColumns = `repeat(${sh.across}, ${Math.floor(96 / sh.across)}px)`;
    grid.style.setProperty("--cell-h", `${cellH}px`);
    grid.classList.toggle("tiny", cellH < 13);
    grid.innerHTML = Array.from({ length: per }, (_, i) =>
      `<button class="${i < used ? "used" : i === used ? "on" : ""}" data-i="${i + 1}" title="Start at label ${i + 1}">${i + 1}</button>`).join("");
    $$("#lbl-sheet button").forEach((b) => b.onclick = () => { st.start = Number(b.dataset.i); paint(); });
    $("#lbl-hint").textContent = n ? `${plural(n, "label")} on ${plural(sheets, "sheet")}. Print at actual size (100%), not "Fit to page".` : "Tick the assets to print labels for.";
    $("#lbl-save").disabled = !n;
    const f = $("#lbl-frame"), y = f.contentWindow?.scrollY || 0;
    f.onload = () => { fitPreview(); try { f.contentWindow.scrollTo(0, y); } catch (e) { /* new page */ } };
    f.srcdoc = html();
  };
  $("#lbl-q").oninput = (e) => { st.q = e.target.value; paintList(); };
  $("#lbl-q").onkeydown = (e) => { if (e.key === "Escape" && st.q) { e.stopPropagation(); e.target.value = st.q = ""; paintList(); } };
  $("#lbl-type").onchange = (e) => { st.type = e.target.value; paintList(); };
  $("#lbl-all").onclick = () => { visible().forEach((a) => ticked.add(a.id)); paintList(); paint(); };
  $("#lbl-none").onclick = () => { visible().forEach((a) => ticked.delete(a.id)); paintList(); paint(); };
  $("#lbl-copies").onchange = (e) => { st.copies = Number(e.target.value); paint(); };
  $("#lbl-edges").onchange = (e) => { st.edges = e.target.checked; paint(); };
  $("#lbl-sheet-type").onchange = (e) => {
    st.sheet = e.target.value;
    st.start = 1;
    try { localStorage.setItem("labelSheet", st.sheet); } catch (err) { /* not remembered */ }
    paint();
  };
  $("#lbl-save").onclick = async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    btn.textContent = "Saving…";
    let res;
    const name = chosen().length === 1 ? `Asset label ${chosen()[0].id}.pdf` : `Asset labels ${isoOf(today())}.pdf`;
    try { res = await api().save_report(html(), name); }
    catch (err) { res = { ok: false, error: String(err) }; }
    btn.disabled = false;
    btn.innerHTML = `${ICON.report} Save as PDF`;
    if (res.cancelled) return;
    if (!res.ok) { toast(res.error, { err: true }); return; }
    toast(res.html ? "Saved as a web page (PDF wasn't possible): open it and print at actual size" : "Labels saved as PDF: print at actual size (100%)",
          { action: { label: "Open", fn: () => api().open_path(res.path) } });
  };
  paintList();
  paint();
  if (!ids) $("#lbl-q").focus();
}

/* ---------------------------------------------------------------- import PC info */
/* PC inventory JSON snapshots in data/pc_info (or the folder configured in settings.json).
   This matches each file to its asset (serial number, then computer name, then who's signed in),
   shows what would change, and saves only what's ticked. The files themselves are never changed. */

const JUNK_SERIAL = /^(to be filled.*|default string|system serial number|none|0+|123456789|n\/?a|)$/i;
const looseKey = (v) => String(v || "").toLowerCase().replace(/\((r|tm)\)|®|™/g, "").replace(/[^a-z0-9]/g, "");
function normMake(m) {
  const s = String(m || "").trim();
  if (/^dell/i.test(s)) return "Dell";
  if (/^(hp|hewlett)/i.test(s)) return "HP";
  if (/^lenovo/i.test(s)) return "Lenovo";
  if (/^microsoft/i.test(s)) return "Microsoft";
  if (/^asus/i.test(s)) return "ASUS";
  if (/^acer/i.test(s)) return "Acer";
  return s.replace(/\s+(Inc\.?|Corporation|Corp\.?|Ltd\.?|Limited)$/i, "");
}
function diskText(disks) {
  const size = (gb) => (gb >= 1000 ? `${Math.round(gb / 100) / 10} TB`.replace(".0 ", " ") : `${gb} GB`);
  return [...(disks || [])].sort((a, b) => (a.type === "SSD" ? -1 : 0) - (b.type === "SSD" ? -1 : 0))
    .map((d) => `${size(d.size_gb)}${d.type ? ` ${d.type}` : ""}`).join(" + ");
}
function pcValues(d) {
  // the asset fields this PC's file can fill in
  const make = normMake(d.manufacturer);
  const model = make === "Lenovo" && d.product_version ? d.product_version : d.model || d.product_name || "";
  return {
    make, model,
    serial: JUNK_SERIAL.test(String(d.serial || "").trim()) ? "" : String(d.serial).trim(),
    device_name: d.computer_name || "",
    os: [d.os, d.os_version].filter(Boolean).join(" "),
    cpu: String(d.cpu || "").replace(/\((R|TM)\)/g, "").replace(/\s+/g, " ").trim(),
    ram: d.ram_gb ? `${d.ram_gb} GB` : "",
    storage: diskText(d.disks),
    mac: d.network?.mac || d.adapters?.[0]?.mac || "",
  };
}
function pcPerson(d) {
  // who was signed in: a known person by email, else the name Office knows, else the Windows user name
  const idx = peopleIndex();
  if (d.user_upn) { const p = [...idx.values()].find((x) => x.email && x.email.toLowerCase() === d.user_upn.toLowerCase()); if (p) return { name: p.name, email: p.email }; }
  if (d.user_name) { const p = idx.get(personKey(d.user_name)); return { name: p?.name || d.user_name, email: d.user_upn || p?.email || "" }; }
  return { name: "", email: d.user_upn || "", login: d.user || "" };
}
const pcType = (d) => (d.chassis === "Laptop" ? "Laptop" : d.chassis === "Tablet" ? "Tablet" : "Desktop");
function pcMatch(d, taken) {
  const v = pcValues(d), computers = S.assets.filter((a) => isCurrent(a) && ["computer", "mobile"].includes(profile(a.type)));
  if (v.serial) { const a = computers.find((x) => x.serial && x.serial.toLowerCase() === v.serial.toLowerCase()); if (a) return { id: a.id, how: "serial number" }; }
  if (v.device_name) { const a = computers.find((x) => x.device_name && x.device_name.toLowerCase() === v.device_name.toLowerCase()); if (a) return { id: a.id, how: "computer name" }; }
  const who = pcPerson(d);
  if (who.name) {
    const theirs = computers.filter((x) => personKey(x.user) === personKey(who.name) && x.type === pcType(d) && !x.serial && !taken.has(x.id));
    if (theirs.length === 1) return { id: theirs[0].id, how: `${who.name}'s only ${pcType(d).toLowerCase()} with no serial number`, guess: true };
  }
  return { id: "", how: "" };
}

const PC_FIELDS = ["make", "model", "serial", "device_name", "os", "cpu", "ram", "storage", "mac"];

async function openPcImport() {
  let res;
  try { res = await api().pc_info(); } catch (e) { res = { ok: false, error: String(e) }; }
  if (!res.ok) { toast(res.error, { err: true }); return; }
  closeDrawer();
  const taken = new Set();
  const cards = res.files.map((f, i) => {
    if (f.error) return { i, file: f.file, error: f.error };
    const m = pcMatch(f.data, taken);
    if (m.id) taken.add(m.id);
    return { i, file: f.file, d: f.data, values: pcValues(f.data), who: pcPerson(f.data), choice: m.id || "skip", how: m.how, guess: !!m.guess, ticks: {} };
  });
  form = { kind: "pcimport", cards, saving: false, warned: false, showSame: false, submit: applyPcImport, report: true };
  const m = $("#modal");
  m.classList.add("wide");
  m.innerHTML = `
    <div class="modal-head"><h2>Import PC info</h2><span class="dim" id="pc-count"></span>
      <button class="btn sm" id="pc-folder" style="margin-left:auto">Open PC Info folder</button>
      <button class="icon-btn" id="m-close" title="Close (Esc)">${ICON.x}</button></div>
    <div class="modal-body pc-body"><div id="pc-body"></div><div id="m-error"></div></div>
    <div class="modal-foot">
      <span class="hint" id="pc-hint"></span>
      <button class="btn ghost" id="m-cancel">Close</button>
      <button class="btn primary" id="pc-apply">Save ticked changes</button>
    </div>`;
  $("#m-close").onclick = $("#m-cancel").onclick = closeForm;
  $("#pc-folder").onclick = () => api().open_pc_info_folder();
  $("#pc-apply").onclick = applyPcImport;
  renderPcImport();
  $("#modal-wrap").classList.add("show");
}

function pcRows(c) {
  // [key, label, register value, PC value, ticked by default, conflict]
  const a = c.choice && c.choice !== "skip" && c.choice !== "new" ? assetById(c.choice) : null;
  const rows = [];
  if (c.choice === "new") {
    rows.push(["type", "Type", "", pcType(c.d), true, false]);
    for (const k of PC_FIELDS) if (c.values[k]) rows.push([k, A_FIELDS[k].label, "", c.values[k], true, false]);
    if (c.who.name) rows.push(["user", "Assigned to", "", c.who.name, true, false]);
    return rows;
  }
  if (!a) return rows;
  for (const k of PC_FIELDS) {
    const pc = c.values[k], reg = a[k] || "", x = looseKey(reg), y = looseKey(pc);
    if (!y || x === y || (x && x.includes(y))) continue;  // the register already says this (or more)
    const fuller = !!x && y.includes(x);                    // the PC adds detail: "Windows 11" -> "Windows 11 Home 25H2"
    rows.push([k, A_FIELDS[k].label, reg, pc, !reg || fuller, !!reg && !fuller]);
  }
  if (c.who.name && personKey(c.who.name) !== personKey(a.user)) rows.push(["user", "Assigned to", a.user, c.who.name, !a.user, !!a.user]);
  return rows;
}

function renderPcImport() {
  const f = form;
  if (!f || f.kind !== "pcimport") return;
  const options = (c) => {
    const comps = S.assets.filter((a) => isCurrent(a) && ["computer", "mobile"].includes(profile(a.type)))
      .sort((x, y) => (x.type === pcType(c.d)) === (y.type === pcType(c.d)) ? (x.id < y.id ? -1 : 1) : x.type === pcType(c.d) ? -1 : 1);
    return `<option value="skip" ${c.choice === "skip" ? "selected" : ""}>Skip this PC for now</option>
      <option value="new" ${c.choice === "new" ? "selected" : ""}>Add it as a new asset</option>
      <optgroup label="It is this asset">${comps.map((a) => `<option value="${a.id}" ${c.choice === a.id ? "selected" : ""}>${esc(a.id)} · ${esc(assetTitle(a))} · ${esc(a.user || a.status)}${a.serial ? ` · ${esc(a.serial)}` : ""}</option>`).join("")}</optgroup>`;
  };
  let changes = 0, same = 0, unmatched = 0;
  const dupes = new Map();
  for (const c of f.cards) if (c.choice && !["skip", "new"].includes(c.choice)) dupes.set(c.choice, (dupes.get(c.choice) || 0) + 1);
  const html = f.cards.map((c) => {
    if (c.error) return `<div class="pc-card"><div class="pc-head"><b>${esc(c.file)}</b></div><div class="late">${esc(c.error)}</div></div>`;
    const rows = pcRows(c);
    if (c.choice === "skip") unmatched++;
    else if (!rows.length) same++;
    for (const [k, , , , def] of rows) if (c.ticks[k] === undefined) c.ticks[k] = def;
    changes += rows.filter(([k]) => c.ticks[k]).length;
    const upToDate = c.choice !== "skip" && c.choice !== "new" && !rows.length;
    if (upToDate && !f.showSame) return "";
    const d = c.d, v = c.values;
    const screens = (d.monitors || []).filter((x) => x.model && !/aio|built-?in|internal/i.test(x.model)).map((x) => `${x.model}${x.serial && !/^0+$/.test(x.serial) ? ` (S/N ${x.serial})` : ""}`);
    return `<div class="pc-card ${c.guess ? "guess" : ""}" data-i="${c.i}">
      <div class="pc-head">${typeIcon(pcType(d))}
        <div class="pc-title"><b>${esc(d.computer_name || c.file)}</b> · ${esc(v.model && v.make && v.model.toLowerCase().startsWith(v.make.toLowerCase()) ? v.model : [v.make, v.model].filter(Boolean).join(" "))}
          <div class="dim">${esc([v.serial ? `S/N ${v.serial}` : "no serial number", d.chassis, `collected ${fmtWhen(d.collected)}`, c.who.name ? `signed in: ${c.who.name}` : d.user ? `signed in: ${d.user}` : ""].filter(Boolean).join(" · "))}</div></div>
        <select class="select pc-pick" data-i="${c.i}">${options(c)}</select></div>
      ${c.how ? `<div class="pc-how ${c.guess ? "soon" : "dim"}">${c.guess ? "Best guess" : "Matched"} by ${esc(c.how)}${c.guess ? ": check it's right" : ""}</div>` : c.choice === "skip" ? `<div class="pc-how soon">Not matched to an asset: pick it from the list, or add it as a new asset.</div>` : ""}
      ${dupes.get(c.choice) > 1 ? `<div class="pc-how late">Another PC is also matched to ${esc(c.choice)}.</div>` : ""}
      ${rows.length ? `<table class="pc-rows"><thead><tr><th></th><th>Field</th><th>In the register</th><th>From the PC</th></tr></thead><tbody>
        ${rows.map(([k, label, reg, pc, , conflict]) => `<tr class="${conflict ? "conflict" : ""}"><td><input type="checkbox" data-i="${c.i}" data-k="${k}" ${c.ticks[k] ? "checked" : ""}></td>
          <td>${esc(label)}</td><td class="${reg ? "" : "dim"}">${esc(reg || "empty")}</td><td><b>${esc(pc)}</b></td></tr>`).join("")}</tbody></table>`
        : upToDate ? `<div class="pc-how dim">Up to date: nothing new from this PC.</div>` : ""}
      ${screens.length ? `<div class="pc-how dim">Screens plugged in: ${esc(screens.join(", "))}. Add them as Monitor assets if you track them.</div>` : ""}
    </div>`;
  }).join("");
  $("#pc-body").innerHTML = f.cards.length
    ? `<div class="pc-intro">Changes to empty fields are ticked; where the register already says something different, tick it to replace it. Nothing is saved until you press Save.
        ${same ? `<button class="link" id="pc-same">${f.showSame ? "Hide" : "Show"} ${plural(same, "PC")} already up to date</button>` : ""}</div>${html}`
    : `<div class="empty">${ICON.device}<h3>No PC details yet</h3><div>Place workstation JSON snapshots in <code>data/pc_info</code> (or set <code>pc_info_folder</code> in <code>data/settings.json</code>).</div></div>`;
  $("#pc-count").textContent = `${plural(f.cards.length, "PC")}${unmatched ? ` · ${unmatched} not matched` : ""}`;
  $("#pc-hint").textContent = changes ? `${plural(changes, "change")} ticked` : "Nothing ticked";
  $("#pc-apply").disabled = !changes;
  if ($("#pc-same")) $("#pc-same").onclick = () => { f.showSame = !f.showSame; renderPcImport(); };
  $$(".pc-pick").forEach((s) => s.onchange = () => { const c = f.cards[Number(s.dataset.i)]; c.choice = s.value; c.ticks = {}; c.how = ""; c.guess = false; renderPcImport(); });
  $$(".pc-rows input[type=checkbox]").forEach((b) => b.onchange = () => { f.cards[Number(b.dataset.i)].ticks[b.dataset.k] = b.checked; renderPcImport(); });
}

async function applyPcImport() {
  const f = form;
  if (!f || f.kind !== "pcimport" || f.saving) return;
  const jobs = [];
  for (const c of f.cards) {
    if (c.error || c.choice === "skip") continue;
    const rows = pcRows(c).filter(([k]) => c.ticks[k]);
    if (!rows.length) continue;
    const base = c.choice === "new" ? { ...blankAsset(), location: (S.assetLists.locations || [])[0] || "" } : { ...assetById(c.choice) };
    for (const [k, , , pc] of rows) base[k] = pc;
    if (rows.some(([k]) => k === "user")) { base.email = c.who.email || ""; if (SPARE.includes(base.status) || !base.status) base.status = "Assigned"; }
    if (c.choice === "new" && !base.status) base.status = base.user ? "Assigned" : "Spare";
    jobs.push({ c, data: base, note: `${c.choice === "new" ? "Added" : "Updated"} from PC info (${c.d.computer_name}, collected ${fmtWhen(c.d.collected)})` });
  }
  if (!jobs.length) return;
  f.saving = true;
  $$(".modal-foot .btn").forEach((b) => b.disabled = true);
  let last = null, done = 0, added = 0;
  const errors = [];
  for (const j of jobs) {
    let res;
    try { res = await api().save_asset(j.data, j.note); } catch (e) { res = { ok: false, error: String(e) }; }
    if (res.ok) { last = res; done++; if (j.c.choice === "new") { added++; j.c.choice = res.saved; } j.c.ticks = {}; }
    else errors.push(`${j.c.d.computer_name}: ${res.error}`);
  }
  f.saving = false;
  $$(".modal-foot .btn").forEach((b) => b.disabled = false);
  if (last) { applyState(last); renderCurrent(); }
  if (errors.length) { renderPcImport(); formError(errors.join(" · ")); return; }
  closeForm();
  toast(`${plural(done - added, "asset")} updated${added ? `, ${added} added` : ""} from PC info`);
}

