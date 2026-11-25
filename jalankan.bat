@echo off
title AQTA Terminal
cd /d "%~dp0"
if not exist ".next" (
  echo Belum disetup. Klik dua kali setup.bat dulu.
  pause
  exit /b 1
)
echo AQTA berjalan. JANGAN tutup jendela ini selama memakai AQTA.
start "" powershell -NoProfile -WindowStyle Hidden -Command "Start-Sleep 4; Start-Process 'http://localhost:3000'"
call npm start
pause
