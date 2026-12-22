@echo off
setlocal
cd /d "%~dp0"
title AQUANT Kolektor Data Bursa
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js belum terpasang. Halaman unduhan akan dibuka. Pasang yang bertanda LTS, lalu klik file ini lagi.
  start https://nodejs.org
  pause
  exit /b 1
)
set CFG=%APPDATA%\aquant-kolektor.cmd
if not exist "%CFG%" (
  echo Pengisian sekali saja. Data ini hanya disimpan di laptop ini.
  set /p APP_URL=Alamat aplikasi, contoh https://aquant-labs.vercel.app :
  set /p CRON_SECRET=CRON_SECRET dari Vercel :
  > "%CFG%" echo set APP_URL=%APP_URL%
  >> "%CFG%" echo set CRON_SECRET=%CRON_SECRET%
  schtasks /Create /SC WEEKLY /D MON,TUE,WED,THU,FRI /TN AquantKolektor /TR "\"%~f0\" auto" /ST 18:35 /F >nul
  echo Jadwal otomatis dibuat: hari kerja pukul 18.35 (jam laptop harus WIB dan laptop menyala).
)
call "%CFG%"
node idx-collector.mjs
echo.
if /i not "%1"=="auto" pause
