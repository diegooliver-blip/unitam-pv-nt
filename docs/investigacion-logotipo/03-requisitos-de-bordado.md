# 03 · Qué hace que un arte sea útil para bordar

> Investigación del 2026-10-06. Sólo lectura de `src/`; nada de código tocado.
> Pregunta de Diego: «que cualquier imagen se convierta en un render útil para el bordado».
> Este documento separa tres cosas que no se pueden mezclar:
>
> - **ERP**: regla leída del código del NT (`conocimiento/`), con su archivo y línea.
> - **EXTERNO**: cifra publicada por un fabricante (Madeira, Amann/Isacord, American & Efird,
>   Wilcom, Ink/Stitch) o por un digitalizador profesional, **sin confirmar en las máquinas,
>   agujas, hilos y telas de UNITAM**. Política vigente de `datos-reales/negocio/bordabilidad.json`:
>   **advertir, nunca bloquear**.
> - **PROPUESTA**: decisión nuestra, nueva, que hay que medir antes de darla por buena.

---

## 0. Resumen en una pantalla

1. Que un arte se pueda bordar depende de **tres medidas a tamaño real**, no de la imagen:
   el **ancho local** de cada trazo (mm), el **ancho de cada hueco** entre trazos (mm) y la
   **altura de las letras** (mm). Las tres se pueden calcular hoy porque ya tenemos la escala
   `escalaMmPorPx` de la posición (`src/lib/vector/medida.ts`, `encajarEnLienzo`).
2. El chequeo actual (`advertirBordabilidad`, `src/lib/vector/post-proceso.ts:717`) mide el
   grosor con `2·área/perímetro` (`grosorAproximado`, `:227`). Eso es el **ancho promedio** de
   la forma, no el mínimo: un logotipo con una línea de 0.5 mm pegada a un bloque grueso **pasa
   sin aviso**. Es el hueco más grande que encontré y es barato de cerrar (transformada de
   distancia; §4.1).
3. Los colores ya se emparejan con ΔE00 (`src/lib/hilos-mapa.ts`) y el tope de 12 hilos es del
   ERP (`AccionesLogotipos.cs:46`, `limites-logo.ts`). Lo que falta es **la «versión para
   bordado»** como salida visible: colores planos de hilo real, sin degradados, con lo que no se
   puede bordar **marcado** (no borrado, no engrosado en silencio).
4. La pieza de mayor valor para la vendedora: **«tamaño mínimo para que todo se borde»**. Con el
   ancho mínimo medido se calcula a qué centímetros hay que llevar el logotipo para que nada
   quede bajo el mínimo, y se compara contra el tope real de la posición (`topePorClave`). Eso
   convierte un aviso técnico en una decisión de mostrador: «agrándalo a 9.5 cm» o «en esta
   posición no cabe; hay que simplificar».

---

## 1. Lo que ya exige y ya tiene la plataforma (punto de partida)

| Tema | Qué hay | Origen |
| --- | --- | --- |
| Formato del arte digitalizado | PNG + alfa, recorte al píxel (81.4 %), mediana 1 440 × 732 px, hasta 8 787 px | ERP medido, `conocimiento/logotipo/07-formato-del-arte.md` |
| Archivo crudo de mostrador | JPG opaco, lado mayor ~350 px | ERP, `UscManualMedidas.cs:202` |
| Imagen que exige el alta | **Sólo JPG**, `{sucursal}\{clave}.jpg` | ERP, `AccionesLogotipos.cs:155-202` (`contrato-logotipo-nt.md` §2) |
| Hilos | 1 a 12, sin repetir; spin por omisión 5 | ERP, `AccionesLogotipos.cs:46`, `:1511`, `:1449`; `Designer.cs:1011-1038` |
| Hilo = `cve_color` + `rgb(R, G, B)` | 301 hilos IRIS; rgb sólo donde `pvcatcolor` lo trae | ERP + `datos-reales/negocio/colores-hilo.json` |
| Medidas por tamaño | Chico ≤ 13×13 cm, Mediano ≤ 20×20 / 23×4, XG 27–60 × ≤ 2.54 | ERP, `limites-logo.ts` |
| Umbrales de bordabilidad | línea 1 mm, satín 1.5 mm, letra 7/4 mm, puntada 12.5 mm, 8 colores, 1 mm² | **EXTERNO**, `bordabilidad.json`, `confirmadoConUnitam: false` |
| Limpieza de ruido | motas < 0.2 mm², fragmentos ≤ 2 px; RDP 0.15 mm | PROPUESTA ya en código, `post-proceso.ts:40-55` |
| Contraformas (el hueco de la O) | se detectan y se perforan | `src/lib/vector/contraformas.ts` |
| Textura de puntada en pantalla | vista, no archivo de producción | `src/lib/bordado-render.ts` |
| OCR del texto | **no implementado** | `compuerta-fidelidad.ts:10`, `MOTIVO_OCR_PENDIENTE` |

