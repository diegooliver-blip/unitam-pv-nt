# ERP SIEMPRE CONECTADO · supervisor de la PC del bridge (Diego, 2026-10-09:
# «que siempre estén conectadas y no haya estos problemas de desconexión»).
#
# Cada 30 s revisa, en este orden, y levanta lo que se haya caído:
#   1. VPN    — el 1433 de SERVERDB responde (el ping no sirve, ver acceso-al-erp-sql).
#              Si no, pide a OpenVPN GUI que conecte el perfil VPNUnitam.
#   2. Bridge — /erp/health contesta en 127.0.0.1:8787; si no, lo arranca
#              (node + tsx bridge/servidor.ts, variables de .env.local).
#   3. Túnel  — cloudflared corre con %USERPROFILE%\.cloudflared\config.yml;
#              si no hay config todavía (túnel sin crear), se salta.
#
# Lo registra `scripts/instalar-erp-siempre-conectado.ps1` como tarea «Al iniciar
# sesión» del usuario y relanzada cada 5 min si murió (sin admin). Bitácora: %ProgramData%\unitam-bridge\supervisor.log
# Depurar: Get-Content $env:ProgramData\unitam-bridge\supervisor.log -Tail 30

$ErrorActionPreference = "Continue"
$Repo = Split-Path -Parent $PSScriptRoot
$Node = "C:\Program Files\nodejs\node.exe"
$Tsx = Join-Path $Repo "node_modules\tsx\dist\cli.mjs"
$Cloudflared = "C:\Program Files (x86)\cloudflared\cloudflared.exe"
$ConfigTunel = Join-Path $env:USERPROFILE ".cloudflared\config.yml"
$OpenVpnGui = "C:\Program Files\OpenVPN\bin\openvpn-gui.exe"
$Dir = Join-Path $env:ProgramData "unitam-bridge"
$Log = Join-Path $Dir "supervisor.log"
New-Item -ItemType Directory -Force $Dir | Out-Null

function Anotar($msg) {
  $linea = "{0} {1}" -f (Get-Date -Format "yyyy-MM-dd HH:mm:ss"), $msg
  Add-Content -Path $Log -Value $linea -Encoding utf8
  # La bitácora no crece sin fin: se queda con las últimas 2000 líneas.
  if ((Get-Item $Log).Length -gt 400KB) {
    Get-Content $Log -Tail 2000 | Set-Content $Log -Encoding utf8
  }
}

function SqlArriba {
  try {
    $c = New-Object Net.Sockets.TcpClient
    $ok = $c.ConnectAsync("172.16.0.12", 1433).Wait(3000) -and $c.Connected
    $c.Close(); return $ok
  } catch { return $false }
}

function BridgeArriba {
  try {
    $r = Invoke-WebRequest -UseBasicParsing -TimeoutSec 8 "http://127.0.0.1:8787/erp/health"
    return $r.StatusCode -eq 200
  } catch { return $false }
}

function TunelArriba {
  return [bool](Get-Process cloudflared -ErrorAction SilentlyContinue)
}

# Una sola instancia: la tarea lo relanza cada 5 min y aquí se sale si ya hay otro vivo.
$creado = $false
$unico = New-Object Threading.Mutex($true, "Local\UnitamErpSiempreConectado", [ref]$creado)
if (-not $creado) { exit 0 }

Anotar "supervisor iniciado"
$avisado = @{}
while ($true) {
  if (-not (SqlArriba)) {
    if (-not $avisado.vpn) { Anotar "VPN/SQL sin respuesta: pidiendo conexión a OpenVPN"; $avisado.vpn = $true }
    if (Test-Path $OpenVpnGui) { Start-Process $OpenVpnGui -ArgumentList "--command connect VPNUnitam.ovpn" }
  } elseif ($avisado.vpn) { Anotar "VPN/SQL de vuelta"; $avisado.vpn = $false }

  if (-not (BridgeArriba)) {
    # Puede estar arrancando o colgado: si hay algo escuchando en 8787 sin contestar, se reinicia.
    $p = Get-NetTCPConnection -LocalPort 8787 -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty OwningProcess
    if ($p) { Stop-Process -Id $p -Force -ErrorAction SilentlyContinue; Anotar "bridge colgado (pid $p): reiniciando" }
    else { Anotar "bridge apagado: arrancando" }
    Start-Process -FilePath $Node -ArgumentList "`"$Tsx`" bridge/servidor.ts" -WorkingDirectory $Repo -WindowStyle Hidden `
      -RedirectStandardOutput (Join-Path $Dir "bridge.out.log") -RedirectStandardError (Join-Path $Dir "bridge.err.log")
    Start-Sleep -Seconds 10
  }

  if ((Test-Path $ConfigTunel) -and -not (TunelArriba)) {
    Anotar "túnel apagado: arrancando cloudflared"
    Start-Process -FilePath $Cloudflared -ArgumentList "--config `"$ConfigTunel`" tunnel run" -WindowStyle Hidden `
      -RedirectStandardOutput (Join-Path $Dir "tunel.out.log") -RedirectStandardError (Join-Path $Dir "tunel.err.log")
  }

  Start-Sleep -Seconds 30
}
