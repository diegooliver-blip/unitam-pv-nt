# Investigación 02 · Procesamiento clásico para fotos difíciles de logotipos

**Fecha:** 2026-10-06 · **Alcance:** sólo investigación; no se tocó `src/`. · **Lógica vigente al
escribir:** v18 (`conocimiento/logotipo/10-logica-de-tratamiento-de-fotos.md`), bitácora hasta
«v18 robustez» (`conocimiento/logotipo/11-bitacora-del-laboratorio.md`).

## 0. Método

1. **Primero lo que ya se probó.** Se leyeron el documento 10 (v18) y la bitácora completa; cada
   técnica de abajo se cruza con un modo de falla **medido** ahí, no con uno supuesto.
2. **Literatura:** artículo de origen de cada técnica y, cuando existe, su análisis de límites
   (fuentes al final, §5).
3. **Criterios explícitos para cada técnica** (columna «veredicto»):
   - **F · fidelidad:** ¿puede crear un trazo, mover una orilla más de 1 px, cambiar una letra o
     inventar un color? La fidelidad es sagrada: una técnica que *genera* contenido no entra al
     PNG entregado.
   - **D · determinismo:** misma foto + misma versión = mismo resultado, en Node (banco) y en el
     navegador (C18). Favorece TypeScript puro sobre WASM con SIMD/hilos o GPU.
   - **C · costo:** tiempo en el peor caso a ≤ 2400 px de lado, contra el p95 actual (≈ 10 s) y la
     meta (≤ 20 s).
   - **E · evidencia:** qué familia del banco o qué foto de validación lo movería.
4. **Principio que sale de la bitácora y ordena todo el informe — «filtrar la copia de decisión,
   nunca los píxeles entregados».** Lo que rompió iteraciones pasadas fue casi siempre que un
   filtro cambiaba los píxeles de los que luego se leen colores o se traza (mediana 3×3 que erosiona
   trazos, `supermuestreo.ts:CORRER_MEDIANA` = false; bilateral que deja mesetas,
   `pre-analisis.ts` ~2592; normalizar exposición que desplaza hilos, bitácora 2026-10-05 «A»;
   CLAHE descartado en §3.11 porque parte una tinta en dos capas). El pipeline ya aplica este
   principio a medias (`separarDelFondoRobusto` inunda sobre una copia con mediana). Todas las
   propuestas de §4 lo extienden: el filtro produce una **imagen guía** que decide máscara,
   caja o etiquetas, y los colores del PNG final siguen saliendo de la foto (con la luz pareja de
   §3.11, misma ganancia en los tres canales).

## 1. Mapa de fallas abiertas (de la bitácora) contra el que se juzga cada técnica

| id | Falla medida | Dónde nace (según la bitácora) |
|---|---|---|
| **F1** | 06 Burger King: el blanco de diseño entre letras y pan sale entero, a medias o nada según la variación (0/20 estables) | Percolación: la inundación (tope 12 por vecino) cruza o no según dónde el ruido de mosquito del JPEG forma una barda (`separarDelFondoRobusto`) |
| **F2** | 01 Kingston: bahías de papel brillante dentro de las letras; 0 huecos en o/g | Degradado suave del reflejo detiene la inundación; v15 resolvió parte (filo duro) |
| **F3** | 02 Svetia: brillos del plástico, lema amarillo borrado, verde claro de la hoja fundido | `sinIslasDeFondo` (color MEDIO de la isla, casi todo antialias) y la reducción de colores |
| **F4** | Variaciones tipo WhatsApp (brillo ±25 %, JPEG q40–85, reescala): 01 1/20, 02 4/20, 03 1/20 | Umbrales absolutos que el brillo cruza (`lum ≤ 90`), frontera tono→hilo |
| **F5** | `baja-resolucion` 96–160 px: orilla p95 3.3 %, huecos exactos 3.3 %, 800–3 400 nodos | La máscara binaria a la rejilla de la foto pierde contraformas de 1–2 px |
| **F6** | 03 Kinenergy y `bordado-tela-oscura`: la unión del rescate crece por la textura hasta la orilla; giro −37° contra 75° | Trama de tela con contraste en todas partes; sin giro por texto |
| **F7** | 04 gorila: degradados reparten el azul entre 3 hilos; lentes nunca llegan a candidato | Frontera de catálogo; distancia al fondo local |
| **F8** | 05 y 07: marcas de agua de banco de imágenes encima del logotipo | No hay paso que las trate (§3.9) |
| **F9** | Letrero sin soporte rectangular: `proporcion-aproximada` | `homografia` sólo con cuadrilátero de soporte |

## 2. Técnicas, una por una

Notación de costo: N = píxeles (≈ 5.8 M a 2400 px de lado; el análisis corre a 512 px, 0.26 M).

### 2.1 Rectificación de perspectiva y planos

**Qué hay hoy.** `pre-analisis.ts:homografia` (DLT de 4 puntos) + `proporcionReal` (Zhang y He,
focal `FOCAL_DE_CELULAR`), sólo con el cuadrilátero del soporte (cascarón convexo →
`cuadrilateroDe` → `refinarCuadrilatero`). Giro fino por `direccionDominante`.

**Literatura.**
- **LSD** (Grompone von Gioi et al., IPOL 2012): detector de segmentos en tiempo lineal, sub-píxel,
  sin parámetros que afinar y con control *a contrario* de falsas detecciones (≈ 1 por imagen
  de ruido). Mejor que Hough clásico para esto: Hough necesita umbral de votos y discretiza el
  ángulo; LSD da segmentos con orilla precisa y aguanta ruido e iluminación desigual.
- Con los segmentos: agrupar por dirección → dos puntos de fuga (intersecciones por mínimos
  cuadrados o RANSAC) → homografía afín-métrica (la técnica estándar de rectificación de
  documentos/letreros sin cuadrilátero visible).
