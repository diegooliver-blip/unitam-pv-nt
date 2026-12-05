# Instalar `Usp_InsPedidoPv` v4.7

Para Sistemas. Atiende la bitácora de pruebas del 3-dic-2026: **Prueba 1 · CIE-01** (surtido,
prospecto, equipo y peso) y **Prueba 3 · CAT-01**, renglón «Al guardar» (descontinuado contra
existencia). **No está instalada**: se validó sin ejecutar (ver §5).

| Archivo | Qué es |
|---|---|
| `docs/erp/Usp_InsPedidoPv.v4.7.sql` | La versión nueva (`ALTER PROCEDURE`). |
| `docs/erp/Usp_InsPedidoPv.respaldo-v4.6-2026-12-04.sql` | Lo que hoy está vivo, leído con `OBJECT_DEFINITION` el 4-dic-2026. |
| `docs/erp/Usp_InsPedidoPv.v4.6.sql` | La v4.6 como se instaló (`ALTER PROCEDURE`); idéntica al respaldo salvo esa palabra. |

## 1. Qué cambia

Las líneas son las de la definición viva de `spu_Pedidos_Ins_Upd` (4-dic-2026).

| Dato | v4.6 | v4.7 | Regla del escritorio |
|---|---|---|---|
| `pvpedmod.xsurtir` | 0 fijo | `cantidad − csurtida` (en un alta, la cantidad) | :1216 |
| `pvpedmod.cant_almpt` | lo pedido a almacén, tal cual | lo que sí hay disponible en ALM PT | :1137-1199, :1218 |
| `pvpedmod.cant_plan` | 0 fijo | lo que se toma de lo planeado | :1137-1199, :1219 |
| `pvpedmod.cant_aprod` | 0 fijo | el resto, a producción | :1137-1199, :1220 |
| Descontinuado sin existencia | se guardaba | se rechaza el pedido, con el mensaje del escritorio | :583-599 |
| `pvpedidos.Id_Prospecto` | NULL | `pedidoEnc.idProspecto`; si no viene, 0 | :985 |
| `pvpedidos.EquipoGen` | NULL | `pedidoEnc.equipoGen` (25); si no viene, vacío | :984 |
| `pvpedobserv.PesoCalculado` | 0 | Σ `IV00101.ITEMSHWT` / 1000 × piezas de almacén | `PedidoItem.cs:396` |

Notas:

- **El reparto cambia `cant_almpt`.** Hoy guarda lo que la tablet pidió a almacén; con la v4.7 guarda
  sólo lo disponible en ALM PT (existencia − apartado de `UNITA..IV00102`, `LOCNCODE = 'ALM PT'`,
  `RCRDTYPE = 2`) y lo demás pasa a `cant_plan` y `cant_aprod`, como el escritorio. `cant_tienda` no se
  toca. Siempre `cant_almpt + cant_plan + cant_aprod` = lo pedido a almacén.
- **Descontinuado.** Mensaje: `Algunas partidas no se pueden surtir debido a que el producto está
  descontinuado.` seguido del SKU. Se valida antes de abrir la transacción: no se gasta folio ni se
  da de alta ningún logotipo.
- **Peso.** Si el JSON trae `pedidoObserv.pesoCalculado` mayor que 0, se respeta. Con paquetería 1
  (Estafeta), 4 (Inbox) o 5 (Vencedor) el escritorio aplica factores que el procedimiento no replica:
  queda 0, como hoy. La tablet sólo manda Entrega Local (3).
- **Lecturas nuevas.** El procedimiento ahora lee `UNITA..IV00101`, `UNITA..IV00102`,
  `UNITA..WO010032`, `UNITA..KSK00125` y `UNITA..ztb_pedidos_por_orden_produccion` (las mismas tablas
  que `spu_Pedidos_Ins_Upd`). El usuario SQL con que se conecta la plataforma debe poder leerlas; el
  usuario de pruebas las lee todas (comprobado con `SELECT` el 4-dic-2026).
- **Lo que no se copió del escritorio** (no lo pide la bitácora): las validaciones de SKU inexistente,
  lista de precios, precio o IVA en 0, existencia de tienda y prendas restringidas. Un SKU que no
  exista en `IV00101` se trata como artículo sin existencia (todo a producción).
