"""
Asset storage for OpsDeck: the IT asset register (PCs, laptops, phones, tablets, SIM cards,
printers, network kit...) and its history.

data/assets.csv         every asset, one row each. Dates are yyyy-mm-dd, money plain numbers (449.99),
                        so it opens cleanly in Excel. Asset IDs (Asset-0001) never change once given.
data/asset_history.csv  what happened to each asset, newest last: added, given to someone, status and
                        other changes (written automatically on every save), and repairs, services,
                        PAT tests and notes logged by hand.
data/settings.json      shared with the tickets: the asset drop-down lists and the highest asset number
                        ever given, so a deleted asset's ID is never reused.
backups/                a copy of assets.csv and asset_history.csv before the first change of each day.

Saving works as for tickets (see tickets_store.py): whole-file rewrite through a temporary file, and
re-read first if OneDrive brought in a change from the other PC.
"""

import csv
import glob
import os
import re
import shutil
from datetime import date, datetime, timedelta

from tickets_store import StoreError, _atomic_write, _stamp_of, parse_date

ASSET_PREFIX = "Asset-"

# (key used by the app, column heading in assets.csv)
FIELDS = [
    ("id", "Asset ID"), ("type", "Asset Type"), ("make", "Make"), ("model", "Model"),
    ("serial", "Serial Number"), ("device_name", "Device Name"), ("imei", "IMEI Number"),
    ("phone_number", "Phone Number"), ("network", "Network"), ("sim_number", "SIM Number (ICCID)"),
    ("plan", "Plan / Tariff"), ("monthly_cost", "Monthly Cost"), ("contract_end", "Contract End Date"),
    ("account", "Account Signed In With"), ("ip", "IP Address"), ("mac", "MAC Address"),
    ("purchase_date", "Purchase Date"), ("supplier", "Purchased From"), ("cost", "Purchase Cost"),
    ("warranty_end", "Warranty End Date"),
    ("user", "Assigned User"), ("email", "User Email"), ("status", "Status"), ("location", "Location"),
    ("room", "Floor / Room"),
    ("os", "Operating System"), ("cpu", "Processor (CPU)"), ("ram", "RAM"), ("storage", "Storage"),
    ("licence", "MS 365 Licence"), ("condition", "Condition"),
    ("pat_date", "PAT Test Date"), ("pat_due", "Next PAT Test Due"),
    ("service_date", "Last Service Date"), ("service_due", "Next Service Due"),
    ("contractor", "Maintenance Contractor"), ("linked", "Linked To"), ("notes", "Notes"),
    ("added", "Date Added"), ("updated", "Last Updated"),
]
KEYS = [k for k, _ in FIELDS]
HEADER = dict(FIELDS)
DATE_FIELDS = {"contract_end", "purchase_date", "warranty_end", "pat_date", "pat_due", "service_date",
               "service_due", "added"}
MONEY_FIELDS = {"monthly_cost", "cost"}
NOT_TRACKED = {"id", "added", "updated"}  # changes to these aren't written to the history

HISTORY_HEADERS = ["When", "Asset ID", "Kind", "Field", "Old Value", "New Value", "Details", "Cost", "Supplier"]
HISTORY_KEYS = ["when", "asset", "kind", "field", "old", "new", "details", "cost", "supplier"]
EVENT_KINDS = ["Repair", "Service", "PAT test", "Note"]  # logged by hand

ASSIGNED = "Assigned"
INACTIVE_STATUSES = ["Retired", "Disposed", "Lost / Stolen"]  # no longer ours to look after

DEFAULT_LISTS = {
    "types": ["Desktop", "Laptop", "Tablet", "Mobile Phone", "SIM Card", "Monitor", "Printer", "Router",
              "Switch", "Access Point", "Server", "Dock", "Headset", "Other"],
    "statuses": ["Assigned", "Spare", "In Storage", "Sent for Repair", "Damaged", "Retired", "Disposed",
                 "Lost / Stolen"],
    "locations": ["Main Office", "Regional Office", "Remote", "Offsite"],
    "conditions": ["New", "Good", "Fair", "Poor"],
    "licences": ["Business Basic", "Business Standard", "Business Premium", "E3", "E5", "F3", "None"],
    "networks": ["EE", "O2", "Vodafone", "Three"],
}
BACKUP_NAME = re.compile(r"(assets|asset_history)_\d{4}-\d{2}-\d{2}\.csv$")
BACKUPS_TO_KEEP = 60


def asset_ref(number):
    return f"{ASSET_PREFIX}{number:04d}"