- Para texto sin orillas: el ángulo de la **línea base** (histograma de proyección de la tinta
  rotada, o las orientaciones del tensor de estructura) da el giro fino; la ambigüedad de 90°/180°
  sólo la resuelve leer texto (§3.5 ya lo declara a propósito).

**Contra la bitácora.** Ayudaría en **F9** (letrero sin rectángulo completo: con dos orillas
paralelas basta para el punto de fuga) y algo en **F6** (03: las costuras de la mochila son
segmentos largos; hoy el giro sale −37°). No ayuda a la caja de 03, que es el cuello de botella real
(«la red ve sólo el triángulo»).

**Costo.** LSD ≈ O(N) con constante moderada: a 512 px, < 50 ms en TS. Hough probabilístico de
OpenCV.js similar, pero arrastra la dependencia (§2.10).

**Riesgo para el logotipo.** Bajo si la homografía se acepta sólo con evidencia (≥ 2 familias de
segmentos largos fuera de la tinta y reproyección coherente). Una homografía equivocada deforma
TODO el logotipo (proporción): por eso debe declararse y la proporción quedar como aviso, como hoy.
**Veredicto:** útil pero de segundo orden; no es la falla más pesada del banco.

### 2.2 Corrección de iluminación

**Qué hay hoy.** Superficie cuadrática ajustada sólo sobre el soporte, misma ganancia por canal
(§3.11); estiramiento p1–p99 para fotos oscuras/lavadas (`pipeline-logotipo.ts:normalizarLuz`, v18).
CLAHE descartado a propósito.

**Literatura.**
- **Retinex / MSR / MSRCR** (Jobson, Rahman, Woodell 1997): log(I) − log(I ∗ G_σ) a varias escalas,
  más una «restauración de color». Sus propios autores y estudios posteriores documentan
  **distorsión de color**, violación del mundo gris y artefactos de recorte por canal en zonas
  oscuras grandes; la restauración de color reduce la desaturación «a costa de la consistencia de
  color». Es un realce para el ojo, no una medida de reflectancia.
- **CLAHE:** el límite de recorte y el tamaño de teselas son dependientes del dominio; teselas
  chicas o límite alto amplifican ruido y producen bloques en las fronteras de las teselas; sobre
  color se aplica a L y puede correr el color. Sobre una tinta plana, dos teselas con histogramas
  distintos mapean la MISMA tinta a dos luminancias: exactamente el «parte una tinta en dos capas»
  que ya anotó §3.11.
- **División por fondo estimado (flat-field / *shading correction*):** modelo de dos capas
  (sombra × reflectancia); el fondo se estima con un **cierre morfológico** (o apertura, según
  tinta oscura o clara) de radio mayor que el trazo más grueso, o con un desenfoque muy grande, y la
  imagen se **divide** por él. Es la técnica estándar de microscopía y de documentos
  escaneados/fotografiados (Landini; Clouard; métodos *water-filling* para sombras de documentos).
  A diferencia de Retinex, es una sola ganancia por píxel aplicada igual a los tres canales: no
  cambia la cromaticidad.

**Contra la bitácora.** La división por fondo estimado es la mejor candidata para **F2** (el
degradado del reflejo en el papel de 01 deja de ser un degradado tras dividir: la inundación lo
cruza) y para la parte de **F4** que viene de umbrales absolutos de luz. Hoy la superficie
cuadrática no puede seguir un reflejo localizado (una cuadrática no tiene un pico angosto); un
cierre de radio ≈ 2 × grosor máximo de trazo sí.

**Riesgo.** (a) Si el radio es menor que la mancha de tinta más grande, el «fondo» estimado incluye
tinta y la divide contra sí misma (se aclara el centro de un relleno grande): por eso sólo para la
**copia de decisión** de la inundación, no para el PNG. (b) Retinex y CLAHE sobre el PNG
entregado: **no** (violan la regla de color de §5.2 y parten tintas).

**Costo.** Cierre con elemento cuadrado separable (van Herk/Gil-Werman) O(N) independiente del
radio; desenfoque de caja en 3 pasadas O(N). < 100 ms a 2400 px.

### 2.3 Reflejos y brillos

**Qué hay hoy.** `sin-reflejo.ts:sinReflejo` (franja recta que atraviesa ≥ 3 piezas, repintada con
sus flancos), `sinRayaDeLaOrilla`, `sinEmpaqueEnElMarco` (brillo = fino, toca el marco y es largo,
v17c), bahías con filo suave (v15). La iteración v18-rechazada ya usó **el modelo dicromático**
(«su centro cabe en α·fondo + β·blanco») y recuperó el lema de 02 correctamente; se rechazó por lo
que pasó río abajo, cuya causa no se midió.

**Literatura.**
- **Modelo de reflexión dicromática** (Shafer; Tan e Ikeuchi, TPAMI 2005): un píxel es la suma de
  una componente difusa (color del material) y una especular (color de la luz, ≈ blanco). Imagen
  «libre de especular» por cromaticidad máxima.
- **Yang, Wang y Ahuja (ECCV 2010):** la cromaticidad difusa máxima cambia suave en parches
  locales → se aproxima con un **filtro bilateral conjunto** guiado por la imagen libre de
  especular; > 200× más rápido que Tan-Ikeuchi en CPU. Implementable en TS en ~150 líneas.
- Métodos con redes (Real-world highlight removal con datos sintéticos, 2023; *UnReflectAnything*)
  repintan la zona: **generan** contenido → no entran al PNG.

**Contra la bitácora.** **F3** (brillos del plástico de 02, que la inundación detiene en filos
duros blancos) y la parte de **F2** que es brillo con tinte del papel. El modelo dicromático tiene
una firma que la bitácora ya midió útil: el brillo suma blanco; una tinta de otro color no.

