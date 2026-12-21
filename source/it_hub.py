"""
OpsDeck — IT & Facilities Operations
=====================================

A local desktop app for IT support tickets, the IT asset register, supplier contacts, and the office
fire alarm log, in one place. Tickets live in data/tickets.csv (see tickets_store.py), assets in
data/assets.csv with their history (see assets_store.py), and the fire alarm log in data/fire_log.csv
(see fire_store.py).

The window is a native Windows window (pywebview, on the Edge WebView2 engine that ships with
Windows 11) showing the page in ui/. That page talks to the Api class below; nothing is served
to the network and nothing is loaded from the internet.

  Tickets    list with search, status tabs, category and period filters; a ticket opens in a
             side panel with Edit, Mark completed, Log again, Copy reply, attachments and Delete
  Waiting    tickets escalated to external support have their own status, so they don't count as overdue
  New        one form: Save as pending (fix later) or Complete (done now). Staff names are
             suggested from past tickets, and past tickets with a similar issue are offered
             with their fix
  Insights   tickets per month, by category, who asks most, time to fix
  Export     the whole log, or just the filtered tickets, as an Excel table
  Report     a month's or quarter's summary for management, or the asset register, saved as a PDF
             (drawn by Microsoft Edge, which comes with Windows, running hidden)
  Assets     PCs, laptops, phones, tablets, SIM cards, printers and the rest: who has what, where,
             warranty / PAT / contract dates, and a history of every change, repair and note
  People     everyone with kit or tickets: what they hold and what they've asked for
  Fire alarm weekly tests (with the call point to use next), activations, servicing visits and drills;
             the log book saved as a PDF

Folder layout (the folder holding the .exe; when run from source, the folder above source/):
  OpsDeck.exe
  data/      tickets.csv, assets.csv, asset_history.csv, fire_log.csv, settings.json, error.log,
             attachments/ (one folder per ticket)
  backups/   a copy of each CSV every day it changes (last 60 kept)
  source/    this file, tickets_store.py, assets_store.py, fire_store.py, the one-off imports, ui/, icon,
             build_exe.bat
"""

import base64
import ctypes
import glob
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import traceback
from datetime import date, datetime

import webview

try:
    from version import APP_VERSION
except ImportError:
    APP_VERSION = ""

from assets_store import (
    ASSET_PREFIX, EVENT_KINDS, FIELDS as ASSET_FIELDS, INACTIVE_STATUSES, AssetStore, write_assets_sheets,
)
from fire_store import (
    KINDS as FIRE_KINDS, LISTS as FIRE_LISTS, OUTCOMES as FIRE_OUTCOMES, FireStore, clean_fire_settings,
    write_fire_sheet,
)
from tickets_store import (
    COMPLETED, OPEN_STATUSES, PENDING, STATUSES, TICKET_PREFIX, WAITING, StoreError, Ticket, TicketStore,
    parse_date, parse_time, similar_tickets, ticket_ref, write_tickets_sheet,
)

APP_TITLE = "OpsDeck"
SOURCE_DIR = os.path.dirname(os.path.abspath(__file__))


def app_dir():
    """The folder holding the .exe, or the folder above source/ when run as a script."""
    if getattr(sys, "frozen", False):
        return os.path.dirname(sys.executable)
    return os.path.dirname(SOURCE_DIR)


def ui_dir():
    return os.path.join(getattr(sys, "_MEIPASS", SOURCE_DIR), "ui")


BASE_DIR = app_dir()


def log_error(text):
    try:
        with open(os.path.join(BASE_DIR, "data", "error.log"), "a", encoding="utf-8") as f:
            f.write(f"--- {datetime.now():%Y-%m-%d %H:%M:%S}\n{text}\n")
    except OSError:
        pass


# where workstation inventory scripts save their JSON snapshots (configurable via settings.json "pc_info_folder")
PC_INFO_SUBPATH = os.path.join("data", "pc_info")


def pc_info_folder(settings):
    """The PC Info results folder: settings.json "pc_info_folder" if set, otherwise data/pc_info
    next to the application."""
    chosen = (settings.get("pc_info_folder") or "").strip()
    if chosen:
        return chosen
    candidate = os.path.join(BASE_DIR, PC_INFO_SUBPATH)
    return candidate if os.path.isdir(candidate) else ""


