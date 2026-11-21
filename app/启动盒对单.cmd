@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 22.9 or later is required. Install Node.js and run this file again.
  pause
  exit /b 1
)
echo Open the address printed below in your browser. Press Ctrl+C to stop.
node --env-file-if-exists=.env server.mjs
if errorlevel 1 pause
