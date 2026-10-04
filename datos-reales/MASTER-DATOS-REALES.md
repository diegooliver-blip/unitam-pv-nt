# MASTER DE DATOS REALES — UNITAM PV-NT

**Generado:** 2026-09-09 · **Proyecto:** UNITAM PRUEBA 2 PV-NT (plataforma de levantamiento
de pedidos en sucursal que sustituye al ERP/POS de escritorio actual).

> Este documento es la **fuente de verdad de datos** del proyecto. Todo número aquí sale de
> un archivo real medido, no de una estimación. Cada sección declara su archivo de origen.
> Nada de esto se vuelve a investigar: si el código necesita un catálogo, sale de aquí.

---

## 0. Resumen en catorce cifras

| Dato real                                                    |                                 Valor | Origen                                    |
| ------------------------------------------------------------ | ------------------------------------: | ----------------------------------------- |
| Renglones de pedido del ERP leídos (ene–ago 2026)            |                         **2 047 255** | CSV del ERP (1.49 GB)                     |
| Documentos únicos (serie + folio)                            |                           **159 902** | idem                                      |
| RFC de clientes distintos                                    |                            **75 915** | idem                                      |
| **Sucursales / empresas reales**                             |                               **102** | idem                                      |
| **Estatus reales del ciclo de pedido**                       |                                **27** | idem                                      |
| **Listas de precios reales**                                 |                                 **4** | idem                                      |
| Productos del catálogo curado                                |                                **97** | `seeds/productos.seed.json`               |
| Variantes (SKU + talla + color) con precio                   |                               **525** | `seeds/variantes.seed.json`               |
| SKUs con precio de lista del ERP                             |                               **442** | `excel/SKUsPosicionesTamanosLogos.xlsx`   |
| Reglas de posición de bordado (línea/sublínea/clave × talla) |                             **9 548** | idem                                      |
| Logotipos del índice de Sucursal Norte                       | **26 859** (5 085 con arte publicado) | `excel/logos_norte.xlsx`                  |
| Claves de sucursal/almacén del ERP                           |                               **674** | `erp/sucursales.csv`                      |
| Modelos base con material, manga y rango de precio           |                                **88** | `catalogo-bordado/variantes_producto.csv` |
| Tipos de personalización reales                              |                                 **7** | `catalogo-bordado/tamanos_logotipos.csv`  |

---

## 1. ERP en producción — `derivados/erp-catalogos-reales.json`

**Origen:** `UNITAM OFICIAL/DATA/INFO_pedidos/pedidos_2026_estatus - copia/pedidos_2026_estatus - copia.csv`
· 1 493 023 745 bytes · 73 columnas · sin encabezado · 2 047 255 renglones · 0 malformados.
El archivo **no se copia al repo** (1.49 GB); lo que vive aquí son sus catálogos derivados.

**Cobertura temporal:** 2026-01-01 → 2026-08-31 (8 meses completos).

| Mes     | Renglones |
| ------- | --------: |
| 2026-01 |   235 376 |
| 2026-02 |   234 248 |
| 2026-03 |   274 480 |
| 2026-04 |   258 278 |
| 2026-05 |   245 845 |
| 2026-06 |   273 268 |
| 2026-07 |   281 883 |
| 2026-08 |   243 877 |

### 1.1 Las 102 sucursales reales — RESUELVE el bloqueador 12.1 #1 de la auditoría

La semilla de PRUEBA 1 tenía **una** sucursal («UNITAM Sucursal Piloto») y el índice de logos
otra («Sucursal Norte»). Los nombres reales, con su volumen de renglones ene–ago 2026, son:

