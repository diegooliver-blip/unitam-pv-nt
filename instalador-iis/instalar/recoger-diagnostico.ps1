# UNITAM PV-NT V7 - junta TODO lo necesario para saber por que algo fallo, en un .zip.
#
#   powershell -ExecutionPolicy Bypass -File recoger-diagnostico.ps1
#
# Crea en el Escritorio  UNITAM-diagnostico-<fecha>.zip  con:
#   - bitacoras de la instalacion (logs\*) y del bridge (C:\ProgramData\unitam-bridge\*.jsonl, *.log)
#   - config\*.env con las CLAVES TAPADAS (usuario, contrasena, llaves: nunca viajan)
#   - estado de tareas programadas, puertos, procesos node, sitio y grupo de IIS
#   - la salida de comprobar.ps1 y lo que contesta el bridge (/erp/health, /erp/salud-escritura)
#   - eventos de Windows de las ultimas 72 h que mencionen IIS/WAS/Node/tareas
# Mandar ese .zip a Sistemas / Diego. No lleva contrasenas.

$ErrorActionPreference = "Continue"
$Raiz = Split-Path -Parent $PSScriptRoot
. (Join-Path $PSScriptRoot "comun.ps1")
$inst = Leer-Instalacion $Raiz
$sello = Get-Date -Format "yyyyMMdd-HHmm"
$tmp = Join-Path $env:TEMP "unitam-diag-$sello"
Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force $tmp | Out-Null
function Guardar($nombre, $contenido) { $contenido | Out-File -FilePath (Join-Path $tmp $nombre) -Encoding utf8 -Width 400 }

Write-Host "Juntando diagnostico de $Raiz ..." -ForegroundColor Cyan

# 1. Bitacoras
$dl = Join-Path $tmp "logs"; New-Item -ItemType Directory -Force $dl | Out-Null
Get-ChildItem (Join-Path $Raiz "logs") -File -ErrorAction SilentlyContinue | ForEach-Object {
  # Solo la cola de los archivos grandes (las ultimas ~20 000 lineas bastan).
  if ($_.Length -gt 5MB) { Get-Content $_.FullName -Tail 20000 | Set-Content (Join-Path $dl $_.Name) -Encoding utf8 }
  else { Copy-Item $_.FullName $dl }
}
$pd = Join-Path $env:ProgramData "unitam-bridge"
if (Test-Path $pd) {
  $dp = Join-Path $tmp "programdata-unitam-bridge"; New-Item -ItemType Directory -Force $dp | Out-Null
  Get-ChildItem $pd -File -Include *.jsonl, *.log, *.json -Recurse -ErrorAction SilentlyContinue | ForEach-Object {
    if ($_.Length -gt 5MB) { Get-Content $_.FullName -Tail 20000 | Set-Content (Join-Path $dp $_.Name) -Encoding utf8 }
    else { Copy-Item $_.FullName $dp }
  }
}

# 2. Configuracion con claves tapadas
$sensibles = "PASSWORD|PASS|USER|LLAVE|KEY|TOKEN|SECRET|PEPPER|LLAVES"
foreach ($f in "servidor.env", "bridge.env", "instalacion.json") {
  $o = Join-Path $Raiz "config\$f"
  if (-not (Test-Path $o)) { Guardar "config-$f.txt" "(no existe)"; continue }
  $lineas = Get-Content $o | ForEach-Object {
    if ($_ -match "^\s*([A-Za-z0-9_]+)\s*=(.*)$" -and $Matches[1] -match $sensibles) {
      $v = $Matches[2].Trim()
      "$($Matches[1])=" + $(if ($v) { "<tapado, $($v.Length) caracteres>" } else { "<vacio>" })
    } else { $_ }
  }
  Guardar "config-$f.txt" $lineas
}

