# UNITAM PV-NT - quitar la instalacion de IIS (como Administrador).
#
#   powershell -ExecutionPolicy Bypass -File desinstalar.ps1                  # quita sitio, pool, tareas y firewall
#   powershell -ExecutionPolicy Bypass -File desinstalar.ps1 -BorrarArchivos  # y ademas borra la carpeta instalada
#
# Usa los nombres guardados en config\instalacion.json. Solo quita lo que creo el
# instalador; no desinstala IIS, URL Rewrite ni ARR (pueden usarlos otros sitios) y
# no deshace el proxy de ARR. Solo detiene el node.exe de esta instalacion.

param([switch]$BorrarArchivos)

$ErrorActionPreference = "Continue"
$Raiz = Split-Path -Parent $PSScriptRoot
. (Join-Path $PSScriptRoot "comun.ps1")
$inst = Leer-Instalacion $Raiz

foreach ($s in "web", "bridge") {
  Stop-ScheduledTask -TaskName "UNITAM PV-NT $s" -ErrorAction SilentlyContinue
  Unregister-ScheduledTask -TaskName "UNITAM PV-NT $s" -Confirm:$false -ErrorAction SilentlyContinue
}
Unregister-ScheduledTask -TaskName "UNITAM PV-NT reinicio diario" -Confirm:$false -ErrorAction SilentlyContinue
foreach ($p in @([int]$inst.PuertoWeb, [int]$inst.PuertoBridge)) { Write-Host (Detener-NuestroEnPuerto $p $Raiz) }
Import-Module WebAdministration -ErrorAction SilentlyContinue
if (Test-Path "IIS:\Sites\$($inst.NombreSitio)") { Remove-Website -Name $inst.NombreSitio; Write-Host "Sitio '$($inst.NombreSitio)' quitado." }
if (Test-Path "IIS:\AppPools\$($inst.NombrePool)") {
  $enUso = @(Get-Website | Where-Object { $_.applicationPool -eq $inst.NombrePool })
  if ($enUso.Count -eq 0) { Remove-WebAppPool -Name $inst.NombrePool; Write-Host "Grupo '$($inst.NombrePool)' quitado." }
  else { Write-Host "El grupo '$($inst.NombrePool)' lo usa otro sitio; no se quita." }
}
Get-NetFirewallRule -DisplayName "UNITAM PV-NT TCP *" -ErrorAction SilentlyContinue | Remove-NetFirewallRule
Write-Host "Tareas y reglas de firewall de UNITAM PV-NT quitadas."

if ($BorrarArchivos) {
  Set-Location $env:TEMP
  Remove-Item -Recurse -Force $Raiz
  Write-Host "Archivos borrados: $Raiz"
} else {
  Write-Host "Los archivos (y config\*.env con credenciales) siguen en $Raiz."
}