EJERCITO (72 696), VILLAHERMOSA (65 594), POZARICA (59 484), NORTE (59 040), REYNOSA (56 445),
QUERETARO (45 137), BOCADELRIO (40 814), RENO (40 144), COATZACOALCOS (36 469), VERACRUZ (33 126),
CDJUAREZ (32 531), MERIDA (31 554), SANLUIS (30 906), VIHERMOSA2 (30 883), SSANLUIS2 (30 768),
MONTERREY (30 716), AGUASCALIENTES (30 349), CTORREON2 (29 939), TIJUANA (29 687), MATRIZ (29 634),
CHIHUAHUA (29 299), 2MEXICALI (27 646), BMEXICALI (27 550), JUAREZ2 (27 160), TORREON (26 709),
CANCUN (26 408), ACAPULCO (25 382), NAUCALPAN (24 981), CSALTILLO (24 790), GUADALAJARA (24 741),
VICTORIA (24 374), HERMOSILLO (24 137), NICOLAS (23 830), BTIJUANA2 (23 579), FORTLAUDER (23 510),
TUXTLA (23 177), CDCARMEN (23 129), NLGUADALUPE (22 859), DURANGO (22 817), QQUERETARO2 (22 476),
PUEBLA (22 343), SNPEDRO (22 231), MAZATLAN (22 218), ZACATECAS (21 545), CCHIHUAHUA2 (21 465),
MOCHIS (20 842), TOLUCA (20 183), CULIACAN (18 510), JGUADALAJARA2 (18 303), LEON (18 027),
GLEON2 (17 699), OAXACA (16 620), 2AGUASCALIENTES (16 470), VALLARTA (16 375), 2CANCUN (16 189),
APODACA (15 117), SHERMOSILLO2 (15 002), PACHUCA (14 644), PPUEBLA2 (14 502), 3VERACRUZ (14 317),
CABOS (14 240), ECATEPEC (13 990), **CATALOGO** (13 909), **WEBVTALINEA** (13 861), IZTACALCO (13 179),
3JUAREZ (12 809), PLAYADELCARMEN (12 369), PIEDRASNEGRAS (12 353), CUERNAVACA (12 325),
SNCATARINA (12 308), MORELIA (12 165), TAPACHULA (12 042), 2SALTILLO (11 764), COYOACAN (11 311),
5MONTERREY (10 848), XALAPA (10 423), CUAUTITLAN (10 288), 3SANLUIS (10 238), COLIMA (10 060),
CELAYA (9 990), ZAPOPAN, IRAPUATO, 3GUADALAJARA, 3QUERETARO, OBREGON, 2TOLUCA, 2COYOACAN, NEZA,
SNMIGUEL, MCUAUHTEMOC, YMERIDA2, ESCOBEDO, TEPIC, TLALNEPANTLA, 2ZAAVIACION, 2GUADALUPE,
2OAXACA, TLRIOJA, TLCHAPALA, TJOTAY, SCRUBS, **PRUEBAS**.

Notas de negocio que se leen directo de esta lista:

- **PRUEBAS** es la sucursal de los screenshots del ERP: entorno de desarrollo, no producción.
- **FORTLAUDER** (Fort Lauderdale) implica operación fuera de México.
- **WEBVTALINEA** y **CATALOGO** son canales de venta, no sucursales físicas.
- Cada sucursal tiene su propia **serie de documento** (102 series: `A-`, `H-`, `PR`, `N-`,
  `RE`, `Q-`, `BO`, `P-`, …) — el folio del pedido es `serie + consecutivo de 15 dígitos`,
  que es exactamente el formato `PB000000000000010509` visto en los screenshots.

### 1.2 Los 27 estatus reales del ciclo de pedido — sustituyen a "ELABORADO/EN_PEDIDO"

Cada estatus trae su clave interna (`cve_estatus`) y su volumen real. Este es el ciclo de vida
completo que la UI nueva debe representar con badges humanos y color.