def ticket_json(t, work, files=None):
    return {
        "number": t.number,
        "ref": t.ref,
        "date_logged": t.date_logged.isoformat() if t.date_logged else "",
        "time_logged": t.time_logged.strftime("%H:%M") if t.time_logged else "",
        "staff": t.staff,
        "issue": t.issue,
        "category": t.category,
        "asset": t.asset,
        "action": t.action,
        "status": t.status,
        "completed_date": t.completed_date.isoformat() if t.completed_date else "",
        "completed_time": t.completed_time.strftime("%H:%M") if t.completed_time else "",
        "notes": t.notes,
        "external_ref": t.external_ref,
        "escalated_date": t.escalated_date.isoformat() if t.escalated_date else "",
        "attachments": (files or {}).get(t.number, []),
        "minutes": t.time_taken(work),        # working time
        "clock_minutes": t.time_taken(),      # start to finish on the clock
    }


def ticket_from_form(data, existing):
    """Builds the ticket to save from the form, checking it as the old Excel log was kept.
    Raises ValueError with a message for the form."""
    def s(key):
        return str(data.get(key) or "").strip()

    status = s("status") or PENDING
    if status not in STATUSES:
        raise ValueError(f"Unknown status '{status}'.")
    staff, issue, category, action = s("staff"), s("issue"), s("category"), s("action")
    if not staff:
        raise ValueError("Who is the ticket for? Enter the staff name.")
    if not issue:
        raise ValueError("Describe the issue.")
    if not category:
        raise ValueError("Choose a category.")
    date_logged = parse_date(s("date_logged")) or date.today()
    time_logged = parse_time(s("time_logged"))
    completed_date = parse_date(s("completed_date"))
    completed_time = parse_time(s("completed_time"))
    if status == COMPLETED:
        if not re.search(r"[A-Za-z0-9]", action):
            raise ValueError("Write what you did under Resolution before completing the ticket.")
        now = datetime.now()
        completed_date = completed_date or now.date()
        if completed_time is None:
            completed_time = now.time().replace(second=0, microsecond=0)
        start = datetime.combine(date_logged, time_logged or completed_time)
        if datetime.combine(completed_date, completed_time) < start:
            raise ValueError("The completed date and time are before the ticket was logged.")
    elif status in OPEN_STATUSES:
        completed_date = completed_time = None
    escalated = existing.escalated_date if existing else None
    if status == WAITING and escalated is None:
        escalated = date.today()  # the day it was first passed to external support
    return (existing or Ticket()).copy(
        date_logged=date_logged, time_logged=time_logged, staff=staff, issue=issue, category=category,
        asset=s("asset"), action=action, status=status, completed_date=completed_date,
        completed_time=completed_time, notes=s("notes"), external_ref=s("external_ref"), escalated_date=escalated,
    )


CONTACT_KEYS = ("service", "company", "name", "phone", "email", "notes")


def clean_contacts(data):
    """A list of contacts, each with the CONTACT_KEYS as plain text; empty rows are dropped."""
    if not isinstance(data, list):
        raise ValueError("The contacts list wasn't readable.")
    out = []
    for c in data:
        if not isinstance(c, dict):
            continue
        row = {k: " ".join(str(c.get(k) or "").split()) for k in CONTACT_KEYS}
        if not (row["company"] or row["name"]):
            continue
        out.append(row)
    return out


