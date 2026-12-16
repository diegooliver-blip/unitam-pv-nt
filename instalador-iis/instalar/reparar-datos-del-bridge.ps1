# UNITAM PV-NT - reparar los permisos de la carpeta de datos del bridge.
#
# POR QUE EXISTE (16-dic-2026): el instalador de la V11 y la V11.1 corria
#   icacls %ProgramData%\unitam-bridge /inheritance:r /grant:r ... /T /C
# para que solo SYSTEM y Administradores leyeran el secreto de las sesiones. Con /T ese
# comando le quito la herencia a CADA archivo y varios quedaron sin permiso para nadie
# (ni para SYSTEM, que es quien corre el bridge). El bridge se moria al arrancar con
#   EPERM: operation not permitted, open '...\unitam-bridge\pedidos-pv.jsonl'
# y el sitio decia "No hay conexion con el ERP". Reinstalar no lo arreglaba.
#
# QUE HACE (no borra ni cambia el contenido de ningun archivo):
#   1. La CARPETA: duenio Administradores, sin herencia, control total heredable para
#      SYSTEM y Administradores (solo la carpeta, sin /T).
#   2. CADA archivo y subcarpeta de adentro: duenio Administradores y "icacls /reset",
#      que lo deja heredando de la carpeta (SYSTEM y Administradores).
#   3. Comprueba que cada archivo se puede abrir y, con -Reiniciar, reinicia el bridge
#      y espera a que conteste.
#
#   powershell -ExecutionPolicy Bypass -File reparar-datos-del-bridge.ps1 -Reiniciar
#
# -Carpeta y -Prueba son para probarlo fuera del servidor (sin ser administrador).

param(
  [string]$Carpeta = "",
  [switch]$Reiniciar,
  [switch]$Prueba,
  [switch]$Callado
)

$ErrorActionPreference = "Continue"
if (-not $Carpeta) { $Carpeta = Join-Path $env:ProgramData "unitam-bridge" }

function Decir($t, $color = "Gray") { if (-not $Callado) { Write-Host $t -ForegroundColor $color } }

# Un programa nativo que escribe en su salida de error NUNCA detiene este script.
function Nativo([string]$exe, [string[]]$argumentos) {
  $salida = @(); $codigo = 0
  try { $salida = @(& $exe @argumentos 2>&1 | ForEach-Object { "$_" }); $codigo = $LASTEXITCODE } catch { $codigo = 1; $salida = @($_.Exception.Message) }
  return [pscustomobject]@{ Codigo = $codigo; Salida = $salida }
}

$resultado = [pscustomobject]@{ Carpeta = $Carpeta; Existe = $false; Archivos = 0; SinAbrir = @(); Avisos = @() }

