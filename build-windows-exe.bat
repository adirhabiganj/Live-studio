@echo off
echo ================================================================
echo  Windows Live Studio - Build Real Windows Installer (.exe)
echo ================================================================
echo.

where node >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Node.js is required. Install Node.js LTS from https://nodejs.org
  pause
  exit /b 1
)

cd /d "%~dp0desktop"
echo [1/2] Installing Electron and electron-builder...
call npm install
if errorlevel 1 (
  echo [ERROR] npm install failed.
  pause
  exit /b 1
)

echo [2/2] Building Windows-Live-Studio-Setup.exe into project Root Directory...
call npm run dist:win
if errorlevel 1 (
  echo [ERROR] Windows installer build failed.
  pause
  exit /b 1
)

echo.
echo [SUCCESS] Windows-Live-Studio-Setup.exe has been created in the Root Directory!
pause
