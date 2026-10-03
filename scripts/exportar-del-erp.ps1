<#
  EXPORTAR DEL ERP · los cinco catálogos que la plataforma todavía declara pendientes.

  Corre en cualquier PC con Windows DENTRO de la red de UNITAM (la base vive en
  172.16.0.12, SERVERDB; desde fuera, por el VPN de UNITAM). No instala nada: usa el cliente de
  SQL Server que trae .NET en Windows PowerShell 5.1.

  Solo LEE. Cada consulta es un SELECT copiado de datos-reales/importar/README.md,
  con los alias que el importador espera. Deja los CSV en el buzón
  (datos-reales/importar/) y luego se corre:  npm run datos:importar

  Credenciales: las de quien lo corre. Con -Integrada usa la sesión de Windows; con
  UNITAM_SQL_USUARIO y UNITAM_SQL_CLAVE en el entorno del proceso no abre ventana; si
  no, las pide en una ventana. NUNCA se escriben en este archivo ni en el repo.

  Uso:
    powershell -ExecutionPolicy Bypass -File scripts\exportar-del-erp.ps1
    powershell -ExecutionPolicy Bypass -File scripts\exportar-del-erp.ps1 -Integrada
    powershell -ExecutionPolicy Bypass -File scripts\exportar-del-erp.ps1 -Solo hilos
#>
param(
  [string]$Servidor = "172.16.0.12",
  [string]$Base = "UNITAM",
  [switch]$Integrada,
  [ValidateSet("todo", "hilos", "telas", "regiones", "posiciones", "tallas")]
  [string]$Solo = "todo"
)

$ErrorActionPreference = "Stop"
$buzon = Join-Path $PSScriptRoot "..\datos-reales\importar" | Resolve-Path

$consultas = [ordered]@{
  "hilos.csv" = @{
    grupo = "hilos"
    sql = "SELECT cve_color, color, rgb, activo FROM pvcatcolor ORDER BY color, cve_color;"
  }
  "telas.csv" = @{
    grupo = "telas"
    sql = @"
SELECT t.cve_tela AS cve_tela, t.ITEMNMBR AS art, i.ITEMDESC AS descripcion, t.Id_TipoLogo AS id_tipologo,
       RTRIM(i.ITMCLSCD) AS clase
FROM pvuTipoTela t
LEFT JOIN unita..IV00101 i
  ON CASE WHEN LEN(t.ITEMNMBR) = 15 THEN i.itemnmbr ELSE SUBSTRING(i.itemnmbr,1,13) END = t.itemnmbr;
"@
  }
  "regiones.csv" = @{
    grupo = "regiones"
    sql = @"
SELECT r.Id_Region AS id_region, r.vista_nombre AS vista_nombre, r.Id_Clase AS id_clase,
       r.NombreRegion AS nombre_region, r.PoscTop AS posc_top, r.PoscLeft AS posc_left,
       v.Descripcion AS vista, v.Id_TipoPrenda AS id_tipoprenda
FROM pvuRegionPrenda r
LEFT JOIN pvuVistasTiposPrenda v
  ON v.NombreArchivoVista = r.vista_nombre AND v.Id_Clase = r.Id_Clase;
"@
  }
  "posiciones.csv" = @{
    grupo = "posiciones"
    sql = @"
SELECT pp.Id_PosicionPrenda AS id_posicionprenda, pp.Lin AS lin, pp.SubLin AS sublin,
       pp.ClavePosic AS clavepnosic, pp.Id_Clase AS id_clase, pp.Id_TipoPrenda AS id_tipoprenda,
       pp.Id_Region AS id_region, pp.C_Diametro AS c_diametro, pp.V_Diametro AS v_diametro,
       ISNULL(pp.Girado,0) AS girado, pp.Estatus AS estatus,
       pd.Talla AS talla, pd.Ancho AS ancho, pd.Alto AS alto, pd.Diametro AS diametro,
       lin.descr AS descripcion, lin.obs AS especificacion, tp.Descripcion AS tipoprenda
FROM pvuPosicionPrenda pp
INNER JOIN pvuPosicionPrendaDetalle pd ON pd.Id_PosicionPrenda = pp.Id_PosicionPrenda
LEFT JOIN pvcatloxlin lin ON lin.lin = pp.Lin AND lin.sblin = pp.SubLin
                         AND lin.posc = pp.ClavePosic AND lin.cve_gpo_gp = pp.Id_Clase
LEFT JOIN pvuTiposPrenda tp ON tp.Id_TipoPrenda = pp.Id_TipoPrenda AND tp.Id_Clase = pp.Id_Clase;
"@
  }
  # Va con posiciones: sin ella ninguna posición sabe a qué modelo aplica (README §4.bis).
  "tipos-prenda-detalle.csv" = @{
    grupo = "posiciones"
    sql = "SELECT SKU AS sku, Id_TipoPrenda AS id_tipoprenda FROM pvuTiposPrendaDetalle;"
  }
  # LA CORRIDA REAL DE TALLAS POR MODELO. El articulo del ERP es clave de 13 +
  # talla de 2 en UNITA..IV00101 (spu_BuscaArticulo_Pedido_Mostrador_Sel.sql:36,
  # c.itemnmbr = rtrim(d.clave) + rtrim(d.talla)). Sin esto, 348 prendas se
  # ensenan con la corrida armada hasta el tope de precio y marcada «sin
  # confirmar con el ERP» (src/lib/catalogo-oficial.ts, corridaSinConfirmar).
  "tallas-por-modelo.csv" = @{
    grupo = "tallas"
    sql = @"
SELECT LEFT(RTRIM(i.ITEMNMBR), 13) AS modelo,
       SUBSTRING(RTRIM(i.ITEMNMBR), 14, 2) AS talla,
       RTRIM(i.ITMCLSCD) AS clase
FROM UNITA..IV00101 i
WHERE LEN(RTRIM(i.ITEMNMBR)) = 15 AND RTRIM(i.ITMCLSCD) LIKE 'PT[_]%';
"@
  }
}

