@echo off
cd /d "%~dp0"
echo Starting Student Progress Tracker...
echo Opening http://localhost:8000 in your browser...
start http://localhost:8000

where python >nul 2>nul
if %ERRORLEVEL% equ 0 (
    python -m http.server 8000
) else (
    powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0server.ps1" -Port 8000
)
pause
