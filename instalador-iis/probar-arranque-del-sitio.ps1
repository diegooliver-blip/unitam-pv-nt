# Prueba del tramo corregido del instalador con IIS simulado (esta maquina no tiene IIS).
param([string]$Instalador)
$ErrorActionPreference = "Stop"
$lineas = Get-Content $Instalador -Encoding UTF8
$texto = $lineas -join "`n"

function Tramo([string]$desde, [string]$hasta) {
  $a = $texto.IndexOf($desde); $b = $texto.IndexOf($hasta, $a)
  if ($a -lt 0 -or $b -lt 0) { throw "no encontre el tramo: $desde" }
  $texto.Substring($a, $b - $a + $hasta.Length)
}
$arranque = Tramo 'try { Start-WebAppPool -Name $NombrePool -ErrorAction Stop } catch { }' 'clic derecho al sitio > Iniciar." }'
$enlace = Tramo '$enlaceQuerido = "*:${Puerto}:$NombreHost"' "New-WebBinding -Name `$NombreSitio -Protocol http -Port `$Puerto -HostHeader `$NombreHost`n  }"

$fallas = 0
function Caso([string]$nombre, [bool]$ok, [string]$detalle = "") {
  if ($ok) { Write-Host "  ok    $nombre $detalle" } else { Write-Host " FALLA  $nombre $detalle"; $script:fallas++ }
}
function Start-Sleep { param($Seconds) }   # sin esperar de verdad
function Ok($m) { $script:dicho = "OK: $m" }
function Aviso($m) { $script:dicho = "AVISO: $m" }
function Start-WebAppPool { param($Name, $ErrorAction) }
$NombreSitio = "UNITAM PV-NT"; $NombrePool = "UNITAM-PVNT"; $Puerto = 50797; $NombreHost = ""

# --- ARRANQUE ---------------------------------------------------------------
function Correr-Arranque([int]$fallasAntes, [bool]$yaArriba, [bool]$appcmdSirve) {
  $script:intentos = 0; $script:arriba = $yaArriba; $script:dicho = ""; $script:usoAppcmd = $false
  function Get-Website { param($Name) [pscustomobject]@{ State = $(if ($script:arriba) { "Started" } else { "Stopped" }) } }
  function Start-Website {
    param($Name, $ErrorAction)
    $script:intentos++
    if ($script:intentos -le $fallasAntes) {
      throw (New-Object System.Runtime.InteropServices.COMException("The object identifier does not represent a valid object.", -2147020584))
    }
    $script:arriba = $true
  }
  function appcmd-falso { $script:usoAppcmd = $true; if ($appcmdSirve) { $script:arriba = $true } else { throw "appcmd no pudo" } }
  $appcmd = "appcmd-falso"
  $termino = $false
  try { Invoke-Expression $arranque; $termino = $true } catch { $script:error1 = $_.Exception.Message }
  [pscustomobject]@{ Termino = $termino; Intentos = $script:intentos; Dicho = $script:dicho; Appcmd = $script:usoAppcmd }
}
Write-Host "ARRANQUE DEL SITIO"
$r = Correr-Arranque 0 $true $false
Caso "sitio ya arrancado: no se vuelve a arrancar" ($r.Termino -and $r.Intentos -eq 0 -and $r.Dicho -like "OK:*")
$r = Correr-Arranque 1 $false $false
Caso "el error 0x800710D8 una vez (lo de Dulce): reintenta y arranca" ($r.Termino -and $r.Intentos -eq 2 -and $r.Dicho -like "OK:*") "(intentos $($r.Intentos))"
$r = Correr-Arranque 4 $false $false
Caso "falla 4 veces seguidas: sigue reintentando y arranca" ($r.Termino -and $r.Intentos -eq 5 -and $r.Dicho -like "OK:*")
$r = Correr-Arranque 99 $false $true
Caso "nunca arranca por PowerShell: cae a appcmd y arranca" ($r.Termino -and $r.Appcmd -and $r.Dicho -like "OK:*") "(intentos $($r.Intentos))"
$r = Correr-Arranque 99 $false $false
Caso "nada lo arranca: AVISA y la instalacion SIGUE (no se corta)" ($r.Termino -and $r.Dicho -like "AVISO:*")

# --- ENLACE -----------------------------------------------------------------
function Correr-Enlace($existentes) {
  $script:quitados = 0; $script:puestos = 0
  function Get-WebBinding { param($Name, $Protocol) $existentes }
  function Remove-WebBinding { param([Parameter(ValueFromPipeline = $true)]$x) process { $script:quitados++ } }
  function New-WebBinding { param($Name, $Protocol, $Port, $HostHeader) $script:puestos++ }
  Invoke-Expression $enlace
  [pscustomobject]@{ Quitados = $script:quitados; Puestos = $script:puestos }
}
Write-Host "ENLACE HTTP"
$r = Correr-Enlace @([pscustomobject]@{ bindingInformation = "*:50797:" })
Caso "mismo enlace (una actualizacion normal): no se toca" ($r.Quitados -eq 0 -and $r.Puestos -eq 0)
$r = Correr-Enlace @([pscustomobject]@{ bindingInformation = "*:80:" })
Caso "puerto distinto: se reemplaza" ($r.Quitados -eq 1 -and $r.Puestos -eq 1)
$r = Correr-Enlace @([pscustomobject]@{ bindingInformation = "*:50797:" }, [pscustomobject]@{ bindingInformation = "*:80:" })
Caso "dos enlaces http: quedan en uno" ($r.Quitados -eq 2 -and $r.Puestos -eq 1)
$r = Correr-Enlace @()
Caso "sin enlace: se pone" ($r.Quitados -eq 0 -and $r.Puestos -eq 1)

# --- EL DEFECTO ORIGINAL, PARA COMPARAR --------------------------------------
Write-Host "COMO ERA ANTES (linea original)"
function Start-Website { param($Name, $ErrorAction) throw (New-Object System.Runtime.InteropServices.COMException("The object identifier does not represent a valid object.", -2147020584)) }
$corto = $false
try { Start-Website -Name $NombreSitio -ErrorAction SilentlyContinue } catch { $corto = $true }
Caso "la linea vieja SI cortaba la instalacion con ese error (reproducido)" $corto
Write-Host ""
if ($fallas -eq 0) { Write-Host "TODO OK" } else { Write-Host "$fallas FALLA(S)"; exit 1 }