**Riesgo.** Alto sobre blancos de diseño (06): un blanco de diseño ES «α·fondo + β·blanco» con α=0.
La guarda que ya funcionó en v15 (filo duro > 200 en ≥ 50 % del perímetro = diseño; el reflejo
tiene orilla suave) debe acompañar a cualquier detector de brillo. Usar como **máscara de «no
confiar en este píxel para decidir»**, no para repintar.

**Costo.** Lineal; el bilateral conjunto con rejilla (*bilateral grid*) o el guiado de §2.4 lo deja
en O(N).

### 2.4 Denoise y deblur que preservan bordes

**Qué hay hoy.** Bilateral 5×5 brute-force (`pre-analisis.ts:bilateral`) cuando hay grano;
`alisarSoporte` (promedio de caja sólo entre píxeles parecidos al soporte; lineal, sin mesetas);
mediana para la copia de la inundación si `RUIDO_TOLERABLE`; mediana del supermuestreo apagada.

**Literatura.**
- **Bilateral** (Tomasi y Manduchi 1998): O(N r²) directo; inestable donde un píxel de orilla tiene
  pocos vecinos parecidos → **inversión de gradiente** y las «mesetas» que el código ya reporta.
- **Filtro guiado** (He, Sun, Tang, ECCV 2010/TPAMI 2013): salida = transformación lineal local de
  la guía; preserva orillas como el bilateral **sin inversión de gradiente**, con algoritmo exacto
  O(N) (sólo sumas de caja) para gris y color. Con la propia imagen como guía y ε chico, alisa el
  interior de una tinta plana y deja el salto tinta/fondo. *Fast guided filter* (2015) lo hace a
  ¼ de resolución con pérdida mínima.
- **Non-local means** (Buades, Coll, Morel 2005): promedio ponderado por parecido de parches; mejor
  detalle que filtros locales, pero O(N · ventana · parche) — con tablas de suma de área ≈ 50× más
  rápido, todavía caro en TS a 2400 px. Su fuerza es ruido gaussiano; el ruido de mosquito del JPEG
  es estructurado y alineado a orillas, donde NLM ayuda menos.
- **Difusión anisotrópica** (Perona y Malik 1990): difunde dentro de regiones y frena en orillas.
  Iterativa (decenas de pasos), con parámetro de orilla k sensible al contraste: una letra de bajo
  contraste se difunde. Hoy no aporta sobre el filtro guiado.
- **Deblur:** deconvolución (Wiener / Richardson-Lucy) necesita el núcleo; ciega es inestable y
  produce *ringing* (anillos claros y oscuros) que el pipeline ya sabe que se cuentan como color
  (R2: «anillo oscuro del JPEG agrupado como color propio»). **Unsharp mask**: mismo problema de
  sobre-impulso (halo blanco junto a la letra). Ninguno al PNG entregado.

**Contra la bitácora.** **F1** es exactamente «ruido estructurado de JPEG dentro del blanco que
decide si la inundación cruza». Un filtro guiado con ε del orden de la varianza del mosquito,
aplicado a la **copia de decisión**, borra la barda aleatoria y deja el filo real (salto > 200 del
borde de letra). Ayuda a **F4** (la variación cambia dónde cae el ruido; el filtro quita esa
dependencia). Reemplazar el bilateral 5×5 por el guiado quita las mesetas que hoy obligan a
`alisarSoporte`.

**Riesgo.** Trazos de 1 px con contraste bajo pueden alisarse (como la mediana). Por eso el guiado
se usa para DECIDIR y se mide en `baja-resolucion` (donde están los trazos finos) antes de nada.

**Costo.** Guiado color: ~10 pasadas de caja sobre N → 100–250 ms a 2400 px en TS; a 512 px,
≈ 10 ms.

### 2.5 Super-resolución ligera

**Qué hay hoy.** `supermuestreo.ts:supermuestrearYAplanar`: binomial 3×3 + **bilineal** ×f (hasta
×4, lado objetivo 960) de color y máscara, y aplanado a la paleta. Bilineal «no crea colores fuera de
la recta entre vecinos» — propiedad buscada.

**Literatura.**
- **Bicúbica / Lanczos:** más nítidas que bilineal pero con sobre-impulso (Lanczos y Catmull-Rom
  salen del rango de los vecinos) → halo que el aplanado debe absorber.
- **ESPCN** (Shi et al. 2016) y **FSRCNN** (Dong et al. 2016): redes de ~10–60 k parámetros,
  sub-píxel al final, ×2 en milisegundos; en OpenCV `dnn_superres` ESPCN ×2 ≈ 9 ms/imagen con PSNR
  ≈ 32.7 dB en General100, FSRCNN ≈ 22 ms y 32.9 dB. Corren en `onnxruntime-web` (ya es
  dependencia), típicamente sobre el canal Y con la croma bicúbica.
- **Real-ESRGAN** (Wang et al. 2021): degradaciones de segundo orden y filtro sinc para quitar
  *ringing*; la literatura posterior de super-resolución de texto (TEXTS-Diff 2026, *Diffusion-based
  blind text SR* 2023) documenta que los métodos tipo ESRGAN **«generan trazos inexactos»** y
  alucinan en regiones de texto. Es un generador: inventa detalle.

**Contra la bitácora.** El hueco de **F5** no es nitidez para el ojo: es la posición de la orilla
y la existencia de contraformas de 1–2 px. Una red ×2 entrenada en fotos naturales (PSNR) tiende a
**cerrar** huecos chicos o a abrir falsos según su prior. Real-ESRGAN: descartado por fidelidad.
ESPCN/FSRCNN: aporte marginal sobre bicúbica en orillas de dos tonos y riesgo no medido en letras;
además el modelo es un artefacto más que versionar y determinar (C18: el WASM de ORT con SIMD/hilos
puede no dar los mismos bits entre plataformas).

