# UNITAM PV-NT - comprobar (y reiniciar) la instalacion en IIS.
#
#   powershell -ExecutionPolicy Bypass -File comprobar.ps1                 # revisa todo
#   powershell -ExecutionPolicy Bypass -File comprobar.ps1 -Reiniciar web  # web | bridge | todo
#
# Los puertos, el sitio y el host salen de config\instalacion.json (lo escribe el
# instalador). Reiniciar SOLO detiene el node.exe de esta instalacion.

param([ValidateSet("", "web", "bridge", "todo")][string]$Reiniciar = "", [switch]$Bitacora)

$ErrorActionPreference = "Continue"
$Raiz = Split-Path -Parent $PSScriptRoot
. (Join-Path $PSScriptRoot "comun.ps1")
# V11.1 (16-dic-2026): COMPROBAR corrido desde la carpeta DESCOMPRIMIDA del paquete
# (sin config\instalacion.json) revisaba ESA carpeta con los puertos por omision y
# daba todo por caido aunque la instalacion real estuviera bien, o escondia cual era
# la falla real. Ahora busca la instalacion de verdad en la tarea programada y revisa esa.
if (-not (Test-Path (Join-Path $Raiz "config\instalacion.json"))) {
  $real = ""
  $t0 = Get-ScheduledTask -TaskName "UNITAM PV-NT web" -ErrorAction SilentlyContinue
  if ($t0) {
    $m0 = [regex]::Match([string](@($t0.Actions)[0].Arguments), '-File\s+"([^"]+)\\instalar\\servicio-node\.ps1"')
    if ($m0.Success) { $real = $m0.Groups[1].Value }
  }
  if ($real -and (Test-Path (Join-Path $real "config\instalacion.json")) -and ((Ruta-Larga $real).TrimEnd("\") -ine (Ruta-Larga $Raiz).TrimEnd("\"))) {
    Write-Host ""
    Write-Host "  OJO: esta carpeta ($Raiz) es el PAQUETE descomprimido; aqui no hay nada instalado." -ForegroundColor Yellow
    Write-Host "       La instalacion esta en $real : se revisa ESA." -ForegroundColor Yellow
    $vp = Join-Path $Raiz "VERSION.txt"; $vi = Join-Path $real "VERSION.txt"
    $lp = if (Test-Path $vp) { (Get-Content $vp -TotalCount 1) -join "" } else { "?" }
    $li = if (Test-Path $vi) { (Get-Content $vi -TotalCount 1) -join "" } else { "(sin VERSION.txt)" }
    if ($lp -ne $li) {
      Write-Host "       El paquete es '$lp' y lo instalado es '$li':" -ForegroundColor Yellow
      Write-Host "       este paquete TODAVIA NO SE HA INSTALADO. Corre INSTALAR.cmd (como administrador)." -ForegroundColor Yellow
    }
    Write-Host ""
    $Raiz = $real
  } elseif (-not $real) {
    Write-Host ""
    Write-Host "  OJO: en este servidor no hay ninguna instalacion de UNITAM PV-NT (no existe la tarea 'UNITAM PV-NT web')." -ForegroundColor Yellow
    Write-Host "       Primero corre INSTALAR.cmd (clic derecho > Ejecutar como administrador)." -ForegroundColor Yellow
    Write-Host ""
  }
}
$inst = Leer-Instalacion $Raiz
$appcmd = Join-Path $env:windir "System32\inetsrv\appcmd.exe"
$fallas = 0
# -Bitacora (la usa la tarea de las 4:00): todo lo que se ve queda en logs\comprobar.log
if ($Bitacora) {
  $lb = Join-Path $Raiz "logs\comprobar.log"
  if ((Test-Path $lb) -and (Get-Item $lb).Length -gt 2MB) { Move-Item -Force $lb ($lb -replace "\.log$", ".prev.log") }
  Start-Transcript -Path $lb -Append | Out-Null
}
function Ok($t) { Write-Host "  OK     $t" -ForegroundColor Green }
function Falla($t, $pista) { Write-Host "  FALLA  $t" -ForegroundColor Red; if ($pista) { Write-Host "         -> $pista" -ForegroundColor Yellow }; $script:fallas++ }
# V11.1: cuando un servicio no levanta, el POR QUE se imprime aqui mismo (antes solo se
# decia en que archivo buscarlo y hacia falta otra vuelta para saberlo).
function Colas([string]$servicio) {
  foreach ($a in "supervisor-$servicio.log", "$servicio.err.log", "$servicio.err.prev.log") {
    $f = Join-Path $Raiz "logs\$a"
    if ((Test-Path $f) -and (Get-Item $f).Length -gt 0) {
      Write-Host "         --- ultimas lineas de logs\$a" -ForegroundColor DarkYellow
      Get-Content $f -Tail 8 -ErrorAction SilentlyContinue | ForEach-Object { Write-Host ("         | " + $_) -ForegroundColor DarkYellow }
    }
  }
}
function Http($url) {
  try { return (Invoke-WebRequest -UseBasicParsing -TimeoutSec 30 -Uri $url) }
  catch {
    # V8: con un codigo de error tambien se lee el cuerpo (dice POR QUE fallo).
    $resp = $_.Exception.Response
    if (-not $resp) { return $null }
    $cuerpo = ""
    try { $cuerpo = (New-Object IO.StreamReader($resp.GetResponseStream())).ReadToEnd() } catch {}
    return [pscustomobject]@{ StatusCode = [int]$resp.StatusCode; Content = $cuerpo }
  }
}

$servicios = @(@{ n = "web"; p = [int]$inst.PuertoWeb }) + $(if ($inst.BridgeLocal) { @(@{ n = "bridge"; p = [int]$inst.PuertoBridge }) } else { @() })

if ($Reiniciar) {
  foreach ($s in $servicios | Where-Object { $Reiniciar -eq "todo" -or $_.n -eq $Reiniciar }) {
    Stop-ScheduledTask -TaskName "UNITAM PV-NT $($s.n)" -ErrorAction SilentlyContinue
    Write-Host ("  " + (Detener-NuestroEnPuerto $s.p $Raiz))
    Start-ScheduledTask -TaskName "UNITAM PV-NT $($s.n)"
    Write-Host "Reiniciado '$($s.n)'." -ForegroundColor Cyan
  }
  # Esperar a que levanten (hasta 60 s) en vez de un tiempo fijo.
  $hasta = (Get-Date).AddSeconds(60)
  while ((Get-Date) -lt $hasta) {
    $faltan = @($servicios | Where-Object { $Reiniciar -eq "todo" -or $_.n -eq $Reiniciar } | Where-Object { -not (Es-Nuestro $_.p $Raiz) })
    if ($faltan.Count -eq 0) { break }
    Start-Sleep -Seconds 3
  }
  Start-Sleep -Seconds 5
}

Write-Host ("UNITAM PV-NT - comprobacion ({0}; sitio '{1}', puerto {2}{3}; web {4}; bridge {5})" -f $Raiz, $inst.NombreSitio, $inst.Puerto, $(if ($inst.NombreHost) { ", host $($inst.NombreHost)" }), $inst.PuertoWeb, $inst.UrlBridge) -ForegroundColor Cyan

# Version del paquete instalado
$ver = Join-Path $Raiz "VERSION.txt"
if (Test-Path $ver) { Ok ("Version: " + ((Get-Content $ver -TotalCount 1) -join "")) } else { Write-Host "  ?      sin VERSION.txt (instalacion anterior a V7)" -ForegroundColor Yellow }

# Piezas
$node = Ruta-Node $Raiz
if (Test-Path $node) { Ok "Node privado $(& $node --version) ($node)" } else { Falla "No existe $node" "vuelve a correr INSTALAR" }
if (Test-Path $appcmd) {
  $mods = & $appcmd list config -section:system.webServer/globalModules
  if ($mods -match 'name="RewriteModule"') { Ok "URL Rewrite" } else { Falla "URL Rewrite no instalado" "instaladores\rewrite_amd64_en-US.msi" }
  if ($mods -match 'name="ApplicationRequestRouting"') { Ok "ARR" } else { Falla "ARR no instalado" "instaladores\requestRouter_amd64.msi" }
  $proxy = (& $appcmd list config -section:system.webServer/proxy) -join " "
  if ($proxy -match 'enabled="true"') { Ok "Proxy de ARR encendido" } else { Falla "Proxy de ARR apagado" "corre INSTALAR otra vez (paso 4)" }
  $sitio = & $appcmd list site "$($inst.NombreSitio)"
  if ($sitio -match "state:Started") { Ok "Sitio '$($inst.NombreSitio)' iniciado: $sitio" } else { Falla "Sitio '$($inst.NombreSitio)' no iniciado" "$sitio" }
} else { Falla "IIS no instalado" "corre INSTALAR" }

# Configuracion
foreach ($f in "servidor.env", "bridge.env") {
  if (Test-Path (Join-Path $Raiz "config\$f")) { Ok "config\$f existe" } else { Falla "falta config\$f" "copialo de config\$f.ejemplo y llenalo" }
}

$usuarioSql = ""
$lineaUsuario = Select-String -Path (Join-Path $Raiz "config\bridge.env") -Pattern "^\s*UNITAM_SQL_USER\s*=(.*)$" -ErrorAction SilentlyContinue | Select-Object -Last 1
if ($lineaUsuario) { $usuarioSql = $lineaUsuario.Matches[0].Groups[1].Value.Trim() }
if ($usuarioSql -eq "sa") { Falla "El bridge entra al SQL como 'sa'" "pon el usuario propio de la plataforma en config\bridge.env y corre COMPROBAR.cmd -Reiniciar bridge" }
elseif ($usuarioSql) { Ok "Usuario del SQL en bridge.env: $usuarioSql" }

# Tareas y procesos
foreach ($s in $servicios) {
  $t = Get-ScheduledTask -TaskName "UNITAM PV-NT $($s.n)" -ErrorAction SilentlyContinue
  if ($t) { Ok "Tarea 'UNITAM PV-NT $($s.n)': $($t.State)" } else { Falla "No existe la tarea 'UNITAM PV-NT $($s.n)'" "corre INSTALAR" }
  $p = Proceso-EnPuerto $s.p
  if (-not $p) { Falla "'$($s.n)' NO escucha en $($s.p)" "$Raiz\logs\$($s.n).err.log y supervisor-$($s.n).log"; Colas $s.n }
  elseif ($p.Ruta -and ((Ruta-Larga $p.Ruta) -ieq $node)) { Ok "'$($s.n)' escucha en $($s.p) (pid $($p.Id))" }
  else { Falla "El $($s.p) lo ocupa OTRA aplicacion: $($p.Nombre) (pid $($p.Id))" "reinstala con -Puerto$(if ($s.n -eq 'web') { 'Web' } else { 'Bridge' }) <otro puerto>" }
}

# Directo a Node
$r = Http "http://127.0.0.1:$($inst.PuertoWeb)/"
if ($r -and [int]$r.StatusCode -eq 200) { Ok "Aplicacion web contesta (127.0.0.1:$($inst.PuertoWeb))" } else { Falla "La aplicacion web no contesta en $($inst.PuertoWeb)" "logs\web.err.log" }
$conSql = $false
$r = Http "$($inst.UrlBridge)/erp/health"
if ($r -and [int]$r.StatusCode -eq 200) {
  $c = if ($r.Content) { $r.Content } else { "" }
  if ($c -match '"sql":true') { $conSql = $true; Ok "Bridge contesta y ve el SQL del ERP ($($inst.UrlBridge))" }
  else { Falla "Bridge contesta pero SIN SQL" "UNITAM_SQL_* en config\bridge.env y que este servidor llegue al 1433 de SERVERDB" }
} else { Falla "El bridge no contesta en $($inst.UrlBridge)" "logs\bridge.err.log" }
# V7: que el bridge pueda ESCRIBIR el pedido (sin escribir nada): conexion de
# escritura + permiso EXECUTE sobre Usp_InsPedidoPv. Era la falla de V4-V6.
$r = Http "$($inst.UrlBridge)/erp/salud-escritura"
$cod = if ($r) { [int]$r.StatusCode } else { 0 }
$det = ""
try { if ($r -and $r.Content) { $det = ($r.Content -replace "\s+", " ") } } catch {}
if ($cod -eq 200) { Ok "Bridge puede ESCRIBIR pedidos en el ERP (/erp/salud-escritura)" }
elseif ($cod -eq 404) { Falla "El bridge no tiene /erp/salud-escritura (es anterior a V7)" "copia bridge\dist\bridge.mjs de este paquete y corre COMPROBAR.cmd -Reiniciar bridge" }
elseif ($det -match '"puedeEjecutar":true' -and $det -match '"puedeAltaCliente":false') { Falla "Los pedidos SI pasan, pero NINGUN CLIENTE NUEVO se puede dar de alta: $det" "Sistemas: dar al usuario del bridge los permisos de faltaParaAlta (docs\erp\PERMISO-ALTA-DE-CLIENTES.sql)" }
else { Falla "El bridge NO puede escribir pedidos (codigo $cod) $det" "usuario SQL sin EXECUTE sobre Usp_InsPedidoPv, o conexion de escritura caida: COMPROBAR.cmd -Reiniciar bridge" }

# V8: el tope de consultas del bridge. Hasta V7 eran 240 por minuto y por equipo:
# una sola persona levantando un pedido los pasaba, el bridge contestaba 429 a
# TODO el resto del minuto y el estudio de bordado se quedaba sin puntos verdes.
# Aqui se piden 300 seguidas: ninguna debe volver 429.
$n429 = 0; $nMal = 0
for ($i = 0; $i -lt 300; $i++) {
  try {
    $q = [Net.HttpWebRequest]::Create("$($inst.UrlBridge)/erp/health"); $q.Timeout = 10000; $q.KeepAlive = $true
    $a = $q.GetResponse(); $a.Close()
  } catch {
    $codigo = 0; try { $codigo = [int]$_.Exception.InnerException.Response.StatusCode } catch {}
    if ($codigo -eq 429) { $n429++ } else { $nMal++ }
  }
}
if ($n429 -gt 0) { Falla "El bridge corta a las 240 consultas por minuto ($n429 de 300 con 429): es ANTERIOR a V8" "copia bridge\dist\bridge.mjs de este paquete y corre -Reiniciar bridge" }
elseif ($nMal -gt 30) { Falla "El bridge fallo $nMal de 300 consultas seguidas" "logs\bridge.err.log" }
else { Ok "Bridge aguanta 300 consultas seguidas sin cortar (tope V8)" }

# A traves de IIS (por 127.0.0.1 con el nombre del sitio, si tiene)
$c = Pedir-PorIIS $inst.Puerto $inst.NombreHost "/"
if ($c -eq 200) { Ok "IIS -> aplicacion (puerto $($inst.Puerto))" }
else { Falla "IIS no entrega la aplicacion (codigo $c)" "502 = Node apagado; 404 o 500.5x = falta URL Rewrite/ARR o el proxy" }
$c = Pedir-PorIIS $inst.Puerto $inst.NombreHost "/erp/ping"
if ($c -eq 200) { Ok "IIS -> bridge (/erp/ping)" }
else { Falla "IIS no llega al bridge por /erp/ (codigo $c)" "502 = bridge apagado o -UrlBridge equivocado" }

# V8: el paquete del navegador que IIS entrega debe ser el de ESTA carpeta (si
# no, sigue corriendo la aplicacion web de la version anterior).
try {
  $curlExe = Join-Path $env:windir "System32\curl.exe"
  $argsHtml = @("-s", "--compressed", "--max-time", "30")
  if ($inst.NombreHost) { $argsHtml += @("-H", "Host: $($inst.NombreHost)") }
  $argsHtml += "http://127.0.0.1:$($inst.Puerto)/"
  $html = if (Test-Path $curlExe) { (& $curlExe @argsHtml) -join "`n" } else { [string](Invoke-WebRequest -UseBasicParsing -TimeoutSec 30 -Uri "http://localhost:$($inst.Puerto)/").Content }
  $mm = [regex]::Match($html, '/assets/(index-[A-Za-z0-9_-]+\.js)')
  if (-not $mm.Success) { Write-Host "  ?      no se pudo leer que paquete entrega IIS" -ForegroundColor Yellow }
  elseif (Test-Path (Join-Path $Raiz ("sitio\public\assets\" + $mm.Groups[1].Value))) { Ok "IIS entrega el paquete de esta version ($($mm.Groups[1].Value))" }
  else { Falla "IIS entrega un paquete que NO es de esta carpeta ($($mm.Groups[1].Value))" "la aplicacion web anterior sigue corriendo: COMPROBAR.cmd -Reiniciar web" }
} catch { Write-Host "  ?      no se pudo leer que paquete entrega IIS" -ForegroundColor Yellow }

# V8: la ruta del puente remoto NO existe en este servidor (era la que dejaba a
# una tablet 12 horas sin ERP). El sitio V8 ya no la usa; aqui solo se confirma
# que /erp/ping contesta rapido por IIS, que es lo unico que el navegador necesita.
$sw = [Diagnostics.Stopwatch]::StartNew(); $c = Pedir-PorIIS $inst.Puerto $inst.NombreHost "/erp/ping"; $sw.Stop()
if ($c -eq 200 -and $sw.ElapsedMilliseconds -lt 2000) { Ok "IIS -> bridge contesta en $($sw.ElapsedMilliseconds) ms" }
elseif ($c -eq 200) { Write-Host "  !!     IIS -> bridge contesta LENTO ($($sw.ElapsedMilliseconds) ms): revisa la carga del servidor" -ForegroundColor Yellow }

# V9: EL QR DESDE CUALQUIER RED. El codigo QR lleva al sitio publico (el celular
# sube ahi con datos moviles o cualquier wifi) y ESTE servidor recoge la imagen
# de ese sitio. Para eso el servidor necesita SALIDA a internet por HTTPS (443)
# hacia esa direccion; no hace falta abrir nada HACIA el servidor.
$qrPublico = $null
if (Test-Path $ver) {
  $lin = Select-String -Path $ver -Pattern '^qr-publico=(https://\S+)' | Select-Object -First 1
  if ($lin) { $qrPublico = $lin.Matches[0].Groups[1].Value.TrimEnd('/') }
}
if (-not $qrPublico) { Falla "Esta version no trae la direccion publica del QR (VERSION.txt sin 'qr-publico=')" "el QR solo funcionaria dentro de la red de UNITAM: pedir la carpeta compilada con instalador-iis/compilar-sitio.mjs" }
else {
  try {
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
    $sw = [Diagnostics.Stopwatch]::StartNew()
    # V11: este servidor se presenta con su llave (RELEVO_LLAVE_SERVIDOR de servidor.env),
    # la misma del sitio publico. Con ella contesta 200; sin ella o con otra, 401.
    $llaveQr = ""
    $envWeb = Join-Path $Raiz "config\servidor.env"
    if (Test-Path $envWeb) {
      $ml = Select-String -Path $envWeb -Pattern '^\s*RELEVO_LLAVE_SERVIDOR\s*=(.*)$' | Select-Object -Last 1
      if ($ml) { $llaveQr = $ml.Matches[0].Groups[1].Value.Trim().Trim('"').Trim("'").Trim() }
    }
    $cabQr = @{}
    if ($llaveQr) { $cabQr["x-unitam-relevo"] = $llaveQr }
    $rq = Invoke-WebRequest -UseBasicParsing -TimeoutSec 15 -Headers $cabQr -Uri "$qrPublico/api/relevo-logo?sesion=comprobacion0000000000"
    $sw.Stop()
    if ($rq.StatusCode -eq 200) { Ok "QR desde cualquier red: este servidor alcanza $qrPublico y lo reconoce ($($sw.ElapsedMilliseconds) ms)" }
    else { Falla "El sitio publico del QR contesto $($rq.StatusCode)" "revisar $qrPublico/api/relevo-logo" }
  } catch {
    # V11: el sitio publico ya pide sesion en esa ruta (401/400/429). CUALQUIER respuesta
    # HTTP prueba lo que aqui se revisa: que este servidor tiene salida hacia alla.
    $codigoQr = 0; try { $codigoQr = [int]$_.Exception.Response.StatusCode } catch {}
    if ($codigoQr -eq 401 -and -not $llaveQr) { Falla "QR: config\servidor.env no trae RELEVO_LLAVE_SERVIDOR (el sitio publico contesto 401)" "el QR del celular no va a funcionar: instalar el paquete con su config\servidor.env y -Reiniciar web" }
    elseif ($codigoQr -eq 401) { Falla "QR: el sitio publico NO reconoce la llave de este servidor (401)" "RELEVO_LLAVE_SERVIDOR de config\servidor.env no es la del sitio publico: pedir el paquete actual y -Reiniciar web" }
    elseif ($codigoQr -ge 400 -and $codigoQr -lt 500) { Write-Host "  !!     QR: este servidor alcanza $qrPublico pero contesto ${codigoQr} (reintenta en un minuto)" -ForegroundColor Yellow }
    else { Falla "Este servidor NO alcanza $qrPublico : lo que suba el celular no llegaria a la tablet" "abrir la SALIDA HTTPS (puerto 443) de este servidor hacia $qrPublico (firewall o proxy). Detalle: $($_.Exception.Message)" }
  }
}

# V8: lo que pide el estudio de bordado para pintar los puntos verdes, por IIS.
# Solo con SQL: sin el, la falla ya se dijo arriba y estas tres no agregan nada.
if (-not $conSql) { Write-Host "  ?      sin SQL: no se prueban las posiciones del estudio de bordado" -ForegroundColor Yellow }
else { foreach ($ruta in "/erp/tipo-prenda/PLCSTPCJ6301C", "/erp/vistas?clase=PT_PLAYERA&idTipoPrenda=7&girado=0&bordado3d=0", "/erp/posiciones?vista=vista_frente_polo&clase=PT_PLAYERA&idTipoPrenda=7&tipoMediano=0&idTipoLogo=7&girado=2&bordado3d=2") {
  $c = Pedir-PorIIS $inst.Puerto $inst.NombreHost $ruta
  $corta = ($ruta -split "\?")[0]
  if ($c -eq 200) { Ok "IIS -> posiciones del estudio de bordado ($corta)" }
  # V11: con el bridge nuevo /erp/* pide la sesion de quien entro; esta comprobacion
  # no tiene una, asi que 401 es la respuesta CORRECTA (llego al bridge y esta cerrado).
  elseif ($c -eq 401) { Ok "IIS -> bridge exige sesion en $corta (401 sin sesion: correcto en V11)" }
  else { Falla "El estudio de bordado no recibe $corta por IIS (codigo $c)" "429 = bridge anterior a V8; 502 = bridge apagado; 503 = sin SQL" }
} }

$t = Get-ScheduledTask -TaskName "UNITAM PV-NT reinicio diario" -ErrorAction SilentlyContinue
if ($t) { Ok "Tarea 'UNITAM PV-NT reinicio diario' (4:00): $($t.State)" } else { Falla "No existe la tarea 'UNITAM PV-NT reinicio diario'" "corre INSTALAR (V7)" }

# El supervisor mismo late cada 15 s
foreach ($s in $servicios) {
  $lt = Join-Path $Raiz "logs\latido-$($s.n).txt"
  if (Test-Path $lt) {
    $edad = [int]((Get-Date) - (Get-Item $lt).LastWriteTime).TotalSeconds
    if ($edad -le 180) { Ok "Supervisor de '$($s.n)' late (hace $edad s)" }
    else { Falla "El supervisor de '$($s.n)' no late desde hace $edad s" "COMPROBAR.cmd -Reiniciar $($s.n) (reinicia tambien su tarea)" }
  }
}

# Ultimos reinicios automaticos (el supervisor anota POR QUE)
foreach ($s in $servicios) {
  $ls = Join-Path $Raiz "logs\supervisor-$($s.n).log"
  $ult = @(Select-String -Path $ls -Pattern "REINICIO|termino con codigo" -ErrorAction SilentlyContinue | Select-Object -Last 3)
  if ($ult.Count -gt 0) {
    Write-Host "  info   ultimos reinicios de '$($s.n)':" -ForegroundColor DarkGray
    $ult | ForEach-Object { Write-Host ("           " + $_.Line) -ForegroundColor DarkGray }
  }
}

Write-Host ""
if ($fallas -eq 0) { Write-Host "Todo en orden." -ForegroundColor Green } else { Write-Host "$fallas falla(s). Ver las pistas arriba y LEEME-INSTALACION.md (Problemas)." -ForegroundColor Red }
if ($Bitacora) { Stop-Transcript | Out-Null }