Lo que **no** sabemos y nadie debe suponer: peso del hilo que usa UNITAM (40 o 60), número de
agujas de sus máquinas, y cómo cambian los mínimos entre dry-fit, popelina, piqué y gabardina.
Son la diferencia entre un umbral de 6–7 mm y uno de 3 mm para la letra (§2.2).

---

## 2. Lo que dicen las fuentes técnicas

### 2.1 Ancho de trazo por tipo de puntada

| Puntada | Ancho útil | Fuente |
| --- | --- | --- |
| **Corrida / running** | lo que mide **< 1 mm** de ancho «usually done with a running stitch» | American & Efird (fabricante de hilo), *Common Embroidery Stitch Matrix*, p. 1 |
| **Satín / columna** | **1.5 mm a 8 mm**; «the wider the satin stitch, the more susceptible … to snagging» | A&E, mismo boletín, p. 3 |
| Satín, máximo | ideal ~12 mm; Wilcom sugiere **≤ 10 mm**; hasta 15 mm con riesgo alto de enganche; Auto Split a **7 mm** | Wilcom, *Mastering basic stitch types: satin and tatami* |
| Satín, mínimo práctico | 1.5 mm típico; 1.0–1.4 mm según digitalizador | Graphics Pro, *Stitching Guidelines for Digitizing*; Sassy Digitizing |
| **Relleno / tatami** | para áreas grandes; «less suitable for small, detailed areas»; por omisión Wilcom: espaciado **0.38 mm**, largo **4 mm** | Wilcom, mismo artículo |
| Densidad con hilo 40 | rara vez más densa que **0.40 mm** | Impressions Magazine, *Preventing Embroidery Digitizing Disasters, part 2* |

Lectura práctica para el chequeo: **< 1.0 mm** sólo sobrevive como corrida (pierde peso
visual: una línea gruesa del logo se vuelve un hilo); **1.0–1.5 mm** es zona gris (satín
angosto, depende de la tela y del digitalizador); **1.5–10 mm** es satín sano; **> 10–12 mm**
deja de ser satín y se vuelve relleno — eso **no es un problema** del arte, es información
para Diseño.

### 2.2 Texto

| Hilo | Altura mínima de letra legible | Fuente |
| --- | --- | --- |
| 40 wt | **6–7 mm** («The smallest text attainable without losing clarity is 6 - 7mm when using 40 weight thread») | Madeira UK, *How to embroider small lettering* (2021), PDF |
| 60 wt | **3 mm**, aguja 65/9 | Madeira UK, mismo PDF; Madeira USA, *Embroidering with 60 weight thread* |
| 75 wt | < 3 mm, aguja 60/8 | Madeira UK, mismo PDF |
| Fuente de corrida | para letra de **menos de 5 mm**, donde el satín no cabe | Wilcom EmbroideryStudio, *Standard Fonts* |
| Minúsculas | ~70 % del alto de la mayúscula: el mínimo se mide **sobre la minúscula** | Wilcom, *Standard Fonts* |
| Ojos de letra (a, e, o) | abertura < **0.8–1.0 mm** «is in danger of closing» con hilo 40 | Impressions Magazine, parte 2 |

Madeira además pide, en piqué o playera, **fondo de relleno tono sobre tono** y *topping*
soluble para que la letra no se hunda. Es una decisión de producción, no del arte, pero el
chequeo puede **recomendarla** cuando detecta letra chica sobre una prenda de punto.

Nota sobre `bordabilidad.json`: hoy dice 7 mm «block» y 4 mm «small block / piso absoluto»,
con fuente «Documentación publicada de Wilcom» sin URL. **La fuente primaria verificable es
Madeira y dice 6–7 mm con hilo 40 y 3 mm con hilo 60.** Recomiendo citarla con su URL y
condicionar el umbral al peso del hilo (dato que falta de UNITAM).

### 2.3 Huecos y espacio negativo

- Abertura < **0.8–1.0 mm** se cierra con hilo 40; dos líneas a < **0.5 mm** se leen como una
  sola mancha; hacen falta **≥ 0.8 mm** para que se lean separadas (Impressions Magazine, parte 2).