if (-not $Prueba) {
  $yo = [Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()
  if (-not $yo.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    Decir "Hay que correrlo como Administrador (clic derecho > Ejecutar como administrador)." "Red"
    $resultado.Avisos += "no es administrador"
    if ($Callado) { $resultado }; return
  }
}
if (-not (Test-Path -LiteralPath $Carpeta)) {
  Decir "No existe $Carpeta : no hay nada que reparar." "Yellow"
  if ($Callado) { $resultado }; return
}
$resultado.Existe = $true
Decir ""
Decir "== Reparando permisos de $Carpeta" "Cyan"

$deQuien = if ($Prueba) { @() } else { @("/A") }   # /A = el duenio queda en Administradores
$concesiones = @("*S-1-5-18:(OI)(CI)F", "*S-1-5-32-544:(OI)(CI)F")
if ($Prueba) { $concesiones += ("*" + [Security.Principal.WindowsIdentity]::GetCurrent().User.Value + ":(OI)(CI)F") }

# 1. La carpeta (sin /T: los de adentro se arreglan uno por uno en el paso 2).
$r = Nativo "takeown.exe" (@("/F", $Carpeta) + $deQuien)
# (si ya era el duenio, takeown puede quejarse: lo que cuenta es el paso 3)
$r = Nativo "icacls.exe" (@($Carpeta, "/inheritance:r", "/grant:r") + $concesiones)
if ($r.Codigo -ne 0) { $resultado.Avisos += "icacls carpeta: " + (($r.Salida | Select-Object -Last 2) -join " ") }

# 2. Cada cosa de adentro: duenio y vuelta a heredar de la carpeta.
$pendientes = New-Object System.Collections.Queue
$pendientes.Enqueue($Carpeta)
$todos = New-Object System.Collections.ArrayList
while ($pendientes.Count -gt 0) {
  $actual = $pendientes.Dequeue()
  $hijos = @()
  try { $hijos = @([IO.Directory]::GetFileSystemEntries($actual)) } catch { $resultado.Avisos += "no pude listar ${actual}: $($_.Exception.Message)" }
  foreach ($h in $hijos) {
    $r1 = Nativo "takeown.exe" (@("/F", $h) + $deQuien)
    $r2 = Nativo "icacls.exe" @($h, "/reset", "/C")
    if ($r2.Codigo -ne 0) { $resultado.Avisos += "icacls /reset ${h}: " + (($r2.Salida | Select-Object -Last 2) -join " ") }
    $esCarpeta = $false
    try { $esCarpeta = [IO.Directory]::Exists($h) } catch {}
    if ($esCarpeta) { $pendientes.Enqueue($h) } else { [void]$todos.Add($h) }
  }
}
$resultado.Archivos = $todos.Count

# 3. Que cada archivo se pueda abrir (lectura, sin bloquear a nadie).
foreach ($f in $todos) {
  try {
    $s = New-Object IO.FileStream($f, [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]::ReadWrite)
    $s.Close()
  } catch { $resultado.SinAbrir += $f }
}

if ($resultado.SinAbrir.Count -eq 0 -and $resultado.Avisos.Count -eq 0) {
  Decir ("   OK  {0} archivos reparados; todos se pueden abrir" -f $resultado.Archivos) "Green"
} else {
  if ($resultado.SinAbrir.Count -gt 0) {
    Decir ("   FALLA  {0} archivo(s) siguen sin poderse abrir:" -f $resultado.SinAbrir.Count) "Red"
    $resultado.SinAbrir | Select-Object -First 10 | ForEach-Object { Decir "          $_" "Red" }
  } else {
    Decir ("   OK  {0} archivos; todos se pueden abrir" -f $resultado.Archivos) "Green"
  }
  $resultado.Avisos | Select-Object -First 8 | ForEach-Object { Decir "   !!  $_" "Yellow" }
}

if ($Reiniciar -and -not $Prueba) {
  . (Join-Path $PSScriptRoot "comun.ps1")
  # La instalacion real y su puerto salen de la tarea programada.
  $raiz = ""
  $t = Get-ScheduledTask -TaskName "UNITAM PV-NT bridge" -ErrorAction SilentlyContinue
  if ($t) {
    $m = [regex]::Match([string](@($t.Actions)[0].Arguments), '-File\s+"([^"]+)\\instalar\\servicio-node\.ps1"')
    if ($m.Success) { $raiz = $m.Groups[1].Value }
  }
  if (-not $t -or -not $raiz) {
    Decir "   !!  No encontre la tarea 'UNITAM PV-NT bridge': corre INSTALAR.cmd." "Yellow"
  } else {
    $inst = Leer-Instalacion $raiz
    $puerto = [int]$inst.PuertoBridge
    Decir ""
    Decir "== Reiniciando el bridge ($raiz, puerto $puerto)" "Cyan"
    Stop-ScheduledTask -TaskName "UNITAM PV-NT bridge" -ErrorAction SilentlyContinue
    Decir ("   " + (Detener-NuestroEnPuerto $puerto $raiz))
    Enable-ScheduledTask -TaskName "UNITAM PV-NT bridge" -ErrorAction SilentlyContinue | Out-Null
    Start-ScheduledTask -TaskName "UNITAM PV-NT bridge"
    $contesta = $false
    $hasta = (Get-Date).AddSeconds(75)
    while ((Get-Date) -lt $hasta -and -not $contesta) {
      Start-Sleep -Seconds 3
      try { $contesta = ([int](Invoke-WebRequest -UseBasicParsing -TimeoutSec 5 -Uri "http://127.0.0.1:$puerto/erp/ping").StatusCode -eq 200) } catch { $contesta = $false }
    }
    if ($contesta) {
      Decir "   OK  El bridge ya contesta en 127.0.0.1:$puerto. Recarga la plataforma (F5) e inicia sesion." "Green"
    } else {
      Decir "   FALLA  El bridge no contesto en 75 s. Ultimas lineas de su bitacora:" "Red"
      foreach ($a in "supervisor-bridge.log", "bridge.err.log") {
        $f = Join-Path $raiz "logs\$a"
        if (Test-Path $f) { Decir "   --- $a" "DarkYellow"; Get-Content $f -Tail 8 -ErrorAction SilentlyContinue | ForEach-Object { Decir ("   | " + $_) "DarkYellow" } }
      }
    }
  }
}
if ($Callado) { $resultado }
