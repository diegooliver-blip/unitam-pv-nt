# Propuesta para Sistemas · fecha de entrega con temporada y tiempo de traspaso

Fecha: 2026-11-30 · Origen: v44 · P8B («Revisar entrega» en la plataforma) · Para: Sistemas (NT / SQL)

## Por qué

Diego, 30-nov-2026: «muchas colaboradoras nuevas NO revisan y les dicen a los clientes la fecha del NT que
está MAL». La plataforma ya corrige la fecha (temporada de diciembre +5 días hábiles, festivos) y ya enseña las
tiendas que tienen la prenda para pedir el traspaso. Pero quien captura en el NT sigue viendo la fecha sin
corregir, y nadie puede decirle al cliente cuánto tarda un traspaso porque ese dato no existe. Dos cambios en el
ERP cierran el hueco.

## 1 · Que el rayito del NT sume la temporada

**Hoy.** El diálogo `UscSuperFast` (`Unitam.UI/Pedidos/UscSuperFast.cs:26`) llena la rejilla con
`ServiciosRepository.SuperFast()` (`ServiciosRepository.cs:55-76`), que ejecuta `Spu_SuperFastInfo @Aplica = 0`
(`BD/Stored Procedures/Spu_SuperFastInfo.sql:6-20`): por día, `Tope − Acumulado` de `pvTopeSF` para B
(bordados) e I (impresiones), con lo de hoy en 0 después de las 16:00. La colaboradora elige el primer día con
cupo y se lo dice al cliente. Ese día **no** toma en cuenta la temporada.

La fecha normal la pone `EditorPedido.ObtenerFechaDiasHabiles` (`EditorPedido.cs:1387-1402`): hoy + días del
plazo de la sucursal (`pvCatRelSucFecEnt`), saltando sábado y domingo. Tampoco toma en cuenta temporada ni
festivos, aunque la tabla `pvDiasFestivos` ya existe (`Usp_ObtenerFestivos.sql:6-9`).

**Propuesta.**

1. Tabla nueva, editable por Dirección sin publicar código:

   ```sql
   CREATE TABLE dbo.pvTemporadaEntrega (
     Id          varchar(20)  NOT NULL PRIMARY KEY,  -- 'DICIEMBRE'
     Nombre      varchar(60)  NOT NULL,               -- 'temporada de diciembre'
     Desde       char(5)      NOT NULL,               -- 'MM-DD' inclusive
     Hasta       char(5)      NOT NULL,               -- 'MM-DD' inclusive (si Hasta < Desde, cruza el año)
     DiasExtra   int          NOT NULL,               -- 5
     Habiles     bit          NOT NULL DEFAULT 1,     -- cuenta como el plazo: sin sábado, domingo ni festivo
     AplicaSF    bit          NOT NULL DEFAULT 1,
     AplicaNormal bit         NOT NULL DEFAULT 1,
     Vigente     bit          NOT NULL DEFAULT 1
   );
   INSERT dbo.pvTemporadaEntrega VALUES ('DICIEMBRE','temporada de diciembre','12-01','12-31',5,1,1,1,1);
   ```

   Es la misma tabla que la plataforma ya usa como dato (`datos-reales/negocio/temporadas-de-entrega.json`); al
   existir en el ERP, la plataforma la leería de ahí y dejaría su copia.

2. Regla (la misma que aplica la plataforma, `src/lib/entrega/temporada.ts`): la temporada aplica si el pedido
   **se levanta** dentro de ella **o** si la fecha calculada **cae** dentro de ella; si se traslapan dos, gana la
   de más días; los días extra se cuentan hábiles y saltan `pvDiasFestivos`.

3. Dónde:
   - `Spu_SuperFastInfo` rama `@Aplica = 0`: agregar una columna `FechaEntrega` = el día de la fila + la
     temporada, para que el rayito enseñe directamente la fecha que se le dice al cliente.
   - `EditorPedido.ObtenerFechaDiasHabiles`: saltar `pvDiasFestivos` y sumar la temporada al final.

4. De paso, un defecto del SP: el corte compara `day(Fecha) = day(getdate())`, el día del **mes**. Después de las
   16:00 también pone en 0 el mismo día del mes siguiente (p. ej. el 30-nov a las 17:00 deja en 0 el 30-dic). La
   comparación correcta es `CONVERT(date, Fecha) = CONVERT(date, GETDATE())`.

## 2 · Un dato de tiempo de traspaso entre tiendas

**Hoy.** `Spu_ExistenciaxSuc` dice qué sucursal tiene cada SKU (existencia − asignado − traspasos A/E1), y
`pvSolTraspaso` / `pvSolTraspasoDet` guardan las solicitudes, pero en ninguna tabla está **cuánto tarda** un
traspaso de una tienda a otra. Por eso la plataforma dice «+ el tiempo de traspaso que confirme la tienda» y
marca la fecha como «desde el…»: no inventa días.

**Propuesta.**

```sql
CREATE TABLE dbo.pvTiempoTraspaso (
  SucursalOrigen  varchar(15) NOT NULL,
  SucursalDestino varchar(15) NOT NULL,
  DiasHabiles     int         NOT NULL,   -- de que se autoriza a que está en la tienda destino
  Nota            varchar(120) NULL,      -- 'paquetería martes y jueves'
  Actualizado     datetime    NOT NULL DEFAULT GETDATE(),
  CONSTRAINT PK_pvTiempoTraspaso PRIMARY KEY (SucursalOrigen, SucursalDestino)
);
```

- Una fila por par de sucursales que se traspasan. Si falta el par, la plataforma sigue diciendo «lo confirma la
  tienda» (nunca un número supuesto).
- Una forma barata de llenarla la primera vez: el promedio, por par, entre la fecha de autorización y la de
  recepción de las solicitudes cerradas de `pvSolTraspaso` de los últimos 6 meses (si esas fechas existen en la
  tabla; hay que confirmarlo).
- Con el dato, la plataforma sumaría el tiempo a la fecha final y dejaría de marcarla «desde el…».

## Lo que la plataforma ya lee (sólo lectura)

| Ruta del bridge | Fuente |
|---|---|
| `GET /api/v1/super-fast/calendario` | `pvTopeSF` como `Spu_SuperFastInfo @Aplica=0`, hora del servidor SQL |
| `GET /api/v1/festivos?desde=` | `pvDiasFestivos` como `Usp_ObtenerFestivos` |
| `GET /api/v1/sucursales/contacto` | `pvcatsucursal` (clave, nombre, telefono1, telefono2) |
| `GET /api/v1/existencias/:sku13` | `Spu_ExistenciaxSuc` |

Ninguna escribe. Cuando existan `pvTemporadaEntrega` y `pvTiempoTraspaso`, se agrega una ruta de lectura por
tabla con el mismo patrón (`bridge/consultas-entrega.ts`).
