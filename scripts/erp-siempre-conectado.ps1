# ERP SIEMPRE CONECTADO · supervisor de la PC del bridge (Diego, 2026-10-09:
# «que siempre estén conectadas y no haya estos problemas de desconexión»).
#
# Cada 30 s revisa, en este orden, y levanta lo que se haya caído:
#   1. VPN    — el 1433 de SERVERDB responde (el ping no sirve, ver acceso-al-erp-sql).
#              Si no, pide a OpenVPN GUI que conecte el perfil VPNUnitam.
#   2. Bridge — /erp/health contesta en 127.0.0.1:8787; si no, lo arranca
#              (node + tsx bridge/servidor.ts; el bridge lee .env.local solo).
#   3. Túnel  — cloudflared corre con %USERPROFILE%\.cloudflared\config.yml;
#              si no hay config todavía (túnel sin crear), se salta.
#   (Puente remoto, 28-oct: el túnel RÁPIDO lo vigila el bridge mismo cuando
#    .env.local trae ERP_PUENTE_REMOTO=1; aquí basta con que el bridge viva.
#    Ver docs/erp/puente-remoto.md.)
#
# Por qué se reescribió el paso 2 (21-oct): el bridge se murió y no volvió hasta
# arrancarlo a mano. La bitácora del 20-oct muestra la causa: con la VPN parpadeando,
# /erp/health tarda más de 8 s (espera al SQL) y el supervisor mataba un bridge sano
# por «colgado»; luego relanzaba cada 45 s sin saber si el arranque fallaba, y
# Start-Process no podía abrir bridge.*.log mientras el proceso anterior los tenía.
# Ahora:
#   - Sólo se relanza si NADIE escucha en el puerto. Si escucha y la salud no contesta,
#     se mata (árbol completo, tsx + node) hasta la 4.ª falla seguida (~2 min) y nunca
#     mientras el SQL esté caído (ahí lo lento es el ERP, no el bridge).
#   - Espera progresiva entre relanzamientos: 15 s, 30 s, 60 s, 120 s, tope 300 s;
#     vuelve a 15 s en cuanto la salud contesta.
#   - Cada arranque gira bridge.out/err.log a *.prev.log, registra pid, y si el
#     proceso muere se anota su código de salida y la última línea de su stderr.
#   - Una sola instancia por puerto (mutex) y nunca dos bridges (se comprueba el puerto).
#   - Un error dentro de la vuelta se anota y el bucle sigue; antes mataba al supervisor.
#
# Lo registra `scripts/instalar-erp-siempre-conectado.ps1` como tarea «Al iniciar
# sesión» del usuario y relanzada cada 5 min si murió (sin admin).
# Bitácora: %ProgramData%\unitam-bridge\supervisor.log
# Depurar: Get-Content $env:ProgramData\unitam-bridge\supervisor.log -Tail 30
#
# Prueba en seco (no toca VPN, túnel ni el bridge real; no mata ni arranca nada):
#   powershell -ExecutionPolicy Bypass -File scripts\erp-siempre-conectado.ps1 -Puerto 8799 -SoloComprobar -Vueltas 3 -Intervalo 2
# -SoloComprobar anota lo que HARÍA. Con -Puerto distinto de 8787 y sin -SoloComprobar
# arranca un bridge de verdad en ese puerto (ERP_BRIDGE_PUERTO) — sólo para pruebas.

param(
  [int]$Puerto = 8787,
  [int]$Intervalo = 30,
  [int]$Vueltas = 0,            # 0 = para siempre
  [switch]$SoloComprobar,
  [string]$Dir = (Join-Path $env:ProgramData "unitam-bridge")
)

$ErrorActionPreference = "Continue"
$Repo = Split-Path -Parent $PSScriptRoot
$Node = "C:\Program Files\nodejs\node.exe"
$Tsx = Join-Path $Repo "node_modules\tsx\dist\cli.mjs"
$Cloudflared = "C:\Program Files (x86)\cloudflared\cloudflared.exe"
$ConfigTunel = Join-Path $env:USERPROFILE ".cloudflared\config.yml"
$OpenVpnGui = "C:\Program Files\OpenVPN\bin\openvpn-gui.exe"
$Real = ($Puerto -eq 8787) -and -not $SoloComprobar   # sólo el supervisor real toca VPN y túnel
New-Item -ItemType Directory -Force $Dir | Out-Null
$Log = Join-Path $Dir ($(if ($SoloComprobar) { "supervisor-seco-$Puerto.log" } elseif ($Puerto -eq 8787) { "supervisor.log" } else { "supervisor-$Puerto.log" }))
$OutLog = Join-Path $Dir ($(if ($Puerto -eq 8787) { "bridge.out.log" } else { "bridge-$Puerto.out.log" }))
$ErrLog = Join-Path $Dir ($(if ($Puerto -eq 8787) { "bridge.err.log" } else { "bridge-$Puerto.err.log" }))

