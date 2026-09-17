# Lo que necesitamos de sistemas — y por qué

> Este documento es para pedirlo, no para discutirlo. Cada cosa de aquí ya está
> **implementada y probada** en la plataforma: le falta el dato para empezar a servir.
> Todo salió de leer el código del ERP el 2026-09-11, así que los nombres son los suyos.

---

## 1. Existencia por SKU y talla — el bloqueador número uno

**Qué desbloquea.** La regla R1/R2: _no se guarda un pedido sin verificar existencia_.
Hoy la plataforma deja capturar veinte prendas que no hay. La validación ya está escrita
(`src/lib/existencia.ts`, 18 pruebas) y no protege de nada porque no tiene contra qué comparar.

**De dónde sale en el ERP.** `Spu_ExistenciaxSuc`, que recibe un SKU y devuelve **dos tablas**:

Tabla 1 — existencia por sucursal:

| Columna del ERP         | Qué es                                          |
| ----------------------- | ----------------------------------------------- |
| `SKU`                   | artículo con talla                              |
| `Sucursal`, `NombreSuc` | la sucursal                                     |
| `Exist`                 | lo que hay físicamente                          |
| `Asign`                 | **de eso, lo ya comprometido en otros pedidos** |
| `disponible`            | `Exist - Asign` — contra esto se valida         |

Tabla 2 — lo que viene en camino:

| Columna                   | Qué es                          |
| ------------------------- | ------------------------------- |
| `OP`                      | folio de la orden de producción |
| `Fecha`                   | cuándo entra                    |
| `Ctd`                     | cuántas piezas                  |
| `SKU`, `Linea`, `Descrip` | de qué                          |

**Por qué importan las tres cifras y no una.** Validar contra `Exist` en vez de contra
`disponible` deja **vender dos veces la misma prenda**: lo asignado ya tiene dueño.

**Por qué importa la tabla 2.** Es lo que permite decirle al cliente _"no hay hoy, entran 40 el
martes"_ en vez de _"no hay"_. Sin ella se pierde la venta. La plataforma ya sabe usarla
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
en las demás el ERP lo rechaza con _"No se puede tomar de tienda"_. Hoy no sabemos cuáles son,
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

| Dato                                       | Origen en el ERP                               | Qué regla desbloquea                                     |
| ------------------------------------------ | ---------------------------------------------- | -------------------------------------------------------- |
| Tope de piezas por SKU                     | `spu_Pedidos_Restricciones_Cantidad_Productos` | No capturar más piezas de las permitidas por talla       |
| `PermiteMC` por SKU (0/1/2)                | catálogo de productos                          | Corte de manga: automático, con advertencia, o prohibido |
| Topes diarios de SuperFast                 | `Spu_TopeSF` tipos `BT`, `IT`, `A`             | Capacidad diaria de bordado, impresión y arreglos        |
| Tamaños de bordado permitidos en SuperFast | catálogo de tamaños                            | Qué pedidos aplican a entrega rápida                     |

---

## 5. Posiciones de bordado con su medida por talla

**Qué desbloquea.** R15, R17 y R18. Hoy la plataforma guarda **una sola medida por posición**,
igual para todas las tallas. El ERP la tiene tabulada talla por talla, porque un logo al pecho
en una CH no tiene el mismo espacio que en una 2XL. Y la lista de posiciones no es global:
depende de la línea y sublínea de la prenda.

**De dónde sale en el ERP.** Dos consultas:

| Consulta                                      | Qué devuelve                                                                                                                                                    |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `spu_Posiciones_Grd`                          | la posición: `IdPosicionPrenda`, `IdLinea`, `IdSubLinea`, `Posc`, `Descripcion`, `Especificacion`, `IdRegion`, `IdTipoPrenda`, `Principal`, `Girado`, `Estatus` |
| `spu_MedidasPorTallas_Sel(pIdPosicionPrenda)` | por talla y por escala: `NuTalla`/`NuAncho`/`NuAlto`/`NuDiametro` (numérica) y `AlTalla`/`AlAncho`/`AlAlto`/`AlDiametro` (alfa), con su `Estatus`               |

**Ojo con esto, que no es obvio:** el ancho y el alto **no son centímetros libres, son
diámetros de aro**. El ERP solo acepta 5.5, 8.5, 11, 13 y 28
(`Unitam.UI/Posiciones/UscPosicionesEdit.cs:39` y el rechazo en `:1193-1225`). El aro es el
bastidor donde se monta la prenda, y de él sale la conversión a centímetros. Ver
`conocimiento/negocio/posiciones-y-aros.md`.

---

## 6. Catálogo de colores de hilo

**Qué desbloquea.** R19 y el tope de 12 hilos por logotipo, que ya está implementado y probado
(`src/lib/limites-logo.ts`) pero no tiene contra qué lista elegir. Hoy la disenadora pide el
color por teléfono.

**De dónde sale en el ERP.** La tabla `pvcatcolor`, tal cual
(`Unitam.Repositories/ColoresHilos/CatColorRepository.cs:36-39`):

| Columna     | Qué es                                                             |
| ----------- | ------------------------------------------------------------------ |
| `cve_color` | la clave numérica con la que se pide                               |
| `color`     | el nombre                                                          |
| `rgb`       | **el color real del hilo** — con esto se dibuja sin aproximar nada |
| `activo`    | un hilo dado de baja no se puede elegir                            |

Es el catálogo completo, no una muestra: con dos filas de ejemplo no se puede construir un
selector honesto.

---

## 7. El estado de cobro del logotipo

**Qué desbloquea.** R25. Hoy la plataforma decide si cobra digitalización con un booleano
nuestro —`arteDelCliente`— que es un buen proxy: si el arte lo trae el cliente, se cobra; si
el logotipo sale del índice, no. Eso cubre el caso normal y evita el doble cobro.

Lo que NO cubre es el tercer estado. El ERP guarda `Cobrado` con **tres** valores:

| Valor | Qué significa                                  |
| ----- | ---------------------------------------------- |
| `S`   | ya se cobró la digitalización de este logotipo |
| `N`   | no se ha cobrado                               |
| vacío | logotipo ANTIGUO, anterior al control de cobro |

El caso que hoy no se puede resolver: **un cliente trae el mismo arte que ya pagó antes**.
Para nosotros es arte nuevo y se le vuelve a cobrar. Con la columna `Cobrado` en el índice,
deja de serlo.

Y hay una pregunta de negocio que el ERP tampoco resuelve en código: **un logotipo ANTIGUO
(vacío) que se reutiliza, ¿se cobra o no?** Nadie lo decide allá; hoy queda al criterio de
quien atiende. Vale la pena decidirlo de este lado.

**Lo que pedimos.** La columna `Cobrado` junto a la clave, en el mismo vaciado del índice de
logotipos que ya tenemos.

---

## 8. Lo que NO estamos pidiendo

Datos personales de clientes, el CSV de pedidos, o acceso de escritura a nada. Todo lo de
arriba es **lectura de catálogos**, y tres de los cuatro son cifras de inventario y capacidad,
no información de personas.

---

## Cómo se carga cuando llegue

Los recipientes ya existen con su esquema en `datos-reales/negocio/`. Cargar cada cosa debe ser
**editar un JSON**, no tocar código de producto. Si eso deja de ser cierto, algo se hizo mal.
El validador del build (`npm run datos:validar`) revisa que nada entre sin fuente.