| Clave | Estatus (texto del ERP)        | Renglones | Etapa           |
| ----- | ------------------------------ | --------: | --------------- |
| `A1`  | ABIERTO                        |    13 854 | Captura         |
| `B`   | ASIGNADO                       |   158 695 | Captura         |
| `E1`  | IMPRESO                        |   153 913 | Captura         |
| `O`   | FACTURADO                      |   157 478 | Facturación     |
| `F`   | SURTIDO                        |   150 389 | Surtido         |
| `G`   | SURTIDO PARCIAL                |    30 358 | Surtido         |
| `I0`  | ENTRO A BORDADOS               |    96 439 | Personalización |
| `SB`  | SALIÓ DE BORDADOS              |    93 721 | Personalización |
| `I1`  | ENTRO A SERIGRAFIA             |     5 174 | Personalización |
| `SS`  | SALIÓ DE SERIGRAFÍA            |     4 992 | Personalización |
| `I2`  | ENTRO A ARREGLOS               |    10 500 | Retrabajo       |
| `SA`  | SALIÓ DE ARREGLOS              |    10 084 | Retrabajo       |
| `S1`  | AUDITADO                       |   168 609 | Calidad         |
| `S2`  | AUDITADO DEMP                  |    60 506 | Calidad         |
| `S3`  | AUDITADO RETRABAJO             |    98 103 | Calidad         |
| `UP`  | AUDITADO PARCIAL               |         8 | Calidad         |
| `M`   | ENTRO A ALMACEN                |   149 099 | Logística       |
| `J1`  | COMPLETO SIN ENVIAR DE DISTRIB |   134 976 | Logística       |
| `T`   | GUIA GENERADA                  |   165 613 | Logística       |
| `J`   | ENVIADO A TIENDA               |   138 413 | Logística       |
| `H`   | ENVIADO PARCIAL                |    14 490 | Logística       |
| `K`   | RECIBIDO EN TIENDA             |   115 069 | Entrega         |
| `R`   | ENTREGADO AL CLIENTE           |    98 912 | Entrega         |
| `B1`  | CERRADO                        |    13 155 | Cierre          |
| `L`   | CANCELADO                      |     3 772 | Excepción       |
| `Z`   | BLOQUEADO                      |       708 | Excepción       |
| `I3`  | DETENIDO, CON INCIDENCIA       |       225 | Excepción       |

Lectura de negocio: el pedido no es lineal — pasa por **bordados / serigrafía / arreglos** y
por **tres niveles de auditoría**. Las columnas vacías «Recibido Tda / Días en Tda / Entregado
Cte» del listado de Pedidos corresponden a `K` y `R`.

### 1.3 Listas de precios reales (4) — no hay más

| Lista        | Renglones | Uso                                                            |
| ------------ | --------: | -------------------------------------------------------------- |
| `MENUDEO`    | 2 046 397 | Venta mostrador (default de facto)                             |
| `DISTRIBUID` |       639 | Distribuidores (la vista en el screenshot del modal Productos) |
| `MAYOREO`    |       175 | Mayoreo                                                        |
| `MED MAYORE` |        44 | Medio mayoreo                                                  |

### 1.4 Condiciones de pago reales (14)

CONTADO (2 007 421), 30 DIAS (29 661), 8 DIAS (4 937), 60 DIAS (2 633), 15 DIAS (757),
25 DIAS (621), 1 DIA (469), 90 DIAS (165), 45 DIAS (152), 120 DIAS (145), 20 DIAS (105),
7 DIAS (26), `contado` (18, minúsculas — dato sucio real), vacío (145).

### 1.5 IVA — **dos tasas, no una**

`16 %` en 1 783 185 renglones y `8 %` en 264 070. El 8 % es la tasa de **región fronteriza**
(coherente con TIJUANA, MEXICALI, CDJUAREZ, REYNOSA, PIEDRASNEGRAS, NOGALES). El motor de
totales **no puede** hardcodear 16 %: la tasa depende de la sucursal.

### 1.6 Tipos de documento (5)

`BO` (1 317 958), `DE` (649 613), `BC` (61 725), `EC` (17 956), `NULL` (3).

### 1.7 Paqueterías / almacenes de despacho vistos

