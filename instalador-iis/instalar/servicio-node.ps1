# UNITAM PV-NT V7 - supervisor de un proceso de Node (web o bridge).
#
# Lo lanza la tarea programada "UNITAM PV-NT web" / "UNITAM PV-NT bridge" como
# SYSTEM al arrancar Windows (y la tarea lo relanza cada 5 min si murio).
# Cada $Intervalo segundos revisa el puerto:
#   - libre: arranca Node con su archivo de variables; si se cae, espera 15 s,
#     30 s, 60 s... (tope 300 s) antes de relanzarlo;
#   - lo tiene OTRA aplicacion: lo anota y NO la toca;
#   - lo tiene NUESTRO node.exe: NUEVO EN V7, ya no basta con que escuche:
#       * debe CONTESTAR su ruta de salud; 4 fallas seguidas (~1 min) = colgado
#         -> se reinicia;
#       * el bridge, ademas, cada 5 min debe poder ESCRIBIR en el ERP
#         (/erp/salud-escritura: conexion de escritura + permiso de EXECUTE sobre
#         Usp_InsPedidoPv, sin escribir nada); 2 fallas seguidas -> se reinicia.
#         Era la falla de V4-V6: leia bien, pero el pedido ya no llegaba al NT;
#       * si su memoria pasa de $TopeMemoriaMB, se reinicia (fuga lenta).
#
# Bitacora:        <Raiz>\logs\supervisor-<servicio>.log  (cada reinicio dice POR QUE)
# Salida de Node:  <Raiz>\logs\<servicio>.out.log / .err.log
#
# Prueba a mano (sin tarea):  powershell -ExecutionPolicy Bypass -File servicio-node.ps1 -Servicio web -Vueltas 3

param(
  [Parameter(Mandatory = $true)][ValidateSet("web", "bridge")][string]$Servicio,
  [string]$Raiz = "",   # por omision, la carpeta de arriba de este script
  [int]$Intervalo = 15,
  [int]$Vueltas = 0,    # 0 = para siempre
  [int]$TopeMemoriaMB = 1500
)

$ErrorActionPreference = "Continue"
# En PowerShell 5.1 $PSScriptRoot no existe todavia dentro de param().
if (-not $Raiz) { $Raiz = Split-Path -Parent $PSScriptRoot }
. (Join-Path $PSScriptRoot "comun.ps1")

$Def = @{
  web    = @{ Puerto = 3000; Script = "sitio\server\index.mjs"; Dir = "sitio"; Env = "config\servidor.env"; Salud = "/"; VarPuerto = "PORT"; Param = "-PuertoWeb" }
  bridge = @{ Puerto = 8787; Script = "bridge\dist\bridge.mjs"; Dir = "bridge"; Env = "config\bridge.env"; Salud = "/erp/ping"; VarPuerto = "ERP_BRIDGE_PUERTO"; Param = "-PuertoBridge" }
}[$Servicio]

$Logs = Join-Path $Raiz "logs"
New-Item -ItemType Directory -Force $Logs | Out-Null
$Log = Join-Path $Logs "supervisor-$Servicio.log"
$Out = Join-Path $Logs "$Servicio.out.log"
$Err = Join-Path $Logs "$Servicio.err.log"
$Latido = Join-Path $Logs "latido-$Servicio.txt"
$EnvFile = Join-Path $Raiz $Def.Env
$Script = Join-Path $Raiz $Def.Script

function Anotar($msg) {
  $linea = "{0} {1}" -f (Get-Date -Format "yyyy-MM-dd HH:mm:ss"), $msg
  try {
    Add-Content -Path $Log -Value $linea -Encoding utf8
    if ((Get-Item $Log).Length -gt 2MB) { Get-Content $Log -Tail 5000 | Set-Content $Log -Encoding utf8 }
  } catch {}
}

# El puerto sale del archivo de variables (el instalador lo fija con -PuertoWeb / -PuertoBridge).
$Puerto = $Def.Puerto
if (Test-Path $EnvFile) {
  $m = Select-String -Path $EnvFile -Pattern ("^\s*{0}\s*=\s*(\d+)\s*$" -f $Def.VarPuerto) | Select-Object -First 1
  if ($m) { $Puerto = [int]$m.Matches[0].Groups[1].Value }
}

# Node PRIVADO de esta instalacion: no usa ni cambia el Node del sistema.
$Node = Ruta-Node $Raiz

# Una sola instancia por servicio.
$creado = $false
$mutex = New-Object System.Threading.Mutex($true, "Global\UNITAM-PVNT-$Servicio", [ref]$creado)
if (-not $creado) { exit 0 }

