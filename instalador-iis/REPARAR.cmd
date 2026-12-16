@echo off
rem UNITAM PV-NT - reparar los permisos de la carpeta de datos del bridge y reiniciarlo.
rem Clic derecho > Ejecutar como administrador. Tarda unos segundos; no reinstala nada.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0instalar\reparar-datos-del-bridge.ps1" -Reiniciar %*
pause
