# Las reglas no escritas del ERP

**Mapa para la mesa directiva** · 16 de septiembre de 2026 · commit `fd18f41`

---

## Cómo leer este documento

UNITAM opera con un ERP de escritorio que lleva años funcionando. Dentro de ese sistema hay
cientos de reglas de negocio que **nadie escribió en un manual**: viven en el código, se
aplican todos los días, y la única forma de conocerlas fue leer el código fuente línea por
línea.

Este documento es ese mapa. Cada regla trae cuatro cosas:

| Columna                                 | Qué significa                                                                        |
| --------------------------------------- | ------------------------------------------------------------------------------------ |
| **Regla**                               | Qué hace el sistema                                                                  |
| **Qué produce / qué se rompe sin ella** | La consecuencia real en el negocio. Es el argumento de por qué la regla existe       |
| **Dónde está escrita**                  | El archivo y la línea del ERP donde vive. Verificable                                |
| **Verificada aquí**                     | Si la plataforma nueva ya la reproduce y tiene una prueba automática que lo confirma |

### Una advertencia que hay que leer antes que nada

**Falta la columna más importante: quién decidió cada regla.**

Estas reglas se extrajeron leyendo código, no entrevistando a las personas que las
decidieron. Sabemos exactamente qué hace `UscPosicionesEdit.cs:583` y qué se rompe sin eso.
No sabemos quién decidió que fuera así, ni cuándo, ni si esa persona sigue en la empresa, ni
si la razón que la motivó sigue siendo cierta.

Esa columna se deja **explícitamente vacía en lugar de rellenarla a ojo**, y es la razón
principal por la que este documento va a una mesa directiva: hay reglas que probablemente
ya nadie defiende, y se están replicando únicamente porque el código las tiene.

La sección 8 lista las que más urge preguntar.

---

## 1. El panorama en números

### Cómo se levantó el mapa

| Fuente                                                                        | Qué aportó                                                                                                                       |
| ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Lectura directa del código fuente del ERP (SVN `UnitamCode`, grupo de ventas) | 169 reglas extraídas, **27 refutadas** por una pasada de verificación que volvió a abrir el archivo citado → **142 confirmadas** |
| Entrevistas de proceso con colaboradoras de mostrador (2026-09-11)            | 22 reglas de operación real que no están en ningún código                                                                        |
| Análisis de catálogos reales de producción                                    | 9,548 reglas de posición × talla, 442 SKUs, 26,859 logotipos                                                                     |

### Dónde está cada regla hoy

| Estado                                                          |   Cuántas |
| --------------------------------------------------------------- | --------: |
| Reglas confirmadas leyendo el ERP                               |   **142** |
| De ellas, ya implementadas y verificadas en la plataforma nueva |    **70** |
| Reglas codificadas en la plataforma, con su cita del ERP        |   **167** |
| Aserciones automáticas que las verifican                        | **2,179** |
| Pruebas de flujo completo                                       |    **80** |

> Las 167 codificadas son más que las 142 confirmadas porque incluyen reglas que salieron
> del análisis de catálogos reales y de las entrevistas de proceso, no sólo de leer código.

### Por módulo del ERP

| Módulo             | Reglas confirmadas |
| ------------------ | -----------------: |
| Clientes           |                 19 |
| Facturas           |                 19 |
| SolicitudLogotipos |                 18 |
| EntregaPedidos     |                 14 |
| Pedidos            |                 13 |
| Cotizaciones       |                 13 |
| AutorizarLogos     |                 12 |
| Bordados           |                 12 |
| ConsultaPedido     |                 11 |
| Precios            |                 11 |

### Por área de negocio, en la plataforma nueva

| Área                            | Reglas |
| ------------------------------- | -----: |
| Posiciones y medidas de bordado |     40 |
| Precios e IVA                   |     33 |
| Pedido, cotización y cierre     |     33 |
| Logotipos e hilos               |     27 |
| Clientes y SAT                  |     11 |
| Impresión                       |      9 |
| Autorizaciones                  |      8 |
| Existencia                      |      5 |
| Gobernanza de datos             |      1 |

---

## 2. Posiciones y medidas de bordado

**Por qué esta área va primero:** aquí vive el dinero. El precio de un logotipo no depende
del logotipo — depende de **dónde** se pone, en **qué talla** y en **qué modelo**. De 547
combinaciones reales del catálogo, 432 sólo admiten logotipo Chico y 115 Grande. La misma
imagen puede costar hasta **2.87 veces más** según dónde se coloque.