class Api:
    """Everything the page can ask for. Each call returns plain JSON-able data; failures come back
    as {"ok": False, "error": "..."} so the page can show them."""

    def __init__(self, store, assets, fire):
        self._store = store
        self._assets = assets
        self._fire = fire
        self._lock = threading.Lock()
        self._window = None
        self._fullscreen = False

    def toggle_fullscreen(self):
        """Full screen on/off (F11 or Tools > Full screen)."""
        if not self._window:
            return {"ok": False, "error": "Full screen only works in the app window."}
        try:
            self._window.toggle_fullscreen()
        except Exception as e:  # noqa: BLE001
            log_error(traceback.format_exc())
            return {"ok": False, "error": f"Couldn't switch full screen: {e}"}
        self._fullscreen = not self._fullscreen
        return {"ok": True, "on": self._fullscreen}

    def _state(self):
        store, assets, fire = self._store, self._assets, self._fire
        files = store.attachments()
        return {
            "ok": True,
            "tickets": [ticket_json(t, store.work, files) for t in store.tickets],
            "assets": assets.assets,
            "history": assets.history,
            "asset_lists": assets.lists,
            "asset_fields": ASSET_FIELDS,
            "asset_prefix": ASSET_PREFIX,
            "inactive_statuses": INACTIVE_STATUSES,
            "event_kinds": EVENT_KINDS,
            "fire": fire.entries,
            "fire_settings": fire.settings,
            "fire_kinds": FIRE_KINDS,
            "fire_outcomes": FIRE_OUTCOMES,
            "fire_lists": FIRE_LISTS,
            "contacts": store.settings.get("contacts") or [],
            "conflicts": self._conflicts(),
            "work": store.work,
            "overdue_days": store.settings["overdue_after_working_days"],
            "categories": store.categories,
            "path": store.path,
            "prefix": TICKET_PREFIX,
            "theme": store.settings.get("theme", "system"),
            "people_groups": store.settings.get("people_groups") or {},
            "today": date.today().isoformat(),
            "version": APP_VERSION,
        }

    def _conflicts(self):
        return self._store.conflict_copies() + self._assets.conflict_copies() + self._fire.conflict_copies()

    def _load_all(self):
        self._store.load()
        self._assets.load()
        self._fire.load()

    def load(self):
        with self._lock:
            try:
                self._load_all()
                return self._state()
            except (OSError, StoreError) as e:
                log_error(traceback.format_exc())
                return {"ok": False, "error": f"Couldn't read the data files: {e}"}

    def refresh(self):
        """Called when the window gets the focus: re-reads the files only if they changed on disk
        (OneDrive brought in tickets logged on the other PC)."""
        with self._lock:
            try:
                if not any(s.changed_on_disk() for s in (self._store, self._assets, self._fire)):
                    return {"ok": True, "unchanged": True, "conflicts": self._conflicts()}
                self._load_all()
                state = self._state()
                state["changed"] = True
                return state
            except (OSError, StoreError) as e:
                log_error(traceback.format_exc())
                return {"ok": False, "error": f"Couldn't re-read the data files: {e}"}

    def save(self, data):
        with self._lock:
            try:
                number = int(data.get("number") or 0)
                existing = self._store.get(number) if number else None
                if number and existing is None:
                    return {"ok": False, "error": f"Ticket {ticket_ref(number)} isn't in the log any more. Reload and try again."}
                ticket = ticket_from_form(data, existing)
                saved = self._store.update(ticket) if existing else self._store.add(ticket)
                state = self._state()
                state["saved"] = saved.number
                return state
            except ValueError as e:
                return {"ok": False, "error": str(e)}
            except (OSError, StoreError) as e:
                log_error(traceback.format_exc())
                return {"ok": False, "error": f"The ticket wasn't saved: {e}"}

    def delete(self, number):
        with self._lock:
            try:
                self._store.delete(int(number))
                return self._state()
            except (OSError, StoreError) as e:
                log_error(traceback.format_exc())
                return {"ok": False, "error": f"The ticket wasn't deleted: {e}"}

    def similar(self, text, exclude=0):
        found = similar_tickets(text or "", self._store.tickets, limit=3, exclude=int(exclude or 0) or None)
        return [ticket_json(t, self._store.work) for t in found]

    def set_theme(self, theme):
        with self._lock:
            try:
                self._store.change_settings(lambda s: s.update(theme=theme))
            except (OSError, StoreError):
                pass
        return True

    PERSON_GROUPS = ("staff", "former", "team", "external")

    def set_person_group(self, name, group):
        """Marks someone as current staff, former staff, a team or shared item, or external (a supplier,
        contractor...), for the People page. Kept in settings.json by name, lower case."""
        key = " ".join(str(name or "").split()).lower()
        if not key or group not in self.PERSON_GROUPS:
            return {"ok": False, "error": "Pick staff, former staff, team or external."}
        with self._lock:
            try:
                self._store.change_settings(lambda s: s.setdefault("people_groups", {}).__setitem__(key, group))
                return self._state()
            except (OSError, StoreError) as e:
                log_error(traceback.format_exc())
                return {"ok": False, "error": f"Couldn't save that: {e}"}

    # ---- assets -------------------------------------------------------------
    def _people(self):
        return {t.staff for t in self._store.tickets if t.staff}

    def save_asset(self, data, note=""):
        with self._lock:
            try:
                self._assets._reload_if_changed()
                asset_id = str(data.get("id") or "").strip()
                existing = self._assets.get(asset_id) if asset_id else None
                if asset_id and existing is None:
                    return {"ok": False, "error": f"{asset_id} isn't in the register any more. Reload and try again."}
                asset = self._assets.clean(data, existing, self._people())
                note = (note or "").strip()
                saved = self._assets.update(asset, note) if existing else self._assets.add(asset, note)
                state = self._state()
                state["saved"] = saved["id"]
                return state
            except ValueError as e:
                return {"ok": False, "error": str(e)}
            except (OSError, StoreError) as e:
                log_error(traceback.format_exc())
                return {"ok": False, "error": f"The asset wasn't saved: {e}"}

    def delete_asset(self, asset_id):
        with self._lock:
            try:
                self._assets.delete(str(asset_id))
                return self._state()
            except (OSError, StoreError) as e:
                log_error(traceback.format_exc())
                return {"ok": False, "error": f"The asset wasn't deleted: {e}"}

    def log_asset_event(self, data):
        with self._lock:
            try:
                def s(k):
                    return str(data.get(k) or "").strip()
                self._assets.log_event(s("asset"), s("kind"), s("when"), s("details"), s("cost"), s("supplier"),
                                       s("next_due"))
                state = self._state()
                state["saved"] = s("asset")
                return state
            except ValueError as e:
                return {"ok": False, "error": str(e)}
            except (OSError, StoreError) as e:
                log_error(traceback.format_exc())
                return {"ok": False, "error": f"The entry wasn't saved: {e}"}

    def delete_asset_event(self, when, asset_id, kind, details):
        with self._lock:
            try:
                self._assets.delete_event((when, asset_id, kind, details))
                return self._state()
            except (OSError, StoreError) as e:
                log_error(traceback.format_exc())
                return {"ok": False, "error": f"The entry wasn't removed: {e}"}

    def pc_info(self):
        """Every PC's details saved by "Collect PC info.bat". Only read, never changed."""
        folder = pc_info_folder(self._store.settings)
        if not folder:
            return {"ok": False, "error": "The PC Info folder wasn't found. Create data\\pc_info next to the app "
                                          "or set \"pc_info_folder\" in data\\settings.json."}
        files = []
        for path in sorted(glob.glob(os.path.join(folder, "*.json"))):
            entry = {"file": os.path.basename(path)}
            try:
                with open(path, encoding="utf-8-sig") as f:
                    entry["data"] = json.load(f)
            except (OSError, ValueError) as e:
                entry["error"] = f"Couldn't read it: {e}"
            files.append(entry)
        return {"ok": True, "folder": folder, "files": files}

    def open_pc_info_folder(self):
        folder = pc_info_folder(self._store.settings)
        return self.open_path(os.path.dirname(folder) if folder else self._store.data_dir)

    # ---- fire alarm log -----------------------------------------------------
    def save_fire(self, data):
        """A weekly test, activation, service visit or drill, new or edited."""
        with self._lock:
            try:
                self._fire._reload_if_changed()
                entry_id = str(data.get("id") or "").strip()
                existing = self._fire.get(entry_id) if entry_id else None
                if entry_id and existing is None:
                    return {"ok": False, "error": "That entry isn't in the log any more. Reload and try again."}
                entry = self._fire.clean(data, existing)
                saved = self._fire.update(entry) if existing else self._fire.add(entry)
                state = self._state()
                state["saved"] = saved["id"]
                return state
            except ValueError as e:
                return {"ok": False, "error": str(e)}
            except (OSError, StoreError) as e:
                log_error(traceback.format_exc())
                return {"ok": False, "error": f"The entry wasn't saved: {e}"}

    def delete_fire(self, entry_id):
        with self._lock:
            try:
                self._fire.delete(str(entry_id))
                return self._state()
            except (OSError, StoreError) as e:
                log_error(traceback.format_exc())
                return {"ok": False, "error": f"The entry wasn't deleted: {e}"}

    def save_fire_settings(self, data):
        """The site's details, test day and call points (kept in settings.json under "fire")."""
        with self._lock:
            try:
                clean = clean_fire_settings(data or {})
                self._store.change_settings(lambda s: s.__setitem__("fire", clean))
                return self._state()
            except ValueError as e:
                return {"ok": False, "error": str(e)}
            except (OSError, StoreError) as e:
                log_error(traceback.format_exc())
                return {"ok": False, "error": f"Couldn't save that: {e}"}

    # ---- contacts -------------------------------------------------------------
    def save_contacts(self, data):
        """The whole contacts list (kept in settings.json under "contacts")."""
        with self._lock:
            try:
                clean = clean_contacts(data)
                self._store.change_settings(lambda s: s.__setitem__("contacts", clean))
                return self._state()
            except ValueError as e:
                return {"ok": False, "error": str(e)}
            except (OSError, StoreError) as e:
                log_error(traceback.format_exc())
                return {"ok": False, "error": f"Couldn't save the contacts: {e}"}

    # ---- attachments --------------------------------------------------------
    def attach(self, number):
        """Lets the user pick files and copies them into the ticket's folder."""
        open_kind = getattr(getattr(webview, "FileDialog", None), "OPEN", None) or webview.OPEN_DIALOG
        try:
            chosen = self._window.create_file_dialog(open_kind, allow_multiple=True)
        except Exception as e:
            return {"ok": False, "error": f"Couldn't open the file picker: {e}"}
        if not chosen:
            return {"ok": False, "cancelled": True}
        paths = [chosen] if isinstance(chosen, str) else list(chosen)
        return self._add_files(int(number), [(os.path.basename(p), None, p) for p in paths])

    def paste_attachment(self, number, name, data_b64):
        """A screenshot pasted (Ctrl+V) into an open ticket."""
        try:
            data = base64.b64decode(data_b64.split(",", 1)[-1])
        except (ValueError, TypeError):
            return {"ok": False, "error": "That didn't paste as an image."}
        return self._add_files(int(number), [(name, data, None)])

    def _add_files(self, number, files):
        with self._lock:
            try:
                names = [self._store.add_attachment(number, name, data=data, source=src) for name, data, src in files]
                state = self._state()
                state["added"] = names
                return state
            except (OSError, StoreError) as e:
                log_error(traceback.format_exc())
                return {"ok": False, "error": f"The file wasn't attached: {e}"}

    def open_attachment(self, number, name):
        try:
            os.startfile(self._store.attachment_path(int(number), name))
            return {"ok": True}
        except (OSError, StoreError) as e:
            return {"ok": False, "error": str(e)}

    def remove_attachment(self, number, name):
        with self._lock:
            try:
                self._store.remove_attachment(int(number), name)
                return self._state()
            except (OSError, StoreError) as e:
                log_error(traceback.format_exc())
                return {"ok": False, "error": f"The file wasn't removed: {e}"}

    def open_attachments_folder(self, number):
        folder = self._store.attachment_folder(int(number))
        os.makedirs(folder, exist_ok=True)
        return self.open_path(folder)

    # ---- report -------------------------------------------------------------
    def save_report(self, html, default_name):
        """Saves the report page (built by the UI) as a PDF, drawn by Edge running hidden. If Edge
        can't do it the page is saved as .html instead, which prints to PDF from any browser."""
        save_kind = getattr(getattr(webview, "FileDialog", None), "SAVE", None) or webview.SAVE_DIALOG
        try:
            chosen = self._window.create_file_dialog(save_kind, save_filename=default_name,
                                                     file_types=("PDF document (*.pdf)",))
        except Exception as e:
            return {"ok": False, "error": f"Couldn't open the save dialog: {e}"}
        if not chosen:
            return {"ok": False, "cancelled": True}
        path = chosen if isinstance(chosen, str) else chosen[0]
        if not path.lower().endswith(".pdf"):
            path += ".pdf"
        work = tempfile.mkdtemp(prefix="it_facilities_hub_report_")
        try:
            page = os.path.join(work, "report.html")
            with open(page, "w", encoding="utf-8") as f:
                f.write(html)
            if html_to_pdf(page, path, work):
                return {"ok": True, "path": path}
            fallback = path[:-4] + ".html"
            shutil.copyfile(page, fallback)
            return {"ok": True, "path": fallback, "html": True}
        except OSError as e:
            log_error(traceback.format_exc())
            return {"ok": False, "error": f"The report wasn't saved: {e}"}
        finally:
            shutil.rmtree(work, ignore_errors=True)

    def export(self, numbers=None, asset_ids=None, what="all"):
        """what: "all" (tickets, assets, asset history and the fire alarm log), "tickets", "assets" or "fire".
        numbers / asset_ids narrow it to what the filters are showing."""
        tickets = self._store.tickets
        if numbers is not None:
            wanted = {int(n) for n in numbers}
            tickets = [t for t in tickets if t.number in wanted]
        assets, history = self._assets.assets, self._assets.history
        if asset_ids is not None:
            wanted_a = set(asset_ids)
            assets = [a for a in assets if a["id"] in wanted_a]
            history = [h for h in history if h["asset"] in wanted_a]
        filtered = numbers is not None or asset_ids is not None
        name = {"all": "OpsDeck", "tickets": "IT Support Log", "assets": "IT Asset Register",
                "fire": "Fire Alarm Log"}.get(what, "OpsDeck")
        default = f"{name} {date.today():%Y-%m-%d}{' (filtered)' if filtered else ''}.xlsx"
        save_kind = getattr(getattr(webview, "FileDialog", None), "SAVE", None) or webview.SAVE_DIALOG
        try:
            chosen = self._window.create_file_dialog(save_kind, save_filename=default,
                                                     file_types=("Excel workbook (*.xlsx)",))
        except Exception as e:
            return {"ok": False, "error": f"Couldn't open the save dialog: {e}"}
        if not chosen:
            return {"ok": False, "cancelled": True}
        path = chosen if isinstance(chosen, str) else chosen[0]
        if not path.lower().endswith(".xlsx"):
            path += ".xlsx"
        try:
            from openpyxl import Workbook
            wb = Workbook()
            if what in ("all", "tickets"):
                write_tickets_sheet(wb.active, tickets)
            if what in ("all", "assets"):
                write_assets_sheets(wb, assets, history, first=what == "assets")
            if what in ("all", "fire"):
                write_fire_sheet(wb, self._fire.entries, self._fire.settings, first=what == "fire")
            wb.save(path)
        except Exception as e:
            log_error(traceback.format_exc())
            return {"ok": False, "error": f"Export failed: {e}"}
        return {"ok": True, "path": path, "count": len(tickets), "assets": len(assets), "fire": len(self._fire.entries)}

    def open_path(self, path):
        try:
            os.startfile(path)
            return True
        except OSError:
            return False

    def open_data_folder(self):
        return self.open_path(os.path.dirname(self._store.path))

    def email_reply(self, to, subject, body):
        """Opens a new email in the PC's mail app (Outlook) with the reply filled in, ready to check
        and send. Nothing is sent by this app."""
        from urllib.parse import quote
        body = str(body or "").replace("\r\n", "\n").replace("\n", "\r\n")
        url = f"mailto:{quote(str(to or '').strip(), safe='@.,;+')}?subject={quote(str(subject or ''))}&body={quote(body)}"
        try:
            os.startfile(url)
            return {"ok": True}
        except OSError as e:
            log_error(traceback.format_exc())
            return {"ok": False, "error": f"Couldn't open an email: {e}. Check that Outlook is set as the default email app."}


