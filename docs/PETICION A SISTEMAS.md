# Petición a Sistemas — UNITAM PV-NT

**Fecha: 2026-09-23**
**De:** proyecto PV-NT (plataforma de levantamiento de pedidos en sucursal)
**Para:** área de Sistemas · con una sección final para el área de Bordado

---

## 1. De qué se trata

PV-NT es la plataforma web que va a sustituir al ERP de escritorio para levantar pedidos en
sucursal, desde tablet y en mostrador. Ya está construida: el catálogo de producto, los
precios por lista y talla, el flujo de pedido, el alta de cliente con datos del SAT y el
ajuste del logotipo funcionan hoy. Lo que la frena no es código: son **filas de catálogo que
todavía no tenemos**. Todo lo que se pide en este documento son **consultas de lectura sobre
tablas de catálogo**. No hay datos personales de clientes, no se pide acceso de escritura a
nada, y no hace falta que Sistemas desarrolle nada: basta con correr la consulta y mandar el
resultado como CSV o Excel. Nosotros lo cargamos.

**Cómo entregarlo:** un archivo por consulta, con encabezados, en CSV o Excel. Van a la
carpeta `datos-reales/importar/` del proyecto y entran con un comando. Si un archivo llega
incompleto, el sistema lo dice y no lo carga a medias.

---

## 2. LO PRIMERO: las posiciones de bordado

**Esto es lo más urgente del documento.** Si solo se puede atender una cosa, que sea esta.

### Por qué urge

El volcado de posiciones que tenemos cubre **un solo tipo de prenda: «Polo Caballero»**.
Son 9 548 renglones y 131 posiciones, y están completos y bien. El problema es el alcance:
medido contra el catálogo de producto, eso alcanza para **18 de las 512 prendas — el 3.5 %**.

Las otras 494 prendas no tienen ni una posición real. Una bata clínica, una filipina, una
gorra o un overol hoy no pueden decir dónde se puede bordar, qué medida máxima admite esa
posición en esa talla, ni qué aro le toca. **Y de la medida sale el precio del bordado.**

Hoy la plataforma no lo inventa: cuando la prenda no tiene posiciones propias lo dice en
pantalla y marca la medida como no verificada. Es honesto, pero no sirve para vender.

### 2.1 Consulta de posiciones y sus medidas por talla

Esta es la consulta principal. **Ojo con dos cosas.** Primera: que salga para **todos los
tipos de prenda**, no solo Polo Caballero. Segunda: que traiga `Id_Region`, `C_Diametro` y
`V_Diametro`, tres columnas que el volcado anterior no traía. Sin `C_Diametro` y `V_Diametro`
no se puede distinguir "13 cm de aro" de "13 cm de tela", y la plataforma tiene que declarar
esa medida como inferida cada vez.

```sql
SELECT pp.Id_PosicionPrenda, pp.Lin, pp.SubLin, pp.ClavePosic, pp.Id_Clase, pp.Id_TipoPrenda,
       pp.Id_Region, pp.C_Diametro, pp.V_Diametro, ISNULL(pp.Girado,0) AS Girado, pp.Estatus,
       pd.Talla, pd.Ancho, pd.Alto, pd.Diametro,
       lin.descr AS Descripcion, lin.obs AS Especificacion, tp.Descripcion AS TipoPrenda
FROM pvuPosicionPrenda pp
INNER JOIN pvuPosicionPrendaDetalle pd ON pd.Id_PosicionPrenda = pp.Id_PosicionPrenda
LEFT JOIN pvcatloxlin lin ON lin.lin = pp.Lin AND lin.sblin = pp.SubLin
                         AND lin.posc = pp.ClavePosic AND lin.cve_gpo_gp = pp.Id_Clase
LEFT JOIN pvuTiposPrenda tp ON tp.Id_TipoPrenda = pp.Id_TipoPrenda AND tp.Id_Clase = pp.Id_Clase;
```

Encabezado esperado:
`id_posicionprenda,lin,sublin,claveposic,id_clase,id_tipoprenda,id_region,c_diametro,v_diametro,girado,estatus,talla,ancho,alto,diametro,descripcion,especificacion,tipoprenda`

> **Por qué la necesitamos:** es la única fuente de la medida máxima por posición y talla, y
> de ahí sale el aro, la clave de tamaño y el precio del bordado.
> **Qué se rompe sin ella:** 494 de 512 prendas no pueden cotizar un bordado con medida
> verificada.

### 2.2 Consulta de las casillas del dibujo

Son las **12 posiciones de frente y 3 de espalda** que se ven como puntos tocables sobre el
dibujo de la prenda. El conteo ya lo tenemos; faltan las coordenadas para dibujarlas donde de
verdad van.

```sql
SELECT r.Id_Region, r.vista_nombre, r.Id_Clase, r.NombreRegion, r.PoscTop, r.PoscLeft,
       v.Descripcion AS vista, v.Id_TipoPrenda
FROM pvuRegionPrenda r
LEFT JOIN pvuVistasTiposPrenda v
  ON v.NombreArchivoVista = r.vista_nombre AND v.Id_Clase = r.Id_Clase;
```