| Regla                                                                                                                         | Qué produce / qué se rompe sin ella                                                                                                                    | Dónde está escrita                             | Verificada                             |
| ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------- | -------------------------------------- |
| Cinco aros conocidos (5.5 / 8.5 / 11 / 13 / 28 cm), cada uno con su holgura en píxeles por centímetro                         | Un aro desconocido devuelve holgura 0 y el cálculo divide entre cero **sin avisar**: sale una medida creíble y falsa                                   | `ManualMedidasEditor.cs:1351-1356`             | Sí                                     |
| La medida se **trunca** a un decimal, nunca se redondea hacia arriba                                                          | Redondear hacia arriba agranda el bordado una décima que nadie midió, y una décima de más es justo lo que hace que no entre en el bolsillo             | `ManualMedidasEditor.cs:1028-1042`             | Sí                                     |
| Ancho y alto = (coordenada final − inicial) ÷ holgura del aro                                                                 | Es el puente entre los píxeles que se dibujan y los centímetros que se bordan                                                                          | `ManualMedidasEditor.cs:1335-1347`             | Sí                                     |
| El aro lo decide **la posición**, no el tamaño del arte: pecho topa en 13 cm, manga en 11                                     | Una foto grande se montaba en el aro de 28 cm, que sobre un pecho **no existe físicamente**. Se cotizaba, se cobraba, y el área de bordado lo devolvía | Catálogo real de 131 posiciones                | Sí                                     |
| El aro sale del **mínimo** de los aros de las posiciones elegidas                                                             | Sin esa mitad de la regla, el bordado se va al bastidor más grande que quepa en el arte y no en la prenda                                              | `listArosPosc.Min()`                           | Sí                                     |
| Contra un aro se compara el **lado mayor**, no ancho y alto por separado                                                      | Un círculo no distingue ancho de alto                                                                                                                  | `ManualMedidasEditor.cs:684-713`               | Sí                                     |
| El aro de 28 cm **no es un círculo**: es un rectángulo redondeado, más angosto de alto                                        | Tratarlo como círculo rechaza logotipos que sí caben                                                                                                   | `ManualMedidasEditor.cs:1424-1429`             | Sí                                     |
| El máximo está tabulado **talla por talla**, en dos escalas paralelas (numérica y alfa)                                       | Un logotipo que cabe en talla G y no en CH se levanta igual, se borda, y la prenda chica sale con el logotipo montado sobre la costura                 | `MedidasPosicItem.cs:73-100`                   | Sí                                     |
| La columna "Ancho" del ERP a veces guarda un **diámetro de aro**, no centímetros. Hay cuatro modos de medida distintos        | Leer esa celda como centímetros da un número creíble y falso que se escribe en el pedido                                                               | `MedidasPosicItem.cs:73-100`                   | Sí                                     |
| Impreso DTF (sublínea 05) y Vinil Reflejante (09) **no aceptan medida en diámetro**: se prensan, no se bordan                 | No hay bastidor que montar                                                                                                                             | `UscPosicionesEdit.cs:583-591`                 | Sí                                     |
| Máximo 5 posiciones marcadas como "principales" por prenda y región                                                           | —                                                                                                                                                      | `UscPosicionesEdit.cs:1165-1176`               | Sí                                     |
| Unitalla es **excluyente**: no puede coexistir con otras tallas                                                               | —                                                                                                                                                      | `PosicionEditEditor.cs:236-247`                | Sí                                     |
| El ajuste **nunca amplía** el arte, sólo reduce                                                                               | El ERP marca por exceso, nunca por defecto. Agrandar sería decidir por el cliente algo que no pidió                                                    | `Spu_ValMedLogoXPedido.sql`                    | Sí                                     |
| Cambiar, pegar, cortar o eliminar la imagen **borra todo el manual de medidas** si ya hay posiciones capturadas               | Las coordenadas viejas sobreviven sobre una imagen nueva: un ancho de 8.4 cm heredado de otro arte, que nadie va a sospechar                           | `AccionesLogotipos.cs:661, 704, 742, 787, 816` | Sí                                     |
| Tope de puntos del contorno, que viene de un parámetro del sistema                                                            | —                                                                                                                                                      | `UscCalculaMedidas.cs:254`                     | Parcial — falta el valor del parámetro |
| El texto bordado se mide **letra por letra** según el catálogo de anchos de cada tipo de letra, más los espacios entre letras | Un texto con una letra que la máquina no borda se cobra, se manda a producción y regresa                                                               | `UscGridPedidosAdv.cs:1031-1097`               | Sí                                     |
| El catálogo de hilos que admite una prenda se consulta por **SKU sin talla** (13 caracteres, no 15)                           | Buscar con el SKU completo no encuentra nada: parecería que la prenda no admite ningún color                                                           | `UscCatProdHEdit.cs:94-101`                    | Sí                                     |
| La misma posición **no puede ocuparse dos veces** en una partida                                                              | Dos logotipos encimados en el mismo lugar se mandan a producción y se pierde la prenda                                                                 | `PedidoItem.cs:1020-1032`                      | Sí                                     |
| El relieve 3D se **deduce** de la especificación de la posición elegida, nunca se pregunta                                    | Preguntarlo permite equivocarse en un precio (gorra 3D contra gorra normal)                                                                            | `ManualMedidasEditor.cs:230-245`               | Sí                                     |
| Bordado 3D exige **mínimo 10 piezas** del mismo logotipo en todo el pedido                                                    | Producción no monta el bastidor de foam por menos de 10 piezas                                                                                         | `EditorPedido.cs:3239-3259`                    | Sí                                     |

---

## 3. Precios e IVA

**Por qué esta área importa:** casi todas estas reglas son dinero cobrado de más o de menos,
en cada pedido, todos los días.