# Que hay en el puerto: "nuestro", "libre" o "ajeno" (otra aplicacion: nunca se toca).
$ajeno = ""
function EstadoDelPuerto {
  $p = Proceso-EnPuerto $Puerto
  if (-not $p) { return "libre" }
  if ($p.Ruta -and (Ruta-Larga $p.Ruta) -ieq $Node) { return "nuestro" }
  $script:ajeno = "$($p.Nombre) (pid $($p.Id))"
  return "ajeno"
}

# Codigo HTTP de una ruta local (0 = no contesto).
function Codigo([string]$camino, [int]$segundos = 10) {
  try {
    $r = Invoke-WebRequest -UseBasicParsing -TimeoutSec $segundos -Uri ("http://127.0.0.1:{0}{1}" -f $Puerto, $camino)
    return [int]$r.StatusCode
  } catch {
    if ($_.Exception.Response) { return [int]$_.Exception.Response.StatusCode }
    return 0
  }
}
# Codigo y cuerpo (para /erp/salud-escritura).
function Pedir([string]$camino, [int]$segundos = 30) {
  try {
    $r = Invoke-WebRequest -UseBasicParsing -TimeoutSec $segundos -Uri ("http://127.0.0.1:{0}{1}" -f $Puerto, $camino)
    return @{ Codigo = [int]$r.StatusCode; Cuerpo = [string]$r.Content }
  } catch {
    $cuerpo = ""
    if ($_.Exception.Response) {
      try { $cuerpo = (New-Object IO.StreamReader($_.Exception.Response.GetResponseStream())).ReadToEnd() } catch {}
      return @{ Codigo = [int]$_.Exception.Response.StatusCode; Cuerpo = $cuerpo }
    }
    return @{ Codigo = 0; Cuerpo = "" }
  }
}
# Vivo = contesta HTTP con algo que no sea error del servidor (un 4xx tambien es vivo).
function Contesta { $c = Codigo $Def.Salud; return ($c -gt 0 -and $c -lt 500) }

# V8: se gira en CADA arranque (Start-Process vacia el archivo al redirigir, y el
# error que explicaba una caida se perdia con el reinicio). Queda el anterior en .prev.log.
function Girar($archivo) {
  if ((Test-Path $archivo) -and (Get-Item $archivo).Length -gt 0) {
    Move-Item -Force $archivo ($archivo -replace "\.log$", ".prev.log") -ErrorAction SilentlyContinue
  }
}

# Reinicia SOLO nuestro node (nunca otro proceso) y deja que la vuelta lo relance ya.
function Reiniciar([string]$porque) {
  Anotar ("REINICIO de '{0}': {1}" -f $Servicio, $porque)
  $msg = Detener-NuestroEnPuerto $Puerto $Raiz
  Anotar ("  {0}" -f $msg)
  $script:proximo = Get-Date
  $script:espera = 15
  $script:fallasSalud = 0
  $script:fallasEscritura = 0
  Start-Sleep -Seconds 2
}

Anotar "supervisor V8 de '$Servicio' arranca (puerto $Puerto, node $Node)"
if (-not (Test-Path $Node)) { Anotar "ERROR: no encuentro $Node (vuelve a correr INSTALAR)"; exit 1 }
if (-not (Test-Path $Script)) { Anotar "ERROR: no existe $Script"; exit 1 }
if (-not (Test-Path $EnvFile)) { Anotar "AVISO: no existe $EnvFile; arranca con los valores por omision" }