Encabezado esperado:
`id_region,vista_nombre,id_clase,nombre_region,posc_top,posc_left,vista,id_tipoprenda`

> **Por qué la necesitamos:** sin `PoscTop` y `PoscLeft` no se puede dibujar la casilla sobre
> la prenda.
> **Qué se rompe sin ella:** la colaboradora elige la posición de una lista de texto en vez
> de señalarla en el dibujo, que es como lo hace hoy en el ERP.

### 2.3 Las imágenes

No son consultas, son archivos. Dos juegos:

| Qué                    | Cómo se llama en el ERP                               | Para qué                                  |
| ---------------------- | ----------------------------------------------------- | ----------------------------------------- |
| Dibujos de la prenda   | `GruposSolicitud\<Id_Clase>\<NombreArchivoVista>.jpg` | el fondo sobre el que van las casillas    |
| Fotos de cada posición | `{Lin}{SubLin}{ClavePosic}.jpg`                       | la previsualización al elegir la posición |

> **Qué se rompe sin ellas:** la pantalla de bordado queda sin dibujo. La colaboradora elige
> a ciegas.
>
> No hacen falta todas de golpe. Con los dibujos de los grupos que más se venden y las diez
> posiciones más usadas ya sirve; el resto puede caer después.

### 2.4 Dos preguntas cortas

**a) El desfase de las coordenadas.** En el ERP, las casillas no se dibujan en `PoscTop` y
`PoscLeft` tal cual: se dibujan en `PoscLeft − 103` y `PoscTop + 10`, sobre un lienzo de
**568 × 388 px** (`Unitam.UI/SolicitudLogotipos/UscImagenPrendaPosicion.cs:212` y su
`.Designer.cs:133`). ¿Ese ajuste corrige el borde de la ventana de Windows, o las coordenadas
están medidas contra una imagen distinta de la que hoy se muestra? Lo preguntamos para no
copiar un parche que en web sale sobrando —o para copiarlo bien si hace falta.

**b) El alcance de `NombreRegion`.** ¿Las regiones cubren manga, puño y costado, o solo
frente y espalda? Lo preguntamos por dos motivos concretos:

- `spu_RegionesPrendaPosic_Sel` filtra explícitamente `NombreRegion NOT LIKE '%Manga%'`,
  `'%Cuello%'` y `'%Bastilla%'` (líneas 50-52). O sea que esas tres existen.
- De las 131 posiciones del catálogo que sí tenemos, **35 no son ni frente ni espalda**: 32
  son laterales (manga, puño, costado) y 3 envuelven de la manga a la espalda. Una cuarta
  parte del catálogo no cabe en un dibujo de 12 casillas de frente y 3 de espalda.

Lo que nos falta es **la lista completa de nombres de región**, para saber si esas 15
casillas son todo lo que hay o solo lo que se alcanza a dibujar en la vista de frente y la de
espalda. De paso: la palabra «puño» no aparece ni una vez en las 131 descripciones —lo que
hay es «CONTORNO DE LA MANGA SOBRE EL ELASTICO»—, así que también nos sirve saber cómo le
llaman ustedes a esa región.

---

## 3. Los demás catálogos

Leímos el código del ERP y sacamos 142 reglas confirmadas. 69 ya están implementadas. Las
otras **73 están bloqueadas por falta de datos**, y esos datos se agrupan en **27 catálogos
distintos**: un solo catálogo desbloquea varias reglas a la vez. Cinco de esas 73 son las
posiciones de bordado de arriba, y dos son el IVA de la sección 4. Las **66 restantes** son
estas, ordenadas por cuántas reglas desbloquea cada catálogo.

