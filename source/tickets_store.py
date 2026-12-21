"""
Ticket storage for OpsDeck: one CSV file, plus the small pure helpers the UI uses
(search, similar past tickets, stats).

data/tickets.csv   every ticket, one row each. Dates are yyyy-mm-dd and times HH:MM so the file
                   sorts and opens cleanly in Excel. Ticket numbers never change once given; the
                   file holds them as references (OPS-0229) and reads plain numbers too.
data/attachments/ files added to a ticket (screenshots, emails), one folder per ticket: OPS-0229/
data/settings.json the category list (new categories typed into the form are added to it), the theme,
                   working hours (for time to fix), how many working days before an open ticket
                   counts as overdue, and the highest ticket number ever given, so a deleted
                   ticket's number is never reused
backups/           a copy of tickets.csv taken before the first change of each day (last 60 kept)

The PC and the laptop share these files through OneDrive. settings.json is always re-read just before
it is saved, so a change made on the other PC isn't overwritten; if OneDrive ever makes a conflict copy
of either file (tickets-LAPTOP.csv), conflict_copies() finds it so the app can warn.

Every save rewrites the whole file through a temporary file and a rename, so a crash mid-save
can never leave a half-written log. If tickets.csv changed on disk since it was read (edited in Excel,
or synced by OneDrive from another PC) it is read again first, so those changes aren't overwritten.
"""

import csv
import glob
import json
import math
import os
import re
import shutil
import time
from collections import Counter
from dataclasses import dataclass, replace
from datetime import date, datetime, time as dtime, timedelta

HEADERS = ["Ticket No", "Date Logged", "Time Logged", "Staff Name", "Issue Description", "Category", "Asset",
           "Action Taken", "Status", "Completed Date", "Completed Time", "Notes", "External Ticket No",
           "Escalated Date"]

PENDING, COMPLETED, NOT_REQUIRED = "Pending", "Completed", "Not Required"
WAITING = "Waiting on Support"   # escalated to an external IT support provider; not overdue on us
OPEN_STATUSES = (PENDING, WAITING)

# tickets are stored by number (1, 2, 3...) and shown as a reference: 229 -> OPS-0229
TICKET_PREFIX = "OPS-"
STATUSES = [PENDING, WAITING, COMPLETED, NOT_REQUIRED]

DEFAULT_CATEGORIES = [
    "Network / Connectivity", "Account / Access Management", "Software / Application Issues",
    "Hardware Issues", "Printer / Peripheral Issues", "Data / File Management",
    "Setup / Installation / Provisioning", "Training / Guidance / Basic Support", "Website / CMS",
    "Security / Incident", "Infrastructure/Telephony/Systems", "CCTV",
]

# time to fix counts only working time; edit these in settings.json (days: 0 = Monday)
DEFAULT_WORK = {"start": "09:00", "end": "18:00", "days": [0, 1, 2, 3, 4]}
DEFAULT_OVERDUE_DAYS = 3

BACKUPS_TO_KEEP = 60
BACKUP_NAME = re.compile(r"tickets_\d{4}-\d{2}-\d{2}\.csv$")  # only the daily copies are pruned
UI_DATE_FMT = "%d/%m/%Y"


class StoreError(Exception):
    """A problem worth showing to the user as it is."""


@dataclass
class Ticket:
    number: int = 0
    date_logged: date | None = None
    time_logged: dtime | None = None
    staff: str = ""
    issue: str = ""
    category: str = ""
    asset: str = ""          # the device or system it was about: "LT-07 Dell laptop", "Reception printer"
    action: str = ""
    status: str = PENDING
    completed_date: date | None = None
    completed_time: dtime | None = None
    notes: str = ""
    external_ref: str = ""   # external IT support ticket reference, when escalated
    escalated_date: date | None = None  # first set to Waiting on Support

    @property
    def ref(self):
        return ticket_ref(self.number)

    @property
    def is_open(self):
        return self.status in OPEN_STATUSES

    @property
    def logged_at(self):
        if self.date_logged is None:
            return None
        return datetime.combine(self.date_logged, self.time_logged or dtime(0, 0))

    @property
    def completed_at(self):
        if self.completed_date is None:
            return None
        return datetime.combine(self.completed_date, self.completed_time or dtime(0, 0))

    def time_taken(self, work=None):
        """Minutes from logged to completed, or None when either end is unknown or it's negative.
        With `work` hours given, only time inside those hours counts (a ticket logged Friday 16:00
        and fixed Monday 10:00 took 2 hours, not 66)."""
        start, end = self.logged_at, self.completed_at
        if start is None or end is None or self.time_logged is None or self.completed_time is None:
            return None
        minutes = (end - start).total_seconds() / 60
        if minutes < 0:
            return None
        if work is None:
            return minutes
        worked = working_minutes(start, end, work)
        # a quick fix done wholly out of hours (early, late, weekend) still took some time
        return worked if worked or start.date() != end.date() else minutes

    def sort_key(self):
        return (self.date_logged or date.min, self.time_logged or dtime(0, 0), self.number)

    def copy(self, **changes):
        return replace(self, **changes)