| Regla                                                                                                                                                             | Qué produce / qué se rompe sin ella                                                               | Dónde está escrita                                  | Verificada |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | --------------------------------------------------- | ---------- |
| **El IVA no es 16 % fijo.** Hay dos tasas reales: 16 % nacional y 8 % en región fronteriza, según la sucursal                                                     | Cobrar 16 % en frontera factura de más al cliente                                                 | 264,070 renglones reales del ERP                    | Sí         |
| **No hay un precio por prenda.** El precio es lista × SKU × talla, por **tramos** de talla                                                                        | Las tallas extendidas cuestan más en 98 de 128 combinaciones. Un precio fijo por modelo cobra mal | Lista de Precios OFICIAL                            | Sí         |
| La clave del artículo de bordado la decide **el catálogo del ERP**, no la descripción de la lista de precios                                                      | "2 LOGOTIPO BORDADO CHICO" se leía como Bordado/Chico y cobraba **$48.28 en vez de $38.79**       | Hallazgo del 15/09/2026                             | Sí         |
| La clave de precio se filtra por la **primera letra** del nombre de la técnica. "Pin" usa 'N' porque 'P' ya es Parche                                             | Tres técnicas de bordado comparten la letra 'B', y por tanto comparten precio                     | `Spu_SolLogObtieneTamanoLogo`                       | Sí         |
| Con una sola clave candidata se pone sola; **con varias se pregunta**, nunca se elige la primera ni la más barata                                                 | Elegir la primera cobraba Bordado Mediano al precio de Chico en cada pedido                       | `AccionesLogotipos.cs:1361-1367`                    | Sí         |
| El tamaño (Chico/Mediano/Grande/Extra Grande) se **deriva** del lado mayor, nunca se captura a mano                                                               | —                                                                                                 | `ManualMedidasEditor.cs:1828-1899`                  | Sí         |
| Topes por tamaño: Chico ≤ 13×13 · Mediano Razón Social 23×4 · Mediano Logo pecho/espalda 20×20 · Vinil Extra Grande 27–60 × 0–2.54                                | —                                                                                                 | `AccionesLogotipos.cs:3018-3184`                    | Sí         |
| El bordado **sube el precio de la prenda**; no es un renglón aparte                                                                                               | Cobrarlo aparte da el mismo total en papel pero un pedido que el ERP rechaza                      | `PedidoItem.cs:825-844`                             | Sí         |
| La lista de precios del bordado se elige con **tres reglas propias** (prendas dañadas → DISTRIBUID; si no, la del cliente; si no, MENUDEO), nunca la de la prenda | Usar la lista de la prenda cobra de menos a menudeo y de más a distribuidor                       | `UscLogotipoEdit.cs:805-841`                        | Sí         |
| Redondeo `decimal.Round` **al par**, IVA a 4 decimales y precio a 2                                                                                               | Un redondeo distinto no cuadra centavo a centavo contra el ERP                                    | `PedidoItemPersonalizacion.cs:111-156`              | Sí         |
| La digitalización se cobra **una vez por tamaño de logotipo en todo el pedido**, no por partida                                                                   | Cobrar por partida cobraba 5 veces el mismo logotipo puesto en 5 prendas                          | Proceso de mostrador, 11/09/2026                    | Sí         |
| La digitalización se cobra **con IVA**: $137.93 sin IVA son los **$160 exactos** que se dicen en mostrador                                                        | La pantalla mostraba el precio sin IVA como si fuera lo cobrado                                   | Cálculo propio                                      | Sí         |
| Umbral de **$3,000**: arriba se permite anticipo del 50 %; igual o menos se cobra completo                                                                        | —                                                                                                 | Proceso de mostrador                                | Sí         |
| El anticipo **no puede exceder el total**                                                                                                                         | Un apartado mayor al total es dinero cobrado de más que se descubre al cerrar caja                | `UscPedidosEdit.cs:1501-1505`                       | Sí         |
| Cambiar la lista de precio obliga a **volver a preguntar el precio al servidor**, nunca a multiplicar en pantalla                                                 | —                                                                                                 | `EditorVentaMostrador.cs:335-341`                   | Sí         |
| Precio cero en la lista elegida **bloquea la captura**                                                                                                            | La prenda entraba al ticket en $0.00: un pedido firmado con prenda regalada                       | `EditorVentaMostrador.cs:208-224`                   | Sí         |
| El crédito es **excluyente**: borra las demás formas de pago, fuerza método PPD, y entra por el total                                                             | —                                                                                                 | `EditorVentaMostrador.cs:396`, `UscGridPagos.cs:62` | Sí         |
| Una venta con digitalización **no se puede pagar a crédito**                                                                                                      | —                                                                                                 | `UscVentaMostrador.cs:601`                          | Sí         |
| El importe pagado debe ser **exactamente igual** al total                                                                                                         | —                                                                                                 | `UscVentaMostrador.cs:714`                          | Sí         |
| Número de cajas = techo(peso ÷ (límite − peso de la caja)); se cobra **un flete por caja**                                                                        | Sin la cuenta se cobra un flete y salen tres cajas: las otras dos las paga la sucursal            | `EditorPedido.cs:478-498`                           | Sí         |
| El servicio de Estafeta lo decide **el peso**, no la vendedora (≤2 kg servicio 2, ≤5 kg servicio 3, más servicio 1)                                               | —                                                                                                 | `SelectorTipoServicio.cs:11-28`                     | Sí         |

---

## 4. Logotipos e hilos

