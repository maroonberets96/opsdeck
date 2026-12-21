"use strict";
/* OpsDeck — the Contacts page: who to call for IT support, printers, the internet line, the alarms
   and so on. Loaded after app.js and uses its helpers. The list is kept in data/settings.json under "contacts"
   (see clean_contacts in it_hub.py). */

Object.assign(ICON, {
  book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/></svg>',
});

const C_FIELDS = [["service", "For", "e.g. Printers, IT support, Fire alarm"], ["company", "Company", "e.g. PrintCo Services"],
                  ["name", "Contact", "Person or team, e.g. Helpdesk"], ["phone", "Phone", ""], ["email", "Email", ""]];
Object.assign(S, { contacts: [], cQ: "", selContact: null });

function applyContactsState(state) {
  if (state.contacts) S.contacts = state.contacts;
}

function buildContactsPage() {
  $("#page-contacts").innerHTML = `
    <div class="page-head">
      <div><div class="eyebrow">Support</div><h1>Contacts</h1><div class="sub">Who to call, by what it is for.</div></div>
      <div class="actions">
        <button class="btn primary" id="c-new">${ICON.plus} New contact <span class="kbd">N</span></button>
      </div>
    </div>
    <div class="card">
      <div class="toolbar">
        <div class="search">${ICON.search}<input class="input" id="c-search" placeholder="Search contacts…" autocomplete="off" spellcheck="false"><span class="kbd">/</span></div>
      </div>
      <table class="tickets contacts">
        <colgroup><col style="width:19%"><col style="width:16%"><col style="width:19%"><col style="width:15%"><col></colgroup>
        <thead><tr><th>For</th><th>Company</th><th>Contact</th><th>Phone</th><th>Email and notes</th></tr></thead>
        <tbody id="c-rows"></tbody>
      </table>
      <div id="c-empty"></div>
      <div class="table-foot" id="c-foot"></div>
    </div>`;
  $("#c-new").onclick = () => openContactForm();
  $("#c-search").oninput = (e) => { S.cQ = e.target.value; renderContacts(); };
  $("#c-search").onkeydown = (e) => { if (e.key === "Escape" && S.cQ) { e.stopPropagation(); clearContactSearch(); } };
  $("#c-rows").onclick = (e) => {
    const tr = e.target.closest("tr[data-c]");
    if (tr) { S.selContact = Number(tr.dataset.c); markContactSelected(); openContactForm(S.contacts[S.selContact], S.selContact); }
  };
}

function clearContactSearch() { S.cQ = ""; $("#c-search").value = ""; renderContacts(); }

function renderContacts() {
  updateNav();
  const words = S.cQ.toLowerCase().split(/\s+/).filter(Boolean);
  const list = S.contacts.map((c, i) => ({ c, i }))
    .filter(({ c }) => words.every((w) => [c.service, c.company, c.name, c.phone, c.email, c.notes].join(" ").toLowerCase().includes(w)));
  $("#c-rows").innerHTML = list.map(({ c, i }) => `<tr data-c="${i}">
      <td><div class="issue-title">${esc(c.service) || `<span class="dim">—</span>`}</div></td>
      <td>${esc(c.company)}</td>
      <td>${esc(c.name)}</td>
      <td>${c.phone ? esc(c.phone) : `<span class="dim">—</span>`}</td>
      <td>${c.email ? esc(c.email) : ""}${c.notes ? `<div class="issue-sub">${esc(c.notes)}</div>` : ""}</td>
    </tr>`).join("");
  $("#c-empty").innerHTML = list.length ? "" : `<div class="empty">${S.contacts.length ? ICON.search : ICON.book}
      <h3>${S.contacts.length ? "Nothing matches" : "No contacts yet"}</h3>
      <div>${S.contacts.length ? "Try a different search." : "Press N to add one."}</div></div>`;
  $("#c-foot").innerHTML = `<span>${plural(list.length, "contact")}</span><span>Click a contact to edit it · N new contact · / search</span>`;
  markContactSelected();
}

function markContactSelected() { $$("#c-rows tr").forEach((tr) => tr.classList.toggle("sel", Number(tr.dataset.c) === S.selContact)); }

function updateContactsNav() {
  const el = $("#nav-contacts");
  if (el) el.textContent = S.contacts.length || "";
}

