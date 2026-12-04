# UNITAM PV-NT - funciones comunes de los scripts de instalacion.
# Se carga con:  . (Join-Path $PSScriptRoot "comun.ps1")
#
# REGLA: ningun script detiene un proceso que no sea el node.exe de ESTA
# instalacion (<Ruta>\node\node.exe). Si un puerto lo ocupa otra aplicacion,
# se avisa y no se toca.

$script:ValoresPorOmision = [ordered]@{
  Ruta         = "C:\UNITAM-PVNT"
  NombreSitio  = "UNITAM PV-NT"
  NombrePool   = "UNITAM-PVNT"
  Puerto       = 80
  PuertoHttps  = 443
  NombreHost   = ""
  PuertoWeb    = 3000
  PuertoBridge = 8787
  BridgeLocal  = $true
  UrlBridge    = ""
}

# La instalacion guardada (config\instalacion.json) o los valores por omision.
function Leer-Instalacion([string]$Raiz) {
  $r = [ordered]@{}
  foreach ($k in $script:ValoresPorOmision.Keys) { $r[$k] = $script:ValoresPorOmision[$k] }
  $r.Ruta = $Raiz
  $f = Join-Path $Raiz "config\instalacion.json"
  if (Test-Path $f) {
    $j = Get-Content $f -Raw | ConvertFrom-Json
    foreach ($p in $j.PSObject.Properties) { $r[$p.Name] = $p.Value }
  }
  if (-not $r.UrlBridge) { $r.UrlBridge = "http://127.0.0.1:$($r.PuertoBridge)" }
  return [pscustomobject]$r
}

function Guardar-Instalacion($inst) {
  $f = Join-Path $inst.Ruta "config\instalacion.json"
  $inst | ConvertTo-Json | Set-Content -Path $f -Encoding utf8
}

# El node.exe privado de la instalacion (no se instala Node en el sistema).
# La ruta larga (C:\Users\SISTEM~1 -> C:\Users\SISTEMAS 11): Windows reporta asi el ejecutable.
function Ruta-Larga([string]$p) {
  if (-not ("UnitamRuta.K" -as [type])) {
    Add-Type -Namespace UnitamRuta -Name K -MemberDefinition '[DllImport("kernel32.dll", CharSet = CharSet.Unicode)] public static extern uint GetLongPathName(string s, System.Text.StringBuilder b, uint n);'
  }
  $sb = New-Object System.Text.StringBuilder 1024
  if ([UnitamRuta.K]::GetLongPathName($p, $sb, 1024) -gt 0) { return $sb.ToString() }
  return $p
}

function Ruta-Node([string]$Raiz) { return (Ruta-Larga (Join-Path $Raiz "node\node.exe")) }

# Quien escucha en un puerto: $null si nadie; si no, Id y ruta del ejecutable.
function Proceso-EnPuerto([int]$Puerto) {
  $c = Get-NetTCPConnection -LocalPort $Puerto -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
  if (-not $c) { return $null }
  $p = Get-CimInstance Win32_Process -Filter "ProcessId = $($c.OwningProcess)" -ErrorAction SilentlyContinue
  return [pscustomobject]@{
    Id     = [int]$c.OwningProcess
    Nombre = if ($p) { $p.Name } elseif ($c.OwningProcess -eq 4) { "System (HTTP.sys / IIS)" } else { "?" }
    Ruta   = if ($p) { $p.ExecutablePath } else { $null }
  }
}

# ¿El que escucha en el puerto es el node.exe de esta instalacion?
function Es-Nuestro([int]$Puerto, [string]$Raiz) {
  $p = Proceso-EnPuerto $Puerto
  if (-not $p -or -not $p.Ruta) { return $false }
  return ((Ruta-Larga $p.Ruta) -ieq (Ruta-Node $Raiz))
}

# Detiene el proceso del puerto SOLO si es nuestro. Devuelve un texto con lo que paso.
function Detener-NuestroEnPuerto([int]$Puerto, [string]$Raiz) {
  $p = Proceso-EnPuerto $Puerto
  if (-not $p) { return "nadie escuchaba en $Puerto" }
  if ($p.Ruta -and (Ruta-Larga $p.Ruta) -ieq (Ruta-Node $Raiz)) {
    Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue
    return "detenido el node de UNITAM en $Puerto (pid $($p.Id))"
  }
  return "el $Puerto lo usa OTRA aplicacion ($($p.Nombre), pid $($p.Id)); no se toca"
}

# Pone NOMBRE=valor en un archivo .env: cambia la linea si existe, si no la agrega.
function Fijar-VariableEnv([string]$Archivo, [string]$Nombre, [string]$Valor) {
  $lineas = @()
  if (Test-Path $Archivo) { $lineas = @(Get-Content $Archivo -Encoding utf8) }
  $hecho = $false
  for ($i = 0; $i -lt $lineas.Count; $i++) {
    if ($lineas[$i] -match ("^\s*" + [regex]::Escape($Nombre) + "\s*=")) { $lineas[$i] = "$Nombre=$Valor"; $hecho = $true }
  }
  if (-not $hecho) { $lineas += "$Nombre=$Valor" }
  [IO.File]::WriteAllLines($Archivo, [string[]]$lineas, (New-Object Text.UTF8Encoding($false)))
}

# Pide una pagina por IP local pero con el nombre del sitio (para enlaces con hostname).
function Pedir-PorIIS([int]$Puerto, [string]$NombreHost, [string]$Camino) {
  $curl = Join-Path $env:windir "System32\curl.exe"
  if (Test-Path $curl) {
    $argsCurl = @("-s", "-o", "NUL", "-w", "%{http_code}", "--max-time", "30")
    if ($NombreHost) { $argsCurl += @("-H", "Host: $NombreHost") }
    $argsCurl += "http://127.0.0.1:$Puerto$Camino"
    return [int](& $curl @argsCurl)
  }
  try { return [int](Invoke-WebRequest -UseBasicParsing -TimeoutSec 30 -Uri "http://localhost:$Puerto$Camino").StatusCode }
  catch { if ($_.Exception.Response) { return [int]$_.Exception.Response.StatusCode } else { return 0 } }
}