# --------------------------------------------------------------------------
# Start-up
# --------------------------------------------------------------------------

_instance_mutex = None


def already_running():
    global _instance_mutex
    try:
        kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
        kernel32.CreateMutexW.restype = ctypes.c_void_p
        _instance_mutex = kernel32.CreateMutexW(None, False, "Local\\OPS-Hub")
        return ctypes.get_last_error() == 183  # ERROR_ALREADY_EXISTS
    except (AttributeError, OSError):
        return False


def find_edge():
    for base in (os.environ.get("ProgramFiles(x86)"), os.environ.get("ProgramFiles"), os.environ.get("LOCALAPPDATA")):
        path = os.path.join(base or "", "Microsoft", "Edge", "Application", "msedge.exe")
        if base and os.path.isfile(path):
            return path
    return None


def html_to_pdf(page, pdf, work):
    """Prints `page` to `pdf` with a hidden Edge. Its own profile folder keeps it apart from any Edge
    windows already open. Returns True when the PDF was written."""
    edge = find_edge()
    if not edge:
        return False
    # Started from the taskbar or Explorer, Windows gives the app __COMPAT_LAYER=DetectorsAppHealth;
    # Edge inherits it and then quits at once without printing anything, so it's left out.
    env = {k: v for k, v in os.environ.items() if k.upper() != "__COMPAT_LAYER"}
    try:
        if os.path.exists(pdf):
            os.remove(pdf)
        run = subprocess.run([edge, "--headless", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
                              f"--user-data-dir={os.path.join(work, 'edge')}", "--no-pdf-header-footer",
                              f"--print-to-pdf={pdf}", "file:///" + page.replace(os.sep, "/")],
                             timeout=90, stdin=subprocess.DEVNULL, capture_output=True, env=env,
                             creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    except (OSError, subprocess.SubprocessError):
        log_error(traceback.format_exc())
        return False
    if os.path.isfile(pdf) and os.path.getsize(pdf) > 0:
        return True
    log_error(f"Edge didn't write the PDF (exit code {run.returncode}).\n"
              f"{run.stderr.decode(errors='replace')[-2000:]}")
    return False


def windows_uses_dark():
    try:
        import winreg
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER,
                            r"Software\Microsoft\Windows\CurrentVersion\Themes\Personalize") as key:
            return winreg.QueryValueEx(key, "AppsUseLightTheme")[0] == 0
    except OSError:
        return False