`TIENDA` (2 046 362), `Estafeta` (193), `Bordados Tulipa` (43), `PRINCIPAL` (32),
`Grupo Regio Saf` (29). Direcciones por clave: `01` PRINCIPAL, `02`–`06` alternas.
618 almacenes origen / 619 destino distintos (`TAMPICOEJERCITO`, `POZARICA2`, `EJERCITO-5`, …).

### 1.8 Usuarios de captura

777 usuarios distintos (`PMARTINEZ`, `POZARICA5`, `FORTLAUDER1`, `VILLAHERMOSA3`, …).
Confirma el patrón de trazabilidad automática usuario + sucursal del ERP actual.

---

## 2. Catálogo de producto y precios

### 2.1 Semillas curadas de PRUEBA 1 — `seeds/`

| Archivo                                 | Contenido real                                                                                                                                                                                                                                                                          |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `productos.seed.json`                   | **97 productos**. Categorías: `playera-polo` 88, `bata-clinica` 3, `filipina` 2, `pantalon-quirurgico` 1, `pantalon-industrial` 1, `chamarra-industrial` 1, `playera-industrial` 1. Géneros: caballero 37, dama 36, unisex 24. **17 con `fotoEsGenerica: true`** (placeholder honesto). |
| `variantes.seed.json`                   | **525 variantes**. 50 colores. Tallas: `CH` 100, `XL` 108, `0M` 88, `0L` 87, `2L` 85, `M` 20, `G` 20, `XXL` 7, `3L` 6, `0S` 4. Precio $88.79 – $810.00 (prom. $232.78). **20 con `esPrecioEstimado: true`**.                                                                            |
| `posiciones-bordado.seed.json`          | 8 entradas SKU → posiciones de bordado con cm reales.                                                                                                                                                                                                                                   |
| `logos.seed.json`                       | 20 logotipos de demo.                                                                                                                                                                                                                                                                   |
| `sucursales.seed.json`                  | 1 sucursal («UNITAM Sucursal Piloto») — **obsoleto**: usar las 102 de §1.1.                                                                                                                                                                                                             |
| `reporte-pedidos-semanal.seed.json`     | Agregado semanal del ERP, ene–ago 2026.                                                                                                                                                                                                                                                 |
| `reporte-emparejamiento-fotos.json`     | Auditoría de emparejamiento foto ↔ SKU.                                                                                                                                                                                                                                                 |
| `envios-simulados-sistema-interno.json` | Envíos simulados hacia el sistema interno (NT).                                                                                                                                                                                                                                         |

### 2.2 SKUs con precio del ERP — `derivados/skus-precios.json`

**442 SKUs únicos**, todos en lista `MENUDEO`, precio $88.79 – $706.03.
Estructura real: `SKU | Descripcion | Precio | ListaPrecio`.
Ejemplo real: `PLCCRMLA3710U0L` → «PLAY C/RED ML YAZBEK 100% ALG S/LOG AZUL MARINO L» → $131.90.

**El SKU codifica la talla en su sufijo** (`…U0L`, `…U0M`): la talla no es un campo aparte en
el ERP, es parte de la clave. Esto explica por qué el modal Productos del ERP lista tallas
como renglones y por qué el precio puede cambiar entre tallas del mismo modelo.

### 2.3 Precio por rango de talla (regla confirmada en dos fuentes)

Del screenshot real del modal Productos (`CACSML0B55`, CAMISA CASUAL ML GAB LIGERA PAL,
color VINO PC RAYAS MNO, lista DISTRIBUID):

| Tallas                 | $ s/IVA | $ c/IVA |
| ---------------------- | ------: | ------: |
| 32, 34, 38, 40, 42, 44 |  276.72 |  321.00 |
| 46, 48, 50, 52         |  293.97 |  341.01 |

Y la auditoría de PRUEBA 1: las tallas extra cuestan más en **98 de 128** combinaciones
SKU+color. Conclusión: **no existe "precio único por partida"**; el motor de precios necesita
lista de precios × SKU × talla.