$cadena = "Server=$Servidor;Database=$Base;Encrypt=True;TrustServerCertificate=True;" +
          "ApplicationIntent=ReadOnly;Application Name=unitam-pv-nt-exportar;Connect Timeout=15;"
$conexion = New-Object System.Data.SqlClient.SqlConnection
if ($Integrada) {
  $conexion.ConnectionString = $cadena + "Integrated Security=True;"
} elseif ($env:UNITAM_SQL_USUARIO -and $env:UNITAM_SQL_CLAVE) {
  # Sin ventana: para correrlo desde otra herramienta. Las variables viven solo en
  # el proceso que las define; nunca se escriben en un archivo.
  $clave = ConvertTo-SecureString $env:UNITAM_SQL_CLAVE -AsPlainText -Force
  $clave.MakeReadOnly()
  $conexion.ConnectionString = $cadena
  $conexion.Credential = New-Object System.Data.SqlClient.SqlCredential($env:UNITAM_SQL_USUARIO, $clave)
} else {
  $cred = Get-Credential -Message "Usuario de SQL Server del ERP (solo lectura basta)"
  $cred.Password.MakeReadOnly()
  $conexion.ConnectionString = $cadena
  $conexion.Credential = New-Object System.Data.SqlClient.SqlCredential($cred.UserName, $cred.Password)
}

function ACsv([object]$v) {
  if ($v -is [System.DBNull] -or $null -eq $v) { return "" }
  $t = [string]$v
  if ($t -match '[",\r\n]') { return '"' + ($t -replace '"', '""') + '"' }
  return $t
}

$conexion.Open()
try {
  foreach ($archivo in $consultas.Keys) {
    $c = $consultas[$archivo]
    if ($Solo -ne "todo" -and $c.grupo -ne $Solo) { continue }
    $cmd = $conexion.CreateCommand()
    $cmd.CommandText = $c.sql
    $cmd.CommandTimeout = 120
    $lector = $cmd.ExecuteReader()
    $lineas = New-Object System.Collections.Generic.List[string]
    $lineas.Add((0..($lector.FieldCount - 1) | ForEach-Object { $lector.GetName($_) }) -join ",")
    while ($lector.Read()) {
      $lineas.Add((0..($lector.FieldCount - 1) | ForEach-Object { ACsv $lector.GetValue($_) }) -join ",")
    }
    $lector.Close()
    $ruta = Join-Path $buzon $archivo
    # UTF-8 sin BOM: el importador lo tolera, pero así no depende de eso.
    [System.IO.File]::WriteAllLines($ruta, $lineas, (New-Object System.Text.UTF8Encoding($false)))
    Write-Host ("{0,-26} {1,6} filas" -f $archivo, ($lineas.Count - 1))
  }
} finally {
  $conexion.Close()
}

Write-Host ""
Write-Host "Listo. Ahora:  npm run datos:importar -- --ver   (revisa)   y   npm run datos:importar   (carga)"
