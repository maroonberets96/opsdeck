"""
Fire alarm log for OpsDeck: the office's weekly fire alarm tests, alarm activations,
servicing visits by the alarm contractor, and fire drills / training, in one log.

data/fire_log.csv   every entry, one row each, oldest first. Kind says what it is; each kind uses only
                    some of the columns. Dates are yyyy-mm-dd and times HH:MM, so it opens cleanly in Excel.
data/settings.json  "fire": the site's details, the call points (CP1, CP2... with where each one is,
                    to match the labels on the wall) and the day of the week the test is done.
backups/            a copy of fire_log.csv before the first change of each day (last 60 kept).

Saving works as for tickets (see tickets_store.py): whole-file rewrite through a temporary file, and
re-read first if OneDrive brought in a change from the other PC.
"""

import csv
import glob
import os
import re
import shutil
from datetime import date, datetime

from tickets_store import StoreError, _atomic_write, _stamp_of, parse_date, parse_time

TEST, ACTIVATION, SERVICE, DRILL = "Weekly test", "Activation", "Service visit", "Drill / training"
KINDS = [TEST, ACTIVATION, SERVICE, DRILL]
PASS, FAIL, MISSED = "Pass", "Fail", "Not carried out"
OUTCOMES = [PASS, FAIL, MISSED]

# (key used by the app, column heading in fire_log.csv)
FIELDS = [
    ("id", "Entry No"), ("kind", "Kind"), ("date", "Date"), ("time", "Time"),
    ("call_point", "Call Point"), ("outcome", "Outcome"), ("by", "Done By"),
    ("alarm_type", "Alarm Type"), ("location", "Location / Zone"), ("cause", "Cause"),
    ("evacuated", "Evacuated"), ("fire_service", "Fire Service Attended"),
    ("contractor", "Contractor"), ("visit_type", "Visit Type"), ("parts", "Parts Replaced"),
    ("next_due", "Next Service Due"), ("people", "People Taking Part"),
    ("action", "Faults / Action Taken"), ("ref", "Ticket / Report Ref"), ("notes", "Notes"),
    ("updated", "Last Updated"),
]
KEYS = [k for k, _ in FIELDS]
HEADER = dict(FIELDS)

DEFAULT_SETTINGS = {
    "site": "Main Office, 1 Example Street, London AB1 2CD",
    "contractor": "Alarm Maintenance Co.",
    "contract_no": "FS-000001",
    "test_day": 1,  # 0 = Monday: the test is done on Tuesdays
    "call_points": [
        {"id": "CP1", "where": "Ground floor, main door"},
        {"id": "CP2", "where": "Ground floor, fire exit (back door)"},
        {"id": "CP3", "where": "1st floor, stairs"},
        {"id": "CP4", "where": "2nd floor, stairs"},
    ],
}
LISTS = {
    "alarm_types": ["Automatic (smoke)", "Automatic (heat)", "Manual call point", "System fault", "Other"],
    "causes": ["Cooking fumes", "Dust / works", "Steam", "Aerosols", "Malicious", "System fault", "Unknown"],
    "visit_types": ["Planned service", "Reactive (call-out)"],
}

BACKUP_NAME = re.compile(r"fire_log_\d{4}-\d{2}-\d{2}\.csv$")
BACKUPS_TO_KEEP = 60
CP_ID = re.compile(r"^CP\d+$", re.I)


def fire_settings(settings):
    """The "fire" part of settings.json, with the defaults filled in."""
    saved = settings.get("fire") if isinstance(settings.get("fire"), dict) else {}
    out = dict(DEFAULT_SETTINGS)
    for k in out:
        if k in saved and saved[k] not in (None, ""):
            out[k] = saved[k]
    if not isinstance(out["call_points"], list):
        out["call_points"] = list(DEFAULT_SETTINGS["call_points"])
    if not isinstance(out["test_day"], int) or not 0 <= out["test_day"] <= 6:
        out["test_day"] = DEFAULT_SETTINGS["test_day"]
    return out


def clean_fire_settings(data):
    """Site details and call points from the Call points form. Raises ValueError for the form."""
    out = {k: " ".join(str(data.get(k) or "").split()) for k in ("site", "contractor", "contract_no")}
    try:
        out["test_day"] = int(data.get("test_day"))
    except (TypeError, ValueError):
        out["test_day"] = DEFAULT_SETTINGS["test_day"]
    if not 0 <= out["test_day"] <= 6:
        raise ValueError("Pick the day of the week the test is done.")
    points, seen = [], set()
    for cp in data.get("call_points") or []:
        cid = " ".join(str(cp.get("id") or "").split()).upper().replace(" ", "")
        where = " ".join(str(cp.get("where") or "").split())
        if not cid and not where:
            continue
        if not cid:
            raise ValueError(f"Give '{where}' a label, e.g. CP{len(points) + 1}.")
        if cid.isdigit():
            cid = f"CP{cid}"
        if not CP_ID.match(cid):
            raise ValueError(f"'{cid}' isn't a call point label. Use CP and a number, e.g. CP5.")
        if cid in seen:
            raise ValueError(f"{cid} is in the list twice.")
        if not where:
            raise ValueError(f"Say where {cid} is.")
        seen.add(cid)
        points.append({"id": cid, "where": where})
    if not points:
        raise ValueError("Add at least one call point.")
    points.sort(key=lambda p: int(p["id"][2:]))
    out["call_points"] = points
    return out