---

## 3. Bordados, logotipos y posiciones

### 3.1 Reglas de posición — `derivados/posiciones-bordado-completo.json`

**9 548 renglones** con estructura real
`Linea | SubLinea | CLave | Descripcion | Especificacion | Talla | Ancho | Alto | Diametro | TipoPrenda | Generico`.

- **131 combinaciones** línea/sublínea/clave distintas → estas son las claves `Cve lin`,
  `Cve slin`, `Cve pos` del panel «Posición» del ERP.
- Línea única en el archivo: `08`. Sublíneas: `01, 03, 05, 06, 07, 08, 09`.
- 125 claves de posición distintas (`4C`, `2J`, `A0`, `B1`, `PJ`, `ZR`, …).
- Tallas con reglas: `0L` 1 441, `0M` 1 441, `2L` 1 441, `CH` 1 441, `XL` 1 441, `3L` 814,
  `XS` 704, `4L` 451, `0S` 374.
- TipoPrenda del archivo: `Polo Caballero` (9 548) — **el Excel cubre solo una familia**;
  las demás familias de prenda no tienen reglas de posición cargadas todavía.
- Descripción real de una regla: «BORDAR LOGOTIPO MANGA DERECHA A 2CM DE COSTURA DE BASTILLA
  PARA ARRIBA» con `Diametro: 11` cm.
- `Ancho`/`Alto` vienen `NULL` cuando la posición se especifica por diámetro.

Coherente con la auditoría de PRUEBA 1: **el bordado no escala con la talla** (el máximo es
idéntico en todas las tallas de una misma posición).

### 3.2 Tamaños y precios de logotipo — `derivados/tamanos-logotipos-precios.json`

**39 renglones**, lista `MENUDEO`, precio $24.14 – $2 499.14.

- Tipos reales de personalización (7): **Bordado**, **Bordado con Aplicación**,
  **Bordado dry action**, **Gorra**, **Impreso**, **Parche**, **Vinil**.
- Tamaños reales (4): **Chico**, **Mediano**, **Grande**, **Extra Grande**.
- El logotipo es un **artículo con SKU propio** (`LG018A`, `LGCBS0`, …), no un cargo abstracto:
  ej. `LG018A` «LOGOTIPO BORDADO CUBREBOCAS PAQ/5» $94.83; `LGCBS0` «LOGOTIPO BORDADO CHICO
  SERVILLETA PAQ/25» $861.21. Se cobra por paquete, no por pieza.

### 3.3 Índice de logotipos de Sucursal Norte — `excel/logos_norte.xlsx`

**26 861 renglones** · `cve_logo | descripcion_logo | clave_cliente | nombre_cliente` ·
**26 859 logotipos únicos** · **4 685 claves de cliente distintas**.
De esos, **5 085 tienen arte publicado** (`indices-logos/norte.json`, campos
`clave | cliente | descripcion`).

Datos sucios reales a tolerar en el buscador: 3 829 renglones con `clave_cliente` vacía,
3 436 con `null`, 2 143 con la cadena literal `"NULL"`, y claves genéricas de mostrador
(`CLIENTE MOSTRAD`, `CLIENTE DE MOST`, `CLIENTEMOSTRBOD`). El buscador **no puede** asumir
clave de cliente presente.

Resolución de arte por convención: `LOGO_BASE_URL + CLAVE + ".png"`. El contenedor de Azure
**no se puede listar** (acceso público a nivel blob, no container) → el índice es la única vía.

---

## 3.4 Tablas ya limpias del ERP — `erp/` y `catalogo-bordado/`