def asset_number(asset_id):
    m = re.search(r"(\d+)\s*$", asset_id or "")
    return int(m.group(1)) if m else 0


def blank_asset():
    return {k: "" for k in KEYS}


def clean_value(key, value):
    """Text as stored: spaces tidied, dates as yyyy-mm-dd, money as a plain number. Raises ValueError
    with a message for the form when a date or amount can't be read."""
    v = " ".join(str(value if value is not None else "").split()) if key != "notes" else str(value or "").strip()
    if not v:
        return ""
    if key in DATE_FIELDS:
        d = parse_date(v)
        return d.isoformat() if d else ""
    if key in MONEY_FIELDS:
        n = v.replace("£", "").replace(",", "").strip()
        try:
            amount = float(n)
        except ValueError:
            raise ValueError(f"'{v}' isn't an amount of money. Use a number like 449.99.")
        if amount < 0:
            raise ValueError("Money amounts can't be negative.")
        return f"{amount:.2f}".rstrip("0").rstrip(".") if amount != int(amount) else str(int(amount))
    return v


def add_months(d, months):
    m = d.month - 1 + months
    y, m = d.year + m // 12, m % 12 + 1
    last = (date(y + (m == 12), m % 12 + 1, 1) - timedelta(days=1)).day
    return date(y, m, min(d.day, last))


