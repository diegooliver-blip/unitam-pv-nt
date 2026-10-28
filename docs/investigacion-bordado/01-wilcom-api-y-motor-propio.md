# 01 · Wilcom Web API y motor de bordado propio

**Fecha:** 2026-10-28 · **Estado:** investigación, sin código. · **Alcance:** qué hace la
Wilcom Embroidery Web API (EWA), qué alternativas hay, qué existe en código abierto, el formato
DST, los parámetros de digitalización profesionales, cómo validar un motor propio y una
propuesta por fases para UNITAM.

**Convención de etiquetas** (obligatoria en este documento):

- **[HECHO]** = publicado por el fabricante o por una fuente primaria, con URL.
- **[INFERENCIA]** = conclusión nuestra a partir de hechos; puede estar mal.
- **[PROPUESTA]** = recomendación para UNITAM; nada de esto está decidido.
- **[UNITAM]** = dato del repo (ruta citada).

Material de partida: `INV. WILCOM/Que es la API Web de  Wilcom.pdf` (folleto en español de Wilcom,
4 págs.) y tres capturas de las «aplicaciones conceptuales» de la EWA (§5.1).

---

## 0. Resumen ejecutivo

1. **[HECHO]** La EWA son 14 llamadas HTTP/XML que corren el motor de EmbroideryStudio en el servidor
   de Wilcom: estadísticas de un diseño, TrueView (PNG con alfa), edición de letras/nombres,
   colorways, y **auto-digitalización** (imagen o vector → EMB/DST). La auto-digitalización **no está
   en los planes estándar**: se cobra **por llamada** aparte. Wilcom **no publica precios**.
2. **[HECHO]** Hay pocas APIs alternativas reales: **PulseID / Tajima** (endpoint `Autodigitize`
   documentado), **Melco API** (PNG → DST/EXP/OFM, precio por demo) y **Stitch AI de Dynamic
   Mockups** (gratis por ahora, sólo DST, API «en construcción»). Todo lo demás es software de
   escritorio (Hatch, Chroma, PE-Design, Embird) o servicio humano por millar de puntadas.
3. **[HECHO]** El estado del arte abierto es **Ink/Stitch** (GPL-3.0-o-posterior, Python): tatami con
   ruteo por grafo euleriano, satín con 3 tipos de base, compensación de tirón, 9 tipos de relleno.
   **pyembroidery** (MIT) lee 46 formatos y escribe DST/PES/EXP/JEF/VP3/U01; no digitaliza.
4. **[HECHO]** El DST es simple: cabecera ASCII de 512 bytes + registros de 3 bytes en ternario
   balanceado (±1, ±3, ±9, ±27, ±81 → máx. ±121 unidades de 0.1 mm = 12.1 mm). **No lleva colores**;
   el corte (trim) es convención de saltos. Escribirlo en TypeScript son ~150 líneas.
5. **[INFERENCIA]** Lo caro de reemplazar no es el DST ni las estadísticas, es la **calidad de la
   puntada** (ángulos, secuencia, base, compensación, letras chicas) y un **render creíble**. Para
   logos planos de pocos colores, un motor propio puede dar un **borrador** que Diseño ajuste; no
   un archivo que vaya a máquina sin revisión.
6. **[PROPUESTA]** Motor en **TypeScript** (navegador + servidor, reusa `src/lib/vector/`), con
   **Ink/Stitch como oráculo de pruebas** en un servicio interno separado (nunca copiado al código).
   Primera fase con valor inmediato y riesgo casi nulo: **leer los DST que ya hace Diseño** →
   estadísticas para costeo + render tipo TrueView para la firma del cliente.

---

## 1. La Wilcom Embroidery Web API hoy

### 1.1 Qué es (folleto de UNITAM + documentación pública)

- **[HECHO]** «Modificamos el MOTOR DE BORDADO dentro de EmbroideryStudio para que funcione en un
  servidor». El sitio manda una «receta» XML, el servidor devuelve diseño, TrueView (PNG con
  transparencia) y estadísticas (puntadas, dimensiones) «que puede usar para calcular costos».
  Formato por omisión: **.EMB** (objetos + receta); también cualquier formato de máquina (.DST
  Tajima, .TAP Happy…). Suscripción mensual con cuota de llamadas + excedente por llamada; prueba
  de 60 días; plan de desarrollo hasta 6 meses. (`INV. WILCOM/Que es la API Web de  Wilcom.pdf`, págs. 1–4)
- **[HECHO]** Colorways: el EMB se prepara en EmbroideryStudio con N combinaciones y la llamada elige
  una: `<design file="PolyCotton.EMB" colorwaytype="current" colorway="Colorway3">`. «Team Names»
  (nombres desde hoja de cálculo) es función exclusiva de Wilcom. (folleto, págs. 3–4)

### 1.2 Las llamadas