def _now():
    return datetime.now().strftime("%Y-%m-%d %H:%M")


def _num(entry_id):
    try:
        return int(entry_id)
    except (TypeError, ValueError):
        return 0


class FireStore:
    def __init__(self, base_dir, settings_store):
        """settings_store is the TicketStore: all share data/settings.json."""
        self.data_dir = os.path.join(base_dir, "data")
        self.backup_dir = os.path.join(base_dir, "backups")
        self.path = os.path.join(self.data_dir, "fire_log.csv")
        self.settings_store = settings_store
        os.makedirs(self.data_dir, exist_ok=True)
        self.entries = []
        self._stamp = None

    # ---- reading ----------------------------------------------------------
    def load(self):
        if not os.path.exists(self.path):
            self._write([])
        with open(self.path, newline="", encoding="utf-8-sig") as f:
            reader = csv.DictReader(f)
            missing = [h for h in ("Entry No", "Kind", "Date") if h not in (reader.fieldnames or [])]
            if missing:
                raise StoreError(f"fire_log.csv is missing the column(s): {', '.join(missing)}.\n\n{self.path}")
            rows = [r for r in reader if any((v or "").strip() for v in r.values() if isinstance(v, str))]
        self.entries = [{k: (r.get(h) or "").strip() for k, h in FIELDS} for r in rows]
        self._stamp = _stamp_of(self.path)
        nxt = self.next_number()
        for e in self.entries:  # a row typed in by hand without a number gets the next free one
            if _num(e["id"]) <= 0:
                e["id"] = str(nxt)
                nxt += 1
        return self.entries

    @property
    def settings(self):
        return fire_settings(self.settings_store.settings)

    def get(self, entry_id):
        n = _num(entry_id)
        return next((e for e in self.entries if _num(e["id"]) == n), None) if n else None

    def next_number(self):
        return max((_num(e["id"]) for e in self.entries), default=0) + 1

    def changed_on_disk(self):
        return _stamp_of(self.path) != self._stamp

    def conflict_copies(self):
        return sorted(os.path.basename(p) for p in glob.glob(os.path.join(self.data_dir, "fire_log*.csv"))
                      if os.path.basename(p).lower() != "fire_log.csv")

    def _reload_if_changed(self):
        if self._stamp is not None and self.changed_on_disk():
            self.load()

    # ---- checking ---------------------------------------------------------
    def clean(self, data, existing=None):
        """The entry to save, built from the form. Raises ValueError with a message for the form."""
        e = dict(existing) if existing else {k: "" for k in KEYS}
        for k in KEYS:
            if k in ("id", "updated") or k not in data:
                continue
            v = str(data.get(k) if data.get(k) is not None else "")
            e[k] = v.strip() if k in ("action", "notes") else " ".join(v.split())
        if e["kind"] not in KINDS:
            raise ValueError("Pick what you're logging: weekly test, activation, service visit or drill.")
        day = parse_date(e["date"])
        if not day:
            raise ValueError("Enter the date.")
        if day > date.today():
            raise ValueError("That date is in the future.")
        e["date"] = day.isoformat()
        t = parse_time(e["time"]) if e["time"] else None
        e["time"] = t.strftime("%H:%M") if t else ""
        due = parse_date(e["next_due"]) if e["next_due"] else None
        e["next_due"] = due.isoformat() if due else ""

        kind = e["kind"]
        keep = {"id", "kind", "date", "time", "by", "action", "ref", "notes", "updated"}
        if kind == TEST:
            keep |= {"call_point", "outcome"}
            if e["outcome"] not in OUTCOMES:
                raise ValueError("Pick the result: pass, fail or not carried out.")
            if e["outcome"] == MISSED:
                if not e["notes"]:
                    raise ValueError("Say why the test wasn't carried out.")
            else:
                if not e["call_point"]:
                    raise ValueError("Which call point did you use?")
                if not e["by"]:
                    raise ValueError("Who did the test? Enter your name or initials.")
            if e["outcome"] == FAIL and not e["action"]:
                raise ValueError("Write what was wrong and what's being done about it.")
            cp = e["call_point"].upper().replace(" ", "")
            if CP_ID.match(cp):
                e["call_point"] = cp
        elif kind == ACTIVATION:
            keep |= {"alarm_type", "location", "cause", "evacuated", "fire_service"}
            if not e["alarm_type"]:
                raise ValueError("What set the alarm off? Pick the alarm type.")
            if not e["location"]:
                raise ValueError("Where in the building was it (zone or room)?")
            for k in ("evacuated", "fire_service"):
                if e[k] not in ("Yes", "No", ""):
                    raise ValueError("Evacuated and fire service attended are Yes or No.")
        elif kind == SERVICE:
            keep |= {"contractor", "visit_type", "parts", "next_due"}
            if not e["contractor"]:
                raise ValueError("Which company came?")
            if not e["action"]:
                raise ValueError("Write what they did.")
            if due and due < day:
                raise ValueError("The next service is before this visit.")
        elif kind == DRILL:
            keep |= {"people"}
            if not e["action"] and not e["notes"]:
                raise ValueError("Write what the drill or training was and how it went.")
        for k in KEYS:  # a kind's form only fills in its own columns
            if k not in keep:
                e[k] = ""
        return e

    # ---- writing ----------------------------------------------------------
    def add(self, entry):
        self._reload_if_changed()
        e = dict(entry)
        e["id"] = str(self.next_number())
        e["updated"] = _now()
        self._save(self.entries + [e])
        return e

    def update(self, entry):
        self._reload_if_changed()
        old = self.get(entry["id"])
        if old is None:
            raise StoreError(f"Entry {entry['id']} isn't in the log any more.")
        e = dict(entry)
        e["updated"] = _now()
        self._save([e if _num(x["id"]) == _num(e["id"]) else x for x in self.entries])
        return e

    def delete(self, entry_id):
        self._reload_if_changed()
        if self.get(entry_id) is None:
            raise StoreError(f"Entry {entry_id} isn't in the log any more.")
        self._save([x for x in self.entries if _num(x["id"]) != _num(entry_id)])

    def _save(self, entries):
        self._backup_today()
        self._write(entries)
        self.entries = entries

    def _write(self, entries):
        def write(f):
            w = csv.writer(f)
            w.writerow([h for _, h in FIELDS])
            for e in sorted(entries, key=lambda e: (e.get("date", ""), e.get("time", ""), _num(e.get("id")))):
                w.writerow([e.get(k, "") for k in KEYS])
        _atomic_write(self.path, write, encoding="utf-8-sig")
        self._stamp = _stamp_of(self.path)

    def _backup_today(self):
        if not os.path.exists(self.path):
            return
        try:
            os.makedirs(self.backup_dir, exist_ok=True)
            dest = os.path.join(self.backup_dir, f"fire_log_{date.today().isoformat()}.csv")
            if not os.path.exists(dest):
                shutil.copy2(self.path, dest)
            old = sorted(p for p in glob.glob(os.path.join(self.backup_dir, "fire_log_*.csv"))
                         if BACKUP_NAME.match(os.path.basename(p)))
            for p in old[:-BACKUPS_TO_KEEP]:
                os.remove(p)
        except OSError:
            pass  # a missed backup must never stop a save


