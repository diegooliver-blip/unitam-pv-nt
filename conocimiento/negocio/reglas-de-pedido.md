# Reglas de pedido de UNITAM

Fuente única: dos pedidos reales explicados en vivo por colaboradoras de sucursal,
2026-09-11 (`proceso-01`, `proceso-02`). Nada de esta tabla se dedujo ni se completó.

Estado: **confirmada** = la colaboradora lo dijo o lo hizo · **parcial** = se confirmó el
mecanismo pero no sus valores · **pendiente** = se sabe que existe, no cómo funciona.

| ID | Regla | Fuente | Estado | En la plataforma |
|---|---|---|---|---|
| R1 | No se guarda un pedido sin verificar existencia primero: almacén, y si no hay, tienda | proceso-01 | confirmada | **no existe el concepto** — Anexo D #2 |
| R2 | Si la prenda se toma de tienda, se aparta para el pedido | proceso-01 | confirmada | no existe |
| R3 | Un logotipo existe una vez por combinación **técnica × tamaño**; elegir mal la variante cambia la producción | proceso-01 | confirmada | **brecha de modelo de datos** — el logo se modela como una imagen |
| R4 | La posición más común de logotipo es **lado izquierdo** | proceso-01 | confirmada | **aplicada** (POSICION_DEFAULT en src/lib/bordado.ts) |
| R5 | *(absorbida por R26)* | — | — | — |
| R6 | Un logotipo ya bordado y autorizado antes se marca **"surtido logotipo autorizado"** y se salta la autorización de muestra | proceso-01 | confirmada | no existe el estado de autorización |
| R7 | Un pedido puede guardarse sin enlazarse a un prospecto, pero el sistema obliga a confirmarlo | proceso-01 | confirmada | no existe prospecto |
| R8 | El sistema detecta **hilo del mismo tono que la prenda** y exige decisión humana antes de guardar | proceso-01 | confirmada | no existe; criterio humano — Anexo D #6 |
| R9 | Antes de aceptar la prenda se consulta la carga de bordado/diseño, se traduce a fecha de entrega y **se pide conformidad al cliente en voz alta** | proceso-02 | confirmada (mecanismo), valores pendientes | no existe fecha de entrega — Anexo D #3 |
| R10 | Caballero se maneja **por número**, no por letra: **S = 36** | proceso-02 | confirmada | único valor REAL de tallas-equivalencias.json |
| R11 | El logotipo nuevo llega **por WhatsApp** y se pre-procesa **en Paint** | proceso-02 | confirmada | fuera de todo sistema — Anexo D #5 |
| R12 | El recorte no es cosmético: **define el área sobre la que trabaja diseño** | proceso-02 | confirmada | no existe |
| R13 | Se guarda copia de respaldo de la imagen | proceso-02 | confirmada | no existe |
| R14 | El nombre del logotipo determina si otra compañera lo encuentra. **No hay convención documentada** | proceso-02 | confirmada como problema | **búsqueda tolerante implementada** (src/lib/logos-norte.ts) |
| R15 | La **técnica** habilita el manual de medidas **y limita** qué prendas y qué telas de muestra se pueden elegir | proceso-02 | confirmada (mecanismo); la tabla es pendiente | mecanismo en tecnicas.json, tabla vacía |
| R16 | Se digitaliza contra la prenda de **área más pequeña** a propósito | proceso-02 | confirmada | conocimiento de oficio, no modelado — Anexo D #7 |
| R17 | El área del logotipo se delimita **marcando puntos a mano** sobre el contorno | proceso-02 | confirmada | no existe |
| R18 | La medida es ajustable; el sistema deriva "logotipo chico" + ancho + altura, pero **la clave se captura a mano** | proceso-02 | confirmada | no existe |
| R19 | El sistema **sugiere color de hilo y puede equivocarse**; se corrige viendo la imagen, buscando **por nombre o por clave** | proceso-02 | confirmada | colores-hilo.json vacío — Anexo D #6 |
| R20 | Cliente sin factura = formulario corto: **"venta de mostrador" bloquea el RFC**. **Código postal obligatorio** | proceso-02 | confirmada | **aplicada** en el alta de cliente nuevo |
| R21 | El **teléfono del cliente es el canal de autorización del logotipo**, no solo contacto | proceso-02 | confirmada | el WhatsApp ya es obligatorio en el alta; la autorización no existe |
| R22 | **"Aplicar estilo" solo funciona entre prendas compatibles**; con modelos mezclados se captura a mano | proceso-02 | confirmada; qué define la compatibilidad es pendiente | no existe |
| R23 | En prendas con etiqueta la posición tiene **límite de medida** en algunas opciones | proceso-02 | confirmada | campo previsto y vacío en posiciones-bordado.json |
| R24 | **Sin la línea de servicio "digitalización" el pedido no recibe seguimiento.** Punto de falla silencioso | proceso-02 | confirmada | **validación dura implementada** (src/lib/digitalizacion.ts) |
| R25 | Se cobra **una digitalización por tamaño de logotipo**, no por prenda | proceso-02 | confirmada | **implementada** (dedup por logo × tamaño en src/lib/calculo.ts) |
| R26 | Umbral de anticipo: **> $3,000 → 50 %**; **≤ $3,000 → monto total** | proceso-01 + 02 | confirmada | valor REAL cargado; **no hay paso de pago** → brecha |
| R27 | El pedido **se imprime** y se **revisa con el cliente** en mostrador antes de que se vaya | proceso-02 | confirmada | **ya existe** (Paso4Cerrar.tsx) |