**[HECHO]** Fuente: [EWA API methods overview](https://help.wilcom.com/portal/en/kb/articles/ewa-api-methods-overview).

| Llamada | Qué hace | Salida |
|---|---|---|
| `api/info` | versión y funciones disponibles | info |
| `api/designInfo` | metadatos de un diseño existente (medidas, puntadas, cambios de color) | info |
| `api/designTrueview` | TrueView de un diseño existente | PNG alfa |
| `api/newDesign` | diseño compuesto desde receta (decoraciones + archivos) | EMB (+TrueView, info) |
| `api/newDesignTrueview` | sólo la vista de una receta nueva | PNG alfa |
| `api/editDesign` | cambia letras/monogramas de un EMB | EMB (+TrueView, info) |
| `api/editDesignTrueview` | ídem, sin archivo de puntadas | PNG + info |
| `api/newLetteringPreview` | vista simplificada de un texto / nombre de equipo | PNG + info estimada |
| `api/bitmapArtPreview` / `vectorArtPreview` | arte a PNG transparente, sin puntadas | PNG |
| **`api/bitmapArtTrueview`** | **auto-digitaliza** un bitmap y devuelve vista | PNG + info **estimada** |
| **`api/bitmapArtDesign`** | **auto-digitaliza** un bitmap a archivo de puntadas | EMB (+TrueView, info) |
| **`api/vectorArtTrueview`** / **`vectorArtDesign`** | ídem desde vector (SVG, EPS) | PNG / EMB |

- **[HECHO]** Las 4 llamadas en negritas son «AutoDigitizing», **«a paid feature not included in
  standard API plans»**, cobradas por llamada porque son pesadas para el servidor.
  ([Auto-digitizing calls](https://help.wilcom.com/portal/en/kb/articles/auto-digitizing-calls))
- **[HECHO]** Opciones públicas de la receta de auto-digitalización: sólo `width`, `height` (mm),
  `thread_file` (carta .TCH) o lista `threads`; sin DPI asume 96. **No expone** tela, tipo de
  puntada, densidad ni base. ([Auto-digitize options recipe](https://help.wilcom.com/portal/en/kb/articles/autodigitize-options-element))
- **[HECHO]** Límites: petición < 20 MB; arte ≤ 2 MB y ≤ 5 Mpx (vector contado a 300 DPI); área
  máxima **22 500 mm²** (p.ej. 150 × 150 mm); máx. **90 s** de proceso; TrueView PNG a 96 DPI
  escala 1:1, comprimido a la mitad si pasa de 4 MB; E/S de diseños EMB, DST, EXP, PES, JEF «etc.»;
  arte PDF, EPS, PNG, JPG, PSD; +200 fuentes Wilcom y ESA propias.
  ([EWA API technical notes](https://help.wilcom.com/portal/en/kb/articles/ewa-api-technical-notes))

### 1.3 Precio

- **[HECHO]** No hay precio público. La página de planes lista Trial & Demo (gratis, bajo tráfico),
  Development (bajo costo), comerciales de cuota fija (bajo/medio/alto/muy alto volumen), planes a
  la medida, **licencia inicial única** en planes comerciales, límites «suaves» de llamadas al mes
  (se ven cifras de 10 000 y 1 000) y «Discuss with your Wilcom representative».
  ([developer.wilcom.com/plans](https://developer.wilcom.com/plans))
- **[INFERENCIA]** Con licencia inicial + cuota mensual + auto-digitalización por llamada, el costo
  escala con cada logo nuevo. **No encontré cifras reportadas por terceros**; no se estima aquí.
  Si Diego tiene la cotización de Wilcom, es el único número real con que comparar (§7).

### 1.4 Alternativas comerciales

| Producto | Tipo | Auto-digitaliza | API | Costo aprox. | Fuente |
|---|---|---|---|---|---|
| Wilcom EWA | SaaS | Sí (por llamada, aparte) | Sí, XML | sin precio público | [plans](https://developer.wilcom.com/plans) |
| Wilcom EmbroideryStudio 2026 Designing / Decorating | Escritorio | Sí | No | US$1 490/año / US$790/año (distribuidor) | [Swing Design](https://www.swingdesign.com/collections/all/products/wilcom-embroiderystudio-designing-digitizing-software-annual-subscription) |
| **PulseID (Tajima Software Solutions)** | SaaS + toolkit | Sí: `Autodigitize` con fondo, satín/«steil»/relleno por ancho, carta de hilos, nº de colores, secuencia, trims (umbral 2.5 mm), remates | **Sí** | sin precio público | [Autodigitize doc](https://webapi.pulseidconnect.com/Documentation/Autodigitize), [Tajima PulseID](https://www.tajima.com/?p=605) |
| **Melco API** | SaaS | Sí (PNG) | **Sí** | por demo | [Melco](https://melco.com/en-gb/landing-page-api-contact/) |
| **Stitch AI (Dynamic Mockups)** | Web | Sí → plan de puntadas, DST, hoja de producción, mockup 3D | «being built» | gratis «por ahora» | [dynamicmockups.com/stitch](https://dynamicmockups.com/stitch/) |
| Dynamic Mockups `/tools/embroidery` | API | **No**: sólo efecto de imagen | Sí | 6 créditos/llamada | [doc](https://docs.dynamicmockups.com/tools-api/create-embroidery-effect-api.md) |
| Hatch Digitizer / Composer | Escritorio | Sí | No | US$1 199 o US$99/mes / US$699 o US$45/mes | [hatchembroidery.com/pricing](https://hatchembroidery.com/pricing) |
| Ricoma Chroma Inspire/Plus/Luxe | Escritorio | Sí (Inspire en adelante) | No | ~US$800 / CA$2 099 / CA$2 799 | [ricoma.com](https://ricoma.com/products/chroma), [ca.ricoma.com](https://ca.ricoma.com/products/chroma) |
| Brother PE-Design 11 | Escritorio | Sí | No | ~US$1 450 (distribuidor) | [Techjockey](https://www.techjockey.com/us/compare/pe-design11-vs-hatch-embroidery) |
| Embird + Digitizing Tools | Escritorio | Trace Tool | No | ~US$149 + US$150 (revendedor) | [embird.net](https://www.embird.net/digitizing-tools/), [toolfox.ru](https://toolfox.ru/services/s/embird) |
| Printful | Servicio POD | Interna, no se vende | No | ~US$6.50/diseño (blog de terceros) | [Printful](https://support.printful.com/hc/en-us/articles/41396531555729) |
| Servicios humanos (p.ej. Absolute Digitizing) | Outsourcing | Humano | API/FTP en algunos | US$0.50–1.50/1000 pts; mín. ~US$5, 24 h | [Absolute](https://absolutedigitizing.com/embroidery-digitizing-price), [TrueDigitizing](https://www.truedigitizing.com/blog/flat-rate-digitizing-vs-pay-per-1000-stitches) |

- **[UNITAM]** UNITAM cobra la digitalización a **$137.93 sin IVA** por logo nuevo (`LG012A`,
  `conocimiento/negocio/digitalizacion.md` regla 12). **[INFERENCIA]** Un logo de 10 000 puntadas
  maquilado afuera cuesta ~US$5–15: el ahorro del motor propio no está en el precio por logo sino en
  **horas de Diseño**, tiempo de respuesta al cliente y en tener la vista y el costo **en mostrador**.
- **[INFERENCIA]** Ninguna API comercial expone los parámetros de tela; todas devuelven un
  borrador que alguien revisa. Comprar API resuelve la infraestructura, no la revisión humana.

---

## 2. Estado del arte abierto y académico

### 2.1 Ink/Stitch (extensión de Inkscape, Python)

- **[HECHO] Licencia:** GPL-3.0 «or later» en las cabeceras de los fuentes
  ([tatami_fill.py](https://raw.githubusercontent.com/inkstitch/inkstitch/main/lib/stitches/tatami_fill.py),
  [LICENSE](https://github.com/inkstitch/inkstitch/blob/main/LICENSE)).
- **[HECHO] Rellenos:** Tatami, Circular, Contour, Cross Stitch, Guided, Linear Gradient, Meander,
  Tartan, Legacy ([fill_stitch.py](https://raw.githubusercontent.com/inkstitch/inkstitch/main/lib/elements/fill_stitch.py)).
- **[HECHO] Algoritmo de tatami con ruteo** (`tatami_fill.py`):
  1. `intersect_region_with_grating()` corta la forma con líneas paralelas al ángulo y separación dados.
  2. `build_fill_stitch_graph()` arma un `networkx.MultiGraph`: cada tramo de fila es arista
     «segment»; se unen nodos consecutivos sobre cada contorno (exterior y huecos) con aristas «outline».
  3. `graph_make_valid()` → `networkx.eulerize()` si el grafo no es euleriano.
  4. `build_travel_graph()`: retícula interior a ±45° y −90° para viajar **por debajo** de lo que aún
     no se cose (underpath), con peso que favorece el centro (no el borde).
  5. `find_stitch_path()`: recorrido tipo Hierholzer que prefiere aristas «segment» → filas de ida y
     vuelta sin saltos; `travel()` hace caminos más cortos recortados al polígono.
  6. `stitch_row()` coloca puntadas escalonadas (`staggers`) para que no se alineen agujeros.
  Si nada intersecta, `fallback()` corre una puntada por el contorno.
- **[HECHO] Valores por omisión** (fuente: código):

| Parámetro | Ink/Stitch |
|---|---|
| Tatami: separación de filas | 0.25 mm |
| Tatami: puntada máx. | 4.0 mm, escalonado 4 |
| Base de relleno | separación 3 × (0.75 mm), ángulo +90°, inset 0 |
| Viaje (running) | 2.5 mm |
| Satín: separación zigzag | 0.4 mm |
| Satín: base contorno / centro | puntada 3 mm |
| Satín: puntada corta | distancia 0.25 mm, inset 15 % |
| Compensación de tirón | 0 (mm y %, por lado; admite asimétrico) |

  ([satin_column.py vía API de GitHub](https://github.com/inkstitch/inkstitch/tree/main/lib/elements/satin_column))
- **[HECHO]** Satín: base center-walk, contour y zig-zag combinables; compensación de tirón (% y mm)
  y de empuje en los extremos; «split» de puntadas largas (simple/escalonado).
  ([Satin Column](https://inkstitch.org/docs/stitches/satin-column/)); también *auto-route satin*,
  *stroke to satin*, *fill to satin*. Exporta vista realista a PNG.
- **[INFERENCIA] Qué se puede reutilizar en software propietario:**

| Uso | ¿Permitido sin abrir nuestro código? |
|---|---|
| Correr Ink/Stitch **sin modificar** como proceso aparte en un servidor interno, comunicándonos por archivos (SVG → DST) | Sí. La GPLv3 obliga al **transmitir** («convey») copias; la interacción por red sin transferir copia no es transmitir (por eso existe la AGPL). Y el uso interno de una organización no es distribución. ([IFROSS](https://www.ifross.org/en/what-are-obligations-involved-internal-use-software-licensed-under-gplv2), [lista GNU](https://lists.gnu.org/archive/html/gnu-misc-discuss/2008-06/msg00168.html)) |
| Traducir su código Python a TypeScript | **No.** Es obra derivada → GPL-3.0; si ese JS se sirve a navegadores, se está transmitiendo. |
| Implementar **las ideas** (grafo euleriano sobre filas, retícula de viaje, tipos de base) desde descripciones públicas y papers, sin copiar código | Sí (los algoritmos no son objeto de copyright; el código sí). Hacerlo «en sala limpia»: quien escribe no copia el fuente. |
| Usar sus valores por omisión como punto de partida | Sí (son datos/hechos), citando la fuente. |

  Esto **no es opinión legal**; antes de producción conviene una revisión de abogado.

### 2.2 Librerías de formatos

- **[HECHO] pyembroidery** (MIT): lee 46 formatos (DST, DSB, TAP, PES, EXP, JEF, VP3, U01, PEC, HUS…),
  escribe DST, EXP, JEF, VP3, PES, U01, PEC, XXX, TBF, G-code; **excluye explícitamente** convertir
  formas en puntadas. ([GitHub](https://github.com/EmbroidePy/pyembroidery))
- **[HECHO] libembroidery** (C, zlib, +45 formatos, v1.0-alpha «under construction»).
  ([Wikipedia: Embroidermodder](https://en.wikipedia.org/wiki/Embroidermodder))
- **[HECHO]** En JS sólo apareció **p5.embroider** (exporta DST desde p5.js); no hay paquete npm
  tipado de referencia. ([p5.embroider](https://nkymut.github.io/p5.embroider/)) Otros: PEmbroider
  (Processing; restricción propia «no lucrar»), vpype-embroidery, TurtleThread.
- **[PROPUESTA]** Portar a TS el escritor DST de pyembroidery (MIT, con aviso de licencia) o
  escribirlo desde la especificación de §3 — son ~150 líneas.

### 2.3 Papers y patentes

| Trabajo | Qué aporta | Fuente |
|---|---|---|
| Chen, McCool, Mann, Kitamoto, *Embroidery Modeling and Rendering*, Graphics Interface 2012 (+ póster SIGGRAPH 2011, tesis UWaterloo) | Disposición de puntadas desde dibujo de líneas con reglas de bordado tradicional + render en tiempo real: hilo como **cilindro infinitamente delgado con Phong/Blinn promediado**, alfa para siluetas, pirámide de texturas contra aliasing. **El modelo de render más directamente aplicable a un TrueView propio.** | [UWSpace](https://uwspace.uwaterloo.ca/handle/10012/6056), [póster](https://cgl.uwaterloo.ca/poster/xinling_SIGGRAPH11.pdf) |
| Sadeghi et al., *A Practical Microcylinder Appearance Model for Cloth Rendering*, ACM TOG 32(2) 2013 | BRDF medido de hilos (seda, poliéster…), sombreado/enmascarado entre hilos, tiempo real en GPU. Base del brillo anisotrópico del poliéster/rayón. | [PDF UCSD](https://datarepo.eng.ucsd.edu/visiondata/obisker/public_html/cloth/microcylinder-sg13.pdf) |
| Kajiya & Kay 1989 (modelo de pelo) | Brillo anisotrópico barato por tangente; estándar de facto para hilo en tiempo real. | literatura clásica |
| Beg & Yu, *Generating Embroidery Patterns Using Image-to-Image Translation*, arXiv 2003.02909 | Style transfer y CycleGAN, 8 000 imágenes, hecho con una empresa de personalización. **Sólo vista**, no puntadas. | [arXiv](https://arxiv.org/pdf/2003.02909) |
| Guan et al., *Automatic embroidery texture synthesis…*, The Visual Computer 2021 | Segmentación + síntesis de textura por tipo de puntada. Sólo imagen. | vía búsqueda |
| Hu et al., **MSEmbGAN**, IEEE TVCG 2025 | GAN multi-puntada por región; dataset de **+30 000 imágenes renderizadas en Wilcom**. Sólo imagen. | [WTU](https://csai.wtu.edu.cn/info/1276/2758.htm) |
| *One-shot Embroidery Customization via Contrastive LoRA*, arXiv 2509.18948 | Difusión con LoRA; cita a Liu et al. 2023 (campos vectoriales → líneas de flujo continuas para coser). | [arXiv](https://arxiv.org/pdf/2509.18948) |
| Familia de patentes «Automatically generating embroidery designs from a scanned image» (US 6 804 573, 7 016 756, 8 219 238, 8 532 810…) | Transformada de distancia para decidir objeto grueso/irregular, ajuste de líneas, ángulos de puntada. | [USPTO](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/6804573) |
| Patente «Embroidery image rendering using parametric texture mapping» (US 8 818 773) | Render de bordado por mapeo paramétrico de texturas. | [USPTO](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/8818773) |

- **[INFERENCIA]** La investigación con IA genera **imágenes** de bordado, no trayectorias de aguja
  cosibles. Para puntadas reales, el camino maduro sigue siendo **geometría clásica**
  (transformada de distancia, eje medio, rellenos por filas, grafos). La IA sirve en los bordes:
  limpiar el arte (ya lo hace `src/lib/vector/`), elegir ángulos, clasificar letras.
- **[PROPUESTA] Riesgo de patentes:** las de la familia de 2001–2004 probablemente ya vencieron (20
  años); **8 532 810 y 8 818 773 son posteriores** — verificar titular, vigencia y reivindicaciones
  con abogado antes de comercializar el motor fuera de UNITAM.

---

## 3. Formato DST (Tajima) y envío a máquinas

### 3.1 Estructura binaria exacta

**[HECHO]** Fuentes: [pyembroidery DstWriter.py](https://raw.githubusercontent.com/EmbroidePy/pyembroidery/master/pyembroidery/DstWriter.py),
[EduTech Wiki: DST](https://edutechwiki.unige.ch/en/Embroidery_format_DST).

**Cabecera: 512 bytes ASCII**, campos terminados en `\r` (0x0D), luego `0x1A` y relleno con
espacios (0x20) hasta el byte 512. Unidad: **0.1 mm**.

| Campo | Formato | Contenido |
|---|---|---|
| `LA:` | `%-16s` | etiqueta (nombre del diseño) |
| `ST:` | `%7d` | número de puntadas |
| `CO:` | `%3d` | número de **cambios** de color (colores − 1 en un diseño normal) |
| `+X:` `-X:` `+Y:` `-Y:` | `%5d` | extensión desde el origen, 0.1 mm |
| `AX:` `AY:` | `+%5d` / `-%5d` | posición de la última puntada respecto al inicio |
| `MX:` `MY:` | `+%5d` | multivolumen; 0 |
| `PD:` | `******` | multivolumen; fijo |
| `AU:` `CP:` `TC:` | opcionales («extended») | autor, copyright, `TC:#RRGGBB,descripción,clave` por hilo — **pocas máquinas los leen** |

**Cuerpo: registros de 3 bytes**, desplazamiento **relativo** en ternario balanceado. Y va invertida
(Y positivo hacia arriba en DST). Cada eje suma ±1, ±3, ±9, ±27, ±81 → **máx. ±121 = 12.1 mm**.

| Bit | 7 | 6 | 5 | 4 | 3 | 2 | 1 | 0 |
|---|---|---|---|---|---|---|---|---|
| **b0** | y+1 | y−1 | y+9 | y−9 | x−9 | x+9 | x−1 | x+1 |
| **b1** | y+3 | y−3 | y+27 | y−27 | x−27 | x+27 | x−3 | x+3 |
| **b2** | **c0** | **c1** | y+81 | y−81 | x−81 | x+81 | 1 | 1 |

| Comando | b2 (sin desplazamiento) | Nota |
|---|---|---|
| Puntada | `0x03` + bits de eje | c0=0, c1=0 |
| Salto (jump) | `0x83` + bits de eje | mueve el bastidor sin coser |
| Cambio de color / Stop | `0xC3`, b0=b1=0 | el mismo código; la máquina decide aguja |
| Lentejuela | `0x43` | modo secuencia |
| Fin | `0xF3`, b0=b1=0 (`00 00 F3`) | |

- **Trim:** DST **no tiene** comando de corte. Convención: N saltos seguidos (normalmente 3, hasta 5,
  configurable en la máquina) disparan el corte; pyembroidery escribe `(+2,+2) (−4,−4) (+2,+2)` →
  desplazamiento neto 0. Movimientos > 12.1 mm se parten en varios saltos.
- **Colores:** DST no guarda colores. La secuencia de agujas/hilos viaja **aparte** (hoja de
  producción) o en formatos con asignación de aguja (TBF de Tajima, DSB/U01 de Barudan).
- **[INFERENCIA]** Archivos escritos por Wilcom terminan con un `0x1A` extra: `(tamaño−512) % 3 == 1`.
  Útil para reconocer el origen de los DST de Diseño.

### 3.2 Quién lee qué

**[HECHO]** ([EduTech Wiki: Embroidery format](https://edutechwiki.unige.ch/en/Embroidery_format))

| Formato | Marca | Notas |
|---|---|---|
| **DST** | Tajima | Lo leen prácticamente todas las industriales (Tajima, Barudan, Happy, SWF, Ricoma, ZSK, Melco, Brother PR) **[INFERENCIA, verificar por modelo]** |
| TBF | Tajima | con dirección de aguja ([Wilcom/Tajima](https://wilcom.com/tajima)) |
| DSB, U01 | Barudan | |
| TAP | Happy | |
| DSZ | ZSK | |
| EXP | Melco, Bernina | |
| PES / PEC | Brother, Babylock | |
| JEF | Janome · VP3 Pfaff · HUS Husqvarna · XXX Singer | |
| EMB | Wilcom (propietario, objetos) | **No se puede escribir** sin Wilcom |

### 3.3 Cómo llegan los diseños a la máquina

**[HECHO]**

- **USB** (memoria) — universal en máquinas actuales.
- **Serial** en máquinas viejas (cables tipo Q/R, 9600 o 38400 baudios).
  ([Wilcom: machine connections](https://help.wilcom.com/portal/en/kb/articles/machine-connections))
- **LAN nativa Tajima**: máquinas con red buscan un «design spooler» en la red; también por código de
  barras. Pulse **XPressNet** manda diseños a las marcas populares y recoge datos de producción de la
  mayoría de las Tajima. ([Pulse XPressNet](https://dgml14.pulsemicro.com/pulse-products-xpressnet.htm))
- **Wilcom EmbroideryConnect**: un dispositivo por máquina conectado al puerto USB, que recibe por
  la red local y se presenta como memoria USB; nombra Tajima, Barudan, ZSK, Ricoma, SWF.
  ([EmbroideryConnect](https://docs.wilcom.com/embroiderystudio/28/en/OnlineHelp/Production/embroideryhub/embroideryhub-3.htm))
- **PulseID (DG.NET SaaS)**: crea el diseño al entrar el pedido del e-commerce, lo manda con la orden
  de trabajo y reporta estado de producción. ([Tajima](https://www.tajima.com/?p=605))

**[INFERENCIA]** «Mandar directo a las máquinas» exige: (1) saber marca/modelo/puerto de cada
máquina, (2) un formato que la máquina acepte (DST casi seguro), (3) un canal: carpeta de red +
memoria USB (hoy), spooler LAN (si las Tajima tienen LAN) o un emulador USB-red por máquina, y (4)
**una hoja de producción** con la secuencia de hilos IRIS y agujas, porque el DST no la lleva.
**[PROPUESTA]** Nunca a máquina sin aprobación humana (§6.3).

---

## 4. Parámetros profesionales de digitalización

**[UNITAM]** Los umbrales de advertencia ya en uso están en `datos-reales/negocio/bordabilidad.json`
(estado `EXTERNO`, sin confirmar con UNITAM): letra block ≥ 7 mm, small block ≥ 4 mm, línea ≥ 1 mm,
contorno satín ≥ 1.5 mm, puntada máx. 12.5 mm, aviso > 8 colores, área ≥ 1 mm². Tope de 12 hilos
del ERP (`limites-logo.ts`).

### 4.1 Por tipo de puntada (cifras publicadas)

| Parámetro | Valor típico | Fuente |
|---|---|---|
| Separación satín / tatami | 0.3–0.6 mm rango normal; satín estándar ≈ 0.40 mm (≈ 60 RPI); > 70 RPI corta tela, < 50 RPI transparenta | [Wilcom recognition](https://better-wilcom-docs.pages.dev/wilcom-docs/Production/convert/Advanced_recognition_settings), [DrawStitch](https://www.drawstitch.com/blog/knowledge-base/how-to-digitize-satin-stitches/) |
| Tatami por omisión | 0.40 mm (blog) / 0.25 mm (Ink/Stitch) | [embroideryhoopstore](https://embroideryhoopstore.com/blogs/articles/stop-the-bulletproof-logo-dialing-in-wilcom-2025-density-spacing-without-losing-coverage), código Ink/Stitch |
| Largo de puntada tatami | 4 mm normal (1 500 pts/in²); 6 mm → 1 000 pts/in² | [Ann the Gran](https://community.annthegran.com/FILES%2f2016%2f11%2fCommonEmbStitchMatrix-2-11-10.pdf.axdx) |
| Satín: ancho máximo | **≈ 10 mm** recomendado, hasta 12 mm, ~15 mm riesgoso (enganches) | [Wilcom blog](https://wilcom.com/resources/blog/mastering-basic-stitch-types-satin-stitch-and-tatami-stitch) |
| Satín: split | «Auto Split» parte las largas; Wilcom sugiere ~7 mm para conservar efecto satín | [Wilcom split satin](https://docs.wilcom.com/embroiderystudio/28/en/OnlineHelp/Quality/quality/quality-17.htm) |
| Satín: ancho mínimo | 1.0–1.5 mm (Melco: 1.2 mm); una columna de 1 mm puede coser 0.7 mm | [ASI](https://members.asicentral.com/news/how-to/may-2018/keep-your-small-letters-crisp/), [Melco](https://melco.zendesk.com/hc/en-us/article_attachments/200735289) |
| Texto: altura mínima | 5 mm mixto; mayúsculas ≥ 3.8 mm; Custom Ink 6.35 mm; Melco 5 mm prenda / 6.35 mm gorra | [AB Digitizing](https://abdigitizing.com/how-to-digitize-small-text-for-embroidery-under-5mm-without-messing-up/), [Custom Ink](https://www.customink.com/help_center/embroidery-design-tips) |
| Texto diminuto | satín colapsa → puntada corrida o triple | ídem |
| Compensación de tirón | +15–20 % de ancho en letras chicas; satín encoge más (puntada larga) | [ASI](https://members.asicentral.com/news/how-to/may-2018/keep-your-small-letters-crisp/), [TrueDigitizing](https://www.truedigitizing.com/blog/mastering-pull-and-push-compensation-in-embroidery-digitizing-a-complete-guide) |
| Umbral Wilcom «satín ancho» / «letra» | cabe círculo de 4 mm / no cabe uno de 2 mm | [Wilcom Auto Fabric](https://docs.wilcom.com/embroiderystudio/28/en/OnlineHelp/Digitizing/properties/properties-9.htm) |
| Clasificación por ancho (PulseID por omisión) | 1–5 pts corrida, 6–15 «steil», 15–70 satín, > 70 relleno (en «embroidery points») | [PulseID](https://webapi.pulseidconnect.com/Documentation/Autodigitize) |
| Trim | cortar si el salto > 2.5 mm (PulseID por omisión); remates alrededor del corte | ídem |

### 4.2 Por tela (Wilcom Auto Fabric — sólo cualitativo publicado)

**[HECHO]** ([About auto fabrics](https://docs.wilcom.com/embroiderystudio/28/en/OnlineHelp/Digitizing/properties/properties-9.htm))

| Tela | Densidad | Tirón | Base | Otro | Prenda UNITAM típica **[INFERENCIA]** |
|---|---|---|---|---|---|
| Algodón tejido ligero | estándar | estándar | mínima | — | camisa popelina |
| Mezclilla / gabardina pesada | menor (más espaciado) | mínimo | — | puntadas más largas | pantalón, filipina de gabardina |
| Lycra / punto elástico | algo menor | **mayor** | zigzag extra | — | deportiva |
| **Piqué / polo** | algo más suelta | (más, según terceros) | **borde + zigzag extra** | largos ajustados | **polo** |
| Polar | más espaciado | mayor | pesada | — | chamarra |
| Satín / seda | menor | menor | mínima | puntadas finas | — |
| Nylon / deportiva | — | moderado | borde extra | puntadas más cortas | dry-fit |
| **Gorra estructurada** | **más densa** | — | **borde fuerte** | más remates | gorra |

- **[HECHO] Gorra / 3D puff** (fuentes de terceros, discrepan): satín sobre espuma con separación
  0.16–0.30 mm; columnas de 4–10 mm (< 3 mm no levanta la espuma; > 7–12 mm «zona de peligro»);
  secuencia base plana → **pausa (stop) para poner la espuma** → satín 3D con extremos «tapados».
  ([Ignition Drawing](https://www.ignitiondrawing.com/blog/working-with-3d-puff-embroidery-part-1),
  [Digit-It](https://knowledgebase.digit-it.com/knowledge-base/article/3d-puff-embroidery-digitizing),
  [embroideryhoopstore](https://embroideryhoopstore.com/blogs/articles/clean-3d-puff-on-hats-starts-in-wilcom-split-long-satins-cap-the-ends-and-stop-foam-blowouts))
  Gorra: bastidor curvo y estabilidad variable; secuencia **desde el centro hacia afuera y de abajo
  hacia arriba** es práctica común **[INFERENCIA: no encontré fuente primaria]**.
- **[INFERENCIA]** No hay tabla numérica pública por tela: **cada taller la calibra**. La tabla real
  de UNITAM está en las plantillas de Wilcom de su equipo de Diseño — es el dato que hay que pedir.

---

## 5. Validar un motor propio contra Wilcom

### 5.1 Lo que dicen las capturas (referencia dura)

**[HECHO]** (capturas en `INV. WILCOM/`):

| Caso | Arte | Salida Wilcom | Puntadas | Colores / stops | Trims |
|---|---|---|---|---|---|
| Auto-Digitizing Concept (`Wilcom API own thread chart.png`) | TargetLogo.png 512×512 px a 96 DPI = 135.5 mm, 252 colores | TrueView 684×684 px a 128 DPI = **135.8 mm**, en **1.045 s** | **20 660** | 2 / 2 | **3** |
| Bimbo (`BimboDemoWilcom.png`) | SVG→PNG 1200×562 px = 317.5×148.7 mm, 624 colores | TrueView 505×236 px a 128 DPI = **100.4 × 46.9 mm**, carta Isacord 40 | **8 360** | 3 / **4** (Spanish Moss 5770 dos veces) | **18** |
| Recolor Design Concept (`wilcom api demo - change color.png`) | e4-1028.EMB | 86.8 × 71.1 mm; colorway + carta .TCH; cambio a Madeira Classic 40 | **10 573** | 2 / 4 | **4** |

**[INFERENCIA] Cifras derivadas:**

| Caso | Área de referencia | Puntadas/cm² |
|---|---|---|
| Target (círculo lleno Ø135.8 mm; el anillo blanco interior **sí se bordó**, en amarillo) | 144.8 cm² | **≈ 143** |
| Bimbo (caja 100.4 × 46.9) | 47.1 cm² de caja | **≈ 178** de caja (más por área cubierta) |
| e4-1028 (caja) | 61.7 cm² de caja | **≈ 171** de caja |
| Regla de la industria, relleno sólido | — | 1 500–2 000 pts/in² = **233–310 pts/cm²** ([Ann the Gran](https://community.annthegran.com/FILES%2f2016%2f11%2fCommonEmbStitchMatrix-2-11-10.pdf.axdx), [Blankstyle](https://www.blankstyle.com/embroidery-stitch-estimator.pdf)) |

Lecturas: (a) el auto-digitalizado del Target es **más ligero** que la regla de la industria
(puntada larga y/o separación amplia) — sirve de cota inferior; (b) en Bimbo, «quitar fondo» dejó el
fondo blanco de la bandera como objeto (Spanish Moss) y se cosió **en dos tramos** (stops 1 y 3), es
decir, **la secuencia automática no es óptima**; (c) 18 trims en 10 letras + ® ≈ un corte por isla —
el motor de Wilcom no conecta letras con viajes por debajo; (d) los 624 colores del arte (antialias)
se redujeron a 3: la reducción de color es la etapa decisiva y ya existe en `src/lib/vector/`.

### 5.2 Protocolo de validación propuesto

**[PROPUESTA]**

1. **Réplica sintética:** reproducir los 3 casos (Target y Bimbo son reproducibles con arte
   público) y comparar: medidas ±0.5 mm, colores/stops, puntadas en la **banda 140–180 pts/cm²**
   para rellenos auto-digitalizados, trims ≤ islas + colores. Es una prueba de cordura, no de calidad.
2. **Banco UNITAM (el que importa):** 50–100 logos reales con su **arte original + EMB/DST final de
   Diseño + foto/escaneo del bordado + tela + tamaño**. Para cada uno:

| Métrica | Cómo | Meta v1 |
|---|---|---|
| Puntadas | motor vs DST de Diseño | ±15 % |
| Colores / stops | igualdad exacta de colores; stops ≤ Diseño + 1 | — |
| Trims | motor vs Diseño | ≤ 1.5 × |
| Medidas | caja | ±1 mm |
| Cobertura | IoU de la máscara de puntadas vs máscara del DST de Diseño | ≥ 0.92 |
| Puntadas < 0.5 mm y > 12.1 mm | conteo | 0 «confeti»; saltos partidos |
| Render | ΔE00 medio y SSIM del render vs foto del bordado real recortada | ΔE00 < 5 |
| **Útil para Diseño** | diseñador califica 1–5 + minutos de ajuste en Wilcom | ≥ 60 % «ajuste < 10 min» en logos planos |
| **Cosido real** | 10 logos cosidos en máquina UNITAM, sin roturas/nidos, revisados por Diseño | 0 defectos graves |

3. **Modo sombra** 4–6 semanas: el motor propone en paralelo, Diseño trabaja igual; se mide sin
   tocar producción.

### 5.3 Datos internos que hacen falta

**[UNITAM]** Lo que ya hay: vector por color en mm (`src/lib/vector/`), umbrales externos
(`bordabilidad.json`), 301 hilos IRIS con clave (`colores-hilo.json`): **113 con RGB del ERP
(`pvcatcolor`) y 188 RGB estimados** por orden de Diego (`colorEstimado`), render de textura
(`src/lib/bordado-render.ts`, explícitamente «vista, no producción») y la interfaz vacía
`BorradorDePuntadas` (`src/lib/paquete-de-arte.ts:29`) esperando un motor.

Lo que falta (todo lo tiene Diseño o Producción):

| Dato | Para qué | Quién |
|---|---|---|
| 50–100 juegos arte + **EMB + DST** + foto del bordado + tela + tamaño + minutos invertidos | banco de validación y calibración | Diseño |
| Marca, modelo, nº de cabezas/agujas, puertos (USB/LAN/serial) y formato que lee cada máquina | escritor de formato y canal de envío | Producción |
| Carta IRIS en **.TCH o CSV con RGB** exportada del Wilcom de Diseño | sustituir los 188 RGB estimados; render honesto | Diseño |
| Plantillas/estilos de Wilcom por tela (densidad, base, tirón, largo) | la tabla por tela de §4.2 con números reales | Diseño |
| Versión de Wilcom y nº de licencias (e4.5 perpetua vs 2025/2026 suscripción) | importación DST/SVG y costo actual | Sistemas |
| Volumen: logos **nuevos** por día, % recodificaciones, minutos promedio por logo | tamaño real del ahorro | Diseño / ERP |
| Cotización real de Wilcom EWA si existe | comparación de costo | Diego |
| Fuentes de letra que usa Diseño (ESA) | motor de letras | Diseño |

---

## 6. Propuesta para UNITAM

### 6.1 Decisión de lenguaje

| | TypeScript (navegador + servidor) | Servicio Python (Ink/Stitch / shapely) |
|---|---|---|
| Reuso | `src/lib/vector/` ya entrega polígonos por color en mm | se re-hace el puente SVG |
| Vista en tablet | instantánea, sin red, en Web Worker | ida y vuelta al servidor |
| Geometría | falta: offset/buffer y eje medio (clipper2-js, librerías de Voronoi) | shapely/networkx maduros |
| Despliegue | Vercel actual | otro servidor (Vercel Python limitado; los servicios del puente ya corren en la red local) |
| Licencia | código propio | Ink/Stitch GPL: sólo como proceso aparte |

**[PROPUESTA]** Núcleo en **TypeScript** (vista y estadísticas al instante en mostrador; un solo
lenguaje en el repo). **Ink/Stitch sin modificar**, como servicio interno separado, **sólo como
oráculo** en las pruebas (comparar puntadas/cobertura) y como respaldo temporal para generar
borradores para Diseño mientras el motor propio madura. Nada de su código entra a `src/`.

### 6.2 Fases

| Fase | Entrega | Valor | Riesgo | Esfuerzo **[INFERENCIA]** |
|---|---|---|---|---|
| **F0 · Datos** | banco de §5.3 (≥ 50 logos), carta IRIS .TCH, máquinas | sin esto nada se puede medir | depende de Diseño | 2–3 semanas calendario |
| **F1 · Lector DST + estadísticas + TrueView de lo real** | parser DST/DSB/EXP en TS; puntadas, stops, trims, medidas; render de **las puntadas reales** que hizo Diseño | costeo por puntadas, vista fiel para firma y para el PDF del cliente, **sin riesgo de calidad** (es el archivo final) | bajo | 2–3 semanas |
| **F2 · Motor v0 de puntadas** | por cada región de color: ancho local (transformada de distancia) → corrida/triple < 1 mm, satín 1–10 mm por eje medio con split, tatami > 10 mm con filas + grafo euleriano + viaje interior; base y compensación por tela desde una tabla; secuencia por color e islas; trims; DST + hoja de producción | **borrador** + estimación de puntadas al cotizar | medio | 6–10 semanas |
| **F3 · Render tipo TrueView** | cada puntada como cápsula con normal de cilindro, brillo anisotrópico Kajiya-Kay a lo largo de la puntada, oclusión en extremos, sombra proyectada, PNG con alfa a 128 DPI; composición sobre la prenda con `bordado-en-prenda.ts` | vista «bordada» sin Wilcom; sustituye la textura sintética actual | medio | 3–5 semanas (paralelo a F2) |
| **F4 · Piloto en sombra con Diseño** | Diseño recibe DST + SVG + hoja; importa en Wilcom (abre DST y reconoce objetos), ajusta y guarda EMB; se miden minutos | número real de ahorro | organizacional | 4–6 semanas |
| **F5 · Letras** | fuentes de bordado propias (satín por eje medio de TTF ≥ 7 mm; < 5 mm corrida) o importación de las ESA que Diseño ya usa | nombres/textos sin digitalizador | alto en < 6 mm | 4–8 semanas |
| **F6 · Envío a máquina** | carpeta de red por máquina → spooler LAN o puente USB-red; aprobación de Diseño obligatoria | menos memorias USB | según máquinas | según F0 |

Encaje con el repo: F1–F3 llenan `BorradorDePuntadas` (`proveedor: "motor-unitam"`, `dst`,
`vistaPng`, `puntadas`, `colores`) que hoy sale en `null`; el paquete de arte ya prevé ese campo.

### 6.3 Qué tanto es automatizable — honesto

| Tipo de arte | Auto-digitalizado útil **[INFERENCIA]** | Por qué falla |
|---|---|---|
| Logo plano, 2–6 colores, formas ≥ 1.5 mm (la mayoría de uniformes corporativos) | **Sí, como borrador**; 10–30 min de ajuste en vez de 45–90 | ángulos de satín en curvas, orden de capas, compensación en piqué |
| Texto ≥ 7 mm en fuente sencilla | parcial | el auto-digitalizado trata letras como formas y las rellena con tatami ([Hatch/terceros](https://hoopingstation.com/blogs/articles/embroidery-case-file-how-to-rescue-a-bad-auto-digitized-hatch-design-without-wasting-a-full-day)); se resuelve con fuentes de bordado, no con trazado |
| Texto < 5 mm, contornos finos, detalles < 1 mm | **No** | el satín colapsa; necesita corrida a mano o rediseño |
| Degradados, sombras, fotografías | **No** | el auto-digitalizado depende de contraste; produce «confeti» que rompe hilo ([Wilcom: choosing suitable artwork](https://docs.wilcom.com/embroiderystudio/28/en/OnlineHelp/Automatic/bitmaps/bitmaps-2.htm)); PhotoStitch es otro producto |
| Arte pixelado o foto de un bordado | **No** sin limpiar | ya lo detecta `pre-analisis.ts` / compuerta de fidelidad |
| 3D puff, gorra, apliqué, parches | **No** en v1 | secuencia con pausas, espuma, curvatura |

- **[INFERENCIA]** Ni Wilcom, ni Hatch, ni Pulse dicen que su auto-digitalizador sustituya al
  digitalizador; todos lo venden como punto de partida. Pasar de 20–30 a ~5 personas exige ahorrar
  **75–80 % de las horas**: sólo es realista si (a) la mayoría de los logos nuevos son planos, (b) los
  repetidos/recodificaciones ya no pasan por Diseño (eso es del ERP: `cve_logo` reutilizable), y (c)
  el motor y las fuentes de letra cubren texto ≥ 7 mm. **Hasta tener el banco de F0 no hay manera
  honesta de prometer el 5.** Una meta defendible tras F4 es medir el % real; la de diseño del
  proyecto puede ser 40–60 % de horas en logos planos.
- **[PROPUESTA]** Regla dura: **ningún DST del motor va a máquina sin firma de Diseño**. Un archivo
  malo rompe agujas, hilo y prendas del cliente, y el costo de una corrida mala supera el ahorro.

### 6.4 Riesgos

| Riesgo | Mitigación |
|---|---|
| Calidad de puntada insuficiente en piqué/gorra | calibrar por tela con plantillas reales de Diseño; empezar por gabardina/popelina |
| Promesa visual al cliente que el bordado no cumple | F1 primero: render de **puntadas reales**; el render de borrador va con `<MarcaDemo>` / «aproximación» (regla de placeholder honesto) |
| Colores IRIS estimados (188 de 301) | carta .TCH de Diseño antes de F3 |
| Licencia GPL contaminando `src/` | Ink/Stitch sólo como proceso aparte; sala limpia; pyembroidery (MIT) con aviso |
| Patentes de render/auto-digitalización posteriores a 2010 | revisión legal antes de vender el motor a terceros |
| Diseño lo perciba como amenaza y no colabore en F0/F4 | posicionarlo como herramienta que quita lo repetitivo; sus plantillas son la fuente |
| Máquinas sin LAN | USB sigue siendo el canal; F6 es opcional |

### 6.5 Métricas de éxito

1. **Costeo:** puntadas estimadas al cotizar vs DST final: error mediano ≤ 15 %.
2. **Tiempo de Diseño:** minutos por logo nuevo (línea base en F0) ↓ ≥ 40 % en logos planos al final de F4.
3. **Aceptación:** % de borradores que Diseño usa como base (no rehace desde cero) ≥ 60 %.
4. **Producción:** 0 defectos graves (rotura/nido/hueco) atribuibles al borrador en piloto.
5. **Vista:** el cliente firma una vista cuyo ΔE00 medio contra la foto del bordado real es < 5.
6. **Tiempo de respuesta:** vista + puntadas en mostrador < 3 s en la tablet (Wilcom: 1.045 s en servidor).

---

## 7. Preguntas abiertas para Diego

1. ¿Hay **cotización de Wilcom EWA** (licencia inicial, cuota, precio por llamada de auto-digitalización)?
2. **Máquinas:** marca, modelo, cabezas, agujas y puerto (USB/LAN/serial) de cada una; ¿cómo llega hoy el archivo?
3. **Banco:** ¿puede Diseño entregar 50–100 logos con arte original, EMB, DST, foto del bordado, tela, tamaño y tiempo?
4. **Hilos:** ¿exporta Diseño la carta IRIS de Wilcom (.TCH/CSV con RGB)?
5. **Telas:** ¿qué plantillas/estilos por tela usa Diseño en Wilcom?
6. **Volumen:** logos nuevos por día, % recodificaciones, minutos promedio por logo, versión y nº de licencias de Wilcom.
7. ¿Se acepta la regla «nada a máquina sin firma de Diseño»?
8. ¿El motor es sólo para uso interno de UNITAM o se piensa vender/ofrecer a terceros? (cambia licencias y patentes)
