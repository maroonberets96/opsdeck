r"""Rebuilds "OpsDeck.exe" (in the folder above this one) from it_hub.py, tickets_store.py,
assets_store.py, fire_store.py, version.py and ui\. Run it with build_exe.bat, with the app closed.

Each build raises the version by 0.1 (version.py), or to the next whole number with "build_exe.py major",
copies the current .exe to Archive\OpsDeck v<old version>.exe, then writes the new one over
the top of "OpsDeck.exe".
Overwriting it in place (rather than moving it away) keeps a taskbar or desktop shortcut pointing at
the main .exe; a moved file drags Windows shortcuts along with it into Archive.

Needs Python with: pip install pyinstaller pywebview openpyxl
"""
import os
import re
import shutil
import subprocess
import sys
import tempfile

SOURCE = os.path.dirname(os.path.abspath(__file__))
APP_FOLDER = os.path.dirname(SOURCE)
NAME = "OpsDeck"
EXE = os.path.join(APP_FOLDER, NAME + ".exe")
ARCHIVE = os.path.join(APP_FOLDER, "Archive")
VERSION_FILE = os.path.join(SOURCE, "version.py")


def read_version():
    with open(VERSION_FILE, encoding="utf-8") as f:
        text = f.read()
    return text, re.search(r'APP_VERSION = "(\d+)\.(\d+)"', text)


def version_resource(version, path):
    major, minor = (int(x) for x in version.split("."))
    with open(path, "w", encoding="utf-8") as f:
        f.write(f"""VSVersionInfo(
  ffi=FixedFileInfo(filevers=({major}, {minor}, 0, 0), prodvers=({major}, {minor}, 0, 0), mask=0x3f, flags=0x0,
                    OS=0x40004, fileType=0x1, subtype=0x0, date=(0, 0)),
  kids=[
    StringFileInfo([StringTable('080904B0', [
      StringStruct('CompanyName', 'OpsDeck'),
      StringStruct('FileDescription', '{NAME}'),
      StringStruct('FileVersion', '{version}'),
      StringStruct('InternalName', '{NAME}'),
      StringStruct('OriginalFilename', '{NAME}.exe'),
      StringStruct('ProductName', '{NAME}'),
      StringStruct('ProductVersion', '{version}')])]),
    VarFileInfo([VarStruct('Translation', [2057, 1200])])
  ]
)
""")


def main():
    if os.path.exists(EXE):
        try:
            with open(EXE, "r+b"):
                pass
        except PermissionError:
            print(f"{NAME} is open. Close it, then run this again.")
            return 1

    text, m = read_version()
    if not m:
        print("Couldn't read the version from version.py.")
        return 1
    old = f"{m.group(1)}.{m.group(2)}"
    new = f"{int(m.group(1)) + 1}.0" if "major" in sys.argv[1:] else f"{m.group(1)}.{int(m.group(2)) + 1}"
    print(f"Building {NAME} v{new} (was v{old})...")

    # the new version goes into version.py for the build, and is put back if the build fails
    with open(VERSION_FILE, "w", encoding="utf-8", newline="") as f:
        f.write(text.replace(m.group(0), f'APP_VERSION = "{new}"'))
    work = os.path.join(tempfile.gettempdir(), "it_facilities_hub_build")
    dist = os.path.join(work, "dist")
    os.makedirs(work, exist_ok=True)
    version_resource(new, os.path.join(work, "version_info.txt"))
    built = os.path.join(dist, NAME + ".exe")
    if os.path.exists(built):
        os.remove(built)
    result = subprocess.run([
        sys.executable, "-m", "PyInstaller", "--noconfirm", "--onefile", "--windowed", "--name", NAME,
        "--icon", os.path.join(SOURCE, "ui", "icon.ico"), "--add-data", os.path.join(SOURCE, "ui") + ";ui",
        "--hidden-import", "tickets_store", "--hidden-import", "assets_store", "--hidden-import", "fire_store", "--hidden-import", "version",
        "--collect-all", "webview", "--version-file", os.path.join(work, "version_info.txt"),
        "--distpath", dist, "--workpath", work, "--specpath", work, os.path.join(SOURCE, "it_hub.py"),
    ], cwd=SOURCE)
    shutil.rmtree(os.path.join(SOURCE, "__pycache__"), ignore_errors=True)
    if result.returncode != 0 or not os.path.isfile(built):
        with open(VERSION_FILE, "w", encoding="utf-8", newline="") as f:
            f.write(text)
        print(f"\nThe build failed, so nothing was changed (still v{old}).")
        return 1

    if os.path.exists(EXE):
        os.makedirs(ARCHIVE, exist_ok=True)
        kept = os.path.join(ARCHIVE, f"{NAME} v{old}.exe")
        shutil.copy2(EXE, kept)
        print("Kept the old one as " + os.path.join("Archive", os.path.basename(kept)))
    shutil.copyfile(built, EXE)  # writes into the existing file, so shortcuts to it stay as they are
    print(f"\nDone: {NAME}.exe is now v{new}.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
