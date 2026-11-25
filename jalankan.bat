@echo off
title AQTA Terminal
cd /d "%~dp0"
if not exist ".next" (
  echo Belum disetup. Klik dua kali setup.bat dulu.
  pause
  exit /b 1
)
echo AQTA berjalan. JANGAN tutup jendela ini selama memakai AQTA.
start "" cmd /c "timeout /t 4 >nul & start "" http://localhost:3000"
call npm start
pause