# --------------------------------------------------------------------------
# Parsing and formatting
# --------------------------------------------------------------------------

def ticket_ref(number):
    return f"{TICKET_PREFIX}{number:04d}"


def parse_date(text):
    """yyyy-mm-dd (the file), or what people type: 22/9/2026, 22/09/26, 22-09-2026, 'today'.
    Returns None for blank; raises ValueError for nonsense."""
    t = (text or "").strip().lower()
    if not t:
        return None
    if t in ("today", "t"):
        return date.today()
    if t in ("yesterday", "y"):
        return date.today() - timedelta(days=1)
    for fmt in ("%Y-%m-%d", "%d/%m/%Y", "%d/%m/%y", "%d-%m-%Y", "%d-%m-%y", "%d.%m.%Y", "%d.%m.%y"):
        try:
            return datetime.strptime(t, fmt).date()
        except ValueError:
            pass
    m = re.fullmatch(r"(\d{1,2})[/.-](\d{1,2})", t)  # day and month only: this year
    if m:
        return date(date.today().year, int(m.group(2)), int(m.group(1)))
    raise ValueError(f"'{text}' isn't a date. Use dd/mm/yyyy.")


def parse_time(text):
    """09:45, 9:45, 0945, 9.45, 'now'. Returns None for blank; raises ValueError for nonsense."""
    t = (text or "").strip().lower()
    if not t:
        return None
    if t in ("now", "n"):
        return datetime.now().time().replace(second=0, microsecond=0)
    m = re.fullmatch(r"(\d{1,2})[:.](\d{2})(?::\d{2})?", t) or re.fullmatch(r"(\d{1,2})(\d{2})", t)
    if m:
        h, mi = int(m.group(1)), int(m.group(2))
        if h < 24 and mi < 60:
            return dtime(h, mi)
    raise ValueError(f"'{text}' isn't a time. Use HH:MM, e.g. 09:45.")


def working_minutes(start, end, work):
    """Minutes between two datetimes that fall inside the working hours `work`."""
    day_start, day_end = parse_time(work["start"]), parse_time(work["end"])
    total, day = 0.0, start.date()
    while day <= end.date():
        if day.weekday() in work["days"]:
            lo = max(start, datetime.combine(day, day_start))
            hi = min(end, datetime.combine(day, day_end))
            if hi > lo:
                total += (hi - lo).total_seconds() / 60
        day += timedelta(days=1)
    return total


def fmt_date(d):
    return d.strftime(UI_DATE_FMT) if d else ""


def fmt_time(t):
    return t.strftime("%H:%M") if t else ""


def fmt_minutes(minutes):
    if minutes is None:
        return ""
    minutes = round(minutes)
    if minutes < 60:
        return f"{minutes} min"
    if minutes < 60 * 24:
        h, m = divmod(minutes, 60)
        return f"{h} h {m:02d} min" if m else f"{h} h"
    days = minutes / (60 * 24)
    return f"{days:.1f} days"


def _row_to_ticket(row):
    def g(key):
        return (row.get(key) or "").strip()
    m = re.search(r"(\d+)\s*$", g("Ticket No"))  # "OPS-0229", or a plain 229 from older files
    number = int(m.group(1)) if m else 0
    status = g("Status")
    return Ticket(
        number=number,
        date_logged=_safe(parse_date, g("Date Logged")),
        time_logged=_safe(parse_time, g("Time Logged")),
        staff=g("Staff Name"),
        issue=g("Issue Description"),
        category=g("Category"),
        asset=g("Asset"),
        action=g("Action Taken"),
        status=status if status in STATUSES else (status or PENDING),
        completed_date=_safe(parse_date, g("Completed Date")),
        completed_time=_safe(parse_time, g("Completed Time")),
        notes=g("Notes"),
        external_ref=g("External Ticket No"),
        escalated_date=_safe(parse_date, g("Escalated Date")),
    )