class AssetStore:
    def __init__(self, base_dir, settings_store):
        """settings_store is the TicketStore: both share data/settings.json."""
        self.data_dir = os.path.join(base_dir, "data")
        self.backup_dir = os.path.join(base_dir, "backups")
        self.path = os.path.join(self.data_dir, "assets.csv")
        self.history_path = os.path.join(self.data_dir, "asset_history.csv")
        self.settings_store = settings_store
        os.makedirs(self.data_dir, exist_ok=True)
        self.assets = []
        self.history = []
        self._stamp = None
        self._history_stamp = None

    # ---- reading ----------------------------------------------------------
    def load(self):
        if not os.path.exists(self.path):
            self._write_assets([])
        if not os.path.exists(self.history_path):
            self._write_history([])
        with open(self.path, newline="", encoding="utf-8-sig") as f:
            reader = csv.DictReader(f)
            missing = [h for h in ("Asset ID", "Asset Type") if h not in (reader.fieldnames or [])]
            if missing:
                raise StoreError(f"assets.csv is missing the column(s): {', '.join(missing)}.\n\n{self.path}")
            rows = [r for r in reader if any((v or "").strip() for v in r.values() if isinstance(v, str))]
        self.assets = []
        for r in rows:
            a = {k: (r.get(h) or "").strip() for k, h in FIELDS}
            self.assets.append(a)
        with open(self.history_path, newline="", encoding="utf-8-sig") as f:
            self.history = [{k: (r.get(h) or "").strip() for k, h in zip(HISTORY_KEYS, HISTORY_HEADERS)}
                            for r in csv.DictReader(f)]
        self._stamp = _stamp_of(self.path)
        self._history_stamp = _stamp_of(self.history_path)
        # a row typed in by hand without an ID gets the next free one
        nxt = self.next_number()
        for a in self.assets:
            if asset_number(a["id"]) <= 0:
                a["id"] = asset_ref(nxt)
                nxt += 1
            else:
                a["id"] = asset_ref(asset_number(a["id"]))
        return self.assets

    @property
    def lists(self):
        saved = self.settings_store.settings.get("asset_lists") or {}
        out = {}
        for name, default in DEFAULT_LISTS.items():
            v = saved.get(name)
            out[name] = list(v) if isinstance(v, list) and v else list(default)
        return out

    def get(self, asset_id):
        n = asset_number(asset_id)
        return next((a for a in self.assets if asset_number(a["id"]) == n), None) if n else None

    def next_number(self):
        given = max((asset_number(a["id"]) for a in self.assets), default=0)
        return max(given, int(self.settings_store.settings.get("last_asset_number") or 0)) + 1

    def changed_on_disk(self):
        return _stamp_of(self.path) != self._stamp or _stamp_of(self.history_path) != self._history_stamp

    def conflict_copies(self):
        out = []
        for pattern, real in (("assets*.csv", "assets.csv"), ("asset_history*.csv", "asset_history.csv")):
            for path in glob.glob(os.path.join(self.data_dir, pattern)):
                if os.path.basename(path).lower() != real:
                    out.append(os.path.basename(path))
        return sorted(out)

    def _reload_if_changed(self):
        if self._stamp is not None and self.changed_on_disk():
            self.load()

    # ---- checking ---------------------------------------------------------
    def clean(self, data, existing=None, people=()):
        """The asset to save, built from the form. Raises ValueError with a message for the form."""
        a = dict(existing) if existing else blank_asset()
        for k in KEYS:
            if k in NOT_TRACKED or k not in data:
                continue
            a[k] = clean_value(k, data.get(k))
        if not a["type"]:
            raise ValueError("Choose what kind of asset this is.")
        if not a["status"]:
            a["status"] = ASSIGNED if a["user"] else "Spare"
        if a["email"] and "@" not in a["email"]:
            raise ValueError(f"'{a['email']}' isn't an email address.")
        if a["linked"]:
            m = re.search(re.escape(ASSET_PREFIX) + r"\d+", a["linked"], re.I)
            target = self.get(m.group(0)) if m else None
            if target is None:
                raise ValueError(f"'{a['linked']}' isn't an asset in the register. Pick one from the list.")
            if existing and asset_number(target["id"]) == asset_number(existing["id"]):
                raise ValueError("An asset can't be linked to itself.")
            a["linked"] = target["id"]
        for start, end, msg in (("purchase_date", "warranty_end", "The warranty ends before the purchase date."),
                                ("pat_date", "pat_due", "The next PAT test is before the last one.")):
            if a[start] and a[end] and a[end] < a[start]:
                raise ValueError(msg)
        return self.tidy(a, people)

    def tidy(self, a, people=()):
        """A name, make or place that only differs in capitals from one already used takes that spelling,
        and a person's email is filled in from their other assets."""
        others = [x for x in self.assets if asset_number(x["id"]) != asset_number(a["id"])]

        def canon(key, extra=()):
            value = a[key]
            if not value:
                return
            known = {x[key] for x in others if x[key]} | set(extra)
            a[key] = next((k for k in sorted(known) if k.lower() == value.lower()), value)

        canon("user", people)
        lists = self.lists
        for key, extra in (("make", ()), ("model", ()), ("location", lists["locations"]), ("supplier", ()),
                           ("type", lists["types"]), ("status", lists["statuses"]), ("network", lists["networks"]),
                           ("os", ()), ("contractor", ()), ("licence", lists["licences"]),
                           ("condition", lists["conditions"])):
            canon(key, extra)
        if a["user"] and not a["email"]:
            a["email"] = next((x["email"] for x in others if x["user"] == a["user"] and x["email"]), "")
        if not a["user"]:
            a["email"] = ""
        return a

    # ---- writing ----------------------------------------------------------
    def add(self, asset, note=""):
        self._reload_if_changed()
        a = dict(asset)
        a["id"] = asset_ref(self.next_number())
        a["added"] = a["added"] or date.today().isoformat()
        a["updated"] = _now()
        new = self.assets + [a]
        entries = [self._entry(a["id"], "Added", details=note or _summary(a))]
        if a["user"]:
            entries.append(self._entry(a["id"], "Assigned", field=HEADER["user"], new=a["user"]))
        self._save(new, self.history + entries)
        self._remember_lists(a)
        return a

    def update(self, asset, note=""):
        self._reload_if_changed()
        old = self.get(asset["id"])
        if old is None:
            raise StoreError(f"{asset['id']} isn't in the register any more.")
        a = dict(asset)
        changes = [k for k in KEYS if k not in NOT_TRACKED and (old.get(k) or "") != (a.get(k) or "")]
        if "user" in changes:  # the email follows the person; the hand-over entry says enough
            changes = [k for k in changes if k != "email"]
        if not changes and not note:
            return old
        a["updated"] = _now()
        entries = []
        for k in changes:
            kind = "Assigned" if k == "user" else "Status" if k == "status" else "Changed"
            entries.append(self._entry(a["id"], kind, field=HEADER[k], old=old.get(k, ""), new=a.get(k, ""),
                                       details=note if kind == "Assigned" else ""))
        if note and not any(e["kind"] == "Assigned" for e in entries):
            entries.append(self._entry(a["id"], "Note", details=note))
        new = [a if x["id"] == old["id"] else x for x in self.assets]
        self._save(new, self.history + entries)
        self._remember_lists(a)
        return a

    def delete(self, asset_id):
        self._reload_if_changed()
        a = self.get(asset_id)
        if a is None:
            raise StoreError(f"{asset_id} isn't in the register any more.")
        highest = self.next_number() - 1
        self.settings_store.change_settings(
            lambda s: s.update(last_asset_number=max(highest, int(s.get("last_asset_number") or 0))))
        new = [x for x in self.assets if x["id"] != a["id"]]
        # anything linked to it (a SIM in a deleted phone) is unlinked
        unlinked = []
        for x in new:
            if x["linked"] == a["id"]:
                x["linked"] = ""
                x["updated"] = _now()
                unlinked.append(self._entry(x["id"], "Changed", field=HEADER["linked"], old=a["id"], new=""))
        self._save(new, self.history + [self._entry(a["id"], "Deleted", details=_summary(a))] + unlinked)

    def log_event(self, asset_id, kind, when, details, cost="", supplier="", next_due=""):
        """A repair, service, PAT test or note logged by hand. A PAT test or service also updates the
        asset's last and next dates (next PAT test defaults to a year on)."""
        self._reload_if_changed()
        a = self.get(asset_id)
        if a is None:
            raise StoreError(f"{asset_id} isn't in the register any more.")
        if kind not in EVENT_KINDS:
            raise ValueError(f"Unknown kind of entry '{kind}'.")
        day = parse_date(when) or date.today()
        if day > date.today():
            raise ValueError("That date is in the future.")
        details = (details or "").strip()
        if not details and kind in ("Repair", "Note"):
            raise ValueError("Write what was done." if kind == "Repair" else "Write the note.")
        cost = clean_value("cost", cost)
        due = parse_date(next_due) if next_due else None
        stamp = day.isoformat() + (datetime.now().strftime(" %H:%M") if day == date.today() else "")
        entries = [self._entry(a["id"], kind, details=details, cost=cost, supplier=(supplier or "").strip(), when=stamp)]
        new_asset = dict(a)
        if kind == "PAT test":
            new_asset["pat_date"] = max(day.isoformat(), a["pat_date"] or "")
            new_asset["pat_due"] = (due or add_months(day, 12)).isoformat()
        elif kind == "Service":
            new_asset["service_date"] = max(day.isoformat(), a["service_date"] or "")
            if due:
                new_asset["service_due"] = due.isoformat()
            if supplier and not a["contractor"]:
                new_asset["contractor"] = supplier.strip()
        assets = self.assets
        if new_asset != a:
            new_asset["updated"] = _now()
            assets = [new_asset if x["id"] == a["id"] else x for x in self.assets]
        self._save(assets, self.history + entries)
        return new_asset

    def delete_event(self, index_key):
        """Removes a hand-logged entry, found by its When + Asset ID + Kind + Details."""
        self._reload_if_changed()
        when, asset_id, kind, details = index_key
        keep, removed = [], False
        for e in self.history:
            if not removed and (e["when"], e["asset"], e["kind"], e["details"]) == (when, asset_id, kind, details) \
                    and kind in EVENT_KINDS:
                removed = True
                continue
            keep.append(e)
        if not removed:
            raise StoreError("That entry isn't in the history any more.")
        self._save(self.assets, keep)

    def _entry(self, asset_id, kind, field="", old="", new="", details="", cost="", supplier="", when=None):
        return {"when": when or _now(), "asset": asset_id, "kind": kind, "field": field, "old": old, "new": new,
                "details": details, "cost": cost, "supplier": supplier}

    def _remember_lists(self, a):
        """A new type, status or location typed into the form joins its drop-down list."""
        lists = self.lists
        add = {name: a[key] for name, key in (("types", "type"), ("statuses", "status"), ("locations", "location"))
               if a[key] and a[key] not in lists[name]}
        if not add:
            return

        def change(s):
            saved = s.get("asset_lists") if isinstance(s.get("asset_lists"), dict) else {}
            for name, value in add.items():
                current = saved.get(name) if isinstance(saved.get(name), list) and saved.get(name) else list(DEFAULT_LISTS[name])
                if value not in current:
                    current.append(value)
                saved[name] = current
            s["asset_lists"] = saved
        self.settings_store.change_settings(change)

    def _save(self, assets, history):
        self._backup_today()
        self._write_assets(assets)
        self.assets = assets
        if history is not self.history:
            self._write_history(history)
            self.history = history

    def _write_assets(self, assets):
        def write(f):
            w = csv.writer(f)
            w.writerow([h for _, h in FIELDS])
            for a in sorted(assets, key=lambda a: asset_number(a["id"])):
                w.writerow([a.get(k, "") for k in KEYS])
        _atomic_write(self.path, write, encoding="utf-8-sig")
        self._stamp = _stamp_of(self.path)

    def _write_history(self, history):
        def write(f):
            w = csv.writer(f)
            w.writerow(HISTORY_HEADERS)
            for e in history:
                w.writerow([e.get(k, "") for k in HISTORY_KEYS])
        _atomic_write(self.history_path, write, encoding="utf-8-sig")
        self._history_stamp = _stamp_of(self.history_path)

    def _backup_today(self):
        try:
            os.makedirs(self.backup_dir, exist_ok=True)
            for path, name in ((self.path, "assets"), (self.history_path, "asset_history")):
                if os.path.exists(path):
                    dest = os.path.join(self.backup_dir, f"{name}_{date.today().isoformat()}.csv")
                    if not os.path.exists(dest):
                        shutil.copy2(path, dest)
                old = sorted(p for p in glob.glob(os.path.join(self.backup_dir, f"{name}_*.csv"))
                             if BACKUP_NAME.match(os.path.basename(p)) and os.path.basename(p).startswith(name + "_2"))
                for p in old[:-BACKUPS_TO_KEEP]:
                    os.remove(p)
        except OSError:
            pass  # a missed backup must never stop a save