# 3. Estado del equipo
Guardar "version.txt" ((Get-Content (Join-Path $Raiz "VERSION.txt") -ErrorAction SilentlyContinue) -join "`n")
Guardar "tareas.txt" (Get-ScheduledTask -TaskName "UNITAM PV-NT*" -ErrorAction SilentlyContinue | ForEach-Object {
    $i = $_ | Get-ScheduledTaskInfo
    "{0}`n  estado={1} ultima={2} resultado=0x{3:X} siguiente={4}`n  disparadores: {5}`n" -f $_.TaskName, $_.State, $i.LastRunTime, $i.LastTaskResult, $i.NextRunTime,
      (($_.Triggers | ForEach-Object { "$($_.CimClass.CimClassName) rep=$($_.Repetition.Interval)/$($_.Repetition.Duration)" }) -join "; ")
  })
Guardar "puertos.txt" $(foreach ($p in @($inst.Puerto, $inst.PuertoWeb, $inst.PuertoBridge)) { "{0}: {1}" -f $p, ((Proceso-EnPuerto $p) | Out-String).Trim() })
Guardar "procesos-node.txt" (Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Select-Object ProcessId, CreationDate, ExecutablePath, CommandLine,
  @{n = "MB"; e = { [int]((Get-Process -Id $_.ProcessId -ErrorAction SilentlyContinue).WorkingSet64 / 1MB) } } | Format-List | Out-String)
Guardar "sistema.txt" ((Get-CimInstance Win32_OperatingSystem | Select-Object Caption, Version, LastBootUpTime, FreePhysicalMemory | Format-List | Out-String) +
  (Get-PSDrive C | Format-List Used, Free | Out-String))
$appcmd = Join-Path $env:windir "System32\inetsrv\appcmd.exe"
if (Test-Path $appcmd) {
  Guardar "iis.txt" ((& $appcmd list site) + "" + (& $appcmd list apppool "$($inst.NombrePool)" /text:*) + "" +
    (& $appcmd list config -section:system.webServer/proxy) + "" + (& $appcmd list wp))
}
Copy-Item (Join-Path $Raiz "sitio\web.config") (Join-Path $tmp "web.config.txt") -ErrorAction SilentlyContinue

# 4. Lo que contestan ahora mismo
$resp = foreach ($c in "/erp/ping", "/erp/health", "/erp/salud-escritura") {
  try { $r = Invoke-WebRequest -UseBasicParsing -TimeoutSec 30 -Uri "$($inst.UrlBridge)$c"; "$c -> $($r.StatusCode)`n$($r.Content)`n" }
  catch { "$c -> ERROR $($_.Exception.Message)`n" }
}
Guardar "bridge-ahora.txt" $resp
Guardar "comprobar.txt" (& (Join-Path $PSScriptRoot "comprobar.ps1") *>&1 | Out-String)
$sql = $null
$benv = Join-Path $Raiz "config\bridge.env"
$m = Select-String -Path $benv -Pattern "^\s*UNITAM_SQL_SERVER\s*=\s*(\S+)" -ErrorAction SilentlyContinue | Select-Object -First 1
if ($m) {
  $sql = $m.Matches[0].Groups[1].Value
  Guardar "red-sql.txt" (Test-NetConnection $sql -Port 1433 -WarningAction SilentlyContinue | Format-List | Out-String)
}

# 5. Eventos de Windows (72 h)
$desde = (Get-Date).AddHours(-72)
$ev = Get-WinEvent -FilterHashtable @{ LogName = "System", "Application"; StartTime = $desde; Level = 1, 2, 3 } -ErrorAction SilentlyContinue |
  Where-Object { $_.ProviderName -match "WAS|W3SVC|IIS|Node|Tcpip|Service Control|Microsoft-Windows-TaskScheduler|Application Error" } |
  Select-Object -First 300 TimeCreated, ProviderName, Id, LevelDisplayName, Message
Guardar "eventos-windows.txt" ($ev | Format-List | Out-String)

# 6. Zip
$zip = Join-Path ([Environment]::GetFolderPath("Desktop")) "UNITAM-diagnostico-$sello.zip"
if (-not (Split-Path $zip)) { $zip = Join-Path $Raiz "UNITAM-diagnostico-$sello.zip" }
Compress-Archive -Path (Join-Path $tmp "*") -DestinationPath $zip -Force
Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue
Write-Host "Listo: $zip" -ForegroundColor Green
Write-Host "No lleva contrasenas ni llaves (van tapadas). Mandalo a Sistemas / Diego."