# --------------------------------------------------------------------------
# Export
# --------------------------------------------------------------------------

def write_fire_sheet(wb, entries, settings, first=False):
    """Adds the Fire Alarm Log sheet to an openpyxl workbook: every entry, oldest first, with each call
    point shown with where it is."""
    from openpyxl.styles import Alignment, Font
    from openpyxl.worksheet.table import Table, TableStyleInfo

    where = {cp["id"]: cp["where"] for cp in settings["call_points"]}
    ws = wb.active if first else wb.create_sheet()
    ws.title = "Fire Alarm Log"
    keys = [k for k in KEYS if k != "updated"]
    headers = [HEADER[k] for k in keys]
    ws.append(headers)
    rows = sorted(entries, key=lambda e: (e["date"], e["time"], _num(e["id"])))
    for e in rows:
        row = []
        for k in keys:
            v = e.get(k, "")
            if k == "id":
                v = _num(v) or v
            elif k in ("date", "next_due") and v:
                v = parse_date(v)
            elif k == "time" and v:
                v = parse_time(v)
            elif k == "call_point" and v in where:
                v = f"{v} – {where[v]}"
            row.append(v if v != "" else None)
        ws.append(row)
    widths = {"id": 9, "kind": 15, "date": 12, "time": 8, "call_point": 30, "outcome": 15, "by": 12,
              "action": 50, "notes": 50, "location": 24, "cause": 18}
    for i, k in enumerate(keys, start=1):
        ws.column_dimensions[ws.cell(1, i).column_letter].width = widths.get(k, 16)
    col = {k: i for i, k in enumerate(keys)}
    for r in ws.iter_rows(min_row=2):
        r[col["date"]].number_format = r[col["next_due"]].number_format = "dd/mm/yyyy"
        r[col["time"]].number_format = "hh:mm"
        for k in ("action", "notes"):
            r[col[k]].alignment = Alignment(wrap_text=True, vertical="top")
        for c in r:
            if isinstance(c.value, str) and c.value.startswith("="):
                c.data_type = "s"
    ws.row_dimensions[1].font = Font(bold=True)
    if rows:
        t = Table(displayName="FireAlarmLog", ref=f"A1:{ws.cell(1, len(headers)).column_letter}{len(rows) + 1}")
        t.tableStyleInfo = TableStyleInfo(name="TableStyleMedium2", showRowStripes=True)
        ws.add_table(t)
    ws.freeze_panes = "D2"
