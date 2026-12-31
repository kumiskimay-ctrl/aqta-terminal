@echo off
setlocal
rem Ingest harian IDX tanpa Claude. Klik dua kali sekali saja; sesudah itu jalan sendiri tiap hari bursa 18.40 (jam komputer harus WIB, komputer menyala).
cd /d "%~dp0\.."
title AQUANT Ingest IDX
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js belum terpasang. Halaman unduhan akan dibuka. Pasang yang bertanda LTS, lalu klik file ini lagi.
  start https://nodejs.org
  pause
  exit /b 1
)
set CFG=%APPDATA%\aquant-ingest.cmd
if not exist "%CFG%" (
  echo Pengisian sekali saja. Data ini hanya disimpan di komputer ini.
  set /p INGEST_TOKEN=INGEST_TOKEN dari Vercel :
  > "%CFG%" echo set INGEST_TOKEN=%INGEST_TOKEN%
  schtasks /Create /SC WEEKLY /D MON,TUE,WED,THU,FRI /TN AquantIngestIDX /TR "\"%~f0\" auto" /ST 18:40 /F >nul
  echo Jadwal otomatis dibuat: hari kerja pukul 18.40.
)
call "%CFG%"
if not exist "%~dp0node_modules\playwright" (
  echo Memasang Playwright sekali saja, mohon tunggu...
  call npm i --no-save --no-package-lock --prefix "%~dp0." playwright
  call npx --prefix "%~dp0." playwright install chromium
)
node "%~dp0ingest-idx-browser.mjs"
echo.
if /i not "%1"=="auto" pause