---

## Reglas de v33 — hilos por área, posiciones y tela de muestra

Fuente: Diego y colaboradoras de sucursal, **2026-09-15**, más lectura directa del código
del ERP el mismo día (módulos `SolicitudLogotipos`, `Posiciones`, `ColoresHilos` y
`Unitam.Utils/ColorDetector`, más sus stored procedures).

**Sobre la numeración.** El prompt v33 numeró estas reglas R43–R52 porque continuaba a v32.
v32 nunca se implementó en este repo y sus reglas R28–R42 no existen aquí. Se conservan los
números del prompt para que Diego pueda cruzarlos con su documento; **R28–R42 quedan
reservadas para cuando v32 se aplique**, y ninguna regla de esta tabla las referencia.

### Observadas en el ERP — así trabaja hoy la sucursal

| ID | Regla | Fuente | Estado | En la plataforma |
|---|---|---|---|---|
| R43 | **Logotipo chico: 8 cm de ancho × 7.6 cm de alto.** La medida vive en `pvuMedidasLogo` (Id_TipoLogo, Id_Tamano, AnchoCm, AltoCm) | Diego 2026-09-15 + `Spu_SolLogObtieneTipoTamanoMedidasLogo.sql` | confirmada; falta si es fija o máximo | **cargada REAL** en `tamanos-logotipo.json`; se trata como máximo y la pantalla lo dice |
| R44 | La previsualización tiene **12 posiciones de frente y 3 de espalda**. Son casillas del dibujo (`pvuRegionPrenda`), **no** claves del catálogo de posiciones | Diego 2026-09-15 + `spu_RegionesPrendaPosic_Sel.sql` | confirmada en el conteo; las filas son pendientes | 15 ranuras creadas en `limites-bordado.json`, separadas del catálogo real de 131 posiciones |
| R45 | El ERP muestra una **previsualización de la posición** con su imagen (`{Lin}{SubLin}{ClavePosic}.jpg`) y sus especificaciones | `MedidasPosicItem.cs` | confirmada | la imagen por posición del ERP no la tenemos; la ficha de especificaciones ya existe en `posicion-talla.ts` |
| R46 | Existen **claves por tamaño** de logotipo. Salen de `pvcatborimp` filtrada por tipo y tamaño, y **solo aparecen si el artículo tiene precio vigente en pesos** | `Spu_SolLogObtieneTamanoLogo.sql` | confirmada | **cargadas REAL**: LG001A chico, LG001C mediano, LG001B grande; resueltas por `src/lib/clave-tamano.ts` |
| R46.1 | **Gorra no filtra por tamaño**: muestra todas sus claves | `Spu_SolLogObtieneTamanoLogo.sql` | confirmada | anotada en `tamanos-logotipo.json` |
| R47 | La **tela de muestra está restringida** por técnica. La restricción **no es lógica de negocio: es una columna**, `pvuTipoTela.Id_TipoLogo`, con filas cargadas para unas técnicas y no para otras | `Spu_SolLogObtineTelaMuestra.sql` | confirmada | **movida a `telas-muestra.json`**, abierta por omisión |
| R47.1 | **Definición:** la tela de muestra es la prenda física sobre la que bordado borda la muestra y la devuelve a la sucursal. No es la prenda del pedido | proceso-02 | confirmada | escrita en `telas-muestra.json` y en pantalla |
| R47.2 | Con **bordado normal** aparecen muchas telas; con **dry action** el SP solo conoce **seis artículos**, todos playeras dry action | `Spu_SolLogObtineTelaMuestra.sql` (los nombra literalmente) | confirmada | los seis están cargados REAL; son la lista de reversión |
| R47.3 | **Son dos ejes distintos y en el ERP ya viven en tablas que no se hablan**: `pvuTipoTela` (dónde se pide la muestra) y `pvuPosicionPrenda` × `pvcatloxlin.sblin` (dónde se usa el logotipo). Lo que los amarraba era la pantalla | `Spu_SolLogObtineTelaMuestra.sql` vs `spu_RegionesPrendaPosic_Sel.sql` | confirmada | **separados** en `telasCompatibles` y `prendasAplicables` |
| R47.4 | La sublínea filtra las posiciones por técnica: **05 = Impreso DTF, 09 = Vinil**, el resto bordado. Impreso y vinil **no aceptan aro**: se prensan | `spu_RegionesPrendaPosic_Sel.sql`, `UscPosicionesEdit.cs:583-591` | confirmada | en `tecnicas.json` y ya implementado en `posicion-talla.ts` |
| R47.5 | **Bordado con aplicación (tipo 2)** es la única técnica con restricción de prenda escrita: fuerza camisa, blusa u overol y excluye Manga, Cuello y Bastilla | `spu_RegionesPrendaPosic_Sel.sql` | confirmada | cargada en `prendasAplicables` |
| R48 | Se elige **bordado dry** casi siempre porque cubre más prendas; con otra técnica habría que **digitalizar logotipos adicionales**, a $160 cada uno | Diego 2026-09-15 | confirmada | es el porqué de R52 |
| R48.1 | El ERP **valida la medida siempre por exceso, nunca por defecto**: marca el pedido solo si el logotipo es MÁS GRANDE que el máximo | `Spu_ValMedLogoXPedido.sql` | confirmada | implementada en `posicion-talla.ts`; es la evidencia de que 8 × 7.6 se comporta como máximo |
| R48.2 | El ERP guarda los hilos de un logotipo como **lista numerada** en `pvcatlogohil (cve_sucursal, cve_logo, cve_color, num)`. **No existe ninguna tabla que diga a qué parte del dibujo va cada hilo** | `Spu_SolLogInsertaHilos.sql` | confirmada | el mapa por área es NUESTRO; `hilosParaElNt()` deriva la lista numerada |
| R48.3 | El emparejamiento automático del ERP es **distancia euclidiana en RGB crudo** contra todo el catálogo, sobre una paleta de ColorThief (`colorCount 255, quality 10, ignoreWhite false`), deduplicada por RGB | `ColorHilo.cs`, `ImageColorDetector.cs` | confirmada | replicado desde 2026-09-14 en `colorthief.ts` y `logo-compilador.ts`; v33 **lo conserva** y mide la confianza aparte |
| R48.4 | La búsqueda de hilo del ERP es **un solo término contra clave Y nombre**, por contención, ordenado por nombre y luego clave | `Spu_SolLogObtieneColoresHilo.sql` | confirmada | implementada y además tolerante a acentos en `hilos-mapa.ts` |
| R48.5 | Aros del ERP: **5.5, 8.5, 11, 13 y 28 cm**, lista cerrada. Áreas de medida por tipo: impreso 13×13, 20×20, 36×38, 38×58; vinil 13×13, 20×20, 27×22 | `spu_MedidasAros_Lkp.sql`, `spu_MedidasAreas_Lkp.sql` | confirmada | **cargadas REAL** en `limites-bordado.json` |
| R48.6 | El manual de medidas admite **8 puntos** de contorno | `Spu_LimitePuntosManualMed_Sel.sql` | confirmada | cargado en `limites-bordado.json` |