**Lo que sí ayuda (clásico):** tratar la máscara como **campo continuo** en vez de binario
(§4, mejora 1): estimar por píxel la fracción de tinta α ∈ [0,1] proyectando el color sobre la
recta fondo→tinta (desmezcla lineal, la misma idea de `fundirMezclas`), interpolar α (bicúbica
acotada a [0,1]) y cortar en 0.5. Es la contorneada sub-píxel de *marching squares* sobre la
isolínea 0.5: la orilla queda donde la foto dice, sin inventar.

**Veredicto:** redes de SR **no** al PNG entregado ni a la máscara. A lo más, ESPCN como señal
auxiliar para el localizador en 48–64 px (caja, no forma), y sólo si el banco lo demuestra.

### 2.6 Cuantización de color perceptual

**Qué hay hoy.** ColorThief (median cut modificado) → `elegirK` agrupa tonos (ΔE ≤ 10) y funde
mezclas con el fondo real → hilos por clusters de enlace completo ΔE00 ≤ 20 (`hilos-mapa.ts`, v16).

**Literatura.**
- **Median cut** (Heckbert 1982): partición recursiva de la caja de color; rápido, determinista,
  pero divide por volumen poblado, no por modos: un color con poca área (un lema fino) puede quedar
  en una caja con su vecino.
- **k-means** en espacio perceptual: CIELAB predice mal el tono en azules (corrimiento de tono al
  cambiar croma); **OKLab** (Ottosson 2020, ya en CSS Color 4) se ajustó con datos CAM16/IPT y es
  más lineal en tono, sobre todo azul–violeta. Para k-means es una conversión de 3×3 + raíz
  cúbica: barato. Determinista si se inicializa con la paleta de median cut (no k-means++ al azar).
- **Mean-shift** (Comaniciu y Meer, TPAMI 2002): busca **modos** de la densidad sin fijar k; el
  ancho de banda es el único parámetro y tiene sentido físico (ΔE). Encaja con «un hilo por modo».
  Costo O(n·iter) sobre el histograma (≤ 32³ celdas), no sobre píxeles: barato.
- **Paleta fija de hilo:** asignar a la paleta del catálogo con margen / histéresis (ya propuesto en
  la bitácora). Bloqueado hoy: IRIS sin RGB (`SE_PUEDE_EMPAREJAR` falso).

**Contra la bitácora.** **F4/F7**: el brillo ±25 % mueve L sobre todo; agrupar con L a medio peso
(la idea de la rama wip «Lab con luminosidad a medio peso», nunca medida sola) estabiliza el número
de clusters ante exposición. **Riesgo directo de F3:** el verde claro de la hoja de 02 se distingue
del verde **por L**; bajar el peso de L lo funde aún más. Por eso: sólo como prueba en el banco con
los 58 casos con `nColores` verdadero × 6 variaciones (el calibrador de v16), y nunca sin el control
de 02 (d).

**Veredicto:** cambio de espacio a OKLab para la etiqueta de píxeles (no para la lectura de hilos,
que ya va en ΔE00) — prioridad media; mean-shift en vez del umbral de ganancia del codo — prioridad
baja (v16 ya resolvió buena parte).

### 2.7 Separación de tela y textura de bordado

**Qué hay hoy.** Grano σ de Immerkær y textura; `enLaTrama` aprende la tela del anillo y recorta la
tinta de otro color; `rescateGiradoEnTela` con umbral `lum ≤ 90` (iteración F: el relativo no movió
la familia).

**Literatura.**
- **Filtrado en frecuencia:** una trama periódica concentra energía en picos del espectro de
  Fourier, ortogonales a la orientación de las líneas; poner a cero esos picos (*notch*) y volver
  al espacio quita la trama y deja lo no periódico (el logotipo). Es la técnica clásica de inspección
  de tejidos.
- **Gabor** multi-escala y multi-orientación (1 octava, 30°): la respuesta de energía separa
  textura regular de lo que la rompe; usado para segmentar defectos (= «lo que no es tela»).
- **Morfología:** apertura/cierre de área (*area opening*) o granulometría quita estructuras
  menores que el período de la trama sin tocar formas más grandes.

**Contra la bitácora.** **F6**: el modo de falla medido es que «la unión del rescate crece por la
textura de la tela hasta la orilla» y que el clásico «elige por contraste y la trama tiene contraste
en todos lados». Una **energía de Gabor / residuo tras notch** da una señal de «no es tela» que no
depende de brillo absoluto (afín-invariante, que era lo que buscaba la iteración F) ni de contraste
local. Para el bordado en sí (la puntada del logotipo también es textura), el notch con la
frecuencia **aprendida en el anillo** (fuera de la tinta) sólo quita la trama de la tela, no la de
la puntada si su período/orientación difiere.

**Riesgo.** Si la puntada del logotipo comparte período con la tela, el notch borra parte del
relleno. Uso: **copia de decisión** para localizar y para la unión del rescate; jamás al PNG.

**Costo.** FFT 2D 512×512 en TS ≈ 30–80 ms (radix-2, determinista); banco de Gabor 4 orientaciones
× 2 escalas por convolución separable aproximada ≈ 100 ms a 512 px.

### 2.8 Binarización adaptativa para logotipos de un color

**Literatura.**
- **Sauvola y Pietikäinen (2000):** T = m·(1 + k(s/R − 1)); **Wolf y Jolion (2004):**
  T = m − k(m − L)(1 − s/R), normalizado por el mínimo de la imagen y el máximo de s: más robusto a
  bajo contraste. Con **imágenes integrales** (Shafait et al. 2008) cuesta como Otsu, independiente
  de la ventana (≈ 20× más rápido que el ingenuo), a cambio de dos integrales O(N) en memoria.
  Sauvola rinde mejor en imágenes no documentales que en documentos degradados.
- Fallan en: orillas de manchas grandes (la ventana entera es tinta → umbral sobre el ruido), y
  logotipos de varias tintas (no es su caso).