| Regla                                                                                                                                      | Qué produce / qué se rompe sin ella                                                                                                              | Dónde está escrita                                     | Verificada |
| ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------ | ---------- |
| Un logotipo admite **máximo 12 colores** de hilo distintos, y no se repite color                                                           | Al intentar el 13, el sistema lo rechaza                                                                                                         | `AccionesLogotipos.cs:46, 1511`                        | Sí         |
| El logotipo es **de la sucursal que lo dio de alta**; no se puede usar en un pedido de otra                                                | La ponchada está montada en la máquina de esa sucursal: aquí no se puede bordar, y nadie se entera hasta producción                              | `UscLogotipoEdit.cs:724-727`                           | Sí         |
| La **clave del logotipo la asigna el servidor** (serie + consecutivo), nunca el cliente                                                    | Inventar la clave rompe la trazabilidad del expediente y el nombre del archivo de imagen                                                         | `Spu_SolLogInsertaNvoLog`                              | Sí         |
| El alta **no se confirma al insertar**: el compromiso ocurre dentro de la subida de la imagen. Alta e imagen son una sola operación        | Si la imagen no llega, el logotipo recién creado debe deshacerse                                                                                 | Contrato del procedimiento                             | Sí         |
| El XML de posiciones debe usar los **nombres de atributo exactos** que lee el procedimiento                                                | Un nombre mal escrito **no da error**: da cero renglones de posición en silencio. El logotipo queda sin decir dónde va                           | `spu_GuardaPosicionesSolicitudLogotipo_Ins.sql:70-104` | Sí         |
| `varchar(n)` **trunca en silencio**; un atributo ausente entra como NULL sin avisar                                                        | El logotipo queda mal escrito para siempre y nadie ve un error                                                                                   | T-SQL de tres procedimientos                           | Sí         |
| El estado de cobro tiene **tres valores, no dos**: "S" cobrado, "N" pendiente, y **vacío = antiguo** (anterior al cobro de digitalización) | Leerlo como booleano cobra de nuevo algo ya pagado: dinero cobrado de más en caja                                                                | `LogosGeneral.cs:44`                                   | Sí         |
| La bandera `ExistePNG` **está invertida**: cuando es verdadera, el archivo es `.jpg`                                                       | Convención repetida en tres módulos. "Arreglarla" un día rompería 26,859 rutas de archivo                                                        | `LogotipoGridItem.cs:19-23`                            | Sí         |
| Un logotipo está listo para producir **sólo con las tres condiciones a la vez**: contorno = 1, ancho > 0, alto > 0                         | —                                                                                                                                                | `UscGridLogosSinContorno.cs:53-59`                     | Sí         |
| 6,710 de 26,859 claves reales traen una letra final, posible recodificación                                                                | Buscar "FERRETERIA JIMENEZ" da dos renglones idénticos y se borda el equivocado. Se agrupan y se avisa; **no se afirma el porqué sin evidencia** | Análisis del índice real                               | Sí         |
| Sin línea de servicio de digitalización, el pedido **no recibe seguimiento y nadie se entera**                                             | Punto de falla silencioso confirmado en el sistema actual                                                                                        | Proceso de mostrador, 11/09/2026                       | Sí         |
| El modo de autorización (física o remota) se **deduce** de si hay celular o correo; nunca se pregunta                                      | —                                                                                                                                                | Módulo AutorizarLogos                                  | Sí         |
| Un logotipo ya bordado y aprobado antes **se salta la muestra**                                                                            | —                                                                                                                                                | Proceso de mostrador                                   | Sí         |
| Antes de elegir colores hay que tener **tela de muestra** capturada, y su clave debe medir al menos 13 caracteres                          | —                                                                                                                                                | `AccionesLogotipos.cs:1401-1408`                       | Parcial    |
| El corte automático de detección de hilos es **12**, igual que el ERP                                                                      | Un arte con más tonos no se puede dar de alta tal cual                                                                                           | `AccionesLogotipos.cs:46`                              | Sí         |

### Las cuatro reglas de detección de color que corrigen al ERP

Estas **no están en el ERP**. Salieron de reproducir su algoritmo y encontrar que produce
resultados que ninguna máquina puede bordar.

| Regla                                                                                                | Qué corrige                                                                                       |
| ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Dos tonos que difieren menos de ΔE 10 en espacio perceptual son **el mismo hilo**                    | Un logotipo de Netflix —todo rojo— salía con **8 rojos distintos**. Ninguna máquina borda 8 rojos |
| Un tono que ocupa menos del **2 %** del dibujo no es color: es borde y antialiasing                  | Cada frontera del arte se convertía en un hilo aparte                                             |
| Se encoge 2 px la máscara antes de leer color                                                        | Aparecía "Blanco 1005" como si el logotipo llevara un hilo blanco que nadie pidió                 |
| Dos áreas que caen en el mismo hilo son **un área**, no dos                                          | Un logotipo de un solo color pedía 8 veces el mismo cono de hilo                                  |
| La confianza de la sugerencia se mide en espacio **perceptual**, nunca en RGB crudo como hace el ERP | El ERP propuso un naranja (1254) donde iba un rojo (1018). Copiar su métrica copiaría su error    |

> El algoritmo de cuantización del ERP **sí se reprodujo constante por constante**, con sus
> rarezas incluidas, para que cuando la sugerencia no coincida se pueda saber cuál de los dos
> sistemas se equivocó, en vez de volver a elegir a ojo.

---

## 5. Pedido, cotización y cierre