### Requisitos nuevos de Diego — no es como funciona hoy, es como debe funcionar

| ID | Requisito | Por qué | En la plataforma |
|---|---|---|---|
| R49 | El sistema debe **identificar los colores del logotipo y asignarlos contra el catálogo de hilos**, como comportamiento normal | Hoy el ERP propone UN color, se equivoca (R19), y obliga a buscar el resto uno por uno | **implementado**: `sugerirHilos()` da una sugerencia por tono, con clave y confianza. Todo llega como sugerencia y el conjunto se confirma con un solo tap |
| R50 | Debe existir una **herramienta para buscar el hilo por código** y asignarlo **a mano a las áreas** que lo llevan | Ella ya sabe qué hilo va; el sistema la obliga a pelear con una sugerencia equivocada antes de poder decirlo | **implementado**: buscador tolerante + asignación tocando el dibujo. El mapa no se confirma con áreas huérfanas |
| R51 | El **mapa de hilos por área forma parte del output del logotipo** | Diseño necesita saber qué eligió una persona y qué propuso el sistema | **implementado**: `FichaLogotipo.mapaHilos` conserva `origen` y `confianza` hasta el papel |
| R52 | **Cualquier logotipo debe poderse escoger en cualquier tela de muestra** | Cada digitalización extra cuesta $160 y una espera | **implementado**: matriz abierta por omisión, advertencia en vez de bloqueo, bitácora, y reversión con un campo del JSON |

