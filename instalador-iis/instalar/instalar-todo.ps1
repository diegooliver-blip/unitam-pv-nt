# UNITAM PV-NT V8 - instalacion en IIS (Windows Server 2016+ o Windows 10/11 Pro, 64 bits).
#
# Correr COMO ADMINISTRADOR:
#   powershell -ExecutionPolicy Bypass -File instalar\instalar-todo.ps1 [parametros]
#
# PARAMETROS (todos opcionales; entre corchetes, el valor por omision)
#   -Ruta          Carpeta donde queda instalado                       [C:\UNITAM-PVNT]
#   -NombreSitio   Nombre del sitio en IIS                              [UNITAM PV-NT]
#   -NombrePool    Grupo de aplicaciones (application pool)             [UNITAM-PVNT]
#   -Puerto        Puerto HTTP del sitio                                [80]
#   -PuertoHttps   Puerto HTTPS del sitio (solo con -Thumbprint)        [443]
#   -NombreHost    Nombre del enlace (host header), p. ej. pvnt.unitam.local    [ninguno]
#   -Thumbprint    Huella del certificado (Equipo local > Personal) para HTTPS  [sin HTTPS]
#   -PuertoWeb     Puerto INTERNO de la aplicacion Node (solo 127.0.0.1) [3000]
#   -PuertoBridge  Puerto INTERNO del bridge del ERP (solo 127.0.0.1)    [8787]
#   -SinBridge     El bridge vive en otra maquina; no se instala aqui
#   -UrlBridge     Con -SinBridge: a donde reenviar /erp/, p. ej. http://10.0.0.5:8787
#   -DetenerSitioPredeterminado  Apaga "Default Web Site" si choca con -Puerto
#   -SinAjustarTimeoutArr        No sube el timeout global del proxy de ARR (ver LEEME)
#   -SinFirewall                 No crea reglas de firewall
#   SEGURIDAD (V11, auditoria 14-dic-2026)
#   -PermitirSa        Deja que el bridge entre al SQL como 'sa'. Sin esta bandera la
#                      instalacion SE DETIENE si bridge.env trae 'sa'.
#   -ExigirHttps       Detiene la instalacion si no se da -Thumbprint (sin ella solo avisa).
#   -LegadoSinSesion   Deja /erp/* SIN sesion en el puerto local (solo si el sitio que
#                      queda instalado es un V10 viejo que no manda la sesion).
#
# Repetible: correrlo otra vez actualiza; nunca sobrescribe config\servidor.env ni
# config\bridge.env (solo ajusta en ellos las lineas del puerto). Nunca detiene un
# proceso que no sea el node.exe de esta instalacion, ni toca otros sitios de IIS.

param(
  [string]$Ruta = "C:\UNITAM-PVNT",
  [string]$NombreSitio = "UNITAM PV-NT",
  [string]$NombrePool = "UNITAM-PVNT",
  [int]$Puerto = 80,
  [int]$PuertoHttps = 443,
  [string]$NombreHost = "",
  [string]$Thumbprint = "",
  [int]$PuertoWeb = 3000,
  [int]$PuertoBridge = 8787,
  [switch]$SinBridge,
  [string]$UrlBridge = "",
  [switch]$DetenerSitioPredeterminado,
  [switch]$SinAjustarTimeoutArr,
  [switch]$SinFirewall,
  [switch]$PermitirSa,
  [switch]$ExigirHttps,
  [switch]$LegadoSinSesion
)

$ErrorActionPreference = "Stop"
$Paquete = Split-Path -Parent $PSScriptRoot
. (Join-Path $PSScriptRoot "comun.ps1")
$appcmd = Join-Path $env:windir "System32\inetsrv\appcmd.exe"
$cambiosGlobales = New-Object System.Collections.ArrayList