| Regla                                                                                                                                                                                                                     | Qué produce / qué se rompe sin ella                                                 | Dónde está escrita                           | Verificada                                    |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | -------------------------------------------- | --------------------------------------------- |
| No se guarda un pedido sin cliente, sin plazo, sin vendedor y sin al menos una partida. Los errores **se acumulan y se muestran todos juntos**                                                                            | —                                                                                   | `UscPedidosEdit.cs:1467-1528`                | Sí                                            |
| Envío Directo a $99 **no aplica anticipo**: se liquida el total. Y no aplica si el cliente es Distribuidor, o si trae artículos propiedad de cliente o calzado                                                            | —                                                                                   | `UscPedidosEdit.cs:1486-1489`                | No — faltan banderas                          |
| Tope de piezas por talla según los **primeros 11 caracteres** del SKU                                                                                                                                                     | —                                                                                   | `ValidarRestriccionesProducto.cs:42-52`      | No — falta el catálogo de topes               |
| Un pedido no aplica a SuperFast si trae cintas, corte de manga, bordados con tamaño no permitido o artículos propiedad de cliente. **Excepción:** en EJERCITO, RENO y NORTE el propiedad de cliente no descalifica        | —                                                                                   | `EditorPedido.cs:3026-3107`                  | No — falta el catálogo                        |
| SuperFast tiene **tope diario** de bordados y de impresiones                                                                                                                                                              | —                                                                                   | `EditorPedido.cs:3088-3099`                  | No — falta la capacidad diaria                |
| El corte de manga sólo se aplica automáticamente a productos marcados `PermiteMC = 1`. Con `PermiteMC = 2` (línea de oro) se pide confirmación explícita avisando que **no queda bien y no habrá seguimiento de rechazo** | —                                                                                   | `EditorPedido.cs:1490-1511`                  | No — falta la bandera                         |
| **No se puede capturar el texto de un bordado si antes no existe su partida de cobro.** Excepciones: sucursal MATRIZ y renglones de corte de manga                                                                        | El nombre se borda y **no se factura**                                              | `UscGridPedidosAdv.cs:789-836`               | Sí                                            |
| El artículo edición México no acepta cintas, ni logotipos, ni personalización                                                                                                                                             | —                                                                                   | `UscPedidosEdit.cs:914-916`                  | Sí                                            |
| En una misma partida no puede haber **dos cintas en la misma posición**                                                                                                                                                   | —                                                                                   | `PedidoItem.cs:885-896`                      | No — falta el catálogo de posiciones de cinta |
| Cliente y prospecto son **excluyentes**: elegir uno limpia el otro                                                                                                                                                        | —                                                                                   | Módulo Cotizaciones                          | Sí                                            |
| Convertir una cotización en pedido crea un **documento nuevo** con referencia al folio de origen; la cotización sigue existiendo                                                                                          | Transformarla perdería el historial del precio cotizado                             | Módulo Cotizaciones                          | Sí                                            |
| La cotización **nunca se congela**; el pedido sí, en cuanto sale de captura                                                                                                                                               | —                                                                                   | `EditorCotizacion.cs:115-118`                | Sí                                            |
| Duplicar una cotización refresca **sólo los precios que ya eran mayores a cero**                                                                                                                                          | Copiar precios viejos revendería al precio de hace tres meses                       | `ActualizaListaPrecios:266-278`              | Sí                                            |
| Fecha de entrega inválida si está vacía, cae en sábado o domingo, o es anterior a hoy                                                                                                                                     | Se promete una fecha en la que nadie va a entregar                                  | `UscFechaEntregaEdit.cs`                     | Sí                                            |
| La **conformidad del cliente con la fecha** debe quedar registrada, no sólo dicha de viva voz                                                                                                                             | Si el cliente reclama, no hay nada que mostrarle                                    | Proceso de mostrador                         | Sí                                            |
| Un pedido puede tener **varias entregas parciales**, cada una con su lista de prendas                                                                                                                                     | Sin esto nadie puede contestar "qué me falta", y se vuelve a surtir lo ya entregado | `EntregaPedidosRepository.cs:22-51`          | Sí                                            |
| Tope de **10 eventos por tipo** de entrega — es un límite de columnas de la base, **no una regla de negocio**                                                                                                             | El onceavo evento se pierde en silencio                                             | `SurtidoGridItem.cs:17-56`                   | Sí                                            |
| La leyenda legal del apartado se escribe de oficio **sólo si las observaciones quedaron vacías**                                                                                                                          | Un apartado impreso sin leyenda es un pedido que se reclama sin papel de por medio  | `UscComentariosEdit.cs:194-197`              | Sí                                            |
| Para complementar un pedido, la dirección completa debe coincidir, y no se puede complementar un pedido ya enviado a tienda                                                                                               | —                                                                                   | `UscComplementoPedido.cs:131-171`            | No — falta el catálogo de estatus             |
| El tipo de entrega y la paquetería deben **decir lo mismo**: domicilio sin paquetería es un pedido que nadie recoge                                                                                                       | —                                                                                   | `UscCotizacionesEdit.cs:523-527`             | Sí                                            |
| No se genera guía si al pedido le falta surtir, o si tiene complementos sin surtir                                                                                                                                        | La paquetería se lleva lo que hay y lo faltante necesita su propio flete            | `UscGuiasPedidos.cs:347-351`                 | Sí                                            |
| El número de guía se valida contra el **formato de cada paquetería**: Estafeta 22 dígitos, Inbox empieza en 1010, Vencedor en 4106                                                                                        | Una guía mal tecleada falla tres días después, cuando el cliente pregunta           | `UscAsignarGuiasOtrasPaqueterias.cs:205-254` | Sí                                            |
| La cobertura de un código postal se declara **desconocida** cuando no hay respuesta del servidor; nunca se afirma cobertura sin preguntarla                                                                               | Un CP sin cobertura es una guía que se genera, se paga, viaja y regresa             | `Usp_PedidosWeb_ValidaCP`                    | Sí                                            |
| Folio = serie de sucursal (2 caracteres) + consecutivo, máximo 17, siempre mayúsculas                                                                                                                                     | —                                                                                   | Módulo ConsultaPedido                        | Sí                                            |

### La decisión de modelado que hay que entender

**El bordado cuelga del renglón de talla, no de la partida.**