def message_box(text, error=False):
    ctypes.windll.user32.MessageBoxW(None, text, APP_TITLE, 0x10 if error else 0x40)


def main():
    if getattr(sys, "frozen", False) and os.path.basename(app_dir()).lower() == "archive":
        # an old copy: started from here it would find no data and begin an empty register
        message_box(f"This is an old copy of {APP_TITLE}, kept in the Archive folder.\n\n"
                    f"Open \"{APP_TITLE}.exe\" in the folder above instead.", error=True)
        return
    if already_running():
        message_box(f"{APP_TITLE} is already open. It may be behind another window.")
        return
    store = TicketStore(BASE_DIR)
    api = Api(store, AssetStore(BASE_DIR, store), FireStore(BASE_DIR, store))
    theme = store._load_settings().get("theme", "system")
    dark = theme == "dark" or (theme == "system" and windows_uses_dark())
    window = webview.create_window(
        APP_TITLE, os.path.join(ui_dir(), "index.html"), js_api=api,
        width=1400, height=880, min_size=(1100, 680), maximized=True, background_color="#000000" if dark else "#f5f5f7",
        text_select=True,
    )
    api._window = window
    try:
        # the old name kept for the window's own storage, so the theme and label sheet chosen before carry on
        webview.start(http_server=True, private_mode=False,
                      storage_path=os.path.join(os.environ.get("LOCALAPPDATA", BASE_DIR), "OpsDeck"),
                      icon=os.path.join(ui_dir(), "icon.ico"))
    except Exception:
        log_error(traceback.format_exc())
        message_box("The app couldn't open its window. Microsoft Edge WebView2 may be missing.\n\n"
                    "Details are in data\\error.log.", error=True)


if __name__ == "__main__":
    main()