def _safe(parse, text):
    try:
        return parse(text)
    except ValueError:
        return None


def _ticket_to_row(t):
    return [
        t.ref,
        t.date_logged.isoformat() if t.date_logged else "",
        fmt_time(t.time_logged),
        t.staff, t.issue, t.category, t.asset, t.action, t.status,
        t.completed_date.isoformat() if t.completed_date else "",
        fmt_time(t.completed_time),
        t.notes, t.external_ref,
        t.escalated_date.isoformat() if t.escalated_date else "",
    ]


# --------------------------------------------------------------------------
# The store
# --------------------------------------------------------------------------

class TicketStore:
    def __init__(self, base_dir):
        self.data_dir = os.path.join(base_dir, "data")
        self.backup_dir = os.path.join(base_dir, "backups")
        self.path = os.path.join(self.data_dir, "tickets.csv")
        self.settings_path = os.path.join(self.data_dir, "settings.json")
        self.attach_dir = os.path.join(self.data_dir, "attachments")
        os.makedirs(self.data_dir, exist_ok=True)
        self.tickets = []
        self.settings = {}
        self._stamp = None
        self._settings_stamp = None

    # ---- reading ----------------------------------------------------------
    def load(self):
        self.settings = self._load_settings()
        if not os.path.exists(self.settings_path) or "work_hours" not in _read_json(self.settings_path):
            try:
                self.save_settings()  # so the working hours are there to edit
            except (OSError, StoreError):
                pass
        if not os.path.exists(self.path):
            self._write([])
        with open(self.path, newline="", encoding="utf-8-sig") as f:
            reader = csv.DictReader(f)
            missing = [h for h in ("Ticket No", "Issue Description", "Status") if h not in (reader.fieldnames or [])]
            if missing:
                raise StoreError(f"tickets.csv is missing the column(s): {', '.join(missing)}.\n\n{self.path}")
            self.tickets = [_row_to_ticket(r) for r in reader if any((v or "").strip() for v in r.values())]
        self._stamp = self._file_stamp()
        self._settings_stamp = _stamp_of(self.settings_path)
        # give any row without a number (e.g. typed in by hand) the next free one
        nxt = self.next_number()
        for t in self.tickets:
            if t.number <= 0:
                t.number = nxt
                nxt += 1
        return self.tickets

    def _load_settings(self):
        try:
            with open(self.settings_path, encoding="utf-8") as f:
                data = json.load(f)
        except (OSError, ValueError):
            data = {}
        if not isinstance(data.get("categories"), list) or not data["categories"]:
            data["categories"] = list(DEFAULT_CATEGORIES)
        work = data.get("work_hours")
        try:
            ok = (parse_time(work["start"]) < parse_time(work["end"])
                  and all(isinstance(d, int) and 0 <= d <= 6 for d in work["days"]) and work["days"])
        except (TypeError, KeyError, ValueError):
            ok = False
        if not ok:
            data["work_hours"] = dict(DEFAULT_WORK)
        if not isinstance(data.get("overdue_after_working_days"), int) or data["overdue_after_working_days"] < 1:
            data["overdue_after_working_days"] = DEFAULT_OVERDUE_DAYS
        return data

    @property
    def work(self):
        return self.settings["work_hours"]

    @property
    def categories(self):
        return list(self.settings.get("categories") or DEFAULT_CATEGORIES)

    def get(self, number):
        return next((t for t in self.tickets if t.number == number), None)

    def next_number(self):
        return max(max((t.number for t in self.tickets), default=0), int(self.settings.get("last_number") or 0)) + 1

    def _file_stamp(self):
        return _stamp_of(self.path)

    def changed_on_disk(self):
        """True when tickets.csv or settings.json changed since they were read (OneDrive brought in a
        change from the other PC, or the file was edited in Excel)."""
        return self._file_stamp() != self._stamp or _stamp_of(self.settings_path) != self._settings_stamp

    def conflict_copies(self):
        """Copies OneDrive makes when both PCs changed a file before syncing, e.g. tickets-LAPTOP.csv
        or "tickets (1).csv". Tickets in them aren't in the log until merged by hand."""
        out = []
        for pattern, real in (("tickets*.csv", "tickets.csv"), ("settings*.json", "settings.json")):
            for path in glob.glob(os.path.join(self.data_dir, pattern)):
                if os.path.basename(path).lower() != real:
                    out.append(os.path.basename(path))
        return sorted(out)

    def _reload_if_changed(self):
        if self._stamp is not None and self._file_stamp() != self._stamp:
            self.load()

    def tidy(self, ticket):
        """Spaces collapsed, and a name or category that only differs in capitals from one already in
        the log takes that spelling, so "john smith" and "John  Smith" stay one person."""
        def canon(value, known):
            value = " ".join((value or "").split())
            return next((k for k in known if k.lower() == value.lower()), value)
        others = [t for t in self.tickets if t.number != ticket.number]
        return ticket.copy(staff=canon(ticket.staff, {t.staff for t in others if t.staff}),
                           category=canon(ticket.category, self.categories),
                           asset=canon(ticket.asset, {t.asset for t in others if t.asset}))

    # ---- writing ----------------------------------------------------------
    def add(self, ticket):
        self._reload_if_changed()
        ticket = self.tidy(ticket).copy(number=self.next_number())
        self._write(self.tickets + [ticket])
        self.tickets.append(ticket)
        self._remember_category(ticket.category)
        return ticket

    def update(self, ticket):
        self._reload_if_changed()
        ticket = self.tidy(ticket)
        new = [ticket if t.number == ticket.number else t for t in self.tickets]
        if not any(t.number == ticket.number for t in self.tickets):
            raise StoreError(f"Ticket {ticket.ref} isn't in the log any more.")
        self._write(new)
        self.tickets = new
        self._remember_category(ticket.category)
        return ticket

    def delete(self, number):
        self._reload_if_changed()
        if self.get(number) is None:
            raise StoreError(f"Ticket {ticket_ref(number)} isn't in the log any more.")
        highest = self.next_number() - 1
        self.change_settings(lambda s: s.update(last_number=max(highest, int(s.get("last_number") or 0))))
        new = [t for t in self.tickets if t.number != number]
        self._write(new)
        self.tickets = new
        self._set_aside_attachments(number)

    def _remember_category(self, category):
        if category and category not in self.categories:
            def add(s):
                if category not in s["categories"]:
                    s["categories"].append(category)
            self.change_settings(add)

    def change_settings(self, change):
        """Re-reads settings.json, applies `change` (a function that edits the dict) and saves it, so
        a category added or a number given on the other PC isn't lost by saving a stale copy."""
        data = self._load_settings()
        change(data)
        self.settings = data
        self.save_settings()

    def save_settings(self):
        _atomic_write(self.settings_path, lambda f: json.dump(self.settings, f, indent=2), newline=None)
        self._settings_stamp = _stamp_of(self.settings_path)

    # ---- attachments ------------------------------------------------------
    def attachment_folder(self, number):
        return os.path.join(self.attach_dir, ticket_ref(number))

    def attachments(self):
        """{ticket number: [{"name", "size"}]} for every ticket that has files."""
        out = {}
        try:
            folders = [e for e in os.scandir(self.attach_dir) if e.is_dir()]
        except OSError:
            return out
        for folder in folders:
            m = re.fullmatch(re.escape(TICKET_PREFIX) + r"(\d+)", folder.name)
            if not m:
                continue
            try:
                files = sorted((f for f in os.scandir(folder.path) if f.is_file()), key=lambda f: f.stat().st_mtime)
                out_files = [{"name": f.name, "size": f.stat().st_size} for f in files]
            except OSError:
                continue
            if out_files:
                out[int(m.group(1))] = out_files
        return out

    def add_attachment(self, number, name, data=None, source=None):
        """Copies the file at `source`, or writes the bytes `data`, into the ticket's folder. A name
        already used gets " (2)" added rather than replacing the earlier file. Returns the name used."""
        if self.get(number) is None:
            raise StoreError(f"Ticket {ticket_ref(number)} isn't in the log any more.")
        folder = self.attachment_folder(number)
        os.makedirs(folder, exist_ok=True)
        stem, ext = os.path.splitext(_safe_filename(name))
        dest, n = os.path.join(folder, stem + ext), 2
        while os.path.exists(dest):
            dest = os.path.join(folder, f"{stem} ({n}){ext}")
            n += 1
        if source is not None:
            shutil.copy2(source, dest)
        else:
            with open(dest, "wb") as f:
                f.write(data)
        return os.path.basename(dest)

    def attachment_path(self, number, name):
        path = os.path.join(self.attachment_folder(number), os.path.basename(name))
        if not os.path.isfile(path):
            raise StoreError(f"{name} isn't attached to {ticket_ref(number)} any more.")
        return path

    def remove_attachment(self, number, name):
        """Moves the file to data/attachments/_removed/ rather than deleting it outright."""
        path = self.attachment_path(number, name)
        bin_dir = os.path.join(self.attach_dir, "_removed", ticket_ref(number))
        os.makedirs(bin_dir, exist_ok=True)
        shutil.move(path, os.path.join(bin_dir, f"{datetime.now():%Y%m%d-%H%M%S} {os.path.basename(path)}"))
        try:
            os.rmdir(self.attachment_folder(number))  # only goes when now empty
        except OSError:
            pass

    def _set_aside_attachments(self, number):
        """A deleted ticket's files go to data/attachments/_deleted tickets/, not the bin."""
        folder = self.attachment_folder(number)
        if not os.path.isdir(folder):
            return
        try:
            bin_dir = os.path.join(self.attach_dir, "_deleted tickets")
            os.makedirs(bin_dir, exist_ok=True)
            shutil.move(folder, os.path.join(bin_dir, f"{ticket_ref(number)} {datetime.now():%Y%m%d-%H%M%S}"))
        except OSError:
            pass  # the ticket is already deleted; leftover files do no harm

    def _write(self, tickets):
        self._backup_today()

        def write(f):
            w = csv.writer(f)
            w.writerow(HEADERS)
            for t in sorted(tickets, key=lambda t: t.number):
                w.writerow(_ticket_to_row(t))
        _atomic_write(self.path, write, encoding="utf-8-sig")
        self._stamp = self._file_stamp()

    def _backup_today(self):
        if not os.path.exists(self.path):
            return
        try:
            os.makedirs(self.backup_dir, exist_ok=True)
            dest = os.path.join(self.backup_dir, f"tickets_{date.today().isoformat()}.csv")
            if not os.path.exists(dest):
                shutil.copy2(self.path, dest)
            old = sorted(p for p in glob.glob(os.path.join(self.backup_dir, "tickets_*.csv"))
                         if BACKUP_NAME.match(os.path.basename(p)))
            for path in old[:-BACKUPS_TO_KEEP]:
                os.remove(path)
        except OSError:
            pass  # a missed backup must never stop a ticket being saved


