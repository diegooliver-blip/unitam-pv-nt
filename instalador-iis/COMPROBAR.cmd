@echo off
rem UNITAM PV-NT - comprobar la instalacion. Clic derecho > Ejecutar como administrador.
rem   COMPROBAR.cmd                    revisa todo
rem   COMPROBAR.cmd -Reiniciar todo    reinicia web y bridge (web | bridge | todo) y revisa
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0instalar\comprobar.ps1" %*
pause