let contactDeleteTimer = null;
function openContactForm(contact = null, index = null) {
  const isNew = !contact;
  const c = contact ? { ...contact } : {};
  form = { kind: "contact", isNew, index, saving: false, warned: false, submit: submitContact };
  const field = ([k, label, ph]) => `<div class="field"><label for="cf-${k}">${label}</label>
      <input class="input" id="cf-${k}" autocomplete="off" value="${esc(c[k] || "")}" placeholder="${esc(ph)}"></div>`;
  $("#modal").innerHTML = `
    <div class="modal-head"><h2>${isNew ? "New contact" : `Edit ${esc(c.company || c.name || "contact")}`}</h2>
      <button class="icon-btn" id="m-close" title="Close (Esc)">${ICON.x}</button></div>
    <div class="modal-body">
      <div class="grid">
        ${C_FIELDS.map(field).join("")}
        <div class="field full"><label for="cf-notes">Notes <span class="opt">(optional)</span></label>
          <textarea class="input" id="cf-notes" rows="3" placeholder="Hours, account or contract numbers, when to call">${esc(c.notes || "")}</textarea></div>
      </div>
      <div id="m-error"></div>
    </div>
    <div class="modal-foot">
      ${isNew ? "" : `<button class="btn danger" id="cf-delete">Delete</button>`}
      <span class="hint">Ctrl+Enter to save</span>
      <button class="btn ghost" id="m-cancel">Cancel</button>
      <button class="btn primary" id="cf-save">${ICON.check} Save</button>
    </div>`;
  $("#m-close").onclick = $("#m-cancel").onclick = closeForm;
  $("#cf-save").onclick = submitContact;
  if (!isNew) $("#cf-delete").onclick = (e) => deleteContact(e.currentTarget);
  form.snap = () => JSON.stringify(readContactFields());
  form.snapshot = form.snap();
  $("#modal-wrap").classList.add("show");
  $("#cf-service").focus();
}

function readContactFields() {
  const out = {};
  [...C_FIELDS.map(([k]) => k), "notes"].forEach((k) => { out[k] = ($("#cf-" + k)?.value || "").trim(); });
  return out;
}

async function saveContacts(list) {
  let res;
  try { res = await api().save_contacts(list); } catch (err) { res = { ok: false, error: String(err) }; }
  return res;
}

async function submitContact() {
  if (!form || form.saving || form.kind !== "contact") return;
  const c = readContactFields();
  if (!c.company && !c.name) { formError("Enter the company or the contact's name."); $("#cf-company").focus(); return; }
  if (!c.phone && !c.email) { formError("Enter a phone number or an email address."); $("#cf-phone").focus(); return; }
  const list = S.contacts.map((x) => ({ ...x }));
  if (form.isNew) list.push(c); else list[form.index] = c;
  form.saving = true;
  $$(".modal-foot .btn").forEach((b) => b.disabled = true);
  const res = await saveContacts(list);
  if (form) form.saving = false;
  $$(".modal-foot .btn").forEach((b) => b.disabled = false);
  if (!res.ok) { formError(res.error); return; }
  const wasNew = form.isNew;
  applyState(res);
  closeForm();
  S.selContact = S.contacts.findIndex((x) => x.company === c.company && x.name === c.name && x.service === c.service);
  if (S.page !== "contacts") showPage("contacts"); else renderCurrent();
  toast(`${c.company || c.name} ${wasNew ? "added" : "updated"}`);
}

async function deleteContact(btn) {
  if (!btn.classList.contains("armed")) {
    btn.classList.add("armed");
    btn.textContent = "Click again to delete";
    clearTimeout(contactDeleteTimer);
    contactDeleteTimer = setTimeout(() => { btn.classList.remove("armed"); btn.textContent = "Delete"; }, 4000);
    return;
  }
  const gone = S.contacts[form.index];
  const res = await saveContacts(S.contacts.filter((_, i) => i !== form.index));
  if (!res.ok) { formError(res.error); return; }
  applyState(res);
  closeForm();
  S.selContact = null;
  renderCurrent();
  toast(`${gone.company || gone.name} deleted`);
}

/* ---------------------------------------------------------------- go (all four scripts are loaded now) */

if (window.pywebview?.api) start();
else window.addEventListener("pywebviewready", start);
