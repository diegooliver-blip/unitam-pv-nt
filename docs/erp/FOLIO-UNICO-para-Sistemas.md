# Folio único de pedidos · para los ingenieros de Sistemas

**Orden de Diego (2026-12-09):** «cada pedido lleva un número diferente». Dos pedidos no pueden salir
con la misma sucursal + serie + folio, vengan del NT de escritorio o de la plataforma.

Todo lo de abajo se leyó de la base viva (`UNITAM`) el 9-dic-2026, **sólo con SELECT**. La plataforma
no instala nada en la base: estos archivos son para que Sistemas los revise, los pruebe y los instale.

## 1. Qué pasa hoy

El número de pedido de cada sucursal sale de un solo contador: el renglón `tipo_docto = 'P'` de
`pvcatsucfolio`. De ahí toman número **los dos**: el NT de escritorio y la plataforma.

- **El escritorio** (`spu_Pedidos_Ins_Upd`, definición viva):
  - `:947-949` lee `max(consecutivo) + 1` **sin candado**;
  - `:951-986` arma el folio e inserta el pedido;
  - `:989-992` hasta entonces escribe `consecutivo = @numPedido`.
  Entre la lectura y la escritura, otro pedido de la misma sucursal lee el mismo número.
- **La plataforma** (`Usp_InsPedidoPv` v4.8): lee con `UPDLOCK, HOLDLOCK`. Ese candado detiene a otro
  pedido de la plataforma, pero **no** la lectura del escritorio (la base no tiene
  `READ_COMMITTED_SNAPSHOT`; un candado de actualización convive con una lectura).
- **`pvpedidos` no tiene llave única por pedido.** Su única llave única es `DEX_ROW_ID`;
  `IX_pvpedidos (cve_sucursal, serie, folio)` no es único.

**Ya hay folios repetidos en la base, y ninguno es de la plataforma:** 70 combinaciones de
sucursal + serie + folio repetidas, 10 de ellas en los últimos 12 meses (la más reciente, del
9-oct-2026); en ninguna participa un pedido con `Id_Origen = 6`. Para verlas:

```sql
SELECT cve_sucursal, serie, folio, COUNT(*) AS veces, MIN(fechagen) AS primero, MAX(fechagen) AS ultimo
FROM dbo.pvpedidos WITH (NOLOCK)
GROUP BY cve_sucursal, serie, folio
HAVING COUNT(*) > 1
ORDER BY MAX(fechagen) DESC;
```

Con la plataforma levantando pedidos reales en las mismas sucursales, la probabilidad sube.

## 2. Qué se entrega

### A. `docs/erp/Usp_InsPedidoPv.v4.9.sql` — la plataforma nunca repite un folio

Es la v4.8 con dos cambios (41 líneas nuevas, 7 quitadas; `fc` contra `Usp_InsPedidoPv.v4.8.sql`):

1. El folio `'P'` y el folio `'L'` se apartan con un **`UPDATE` al inicio de la transacción**. Eso deja
   un candado exclusivo sobre el renglón de `pvcatsucfolio` hasta el `COMMIT`: la lectura del
   escritorio (`:947`, que no usa `NOLOCK`) **espera** a que el pedido de la plataforma termine y ya
   ve el consecutivo nuevo.
2. Antes de usar el número, **comprueba que no exista** en `pvpedidos` (o la clave en
   `pvcatlogotipos`); si existe —porque el escritorio lo tomó sin candado— avanza al siguiente libre.

Con esto la plataforma nunca escribe un folio que ya está en la tabla, y mientras guarda un pedido el
escritorio no puede leer un consecutivo viejo.

**No está probada.** La plataforma sólo lee el ERP, así que este archivo no se ha ejecutado ni una
vez. Antes de instalarlo en vivo: revisar el `fc`, y levantar en la sucursal PRUEBAS un pedido sin
logotipo, uno con logotipo nuevo y uno con dos logotipos nuevos, comprobando folio y claves.
Efecto esperado en tiempos: el escritorio espera lo que dura el guardado de un pedido de la
plataforma en esa misma sucursal (décimas de segundo).

