@echo off
rem Rebuilds "OpsDeck.exe" (in the folder above this one). Close the app first.
rem Each build raises the version by 0.1, keeps the old .exe in Archive\ as "OpsDeck v<old>.exe" and
rem writes the new one over "OpsDeck.exe" in place, so a pinned taskbar shortcut keeps working.
rem Needs Python with: pip install pyinstaller pywebview openpyxl
cd /d "%~dp0"
python build_exe.py
pause
