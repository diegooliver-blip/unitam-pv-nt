# Lo que necesitamos de sistemas — y por qué

> Este documento es para pedirlo, no para discutirlo. Cada cosa de aquí ya está
> **implementada y probada** en la plataforma: le falta el dato para empezar a servir.
> Todo salió de leer el código del ERP el 2026-09-11, así que los nombres son los suyos.

---

## 1. Existencia por SKU y talla — el bloqueador número uno

**Qué desbloquea.** La regla R1/R2: *no se guarda un pedido sin verificar existencia*.
Hoy la plataforma deja capturar veinte prendas que no hay. La validación ya está escrita
(`src/lib/existencia.ts`, 18 pruebas) y no protege de nada porque no tiene contra qué comparar.

**De dónde sale en el ERP.** `Spu_ExistenciaxSuc`, que recibe un SKU y devuelve **dos tablas**:

Tabla 1 — existencia por sucursal:

| Columna del ERP | Qué es |
|---|---|
| `SKU` | artículo con talla |
| `Sucursal`, `NombreSuc` | la sucursal |
| `Exist` | lo que hay físicamente |
| `Asign` | **de eso, lo ya comprometido en otros pedidos** |
| `disponible` | `Exist - Asign` — contra esto se valida |

Tabla 2 — lo que viene en camino:

| Columna | Qué es |
|---|---|
| `OP` | folio de la orden de producción |
| `Fecha` | cuándo entra |
| `Ctd` | cuántas piezas |
| `SKU`, `Linea`, `Descrip` | de qué |

**Por qué importan las tres cifras y no una.** Validar contra `Exist` en vez de contra
`disponible` deja **vender dos veces la misma prenda**: lo asignado ya tiene dueño.

**Por qué importa la tabla 2.** Es lo que permite decirle al cliente *"no hay hoy, entran 40 el
martes"* en vez de *"no hay"*. Sin ella se pierde la venta. La plataforma ya sabe usarla
(`proximaEntrada`), y el aviso de faltante ya dice cuándo entra lo que falta.

**Lo que pedimos**, en cualquier forma que sea fácil de dar (API, vista, exportación periódica):

```
por SKU-talla y por sucursal:  existencia, asignado, disponible
por SKU:                       ordenes de produccion pendientes (folio, fecha, cantidad)
```

El pedido también distingue **existencia de almacén** y **existencia de tienda** por separado
(`PedidoPartida.ExistenciaAlmacen` y `ExistenciaTienda`, las dos anulables en el propio ERP).

---

## 2. Mapa sucursal → `SucLib`

**Qué desbloquea.** La otra mitad de R2: en una sucursal "libre" sí se puede surtir del piso;
en las demás el ERP lo rechaza con *"No se puede tomar de tienda"*. Hoy no sabemos cuáles son,
así que la plataforma no acusa a nadie.

**Lo que pedimos.** La lista de claves de sucursal que tienen `SucLib = 1`.

---

## 3. Catálogo de plazos de entrega por sucursal

**Qué desbloquea.** R9: la fecha de entrega. Hoy se captura a mano porque no hay plazos que
proponer.

**De dónde sale.** `Spu_PlazoEntregaPedido_Lkp`, que recibe `Cve_Sucursal` y devuelve
`cve_entrega`, `descripcion`, `dias`.

**Y una pregunta para quien lo dé:** ¿los `dias` son naturales o hábiles? Cambia la fecha que se
le promete al cliente y no consta en el código.

---

## 4. Topes y banderas por producto

Cada uno bloquea una regla ya escrita en el catálogo de `reglas-del-erp.md`:

| Dato | Origen en el ERP | Qué regla desbloquea |
|---|---|---|
| Tope de piezas por SKU | `spu_Pedidos_Restricciones_Cantidad_Productos` | No capturar más piezas de las permitidas por talla |
| `PermiteMC` por SKU (0/1/2) | catálogo de productos | Corte de manga: automático, con advertencia, o prohibido |
| Topes diarios de SuperFast | `Spu_TopeSF` tipos `BT`, `IT`, `A` | Capacidad diaria de bordado, impresión y arreglos |
| Tamaños de bordado permitidos en SuperFast | catálogo de tamaños | Qué pedidos aplican a entrega rápida |

---

## 5. Lo que NO estamos pidiendo

Datos personales de clientes, el CSV de pedidos, o acceso de escritura a nada. Todo lo de
arriba es **lectura de catálogos**, y tres de los cuatro son cifras de inventario y capacidad,
no información de personas.

---

## Cómo se carga cuando llegue

Los recipientes ya existen con su esquema en `datos-reales/negocio/`. Cargar cada cosa debe ser
**editar un JSON**, no tocar código de producto. Si eso deja de ser cierto, algo se hizo mal.
El validador del build (`npm run datos:validar`) revisa que nada entre sin fuente.