# V8: ACTUALIZAR HEREDA LA INSTALACION ANTERIOR. Sin esto, correr INSTALAR sin
# parametros sobre una instalacion en el puerto 50797 la mudaba al 80 (las
# tablets se quedaban sin sitio y la comprobacion decia que todo estaba bien).
# Lo que se escriba en la linea de comandos sigue ganando.
# V11.2 (16-dic-2026): SIN -Ruta SE ACTUALIZA LA INSTALACION QUE YA EXISTE, este donde este.
# En el servidor de UNITAM vive en C:\MVP-Pedidos\UNITAM-PVNT, no en la carpeta por omision:
# olvidar -Ruta habria creado una segunda instalacion en C:\UNITAM-PVNT. La carpeta real
# sale de la tarea programada.
if (-not $PSBoundParameters.ContainsKey("Ruta")) {
  try {
    $tPrevia = Get-ScheduledTask -TaskName "UNITAM PV-NT web" -ErrorAction SilentlyContinue
    if ($tPrevia) {
      $mPrevia = [regex]::Match([string](@($tPrevia.Actions)[0].Arguments), '-File\s+"([^"]+)\\instalar\\servicio-node\.ps1"')
      if ($mPrevia.Success -and (Test-Path (Join-Path $mPrevia.Groups[1].Value "config\instalacion.json")) -and ($mPrevia.Groups[1].Value.TrimEnd("\") -ine $Ruta.TrimEnd("\"))) {
        $Ruta = $mPrevia.Groups[1].Value
        Write-Host "No se dio -Ruta: se actualiza la instalacion que ya existe en $Ruta" -ForegroundColor Cyan
      }
    }
  } catch {}
}
$jPrevia = Join-Path $Ruta "config\instalacion.json"
if (Test-Path $jPrevia) {
  try {
    $pv = Get-Content $jPrevia -Raw | ConvertFrom-Json
    foreach ($n in "NombreSitio", "NombrePool", "Puerto", "PuertoHttps", "NombreHost", "PuertoWeb", "PuertoBridge") {
      $v = $pv.$n
      if (-not $PSBoundParameters.ContainsKey($n) -and $null -ne $v -and "$v" -ne "") { Set-Variable -Name $n -Value $v }
    }
    if (-not $PSBoundParameters.ContainsKey("SinBridge") -and $pv.BridgeLocal -eq $false) {
      $SinBridge = $true
      if (-not $UrlBridge) { $UrlBridge = [string]$pv.UrlBridge }
    }
    Write-Host "Instalacion anterior encontrada: se conservan sitio '$NombreSitio', puerto $Puerto, web $PuertoWeb, bridge $PuertoBridge (lo que pases por parametro gana)." -ForegroundColor Cyan
  } catch { Write-Host "   !!  No se pudo leer $jPrevia ($($_.Exception.Message)); se usan los parametros dados." -ForegroundColor Yellow }
}

function Paso($t) { Write-Host ""; Write-Host "== $t" -ForegroundColor Cyan }
function Ok($t) { Write-Host "   OK  $t" -ForegroundColor Green }
function Aviso($t) { Write-Host "   !!  $t" -ForegroundColor Yellow }

# V11.2 (16-dic-2026): SI ALGO TRUENA, EL SITIO NO SE QUEDA CAIDO. La V11 y la V11.1 se
# detenian a media instalacion con web y bridge ya apagados y las tareas sin arrancar: el
# servidor quedaba fuera hasta que alguien lo notaba. Ahora, pase lo que pase, antes de
# salir se vuelven a encender y arrancar las dos tareas con los archivos que haya.
trap {
  Write-Host ""
  Write-Host "INSTALAR SE DETUVO: $($_.Exception.Message)" -ForegroundColor Red
  if ($_.InvocationInfo -and $_.InvocationInfo.ScriptLineNumber) { Write-Host "  (instalar-todo.ps1, linea $($_.InvocationInfo.ScriptLineNumber))" -ForegroundColor Red }
  foreach ($t in "web", "bridge") {
    try {
      Enable-ScheduledTask -TaskName "UNITAM PV-NT $t" -ErrorAction SilentlyContinue | Out-Null
      Start-ScheduledTask -TaskName "UNITAM PV-NT $t" -ErrorAction SilentlyContinue
    } catch {}
  }
  Write-Host "Se volvieron a arrancar las tareas 'UNITAM PV-NT web' y 'UNITAM PV-NT bridge' para no dejar el sitio caido." -ForegroundColor Yellow
  Write-Host "Manda una captura de ESTE mensaje; el sitio deberia volver en ~1 minuto." -ForegroundColor Yellow
  break
}

# ── 0. Revisiones antes de tocar nada ───────────────────────────────────────
$yo = [Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()
if (-not $yo.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
  throw "Hay que correr este script como Administrador."
}
if ($SinBridge -and -not $UrlBridge) { throw "Con -SinBridge hay que decir -UrlBridge (p. ej. http://10.0.0.5:8787)." }
if ($PuertoWeb -eq $PuertoBridge) { throw "-PuertoWeb y -PuertoBridge no pueden ser iguales." }
$RutaNode = Join-Path $Ruta "node\node.exe"
foreach ($par in @(@($PuertoWeb, "-PuertoWeb"), @($PuertoBridge, "-PuertoBridge"))) {
  if ($par[1] -eq "-PuertoBridge" -and $SinBridge) { continue }
  $p = Proceso-EnPuerto $par[0]
  if ($p -and -not ($p.Ruta -and (Ruta-Larga $p.Ruta) -ieq (Ruta-Larga $RutaNode))) {
    throw "El puerto $($par[0]) ya lo usa $($p.Nombre) (pid $($p.Id)). Elige otro con $($par[1])."
  }
}
Ok "Puertos internos libres: web $PuertoWeb$(if (-not $SinBridge) { ", bridge $PuertoBridge" })"
# El valor de una variable de un .env (la ultima que aparezca), sin comillas.
function ValorEnv($archivo, $nombre) {
  $m = Select-String -Path $archivo -Pattern ("^\s*{0}\s*=(.*)$" -f $nombre) -ErrorAction SilentlyContinue | Select-Object -Last 1
  if ($m) { return $m.Matches[0].Groups[1].Value.Trim().Trim('"').Trim("'").Trim() } else { return "" }
}
# V11 (15-dic-2026): los altos de seguridad van AQUI, antes de detener o copiar nada.
# Antes el de 'sa' y el de -ExigirHttps tronaban con la aplicacion ya detenida y los
# archivos nuevos ya copiados: el alto no impedia nada y dejaba el sitio caido hasta
# que la tarea de cada 5 min lo levantaba, todavia como 'sa'.
if ($ExigirHttps -and -not $Thumbprint) {
  throw "Se pidio -ExigirHttps y no se dio -Thumbprint: la instalacion se detiene. Instala el certificado en Equipo local > Personal y pasa su huella con -Thumbprint. No se toco nada."
}
if (-not $SinBridge -and -not $PermitirSa) {
  # El usuario del SQL con que QUEDARIA el bridge: el del paquete si lo trae completo
  # (usuario y contrasena, V9.2); si no, el que ya tiene el servidor.
  $envServidor = Join-Path $Ruta "config\bridge.env"
  $envPaquete = if ($Paquete) { Join-Path $Paquete "config\bridge.env" } else { "" }
  $usuarioFinal = if (Test-Path $envServidor) { ValorEnv $envServidor "UNITAM_SQL_USER" } else { "" }
  $escrituraFinal = if (Test-Path $envServidor) { ValorEnv $envServidor "UNITAM_SQL_USER_ESCRITURA" } else { "" }
  if ($envPaquete -and (Test-Path $envPaquete)) {
    $uPaquete = ValorEnv $envPaquete "UNITAM_SQL_USER"
    if ($uPaquete -and ((ValorEnv $envPaquete "UNITAM_SQL_PASSWORD") -or -not (Test-Path $envServidor))) { $usuarioFinal = $uPaquete }
    if (-not (Test-Path $envServidor)) { $escrituraFinal = ValorEnv $envPaquete "UNITAM_SQL_USER_ESCRITURA" }
  }
  if ($usuarioFinal -ieq "sa" -or $escrituraFinal -ieq "sa") {
    throw "bridge.env: el bridge entraria al SQL como 'sa' (administrador de TODO el servidor). La instalacion se detiene y NO se toco nada. Crea el usuario propio de la plataforma (instalar\usuarios-sql-sugeridos.sql), ponlo en config\bridge.env y vuelve a correr INSTALAR. Si de verdad no hay otra opcion hoy: INSTALAR con -PermitirSa (queda anotado como riesgo)."
  }
}
# V8: lo que puede fallar del sitio se revisa AQUI, antes de detener nada. Antes
# un choque de puerto o un certificado que no existe tronaba en el paso 5, con
# la aplicacion ya detenida y los archivos a medio cambiar.
if ($Thumbprint) {
  $certPrevio = Get-ChildItem Cert:\LocalMachine\My | Where-Object { $_.Thumbprint -eq $Thumbprint.Replace(" ", "").ToUpper() }
  if (-not $certPrevio) { throw "No hay certificado con huella $Thumbprint en Equipo local > Personal. No se toco nada." }
}
if (Test-Path $appcmd) {
  try { Import-Module WebAdministration -ErrorAction Stop }
  catch { throw "No se pudo cargar el modulo de IIS para PowerShell (WebAdministration): $($_.Exception.Message). No se toco nada." }
  $choquePrevio = Get-Website | Where-Object { $_.Name -ne $NombreSitio } | Where-Object {
    $_.Bindings.Collection | Where-Object {
      ($_.protocol -eq "http" -and $_.bindingInformation -eq "*:${Puerto}:$NombreHost") -or
      ($Thumbprint -and $_.protocol -eq "https" -and $_.bindingInformation -eq "*:${PuertoHttps}:$NombreHost")
    }
  }
  foreach ($s in $choquePrevio) {
    if (-not ($s.Name -eq "Default Web Site" -and $DetenerSitioPredeterminado)) {
      throw "El sitio '$($s.Name)' ya usa ese enlace (puerto $Puerto / $PuertoHttps, host '$NombreHost'). Usa otro -Puerto o un -NombreHost. No se toco nada."
    }
  }
  Ok "El enlace del sitio (puerto $Puerto) no choca con otro sitio de IIS"
}

# ── 1. IIS ──────────────────────────────────────────────────────────────────
Paso "1. IIS"
if (Test-Path $appcmd) {
  Ok "IIS ya estaba instalado; no se cambia ninguna de sus caracteristicas"
} else {
  if (Get-Command Install-WindowsFeature -ErrorAction SilentlyContinue) {
    Install-WindowsFeature Web-Server, Web-Common-Http, Web-Http-Logging, Web-Request-Monitor, Web-Filtering, Web-Mgmt-Console, Web-Scripting-Tools | Out-Null
  } else {
    Enable-WindowsOptionalFeature -Online -NoRestart -All -FeatureName "IIS-WebServerRole", "IIS-WebServer", `
      "IIS-CommonHttpFeatures", "IIS-HttpErrors", "IIS-StaticContent", "IIS-DefaultDocument", "IIS-HttpLogging", `
      "IIS-RequestMonitor", "IIS-RequestFiltering", "IIS-ManagementConsole", "IIS-ManagementScriptingTools" | Out-Null
  }
  if (-not (Test-Path $appcmd)) { throw "IIS no quedo instalado (no existe $appcmd)." }
  [void]$cambiosGlobales.Add("Se activo IIS (no existia)")
  Ok "IIS activado"
}

# ── 2. URL Rewrite y ARR (Node NO se instala: va privado en $Ruta\node) ─────
Paso "2. URL Rewrite y ARR"
function InstalarMsi($patron, $nombre) {
  $msi = Get-ChildItem (Join-Path $Paquete "instaladores") -Filter $patron | Select-Object -First 1
  if (-not $msi) { throw "Falta el instalador $patron en la carpeta instaladores." }
  $bitacora = Join-Path $env:TEMP ("unitam-" + $msi.BaseName + ".log")
  $p = Start-Process msiexec.exe -ArgumentList "/i `"$($msi.FullName)`" /qn /norestart /l*v `"$bitacora`"" -Wait -PassThru
  if ($p.ExitCode -ne 0 -and $p.ExitCode -ne 3010) { throw "$nombre no se instalo (codigo $($p.ExitCode)). Bitacora: $bitacora" }
  [void]$cambiosGlobales.Add("Se instalo $nombre (modulo de IIS para todo el servidor; inactivo en sitios sin reglas)")
  Ok "$nombre instalado"
}
function ModuloGlobal($n) { return [bool]((& $appcmd list config -section:system.webServer/globalModules) -match "name=`"$n`"") }
if (ModuloGlobal "RewriteModule") { Ok "URL Rewrite ya estaba instalado" } else { InstalarMsi "rewrite_amd64*.msi" "URL Rewrite 2.1" }
if (ModuloGlobal "ApplicationRequestRouting") { Ok "ARR ya estaba instalado" } else { InstalarMsi "requestRouter_amd64*.msi" "Application Request Routing 3.0" }

# ── 3. Archivos ─────────────────────────────────────────────────────────────
Paso "3. Archivos en $Ruta"
New-Item -ItemType Directory -Force $Ruta | Out-Null
$mismaCarpeta = (Resolve-Path $Paquete).Path.TrimEnd("\") -ieq (Resolve-Path $Ruta).Path.TrimEnd("\")
if (-not $mismaCarpeta) {
  # Detener SOLO nuestros procesos para poder reemplazar archivos.
  # V8: las tareas se PAUSAN mientras se copia (antes solo se detenian y la
  # repeticion de cada 5 min podia relanzar el node viejo a media copia y trabar
  # node.exe). Pase lo que pase en la copia, se vuelven a habilitar.
  foreach ($t in "web", "bridge") {
    Disable-ScheduledTask -TaskName "UNITAM PV-NT $t" -ErrorAction SilentlyContinue | Out-Null
    Stop-ScheduledTask -TaskName "UNITAM PV-NT $t" -ErrorAction SilentlyContinue
  }
  try {
    $previa = Leer-Instalacion $Ruta
    foreach ($pp in @($previa.PuertoWeb, $previa.PuertoBridge, $PuertoWeb, $PuertoBridge) | Select-Object -Unique) {
      $msg = Detener-NuestroEnPuerto $pp $Ruta
      if ($msg -like "detenido*") { Ok $msg }
    }
    # Cualquier otro node.exe de ESTA instalacion (arrancando, o sin escuchar todavia).
    if (Test-Path $RutaNode) {
      $nuestroNode = Ruta-Larga $RutaNode
      Get-CimInstance Win32_Process -Filter "Name='node.exe'" -ErrorAction SilentlyContinue |
        Where-Object { $_.ExecutablePath -and ((Ruta-Larga $_.ExecutablePath) -ieq $nuestroNode) } |
        ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
    }
    Start-Sleep -Seconds 2
    foreach ($d in "sitio", "bridge", "node", "instalar", "instaladores") {
      # /R:5 /W:3: un archivo trabado se reintenta 15 s y luego FALLA con mensaje
      # (por omision robocopy reintenta un millon de veces, sin decir nada).
      $extra = @("/MIR", "/R:5", "/W:3", "/NFL", "/NDL", "/NJH", "/NJS", "/NP")
      # sitio: no se borran los datos que la aplicacion guarda ahi ni el web.config vigente.
      if ($d -eq "sitio") { $extra += @("/XD", ".datos-servidor", "/XF", "web.config") }
      robocopy (Join-Path $Paquete $d) (Join-Path $Ruta $d) @extra | Out-Null
      if ($LASTEXITCODE -ge 8) { throw "robocopy fallo copiando $d (codigo $LASTEXITCODE): algun archivo esta en uso. Cierra lo que tenga abierta la carpeta $Ruta y corre INSTALAR otra vez." }
    }
  } finally {
    foreach ($t in "web", "bridge") { Enable-ScheduledTask -TaskName "UNITAM PV-NT $t" -ErrorAction SilentlyContinue | Out-Null }
  }
  New-Item -ItemType Directory -Force (Join-Path $Ruta "config") | Out-Null
  Copy-Item (Join-Path $Paquete "config\*.ejemplo") (Join-Path $Ruta "config") -Force
  # Archivos .env ya llenos que vengan en el paquete: solo si en el servidor no existen.
  foreach ($e in "servidor.env", "bridge.env") {
    $origen = Join-Path $Paquete "config\$e"
    if ((Test-Path $origen) -and -not (Test-Path (Join-Path $Ruta "config\$e"))) { Copy-Item $origen (Join-Path $Ruta "config\$e") }
  }
  Copy-Item (Join-Path $Paquete "LEEME-INSTALACION.md") $Ruta -Force -ErrorAction SilentlyContinue
  Copy-Item (Join-Path $Paquete "VERSION.txt") $Ruta -Force -ErrorAction SilentlyContinue
  foreach ($c in "COMPROBAR.cmd", "DIAGNOSTICO.cmd", "REPARAR.cmd") { Copy-Item (Join-Path $Paquete $c) $Ruta -Force -ErrorAction SilentlyContinue }
}
foreach ($par in @(@("servidor.env.ejemplo", "servidor.env"), @("bridge.env.ejemplo", "bridge.env"))) {
  $destino = Join-Path $Ruta ("config\" + $par[1])
  if (-not (Test-Path $destino)) {
    Copy-Item (Join-Path $Ruta ("config\" + $par[0])) $destino
    Aviso "Se creo config\$($par[1]) desde el ejemplo: LLENALO (ver LEEME)."
  } else { Ok "config\$($par[1]) ya existe; solo se ajusta su puerto" }
}
Fijar-VariableEnv (Join-Path $Ruta "config\servidor.env") "PORT" "$PuertoWeb"
Fijar-VariableEnv (Join-Path $Ruta "config\servidor.env") "HOST" "127.0.0.1"
# V11 (15-dic-2026): el SITIO le pregunta al bridge si la sesion sigue viva. Sin esta
# direccion el servidor web no tenia camino al bridge y sus funciones daban por buena
# cualquier firma con buena forma (el ERP no: /erp/* lo valida el bridge).
$urlBridgeInterna = if ($SinBridge) { $UrlBridge.TrimEnd("/") } else { "http://127.0.0.1:$PuertoBridge" }
Fijar-VariableEnv (Join-Path $Ruta "config\servidor.env") "ERP_BRIDGE_URL_INTERNA" $urlBridgeInterna
# V11 (15-dic-2026): la llave con que ESTE servidor recoge del sitio publico lo que el
# celular subio por el QR. La trae el paquete (config\servidor.env) y debe ser la misma
# del sitio publico; como el usuario del SQL (V9.2), la del paquete manda.
$senvPaquete = if ($Paquete) { Join-Path $Paquete "config\servidor.env" } else { "" }
$senv = Join-Path $Ruta "config\servidor.env"
if ($senvPaquete -and (Test-Path $senvPaquete) -and ((Resolve-Path $senvPaquete).Path -ne (Resolve-Path $senv).Path)) {
  $llaveRelevo = ValorEnv $senvPaquete "RELEVO_LLAVE_SERVIDOR"
  if ($llaveRelevo -and $llaveRelevo -ne (ValorEnv $senv "RELEVO_LLAVE_SERVIDOR")) {
    Fijar-VariableEnv $senv "RELEVO_LLAVE_SERVIDOR" $llaveRelevo
    Ok "servidor.env: llave del QR actualizada (la trae el paquete)"
  }
}
if (-not (ValorEnv $senv "RELEVO_LLAVE_SERVIDOR")) {
  Aviso "servidor.env: RELEVO_LLAVE_SERVIDOR esta VACIA -> el QR del celular NO va a funcionar (el sitio publico no reconoce a este servidor). Pide el paquete con su config\servidor.env."
}
Fijar-VariableEnv (Join-Path $Ruta "config\bridge.env") "ERP_BRIDGE_PUERTO" "$PuertoBridge"
Fijar-VariableEnv (Join-Path $Ruta "config\bridge.env") "ERP_BRIDGE_HOST" "127.0.0.1"
# V7: lo que en IIS SIEMPRE debe valer asi (cada valor distinto ya tumbo algo en V4-V6).
$benv = Join-Path $Ruta "config\bridge.env"
Fijar-VariableEnv $benv "ERP_PUENTE_REMOTO" "0"            # el tunel Cloudflare no se usa en IIS
# V11 (auditoria 14-dic-2026): /erp/* YA NO queda abierto. El sitio de este paquete
# manda la sesion de quien entro (cabecera X-Unitam-Sesion) y el bridge la exige.
# Solo se deja abierto (legado) si se pide con -LegadoSinSesion, o si el sitio que
# trae el paquete todavia no manda la cabecera (para no dejar a las tablets en 401).
$sitioMandaSesion = $false
try {
  # V11.2: primero en public\assets (ahi esta y son pocos archivos); antes se leia todo el
  # sitio, miles de archivos, y era uno de los pasos lentos de INSTALAR.
  foreach ($donde in "sitio\public\assets", "sitio\server") {
    $carpetaSitio = Join-Path $Ruta $donde
    if ($sitioMandaSesion -or -not (Test-Path $carpetaSitio)) { continue }
    $sitioMandaSesion = [bool](Get-ChildItem $carpetaSitio -Recurse -Include *.js, *.mjs -File -ErrorAction SilentlyContinue |
      Select-String -Pattern "x-unitam-sesion" -SimpleMatch -List -ErrorAction SilentlyContinue | Select-Object -First 1)
  }
} catch { $sitioMandaSesion = $false }
if ($LegadoSinSesion) {
  Fijar-VariableEnv $benv "ERP_BRIDGE_LEGADO_SIN_LLAVE" "1"
  Aviso "SEGURIDAD: -LegadoSinSesion -> /erp/* contesta SIN sesion a quien alcance este servidor (clientes, pedidos, precios). Quitalo en cuanto el sitio nuevo este en uso."
} elseif (-not $sitioMandaSesion) {
  Fijar-VariableEnv $benv "ERP_BRIDGE_LEGADO_SIN_LLAVE" "1"
  Aviso "SEGURIDAD: el sitio de este paquete NO manda la sesion al bridge (es anterior a la V11): /erp/* se deja SIN sesion para no dejar las tablets en 401. Instala un paquete V11 completo para cerrarlo."
} else {
  Fijar-VariableEnv $benv "ERP_BRIDGE_LEGADO_SIN_LLAVE" "0"
  Ok "bridge.env: /erp/* exige la sesion de quien entro (ERP_BRIDGE_LEGADO_SIN_LLAVE=0)"
}
# V9.2: si el paquete trae config\bridge.env lleno, su usuario y contrasena del SQL
# mandan sobre los del servidor (lo demas del archivo del servidor se conserva).
# Hasta la V9.1 el archivo del servidor nunca se tocaba y se quedo con el usuario
# de la primera instalacion.
$benvPaquete = if ($Paquete) { Join-Path $Paquete "config\bridge.env" } else { "" }
if ($benvPaquete -and (Test-Path $benvPaquete) -and ((Resolve-Path $benvPaquete).Path -ne (Resolve-Path $benv).Path)) {
  $usuarioNuevo = ValorEnv $benvPaquete "UNITAM_SQL_USER"
  $claveNueva = ValorEnv $benvPaquete "UNITAM_SQL_PASSWORD"
  $usuarioViejo = ValorEnv $benv "UNITAM_SQL_USER"
  if ($usuarioNuevo -and $claveNueva -and ($usuarioNuevo -ne $usuarioViejo -or $claveNueva -ne (ValorEnv $benv "UNITAM_SQL_PASSWORD"))) {
    Fijar-VariableEnv $benv "UNITAM_SQL_USER" $usuarioNuevo
    Fijar-VariableEnv $benv "UNITAM_SQL_PASSWORD" $claveNueva
    Ok "bridge.env: usuario del SQL actualizado de '$usuarioViejo' a '$usuarioNuevo' (lo trae el paquete)"
  } elseif ($usuarioNuevo) { Ok "bridge.env: el usuario del SQL ya es '$usuarioViejo'" }
}
# V11: con 'sa' NO se instala. Un fallo de la plataforma con 'sa' es un fallo con TODO el
# SQL Server (todas las bases, xp_cmdshell). Usuario propio: instalar\usuarios-sql-sugeridos.sql
if ((ValorEnv $benv "UNITAM_SQL_USER") -ieq "sa" -or (ValorEnv $benv "UNITAM_SQL_USER_ESCRITURA") -ieq "sa") {
  if (-not $PermitirSa) {
    throw "bridge.env: el bridge entraria al SQL como 'sa' (administrador de TODO el servidor). La instalacion se detiene. Crea el usuario propio de la plataforma (instalar\usuarios-sql-sugeridos.sql), ponlo en config\bridge.env y vuelve a correr INSTALAR. Si de verdad no hay otra opcion hoy: INSTALAR con -PermitirSa (queda anotado como riesgo)."
  }
  Aviso "SEGURIDAD: el bridge entra al SQL como 'sa' porque se pidio con -PermitirSa. Cambialo por el usuario propio (instalar\usuarios-sql-sugeridos.sql) cuanto antes."
}
if ((ValorEnv $benv "UNITAM_SQL_ENCRYPT") -notin @("1", "true", "si", "yes")) { Aviso "bridge.env: la conexion al SQL viaja SIN cifrar (UNITAM_SQL_ENCRYPT). Si el SQL Server ya habla TLS 1.2, ponla en true (ver LEEME, Seguridad)." }
if ((ValorEnv $benv "ERP_BRIDGE_SIMULADO") -notin @("", "0")) { Aviso "bridge.env: ERP_BRIDGE_SIMULADO esta prendido -> el bridge da DATOS DE EJEMPLO, no los del ERP." }
if ((ValorEnv $benv "ERP_LOGOTIPOS_SIMULAR") -notin @("", "0")) { Aviso "bridge.env: ERP_LOGOTIPOS_SIMULAR no es 0 -> los logotipos NO se dan de alta de verdad." }
if ((ValorEnv $benv "ERP_ALTA_CLIENTE_REAL") -ne "1") { Aviso "bridge.env: ERP_ALTA_CLIENTE_REAL no es 1 -> los clientes nuevos no se dan de alta en el ERP." }
if (ValorEnv $benv "BUZON_PV_LLAVE") { Aviso "bridge.env: BUZON_PV_LLAVE tiene valor -> este bridge recoge el buzon de Vercel. Solo UN bridge puede tenerla (si no, pedidos dobles)." }
foreach ($v in "UNITAM_SQL_SERVER", "UNITAM_SQL_USER", "UNITAM_SQL_PASSWORD") {
  if (-not (ValorEnv $benv $v) -and -not $SinBridge) { Aviso "bridge.env: $v esta VACIO -> el bridge no llega al ERP. Llenalo y corre comprobar.ps1 -Reiniciar bridge." }
}
New-Item -ItemType Directory -Force (Join-Path $Ruta "logs") | Out-Null

# La configuracion de esta instalacion (la leen comprobar, desinstalar y el supervisor).
$inst = [pscustomobject][ordered]@{
  Ruta = $Ruta; NombreSitio = $NombreSitio; NombrePool = $NombrePool; Puerto = $Puerto; PuertoHttps = $PuertoHttps
  NombreHost = $NombreHost; PuertoWeb = $PuertoWeb; PuertoBridge = $PuertoBridge; BridgeLocal = (-not $SinBridge)
  UrlBridge = $(if ($SinBridge) { $UrlBridge.TrimEnd("/") } else { "http://127.0.0.1:$PuertoBridge" })
  Https = [bool]$Thumbprint
}
Guardar-Instalacion $inst

# web.config de ESTE sitio, con los puertos elegidos.
$plantilla = Get-Content (Join-Path $Ruta "instalar\web.config.plantilla") -Raw
$plantilla = $plantilla.Replace("{{PUERTO_WEB}}", "$PuertoWeb").Replace("{{DESTINO_BRIDGE}}", $inst.UrlBridge)
[IO.File]::WriteAllText((Join-Path $Ruta "sitio\web.config"), $plantilla, (New-Object Text.UTF8Encoding($false)))

# Credenciales: solo SYSTEM y Administradores (por SID: sirve en Windows en espanol).
# V11.2 (16-dic-2026): los permisos NUNCA detienen la instalacion. En la V11 y la V11.1 un
# solo archivo que icacls no pudo tocar (bitacora-api.jsonl, "Access is denied") tumbaba
# INSTALAR a la mitad, con la aplicacion ya detenida: con $ErrorActionPreference = "Stop",
# PowerShell 5.1 convierte en error fatal cualquier linea que un programa escribe en su
# salida de error. Ahora se corre aparte, se anota lo que no se pudo y se sigue.
function Permisos([string[]]$argumentos, [string]$que) {
  $previo = $ErrorActionPreference
  $ErrorActionPreference = "Continue"
  $codigo = 0; $salida = @()
  try { $salida = @(& icacls.exe @argumentos 2>&1); $codigo = $LASTEXITCODE } catch { $codigo = 1; $salida = @($_.Exception.Message) }
  finally { $ErrorActionPreference = $previo }
  if ($codigo -ne 0) {
    $detalle = (@($salida | ForEach-Object { "$_" } | Where-Object { $_ -match "denied|denegado|error|no se" }) | Select-Object -First 2) -join " | "
    Aviso "Permisos de ${que}: icacls no pudo con algun archivo (codigo $codigo). $detalle  La instalacion SIGUE; no afecta el arranque."
  }
}
Permisos @((Join-Path $Ruta "config"), "/inheritance:r", "/grant:r", "*S-1-5-18:(OI)(CI)F", "*S-1-5-32-544:(OI)(CI)F") "config"
# V11: el secreto con que el bridge firma las sesiones (sesion.secreto), las sesiones
# cerradas y la bitacora de pedidos viven en %ProgramData%\unitam-bridge. Heredaban
# lectura para "Usuarios": cualquier cuenta del servidor podia leer el secreto y
# firmarse una sesion. Solo SYSTEM (el servicio) y Administradores.
$datosBridge = Join-Path $env:ProgramData "unitam-bridge"
New-Item -ItemType Directory -Force $datosBridge | Out-Null
# V11.3 (16-dic-2026): SIN /T. Con /T ese comando le quitaba la herencia a cada archivo y
# varios quedaban sin permiso para nadie, ni para SYSTEM: el bridge se moria al arrancar
# (EPERM al abrir pedidos-pv.jsonl) y el sitio decia "No hay conexion con el ERP". El
# reparador deja la carpeta solo para SYSTEM y Administradores y cada archivo HEREDANDO
# de ella, y arregla lo que la V11 / V11.1 / V11.2 hayan dejado danado.
try {
  $rep = & (Join-Path $Ruta "instalar\reparar-datos-del-bridge.ps1") -Carpeta $datosBridge -Callado
  if ($rep -and @($rep.SinAbrir).Count -gt 0) {
    Aviso ("Datos del bridge: {0} archivo(s) de $datosBridge siguen sin poderse abrir; el bridge puede no arrancar. Primero: {1}" -f @($rep.SinAbrir).Count, @($rep.SinAbrir)[0])
  } elseif ($rep) { Ok ("Datos del bridge: permisos reparados ({0} archivos, solo SYSTEM y Administradores)" -f $rep.Archivos) }
} catch { Aviso "Datos del bridge: no se pudieron revisar los permisos ($($_.Exception.Message)). La instalacion SIGUE." }
Permisos @((Join-Path $Ruta "sitio"), "/grant", "*S-1-5-32-568:(OI)(CI)RX") "sitio"
Ok "Archivos listos; web.config generado (web $PuertoWeb, /erp/ -> $($inst.UrlBridge))"

# ── 4. Proxy de ARR (unico ajuste global del servidor) ──────────────────────
Paso "4. Proxy de ARR"
$proxy = (& $appcmd list config -section:system.webServer/proxy) -join " "
$encendido = $proxy -match 'enabled="true"'
$timeout = if ($proxy -match 'timeout="([0-9:]+)"') { [TimeSpan]::Parse($Matches[1]) } else { [TimeSpan]::FromSeconds(30) }
if ($encendido) { Ok "El proxy de ARR ya estaba encendido; no se cambia" }
else {
  & $appcmd set config -section:system.webServer/proxy /enabled:"True" /commit:apphost | Out-Null
  [void]$cambiosGlobales.Add("Se encendio el proxy de ARR (estaba apagado)")
  Ok "Proxy de ARR encendido"
}
$minimo = [TimeSpan]::FromMinutes(3)
if ($timeout -ge $minimo) { Ok "Timeout del proxy: $timeout (alcanza)" }
elseif ($SinAjustarTimeoutArr) { Aviso "Timeout del proxy $timeout < 3 min: la ficha de un articulo (hasta 45 s) podria cortarse con 502." }
else {
  & $appcmd set config -section:system.webServer/proxy /timeout:"00:03:00" /commit:apphost | Out-Null
  [void]$cambiosGlobales.Add("Timeout del proxy de ARR: $timeout -> 00:03:00")
  Ok "Timeout del proxy: $timeout -> 00:03:00"
}

# ── 5. Grupo de aplicaciones y sitio ────────────────────────────────────────
Paso "5. Sitio '$NombreSitio'"
Import-Module WebAdministration
$choque = Get-Website | Where-Object { $_.Name -ne $NombreSitio } | Where-Object {
  $_.Bindings.Collection | Where-Object {
    ($_.protocol -eq "http" -and $_.bindingInformation -eq "*:${Puerto}:$NombreHost") -or
    ($Thumbprint -and $_.protocol -eq "https" -and $_.bindingInformation -eq "*:${PuertoHttps}:$NombreHost")
  }
}
foreach ($s in $choque) {
  if ($s.Name -eq "Default Web Site" -and $DetenerSitioPredeterminado) {
    Stop-Website -Name $s.Name; Set-ItemProperty "IIS:\Sites\$($s.Name)" -Name serverAutoStart -Value $false
    [void]$cambiosGlobales.Add("Se detuvo 'Default Web Site' (por -DetenerSitioPredeterminado)")
    Aviso "Se detuvo 'Default Web Site'."
  } else {
    throw "El sitio '$($s.Name)' ya usa ese enlace (puerto $Puerto / $PuertoHttps, host '$NombreHost'). Usa otro -Puerto o un -NombreHost."
  }
}
if (-not (Test-Path "IIS:\AppPools\$NombrePool")) { New-WebAppPool -Name $NombrePool | Out-Null }
Set-ItemProperty "IIS:\AppPools\$NombrePool" -Name managedRuntimeVersion -Value ""
Set-ItemProperty "IIS:\AppPools\$NombrePool" -Name startMode -Value "AlwaysRunning"
Set-ItemProperty "IIS:\AppPools\$NombrePool" -Name processModel.idleTimeout -Value ([TimeSpan]::Zero)
# V7: IIS reciclaba el grupo cada 29 h por omision (corte a media venta). Apagado;
# el reinicio controlado es la tarea diaria de las 4:00.
Set-ItemProperty "IIS:\AppPools\$NombrePool" -Name recycling.periodicRestart.time -Value ([TimeSpan]::Zero)
# Si el grupo truena 5 veces en 5 min IIS lo APAGA y deja 503 para siempre: aqui no.
Set-ItemProperty "IIS:\AppPools\$NombrePool" -Name failure.rapidFailProtection -Value $false
$fisica = Join-Path $Ruta "sitio"
if (Test-Path "IIS:\Sites\$NombreSitio") {
  Set-ItemProperty "IIS:\Sites\$NombreSitio" -Name physicalPath -Value $fisica
  Set-ItemProperty "IIS:\Sites\$NombreSitio" -Name applicationPool -Value $NombrePool
  # Enlace HTTP: el de esta instalacion. V9b (7-dic-2026): SOLO se toca si cambio.
  # Antes se quitaba y se volvia a poner en cada actualizacion; por un instante el
  # sitio quedaba sin enlace y, si IIS aun no terminaba de aplicarlo, el arranque de
  # abajo tronaba con 0x800710D8 y cortaba la instalacion antes del paso 6.
  $enlaceQuerido = "*:${Puerto}:$NombreHost"
  $enlacesHttp = @(Get-WebBinding -Name $NombreSitio -Protocol http)
  if (-not ($enlacesHttp.Count -eq 1 -and $enlacesHttp[0].bindingInformation -eq $enlaceQuerido)) {
    $enlacesHttp | ForEach-Object { $_ | Remove-WebBinding }
    New-WebBinding -Name $NombreSitio -Protocol http -Port $Puerto -HostHeader $NombreHost
  }
} else {
  New-Website -Name $NombreSitio -PhysicalPath $fisica -ApplicationPool $NombrePool -Port $Puerto -HostHeader $NombreHost | Out-Null
}
if ($Thumbprint) {
  $cert = Get-ChildItem Cert:\LocalMachine\My | Where-Object { $_.Thumbprint -eq $Thumbprint.Replace(" ", "").ToUpper() }
  if (-not $cert) { throw "No hay certificado con huella $Thumbprint en Equipo local > Personal." }
  $ssl = if ($NombreHost) { 1 } else { 0 }   # 1 = SNI: no estorba a otros sitios https del mismo puerto
  if (-not (Get-WebBinding -Name $NombreSitio -Protocol https -Port $PuertoHttps -HostHeader $NombreHost)) {
    New-WebBinding -Name $NombreSitio -Protocol https -Port $PuertoHttps -HostHeader $NombreHost -SslFlags $ssl
  }
  (Get-WebBinding -Name $NombreSitio -Protocol https -Port $PuertoHttps -HostHeader $NombreHost).AddSslCertificate($cert.Thumbprint, "my")
  Ok "HTTPS en el $PuertoHttps con $($cert.Subject)"
} else {
  if ($ExigirHttps) { throw "Se pidio -ExigirHttps y no se dio -Thumbprint: la instalacion se detiene. Instala el certificado en Equipo local > Personal y pasa su huella con -Thumbprint." }
  Write-Host ""
  Write-Host "  ############################################################################" -ForegroundColor Red
  Write-Host "  #  SIN HTTPS: usuario, contrasena del ERP y sesion viajan EN CLARO por la   #" -ForegroundColor Red
  Write-Host "  #  red. Cualquiera en la misma red puede leerlos y entrar como esa persona. #" -ForegroundColor Red
  Write-Host "  #  Ademas la huella de evidencia de la firma y copiar al portapapeles NO    #" -ForegroundColor Red
  Write-Host "  #  funcionan por http. Remedio: INSTALAR -Thumbprint <huella> (ver LEEME).  #" -ForegroundColor Red
  Write-Host "  #  Para que la instalacion NO siga sin certificado: -ExigirHttps.           #" -ForegroundColor Red
  Write-Host "  ############################################################################" -ForegroundColor Red
  Write-Host ""
  Aviso "Sin HTTPS: credenciales y sesion en claro por la red (ver LEEME, Seguridad)."
}
# V9b (7-dic-2026): arrancar el sitio NUNCA corta la instalacion. `Start-Website` lanza
# una excepcion COM (0x800710D8, "The object identifier does not represent a valid
# object") cuando IIS todavia esta aplicando un cambio del sitio; con
# $ErrorActionPreference = "Stop" eso detenia todo aunque dijera SilentlyContinue.
# Se reintenta hasta 30 s, se cae a appcmd y, si aun asi no arranca, se avisa y se sigue:
# la comprobacion del paso 8 dice si el sitio responde.
try { Start-WebAppPool -Name $NombrePool -ErrorAction Stop } catch { }
$sitioArriba = $false
for ($i = 0; $i -lt 10 -and -not $sitioArriba; $i++) {
  try {
    $estado = (Get-Website -Name $NombreSitio).State
    if ($estado -ne "Started") { Start-Website -Name $NombreSitio -ErrorAction Stop }
    $sitioArriba = ((Get-Website -Name $NombreSitio).State -eq "Started")
  } catch { $sitioArriba = $false }
  if (-not $sitioArriba) { Start-Sleep -Seconds 3 }
}
if (-not $sitioArriba) {
  try { & $appcmd start site "/site.name:$NombreSitio" | Out-Null } catch { }
  try { $sitioArriba = ((Get-Website -Name $NombreSitio).State -eq "Started") } catch { }
}
if ($sitioArriba) { Ok "Sitio '$NombreSitio' en el puerto $Puerto$(if ($NombreHost) { " con host $NombreHost" })" }
else { Aviso "IIS no confirmo el arranque del sitio '$NombreSitio'; se sigue con la instalacion. Si la comprobacion del paso 8 falla, en IIS: clic derecho al sitio > Iniciar." }

# ── 6. Servicios de Node ────────────────────────────────────────────────────
Paso "6. Servicios de Node"
$supervisor = Join-Path $Ruta "instalar\servicio-node.ps1"
$servicios = @("web") + $(if ($SinBridge) { @() } else { @("bridge") })
if ($SinBridge) { Unregister-ScheduledTask -TaskName "UNITAM PV-NT bridge" -Confirm:$false -ErrorAction SilentlyContinue }
foreach ($s in $servicios) {
  $tarea = "UNITAM PV-NT $s"
  $accion = New-ScheduledTaskAction -Execute "powershell.exe" `
    -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$supervisor`" -Servicio $s"
  $alArrancar = New-ScheduledTaskTrigger -AtStartup
  # V7: duracion EXPLICITA (10 anos). Sin ella, en algunos Windows la repeticion
  # dejaba de correr y el supervisor muerto ya no volvia hasta reiniciar el servidor.
  $cada5 = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 5) `
    -RepetitionDuration (New-TimeSpan -Days 3650)
  $quien = New-ScheduledTaskPrincipal -UserId "SYSTEM" -LogonType ServiceAccount -RunLevel Highest
  $ajustes = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
    -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -MultipleInstances IgnoreNew `
    -Priority 4   # V8: prioridad normal (por omision las tareas corren en 7 = por debajo de lo normal)
  Register-ScheduledTask -TaskName $tarea -Action $accion -Trigger @($alArrancar, $cada5) -Principal $quien `
    -Settings $ajustes -Description "Mantiene vivo el proceso '$s' de UNITAM PV-NT ($supervisor)" -Force | Out-Null
  Start-ScheduledTask -TaskName $tarea
  Ok "Tarea '$tarea' registrada y arrancada"
}
# V7: reinicio controlado diario a las 4:00 (sin ventas): conexiones al SQL nuevas
# cada dia, aunque la red haya parpadeado de noche.
$diaria = "UNITAM PV-NT reinicio diario"
$accion = New-ScheduledTaskAction -Execute "powershell.exe" `
  -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$(Join-Path $Ruta 'instalar\comprobar.ps1')`" -Reiniciar todo -Bitacora"
$a4 = New-ScheduledTaskTrigger -Daily -At "04:00"
$quien = New-ScheduledTaskPrincipal -UserId "SYSTEM" -LogonType ServiceAccount -RunLevel Highest
$ajustes = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable `
  -ExecutionTimeLimit (New-TimeSpan -Minutes 10) -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName $diaria -Action $accion -Trigger $a4 -Principal $quien -Settings $ajustes `
  -Description "Reinicio controlado diario de web y bridge de UNITAM PV-NT" -Force | Out-Null
Ok "Tarea '$diaria' registrada (4:00 todos los dias)"

# ── 7. Firewall ─────────────────────────────────────────────────────────────
Paso "7. Firewall"
if ($SinFirewall) { Ok "Sin cambios en el firewall (-SinFirewall)" }
else {
  $puertos = @($Puerto) + $(if ($Thumbprint) { @($PuertoHttps) } else { @() })
  foreach ($p in $puertos) {
    $regla = "UNITAM PV-NT TCP $p"
    if (-not (Get-NetFirewallRule -DisplayName $regla -ErrorAction SilentlyContinue)) {
      New-NetFirewallRule -DisplayName $regla -Direction Inbound -Protocol TCP -LocalPort $p -Action Allow | Out-Null
    }
    Ok "Entrada TCP $p permitida (regla '$regla')"
  }
  Ok "Los puertos internos $PuertoWeb y $PuertoBridge NO se abren: solo escuchan en 127.0.0.1"
}

# ── 8. Comprobar ────────────────────────────────────────────────────────────
Paso "8. Comprobacion"
# V8: se espera a que los dos procesos escuchen (hasta 90 s), no un tiempo fijo.
$hasta = (Get-Date).AddSeconds(90)
while ((Get-Date) -lt $hasta) {
  if ((Es-Nuestro $PuertoWeb $Ruta) -and ($SinBridge -or (Es-Nuestro $PuertoBridge $Ruta))) { break }
  Start-Sleep -Seconds 3
}
Start-Sleep -Seconds 6
& (Join-Path $Ruta "instalar\comprobar.ps1")
Write-Host ""
Write-Host "Cambios fuera de la carpeta $Ruta y del sitio '$NombreSitio':" -ForegroundColor Cyan
if ($cambiosGlobales.Count -eq 0) { Write-Host "   ninguno" } else { $cambiosGlobales | ForEach-Object { Write-Host "   - $_" } }
Write-Host ""
Write-Host "Si cambias config\servidor.env o config\bridge.env:  $Ruta\COMPROBAR.cmd -Reiniciar todo" -ForegroundColor Cyan