Derivadas por Diego del CSV original y traídas aquí con su diccionario de datos
(`erp/DICCIONARIO-DATOS-pedidos.md` y `catalogo-bordado/DICCIONARIO-DATOS-catalogo.md`).
Origen local: `C:\Users\SISTEMAS 11\PROCESOS DE BD\` (no compartida — ver §8 hueco 11).

| Archivo                                    | Filas | Qué aporta                                                                  |
| ------------------------------------------ | ----: | --------------------------------------------------------------------------- |
| `erp/catalogo_estatus.csv`                 |    27 | Los 27 estatus **ya clasificados en 9 etapas** y con `orden_sugerido`       |
| `erp/sucursales.csv`                       |   674 | Claves de sucursal/almacén con conteo como origen y destino                 |
| `catalogo-bordado/tallas.csv`              |     9 | Tallas con `orden` y `etiqueta_sugerida` humana                             |
| `catalogo-bordado/variantes_producto.csv`  |    88 | Modelos base con género, material, manga, color y `precio_min`/`precio_max` |
| `catalogo-bordado/skus.csv`                |   442 | SKUs con precio                                                             |
| `catalogo-bordado/catalogo_posiciones.csv` |   131 | Posiciones con la instrucción literal de taller y `num_usos`                |
| `catalogo-bordado/posiciones_bordado.csv`  | 9 548 | Reglas completas con medidas máximas en cm                                  |
| `catalogo-bordado/tamanos_logotipos.csv`   |    39 | Tipo/tamaño de logotipo con precio                                          |
| `catalogo-bordado/modelos_bordado.csv`     |     — | Genéricos con nº de posiciones y tallas por modelo                          |
| `catalogo-bordado/ejemplo_*.json`          |     2 | Forma esperada de producto y de configurador de bordado                     |

### Las 9 etapas del ciclo (de `catalogo_estatus.csv`)

`Administrativo` → `Almacen` → `Produccion` → `Calidad` → `Distribucion` → `Logistica` →
`Entrega` → `Fin`, más `Excepcion` y `Sin_clasificar`. Sirve directo como agrupador de
badges y como barra de progreso del pedido en la UI nueva.

### Las 9 tallas con su etiqueta humana (de `tallas.csv`)

| Código | Orden | Etiqueta sugerida |
| ------ | ----: | ----------------- |
| `XS`   |     1 | Extra chico       |
| `0S`   |     2 | Chico             |
| `CH`   |     3 | Chico (alterno)   |
| `0M`   |     4 | Mediano           |
| `0L`   |     5 | Grande            |
| `XL`   |     6 | Extra grande      |
| `2L`   |     7 | 2X Grande         |
| `3L`   |     8 | 3X Grande         |
| `4L`   |     9 | 4X Grande         |

`0S` y `CH` son dos códigos para el mismo talle: el ERP arrastra ambos y la UI debe
mostrar una sola etiqueta sin perder el código con el que viaja el pedido.

---

## 4. Catálogo comercial 2026 — `catalogo-2026/`

11 documentos del catálogo real de UNITAM 2026 (105 KB), por línea de negocio:
portada e índice, línea de vestir ejecutiva, línea casual, playeras y gorras, industrial y
vigilancia, hotelería y restaurante, hospitales, chamarras, calzado, sucursales, cierre.
Es la fuente para categorías, familias de prenda y lenguaje comercial de cara al cliente.

---

## 5. Marca — `../packages/design-system/`

Tokens reales extraídos **en vivo** de unitam.com (no aproximados por captura):

- `--color-unitam-navy: #081d3e` (`backgroundColor` real del botón «Agregar»).
- `--color-unitam-azure: #1979c3` (color real de los links de navegación).
- Cuerpo **Montserrat** (`getComputedStyle(body).fontFamily`), display **Playfair Display**.
- Rampa `brand-50…950` derivada de `--brand-hue: 217` / `--brand-saturation: 77%`.
- Tokens de placeholder honesto en ámbar: `--color-estimado-bg / border / text`.
- Escala tipográfica ratio 1.25 sobre 16 px, grid 4/8 pt, cuatro duraciones
  (`--duration-fast/base/slow/slower`) y tres easings (`--ease-out-expo`,
  `--ease-in-out-quart`, `--ease-spring`), con variante real de `prefers-reduced-motion`.