---

## El pilar: la medida y el precio de un logotipo no son del logotipo

Leído del catálogo real (`datos-reales/derivados/matriz-posiciones.json`, volcado de
`pvuPosicionPrenda` + `pvuPosicionPrendaDetalle`) el **2026-09-15**. 131 posiciones, 868
combinaciones posición × talla, todas con medida.

| ID | Regla | Evidencia | En la plataforma |
|---|---|---|---|
| R53 | **El máximo de un logotipo es de la POSICIÓN, no del logotipo.** El mismo arte se reduce a 11 cm en la manga y se queda en 20 en la espalda | matriz, 131 posiciones con máximos entre **2 cm** (pico del cuello) y **58 cm** | **implementada** en `src/lib/ajuste-logo.ts` |
| R54 | **La posición decide el precio.** De las 547 combinaciones de bordado, **432 solo admiten Chico** (LG001A, $38.79) y **115 admiten Grande** (LG001B, $111.21): **2.87× por dónde se ponga** | `tamanos_logotipos.csv` cruzado con la matriz | **implementada**: el precio sale de la clave, y la clave la decide la posición |
| R54.1 | El precio **no** está tabulado por posición en el ERP. La cadena real es: posición × talla → máximo → medida final → tamaño derivado → clave → precio de `iv00108` | `Spu_SolLogObtieneTamanoLogo.sql`, `derivarTamano` | **implementada**, y es la que se muestra en el output |
| R55 | **La medida SÍ se tabula por talla**, y el motor la respeta. En los datos que tenemos solo **una posición de 131** la ejerce: la `0803CV` usa aro 11 en todas las tallas menos 3L, que usa 13 | matriz, campo `variaPorTalla` | **implementada**: el ajuste lee la talla, y avisa cuando esa posición varía |
| R56 | **El máximo NO depende del modelo.** Los once genéricos de Polo Caballero comparten la misma regla en las 868 combinaciones. El modelo decide **qué posiciones existen**, no cuánto miden | matriz: 0 conflictos entre genéricos | **implementada**: `posicionesDelModelo()` filtra, no remide |
| R57 | Con aro manda el **lado mayor** contra el diámetro; un círculo no distingue ancho de alto. Sin aro se comparan ancho contra ancho y alto contra alto | `ManualMedidasEditor.cs:684-713` | **implementada** |
| R58 | El ajuste **nunca amplía**. Un logotipo más chico que el máximo es válido —el ERP solo marca por exceso— y agrandarlo sería decidir por el cliente | `Spu_ValMedLogoXPedido.sql` | **implementada**, probada en las 547 combinaciones |
| R59 | La reducción **conserva la proporción** y **trunca** a un decimal. Redondear hacia arriba podría devolver una medida que ya no cabe | `medidas-aro.ts` (mismo criterio del ERP) | **implementada** |
| R60 | Cada cosa que el sistema le hace al arte se **declara con su regla**: cuánto se redujo, por qué máximo, con qué aro, qué tamaño quedó, qué clave y cuánto cuesta | — | **implementada**: es el output de `ajustarLogotipo()` y lo que se imprime en la ficha |

