@echo off
title Student Progress Tracker - Release & Rollback Menu (Offline Git)
cd /d "%~dp0"

:menu
cls
echo ========================================================================
echo   STUDENT PROGRESS TRACKER - RELEASE ^& ROLLBACK MENU (SSD: E:\)
echo   Active Testing Branch: dev   ^|   Safe Release Branch: stable
echo ========================================================================
echo.
echo   [1] Show Release Status ^& Checkpoints
echo   [2] Open Visual Git History Viewer (Gitk Graph + Line Diffs)
echo   [3] Open Git GUI (Stage / Inspect Changes Visually)
echo   [4] Save a Quick Testing Checkpoint on 'dev'
echo   [5] PROMOTE Current 'dev' --^> Best Stable Version
echo   [6] RECALL Best Stable (Undo broken mechanism on 'dev')
echo   [7] RECALL Original v1-baseline (Pendrive 'main' snapshot)
echo   [8] Sync SSD (E:\) --^> Pendrive Mirror (F:\...\main-clone)
echo   [0] Exit
echo.
set /p choice=Select option [0-8]: 

if "%choice%"=="1" (
  powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\release-manager.ps1" -Action status
  pause
  goto menu
)
if "%choice%"=="2" (
  powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\release-manager.ps1" -Action visual
  goto menu
)
if "%choice%"=="3" (
  powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\release-manager.ps1" -Action gui
  goto menu
)
if "%choice%"=="4" (
  set "note="
  set /p note=Enter short checkpoint name ^(or press Enter for auto-name^): 
  if "%note%"=="" set "note=quick-save"
  powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\release-manager.ps1" -Action checkpoint -Message "%note%"
  pause
  goto menu
)
if "%choice%"=="5" (
  set /p confirmPromote=Promote tested 'dev' as the new Best Stable? (y/n): 
  if /i "%confirmPromote%"=="y" (
    powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\release-manager.ps1" -Action promote-stable -Message "Teacher verified stable"
  )
  pause
  goto menu
)
if "%choice%"=="6" (
  set /p confirmRecall=Restore 'dev' back to Best Stable? (A safety backup is kept) (y/n): 
  if /i "%confirmRecall%"=="y" (
    powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\release-manager.ps1" -Action recall-stable
  )
  pause
  goto menu
)
if "%choice%"=="7" (
  set /p confirmV1=Restore 'dev' back to original v1-baseline? (y/n): 
  if /i "%confirmV1%"=="y" (
    powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\release-manager.ps1" -Action recall-v1
  )
  pause
  goto menu
)
if "%choice%"=="8" (
  powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\release-manager.ps1" -Action sync-pendrive
  pause
  goto menu
)
if "%choice%"=="0" exit /b 0
goto menu