- **Diferencia deliberada en el ciclo:** las variables de existencia se limpian en cada partida. En el
  escritorio un servicio pedido a almacén hereda la existencia de la partida anterior; aquí queda en
  0 / 0 / 0.
- La línea `SET @CveSucursal='PRUEBAS'` sigue igual: no se tocó.

**Compatibilidad.** La v4.7 acepta el JSON actual sin cambios; las dos llaves nuevas
(`pedidoEnc.idProspecto`, `pedidoEnc.equipoGen`) son opcionales. Y al revés: la v4.6 instalada acepta
el JSON nuevo, porque lee `pedidoEnc` con `JSON_VALUE` llave por llave. El orden de instalación entre
plataforma y procedimiento no importa.

## 2. Cómo instalar

1. En SSMS, conectado a la base **UNITAM** del servidor del ERP, guardar el respaldo propio:
   `SELECT OBJECT_DEFINITION(OBJECT_ID('dbo.Usp_InsPedidoPv'))` y comparar con
   `Usp_InsPedidoPv.respaldo-v4.6-2026-12-04.sql`. Si difieren, alguien cambió el procedimiento
   después del 4-dic: no instalar y avisar.
2. Abrir `docs/erp/Usp_InsPedidoPv.v4.7.sql` **como UTF-8** (trae acentos en los mensajes) y ejecutarlo
   completo. Es un solo `ALTER PROCEDURE`.
3. Correr la comprobación de §4.

## 3. Cómo regresar a la v4.6

Ejecutar completo `docs/erp/Usp_InsPedidoPv.v4.6.sql` (es `ALTER PROCEDURE` y es idéntico a lo que
estaba vivo). El archivo de respaldo dice `CREATE PROCEDURE`: para usarlo hay que cambiar esa palabra
por `ALTER`. La plataforma no necesita ningún cambio para volver.

## 4. Comprobación

Levantar en la plataforma el pedido de la Prueba 1: modelo `BLCSML0B5501D`, talla `0M`, 2 piezas, sin
bordado, lista MENUDEO, sucursal PRUEBAS. Con el folio que devuelva (cambiar `10679`):

```sql
SELECT TOP 20 m.num_part, m.clave, m.talla, m.cantidad, m.csurtida, m.xsurtir,
       m.cant_tienda, m.cant_almpt, m.cant_plan, m.cant_aprod,
       p.Id_Prospecto, p.EquipoGen, p.Id_Origen, o.PesoCalculado
FROM pvpedmod m WITH (NOLOCK)
JOIN pvpedidos p WITH (NOLOCK)
  ON p.cve_sucursal = m.cve_sucursal AND p.serie = m.serie AND p.folio = m.folio
LEFT JOIN pvpedobserv o WITH (NOLOCK)
  ON o.cve_sucursal = m.cve_sucursal AND o.serie = m.serie AND o.folio = m.folio
WHERE m.cve_sucursal = 'PRUEBAS' AND m.serie = 'PB' AND CAST(m.folio AS INT) = 10679;
```

Debe quedar como el PB 10680 del escritorio:

| Columna | PB 10679 (v4.6) | Esperado con v4.7 |
|---|---|---|
| `xsurtir` | 0 | **2** |
| `cant_almpt` / `cant_plan` / `cant_aprod` | 2 / 0 / 0 | 2 / 0 / 0 (el 4-dic había 1 803 disponibles en ALM PT) |
| `Id_Prospecto` | NULL | **0** |
| `EquipoGen` | NULL | el servidor que atiende a la tablet (vacío si el puente aún no reenvía la llave) |
| `PesoCalculado` | 0 | **0.570** (285 g × 2) |
| `Id_Origen` | 6 | 6 |

Para el descontinuado: pedir de un artículo con `IV00101.ITEMTYPE = 2` más piezas de las disponibles
en ALM PT. El pedido no debe guardarse, el consecutivo de `pvcatsucfolio` no debe avanzar y el error
debe ser el mensaje de §1.

## 5. Cómo se validó (sin ejecutar)

- `node scripts/validar-sql-sin-ejecutar.mjs .env.local docs/erp/Usp_InsPedidoPv.v4.7.sql parseonly`
  → `PARSEONLY: sin error`.