| #   | Catálogo                                                                          | De dónde sale en el ERP                                                | Reglas | Qué se rompe sin él                                                                                            | ¿Ya pedido?  |
| --- | --------------------------------------------------------------------------------- | ---------------------------------------------------------------------- | -----: | -------------------------------------------------------------------------------------------------------------- | ------------ |
| 1   | **Ficha de parámetros por sucursal**                                              | `SucursalBD` — un renglón por sucursal                                 |      8 | El documento hereda mal el esquema fiscal, el cliente mostrador, la bandera de descuento y la de timbrado      | parcial (§2) |
| 2   | **Columnas faltantes del catálogo de productos**                                  | catálogo de productos + `spu_Pedidos_Restricciones_Cantidad_Productos` |      7 | Se capturan más piezas de las permitidas, se corta manga donde no se debe y se venden artículos descontinuados | parcial (§4) |
| 3   | **Tipos y tamaños de logotipo, con sus IDs**                                      | `Spu_SolLogObtieneTipoTamanoMedidasLogo` (tablas 0 y 2)                |      5 | No se puede mapear la técnica al precio ni saber qué tamaños habilitan el manual de medidas                    | no           |
| 4   | **Perfiles y puestos de usuario**                                                 | catálogo de perfiles y de puestos                                      |      5 | No se sabe quién puede autorizar un descuento ni quién es Gerente de Tienda                                    | no           |
| 5   | **Columnas faltantes del catálogo de logotipos**                                  | índice de logotipos (`Cobrado`, `EsDupli`, estatus, sucursal dueña)    |      4 | Se vuelve a cobrar una digitalización ya pagada                                                                | parcial (§7) |
| 6   | **Existencia por SKU-talla y sucursal**                                           | `Spu_ExistenciaxSuc`, `spu_OpInfo`                                     |      3 | Se capturan pedidos de prendas que no hay, y se vende dos veces lo ya asignado                                 | **sí (§1)**  |
| 7   | **Capacidad y topes de SuperFast**                                                | `Spu_TopeSF` tipos `BT`, `IT`, `B`, `I`, `A`                           |      3 | Se promete entrega rápida por encima de la capacidad diaria de bordado                                         | **sí (§4)**  |
| 8   | **Plazos de entrega por sucursal**                                                | `spu_PlazoEntregaPedido_Lkp`                                           |      3 | La fecha de entrega se captura a mano, sin plazo que proponer                                                  | **sí (§3)**  |
| 9   | **Paqueterías con sus IDs reales**                                                | catálogo de paqueterías                                                |      3 | La guía sale con la paquetería equivocada                                                                      | no           |
| 10  | **Catálogos de estatus** (pedido, cotización, DIS)                                | catálogos de estatus                                                   |      3 | El código compara contra cadenas literales; cualquier alta rompe el flujo                                      | no           |
| 11  | **Matriz SAT: Uso de CFDI válido por Régimen Fiscal**, y qué valida `spValidaRfc` | `ListarUsosCFDI(reg)`, `spValidaRfc`                                   |      3 | El alta de cliente acepta combinaciones que el SAT rechaza al timbrar                                          | no           |
| 12  | **Banderas y crédito por cliente** (Distribuidor, Mayoreo, línea de crédito)      | catálogo de clientes, `Spu_DatosCreditoCliente`                        |      2 | Se aplica precio y anticipo equivocados a distribuidores                                                       | no           |
| 13  | **Precios de logotipo por clave de tamaño × lista**                               | catálogo de precios de logotipo                                        |      2 | El bordado se cotiza con precio estimado                                                                       | no           |
| 14  | **Aros y áreas de medida**                                                        | `spu_MedidasAros_Lkp`, `spu_MedidasAreas_Lkp`                          |      2 | Los cinco aros están escritos duro en el código; de impreso y vinil no conocemos ni una fila                   | no           |
| 15  | **Telas de muestra por tipo de logotipo**                                         | `Spu_SolLogObtineTelaMuestra(idTipoLogo)`                              |      2 | La lista de telas sale a medias (ver también la sección 5)                                                     | no           |
| 16  | **Motivos** (de modificación y de pérdida)                                        | `Usp_VerificaModRecos`, `ListarMotivos`                                |      2 | No se puede registrar por qué se modificó un pedido ni por qué se perdió un prospecto                          | no           |
| 17  | **Colores de hilo** (`cve_color`, `color`, `rgb`, `activo`)                       | `pvcatcolor`                                                           |      1 | Toda sugerencia de hilo sale marcada DEMO; el color se pide por teléfono                                       | **sí (§6)**  |
| 18  | **Puntos del contorno por logotipo, con su aro**                                  | tabla de contorno (`LineaItem.Aro`)                                    |      1 | No se puede reproducir un logotipo ya digitalizado                                                             | no           |
| 19  | **Matriz tipo de logo × tipo de prenda × SKU**                                    | `Spu_ValTipoLogoXTipoPrenda`                                           |      1 | Se acepta una técnica sobre una prenda que no la admite                                                        | no           |
| 20  | **Tope de puntos del contorno**                                                   | `spu_LimitePuntosManualMed_Sel`                                        |      1 | El manual de medidas no avisa cuántos puntos quedan                                                            | no           |
| 21  | **Pedidos ligados a un logotipo**                                                 | `spu_PedidosLigadosLogotipo_Sel`                                       |      1 | No se puede bloquear el cambio de tamaño de un logotipo ya usado                                               | no           |
| 22  | **Lista negra de teléfonos** y su criterio de alta                                | `Spu_ListaNegra`                                                       |      1 | Se da de alta como prospecto a quien ya está vetado                                                            | no           |
| 23  | **Lista de precios de personalización de texto**                                  | catálogo de precios                                                    |      1 | El texto bordado no se puede cobrar                                                                            | no           |
| 24  | **Días de vigencia de la cotización**                                             | `Spu_Cotizaciones_Ins_Upd` (el número vive en la base)                 |      1 | La cotización se imprime sin fecha de vencimiento                                                              | no           |
| 25  | **Qué condiciones devuelven `EliImp` / `HabCSE` en 1**                            | dentro de `spu_ConsultaPedido`                                         |      1 | No sabemos cuándo se habilita eliminar impresión ni el cambio de estatus                                       | no           |