- Algunas guías de impresión bajo demanda piden **≥ 6.35 mm** (0.25") de espacio negativo en
  bordado plano (CustomCat, *Design Guidelines & Best Practices*). Es un criterio comercial
  conservador, no un límite físico; no lo uso como umbral.

### 2.4 Jalón (pull compensation) y base (underlay): cómo afectan al arte de entrada

- El hilo **tira hacia adentro** a lo ancho de la columna: un satín se borda más angosto que el
  trazo dibujado. Orientación: +0.15 mm en un satín de 2 mm; +0.25–0.30 mm en 5–6 mm; hasta
  +0.40 mm en piqué (Absolute Digitizing, *Push and Pull Compensation*). Wilcom no da cifra:
  «There's no universal formula … testing is critical» (*Understand Push and Pull Compensation*).
- Base: corrida central para letra de 6–10 mm, corrida de orilla arriba de 10 mm, **sin base
  abajo de 5 mm** (guía citada en la documentación de fuentes de Wilcom). La base se mete
  **≥ 0.40 mm** dentro de la orilla (Impressions Magazine).

**Consecuencia para el arte:** el digitalizador **ensancha** y **mete** cosas. Un trazo de
1.0 mm en el arte, con base metida 0.4 mm por lado, ya no tiene dónde poner base; un hueco de
0.8 mm, con +0.2 mm de compensación por cada orilla vecina, queda en 0.4 mm y se cierra. Por eso
el chequeo debe ser **un poco más estricto que el mínimo de la puntada**, y por eso **el arte
de entrada no debe venir pre-compensado**: la compensación depende de la tela y la pone
Diseño. Nuestro PNG/SVG debe ser la **geometría verdadera** del logotipo.

### 2.5 Colores y hilo real

- Wilcom, *Image preparation techniques*: «reduce each block to a single color» y «remove
  anti-aliasing, noise and dithering». *Prepare bitmaps for auto-digitizing*: el arte que mejor
  convierte es «solid color images».
- Las cartas de conversión de fabricante (Amann/Isacord, Madeira) son **aproximaciones**: el
  hilo recomendado es el más cercano, no una reproducción exacta; para color de marca crítico
  se pide muestra bordada (Isacord conversion chart; guías de conversión basadas en CIELAB /
  ΔE00).
- Cada color es un **cambio de hilo / paro de color**; en máquinas multiaguja el cambio es
  automático, pero cada color sigue costando tiempo, recortes y una aguja ocupada. El umbral de
  8 colores de `bordabilidad.json` es operativo (cuesta), y el de 12 es del ERP (no se puede).

### 2.6 Degradados y fotos

- «Thread can't fade or blend the way a screen does»; los digitalizadores los resuelven
  **mapeándolos a 5–8 hilos** en bandas (Embroidery Legacy y otras guías).
- Wilcom sí tiene efectos de degradado de puntada (Accordion Spacing, Color Blending, y desde
  EmbroideryStudio 2026 **Multi Blend**: *Wilcom's Multi Blend*; *Gradient stitching*). Son
  trabajo manual del digitalizador, caros, y su resultado no es el degradado de la pantalla.
- Fotos: Wilcom recomienda convertir a escala de grises y subir contraste (*Image preparation
  techniques*); es otra técnica (PhotoFlash/fotostitch), no un logotipo. **Para mostrador, una
  foto no es un logotipo bordable**: lo honesto es decirlo y ofrecer impresión (DTF) o una
  versión de 2–4 hilos con aviso.
- Sombras paralelas (*drop shadow*), brillos y biseles: se eliminan en la limpieza; son ruido
  para el bordado (guías de digitalizadores).

### 2.7 Resolución y formato que piden los digitalizadores

- Preferido: **vector** (AI, EPS, SVG, PDF vectorial). Alternativa: **PNG de ≥ 300 dpi con
  fondo transparente**. A evitar: JPG de baja resolución, foto de celular, imagen de redes
  sociales (Digit-It, Impact Digitizing, Pacific North Press, guías citadas en §Fuentes).
- 300 dpi **a tamaño real** = **11.8 px/mm**. Un logo de 8 cm a 300 dpi son ~945 px de ancho:
  coherente con la mediana real del blob del ERP (1 440 px, `07-formato-del-arte.md` §2).
- Wilcom no fija DPI en su documentación de preparación de imagen; lo que sí exige es color
  plano y sin antialiasing.

### 2.8 Los errores de arte que más tiempo le cuestan al digitalizador

En orden aproximado de costo (consenso de las guías citadas; no hay estudio cuantitativo):

1. **Arte de baja resolución o foto**: hay que **redibujar** antes de digitalizar.
2. **Degradados, sombras, brillos**: decidir bandas de hilo, rehacer formas.
3. **Detalle bajo el mínimo** (letras chicas, líneas finas): rediseñar o negociar con el cliente.
4. **Demasiados colores / colores casi iguales** (antialiasing, JPG): fundir a mano.
5. **Fondo no quitado / lienzo sin recortar**: limpieza.
6. **Medida no declarada**: escalar un archivo digitalizado multiplica la densidad (ya dicho en
   `post-proceso.ts:20-25`).

Nuestro pipeline ya ataca 4, 5 y 6. El chequeo propuesto ataca 3 y avisa de 1 y 2.

### 2.9 Auto-digitizing: ¿sirve para una previsualización de puntada honesta?

- **Wilcom Auto-Digitizer / Hatch Auto-Digitize**: piden el mismo arte limpio (bloques de
  color plano); deciden satín o tatami por tamaño de objeto; los objetos demasiado chicos quedan
  con **0 puntadas** y no se hacen (Hatch, *Auto-digitize embroidery*; guía de Northeastern
  Makerspaces). Son de escritorio, con licencia, y no se pueden correr en el navegador.
- **Ink/Stitch** (abierto, GPL, extensión de Inkscape): convierte **trazos SVG** —no mapas de
  bits— a puntadas (satín, tatami, corrida), y tiene **vista realista exportable a PNG** usando
  `pyembroidery` (*Ink/Stitch: Visualize*, notas de la versión 3.1.0). Su relleno automático
  sobre un SVG plano da una puntada **plausible**, pero sus valores por omisión de largo de
  puntada (1.5 mm) son más cortos que los comerciales (2.5–4 mm) (issue #2295).
- Veredicto: una previsualización hecha con auto-digitizado **no es la puntada que va a hacer
  Diseño en Wilcom**. Si se muestra al cliente como «así va a quedar», es una promesa que no
  controlamos. Sirve como **herramienta interna** (contar objetos con 0 puntadas = detalle que no
  se borda; estimar puntadas para costo) y, con la etiqueta «aproximación», como vista. No la
  recomiendo para el TOP-6: la vista honesta de bajo costo es la textura que ya pinta
  `bordado-render.ts`, **mejorada para que respete el tipo de puntada que tocaría por ancho**
  (§5.2).

---

## 3. Umbrales propuestos para el chequeo (todo EXTERNO hasta que Bordados lo confirme)

Supuesto: **hilo 40** (el caso común; si UNITAM usa 60 para letra chica, la fila de texto baja).
Todas las medidas son **a tamaño real**, en mm, usando `escalaMmPorPx` del encaje en la posición.

| # | Regla | Rojo («no se borda así») | Ámbar («riesgo») | Verde | Fuente |
| --- | --- | --- | --- | --- | --- |
| B1 | Ancho local mínimo de trazo | < 1.0 mm | 1.0–1.5 mm | ≥ 1.5 mm | A&E; Wilcom; Graphics Pro |
| B2 | Hueco / contraforma / separación | < 0.5 mm | 0.5–1.0 mm | ≥ 1.0 mm | Impressions Magazine |
| B3 | Forma aislada diminuta | área < 1 mm² **y** ancho < 1 mm | área 1–3 mm² | — | `bordabilidad.json` (1 mm²) + B1 |
| B4 | Altura de letra (mayúscula; minúscula ×0.7) | < 4 mm | 4–7 mm | ≥ 7 mm | Madeira (6–7 mm hilo 40, 3 mm hilo 60); Wilcom |
| B5 | Número de hilos | > 12 (**ERP, bloquea el alta**) | 9–12 | ≤ 8 | ERP `AccionesLogotipos.cs:46`; `bordabilidad.json` |
| B6 | Degradado / tono continuo | foto (sin bloques planos) | degradado en una región | plano | Wilcom *Image preparation*; guías |
| B7 | Resolución efectiva | < 4 px/mm | 4–11.8 px/mm | ≥ 11.8 px/mm (300 dpi) | PROPUESTA derivada (§4.7) |
| B8 | Satín demasiado ancho | — | — (info) > 10 mm «irá en relleno» | — | Wilcom |

**B5 es la única regla que bloquea, y bloquea porque el ERP bloquea.** Todo lo demás advierte
y viaja en la ficha a Diseño, igual que hoy (`Advertencia` en `arte-vectorial.ts:168`).

---

## 4. (1) El «chequeo de bordabilidad» automático — cómo medir cada regla

Todas operan sobre la **máscara por capa de color** que el pipeline ya produce antes de trazar
(o sobre el SVG rasterizado a una escala conocida: `src/lib/vector/rasterizar.ts`). Trabajar en
raster con la transformada de distancia es más simple y más robusto que geometría sobre
polígonos.

### 4.1 B1 · Ancho local mínimo (reemplaza a `2A/P`)

- **Cómo:** transformada de distancia euclidiana (DT) sobre la máscara de cada capa, más su
  **esqueleto** (eje medial). En cada píxel del esqueleto, `ancho_local = 2 · DT(p) · mmPorPx`.
- **Qué reporta:** el ancho mínimo, el percentil 5, el **largo de esqueleto** bajo cada umbral
  (para no gritar por una punta de flecha: las puntas siempre llegan a 0) y **un mapa** de
  dónde está.
- **Filtro de puntas:** ignorar los últimos `k = ancho_esperado` px de cada rama terminal del
  esqueleto; una esquina aguda no es «línea fina». Una rama entera bajo umbral sí lo es.
- **Por qué es mejor que lo de hoy:** `grosorAproximado` (`post-proceso.ts:227`) es el ancho
  medio de la figura; no ve una línea delgada unida a un bloque grueso, que es justo el caso
  típico (el subrayado de un nombre, el contorno fino alrededor de un escudo).
- **Costo:** DT en dos pasadas (Felzenszwalb–Huttenlocher) es O(n); a 1 024 px de lado son
  milisegundos; cabe en el worker que ya existe (`detector-logotipo-worker.ts`).

### 4.2 B2 · Huecos que se cierran

- Mismo método sobre el **complemento** (fondo + contraformas + separaciones entre colores
  distintos que deben leerse separados): DT del fondo dentro de la caja del logotipo, esqueleto,
  `ancho_del_hueco = 2·DT`.
- Sólo cuentan los huecos **entre dos tintas** (no el margen exterior). Las contraformas ya
  identificadas por `contraformas.ts` entran aquí con prioridad: el ojo de la «e» que se cierra
  es el error de legibilidad más visible.

### 4.3 B3 · Formas diminutas

- Ya existe con área (`forma-diminuta`, `post-proceso.ts:760`). Cambio: exigir **las dos**
  condiciones (área chica **y** ancho máximo < 1 mm), para no marcar un punto de 1.1 × 1.1 mm
  que sí se borda como un nudo de satín.

### 4.4 B4 · Altura de letra sin OCR

- El OCR no está (`MOTIVO_OCR_PENDIENTE`). No hace falta para medir la altura:
  1. Componentes conexos de la máscara.
  2. Agrupar en **renglones** los componentes de altura parecida (±25 %), alineados en su base
     (±15 % de la altura) y con separación horizontal < 1.5 × su altura. Tres o más en fila =
     candidato a texto.
  3. Altura del renglón = mediana de las alturas de caja × `mmPorPx`. Si hay dos poblaciones de
     alto en el renglón, la baja es la minúscula (x-height).
- Reporta: «el renglón de abajo mide 3.2 mm de alto; con hilo 40 el mínimo legible es 6–7 mm».
- Falsos positivos posibles (patrones repetidos que no son letra). Por eso es ámbar salvo
  < 4 mm, y la frase dice «parece texto».

### 4.5 B5 · Hilos

- Ya está: tope 12 (ERP) y 8 (externo). Lo nuevo es contarlos **después** de fundir con ΔE00 y
  de quitar mezclas de antialiasing (`fundirMezclas`, `hilos-mapa.ts:196`), que es lo que de
  verdad va a la máquina.
- Detalle a verificar en `hilos-mapa.ts`: el comentario de `DELTA_E_MISMO_HILO = 10` (`:51-59`)
  dice «ΔE (CIE76)» y `agruparTonos` usa `distanciaPerceptual`, mientras que la elección del hilo
  usa `deltaE2000`. Si son métricas distintas, 10 no significa lo mismo en las dos; conviene
  dejarlo escrito o unificar.

### 4.6 B6 · Degradado o foto

- Después de cuantizar a la paleta de hilos, medir el **error residual** ΔE00 promedio por
  píxel entre la imagen y su versión plana, y la **suavidad**: fracción de píxeles cuyo vecino
  difiere en ΔE00 entre 1 y 5 (cambio gradual) contra los que difieren > 15 (borde nítido).
- Plano: residual bajo, bordes nítidos. Degradado: residual alto **localizado** en una región con
  cambio gradual. Foto: residual alto en toda la imagen y pocas regiones planas. El
  `pre-analisis.ts` ya decide «arte plano» con `COLORES_DE_ARTE_PLANO = 16` y
  `COBERTURA_DE_ARTE_PLANO = 0.95`; B6 reutiliza esa señal y le pone medida.

### 4.7 B7 · Resolución efectiva

- `pxPorMm = 1 / escalaMmPorPx` **del original del cliente** (no del render reescalado).
- PROPUESTA de umbral: para decidir B1/B2 con un mínimo de 0.8 mm hacen falta ≥ 3 px a través
  del detalle → **≥ 4 px/mm** (~100 dpi) para que el chequeo sea confiable. 300 dpi
  (11.8 px/mm) es lo que piden los digitalizadores. Abajo de 4 px/mm el chequeo **dice que no
  puede juzgar** los detalles finos («la foto es chica para un logo de 9 cm: pide el archivo
  original») en vez de inventar un veredicto.

### 4.8 Sugerencias de simplificación que salen del chequeo (no se aplican solas)

| Hallazgo | Sugerencia que se muestra | Cálculo |
| --- | --- | --- |
| B1/B2/B4 rojo o ámbar | **«Agrándalo a X cm»** | `X = ancho_actual × max(umbral/medida)` sobre todas las reglas; si `X > tope de la posición` (`topePorClave`), decir que no cabe en esa posición |
| B1 en un contorno perimetral fino | «Quita el contorno fino o engrósalo a 1.5 mm» | rama del esqueleto que recorre la orilla exterior |
| B4 texto chico | «Ese renglón no se va a leer: quítalo o bórdalo aparte como texto» (el ERP ya tiene bordado de texto, `texto-bordado.ts`) | B4 |
| B5 > 8 | «Estos 3 tonos se pueden juntar en un hilo» | pares con ΔE00 menor al siguiente umbral |
| B6 degradado | «El degradado se borda en N franjas de hilo» | N = hilos que absorben el degradado |
| B6 foto | «Esto es una foto: se borda mal; conviene impreso» | B6 |

---

## 5. (2) La «versión para bordado» del render

Regla de oro, alineada con `post-proceso.ts:3-9` y con la memoria del proyecto («el vector no
es el producto», «no cambiar lo definido»): **la versión para bordado no reemplaza al recorte
limpio ni altera la identidad del logo**. Es una **segunda vista** al lado del recorte, y lo
que modifica va **marcado**.

### 5.1 Qué lleva

1. **Fondo transparente**, recorte al contenido con ≤ 1 px de margen (contrato de
   `07-formato-del-arte.md`).
2. **Colores planos de hilo real**: cada capa pintada con el `rgb` del hilo IRIS asignado
   (`catalogo-hilos.ts`), no con el color del archivo. Sin antialiasing interno entre capas (el
   borde exterior sí puede llevar alfa suave para verse bien). Donde el hilo no tiene `rgb` en
   `pvcatcolor`, la capa se pinta con el color del arte y se marca «hilo sin color medido»
   (placeholder honesto).
3. **Degradados resueltos en franjas** (B6): cuantización por ΔE00 al número de hilos
   permitido, sin tramado (*dithering*): el tramado no existe en hilo.
4. **Detalle bajo el mínimo: marcado, no corregido en silencio.** Dos opciones, y propongo la
   segunda como vista, nunca como archivo:
   - (a) Sólo marcar: halo magenta/rayado sobre los tramos del esqueleto bajo umbral.
   - (b) **Engrosado mínimo local**: dilatar **sólo** los tramos bajo umbral hasta el mínimo
     (1.5 mm satín o 1.0 mm corrida), con un radio `(mínimo − ancho_local)/2` acotado, y **sólo
     si** la dilatación no cierra un hueco vecino (B2) ni se monta en otra capa. Cada tramo
     engrosado se dibuja con un borde punteado y se lista: «se engrosó el subrayado de 0.6 a
     1.0 mm». Medida de identidad: el IoU por capa contra el original debe seguir ≥ 0.9
     (`UMBRAL_IOU_POR_COLOR`, `arte-vectorial.ts:114`); si cae abajo, no se engrosa: se marca.
5. **Texto bajo el mínimo:** no se engrosa nunca (cambiar el grosor de una letra cambia la
   tipografía del cliente); se marca y se sugiere agrandar o texto bordado aparte.
6. **Lo que viaja a Diseño:** recorte limpio + versión para bordado + lista de hallazgos con
   medida. El NT recibe, como hoy, el JPG opaco del alta; la versión para bordado no cambia ese
   contrato.

### 5.2 Vista de puntada honesta, barata

`bordado-render.ts` hoy elige la dirección de la textura por un hash del color (`:41-48`).
Con el ancho local ya medido (B1) se puede hacer que la textura **diga el tipo de puntada que
tocaría**: columnas de satín perpendiculares al esqueleto donde el ancho está entre 1.5 y
10 mm, trama de tatami donde pasa de 10 mm, línea de corrida donde baja de 1 mm. Sigue siendo
una vista, pero ya no es decorativa: enseña al cliente por qué la línea fina se va a ver como
un hilo.

---

## 6. (3) Cómo mostrárselo al cliente y a la vendedora

Usuario final: trabajadora de mostrador en tablet, con cliente enfrente. Tres niveles, nada de
jerga («satín», «underlay», «ΔE» no aparecen en pantalla):

1. **Un semáforo y una frase.** Verde: «Tu logotipo se puede bordar a 9 cm». Ámbar: «Se puede
   bordar, pero 2 detalles pueden perderse». Rojo: sólo cuando el ERP bloquea (más de 12 hilos)
   o cuando el chequeo está seguro (rojo B1/B2/B4): «Así de chico, el texto de abajo no se va a
   leer».
2. **Lado a lado:** «Tu arte» | «Así se borda» (versión para bordado con la textura de §5.2).
   Tocar un aviso resalta su zona en la segunda imagen.
3. **Un botón que arregla, si lo hay:** «Agrandar a 11 cm» (si cabe en la posición) o «Ver
   opciones» (quitar contorno, juntar colores, texto aparte). La decisión queda en la ficha a
   Diseño, con quién la tomó.

Nada de esto toca los 6 taps intocables: el chequeo vive **antes** de «generar», dentro del
ajuste del logotipo (`/logotipo`, `PortalDelLogotipo.tsx`); no agrega un paso, agrega
información al que ya existe. Y como es pantalla ya definida, cualquier cambio visible se
propone a Diego antes de aplicarlo.

---

## 7. TOP-6 priorizado

| # | Qué | Dónde iría | Cómo medirlo |
| --- | --- | --- | --- |
| **1** | **Ancho local mínimo por transformada de distancia + esqueleto** (B1), con filtro de puntas, reemplazando `grosorAproximado` como fuente de `trazo-delgado` | Nuevo `src/lib/vector/bordabilidad.ts` (`anchoLocal(mascara, mmPorPx)`), llamado desde `advertirBordabilidad` en `src/lib/vector/post-proceso.ts:717` | Eval sintético: «pesa» (barra de 0.6 mm entre dos bloques de 10 mm) debe disparar rojo, hoy no dispara; círculos y rectángulos de ancho conocido con error ≤ 0.1 mm. Sobre el banco de logotipos (`logo-banco.ts`): tasa de avisos y revisión manual de 20 casos con Diseño |
| **2** | **«Tamaño mínimo para que todo se borde»** contra el tope de la posición | Función `tamanoMinimoBordable(hallazgos, encaje)` en `src/lib/vector/medida.ts`, cruzada con `topePorClave` (`src/lib/aro-posicion.ts`); se muestra en `PortalDelLogotipo.tsx` | Prueba unitaria: escalar el arte al X propuesto y re-correr el chequeo → cero rojos. Métrica de producto: % de logos con aviso que se resuelven agrandando sin salirse del tope |
| **3** | **Huecos que se cierran** (B2), incluidas las contraformas | `bordabilidad.ts` (`anchoDeHuecos`), reutilizando lo que identifica `src/lib/vector/contraformas.ts` | Evals de letras «e», «a», «8» a 3, 5 y 8 mm: el ojo debe marcarse < 1.0 mm; los 30 casos de `evals/datos/reglas-vector-contraformas.ts` no deben empeorar |
| **4** | **Versión para bordado**: capas en `rgb` de hilo real, degradados en franjas sin tramado, marcas de lo bajo el mínimo (engrosado sólo como vista, con IoU ≥ 0.9) | Nuevo `src/lib/vector/version-para-bordado.ts`; usa `hilos-mapa.ts` y `catalogo-hilos.ts`; la vista en `portal/AsiQuedaLimpio.tsx` | ΔE00 medio capa↔hilo asignado; número de capas antes/después; IoU por capa ≥ 0.9 contra el recorte; revisión adversarial con `revisor-fidelidad` |
| **5** | **Altura de texto sin OCR** por renglones de componentes (B4), con umbral por peso de hilo | `bordabilidad.ts` (`renglonesDeTexto`); umbrales a `datos-reales/negocio/bordabilidad.json` citando Madeira con URL y separando 40/60 wt | Logos de prueba con texto a 3/5/8 mm: precisión de detección de renglón ≥ 0.9 y error de altura ≤ 0.3 mm; falsos positivos en logos sin texto |
| **6** | **Degradado/foto y resolución efectiva** (B6, B7): decir «no puedo juzgar el detalle» abajo de 4 px/mm y «esto es foto» cuando no hay bloques planos | `src/lib/vector/pre-analisis.ts` (ya tiene `COLORES_DE_ARTE_PLANO`) + aviso en `pipeline-logotipo.ts` (`AvisoDelPipeline`) | Conjunto etiquetado plano / degradado / foto (≥ 30 imágenes): exactitud de clasificación; ningún veredicto de B1/B2 emitido con < 4 px/mm |

Paso previo transversal, sin código: **pedir al área de Bordados** el peso de hilo que usan
(40/60), cuántas agujas tienen las máquinas y si los mínimos cambian por tela. Con eso las
filas de §3 pasan de EXTERNO a REAL en `bordabilidad.json` (`queHariaQueFueranREAL`).

---

## 8. Huecos declarados

- Ningún umbral de §3 está confirmado en las máquinas de UNITAM. Todo advierte; sólo el tope
  de 12 hilos (ERP) bloquea.
- No se encontró cifra primaria de Wilcom para el ancho **mínimo** del satín; la de 1.5 mm es de
  American & Efird (fabricante de hilo) y de digitalizadores.
- No se pudo leer la guía de diseño de Melco (HTTP 403).
- La compensación de jalón no tiene cifra universal (Wilcom lo dice explícitamente); las cifras
  de §2.4 son orientativas y no deben entrar al chequeo como umbral.
- El costo por color (tiempo por paro) no tiene fuente cuantitativa confiable; el umbral de 8 es
  operativo.

---

## Fuentes

Fabricantes de hilo y software:

- Madeira UK, *How to embroider small lettering* (2021): https://www.madeira.co.uk/wp-content/uploads/2021/04/How_to_embroider_small_lettering.pdf
- Madeira USA, *Embroidering with 60 weight thread*: https://www.madeirausa.com/resources/embroidering-with-60-weight-thread/
- American & Efird, *Technical Bulletin: Common Embroidery Stitch Matrix*: https://www.amefird.com/wp-content/uploads/2010/02/CommonEmbStitchMatrix-2-11-10.pdf
- Isacord conversion chart: https://cdn.shopify.com/s/files/1/0253/1465/6333/files/Isacord_Conversion_Chart.pdf
- Wilcom, *Mastering basic stitch types: satin and tatami*: https://wilcom.com/resources/blog/mastering-basic-stitch-types-satin-stitch-and-tatami-stitch
- Wilcom, *Stitch spacing or density*: https://wilcom.com/resources/blog/stitch-spacing-or-density
- Wilcom, *Understand push and pull compensation*: https://wilcom.com/resources/blog/push-and-pull-compensation
- Wilcom EmbroideryStudio, *Image preparation techniques*: https://docs.wilcom.com/embroiderystudio/26/en/OnlineHelp/Automatic/bitmaps/Image_preparation_techniques.htm
- Wilcom EmbroideryStudio, *Prepare bitmaps for auto-digitizing*: https://docs.wilcom.com/embroiderystudio/26/en/OnlineHelp/Automatic/automatic/Prepare_bitmaps_for_auto-digitizing.htm
- Wilcom EmbroideryStudio, *Standard Fonts*: https://docs.wilcom.com/embroiderystudio/26/en/OnlineHelp/Management/sample_fonts/Standard_Fonts.htm
- Wilcom EmbroideryStudio, *Split satin stitches*: https://docs.wilcom.com/embroiderystudio/26/en/OnlineHelp/Quality/quality/Split_satin_stitches.htm
- Wilcom EmbroideryStudio, *Gradient stitching*: https://docs.wilcom.com/embroiderystudio/26/en/OnlineHelp/Decorative/specialty/Gradient_stitching.htm
- Wilcom, *Multi Blend*: https://wilcom.com/resources/blog/wilcoms-multi-blend
- Hatch, *Auto-digitize embroidery*: https://hatch.embroideryhelp.net/v3/en/OnlineHelp/Automatic/auto-digitize/Auto-digitize_embroidery.htm
- Northeastern Makerspaces, *Using Hatch Auto Digitize*: https://makerspaces.northeastern.edu/create/library/embroidery-2-diy-training-using-hatch-auto-digitize/
- Ink/Stitch, *Satin Column*: https://inkstitch.org/docs/stitches/satin-column/
- Ink/Stitch, *Visualize*: https://inkstitch.org/docs/visualize/ y v3.1.0: https://inkstitch.org/en/2024-07-27-v3.1.0
- Ink/Stitch, issue #2295 (largos por omisión): https://github.com/inkstitch/inkstitch/issues/2295

Digitalizadores y prensa del oficio:

- Impressions Magazine, *Preventing Embroidery Digitizing Disasters, part 2*: https://impressionsmagazine.com/process-technique/preventing-embroidery-digitizing-disasters-part-2preventing-embroidery-digitizing-disasters-lettering-density-underlay-problems/169753/
- Graphics Pro, *Stitching Guidelines for Digitizing*: https://graphics-pro.com/feature/stitching-guidelines-for-digitizing/
- Absolute Digitizing, *Push and Pull Compensation*: https://absolutedigitizing.com/push-pull-compensation/
- Sassy Digitizing, *Small lettering and monogram digitizing*: https://sassydigitizing.com/blog/embroidery/small-lettering-and-monogram-digitizing
- Baju Printz, *Embroidery minimum text and line size*: https://bajuprintz.com/en/blog/embroidery-minimum-text-line-size/
- Embroidery Legacy, *Embroidery digitizing artwork*: https://embroiderylegacy.com/embroidery-digitizing-artwork/
- Digit-It, *Embroidery digitizing and vector art*: https://www.digit-it.com/embroidery-digitizing-and-vector-art/
- Impact Digitizing, *Raster vs vector before digitizing*: https://impactdigitizing.com/blog/raster-vs-vector-before-digitizing/
- CustomCat, *Design Guidelines & Best Practices (Embroidery)*: https://customcat.com/wp-content/uploads/2021/03/Design-Guidelines-Best-Practices-Embroidery-3-1-21.pdf

Repo (reglas del ERP y estado actual): `conocimiento/logotipo/07-formato-del-arte.md`,
`conocimiento/logotipo/04-colores-de-hilo.md`, `conocimiento/logotipo/03-dimensiones-y-clave.md`,
`conocimiento/negocio/contrato-logotipo-nt.md`, `src/lib/limites-logo.ts`,
`src/lib/vector/post-proceso.ts`, `src/lib/vector/medida.ts`, `src/lib/hilos-mapa.ts`,
`src/lib/bordado-render.ts`, `datos-reales/negocio/bordabilidad.json`.