def _stamp_of(path):
    try:
        st = os.stat(path)
        return st.st_mtime_ns, st.st_size
    except OSError:
        return None


def _safe_filename(name):
    name = re.sub(r'[<>:"/\\|?*\x00-\x1f]', "_", os.path.basename(name or "")).strip(" .")
    return name[:120] or "file"


def _read_json(path):
    try:
        with open(path, encoding="utf-8") as f:
            data = json.load(f)
        return data if isinstance(data, dict) else {}
    except (OSError, ValueError):
        return {}


def _atomic_write(path, write, encoding="utf-8", newline=""):
    tmp = path + ".tmp"
    with open(tmp, "w", newline=newline, encoding=encoding) as f:
        write(f)
    # OneDrive or antivirus can hold the file for a moment while it syncs or scans it
    for attempt in range(10):
        try:
            os.replace(tmp, path)
            return
        except PermissionError:
            if attempt == 9:
                raise StoreError(f"Couldn't save {os.path.basename(path)}: it's open in another program "
                                 "(Excel?). Close it and try again.")
            time.sleep(0.3)


# --------------------------------------------------------------------------
# Search, similar tickets, stats
# --------------------------------------------------------------------------

def matches(ticket, words):
    """True when every search word appears somewhere in the ticket."""
    if not words:
        return True
    hay = " ".join((ticket.ref, f"#{ticket.number}", str(ticket.number), ticket.staff, ticket.issue, ticket.category,
                    ticket.asset, ticket.action, ticket.status, ticket.notes, ticket.external_ref,
                    fmt_date(ticket.date_logged))).lower()
    return all(w in hay for w in words)


