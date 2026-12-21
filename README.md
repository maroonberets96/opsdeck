# OpsDeck

An offline Windows desktop app for IT support ticketing, IT asset management, staff kit tracking, supplier contacts, and office fire alarm compliance logging.

OpsDeck runs in a native Windows window (via `pywebview` and Microsoft Edge WebView2) and stores everything in plain, Excel-friendly CSV and JSON files with automatic daily backups and multi-PC sync conflict detection. No cloud server, database daemon, or internet connection is required.

## Features

### IT Support & Ticketing
- **Ticket workflow**: Log new tickets (`N`), track `Pending`, `Waiting on Support` (escalated to an external IT provider), `Completed`, and `Not Required` statuses, and monitor working-hours SLA / overdue counts.
- **Similar past fixes**: Automatically surfaces previous resolved tickets with matching keywords so recurring problems can be fixed faster.
- **Asset linking & attachments**: Link tickets to specific devices in the asset register (the requester's assigned kit is listed first), paste screenshots directly with `Ctrl+V`, attach files, copy ready-to-send status replies, or log follow-up tickets.
- **Support insights**: Monthly ticket volume, breakdown by category, top requesters, devices with the most tickets, and median working-hours resolution time.
- **Supplier contacts**: Built-in directory for external IT support, managed print, telecoms, and facilities contractors (`data/settings.json`).

### IT Asset Register & People
- **Full device lifecycle**: Track desktops, laptops, tablets, mobile phones, SIM cards, monitors, printers, routers, switches, access points, servers, docks, headsets, and telecom/internet lines — with dynamic type-specific fields (specs, OS, licences, SIM ICCID/tariff/contract end, warranty, PAT test, and servicing dates).
- **Automatic audit history**: Every assignment, status change, field edit, repair, service, PAT test, or note is logged chronologically in `data/asset_history.csv`.
- **Shared site equipment**: Distinguish personal kit from shared site equipment (printers, routers, access points, TVs) under a dedicated **At sites** view.
- **Proactive alerts**:
  - **Needs attention**: Upcoming or overdue PAT tests and servicing (within 30 days), expiring warranties or SIM/telecom contracts (within 60 days), and damaged/in-repair kit.
  - **Tidy up**: Missing serial numbers or locations, spare kit still assigned to someone, or equipment still held by former staff.
- **Avery PDF asset labels**: Generate print-ready A4 PDF sticky labels for **Avery L7163** (14/sheet), **L7651** (65/sheet), and **L7656** (84/sheet), with start-position selection for part-used sheets and an alignment outline test mode.
- **Workstation JSON import**: Bulk-reconcile hardware specs (make, model, serial, hostname, Windows version, CPU, RAM, storage, MAC address) from workstation JSON snapshots in `data/pc_info` (or a custom `pc_info_folder` path in `data/settings.json`).
- **People view**: Group users into Staff, Former staff, Teams & shared, and External; inspect current kit, past kit, and ticket history; copy a leaver's equipment checklist in one click.

### Facilities & Fire Alarm Log
- **Compliance log**: Record weekly fire alarm tests, alarm activations, contractor servicing visits, and fire drills/training in `data/fire_log.csv`.
- **Call-point rotation**: Automatically suggests the manual call point (`CP1`, `CP2`, ...) tested longest ago so every point is rotated evenly.
- **Due reminders & ticket escalation**: Sidebar and startup reminders when the weekly test is due/overdue or the next contractor service is within 30 days, with one-click ticket escalation for failed tests or activations.
- **Call-point labels & printable log book**: Manage site details, test day, and call points; print call-point wall labels (Avery L7163/L7651); export an inspection-ready PDF Fire Alarm Log Book.

### Exports, Reports & Usability
- **Excel export**: Export all registers (tickets, assets, asset history, and fire alarm log) to one formatted `.xlsx` workbook, or export any filtered view.
- **Management PDF reports**: Generate printable PDF reports for IT support periods (month/quarter/year), the asset register, and the fire alarm log book using headless Microsoft Edge.
- **Light, dark, and system themes** with keyboard-first navigation.

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `N` | New ticket / asset / contact / fire log entry |
| `/` | Focus search |
| `Up` / `Down` | Navigate list |
| `Enter` | Open selected item |
| `E` | Edit selected item |
| `Ctrl + Enter` | Save form |
| `Ctrl + V` | Paste screenshot attachment on a ticket |
| `Esc` | Close panel or modal |

## Project Structure

```text
opsdeck/
├── requirements.txt                # Python dependencies
└── source/
    ├── it_hub.py                   # Entry point, pywebview window, JS-Python API, PDF & Excel export
    ├── tickets_store.py            # Ticket CSV storage, search, similarity scoring, stats, Excel export
    ├── assets_store.py             # Asset register & history CSV storage, alerts, validation
    ├── fire_store.py               # Fire alarm log CSV storage & call-point settings
    ├── version.py                  # App version (auto-incremented by build_exe.py)
    ├── build_exe.py                # PyInstaller single-file Windows .exe builder with Archive rotation
    ├── build_exe.bat               # Windows batch wrapper for build_exe.py
    ├── import_assets.py            # Optional one-off importer from an existing Excel asset register
    ├── import_fire_log.py          # Optional one-off importer from an existing Excel fire alarm log
    └── ui/
        ├── index.html              # Application shell and navigation
        ├── app.css                 # Light/dark design tokens and layout styles
        ├── app.js                  # Support tickets, insights, reports, and shell logic
        ├── assets.js               # Asset register, People view, Avery labels, and PC info import
        ├── contacts.js             # Supplier & contractor contacts directory
        ├── fire.js                 # Fire alarm log, call points, and log book PDF generator
        ├── icon.ico                # Application icon
        ├── logo.png                # Brand wordmark (dark theme)
        └── logo-dark.png           # Brand wordmark (light theme & PDF reports)
```

## Quick Start

Requires Windows 10/11 (with Microsoft Edge WebView2) and Python 3.10+.

```powershell
pip install -r requirements.txt
python .\source\it_hub.py
```

On first launch, OpsDeck creates `data/` and `backups/` in the repository root automatically.

### Building the Standalone Windows `.exe`
Close any running OpsDeck window and run:

```cmd
source\build_exe.bat
```

`build_exe.py` increments the minor version in `source/version.py`, packages everything into `OpsDeck.exe` in the repository root using PyInstaller, and archives the previous executable under `Archive/OpsDeck v<old>.exe` so existing shortcuts remain valid.

## Data Storage & Multi-PC Sync

All runtime data is stored in plain files inside the app directory:

- `data/tickets.csv` — IT support tickets (`OPS-0001`, ...)
- `data/assets.csv` — Hardware & telecom asset register (`Asset-0001`, ...)
- `data/asset_history.csv` — Chronological asset audit & maintenance log
- `data/fire_log.csv` — Fire alarm tests, activations, servicing, and drills
- `data/settings.json` — Categories, dropdown lists, working hours, contacts, people groups, fire alarm site/call-point config, and optional `pc_info_folder` path
- `data/attachments/<ticket-ref>/` — Files and pasted screenshots attached to tickets
- `backups/` — Daily pre-edit CSV snapshots (retains the last 60 days)

All saves use atomic temporary-file writes and re-read external changes automatically when the window regains focus. If a cloud sync client (such as OneDrive) creates a conflict copy, OpsDeck detects it and displays a banner warning.

## Importing Existing Spreadsheets

Two optional one-off import scripts are included in `source/` (both refuse to run if target CSVs already contain records):

```powershell
python .\source\import_assets.py "path\to\IT_Asset_Register.xlsx"
python .\source\import_fire_log.py "path\to\Fire_Alarm_Log.xlsx"
```

---

Designed & built by [Yafa Studio](https://yafastudio.com)