**Contra la bitácora.** **F5** en `baja-*-bar-negro`, `roga-placa` y la mitad monocolor de la
familia: la inundación con tope 12 por vecino depende de un camino de píxeles parecidos; Wolf decide
por estadística local y no percola. Candidato natural como **segunda máscara** que la compuerta
compara (`compuerta-fidelidad.ts`), sólo cuando `elegirK` da 1 tinta + fondo.

**Riesgo.** Bajo para la forma (no genera píxeles; decide tinta/no tinta). Riesgo de rellenar
contraformas chicas si la ventana < 2× trazo; ventana proporcional al grosor de trazo (transformada
de distancia de la máscara inicial).

### 2.9 Limpieza morfológica y simplificación de contornos

**Qué hay hoy.** `sinFragmentos` (motas de 1–2 px fijas), `sinIslasDeFondo` (`ISLA_MAXIMA` 5 %),
`sinHalo` (pelado de `PROFUNDIDAD_DEL_HALO` 3 px), vtracer + RDP en mm, `contornoDe` con cuerdas
empujadas afuera (v14).

**Literatura y propuesta.** Aperturas de **área** (no de forma) con umbral relativo al grosor de
trazo medido por **transformada de distancia** (el doble del radio inscrito mediano de la tinta):
una mota de 2 px es ruido en un logotipo de trazo 12 px y es el punto de una «i» en uno de trazo
2 px. El umbral fijo de 1–2 px es la versión sin escala de eso. Para el contorno al ERP, v14 ya es
conservador; la simplificación (RDP/Potrace) importa poco desde que «el vector no es el producto».

**Contra la bitácora.** **F3**: `sinIslasDeFondo` decide por el color MEDIO de la isla, «casi todo
antialias» en trazos de 2–3 px. El arreglo clásico es decidir por el color del **núcleo** (píxeles a
distancia ≥ 1 de la orilla de la isla, o el percentil de mayor distancia al fondo), que fue
exactamente lo que hizo v18-rechazada con buen resultado local. El fallo fue río abajo, no de la
técnica.

### 2.10 Marcas de agua (F8)

Las marcas de agua de banco de imágenes son patrones semitransparentes repetidos; la literatura
clásica estima el patrón por autocorrelación/mediana de gradientes entre repeticiones y lo resta.
Requiere estimar α de la marca por píxel; error = trazo inventado o borrado sobre el logotipo.
**No se recomienda**: el caso de uso real (arte de un cliente) rara vez la trae, y la respuesta
honesta es pedir el archivo sin marca. Se deja como aviso («la imagen trae marca de agua»), no como
limpieza.

### 2.11 ¿OpenCV.js o TypeScript propio?

- **OpenCV.js** completo ≈ 7.6–8 MB (wasm ≈ 6 MB); con build propio sin `dnn`, `calib3d`,
  `features2d`, `photo` baja a 3–4 MB. Trae guiado (en contrib, `ximgproc`, no en el build
  estándar), CLAHE, morfología, Hough, FFT (`dft`), k-means, NLM (`photo`).
- **En contra para este repo:** (1) el banco corre en Node con `sharp`; cada técnica tendría que
  dar los mismos bits en Node y en el navegador (C18) — más fácil en TS puro; (2) ya se cargan dos
  WASM pesados (ORT con el detector y vtracer); (3) todo lo recomendado en §4 son 50–200 líneas en
  TS: sumas de caja, cierre separable, FFT radix-2, proyección de color. **Recomendación: TS puro**,
  con OpenCV.js sólo como oráculo en evals si se quiere comparar contra una implementación de
  referencia.

### 2.12 Tabla resumen

| Técnica | Fallas | Costo (2400 px) | Riesgo de alterar el logo | Veredicto |
|---|---|---|---|---|
| Fondo estimado (cierre) + división, copia de decisión | F2, F4 | < 0.1 s | Bajo (no toca el PNG) | **Sí** |
| Retinex / MSRCR al PNG | — | 0.5–1 s | Alto: corre color | No |
| CLAHE al PNG | — | 0.1 s | Alto: parte tintas, ruido | No (ya descartado) |
| CLAHE a copia de localización | F6 | 0.1 s | Medio | Sólo si el banco lo pide |
| Brillo por modelo dicromático (Yang 2010) como máscara de «no decidir» | F2, F3 | 0.1–0.3 s | Medio en blancos de diseño → guarda de filo duro | **Sí, con guarda** |
| Repintado de brillo por red | F3 | — | Inventa | No |
| Filtro guiado (copia de decisión; sustituto del bilateral) | F1, F4 | 0.1–0.25 s | Bajo–medio en trazos de 1 px | **Sí** |
| Non-local means | F1 | 2–10 s | Bajo | No (costo) |
| Difusión anisotrópica | F1 | 0.5–2 s | Medio (bajo contraste) | No |
| Deconvolución / unsharp | F5 | 0.1–1 s | Alto: ringing = color falso | No |
| Máscara continua α (desmezcla) + isolínea 0.5 sub-píxel | F5 | < 0.1 s | Bajo | **Sí** |
| ESPCN/FSRCNN ×2 (ORT) | F5 (caja) | 50–300 ms | Medio, no medido en letras | Sólo como señal, si acaso |
| Real-ESRGAN | — | s | Alto: alucina trazos | No |
| k-means / etiqueta en OKLab, init determinista | F4, F7 | < 0.1 s | Bajo | Sí (media) |
| Mean-shift en histograma | F4 | < 0.1 s | Bajo | Baja |
| Notch FFT / energía de Gabor (copia de decisión) | F6 | 0.1–0.2 s a 512 | Medio si la puntada comparte período | **Sí** |
| Wolf/Sauvola con integrales, logo de 1 tinta | F5 | < 0.05 s | Bajo | **Sí** |
| Apertura de área por grosor de trazo; islas por núcleo | F3, F5 | < 0.1 s | Bajo | **Sí** |
| LSD + puntos de fuga | F9, F6 (giro) | < 0.05 s a 512 | Medio (proporción) | Sí (media) |
| Quitar marca de agua | F8 | — | Alto | No: avisar |