_STOP = set("""a an the and or but of for to in on at by with from into onto about as is was were be been
being are am it its this that these those there their they them he she his her him i me my we our you your
user users staff member wanted wants want needed needs need asked asking help please could would can cant
cannot can't unable not no issue issues problem problems request requested has have had do does did done
get got getting set up also via using use used when what which who why how all any some new""".split())


def _words(text):
    out = set()
    for w in re.findall(r"[a-z0-9]+", (text or "").lower()):
        if len(w) < 3 or w in _STOP:
            continue
        if len(w) > 4 and w.endswith("s") and not w.endswith("ss"):
            w = w[:-1]
        out.add(w)
    return out


def similar_tickets(text, tickets, limit=3, exclude=None):
    """Past tickets whose issue reads like `text` and that have a fix written down, best first.
    Scored by shared words, rarer words counting for more; tickets with the same fix appear once."""
    query = _words(text)
    if not query:
        return []
    docs = [(t, _words(t.issue + " " + t.category)) for t in tickets
            if t.action and t.number != exclude]
    df = Counter(w for _, ws in docs for w in ws)
    n = max(len(docs), 1)
    idf = {w: math.log((n + 1) / (c + 0.5)) for w, c in df.items()}
    q_norm = math.sqrt(sum(idf.get(w, 0) ** 2 for w in query)) or 1
    scored = []
    for t, ws in docs:
        shared = query & ws
        if not shared:
            continue
        d_norm = math.sqrt(sum(idf[w] ** 2 for w in ws)) or 1
        score = sum(idf[w] ** 2 for w in shared) / (q_norm * d_norm)
        if score >= 0.15:
            scored.append((score, t.sort_key(), t))
    scored.sort(key=lambda s: (s[0], s[1]), reverse=True)
    out, seen = [], set()
    for _, _, t in scored:
        key = t.action.strip().lower()
        if key in seen:
            continue
        seen.add(key)
        out.append(t)
        if len(out) == limit:
            break
    return out


