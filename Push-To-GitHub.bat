@echo off
title Student Progress Tracker - Push Clean Build to GitHub Pages
cd /d "%~dp0"

echo ========================================================================
echo   STUDENT PROGRESS TRACKER - GITHUB PAGES PUBLISH
echo   Target Repo : https://github.com/robiul20202090/student-progress-tracker
echo   Target Branch: main (fast-forward from live site, excludes zips/local tools)
echo ========================================================================
echo.
echo [1/3] Preparing clean 'main' branch from 'dev'...
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\prepare-github-main.ps1"
if errorlevel 1 (
  echo.
  echo [ERROR] Could not prepare clean 'main' branch.
  pause
  exit /b 1
)

echo.
echo [2/3] Previewing summary against GitHub 'origin/main'...
git diff --shortstat origin/main main

echo.
set /p confirmPush=Push clean 'main' to GitHub now? (Browser sign-in may pop up) (y/n): 
if /i not "%confirmPush%"=="y" (
  echo Push cancelled. Nothing was uploaded.
  pause
  exit /b 0
)

echo.
echo [3/3] Pushing 'main' to origin...
git push origin main
if errorlevel 1 (
  echo.
  echo [FAILED] Git push did not complete. Check internet / GitHub sign-in and try again.
  pause
  exit /b 1
)

echo.
echo ========================================================================
echo   DONE! Wait 1-2 minutes for GitHub Pages to build, then open:
echo   https://robiul20202090.github.io/student-progress-tracker/
echo   (Remember to refresh twice on devices to activate cache v39!)
echo ========================================================================
pause