## 3. Lo que la bitácora ya enseñó y cómo condiciona las propuestas

- **Cambios aislados que mejoran una foto rompen otra río abajo** (v17b, v18-rechazada). Cada
  propuesta trae su control sintético primero (como `reglas-vector-sobre-empaque.ts`), luego banco,
  luego validación.
- **Las 7 fotos son validación**, no calibración (C19). Todo umbral nuevo se calibra en una familia
  sintética del banco.
- **La latencia sólo se juzga con la máquina sola.**
- **El producto es el recorte limpio** (Diego, 2026-10-04): la métrica que más pesa es
  `iouMascara`, la silueta/orilla/huecos contra verdad y la estabilidad en variaciones; el número
  de nodos pesa menos.

## 4. TOP-8 de mejoras, priorizadas

Orden: (impacto esperado en fallas medidas) × (riesgo bajo de fidelidad) ÷ (costo). Todas son
**copias de decisión** salvo la 1, que cambia cómo se interpola la máscara, no los colores.

Comandos comunes (de `evals/laboratorio/`):

```sh
npx tsx evals/laboratorio/correr-banco.ts --etiqueta <cand> [--solo <prefijo>] [--shard i/n]
npx tsx evals/laboratorio/juez.ts --base cand-robustez3 --candidato <cand> --objetivo <métrica>
npx tsx evals/laboratorio/regresion.ts --base <base> --candidato <cand>
ENTRENAMIENTO_VARIACIONES=20 npx tsx evals/datos/reglas-vector-entrenamiento-recorte.ts   # validación, sólo al final
```

(La base vigente es la del juez de v18, `cand-robustez3`; si se re-mide, una corrida nueva de main
solo en la máquina.)

### 1. Máscara continua por desmezcla y orilla sub-píxel en la isolínea 0.5

- **Hipótesis:** en 96–160 px la orilla y las contraformas se pierden porque la máscara se decide
  binaria en la rejilla de la foto y luego se interpola. Si se estima la fracción de tinta α por
  píxel (proyección del color sobre la recta color-de-fondo-real → color-de-su-tinta, acotada a
  [0,1]; los dos extremos ya existen: `colorDelFondoQuitado` y la paleta de `elegirK`), se
  interpola α ×f y se corta en 0.5, un hueco de 1 px con α = 0.3 en el centro sobrevive y la
  orilla queda en su 50 % real.
- **Dónde:** `src/lib/vector/supermuestreo.ts:supermuestrearYAplanar` (paso 3–4: hoy interpola la
  máscara binaria), con α calculada donde hoy se pinta el «fondo neutro» (paso 1).
- **Riesgo:** bajo; no genera colores (cada píxel sigue cayendo a la paleta). Pelusa: α de ruido
  cerca de 0.5 → guarda con `sinFragmentos`.
- **Medir:** `correr-banco.ts --etiqueta m1 --solo baja-` → `vectorOrilla` (3.3 %) y `vectorHuecos`
  (3.3 %) por lado 96/128/160; luego banco completo con `juez.ts --objetivo vectorHuecos`;
  `reglas-vector-trazo-fiel.ts` y `reglas-vector-contraformas.ts` en la compuerta de `regresion.ts`.

### 2. Filtro guiado en la copia de la inundación (contra la percolación)

- **Hipótesis:** el blanco de diseño de 06 sale o no según dónde cae el mosquito del JPEG (medido:
  salto mediano 21.7, p90 53.2 en el contacto, tope 12 por paso). Un filtro guiado autoguiado con
  ε ≈ (2·σ del ruido medido)² aplana ese ruido dentro de regiones y deja intacto el filo real, y la
  decisión de la inundación deja de depender de la variación.
- **Dónde:** `src/lib/vector/contraformas.ts:separarDelFondoRobusto`, en la copia sobre la que hoy
  corre la mediana (`RUIDO_TOLERABLE`); la máscara resultante se aplica a la imagen sin filtrar.
  Segundo paso, aparte: sustituir `pre-analisis.ts:bilateral` por el guiado y ver si
  `alisarSoporte` sigue haciendo falta.
- **Riesgo:** la decisión de producto de 06 sigue abierta (bitácora: «blanco del disco = fondo» o
  «= logotipo»). El guiado no la toma: hace que cualquiera de las dos salga **estable**.
- **Medir:** `evals/logos-de-prueba/diag-06-mascara.ts` (dispersión de IoU en 20 variaciones; hoy
  0.744–0.950) en calibración con un sintético nuevo «blanco de diseño abierto al fondo con mosquito
  sólo adentro» (la bitácora lo pide y no existe); banco: `juez.ts --objetivo iouMascara`, familias
  `variante` y `sintetico` sin caída > 3 pp; `determinismo` 100 %.

### 3. Fondo estimado por cierre morfológico y división, sólo para decidir

- **Hipótesis:** las bahías de papel de 01 y los degradados de luz detienen la inundación porque el
  fondo no es plano; dividir la copia de decisión por un fondo estimado (cierre separable de radio
  ≈ 2 × el grosor de trazo máximo, luego caja grande) lo aplana sin cambiar cromaticidad, y la
  inundación las alcanza con el tope de siempre. Además quita la dependencia del brillo absoluto
  que rompe variaciones (F4).
- **Dónde:** `contraformas.ts:separarDelFondoRobusto` (copia de decisión), después de la luz pareja
  de `pre-analisis.ts:analizar`. Para tinta clara sobre fondo oscuro, apertura en vez de cierre (el
  signo lo da el contraste tinta/fondo ya medido).
- **Riesgo:** un relleno de tinta más grande que el radio se aclara en la copia → podría inundarse.
  Guarda: radio desde la transformada de distancia de una máscara preliminar, y nunca menos que el
  radio inscrito máximo de la tinta + 2.