$EsperaMin = 15; $EsperaMax = 300
$FallasParaMatar = 4          # fallas de salud seguidas con alguien escuchando
$GraciaArranqueSeg = 90       # un bridge recién lanzado no se mata antes de esto

function Anotar($msg) {
  $pre = if ($SoloComprobar) { "[seco] " } else { "" }
  $linea = "{0} {1}{2}" -f (Get-Date -Format "yyyy-MM-dd HH:mm:ss"), $pre, $msg
  try {
    Add-Content -Path $Log -Value $linea -Encoding utf8
    # La bitácora no crece sin fin: se queda con las últimas 2000 líneas.
    if ((Get-Item $Log).Length -gt 400KB) {
      Get-Content $Log -Tail 2000 | Set-Content $Log -Encoding utf8
    }
  } catch {}
  if ($SoloComprobar) { Write-Output $linea }
}

function SqlArriba {
  try {
    $c = New-Object Net.Sockets.TcpClient
    $ok = $c.ConnectAsync("172.16.0.12", 1433).Wait(3000) -and $c.Connected
    $c.Close(); return $ok
  } catch { return $false }
}

function PidEscuchando {
  $c = Get-NetTCPConnection -LocalPort $Puerto -State Listen -ErrorAction SilentlyContinue |
    Select-Object -First 1
  if ($c) { return [int]$c.OwningProcess } else { return $null }
}

function SaludOk {
  try {
    $r = Invoke-WebRequest -UseBasicParsing -TimeoutSec 8 "http://127.0.0.1:$Puerto/erp/health"
    return $r.StatusCode -eq 200
  } catch { return $false }
}

function TunelArriba {
  # Sólo el túnel con nombre («tunnel run»). El túnel rápido del puente remoto
  # (ERP_PUENTE_REMOTO=1) lo lanza y vigila el propio bridge: bridge/puente-remoto.ts.
  $p = Get-CimInstance Win32_Process -Filter "Name='cloudflared.exe'" -ErrorAction SilentlyContinue |
    Where-Object { $_.CommandLine -like "*tunnel run*" }
  return [bool]$p
}

# Mata el bridge completo: tsx (padre) y el node que escucha (hijo).
function MatarArbol([int]$id) {
  $raiz = $id
  try {
    $padre = (Get-CimInstance Win32_Process -Filter "ProcessId=$id").ParentProcessId
    $p = Get-CimInstance Win32_Process -Filter "ProcessId=$padre"
    if ($p -and $p.Name -eq "node.exe" -and $p.CommandLine -like "*tsx*") { $raiz = $padre }
  } catch {}
  & taskkill.exe /PID $raiz /T /F 2>&1 | Out-Null
}

function GirarLog($ruta) {
  if (-not (Test-Path $ruta)) { return $true }
  try { Move-Item -Force $ruta ($ruta -replace '\.log$', '.prev.log') -ErrorAction Stop; return $true }
  catch { return $false }   # todavía lo tiene abierto un proceso
}

function ArrancarBridge {
  $out = $OutLog; $err = $ErrLog
  if (-not ((GirarLog $out) -and (GirarLog $err))) {
    # Algún proceso viejo conserva los logs: se usa un nombre nuevo en vez de fallar.
    $sello = Get-Date -Format "yyyyMMdd-HHmmss"
    $out = $OutLog -replace '\.log$', ".$sello.log"; $err = $ErrLog -replace '\.log$', ".$sello.log"
  }
  $anterior = $env:ERP_BRIDGE_PUERTO
  try {
    if ($Puerto -ne 8787) { $env:ERP_BRIDGE_PUERTO = "$Puerto" }
    $p = Start-Process -FilePath $Node -ArgumentList "`"$Tsx`" bridge/servidor.ts" -WorkingDirectory $Repo `
      -WindowStyle Hidden -PassThru -RedirectStandardOutput $out -RedirectStandardError $err -ErrorAction Stop
    $null = $p.Handle   # sin esto ExitCode queda vacío al morir
    $script:ErrActual = $err
    return $p
  } catch {
    Anotar "no se pudo lanzar el bridge: $($_.Exception.Message)"
    return $null
  } finally { $env:ERP_BRIDGE_PUERTO = $anterior }
}

function UltimaLinea($ruta) {
  try { return ((Get-Content $ruta -Tail 1 -ErrorAction Stop) -join "").Trim() } catch { return "" }
}

