r"""
One-off: copies the assets from IT_Asset_Register.xlsx (the old Excel register) into data/assets.csv,
with its Audit Log and Maintenance Log into data/asset_history.csv. The workbook is only read, never
changed. Refuses to run if assets.csv already has assets, so it can't overwrite anything added in the app.

    python import_assets.py "path\to\IT_Asset_Register.xlsx"
"""

import os
import sys
import warnings
from datetime import date, datetime

import openpyxl

from assets_store import AssetStore, asset_number, asset_ref, blank_asset, clean_value
from tickets_store import TicketStore

APP_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# old column heading -> app field
COLUMNS = {
    "Asset ID": "id", "Asset Type": "type", "Make": "make", "Model": "model", "Serial Number": "serial",
    "IMEI Number": "imei", "Acount Signed in with": "account", "Account Signed in with": "account",
    "MAC Address": "mac", "Purchase Date": "purchase_date", "Purchased From": "supplier",
    "Purchase Cost": "cost", "Warranty End Date": "warranty_end", "Assigned User": "user", "User Email": "email",
    "Status": "status", "Location": "location", "Floor / Room": "room", "Operating System": "os",
    "Processor (CPU)": "cpu", "RAM": "ram", "Storage": "storage", "MS 365 Licence Assigned": "licence",
    "Last Service Date": "service_date", "Next Service Due": "service_due", "Condition": "condition",
    "PAT Test Date": "pat_date", "Next PAT Test Due": "pat_due", "Maintenance Contractor": "contractor",
    "Notes": "notes",
}
# worked out by the app now, or kept as history: Device Age, Warranty Status, Asset Category, Repair History
BLANKS = {"", "-", "n/a", "na", "none", "?"}
FIXES = {"Inter � Core": "Intel Core", "Inter ® Core": "Intel® Core"}


def text(v):
    if v is None:
        return ""
    if isinstance(v, datetime):
        return v.date().isoformat()
    if isinstance(v, date):
        return v.isoformat()
    if isinstance(v, float) and v.is_integer():
        v = int(v)
    s = " ".join(str(v).split())
    for bad, good in FIXES.items():
        s = s.replace(bad, good)
    return "" if s.lower() in BLANKS else s


def main(path):
    tickets = TicketStore(APP_DIR)
    tickets.load()
    store = AssetStore(APP_DIR, tickets)
    store.load()
    if store.assets:
        sys.exit(f"assets.csv already has {len(store.assets)} assets - not importing over them.")

    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
    ws = wb["Asset Register"]
    rows = list(ws.iter_rows(values_only=True))
    heads = [text(h) for h in rows[0]]
    today = date.today().isoformat()
    assets, history, skipped = [], [], []
    for r in rows[1:]:
        old = {h: text(v) for h, v in zip(heads, r)}
        if not old.get("Asset Type"):
            if any(old.values()):
                skipped.append(old)
            continue
        a = blank_asset()
        notes = []
        for head, key in COLUMNS.items():
            v = old.get(head, "")
            if not v:
                continue
            try:
                a[key] = clean_value(key, v)
            except ValueError:
                notes.append(f"{head} in the old register: {v}")  # e.g. 31/11/2025, a date that doesn't exist
        if a["licence"].lower() == "yes":
            a["licence"] = "Yes"
        if a["notes"] and notes:
            notes.insert(0, a["notes"])
        if notes:
            a["notes"] = "\n".join(notes)
        a["id"] = asset_ref(asset_number(a["id"])) if asset_number(a["id"]) else ""
        a["added"] = today
        a["updated"] = datetime.now().strftime("%Y-%m-%d %H:%M")
        if not a["status"]:
            a["status"] = "Assigned" if a["user"] else "Spare"
        assets.append(a)
        history.append({"when": today, "asset": a["id"], "kind": "Added", "field": "", "old": "", "new": "",
                        "details": "Imported from IT_Asset_Register.xlsx", "cost": "", "supplier": ""})
        if old.get("Repair History"):
            history.append({"when": today, "asset": a["id"], "kind": "Repair", "field": "", "old": "", "new": "",
                            "details": f"From the old register: {old['Repair History']}", "cost": "", "supplier": ""})

    n = max((asset_number(a["id"]) for a in assets), default=0)
    for a in assets:  # any row without an ID
        if not a["id"]:
            n += 1
            a["id"] = asset_ref(n)
            history_for = [h for h in history if h["asset"] == ""]
            for h in history_for:
                h["asset"] = a["id"]

    emails = {}
    for a in assets:  # a person's email, where another row has it
        if a["user"] and a["email"]:
            emails.setdefault(a["user"].lower(), a["email"])
    for a in assets:
        if a["user"] and not a["email"]:
            a["email"] = emails.get(a["user"].lower(), "")

    known = {a["id"] for a in assets}
    if "Audit Log" in wb.sheetnames:
        for r in list(wb["Audit Log"].iter_rows(values_only=True))[1:]:
            if not any(r):
                continue
            when, who, action, field, old_v, new_v, asset_id = (list(r) + [None] * 7)[:7]
            asset_id = asset_ref(asset_number(text(asset_id))) if asset_number(text(asset_id)) else ""
            if asset_id not in known:
                continue
            field = text(field)
            kind = "Assigned" if field == "Assigned User" else "Status" if field == "Status" else "Changed"
            history.append({"when": text(when), "asset": asset_id, "kind": kind, "field": field,
                            "old": text(old_v), "new": text(new_v),
                            "details": f"From the old register's audit log ({text(who)})" if text(who) else "",
                            "cost": "", "supplier": ""})
    if "Maintenance Log" in wb.sheetnames:
        for r in list(wb["Maintenance Log"].iter_rows(values_only=True))[1:]:
            if not any(r):
                continue
            asset_id, when, issue, action, cost, vendor = (list(r) + [None] * 6)[:6]
            asset_id = asset_ref(asset_number(text(asset_id))) if asset_number(text(asset_id)) else ""
            if asset_id not in known:
                continue
            details = " - ".join(x for x in (text(issue), text(action)) if x)
            try:
                cost = clean_value("cost", text(cost))
            except ValueError:
                details += f" (cost: {text(cost)})"
                cost = ""
            history.append({"when": text(when) or today, "asset": asset_id, "kind": "Repair", "field": "",
                            "old": "", "new": "", "details": details, "cost": cost, "supplier": text(vendor)})
    wb.close()

    history.sort(key=lambda h: (h["when"], asset_number(h["asset"])))
    store._save(sorted(assets, key=lambda a: asset_number(a["id"])), history)
    print(f"Imported {len(assets)} assets and {len(history)} history entries into {store.path}")
    for s in skipped:
        print("Skipped a row with no asset type:", {k: v for k, v in s.items() if v})


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
