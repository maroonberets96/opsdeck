r"""One-off import of an existing Fire Alarm Log Excel workbook into data\fire_log.csv:
the Weekly Tests, Activations Log and Maintenance & Servicing sheets. The workbook is only read,
never changed. Won't run if fire_log.csv already has entries.

    python import_fire_log.py "<path to Fire_Alarm_Log.xlsx>"
"""
import os
import sys
from datetime import date, datetime, time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fire_store import ACTIVATION, FAIL, MISSED, PASS, SERVICE, TEST, FireStore  # noqa: E402
from tickets_store import TicketStore  # noqa: E402

# where each call point named in the workbook is, as labelled in settings (fire_store.DEFAULT_SETTINGS)
CALL_POINTS = {"gd floor - main door": "CP1", "fire exit door (back door)": "CP2",
               "1st floor - stairs": "CP3", "2nd floor - stairs": "CP4"}
ALARM_TYPES = {"system fault": "System fault", "automatic (smoke)": "Automatic (smoke)",
               "automatic (heat)": "Automatic (heat)", "manual call point": "Manual call point"}


def text(v):
    if v is None:
        return ""
    if isinstance(v, datetime):
        return v.date().isoformat()
    if isinstance(v, (date,)):
        return v.isoformat()
    if isinstance(v, time):
        return v.strftime("%H:%M")
    s = " ".join(str(v).split())
    return "" if s in ("-", "None") else s


def rows(ws):
    data = list(ws.iter_rows(values_only=True))
    head = [text(h) for h in data[0]]
    for r in data[1:]:
        row = dict(zip(head, r))
        if any(v not in (None, "") for k, v in row.items() if k not in ("Sr No", "Sr No.")):
            yield row


def main(path):
    from openpyxl import load_workbook
    base = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    settings = TicketStore(base)
    settings.load()
    store = FireStore(base, settings)
    store.load()
    if store.entries:
        print("fire_log.csv already has entries; nothing imported.")
        return 1
    wb = load_workbook(path, read_only=True, data_only=True)
    out = []

    for r in rows(wb["Weekly Tests"]):
        outcome = {"pass": PASS, "fail": FAIL}.get(text(r["Outcome (Pass/Fail)"]).lower(), MISSED)
        when = text(r["Date Test Conducted"]) or text(r["Due Date"])
        where = text(r["Call Point / Zone Tested"])
        notes, issue = text(r["Notes"]), text(r["Issue Found?"]).lower() == "yes"
        out.append({"kind": TEST, "date": when, "outcome": outcome, "by": text(r["Tested By"]),
                    "call_point": CALL_POINTS.get(where.lower(), where), "ref": text(r["Action / Ticket Ref"]),
                    "action": notes if issue else "", "notes": "" if issue else notes})

    for r in rows(wb["Activations Log"]):
        out.append({"kind": ACTIVATION, "date": text(r["Date"]), "time": text(r["Time"]),
                    "alarm_type": ALARM_TYPES.get(text(r["Alarm Type"]).lower(), text(r["Alarm Type"])),
                    "location": text(r["Location / Zone"]), "cause": text(r["Cause (if known)"]),
                    "evacuated": text(r["Evacuation?"]), "fire_service": text(r["Fire Service Attended?"]),
                    "by": text(r["Reset By"]), "action": text(r["Action Taken"]), "notes": text(r["Notes"])})

    for r in rows(wb["Maintenance & Servicing"]):
        works, notes = text(r["Works Carried Out"]), text(r["Notes"])
        parts = text(r["Parts Replaced"])
        out.append({"kind": SERVICE, "date": text(r["Date"]), "contractor": text(r["Contractor"]),
                    "visit_type": "Reactive (call-out)" if text(r["Visit Type (PPM/Reactive)"]).lower() == "reactive" else "Planned service",
                    "action": works, "parts": "" if parts.lower() == "no" else parts,
                    "ref": text(r["Certificates/Reports Stored (Path)"]) or text(r["Ticket / PO Ref"]),
                    "next_due": text(r["Next Service Due (Date)"]), "by": text(r["Signed Off By"]),
                    "notes": "" if notes == works else notes})

    for n, e in enumerate(sorted(out, key=lambda e: (e["date"], e.get("time", ""))), start=1):
        e.update(id=str(n), updated=datetime.now().strftime("%Y-%m-%d %H:%M"))
    store._write(out)
    store.load()
    print(f"Imported {len(store.entries)} entries into {store.path}")
    return 0


if __name__ == "__main__":
    if len(sys.argv) != 2:
        print(__doc__)
        sys.exit(1)
    sys.exit(main(sys.argv[1]))
