@echo off
rem UNITAM PV-NT - junta bitacoras y estado en un .zip para mandar a soporte.
rem Clic derecho > Ejecutar como administrador.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0instalarecoger-diagnostico.ps1" %*
pause