La columna «¿Ya pedido?» marca lo que salió en la petición anterior (`sí`), lo que salió a
medias (`parcial`) y lo que es nuevo en este documento (`no`). El `§` remite al apartado de
esa petición anterior, para que nadie la busque dos veces.

**Lo que NO estamos pidiendo:** datos personales de clientes, el CSV de pedidos, ni acceso de
escritura a nada. Todo lo de arriba es lectura de catálogos.

---

## 4. El mapa oficial sucursal → tasa de IVA

**Esto es dinero fiscal. Va aparte a propósito.**

Las dos tasas son reales y están medidas en el export del ERP: 1 783 185 renglones al 16 % y
264 070 al 8 %. Lo que **no** es real es el reparto: **qué sucursal va en cuál lista.**

Hoy la plataforma marca **13 claves** como región fronteriza al 8 %, y esa lista **se infirió
del nombre de la ciudad**. Nadie de UNITAM ni de contabilidad la confirmó. Cotejada contra las
102 sucursales reales del export, tiene tres problemas comprobables:

| Problema                                                          | Claves                 |
| ----------------------------------------------------------------- | ---------------------- |
| No existen entre las 102 sucursales del export                    | `MATAMOROS`, `NOGALES` |
| Está en el sur de Baja California Sur, no en la franja fronteriza | `CABOS`                |
| No está en México (Fort Lauderdale, Florida)                      | `FORTLAUDER`           |

La lista completa que hoy cobra 8 %: `TIJUANA`, `BTIJUANA2`, `2MEXICALI`, `BMEXICALI`,
`CDJUAREZ`, `JUAREZ2`, `3JUAREZ`, `REYNOSA`, `PIEDRASNEGRAS`, `MATAMOROS`, `NOGALES`,
`CABOS`, `FORTLAUDER`.

**Lo que pedimos:** el campo `TaxSchid` (esquema de IVA) de cada sucursal, con la tasa que le
corresponde. Viene en el mismo renglón de sucursal del punto 1 de la sección anterior, pero lo
separamos porque es lo único de este documento que, si está mal, sale mal en una factura.

> **Por qué lo necesitamos:** la tasa la hereda el documento de la sucursal, no del código
> postal del cliente.
> **Qué se rompe sin él:** hay sucursales facturando al 8 % porque alguien dedujo la tasa del
> nombre de la ciudad. No sabemos cuáles son correctas.

Mientras no llegue, la plataforma **no cambia ninguna tasa**: cobra lo mismo que hoy y avisa
en pantalla que ese 8 % está inferido. Rellenar el hueco a ojo —quitar `CABOS` de la lista—
sería el mismo error con signo contrario.

---

## 5. Una pregunta para el área de Bordado, no para Sistemas

**Pregunta: ¿qué telas admiten qué técnica de puntada?**

Esta no la puede contestar Sistemas, y ya lo comprobamos: **no existe como regla en ninguna
tabla del ERP.** Lo que hay es una columna. `pvuTipoTela` tiene un `Id_TipoLogo` por renglón,
y la pantalla filtra la tabla por esa columna. Con bordado normal aparecen muchas telas; con
bordado dry aparecen seis artículos. No hay ninguna regla escrita que justifique la
diferencia: hay filas cargadas y filas no cargadas. Puede ser una restricción física real, o
puede ser una tabla que nunca se terminó de llenar.

Eso solo lo sabe quien borda. Para resolverlo en una reunión corta, bastan tres preguntas:

1. **¿En qué telas NO se puede bordar dry action, y por qué?** ¿Se rompe la tela, se deforma
   la puntada, o simplemente nunca se cargaron esas filas?
2. **Lo mismo para aplicación, impreso DTF y vinil:** ¿qué tela queda fuera y por qué motivo
   físico?
3. **Si hoy alguien pide una técnica sobre una tela que no está en la lista, ¿qué pasa?**
   ¿Se rechaza, se hace de todos modos, o se manda a preguntar?

De la única técnica con restricción escrita de verdad en el ERP sí tenemos respuesta:
aplicación (`Id_TipoLogo = 2`) obliga camisa, blusa u overol y excluye las regiones Manga,
Cuello y Bastilla. Esa sí es una regla. Las demás hay que preguntarlas.

> **Por qué importa:** hoy se elige bordado dry casi siempre porque es la técnica que cubre
> más prendas; con otra técnica habría que digitalizar logotipos adicionales, a $160 cada uno.
> Si la restricción no es física, quitarla no pelea contra ninguna regla del ERP y le abre
> opciones al cliente. Si sí es física, hay que respetarla y decirla en pantalla.
> **Qué se rompe sin la respuesta:** la lista de telas se ofrece a medias y nadie sabe si eso
> está bien o mal.

---

## El historial de puntadas · esto NO llena un hueco, abre una capacidad