**No se inventa paleta ni tipografía nueva.**

---

## 6. Reglas de negocio heredadas que siguen vigentes

De la auditoría de PRUEBA 1 (`../docs/AUDITORIA GENERAL.md`), verificadas en producción:

- `CARGO_DIGITALIZACION = $160` cuando el arte lo sube el cliente; `CARGO_EXPRESS = $140`.
  Express, una vez por partida. La digitalización, **una vez por logotipo + técnica + tamaño en todo
  el pedido** (corregido en v40, 2026-10-04, contra el ERP: `spu_Pedidos_Ins_Upd.sql:437-439`); ver
  `conocimiento/negocio/digitalizacion.md`.
- Folio interno de la plataforma: `F-YYYYMMDD-NNNN`. Folio del ERP: `serie + 15 dígitos`.
- Topes: 6 bordados por partida, 12 tallas por partida, 99 piezas por talla.
- Los cargos se **derivan**, no se guardan como bandera.
- WhatsApp en **E.164**, validado en frontend y backend.
- `grupoId` une los renglones de una curva de tallas como **una sola partida comercial**.
- Fuentes del bordado de texto: literales `"Cursiva"` / `"Normal"` (distinguen mayúsculas).
- Los montos **nunca** se aceptan del cliente: el backend calcula el dinero.
- El RFC **no se indexa** en la búsqueda de logos.
- La firma se valida por bytes (`data:image/png;base64,` + `\x89PNG\r\n\x1a\n`, tope 512 KB)
  y su nombre de archivo lo pone el servidor.
- **Los 6 taps intocables** del flujo con bordado: consentimiento, activar bordado,
  elegir logo/texto, generar, firmar, confirmar. No se fusionan ni se preseleccionan.
- Cumplimiento fiscal SAT: RFC, Régimen Fiscal y Uso de CFDI con catálogos oficiales vigentes.
- Regla legal del apartado: una vez facturado no admite modificación, devolución ni
  cancelación; el comprobante firmado es obligatorio para la entrega.

---

## 7. Privacidad — qué NO entra al repo

- El CSV del ERP (1.49 GB) con 75 915 RFC de clientes: **no se copia**, solo sus catálogos.
- `leads.json` (168 KB, nombre + WhatsApp) y `pedidos.json` (137 KB, pedidos reales con firma)
  de PRUEBA 1: **no se copian**. Son datos personales; se dejan en su proyecto de origen.
- `logos_norte.xlsx` sí se copia porque el buscador de logos lo necesita, pero incluye
  `nombre_cliente` y `clave_cliente` (RFC en muchos casos): **el RFC no se indexa ni se
  muestra**, exactamente como en PRUEBA 1.
- `.env` está fuera de git (ver `.gitignore`); `.env.example` documenta las variables.

---

## 8. Huecos declarados (no inventar)

1. Reglas de posición de bordado **solo para `Polo Caballero`** — el resto de familias no
   tiene el Excel cargado.
2. `SKUsPosicionesTamanosLogos.xlsx` trae precios **solo de MENUDEO**; los precios de
   `DISTRIBUID`, `MAYOREO` y `MED MAYORE` no están en ningún archivo local.
3. La tasa de IVA por sucursal (16 % vs 8 %) se **infiere** del CSV; falta el mapa oficial
   sucursal → tasa.
4. Especificación de campos del sistema interno (NT): sigue como contrato provisional
   `unitam-sucursales/pedido@provisional-1`.
5. `position` de la API de estampado de RocketCode: bloqueado del lado del proveedor; todo el
   bordado se compone localmente (`esEstampadoReal: false`).
6. Contenido de los menús **CRM, Distribución, Compras** del ERP: solo se conocen los nombres.
7. Tabs **Cintas** y **Entregas** del pedido, y el tab **Direcciones de Envío** del alta de
   cliente: sin captura.
