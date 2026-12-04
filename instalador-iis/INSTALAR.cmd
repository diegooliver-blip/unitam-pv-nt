@echo off
rem UNITAM PV-NT - instalacion en IIS. Clic derecho > Ejecutar como administrador.
rem Parametros opcionales se pasan tal cual, p. ej.:  INSTALAR.cmd -Puerto 8080
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0instalar\instalar-todo.ps1" %*
pause