**Hallazgo del 2026-09-24.** UNITAM ya tiene su propia base de puntadas reales, y nadie la
está usando fuera de los reportes de pago.

```sql
-- NT-ventas/BD/Stored Procedures/Spu_BordadosCtdPed.sql:65-74
SELECT A.Pedido, B.descripcion AS Maquina, D.nombre AS Operario,
       Cve_logo, Cantidad, Puntadas, Fecha, cabezas, posicion, c.linea
FROM UNITAMCB..PKV_LOGOS A
```

Una fila por logotipo bordado, con su **número real de puntadas**, su máquina, su operario,
su posición, su línea y cuántas cabezas. No es una estimación: es lo que de verdad salió de
las máquinas.

**Lo que se pide:** un volcado de `UNITAMCB..PKV_LOGOS` —o al menos `Cve_logo`, `Puntadas`,
`posicion`, `cabezas` y `Fecha`— cruzable con el tamaño y la técnica de cada logotipo.

**Para qué sirve, en concreto:**

- **Cotizar por puntada** con los números de estas máquinas, no con el promedio de la
  industria (~194 puntadas por cm² de relleno) que anda en la documentación de fuera.
- **Prometer tiempos que se cumplan.** Hoy la fecha se promete sin saber cuánto tarda de
  verdad ese logotipo en esa posición.
- **Saber antes de aceptar** si un pedido cabe en el cupo del día, que es justo lo que hoy
  hace que Super Fast se caiga en silencio.

**Sin esto** el estimador de puntadas sale de una constante de la industria y hay que
marcarlo «estimado» para siempre. Con esto, sale de la propia producción de UNITAM.

> **Pregunta suelta, honesta:** en `Spu_BordadosCtdPed.sql:58` hay un filtro `Punt < 1000` en
> el cálculo de pagos. Algo distingue a los logotipos de menos de mil puntadas y no sabemos
> qué. Conviene preguntarlo antes de usar esa tabla para cotizar.

---

## Resumen de una línea

| Prioridad | Qué                                                         | A quién                            |
| --------- | ----------------------------------------------------------- | ---------------------------------- |
| 1         | Posiciones de bordado de todos los tipos de prenda          | Sistemas                           |
| 2         | Mapa oficial sucursal → tasa de IVA                         | Sistemas                           |
| 3         | Volcado de `UNITAMCB..PKV_LOGOS` (puntadas reales)          | Sistemas                           |
| 4         | `sp_helptext 'dbo.fncTelaPrincipal'` y el catálogo de telas | Sistemas                           |
| 5         | Un valor de color para las claves de `sol_gck00160`         | nadie lo tiene: hay que producirlo |
| 6         | Los 25 catálogos de la sección 3, por orden                 | Sistemas                           |
| 7         | Telas × técnica de puntada                                  | Bordado                            |
| 8         | La carta de hilos Iris (`.TCH`) de su Wilcom                | Diseño                             |

---

## 2026-10-08 · Cambios exactos a `Usp_InsPedidoPv`

La plataforma ya arma el JSON completo para `Usp_InsPedidoPv` (`src/lib/erp/pedido-pv/armar.ts`) y lo muestra en
«Simular envío al punto de venta»; **no envía nada**. Líneas según la definición viva leída el 2026-10-08
(`OBJECT_DEFINITION`, copia en `docs/erp/Usp_InsPedidoPv.vivo.sql`). La matriz de las 68 columnas de Diego y el
estado vivo de cada bloque están en el panel local (`npm run panel`, sección «Pedido al NT»).

