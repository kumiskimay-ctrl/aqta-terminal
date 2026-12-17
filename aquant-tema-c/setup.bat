@echo off
setlocal EnableDelayedExpansion
title AQUANT LABS - Setup
cd /d "%~dp0"

echo ==================================================
echo   AQUANT LABS - Setup otomatis
echo ==================================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js belum terpasang di komputer ini.
  echo Browser akan membuka halaman download Node.js.
  echo Pilih tombol "LTS", pasang seperti biasa ^(Next terus^),
  echo lalu klik dua kali setup.bat ini lagi.
  start "" https://nodejs.org/
  echo.
  pause
  exit /b 1
)

if exist ".env.local" (
  echo Pengaturan lama ditemukan.
  set /p ULANG="Isi ulang Client ID, Client secret, dan Gmail? (y/n): "
  if /i not "!ULANG!"=="y" goto install
)

echo.
echo Tempel data dari Google Cloud ^(klik kanan untuk paste^), lalu tekan Enter.
echo.
:askid
set "CID="
set /p CID="1. Client ID     : "
if "!CID!"=="" goto askid
:asksecret
set "CSECRET="
set /p CSECRET="2. Client secret : "
if "!CSECRET!"=="" goto asksecret
:askmail
set "MAIL="
set /p MAIL="3. Gmail yang boleh login (lebih dari satu? pisahkan dengan koma): "
if "!MAIL!"=="" goto askmail

for /f "delims=" %%s in ('node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"') do set "SECRET=%%s"

(
  echo GOOGLE_CLIENT_ID=!CID!
  echo GOOGLE_CLIENT_SECRET=!CSECRET!
  echo ALLOWED_EMAILS=!MAIL!
  echo AUTH_SECRET=!SECRET!
  echo APP_URL=http://localhost:3000
) > ".env.local"
echo.
echo Pengaturan tersimpan.

:install
echo.
echo Memasang komponen ^(pertama kali bisa 2-5 menit^)...
call npm install --no-fund --no-audit
if errorlevel 1 goto gagal
echo.
echo Menyiapkan aplikasi ^(1-3 menit^)...
call npm run build
if errorlevel 1 goto gagal

echo.
echo Selesai! AQUANT LABS dibuka di browser sebentar lagi.
echo JANGAN tutup jendela hitam ini selama memakai AQUANT LABS.
echo Lain kali cukup klik dua kali "jalankan.bat".
echo.
start "" powershell -NoProfile -WindowStyle Hidden -Command "Start-Sleep 6; Start-Process 'http://localhost:3000'"
call npm start
pause
exit /b 0

:gagal
echo.
echo Ada yang gagal. Foto/screenshot jendela ini lalu kirim ke chat.
pause
exit /b 1
