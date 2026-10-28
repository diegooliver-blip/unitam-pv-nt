# ACTIVAR EL PUENTE REMOTO AL ERP (docs/erp/puente-remoto.md)
#
# Correr UNA vez en la PC SISTEMAS11, ya con el codigo nuevo en la carpeta del repo:
#   powershell -ExecutionPolicy Bypass -File scripts\activar-puente-remoto.ps1
#
# Que hace:
#   1. Comprueba cloudflared y que .env.local tenga BUZON_PV_LLAVE (o ERP_PUENTE_LLAVE).
#   2. Agrega ERP_PUENTE_REMOTO=1 a .env.local si falta.
#   3. (Re)registra la tarea del supervisor (instalar-erp-siempre-conectado.ps1).
#   4. Reinicia el bridge: mata el proceso del 8787; el supervisor lo relanza en
#      15-60 s con el codigo nuevo, que abre el 8788, lanza el tunel y lo anuncia.
#   5. Espera hasta 3 min a que produccion diga tunel=true en /api/puente/salud.
# Sin ASCII extendido a proposito: PowerShell 5.1 lee los .ps1 sin BOM como ANSI.

param([string]$Plataforma = "https://unitam-pv-nt.vercel.app", [switch]$SinReiniciar)

$Repo = Split-Path -Parent $PSScriptRoot
$ArchivoEnv = Join-Path $Repo ".env.local"
$Cloudflared = "C:\Program Files (x86)\cloudflared\cloudflared.exe"

if (-not (Test-Path $Cloudflared)) { Write-Output "FALTA cloudflared en $Cloudflared"; exit 1 }
if (-not (Test-Path $ArchivoEnv)) { Write-Output "FALTA $ArchivoEnv"; exit 1 }
$lineas = Get-Content $ArchivoEnv
if (-not ($lineas | Where-Object { $_ -match '^\s*(BUZON_PV_LLAVE|ERP_PUENTE_LLAVE)\s*=\s*\S{16,}' })) {
  Write-Output "FALTA BUZON_PV_LLAVE (o ERP_PUENTE_LLAVE, 16+ caracteres) en .env.local; debe ser la misma que en Vercel."
  exit 1
}
if (-not ($lineas | Where-Object { $_ -match '^\s*ERP_PUENTE_REMOTO\s*=' })) {
  Add-Content -Path $ArchivoEnv -Value "`nERP_PUENTE_REMOTO=1" -Encoding ascii
  Write-Output "Agregado ERP_PUENTE_REMOTO=1 a .env.local"
} else { Write-Output "ERP_PUENTE_REMOTO ya estaba en .env.local (revisa que valga 1)" }

& (Join-Path $PSScriptRoot "instalar-erp-siempre-conectado.ps1")

if (-not $SinReiniciar) {
  $c = Get-NetTCPConnection -LocalPort 8787 -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($c) {
    Write-Output "Reiniciando el bridge (pid $($c.OwningProcess)); el supervisor lo relanza solo."
    & taskkill.exe /PID $c.OwningProcess /T /F | Out-Null
  }
}

Write-Output "Esperando el tunel (hasta 3 min)..."
for ($i = 0; $i -lt 36; $i++) {
  Start-Sleep -Seconds 5
  try {
    $s = Invoke-RestMethod -TimeoutSec 20 "$Plataforma/api/puente/salud"
    if ($s.tunel) {
      Write-Output ("LISTO: tunel vigente, latido hace {0} s, bridge={1}, sql={2}" -f $s.latidoHaceS, $s.bridge, $s.sql)
      exit 0
    }
  } catch {}
}
Write-Output "El tunel no aparecio en 3 min. Revisa: Get-Content `$env:ProgramData\unitam-bridge\bridge.out.log -Tail 40 | Select-String puente"
exit 1
