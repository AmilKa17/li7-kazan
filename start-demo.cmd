@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Install Node.js 22.13+ or 24 LTS first: https://nodejs.org/
  pause
  exit /b 1
)
if not exist "node_modules\.package-lock.json" (
  call npm ci --no-audit --no-fund
  if errorlevel 1 (
    pause
    exit /b 1
  )
)
set "LI7_DEMO=1"
set "PORT=8897"
echo Site: http://localhost:8897/
echo Demo accounts: %USERPROFILE%\.li7-kazan\demo-accounts.txt
call npm start
pause