Parece un detalle técnico y es una regla de negocio: distintas tallas de la misma prenda
pueden llevar logotipos distintos. Cinco medianas con IMSS, PEMEX y TELCEL; ocho
extragrandes con Alpura, CFE y Telmex. Es un pedido que entra un martes cualquiera, y un
modelo donde el bordado cuelga de la partida **no puede representarlo** sin duplicar la
prenda.

---

## 6. Clientes, SAT y existencia

| Regla                                                                                                                    | Qué produce / qué se rompe sin ella                                                                                 | Dónde está escrita                        | Verificada  |
| ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- | ----------- |
| **Ocho campos obligatorios** en el orden exacto en que el ERP los revisa; se devuelve la lista completa de faltantes     | —                                                                                                                   | `UscClientesEdit.cs:408-479`              | Sí          |
| Clave de cliente: sólo letras, números y guiones, máximo 15, no se repite                                                | —                                                                                                                   | `UscClientesEdit.cs`                      | Sí          |
| **Un cliente sin vendedor asignado no se guarda. Una factura sin agente tampoco**                                        | Un pedido "terminado" en la tablet se rechaza al llegar al ERP                                                      | `UscClientesEdit.cs:455`                  | Sí          |
| La constancia de situación fiscal: **sólo PDF, máximo 800,000 bytes**                                                    | La foto de la constancia tomada con el celular pesa varias veces más: el rechazo es el caso normal, no la excepción | `UscClientesEdit.cs:656-686`              | Sí          |
| Duplicar un cliente a otra sucursal genera **clave nueva** y borra contacto y calle, pero conserva ciudad, estado y país | Copiar la clave crearía un choque garantizado                                                                       | `EditorClientes.cs:319-345`               | Sí          |
| **El código postal pierde los ceros a la izquierda** al guardarse como número                                            | Un CP como 01000 (Ciudad de México) se guarda como 1000 y la guía sale con un CP que no existe                      | `Spu_PvuClientesDestinosEnvio_Ins.cs:114` | Sí          |
| Editar un cliente desde otra sucursal **se bloquea**: cada sucursal trae su propio esquema de IVA                        | Se cambiarían datos fiscales de una tienda con otro esquema                                                         | `UscClientesEdit.cs:191-194`              | Sí          |
| El correo del cliente **no puede ser interno de UNITAM**                                                                 | La autorización del logotipo se manda a un correo que nadie del cliente contesta                                    | `UscClientesEdit.cs`                      | Sí          |
| RFC genérico de mostrador: `XAXX010101000`                                                                               | —                                                                                                                   | `UscClientesEdit.cs`                      | Sí          |
| El tipo de persona se **deduce del largo del RFC** (12 = moral, 13 = física)                                             | —                                                                                                                   | Catálogo oficial SAT                      | Sí          |
| Un cliente nacido de un prospecto convertido llega con Uso de CFDI S01 y Régimen 616, **"sin efectos fiscales"**         | El cliente nace sin poder recibir factura con efectos fiscales, y se descubre el día que la pide                    | `EditorClientes.cs:236-251`               | Documentado |
| La dirección del cliente y el destino de guía son **dos tablas distintas** con campos distintos                          | La pantalla aceptaba una dirección que el ERP rechaza al recapturarla                                               | `UscDireccionEdit.cs`                     | Documentado |
| **La existencia real son cuatro números**: almacén, tienda, traspaso y existencia física                                 | —                                                                                                                   | `ValidarInventario.cs`                    | Sí          |
| Se valida contra lo **disponible** (existencia − asignado), no contra la existencia bruta                                | Vender contra existencia bruta **vende dos veces la misma prenda**                                                  | `Spu_ExistenciaxSuc`                      | Sí          |
| Tomar mercancía de tienda sólo se permite si la sucursal está liberada                                                   | —                                                                                                                   | `ValidarInventario.Validar()`             | Sí          |
| El campo de cantidad **ni siquiera se abre** si no hay existencia en tienda: puerta cerrada, no validación al guardar    | —                                                                                                                   | `UscConsultaArticulo.cs:282-285`          | Documentado |
| El SKU se parte por **posición fija** (13 + 2 = 15), no por separador                                                    | —                                                                                                                   | `UscConsultaArticulo.cs:149-154`          | Documentado |

---

## 7. Autorizaciones e impresión