8. Semántica exacta de `Trasp.`, `Progr.`, `Máx`, `Trans`, `Planea.` en la tabla de tallas.
9. Significado de `MC` en las partidas del pedido (¿multi-color / mano de obra?).
10. Botones `Super Fast`, `Complemento`, `Reutilizar`, `Todo MC`: sin detalle funcional.
11. La carpeta origen de las tablas limpias (`PROCESOS DE BD`) vive en un solo equipo. Si
    más de una persona necesita regenerarlas, hay que moverla a un lugar compartido antes
    de que algo dependa de esa ruta.
12. **El borrador del frontend trae datos inventados.** `src/lib/catalogo.ts` define 8
    productos, 8 logotipos, 4 posiciones, 3 tamaños y 3 sucursales ficticios, y cifras que
    contradicen las reales: `CARGO_DIGITALIZACION = 180` (real 160), `CARGO_EXPRESS = 250`
    (real 140), tamaños de logotipo a $25/$40/$65 (real $24.14–$2 499.14) y 3 sucursales
    (reales 102). Es el primer archivo a reemplazar con los datos de esta carpeta.

---

## 9. MASTER GRAFO — `../graphify-out/`

Grafo de conocimiento del proyecto completo: **728 nodos, 1 302 aristas, 45 comunidades**
sobre 124 archivos (92 de código por extracción AST determinista + 28 documentos y 4
imágenes por extracción semántica). Salidas: `graph.html` (interactivo), `graph.json`
(GraphRAG) y `GRAPH_REPORT.md` (auditoría). El script de extracción semántica queda
versionado en `graphify-out/extraccion-semantica.py` para poder reproducirla.

Comunidades de negocio (las de código quedan aparte):

| Comunidad                                  | Cohesión | Qué agrupa                                                       |
| ------------------------------------------ | -------: | ---------------------------------------------------------------- |
| Auditoría y reglas no negociables          |     0.13 | Los 6 taps intocables, seguridad, adaptadores, riesgos, 5 etapas |
| Catálogo comercial 2026 y taxonomía SKU    |     0.24 | Las 9 líneas de producto y el patrón de prefijos de SKU          |
| Ciclo de vida del pedido en el ERP         |     0.16 | 27 estatus, 9 etapas, condiciones de pago, usuarios de captura   |
| Pantallas del ERP y deuda de UX            |     0.19 | Las 8 pantallas capturadas y las 8 deudas de UX                  |
| Producto, tallas y motor de precios        |     0.21 | Listas de precios, precio por talla, inventario multinivel       |
| Bordados, logotipos y datos maestros       |     0.25 | 131 posiciones, 39 tamaños, índice Norte, cargos por partida     |
| Sucursales reales y escala                 |     0.40 | 102 sucursales, 674 almacenes, bloqueadores de escala            |
| Captura de Nuevo Pedido y totales          |     0.33 | Panel de totales, partidas, toggles, IVA de dos tasas            |
| Gobierno del proyecto y economía de tokens |     0.22 | CLAUDE.md, jerarquía de fuentes, reglas de eficiencia            |

**Nodos dios de negocio:** `Auditoría General` (17 aristas), `MASTER de Datos Reales` (13),
`Catálogo UNITAM 2026` (13), `Prompt maestro` (12), `Export del ERP ene-ago 2026` (11).

**Conexión más útil que encontró el grafo:** el catálogo demo del borrador queda ligado por
tres aristas al master de datos reales, al cargo por partida y a las 102 sucursales — es
decir, el grafo por sí solo señala el hueco 12 como el primer trabajo del proyecto.

**Salud del grafo:** 16 aristas con endpoint colgante y 17 colapsadas por par de nodos
repetido (`contains` + `indirect_call` sobre el mismo símbolo en `__root.tsx`, `Pasos.tsx` y
`routeTree.gen.ts`). No invalidan el grafo, pero quedan declaradas.
