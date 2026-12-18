@echo off
rem Double-clic : controle du telephone (voir phone-check.ps1). Le telephone doit etre connecte a adb.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0phone-check.ps1" %*
echo.
pause