# Una sola instancia por puerto: la tarea lo relanza cada 5 min y aquí se sale si ya hay otro vivo.
$creado = $false
$unico = New-Object Threading.Mutex($true, "Local\UnitamErpSiempreConectado$(if ($Puerto -ne 8787) { "-$Puerto" })$(if ($SoloComprobar) { "-seco" })", [ref]$creado)
if (-not $creado) { exit 0 }

Anotar "supervisor iniciado (puerto $Puerto, cada $Intervalo s$(if ($SoloComprobar) { ', solo comprobar' }))"
$avisado = @{}
$lanzado = $null              # proceso tsx que lanzó este supervisor
$lanzadoEn = [datetime]::MinValue
$fallas = 0                   # fallas de salud seguidas
$espera = $EsperaMin          # espera progresiva entre relanzamientos
$proximoIntento = [datetime]::MinValue
$vuelta = 0

while ($true) {
  $vuelta++
  try {
    $sql = $true
    if ($Real) {
      $sql = SqlArriba
      if (-not $sql) {
        if (-not $avisado.vpn) { Anotar "VPN/SQL sin respuesta: pidiendo conexión a OpenVPN"; $avisado.vpn = $true }
        if (Test-Path $OpenVpnGui) { Start-Process $OpenVpnGui -ArgumentList "--command connect VPNUnitam.ovpn" }
      } elseif ($avisado.vpn) { Anotar "VPN/SQL de vuelta"; $avisado.vpn = $false }
    }

    # ¿Murió el que lanzamos? Se deja constancia de por qué.
    if ($lanzado -and $lanzado.HasExited) {
      Anotar "bridge (pid $($lanzado.Id)) terminó con código $($lanzado.ExitCode): $(UltimaLinea $script:ErrActual)"
      $lanzado = $null
    }

    if (SaludOk) {
      if ($fallas -gt 0 -or $avisado.bridge) { Anotar "bridge sano en $Puerto" }
      $fallas = 0; $espera = $EsperaMin; $avisado.bridge = $false
    } else {
      $fallas++
      $pidPuerto = PidEscuchando
      $ahora = Get-Date
      if ($pidPuerto) {
        # Alguien escucha pero no contesta: puede estar arrancando, o esperando al SQL.
        $enGracia = $lanzado -and -not $lanzado.HasExited -and ($ahora - $lanzadoEn).TotalSeconds -lt $GraciaArranqueSeg
        if ($fallas -ge $FallasParaMatar -and $sql -and -not $enGracia) {
          Anotar "bridge colgado (pid $pidPuerto, $fallas fallas de salud seguidas): reiniciando"
          if (-not $SoloComprobar) { MatarArbol $pidPuerto; Start-Sleep -Seconds 2 }
          $lanzado = $null; $fallas = 0; $proximoIntento = [datetime]::MinValue
        } elseif ($fallas -eq 1) {
          Anotar "salud sin respuesta con pid $pidPuerto escuchando$(if (-not $sql) { ' (SQL caído: no se toca)' }); se espera"
        }
      }
      if (-not (PidEscuchando)) {
        if ($ahora -ge $proximoIntento) {
          if ($SoloComprobar) {
            Anotar "nadie escucha en $Puerto`: arrancaría el bridge (siguiente intento en $espera s)"
          } else {
            # Comprobación final de puerto justo antes de lanzar: nunca dos bridges.
            if (PidEscuchando) { Anotar "otro proceso tomó el $Puerto; no se lanza" }
            else {
              $lanzado = ArrancarBridge
              $lanzadoEn = Get-Date
              if ($lanzado) { Anotar "bridge apagado: arrancado pid $($lanzado.Id) (siguiente intento en $espera s si no contesta)" }
            }
          }
          $avisado.bridge = $true
          $proximoIntento = (Get-Date).AddSeconds($espera)
          $espera = [Math]::Min($espera * 2, $EsperaMax)
        }
      }
    }

    if ($Real -and (Test-Path $ConfigTunel) -and -not (TunelArriba)) {
      Anotar "túnel apagado: arrancando cloudflared"
      Start-Process -FilePath $Cloudflared -ArgumentList "--config `"$ConfigTunel`" tunnel run" -WindowStyle Hidden `
        -RedirectStandardOutput (Join-Path $Dir "tunel.out.log") -RedirectStandardError (Join-Path $Dir "tunel.err.log")
    }
  } catch {
    Anotar "error en la vuelta (se sigue): $($_.Exception.Message)"
  }

  if ($Vueltas -gt 0 -and $vuelta -ge $Vueltas) { Anotar "fin de prueba ($vuelta vueltas)"; break }
  Start-Sleep -Seconds $Intervalo
}
