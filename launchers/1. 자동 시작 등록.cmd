@echo off
setlocal
set "SRC=%~dp0slides-src"
set "DST=%USERPROFILE%\Projects\EvenGlass\evenhub-slides"
where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js is not installed. Install the LTS version from https://nodejs.org and run again.
  pause
  exit /b 1
)
if not exist "%SRC%\package.json" (
  echo [ERROR] slides-src folder is missing next to this file: %SRC%
  pause
  exit /b 1
)
echo Syncing app files to %DST% ...
robocopy "%SRC%" "%DST%" /E /XD node_modules data dist /NFL /NDL /NJH /NJS /NP >nul
if errorlevel 8 (
  echo [ERROR] Copy failed.
  pause
  exit /b 1
)
if not exist "%DST%\node_modules" (
  echo First run on this PC: installing packages, please wait 1-2 minutes ...
  pushd "%DST%"
  call npm install --no-audit --no-fund
  popd
)
cd /d "%DST%"
chcp 65001 >nul
powershell -NoProfile -ExecutionPolicy Bypass -File "%DST%\scripts\install-autostart.ps1"
pause