| Regla                                                                                                                                 | Qué produce / qué se rompe sin ella                                                                                | Dónde está escrita                      | Verificada         |
| ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | --------------------------------------- | ------------------ |
| La confirmación de autorizar **siempre nombra el logotipo**, nunca es genérica                                                        | En una lista de 30 con miniaturas parecidas, es lo único que distingue cuál se está autorizando                    | `UscAutorizarLogos.cs:529-533`          | Sí                 |
| Autorizar y Forzar **se apagan** al pasar a la pestaña de autorizados                                                                 | Sin eso se vuelve a autorizar lo ya autorizado y **se duplica la orden de bordado**                                | `UscAutorizarLogos.cs:590-603`          | Sí                 |
| La sucursal que firma la autorización es **la del logotipo**, nunca la de sesión ni la del filtro                                     | El ERP mezcla las dos y deja logotipos huérfanos: factura la autorización a una sucursal que no levantó el trabajo | `UscAutorizarLogos.cs:550, 184, 622`    | Sí — **corregido** |
| Forzar autorización exige contraseña validada **por el servidor**. Sin servicio conectado, nunca se da por autorizado                 | Construir un permiso que diga "sí" sería fabricar una autorización que nadie dio                                   | `UscForzarAut.cs:32-37`                 | Sí                 |
| Un descuento requiere el ciclo solicitada → autorizada → generada, con **perfiles distintos** por acción. Por omisión, nadie autoriza | Un descuento sin firma es un faltante de caja con otro nombre                                                      | `UscSolDesctos.cs:47-60`                | Sí                 |
| Un descuento se considera autorizado sólo con estado 102 **y** bitácora firmada                                                       | —                                                                                                                  | `SolDesctoEstItem.cs:11-14`             | Sí                 |
| **No se imprime sin logotipo autorizado** y con estatus distinto de "A"                                                               | Se imprimiría la orden de bordar un arte que el cliente todavía puede rechazar                                     | `UscImpresionPedidos.cs:223-250`        | Documentado        |
| Sólo la impresión real avanza el número de impresión y el código de barras; la vista previa no                                        | Dos papeles idénticos del mismo pedido circulando confunden al taller                                              | `ImpresionPedidosRepository.cs:82-88`   | Documentado        |
| En reimpresión el folio se **rellena con ceros a la izquierda** hasta 15 dígitos                                                      | La trabajadora teclea "123", la base tiene "000000000000123", y el sistema dice "no se encuentra"                  | `UscReimpresionPedidos.cs:111-112`      | Documentado        |
| Las posiciones **más específicas** ("IZQUIERDO CENTRADO") se resaltan antes que las generales ("CENTRADO")                            | Un logotipo "izquierdo centrado" marcado sólo como "centrado" iría al centro del pecho                             | `ImpresionPedidosRepository.cs:517-523` | Documentado        |
| La auditoría exige que el pedido haya **entrado y salido** de cada proceso de retrabajo que declara                                   | Sale mercancía sin haber pasado por el proceso: el cliente recibe prendas sin bordar                               | `UscGridPedidosCntdorref.cs:791-884`    | Documentado        |
| Un contenedor de más de **23.3 kg** en paquetería 1 se bloquea sin autorización con contraseña                                        | La paquetería rechaza o sobrecobra una caja pasada de peso                                                         | `UscGridPedidosCntdorref.cs:919`        | Documentado        |

### El hueco más caro que encontramos

**La posición del bordado no se imprime hoy, y el ERP sí la tiene.**

`PersonalizacionDetalle.cs:23-31` guarda dónde va cada logotipo. El papel que recibe el área
de bordado dice **qué logotipo** va, pero no **dónde**. Se resuelve preguntando o
adivinando, y cuando se adivina mal se pierde la prenda.

---

## 8. Las reglas que nadie defiende

Esta es la sección que justifica llevar el documento a una mesa directiva.

### 8.1 Reglas sin autor conocido y sin razón documentada

| Regla                                                                                                         | Qué se sabe                                                                                                                           | Qué hay que preguntar                                                                                                   |
| ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Los cinco números de holgura del aro: **50, 35, 32, 32, 17** píxeles por centímetro                           | Están duros en el código. El 11 y el 13 comparten holgura, lo cual es geométricamente raro                                            | ¿De dónde salieron? ¿Se midieron alguna vez o se calibraron a ojo?                                                      |
| **La restricción de tela de muestra por técnica**                                                             | No hay **una sola línea** en el ERP que la justifique. Es una columna cargada a medias para unas técnicas y no para otras             | ¿Hubo una razón? Se quitó en la versión actual; si la había, hay que saberla **antes** de que se descubra en producción |
| Tres fuentes distintas de tamaños de bordado que **no coinciden**: el prototipo dice 3, el ERP 4, mostrador 2 | Contradicción sin resolver                                                                                                            | ¿Cuál manda?                                                                                                            |
| El tamaño del lienzo del manual de medidas: **tres candidatos conviven** (667×615, 500/2, 400f)               | Sin resolver                                                                                                                          | ¿Cuál es el real?                                                                                                       |
| Cargo de recorte de manga y de express                                                                        | **El ERP no le pone precio a ningún arreglo**: su catálogo mide minutos de destajo, no pesos. Los montos actuales están marcados DEMO | ¿Quién fija estas tarifas y con qué criterio?                                                                           |
| Convención para nombrar logotipos                                                                             | Mostrador confirmó que **el nombre determina si otra compañera lo encuentra**, pero no hay convención escrita                         | ¿Existe y no está escrita, o no existe?                                                                                 |

### 8.2 Defectos del ERP que se documentaron para **no** copiarlos

| Defecto                                                                                                                                   | Qué provoca                                                                                    | Dónde                               |
| ----------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | ----------------------------------- |
| El pegado masivo de precios convierte con `Convert.ToInt32`: **destruye los centavos** y truena con "$", comas o puntos                   | Precios cargados sin centavos                                                                  | `PreciosEditor.cs:139-169`          |
| El mismo pegado avanza de 7 en 7 pero **sólo asigna 6 precios**: la lista de promoción queda en $0.00 sin avisar                          | Todo un catálogo con una lista en cero                                                         | `PreciosEditor.cs:133-169`          |
| **El orden visual de las 7 listas en pantalla no coincide con el orden de columnas del Excel** de carga: las últimas dos están invertidas | Cargar con el orden de pantalla mete el precio de Platino en Promoción **en todo el catálogo** | `UscPrecios.cs:204-211`             |
| Un aro fuera de la lista devuelve holgura 0 y el cálculo **divide entre cero sin guardia**                                                | Una medida imposible que se guarda como si fuera válida                                        | `ManualMedidasEditor.cs:1339, 1345` |
| El pago al líder de serigrafía **paga doble**                                                                                             | La regla correcta no está escrita en ningún lado del código leído                              | Módulo de destajo                   |
| La sucursal que firma la autorización se toma de tres fuentes distintas que se contradicen                                                | Logotipos huérfanos, autorización facturada a quien no trabajó                                 | `UscAutorizarLogos.cs`              |