- **Medir:** sintético `papel-brillante` de `reglas-vector-contraformas.ts` (meta pendiente
  declarada: BORDADO 3/8, OBRA 7/10, apego 1/5 contraformas); banco `--objetivo iouMascara`; caso a
  caso las categorías `variante` (las noche/lejos) y `original`.

### 4. Islas y motas decididas por el núcleo y por el grosor de trazo

- **Hipótesis:** `sinIslasDeFondo` borra el lema de 02 porque juzga el color MEDIO (casi todo
  antialias); juzgando el núcleo (píxeles más lejos del fondo, percentil alto de distancia al
  fondo local) y escalando el umbral de mota con el grosor de trazo (transformada de distancia), se
  quedan las letras finas de otro color y salen pliegues/sombras. La v18-rechazada probó la parte
  del núcleo con buen resultado local (C1–C4 ≥ 90 %, K1–K5 0 px); el fallo fue río abajo.
- **Dónde:** `compilar.ts:sinHalo` (último paso, islas) y `ajuste-al-contorno.ts:sinFragmentos`;
  partir de la rama `cand-v18-rechazada` (3bd2799).
- **Primero:** el trazo etapa por etapa que la bitácora dejó pendiente (por qué el blanco de 02 cae
  a 0 % con el lema puesto), con el sintético «placa blanca + lema de color + curva sobre empaque».
- **Medir:** `evals/datos/reglas-vector-islas-de-color.ts` + `reglas-vector-sobre-empaque.ts`;
  banco `--objetivo nColores` y `iouMascara`; validación 02 (c) y (d).

### 5. Wolf con imágenes integrales como segunda máscara para logotipos de una tinta

- **Hipótesis:** en `baja-*` de una tinta, la inundación percola o se detiene; Wolf-Jolion con
  ventana ≈ 3× el grosor de trazo da una máscara que no depende de caminos. La compuerta ya
  compara candidatos; se ofrece la de mejor fidelidad contra el recorte.
- **Dónde:** nueva función en `contraformas.ts` llamada desde `pipeline-logotipo.ts:etapasDelPipeline`
  (etapa `quitar-fondo`) sólo si la paleta es 1 tinta + fondo; elección por
  `compuerta-fidelidad.ts:medirFidelidad`.
- **Riesgo:** bajo; doble costo de trazo sólo en ese caso (≈ +0.2 s).
- **Medir:** `--solo baja-` (`vectorSilueta` 36.7 %, `vectorHuecos`, `ofrecidoNoFiel`), luego banco;
  `fielSinLogo` debe seguir en 0 (`baja-sin-logo-*`).

### 6. Energía «no-tela» por notch FFT / Gabor para la unión del rescate en tela

- **Hipótesis:** el rescate en tela (`rescateGiradoEnTela`) une piezas por textura hasta la orilla
  de la ventana. Aprender el espectro de la trama en el anillo (picos fuera de la caja), anularlo
  (notch) en la ventana y unir sólo piezas con residuo alto (lo que no es tela) detiene la unión en
  la tela sin umbral de luz absoluto.
- **Dónde:** `src/lib/vector/localizar-logotipo.ts` (`enLaTrama`, `rescateGiradoEnTela`) y
  `rescate-por-anillo.ts:rescatarPorElAnillo`; sólo con grano de tela (σ >
  `RUIDO_QUE_ENGANA_EN_LO_OSCURO`), igual que hoy.
- **Riesgo:** medio (puntada con el período de la tela). Sólo copia de decisión; la caja resultante
  pasa por la compuerta «¿hay logo?».
- **Medir:** `correr-banco.ts --solo tela-oscura` (iouCaja ≥ 0.85: 9/14), `calibrar-tela-oscura.ts`
  (0/14 con la red viendo sólo el símbolo), luego banco completo; categoría `prenda` sin caída
  (el cruce con `IOU_DE_LA_TRAMA` rompió la tinta coherente); validación 03 al final.

### 7. Detector de brillo dicromático como máscara de «no decidir con este píxel»

- **Hipótesis:** un píxel cuyo color cabe en α·(color de su vecindad difusa) + β·blanco con β alto
  y orilla suave es brillo; marcarlo como «indeciso» (ni siembra ni detiene la inundación; en
  `elegirK` no vota) quita los brillos de 02 y los grises de reflejo de 01 de la paleta, sin
  repintar nada. La cromaticidad difusa máxima de Yang 2010 da la vecindad difusa en O(N).
- **Dónde:** nuevo `sin-reflejo.ts:mascaraDeBrillo`, consumida por
  `contraformas.ts:separarDelFondoRobusto` y por `elegirK` (trazo); generaliza `sinReflejo`, que
  hoy sólo ve franjas rectas sobre ≥ 3 piezas.
- **Guarda obligatoria:** filo duro (v15: salto > 200 en ≥ 50 % del perímetro = diseño). Control:
  06 conserva 24.6 % de hilo claro.
- **Medir:** `reglas-sin-reflejo.ts`, `reglas-vector-contraformas.ts` (`papel-brillante`),
  `reglas-vector-sobre-empaque.ts`; banco `--objetivo nColores`; validación 01 (d), 02 (b)/(d), 06 (c).

### 8. Etiquetado de píxeles en OKLab con L a medio peso, inicialización determinista

- **Hipótesis:** brillo ±25 % mueve sobre todo L; etiquetar píxeles a la paleta (y agrupar tonos en
  `elegirK`) en OKLab con L ponderada 0.5 reduce los saltos de número de capas entre variaciones,
  y OKLab no corre el tono de los azules como CIELAB (04, 05).
- **Dónde:** distancia de `elegirK`/etiquetado en `src/lib/vector/trazar.ts` y el aplanado de
  `supermuestreo.ts` (hoy RGB «la del ERP»); NO en `leer-colores.ts`/`hilos-mapa.ts` (v16 ya va en
  ΔE00 y está calibrado).