def _now():
    return datetime.now().strftime("%Y-%m-%d %H:%M")


def _summary(a):
    bits = [a["type"], " ".join(x for x in (a["make"], a["model"]) if x)]
    if a["serial"]:
        bits.append(f"S/N {a['serial']}")
    if a["phone_number"]:
        bits.append(a["phone_number"])
    return " · ".join(b for b in bits if b)


# --------------------------------------------------------------------------
# Export
# --------------------------------------------------------------------------

def write_assets_sheets(wb, assets, history, first=False):
    """Adds the Assets and Asset History sheets to an openpyxl workbook."""
    from openpyxl.styles import Alignment, Font
    from openpyxl.worksheet.table import Table, TableStyleInfo

    ws = wb.active if first else wb.create_sheet()
    ws.title = "Assets"
    headers = [h for _, h in FIELDS]
    ws.append(headers)
    for a in sorted(assets, key=lambda a: asset_number(a["id"])):
        row = []
        for k in KEYS:
            v = a.get(k, "")
            if k in DATE_FIELDS and v:
                v = parse_date(v)
            elif k in MONEY_FIELDS and v:
                v = float(v)
            elif k == "updated" and v:
                try:
                    v = datetime.strptime(v, "%Y-%m-%d %H:%M")
                except ValueError:
                    pass
            row.append(v if v != "" else None)
        ws.append(row)
    for i, h in enumerate(headers, start=1):
        ws.column_dimensions[ws.cell(1, i).column_letter].width = 32 if h in ("Model", "Notes", "Processor (CPU)") else 17
    col = {k: i for i, k in enumerate(KEYS)}
    for r in ws.iter_rows(min_row=2):
        for k in DATE_FIELDS:
            r[col[k]].number_format = "dd/mm/yyyy"
        for k in MONEY_FIELDS:
            r[col[k]].number_format = "£#,##0.00"
        r[col["updated"]].number_format = "dd/mm/yyyy hh:mm"
        r[col["notes"]].alignment = Alignment(wrap_text=True, vertical="top")
        for c in r:
            if isinstance(c.value, str) and c.value.startswith("="):
                c.data_type = "s"
    ws.row_dimensions[1].font = Font(bold=True)
    if assets:
        t = Table(displayName="Assets", ref=f"A1:{ws.cell(1, len(headers)).column_letter}{len(assets) + 1}")
        t.tableStyleInfo = TableStyleInfo(name="TableStyleMedium2", showRowStripes=True)
        ws.add_table(t)
    ws.freeze_panes = "C2"

    hs = wb.create_sheet("Asset History")
    hs.append(HISTORY_HEADERS)
    for e in sorted(history, key=lambda e: (e["when"], asset_number(e["asset"]))):
        hs.append([e.get(k) or None if k != "cost" else (float(e["cost"]) if e.get("cost") else None) for k in HISTORY_KEYS])
    for i, w in enumerate([17, 15, 11, 20, 24, 24, 50, 10, 18], start=1):
        hs.column_dimensions[hs.cell(1, i).column_letter].width = w
    for r in hs.iter_rows(min_row=2):
        r[7].number_format = "£#,##0.00"
        r[6].alignment = Alignment(wrap_text=True, vertical="top")
        for c in r:
            if isinstance(c.value, str) and c.value.startswith("="):
                c.data_type = "s"
    hs.row_dimensions[1].font = Font(bold=True)
    if history:
        t = Table(displayName="AssetHistory", ref=f"A1:I{len(history) + 1}")
        t.tableStyleInfo = TableStyleInfo(name="TableStyleMedium2", showRowStripes=True)
        hs.add_table(t)
    hs.freeze_panes = "A2"