Conserva la marca `PVNT_SUCURSAL_REAL=1`: la plataforma sigue mandando a la sucursal real.

### B. Cambio en `spu_Pedidos_Ins_Upd` — el escritorio tampoco repite

La v4.9 no puede cerrar un caso: el escritorio lee el consecutivo **antes** de que empiece un pedido
de la plataforma (o de otro escritorio) y lo usa **después**. Eso sólo se cierra donde nace. Es el
mismo defecto que ya produjo los 70 repetidos. Cambio mínimo propuesto, en la definición viva:

```sql
-- :946-949 · ANTES
Select @numPedido = isnull(max(consecutivo), 0) + 1
from pvCatSucFolio
where rtrim(cve_sucursal) = @pCve_Sucursal and tipo_docto = 'P'

-- DESPUÉS: leer y apartar en un solo paso (atómico)
Update pvCatSucFolio
set    @numPedido = isnull(consecutivo, 0) + 1,
       consecutivo = isnull(consecutivo, 0) + 1
where  rtrim(cve_sucursal) = @pCve_Sucursal and tipo_docto = 'P'
```

y **quitar** el `Update pvCatSucFolio set consecutivo = @numPedido` de `:989-992`: con el cambio ya
no hace falta, y dejarlo regresaría el contador si otro pedido avanzó entre tanto.

Consecuencia a decidir por Sistemas: si el guardado falla después de apartar el número y el
procedimiento no corre dentro de una transacción que lo deshaga, ese número queda saltado (un hueco
en la numeración, nunca un repetido).

El mismo patrón «leer, insertar, luego actualizar» puede estar en otros procedimientos que toman
folio de `pvcatsucfolio` (`spGrabaPedido`, `spGrabaPedidomodif`, `spPedidoWeb`,
`spu_Cotizaciones_Ins_Upd`, `spGrabaCotiza`, `spgrabalogos`, `spgrabalogosWeb`, `spgrabaventas*`…).
No se revisaron uno por uno.

### C. Candado final: índice único (opcional, con cuidado)

La garantía dura es que la tabla rechace el repetido:

```sql
CREATE UNIQUE INDEX UX_pvpedidos_folio_unico
ON dbo.pvpedidos (cve_sucursal, serie, folio)
WHERE fechagen >= '20261215';   -- fecha posterior al último repetido corregido
```

Dos advertencias antes de crearlo:

- No se puede crear sobre toda la tabla mientras existan los 70 repetidos; por eso lleva filtro de fecha
  (o hay que corregir primero los repetidos).
- **Un índice filtrado exige que todo programa que inserte o actualice `pvpedidos` tenga
  `QUOTED_IDENTIFIER`, `ANSI_NULLS`, `ANSI_PADDING`, `ANSI_WARNINGS`, `ARITHABORT` y
  `CONCAT_NULL_YIELDS_NULL` en ON.** Si el NT de escritorio o algún procedimiento viejo corre con
  alguno en OFF, sus INSERT empezarían a fallar. Hay que comprobarlo antes; si no se puede asegurar,
  no crear el índice filtrado y quedarse con A + B.

## 3. Orden recomendado

1. Instalar **A** (v4.9) después de probarla en PRUEBAS: protege de inmediato a la plataforma.
2. Aplicar **B** en `spu_Pedidos_Ins_Upd`: cierra el defecto de origen, también entre dos escritorios.
3. Valorar **C** cuando A y B lleven unos días sin repetidos nuevos.

Respaldo antes de cualquier cambio, igual que en `INSTALAR-Usp_InsPedidoPv-v4.8.md` §2
(`SELECT OBJECT_DEFINITION(OBJECT_ID('dbo.Usp_InsPedidoPv'))`, comparar contra
`Usp_InsPedidoPv.v4.8.sql`, que es idéntico a lo vivo desde el 9-dic-2026 13:21).