$espera = 15
$proximo = Get-Date
$proc = $null
$avisado = $false
$vuelta = 0
$fallasSalud = 0
$fallasEscritura = 0
$escrituraSinRuta = $false
$avisoConfig = $false
$cadaEscritura = [Math]::Max(1, [int](300 / $Intervalo))   # ~cada 5 min
$arrancoEn = $null
while ($true) {
  $vuelta++
  try {
    $estado = EstadoDelPuerto
    if ($estado -eq "nuestro") {
      $avisado = $false
      # Gracia de 45 s despues de arrancar: Node todavia esta cargando.
      $enGracia = $arrancoEn -and ((Get-Date) - $arrancoEn).TotalSeconds -lt 45
      if (Contesta) {
        if ($fallasSalud -gt 0 -or $espera -ne 15) { Anotar "'$Servicio' contesta en $Puerto" }
        $fallasSalud = 0
        $espera = 15
      } elseif (-not $enGracia) {
        $fallasSalud++
        Anotar ("'{0}' escucha en {1} pero NO contesta {2} ({3}/4)" -f $Servicio, $Puerto, $Def.Salud, $fallasSalud)
        if ($fallasSalud -ge 4) { Reiniciar "escucha pero no contesta desde hace ~1 min (colgado)"; continue }
      }

      # El bridge: ademas de vivo, que pueda ESCRIBIR en el ERP.
      if ($Servicio -eq "bridge" -and -not $escrituraSinRuta -and -not $enGracia -and ($vuelta % $cadaEscritura -eq 0)) {
        $rs = Pedir "/erp/salud-escritura" 30
        $c = $rs.Codigo
        # Un reinicio SOLO arregla una conexion muerta. Sin permiso EXECUTE, sin SQL o en
        # modo simulado se anota (una vez) y no se reinicia en bucle.
        $porConfig = ($c -eq 503) -and ($rs.Cuerpo -match '"pool"\s*:\s*"ok"' -or $rs.Cuerpo -match '"(simulado|sinSql)"\s*:\s*true')
        if ($porConfig) {
          if (-not $avisoConfig) { Anotar ("AVISO: /erp/salud-escritura 503 por configuracion o permisos (no se reinicia): {0}" -f ($rs.Cuerpo -replace "\s+", " ")); $avisoConfig = $true }
          $fallasEscritura = 0
        } elseif ($c -eq 404) {
          $escrituraSinRuta = $true
          Anotar "AVISO: este bridge no tiene /erp/salud-escritura (bridge anterior a V7); solo se vigila que conteste"
        } elseif ($c -eq 200) {
          if ($fallasEscritura -gt 0 -or $avisoConfig) { Anotar "escritura al ERP de nuevo OK" }
          $avisoConfig = $false
          $fallasEscritura = 0
        } else {
          $fallasEscritura++
          Anotar ("la escritura al ERP FALLA (codigo {0}) ({1}/2): {2}" -f $c, $fallasEscritura, ($rs.Cuerpo -replace "\s+", " "))
          if ($fallasEscritura -ge 2) { Reiniciar "no puede escribir en el ERP (/erp/salud-escritura codigo $c dos veces seguidas)"; continue }
        }
      }

      # Fuga lenta de memoria: se reinicia antes de que se ponga lento.
      $pp = Proceso-EnPuerto $Puerto
      if ($pp) {
        $mem = (Get-Process -Id $pp.Id -ErrorAction SilentlyContinue).WorkingSet64
        if ($mem -and ($mem / 1MB) -gt $TopeMemoriaMB) { Reiniciar ("usa {0:N0} MB (tope {1} MB)" -f ($mem / 1MB), $TopeMemoriaMB); continue }
      }
    } elseif ($estado -eq "ajeno") {
      if (-not $avisado) {
        Anotar "ERROR: el puerto $Puerto lo ocupa $ajeno. No se toca; elige otro con INSTALAR $($Def.Param) <puerto>."
        $avisado = $true
      }
    } elseif ((Get-Date) -ge $proximo) {
      if ($proc -and $proc.HasExited) {
        $ultima = (Get-Content $Err -Tail 3 -ErrorAction SilentlyContinue) -join " | "
        Anotar ("'{0}' termino con codigo {1}. Ultimas lineas de error: {2}" -f $Servicio, $proc.ExitCode, $ultima)
      }
      Girar $Out; Girar $Err
      $argumentos = @("--env-file-if-exists=`"$EnvFile`"")
      # V8: la web sostiene sus conexiones mas tiempo que el proxy de IIS (ver el archivo).
      if ($Servicio -eq "web" -and (Test-Path (Join-Path $Raiz "sitio\sostener-conexiones.mjs"))) { $argumentos += "--import=./sostener-conexiones.mjs" }
      $argumentos += "`"$Script`""
      $proc = Start-Process -FilePath $Node -ArgumentList $argumentos -WorkingDirectory (Join-Path $Raiz $Def.Dir) `
        -RedirectStandardOutput $Out -RedirectStandardError $Err -WindowStyle Hidden -PassThru
      $arrancoEn = Get-Date
      Anotar ("'{0}' lanzado (pid {1}); siguiente intento en {2} s si no levanta" -f $Servicio, $proc.Id, $espera)
      $proximo = (Get-Date).AddSeconds($espera)
      $espera = [Math]::Min($espera * 2, 300)
      $fallasSalud = 0
      $fallasEscritura = 0
    }
  } catch {
    Anotar ("error en la vuelta: {0}" -f $_.Exception.Message)
  }
  # Latido: comprobar.ps1 avisa si el supervisor mismo se quedo pegado (> 3 min sin latir).
  try { Set-Content -Path $Latido -Value (Get-Date -Format "yyyy-MM-dd HH:mm:ss") -Encoding ascii } catch {}
  if ($Vueltas -gt 0 -and $vuelta -ge $Vueltas) { break }
  Start-Sleep -Seconds $Intervalo
}