| # | Línea(s) | Hoy | Cambio pedido | Por qué |
|---|----------|-----|---------------|---------|
| 1 | 130–242 (bloques 2.1 a 2.6) | Comentados: el SP sólo da de alta logotipos | Descomentar 2.1 `pvpedidos`, 2.2 `pvpedobserv`, 2.3 `pvpedmod`, 2.4 `pvPedKitLog`, 2.5 `pvpednombre`, 2.6 `pvpeddigit`, y declarar `@id_pedido` (hoy se usa en `SET @id_pedido = SCOPE_IDENTITY()` sin `DECLARE`) | Sin eso, el pedido no se inserta |
| 2 | 181, 200, 222, 239 | `cve_sucursal VARCHAR(5)` | `VARCHAR(15)` (como `@CveSucursal`, que es 30) | «PRUEBAS» se trunca a «PRUEB» y el renglón queda en otra sucursal |
| 3 | 65–66 | `ancho`/`alto DECIMAL(10,2)` | `VARCHAR(15)` (la columna real de `pvcatlogotipos` es texto) | La plataforma manda la medida como la escribe el NT; el DECIMAL la reformatea |
| 4 | 102 | `'--#-- ' + ' CAPTURADO: PVIA '` | `'--#-- ' + <obs del JSON> + ' CAPTURADO: PVIA ' + CONVERT(VARCHAR, GETDATE(), 103)` (o la fecha que use `Spu_SolLogInsertaNvoLog`) | La observación del logotipo se pierde y no queda fecha de captura |
| 5 | 193–211 (2.4) | `cve_logotipo = m.cve_logotipo` (clave del logo NUEVO) y `JOIN @mapLogos` | Separar: columna `logo` = clave del logotipo (de `@mapLogos` si viene `ref_logo`, o la llave `logo` del JSON si es EXISTENTE) y `cve_logotipo` = la clave de tamaño `LG00xx` que manda el JSON. Cambiar el `JOIN` por `LEFT JOIN @mapLogos` con `COALESCE(m.cve_logotipo, k.logo)` | En el NT `pvPedKitLog.logo` es el logotipo y `cve_logotipo` el tamaño; hoy un logotipo existente se descarta en silencio |
| 6 | 2.3, 2.4, 2.5 | Sin `num_part` | Agregar `num_part INT '$.num_part'` a `pvpedmod`, `pvPedKitLog` y `pvpednombre` (o numerarlo en el SP por partida) | Sin `num_part` no se ligan la prenda, su bordado y su texto |
| 7 | 2.3 | `talla VARCHAR(10)` sin regla para servicios | Confirmar qué talla espera la partida `DIGITALIZACION` (el NT parte el SKU en clave 13 + talla 2, `spu_Pedidos_Ins_Upd.sql:244-245`) | Hoy la plataforma la manda vacía y queda pendiente |
| 8 | 53–60 | `fechagen = GETDATE()`, sin `FechaIniVig` ni `OpcionTamano` | Llenar `FechaIniVig` y `OpcionTamano` como lo hace `Spu_SolLogInsertaNvoLog` | El logotipo dado de alta por el SP debe quedar igual que uno del NT |

Cargos express y recorte de manga: en `IV00101` no hay artículo de servicio que los nombre (consultado 2026-10-08);
los `ARR*` (`PT_CONCEPT`) son otros arreglos. Si Sistemas quiere que viajen, necesita darlos de alta con su precio en
`IV00108`; mientras tanto la plataforma los deja como pendiente y no inventa SKU.

## 2026-10-08 (2) — hallazgos de la auditoría de conexión

Detalle columna por columna en `docs/erp/REPORTE-CONEXION-ERP-2026-10-08.md` (§2 y §4). Lo que ya
está pedido en la tabla de arriba se cita por su número y no se repite.