- `node scripts/validar-sql-sin-ejecutar.mjs .env.local docs/erp/Usp_InsPedidoPv.v4.7.sql`
  → `NOEXEC: sin error`. Este modo sí resuelve tablas y columnas: una copia con una columna
  inexistente dio `ERROR 207 Invalid column name`.
- Tablas, columnas, tipos e intercalación (todas `SQL_Latin1_General_CP1_CI_AS`) revisadas en
  `INFORMATION_SCHEMA.COLUMNS` de UNITAM y UNITA. `pvpedidos.EquipoGen` es `varchar(25)`,
  `Id_Prospecto` `int`, `pvpedobserv.PesoCalculado` `numeric(10,3)`.
- Las lecturas de existencia, planeado y peso se corrieron como `SELECT` para el SKU de la prueba:
  1 803 disponibles, 0 planeado, 285 g.
- **No se ejecutó** el procedimiento ni el ciclo de reparto: eso se comprueba con §4 al instalar.

## 6. Partidas de la plataforma que hoy están con `xsurtir = 0`

Medido el 4-dic-2026, sólo lectura. **No se corrigió nada**: la decisión es de Sistemas.

```sql
SELECT TOP 100 RTRIM(p.cve_sucursal) AS sucursal, RTRIM(p.serie) AS serie,
       COUNT(DISTINCT p.folio) AS pedidos, COUNT(*) AS partidas,
       SUM(CASE WHEN m.xsurtir = 0 THEN 1 ELSE 0 END) AS partidas_xsurtir_0,
       SUM(CASE WHEN m.xsurtir = 0 AND m.cantidad - ISNULL(m.csurtida, 0) > 0 THEN 1 ELSE 0 END) AS por_corregir,
       CONVERT(varchar(10), MIN(p.fechagen), 23) AS desde,
       CONVERT(varchar(10), MAX(p.fechagen), 23) AS hasta
FROM pvpedidos p WITH (NOLOCK)
JOIN pvpedmod m WITH (NOLOCK)
  ON m.cve_sucursal = p.cve_sucursal AND m.serie = p.serie AND m.folio = p.folio
WHERE p.Id_Origen = 6
GROUP BY RTRIM(p.cve_sucursal), RTRIM(p.serie)
ORDER BY 1, 2;
```

| Sucursal | Serie | Pedidos | Partidas | Con `xsurtir = 0` | Fechas |
|---|---|---|---|---|---|
| PRUEBAS | PB | 13 | 42 | 42 (todas, todas en status `A`) | 30-nov a 4-dic-2026 |

Ninguna otra sucursal ni serie tiene pedidos con `Id_Origen = 6`.

`Id_Origen` existe desde la v4.6 (30-nov). Los pedidos anteriores de la plataforma no lo traen; se
reconocen por `EquipoGen` vacío:

```sql
SELECT TOP 20 RTRIM(p.cve_sucursal) AS sucursal, RTRIM(p.serie) AS serie, RTRIM(p.qgenera) AS qgenera,
       COUNT(DISTINCT p.folio) AS pedidos, COUNT(*) AS partidas,
       CONVERT(varchar(10), MIN(p.fechagen), 23) AS desde,
       CONVERT(varchar(10), MAX(p.fechagen), 23) AS hasta
FROM pvpedidos p WITH (NOLOCK)
JOIN pvpedmod m WITH (NOLOCK)
  ON m.cve_sucursal = p.cve_sucursal AND m.serie = p.serie AND m.folio = p.folio
WHERE p.fechagen >= '20261001' AND p.Id_Origen IS NULL AND p.status = 'A'
  AND ISNULL(p.EquipoGen, '') = ''
  AND m.xsurtir = 0 AND m.cantidad - ISNULL(m.csurtida, 0) > 0
GROUP BY RTRIM(p.cve_sucursal), RTRIM(p.serie), RTRIM(p.qgenera)
ORDER BY 1, 2;
```

Resultado: PRUEBAS · PB · 83 pedidos · 393 partidas, del 12-oct al 30-nov-2026. También sólo PRUEBAS.

Si se corrigen, no basta con poner `xsurtir = cantidad − csurtida`: `cant_almpt`, `cant_plan` y
`cant_aprod` de esas partidas tampoco pasaron por el reparto.