- **Riesgo:** funde tintas que difieren sólo en L (verde claro / verde de 02, gris / negro).
  Control explícito: los 58 casos con `nColores` verdadero del calibrador de v16 × 6 variaciones;
  si cae el exacto (50/58), se descarta.
- **Medir:** calibrador de v16 (exacto y «mismo n que la base»), banco `--objetivo nColores`,
  validación 04/05 con variaciones.

### Fuera del TOP-8, con razón

- LSD + puntos de fuga (F9): útil, pero el banco casi no tiene letreros sin soporte; primero una
  familia sintética «letrero en perspectiva sin rectángulo». Lugar: `pre-analisis.ts` junto a
  `homografia`/`direccionDominante`.
- Super-resolución por red, Retinex, CLAHE, NLM, deconvolución, unsharp, quitar marcas de agua: ver
  §2.12.

## 5. Fuentes

- Grompone von Gioi, Jakubowicz, Morel, Randall. *LSD: a Line Segment Detector*. IPOL 2012. <http://www.ipol.im/pub/art/2012/gjmr-lsd/article.pdf>
- He, Sun, Tang. *Guided Image Filtering*. ECCV 2010 / TPAMI 2013. <https://link.springer.com/content/pdf/10.1007/978-3-642-15549-9_1.pdf>; *Fast Guided Filter* <https://arxiv.org/pdf/1505.00996>; resumen <https://en.wikipedia.org/wiki/Guided_filter>
- Buades, Coll, Morel. *A non-local algorithm for image denoising*. CVPR 2005. <https://www.semanticscholar.org/paper/A-non-local-algorithm-for-image-denoising-Buades-Coll/9c842b2926fd60b9e6ff80fee28c65e7c1ae5f1d>; <https://en.wikipedia.org/wiki/Non-local_means>
- Perona-Malik / difusión anisotrópica. <https://en.wikipedia.org/wiki/Anisotropic_diffusion>
- Jobson, Rahman, Woodell. *A multiscale retinex for bridging the gap…* <https://www.semanticscholar.org/paper/A-multiscale-retinex-for-bridging-the-gap-between-Jobson-Rahman/114ef0ee39bfe835f7df778f36a8ad60571f5449>; *Resiliency of the Multiscale Retinex* <https://library.imaging.org/cic/articles/6/1/art00027>; <https://ics.uci.edu/~majumder/vispercep/retinexenhancement.pdf>
- CLAHE, límites y artefactos: <https://www.emergentmind.com/topics/contrast-limited-adaptive-histogram-equalization-clahe>; *IA-CLAHE* <https://arxiv.org/pdf/2604.16010>
- Corrección de iluminación por fondo estimado: Landini <https://blog.bham.ac.uk/intellimic/g-landini-software/background-illumination-correction/>; Clouard <https://clouard.users.greyc.fr/Pantheon/experiments/illumination-correction/index-en.html>; *Water-Filling* <https://arxiv.org/pdf/1904.09763>
- Tan, Ikeuchi (TPAMI 2005) vía *Fast and High Quality Highlight Removal from a Single Image* <https://arxiv.org/html/1512.00237>; Yang, Wang, Ahuja. *Real-Time Specular Highlight Removal Using Bilateral Filtering*. ECCV 2010 <https://link.springer.com/chapter/10.1007/978-3-642-15561-1_7>; implementaciones de referencia <https://github.com/Atif-Anwer/Specular-Highlight-Mitigation-Removal>
- Super-resolución: ESPCN/FSRCNN en OpenCV <https://learnopencv.com/super-resolution-in-opencv/>, <https://gist.github.com/Saafke/8e5b58488383d1b1fda47b3dbd141f9f>; en navegador con ORT <https://dev.to/hlinhbuilds/how-i-built-a-browser-only-video-upscaler-with-webgpu-and-onnx-runtime-1fjc>; Real-ESRGAN <https://arxiv.org/pdf/2107.10833>; alucinación en texto: <https://arxiv.org/html/2601.17340>, <https://arxiv.org/pdf/2312.08886>
- Ottosson. *A perceptual color space for image processing* (OKLab) <https://bottosson.github.io/posts/oklab/>; <https://en.wikipedia.org/wiki/Oklab_color_space>
- Comaniciu, Meer. *Mean shift: A robust approach toward feature space analysis*. TPAMI 2002 <https://www.semanticscholar.org/paper/Mean-Shift:-A-Robust-Approach-Toward-Feature-Space-Comaniciu-Meer/74f4ecc3e4e5b91fbb54330b285ed5214afe2001>
- Textura de tela por Fourier/Gabor: <https://www.researchgate.net/publication/323046716_Fabric_Defect_Detection_Using_Fourier_Transform_and_Gabor_Filters>; <https://www.researchgate.net/publication/3171322_Defect_detection_in_textured_materials_using_Gabor_filters>; morfología <https://www.sciencedirect.com/science/article/abs/pii/S0262885609000390>
- Binarización: Sauvola y Wolf comparados <https://arxiv.org/pdf/2105.05521>; con imágenes integrales (Shafait et al.) <https://www.researchgate.net/publication/221253734_Efficient_implementation_of_local_adaptive_thresholding_techniques_using_integral_images>; memoria <https://arxiv.org/html/1905.13038v2>; Gatos et al. <https://www.researchgate.net/publication/222836974_Adaptive_degraded_document_image_binarization_Pattern_Recogn_393317-327>
- OpenCV.js, tamaño y build propio: <https://docs.opencv.org/4.x/d4/da1/tutorial_js_setup.html>; <https://answers.opencv.org/question/229032/opencv_jswasm-is-too-large/>; <https://lambda-it.ch/blog/build-opencv-js>

**Sin verificar aquí** (declarado): las cifras de costo en TS son estimaciones de orden por
complejidad, no medidas en este repo; ninguna técnica se corrió contra el banco en esta
investigación.