| # | Qué | Cambio pedido | Por qué |
|---|-----|---------------|---------|
| 9 | Bloques 2.1–2.6 (amplía el #1) | **Reescribirlos, no sólo descomentarlos.** `id_pedido` no existe en ninguna tabla del pedido: el pedido se identifica con `serie` + `folio`, tomados del consecutivo tipo `P` de `pvcatsucfolio` (PRUEBAS va en PB-10547), como lo hace el NT. Quitar `@id_pedido` / `SCOPE_IDENTITY()` | Aunque se descomenten, los INSERT truenan por columna inexistente |
| 10 | 2.6 `pvpeddigit` | Insertar la clave del logotipo en la columna **`logo`** (la real); `ref_logo` y `cve_logotipo` no existen en esa tabla | Hoy el bloque escribe en columnas que no existen |
| 11 | `num_part` | Ya pedido en el **#6**; se confirma como bloqueo: sin él no se liga prenda ↔ bordado ↔ texto | — |
| 12 | 2.4 `pvPedKitLog` | Ya pedido en el **#5** (`logo` = clave del logotipo, `cve_logotipo` = LG00xx, `LEFT JOIN`); verificado contra un registro real: `logo` = GL6829A, `cve_logotipo` = LG001A | — |
| 13 | La imagen del logotipo | (a) URL y autenticación del servicio interno **«Logotipos»** (`SRest.ObtieneURl`, `AccionesLogotipos.cs:151-163`), alcanzable desde el túnel/bridge, o permiso de escritura en la carpeta `<sucursal>\<cve_logo>.jpg`; y (b) que el SP **devuelva el mapa completo `ref_logo → cve_logotipo`** (hoy sólo la primera y la última clave). Alternativa más segura: que el SP reciba el **JPG en base64** y Sistemas lo escriba dentro de la misma transacción, como mostrador | Hoy la imagen no llega por ningún camino: PB366/PB368 quedaron sin imagen. La plataforma ya produce el JPG (opaco sobre blanco, lado mayor 350 px) |
| 14 | `cve_sucursal VARCHAR(5)` | Ya pedido en el **#2** | — |
| 15 | 2.1 `pvpedidos` (encabezado) | Que el SP llene `fechaent`, `status`, `fechagen`, `tipo_cte`, `cve_iva`, `ivaincluido`, `comentario` (y decidir `contacto`, `ord_compra`, `origen`, `TipoPed`): ni viajan en el JSON ni los pone el SP. Sistemas/Diego deciden cuáles pone el SP y cuáles manda la plataforma | El pedido quedaría sin fecha de entrega ni estatus |
| 16 | 2.2 `pvpedobserv` | Hacer el INSERT **sólo si viene domicilio** (con «recoger en sucursal» el JSON manda `null`) e incluir las observaciones del pedido | Como está, insertaría un renglón vacío |
| 17 | 2.5 `pvpednombre` | Declarar `nombre`/`texto3` como `VARCHAR(50)` en el WITH (hoy 100). La tabla real es `varchar(50)` en las tres columnas (INFORMATION_SCHEMA, 2026-10-08); **la plataforma ya topa a 50** y lo que pase queda pendiente de captura, sin recortar | Un texto de 51+ truena la transacción |
| 18 | Cobro del texto bordado y de las cintas | Indicar en qué renglón viaja su precio: `pvpednombre` no tiene columna de precio y hoy sólo se cobra dentro del subtotal | El cobro no queda ligado a ningún renglón del pedido |
| 19 | Menores del logotipo | Ya pedidos en el **#3** (ancho/alto como texto), **#4** (observación con fecha) y **#8** (`FechaIniVig`/`OpcionTamano`) | — |

## 2026-10-08 (3) — copiar los bloques del pedido web

**Propuesta:** en vez de reescribir a mano los bloques 2.1–2.6 de `Usp_InsPedidoPv`, copiarlos de
`spu_Pedidos_PersonalizadoWeb_Crear`, que **ya hace todo eso bien y está en uso diario** (último
pedido WE-14554, el 2026-10-08; 15,435 pedidos desde 2019). Definición viva copiada tal cual en
`docs/erp/spu_Pedidos_PersonalizadoWeb_Crear.vivo.sql`; las líneas de abajo son de esa copia
(«web:N»). `spu_Pedidos_PersonalizadoWeb_Crear2` es una copia de depuración con los INSERT
comentados: **no sirve** de plantilla. Análisis completo en
`conocimiento/negocio/transacciones-del-pedido.md` §1b y §3 (W1–W9). Esto resuelve los #1, #5,
#6, #9, #10, #12, #15 y #16 de arriba.

### Qué resuelve cada bloque

| Bloque de `Usp_InsPedidoPv` | Lo roto hoy | Cómo lo hace el SP web | Líneas web |
|---|---|---|---|
| Todo el pedido | `@id_pedido` inexistente (#9) | El pedido es `cve_sucursal` + `serie` + `folio`: serie de `pvcatsucfolio` tipo `'P'`, folio a 15 dígitos con ceros, y al final `UPDATE pvcatsucfolio` tipo `'P'`. **Idempotencia:** si `pvpedidos(sucursal, serie, folio)` ya existe, no inserta nada y regresa Error 200 | web:29-34, :42-44, :191, :653, :700-710 |
| 2.1 `pvpedidos` | Sin `fechaent`, `status`, `fechagen`, `tipo_cte`, `cve_iva`, `ivaincluido` (#15) | `status = 'B'`, `tipo_cte = 'N'`, `fechagen = GETDATE()`, `fechaent = DOCDATE + 3 días`, `cve_iva`, `ivaincluido = 'N'`, `plazo = 'CONTADO'`, `cve_lp = 'MENUDEO'`, `cve_entrega = '01'`, `anio`, `numero` | web:293-337 (`status` :302, `fechaent` :335) |
| 2.2 `pvpedobserv` | Renglón vacío con «recoger en sucursal» (#16) | Un INSERT cuyo contenido es condicional: con `ShipToName` (sucursal de recolección) escribe la dirección de la sucursal, `Id_Paqueteria = 3` y `Sucursal`; si no, arma la dirección de envío completa | web:537-584 (CASE :544-566, :578-579) |
| 2.3 `pvpedmod` | Sin `num_part` (#6) | `num_part` = `DENSE_RANK` por artículo y renglón, con formato `000`; `clave` = SKU[1..13], `talla` = [14..15]; la `DIGITALIZACION` se agrupa en una sola partida | web:47-50, :96-107 (FORMAT :98), :347-377, :380-410 |
| 2.4 `pvPedKitLog` | La clave del logo va en `cve_logotipo` y los logos existentes se pierden (#5, #12) | **`logo` = clave del logotipo** (`LOGO_ID`), **`cve_logotipo` = clave de tamaño `LG00xx`**, `num_part` = el de la prenda, `cve_gpo_gp` = clase de la prenda (`IV00101.ITMCLSCD`); entra **todo** elemento imagen, nuevo o existente | web:413-456 (`logo` :429, `cve_logotipo` :430) |
| 2.5 `pvpednombre` / `pvpednommod` | Sin `num_part` ni liga con la prenda | `num_part` del texto con formato `0000`; `pvpednommod.kit` = partida de la prenda, con `clave`, `talla` y `cve_posic`; y un renglón en `pvPedKitLog` con **`logo = cve_logotipo = 'LG006A'`** y `ruta = '1'` para cobrar el texto | web:103, :129-181, :459-477, :479-493, :495-534 (LG006A :512-513) |
| 2.6 `pvpeddigit` | Escribe en `ref_logo`/`cve_logotipo`, que no existen (#10) | Inserta en la columna real **`logo`**, un renglón por logotipo nuevo | web:587-598 |
| Transacción | — | `SET XACT_ABORT ON`, `BEGIN TRAN`, `TRY/CATCH`; el CATCH regresa `Error`/`Mensaje` con la línea y hace `ROLLBACK` | web:185-189, :712-722 |

### Qué cambiar al copiarlos (no copiar a ciegas)

1. **Sucursal y agente del JSON**, no fijos. El web usa `WEBVTALINEA`/`WEBVTALINEA2` (web:7):
   aquí `cve_sucursal`, `agente` y `qgenera` salen de `general` del JSON (hoy PRUEBAS / JBARRIOS).
   Y `cve_sucursal` como `VARCHAR(15)` (#2).
2. **Folio del pedido tomado por el SP, no del llamador.** El web toma el número de `SOPNUMBE`
   (web:37-39) porque Magento ya lo trae; la plataforma no tiene folio. Tomarlo de
   `pvcatsucfolio` tipo `'P'` con `consecutivo + 1` y `WITH (UPDLOCK, HOLDLOCK)`, igual que el
   bloque `'L'` que ya está vivo en `Usp_InsPedidoPv` (líneas 34-39 de `Usp_InsPedidoPv.vivo.sql`),
   y conservar la idempotencia (web:191) contra un reenvío.
3. **Posición exacta del JSON, sin traducir.** El web traduce la posición del diseñador web con
   `pvcatPosicionesWebVtaLinea` (web:120-126, :167-171, :239, :446-454, :529-533). **No copiar
   esos JOIN:** la plataforma ya manda `cve_posic`, `cve_linea` y `cve_sublinea` exactos del
   catálogo del ERP para la prenda y la técnica; van directo a `pvPedKitLog` y `pvpednommod`.
4. **Claves de logotipo del folio `'L'` de la sucursal**, como ya hace hoy `Usp_InsPedidoPv`
   (`@mapLogos`). No copiar el esquema del web en que la clave la trae el llamador («WL» + número,
   web:111-112, :183, :193-197).
5. **Tamaño Chico / Mediano / Grande del JSON.** El web sólo conoce `Chico` o `Grande` (web:224) y
   saca `cve_tamano`/`codigo_digit` de `pvcatPosicionesWebVtaLinea` (web:227-228, :239). Aquí
   `tamano`, `cve_tamano` (LG001A/C/B) y `codigo_digit` vienen en el JSON, ya derivados como en
   mostrador.
6. **IVA 16 %.** El web calcula `.8` (80 %) para la tasa de 8 % (web:340, :358). Para la
   plataforma el IVA es 16 % fijo en todas las sucursales (orden de Diego, 2026-10-06) y los montos
   ya vienen calculados por el servidor; no copiar ese `CASE`.
7. **Devolver el mapa completo de logotipos nuevos.** Como el SELECT final del web
   (web:690-698: `ClaveLogotipo, LOGOURL, LOGODESCRIPTION, LOGO_ID`, «la clave será utilizada por
   la aplicación para la subida de los archivos»), que `Usp_InsPedidoPv` regrese **un renglón por
   logotipo: `ref_logo → cve_logo`**, no sólo la primera y la última clave (#13b). Más un SELECT
   con `serie`, `folio` y `Pedido`, como web:677-688.
8. **Lo que el web no hace y aquí sí hace falta:** `pvcatlogohil` (hilos) y la observación del
   logotipo con fecha (#4) siguen como están en el bloque vivo de `Usp_InsPedidoPv`; los datos
   fiscales (`ADDV_DATOSFISCALESWEB`, web:601-624) y los pagos no aplican a este alcance.

### Pregunta adicional: la imagen

Dato de Diego (2026-10-08): la imagen del logotipo se sube al servicio PHP
**`http://172.16.0.17/ServiciosPHP/SolicitudLogotipos.php`**. Para conectarlo necesitamos:

1. **Campos** que recibe: ¿son los mismos del POST multipart de mostrador (`fileToUpload`,
   `Sucursal`, `sucursalLogo`, `NombreLogo`, `logosOriginal`; `AccionesLogotipos.cs:151-163`)?
   ¿Qué formato y tamaño de JPG espera, y qué responde en éxito y en error?
2. **Autenticación:** ¿pide usuario, token o sólo que la llamada venga de la red interna?
3. **Alcance:** ¿la plataforma puede llamarlo **desde el bridge** (que vive en la red interna,
   detrás del túnel), o hay firewall entre ese equipo y 172.16.0.17?
4. **¿Es el mismo servicio que usa la venta web para `LOGOURL`?** El SP web devuelve `LOGOURL` y
   la clave de cada logo nuevo para que la aplicación suba el archivo (web:690-698); si es el
   mismo, la plataforma replica ese paso tal cual con el mapa del punto 7.