def month_counts(tickets, months=12, today=None):
    """[(first day of month, count)] for the last `months` months, oldest first."""
    today = today or date.today()
    y, m = today.year, today.month
    starts = []
    for _ in range(months):
        starts.append(date(y, m, 1))
        y, m = (y, m - 1) if m > 1 else (y - 1, 12)
    starts.reverse()
    counts = Counter((t.date_logged.year, t.date_logged.month) for t in tickets if t.date_logged)
    return [(s, counts.get((s.year, s.month), 0)) for s in starts]


def median(values):
    values = sorted(v for v in values if v is not None)
    if not values:
        return None
    mid = len(values) // 2
    return values[mid] if len(values) % 2 else (values[mid - 1] + values[mid]) / 2


# --------------------------------------------------------------------------
# Export
# --------------------------------------------------------------------------

def export_xlsx(tickets, path):
    """A fresh workbook with the tickets as an Excel table, for reports or sending on."""
    from openpyxl import Workbook

    wb = Workbook()
    write_tickets_sheet(wb.active, tickets)
    wb.save(path)


def write_tickets_sheet(ws, tickets):
    """Fills the worksheet `ws` with the tickets as an Excel table."""
    from openpyxl.styles import Alignment, Font
    from openpyxl.worksheet.table import Table, TableStyleInfo

    ws.title = "IT Support"
    ws.append(HEADERS)
    for t in sorted(tickets, key=lambda t: t.number):
        ws.append([t.ref, t.date_logged, t.time_logged, t.staff, t.issue, t.category, t.asset or None, t.action,
                   t.status, t.completed_date, t.completed_time, t.notes or None, t.external_ref or None,
                   t.escalated_date])
    widths = [15, 13, 11, 22, 50, 32, 24, 60, 20, 15, 15, 30, 18, 15]
    for i, w in enumerate(widths, start=1):
        ws.column_dimensions[ws.cell(1, i).column_letter].width = w
    col = {h: i for i, h in enumerate(HEADERS)}
    for row in ws.iter_rows(min_row=2):
        for h in ("Date Logged", "Completed Date", "Escalated Date"):
            row[col[h]].number_format = "dd/mm/yyyy"
        for h in ("Time Logged", "Completed Time"):
            row[col[h]].number_format = "hh:mm"
        for c in (row[col["Issue Description"]], row[col["Action Taken"]], row[col["Notes"]]):
            c.alignment = Alignment(wrap_text=True, vertical="top")
        for c in row:
            if isinstance(c.value, str) and c.value.startswith("="):
                c.data_type = "s"  # text like "=> restarted" stays text, not a broken formula
    ws.row_dimensions[1].font = Font(bold=True)
    if tickets:
        last_col = ws.cell(1, len(HEADERS)).column_letter
        table = Table(displayName="ItSupport", ref=f"A1:{last_col}{len(tickets) + 1}")
        table.tableStyleInfo = TableStyleInfo(name="TableStyleMedium2", showRowStripes=True)
        ws.add_table(table)
    ws.freeze_panes = "A2"
