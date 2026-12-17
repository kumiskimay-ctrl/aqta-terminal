@echo off
title AQUANT LABS
cd /d "%~dp0"
if not exist ".next" (
  echo Belum disetup. Klik dua kali setup.bat dulu.
  pause
  exit /b 1
)
echo AQUANT LABS berjalan. JANGAN tutup jendela ini selama memakai AQUANT LABS.
start "" powershell -NoProfile -WindowStyle Hidden -Command "Start-Sleep 4; Start-Process 'http://localhost:3000'"
call npm start
pause