---

## R61 · La digitalización cuesta $137.93 y cuesta $160, y las dos son ciertas

Detectado el 2026-09-15 porque Diego vio $137.93 en pantalla donde esperaba $160.

| Dónde | Cuánto | Por qué |
|---|---|---|
| Lista de precios oficial (`LG012A`) | **$137.93** | La lista guarda TODOS sus precios sin IVA. La digitalización no es la excepción |
| Lo que paga el cliente en sucursal al 16 % | **$160.00** | 137.93 × 1.16 = 160.00 **exacto** |
| Lo que paga en sucursal de frontera (8 %) | **$148.96** | Misma base, otra tasa |

**El cobro siempre estuvo bien:** `calcularTotales` suma el subtotal sin IVA y aplica la tasa
al final, así que el total nunca fue incorrecto. Lo que estaba mal era la **pantalla del paso
3**, que enseñaba el número de la lista como si fuera lo que se cobra, y no cuadraba con lo
que la colaboradora le dice al cliente.

**Por qué no se escribió 160 y ya.** Habría cobrado IVA dos veces ($185.60) y además habría
mentido en frontera, donde el mismo servicio son $148.96. El número se calcula con
`cargoDigitalizacionConIva(sucursal)`, nunca se escribe.

Evidencia: `ListadePrecios OFICIAL.xlsx` (LG012A = 137.93 en las cuatro listas) ·
`datos-reales/MASTER-DATOS-REALES.md:327` ($160 verificado en producción) · `src/lib/calculo.ts:266-279`.

---

## R62–R64 · El arte del cliente llega y el sistema ya trabajó

Pedido por Diego el 2026-09-15, viendo el flujo corriendo.

| ID | Regla | Por qué |
|---|---|---|
| R62 | Cuando el cliente sube su logotipo, el sistema **abre solo** diciendo que lo recibió, lo enseña, y **ya trae leídos los colores**. Lo único que se le pide a la persona es confirmar | Leer los colores era un botón dentro de otro panel. Nadie le iba a decir que no lo leyera: el paso existía porque el código estaba de ese lado, no porque hiciera falta |
| R63 | El **Ajuste de hilos** es para CORREGIR, no para empezar. Abre con el mapa ya puesto, y ahí viven el aro, la medida, la posición, la talla y los hilos | Elegir el hilo de un logotipo que no cabe es trabajo perdido: los límites van antes que el color |
| R64 | La técnica que viene puesta es **bordado dry action** | Se pide en 7 de cada 10 pedidos. Traer la equivocada obliga a cambiarla en cada partida, y la que se olvida sale mal a producción |
| R65 | El **bastidor se dibuja a escala** con el logotipo dentro, y si el logotipo no cabe en ningún aro que la posición admita, se dice con todas sus letras | Un aro de 11 cm y un logotipo de 9.5 × 6.8 son dos números que no dicen nada juntos hasta que se ven uno dentro del otro |