**Hallazgo de seguridad, aparte:** un módulo de utilidades del ERP contiene una cadena de
conexión con usuario administrador y su contraseña **en texto plano**, como valor por
omisión de un parámetro. Está registrado como pendiente para sistemas. La credencial no se
reproduce en ningún documento ni repositorio de este proyecto; sólo se señala el archivo.

### 8.3 Las doce preguntas para la mesa

| #   | Pregunta                                                                                                              | A quién             |
| --- | --------------------------------------------------------------------------------------------------------------------- | ------------------- |
| 1   | ¿8 × 7.6 cm es el tamaño **fijo** del logotipo chico o su **máximo**?                                                 | Dirección           |
| 2   | ¿Por qué se restringió la tela de muestra por técnica?                                                                | Producción          |
| 3   | ¿Cuántas digitalizaciones extra al mes se hacían sólo por esa restricción? A $160 cada una, es el argumento económico | Mostrador           |
| 4   | ¿Qué es un "área" del bordado para las colaboradoras: una zona, un elemento o una capa?                               | Mostrador / bordado |
| 5   | ¿Existe una convención para nombrar logotipos?                                                                        | Mostrador           |
| 6   | ¿El mismo logotipo en dos tamaños distintos son una digitalización o dos?                                             | Mostrador           |
| 7   | ¿Qué pasa cuando el cliente no acepta la fecha, no autoriza el logotipo, o el hilo no se va a ver?                    | Mostrador           |
| 8   | ¿Existen cancelaciones, devoluciones, mayoreo, pedidos entre sucursales, pedidos por WhatsApp?                        | Mostrador           |
| 9   | ¿Los días del catálogo de plazos de entrega son **naturales o hábiles**?                                              | Sistemas            |
| 10  | ¿Qué define la compatibilidad de "aplicar estilo" entre prendas?                                                      | Mostrador           |
| 11  | ¿Cuál es la tabla completa de equivalencia de tallas? Hoy sólo se conoce caballero S = 36                             | Mostrador           |
| 12  | ¿Cuánto tarda hoy capturar un pedido en el ERP? Sin esa línea base no se puede medir la mejora                        | Mostrador           |

---

## 9. Lo que falta para completar el mapa

Seis volcados de base de datos. **Cinco ya tienen su consulta SQL escrita y su importador
probado.** Es trabajo de media hora de un DBA.

| #   | Qué falta                                       | Qué desbloquea                                                                                                                                              | Estado                |
| --- | ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| 19  | RGB del catálogo de colores de hilo             | El emparejamiento automático de hilo. Hoy la clave y el nombre son reales (carta IRIS, 301 colores) pero **el color sigue siendo de un catálogo de prueba** | Consulta lista        |
| 20  | Catálogo de telas de muestra                    | La lista real de telas                                                                                                                                      | Consulta lista        |
| 21  | Regiones de prenda con sus coordenadas          | Dibujar la posición **real** sobre la prenda, en vez de cinco encuadres aproximados                                                                         | Consulta lista        |
| 29  | Imágenes de posición del ERP                    | La previsualización que hoy ve la colaboradora. Con las 10 más usadas ya sirve                                                                              | Archivos, no consulta |
| 30  | Posiciones de prendas que no son Polo Caballero | Hoy el catálogo cubre **un solo tipo de prenda**: 9,548 reglas, todas de polo caballero                                                                     | Consulta lista        |
| 31  | `C_Diametro` y `V_Diametro` por posición        | Distinguir "13 cm de aro" de "13 cm de tela". Sin esto, cuatro modos de medida se reducen a dos adivinados                                                  | Viene con el #30      |

### El estado honesto de los datos

De **54 datos de negocio** que la plataforma usa:

|                                                                                      |     |
| ------------------------------------------------------------------------------------ | --: |
| **REAL** — sale de una fuente de UNITAM verificable                                  |  25 |
| **PENDIENTE** — hace falta y se sabe a quién pedírselo                               |  18 |
| **DEMO** — inventado para poblar pantallas, **marcado en la interfaz y en el papel** |  10 |

Ningún dato incompleto llega al cliente sin decirlo. Hay 17 productos con foto genérica y 20
precios estimados, todos marcados; los cargos sin fuente se imprimen con su marca de
demostración en el documento que el cliente se lleva.

---

## 10. Qué hacer con este documento

1. **Validar la columna que falta.** Llevar la sección 8.1 a quien pueda decir quién decidió
   cada regla. Media docena de ellas probablemente ya no le sirven a nadie.
2. **Contestar las doce preguntas** de la sección 8.3. Ninguna necesita trabajo técnico:
   necesitan a alguien que conozca el negocio y media hora.
3. **Pedir los seis volcados** de la sección 9. Cinco ya tienen su consulta escrita.
4. **Decidir qué hacer con los defectos heredados** de la sección 8.2. Algunos son dinero
   (el pegado de precios, el pago doble de serigrafía) y siguen ocurriendo hoy en el ERP.
5. **Arreglar la cadena de conexión** con credenciales en texto plano.

---

_Documento generado el 16 de septiembre de 2026 a partir de la auditoría del repositorio en
el commit `fd18f41`, que a su vez recoge la lectura del código fuente del ERP realizada
entre el 11 y el 15 de septiembre. Cada regla es verificable en el archivo y la línea
citados. El código fuente del ERP no se reproduce ni se almacena en este proyecto._
