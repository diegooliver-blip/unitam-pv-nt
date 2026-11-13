# Bitácora del laboratorio de logotipos (v38)

Registro de cada iteración del ciclo de mejora: hipótesis, cambio, métricas antes y después,
veredicto y versión de la lógica (`10-logica-de-tratamiento-de-fotos.md`). Un cambio entra
solo si mejora su métrica objetivo y ninguna otra cae más allá de su tolerancia (C19).

## Arranque · 2026-10-02

### Hechos verificados al arrancar

- **El pipeline es local.** Detector ONNX propio (agnóstico de clase), pre-análisis clásico,
  trazo y compuerta en el navegador o en Node. No llama a ninguna API de visión de pago.
- **Las 7 fotos de Diego** están en
  `evals/logos-de-prueba/entrenamiento-herramienta-logo/fotos/` (fuera de git, en `.gitignore`),
  con su verdad anotada el 2026-09-29 en `verdad.json` (caja, giro, colores, dificultades).
  Cuatro son marcas de terceros o imágenes de banco con marca de agua: **no se suben nunca**.
  Solo sirven como set de validación local.
- **Hay entrenamiento sin fusionar** en la rama `origin/wip-entrenamiento-logo` (2 commits,
  1 370 líneas en `src/lib/vector/`). Se mide como iteración 0 antes de decidir.

### Línea base de regresión e2e (antes de v38)

Suite completa sobre `4016f53`: 189 pruebas. Fallan 12, y las mismas fallan contra producción
con el código anterior: `ficha:62/105`, `hilos-y-tela:132/148/154/195`, `momentos:29/42`,
`v36-portal-logotipo:108/232/464` y `formatos-de-entrada:162` (bmp). v38 no puede terminar con
más fallos que estos.

### Decisiones abiertas del bloque 5 y el default que se usó

| Decisión                          | Default aplicado                                                                                         |
| --------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Presupuesto de API de IA          | Tope US$40, reporte a US$30. **Consumo real: US$0**, porque el pipeline no llama a APIs de pago          |
| Proveedor de visión               | El que ya usa el repo: detector ONNX local. Un proveedor externo solo entra si el banco demuestra que hace falta, y detrás del adaptador |
| Microservicio Python con GPU      | No. CPU local                                                                                            |
| Validación de las referencias     | Las anota el laboratorio y quedan **interinas** hasta que Diego o Diseño las validen (C22)              |

## Iteraciones

| #   | Hipótesis | Cambio | Métrica objetivo | Antes | Después | Veredicto | Lógica |
| --- | --------- | ------ | ---------------- | ----- | ------- | --------- | ------ |
| 0   | El entrenamiento sin fusionar (`origin/wip-entrenamiento-logo`) mejora el pipeline | Merge completo, 7 archivos de `src/lib/vector` | Localización en las 7 | 3/7 fotos, 70/140 variaciones | 6/7, 85/140 | **RECHAZADO en bloque**: el trazo nuevo funde hilos en la 02 (3→2 de 4) y la localización sube la 02 de 6 a 57 s. Además se calibró con las 7 de validación, así que su mejora ahí no cuenta (C19). `localizar-logotipo.ts` pasa a la iteración 1, medida en calibración | v1 |
| 1   | El localizador de wip, solo, mejora la caja sin dañar lo demás | `localizar-logotipo.ts` + `rescate-forma-cerrada.ts` de wip (rama `it1`, `a43f4c1`) | IoU caja ≥ 0.85 | 44.3 % (validación 3/7) | 57.4 % (validación 7/7); p95 75.8→40.2 s | **RECHAZADO** por el juez: máscara −1.3 pp, prenda bordada máscara −7.7 pp y colores −5.9 pp, y val-03 deja de acertar colores. Pasa a 1b: mismo localizador + arreglo de prenda bordada | v1 |
| D1  | C18: misma foto + misma versión = mismo resultado también en el navegador | El pipeline espera al detector y a vtracer (precarga al abrir); caché por sha256 + versión + ruta; fecha y tiempos fuera de lo que se hashea; lógica v2 | Determinismo | Node 100 %; navegador dependía de si la red ya había cargado | Banco idéntico en las 8 métricas; 10 corridas = 10 sha256 iguales (`reglas-determinismo-fotos.ts`) | **APROBADO como cambio neutral de cumplimiento.** El juez lo marcó «objetivo sin mejora» porque el banco corre en Node, donde el defecto no existía; su evidencia es la prueba de 10 corridas. Ninguna métrica cayó | v2 |
| 1b  | En prenda bordada, «forma cerrada» toma el hueco claro del logo (círculo blanco del escudo) como si fuera la placa | Una forma clara dentro de la caja con el color de la tela de la orilla es un hueco del logo y se descarta (`ORILLA_DE_LA_TELA = 0.03`), sobre el localizador de la 1 | IoU caja ≥ 0.85 | 44.3 % | **57.8 %**; colores 21.2→23.4 %; máscara 64.0→64.0 %; p95 75.8→57.1 s | **APROBADO** por el juez, ninguna tolerancia rota. Main: `3f224fe` + `a86b5ff`. Nueva línea base: `base-it1b` | v2 |
| 1c  | `rescateGiradoEnTela` pierde los colores del bordado girado (val-03: 1 de 4) | Ninguno | Colores en var-03 | — | — | **REFUTADA**: el recorte trae los 4 colores; los pierde `elegirK` (trazo), que reparte el hilo en ~100 tonos de menos del 3 % cada uno. Pasa a la iteración 2 | v2 |
| 2   | `elegirK` descarta cada tono de ColorThief por separado; un hilo partido en decenas de tonos de menos del 3 % desaparece | Agrupar tonos por cercanía (`agruparTonos`/`fundirMezclas`) antes del corte del 3 %; `DELTA_E_GRUPO_DEL_CODO = 10` | Colores | 23.4 % | 20.7 % | **RECHAZADO**: colores −2.7 pp; arte plano se desploma (letrero −31, prenda estampada −23, sintéticos −16). El halo del borde se suma como color, porque el fondo se lee de píxeles ya recortados (negros). Rama `it2`, `b294727`, no entra | — |
| 3   | El pipeline inventa logo en 19 de 28 fotos sin logo: la red, con confianza baja, toma la hoja o la tela entera, y el localizador toma renglones de texto chico | Compuerta «¿hay logo?»: renglón chico (`ALTO_DE_RENGLON_CHICO = 0.04`, `ALARGAMIENTO_DE_RENGLON = 3.5`) o superficie lisa (`RANGO_MINIMO_DE_LUZ = 24`) se rechazan y se dice en el mostrador | Inventados | 19 de 28 | **3 de 28**; ¿hay logo? 66.5→72.4 %; p95 57.1→44.5 s | **APROBADO** (con el criterio de detección de abajo). Main: `41c0f07` cherry-pick, lógica v3. Nueva base: `base-it3`. Quedan 3 texturas de tela con el rango de luz de un bordado de noche | v3 |
| 4   | En tarjeta y papel la caja sale ~7 px más grande por lado: `cajaALaTinta` daba de aire 2 % del lado MAYOR en los cuatro lados | Aire por lado: 2 % del ancho a izquierda/derecha y 2 % del alto arriba/abajo (`AIRE_DE_LA_TINTA = 0.02`, `AIRE_MINIMO_DE_LA_TINTA = 2` px) | IoU caja ≥ 0.85 | 57.8 % | **64.3 %**; las demás métricas idénticas | **APROBADO apartándose del juez**, que la rechazó solo por p95 (44.5→53.5 s, +20 %). Caso por caso, el tiempo subió parejo, cociente p10 1.10 y p50 1.33, incluso en fotos sin logo que el cambio no toca: era carga de la máquina (3 bancos a la vez), no código. Main: cherry-pick de `6167873`, lógica v4. Nueva base: `base-it4` | v4 |
| 5   | Los 51 casos sin vector se pierden en el trazo o en la compuerta | Ninguno | Sin vector | — | — | **REFUTADA**: a los 51 los frena el diagnóstico de la foto, y con razón: solo 8 tienen la caja sobre el logo. El cuello de botella es localizar en tela oscura tejida. Quitar el grano y dejar pasar habría sacado 10 vectores sobre la trama. Pasa a la iteración 6 | — |
| 2b  | Con el color REAL del fondo (medido antes del recorte), las mezclas del borde se funden en su color y la agrupación de la iteración 2 deja de inventar colores de halo | Agrupación de la 2 + `colorDelFondoQuitado` pasado hasta `elegirK` (`ALFA_MINIMA_DEL_FONDO_REAL = 128`) | Colores | 23.4 % | **39.2 %**; letrero 100 %; las demás métricas idénticas caso por caso | **APROBADO apartándose del juez**, que la rechazó solo por p95 (+22 %). Contra la iteración 4, que corrió con la misma carga, es más rápida (cociente mediano 0.88): era carga. Main: cherry-pick de `92be3d1`, lógica v5 | v5 |
| 6   | En tela tejida el localizador clásico elige por contraste y la trama tiene contraste en todos lados; la red ya apuntaba al logo y perdía la votación | Con grano de tela (σ > `RUIDO_QUE_ENGANA_EN_LO_OSCURO`) y sin acuerdo con la red, la caja de la red es el ancla, se aprende la tela del anillo y se recorta la tinta de otro color (`SCORE_EN_LA_TRAMA = 0.25`, `IOU_DE_LA_TRAMA = 0.5`) | IoU caja ≥ 0.85 | 57.8 % | 60.7 %; ¿hay logo? 72.4→75.7 %; lo demás igual o mejor | **APROBADO por calidad, PROVISIONAL en latencia**: el juez la rechazó solo por p95 (+32 %). Contra corridas con la misma carga la mediana es más rápida, pero el 10 % más lento tarda 25 % más. Se decide con la corrida controlada de abajo. Main: cherry-pick de `f1b28f8`, lógica v6 | v6 |
| R1  | Las iteraciones 1 y 4 rompieron 2 casos de `reglas-detector-logotipo` (20/20 → 18/20), que el banco no cubría | `logo-chico` (1): tarjeta girada 6° llena 0.8 de su caja recta y pasaba por soporte → el llenado se mide contra el rectángulo girado que mejor encaja (`GIRO_DEL_SOPORTE` ±20°). `limpia` (4): el recorte a la tinta ya no corre sobre arte que el pre-análisis dejó intacto | detector 20/20 | 18/20, IoU 0.893 | **20/20, IoU 0.928** (antes del laboratorio 0.926); banco idéntico a base-v6 | **APROBADO** por el juez. Main: cherry-pick de `dc436bb`, lógica v7. Base: `base-v7` | v7 |
| R2  | La 2b rompió `vector-calidad`, `-trazo-fiel` (anillo oscuro del JPEG agrupado como color propio) y `-confianza` (foto muy borrosa: vector sin logo con confianza 100 %) | En `elegirK`, un color con < 30 % de sus píxeles dentro de su región y a < 60 RGB de uno mayor se funde en él; la confianza también mide contra la foto: una mancha de color que el vector no tiene (`MANCHA_SIN_COLOR_MAXIMA = 0.3 %`) la baja a 64 % con «falta un pedazo del logotipo» | Compuerta | 3 evals rotos | **SIN REGRESIÓN** (31/33; los 2 que fallan ya fallaban antes del laboratorio); banco idéntico a base-v7 | **APROBADO como arreglo de regresión** (el juez marca «objetivo sin mejora» porque el banco no lo cubre; la compuerta sí). Main: cherry-pick de `3316cd0`, lógica v8. Base: `base-v8` | v8 |
| 7   | En arte digital plano con emblema hueco, «el soporte más adentro gana» descarta cada nivel del emblema y gana el hueco blanco (30×30 px) | Un calado no es un soporte: rectángulo cuyas figuras encerradas son del color de afuera (`PARTE_CALADA = 0.5`, `DISTANCIA_DEL_CALADO = 30`, `AREA_DE_LO_DE_AFUERA = 0.0002`) | e2e `logotipo:192` | falla (30×30, «demasiado chico») | pasa (1116×216 «apta»); banco idéntico (la regla no dispara en ninguna foto); compuerta sin regresión | **APROBADO**. Main: cherry-pick de `531754a`, lógica v9 | v9 |
| 8   | El arte digital a sangre (el formato más común del arte real) falla: la compuerta rechaza un círculo de un color con alfa, la red recorta el arte que el pre-análisis dejó intacto (estrella → su disco) y 6 salen «listo» sin caja | Con alfa no corre la prueba de «superficie lisa»; lo intacto (`PreAnalisis.intacto`) no lo reabre la red; el arte intacto declara su caja (envolvente del alfa, `ALFA_DE_LA_SILUETA = 128`; o el lienzo si es opaco y la compuerta no lo ve liso) | IoU caja ≥ 0.85 | 64.8 % (sangre: ¿hay logo? 7/12, caja 1/12) | **68.0 %**; máscara 57.5→66.7 %; colores 38.0→41.0 %; p95 25.1→21.0 s (sangre: 12/12 y 11/12) | **APROBADO** (juez, compuerta y e2e del logotipo). La primera versión rompía `logotipo:227` (imagen toda blanca pasaba como logo): se corrigió antes de entrar (8b). Main: cherry-pick de `e420a75` + `321b07f`, lógica v10. Base: `base-v10` | v10 |

### Corrida controlada · main v6 contra la base, cada uno solo en la máquina

Para cerrar la latencia de 4, 2b y 6 (rechazadas por p95 con carga distinta) y confirmar que juntas no se estorban. **APROBADO**, ninguna tolerancia rota:

| Métrica | Base (it3) | Main (v6) | Meta |
| --- | --- | --- | --- |
| IoU caja ≥ 0.85 | 57.8 % | **67.2 %** | ≥ 95 % |
| Colores exactos | 23.4 % | **39.2 %** | ≥ 90 % |
| ¿Hay logo? (criterio de detección) | 72.4 % | **75.7 %** | ≥ 97 % |
| Inventados en sin-logo | 3 | 3 | 0 |
| IoU máscara ≥ 0.90 | 64.0 % | 64.0 % | ≥ 90 % |
| p95 | 38.1 s | **27.1 s** | ≤ 20 s |
| Determinismo | 100 % | 100 % | 100 % |

Caso por caso, main tarda 0.69 de lo que tardaba la base (mediana); p90 0.91. La 6 deja de ser provisional. Las mejoras suman: la caja combinada (67.2 %) supera a la 4 (64.3 %) y a la 6 (60.7 %) por separado. Nueva base: `base-v6`.

### Cambios al juez

- **2026-10-02 · Colores solo si la caja tocó el logo** (`IOU_CAJA_PARA_COLORES = 0.5`). Atinar el número de colores con la caja fuera es casualidad: val-03 «acertaba» 4 colores leídos de media mochila con IoU 0.08. La base de colores baja de 23.0 % a 21.2 % al quitar esos aciertos. Vale para todo candidato; salió de la iteración 1, pero no la aprueba por sí sola: la 1 sigue rechazada por la máscara.

- **2026-10-02 · «¿Hay logo?» con criterio de detección** (`IOU_DE_DETECCION = 0.5`, que reemplaza a `IOU_CAJA_PARA_COLORES`). En un caso con logo, «sí hay» solo acierta si la caja lo toca (IoU ≥ 0.5): señalar otra cosa y darlo por «listo» es un falso positivo más un logo no encontrado, el criterio estándar de detección. La motivó la iteración 3: su único caso perdido (`var-02-borrosa-1`) era un «sí hay» con caja de IoU 0 que ahora pide otra foto. Rige igual para base y candidato. **Con él, el «¿hay logo?» real de la base original es 55.9 %, no 90.1 %.**

- **2026-10-02 · La latencia solo se compara con la misma carga.** Un p95 medido con 3 bancos corriendo a la vez no se compara contra uno medido con la máquina más libre. El juez sigue reportándolo, pero la decisión de latencia se toma con una corrida controlada (el candidato solo en la máquina) antes de cada despliegue.

- **2026-10-02 · Compuerta de regresión** (`evals/laboratorio/regresion.ts`). El banco no cubre los 33 evals que ya existían del pipeline del logotipo, y dos iteraciones aprobadas rompieron 4 de ellos sin que el juez lo viera (`detector-logotipo`; `vector-calidad`, `-confianza` y `-trazo-fiel`, rotos por la 2b). Desde ahora una iteración entra solo si pasa el juez **y** la compuerta: todo eval que pasaba antes del laboratorio (`4016f53`) sigue pasando.

- **2026-10-03 · El banco crece a 284 casos: 12 de arte digital a sangre** (`digital-a-sangre`). Es el formato más común del arte real (07-formato-del-arte: PNG con alfa, margen 0) y el banco no lo tenía: por eso nadie vio que la compuerta rechazaba un círculo de un color con alfa ni que 6 salían «listo» sin caja. Con el banco cambiado las bases viejas no son comparables: nueva base `base-v9` medida sobre main.
- **2026-10-03 · Fallos e2e que no eran del pipeline.** Tras el volcado real del ERP, `recepcion-logo` fallaba 11 de 17: elegía la talla XS y la Polo no tiene medida de pecho en XS en el ERP real, así que la pantalla decía, con razón, «Consulta a Bordados». Se corrigió la prueba (talla CH). Y el «pipeline colgado» era el servidor de pruebas comprimiendo con brotli al vuelo 23 MB de modelo y wasm (15–30 s): las pruebas piden gzip.

- **2026-10-04 · El banco mide el VECTOR ENTREGADO, contra la verdad.** Hasta aquí medía caja, máscara y número de colores, nunca el SVG. `correr-banco.ts` llama ahora a `medirVectorEntregado` (sharp) y, cuando el caso trae su forma verdadera (`verdad` en `banco.json`: PNG ×8 con su origen en la foto), mide el vector CONTRA ESA FORMA, no contra el raster limpio: el raster de una tinta de 96 px ya trae la escalera y la compuerta la aprueba. Métricas nuevas (`metricas.ts`, metas en `metas.ts`), sobre casos con logo que traen verdad, sin vector = fallo: silueta IoU ≥ 0.9 (`META_IOU_SILUETA`), orilla p95 ≤ `ORILLA_P95_MAXIMA`, huecos exactos por color, nodos ≤ 300; más «vector ofrecido (`listo`) con veredicto ≠ fiel» = 0 y «vector fiel sin logo» = 0. El juez las muestra por familia y rechaza si ofrecido-no-fiel o fiel-sin-logo suben, o si una tasa de familia cae más de `TOL_CAIDA_GRUPO_PP`.
- **2026-10-04 · El banco crece a 316: 32 de baja resolución** (`generar-banco.ts --solo baja-resolucion`, categoría `baja-resolucion`). Seis logotipos propios × 48/64/96/128/160 px sobre 640×480, σ 0.6–1.2, doble JPEG q20–35, perspectiva leve en la mitad, moiré en un tercio; con contraformas (B, R, O, A, G) y el patrón letras rojas con contorno blanco sobre pan amarillo dentro de un anillo abierto azul (`baja-*-pan-anillo`). Más 2 fondos solos con el mismo castigo.
- **2026-10-04 · BUG REPRODUCIDO, sin arreglar en `src/`: rectángulo de 4 nodos calificado «fiel».** `baja-48-roga-placa`, `baja-48-bar-negro` y `baja-96-bar-negro`: el pipeline dice «no hay logo» (`hayLogo = no`) y aun así entrega un SVG de 4 nodos que la compuerta califica «fiel»; `baja-64-bar-negro` igual con una caja de IoU 0.02. Y `baja-sin-logo-0` (tela lisa) sale «listo» con un vector «fiel» de 1 123 nodos. Lo cuenta la métrica `fielSinLogo` (meta 0; hoy 4) y la columna «≤4 nodos». Reproducir: `npx tsx evals/laboratorio/correr-banco.ts --etiqueta x --solo baja-48-`.

### Línea base v10 + vector · base para entrenamiento de baja resolución (2026-10-04, sobre `260c5bd`)

Banco `baja-resolucion` completo (32 casos, 1 proceso, 2 repeticiones; `resultados/v10-baja`):

| Métrica | Medido | Meta |
| --- | --- | --- |
| ¿Hay logo? (criterio de detección) | 65.6 % | ≥ 97 % |
| IoU caja ≥ 0.85 | 20.0 % | ≥ 95 % |
| IoU máscara ≥ 0.90 | 26.7 % | ≥ 90 % |
| Colores exactos | 16.7 % (sin vector 11) | ≥ 90 % |
| Vector · silueta vs verdad ≥ 0.9 | 36.7 % | ≥ 90 % |
| Vector · orilla p95 vs verdad en tolerancia | **3.3 %** | ≥ 90 % |
| Vector · huecos exactos vs verdad | **3.3 %** | ≥ 90 % |
| Vector · nodos ≤ 300 (n=19 con vector) | 36.8 % | ≥ 90 % |
| Vector ofrecido con veredicto ≠ fiel | 12 | 0 |
| Vector «fiel» sin logo | 4 | 0 |
| Determinismo / p95 | 100 % / 6.6 s | 100 % / ≤ 20 s |

Por lado: 48 y 64 px no dan vector medible (0 % en silueta, orilla y huecos; los únicos vectores son los rectángulos de 4 nodos). 96–160 px: silueta 50–67 %, pero orilla p95 0–17 % y huecos 0–17 %: la silueta se parece y las letras no (contraformas de más o de menos en casi todos, orilla p95 de 9–53 px contra una tolerancia de 4–8 px), con 800–3 400 nodos. **Lectura:** la compuerta, que mide contra el raster limpio, aprueba o manda a revisar vectores que contra la verdad no son fieles; el hueco para entrenar es la orilla y las contraformas en 96–160 px, y localizar en 48–64 px.

Muestra del resto (`--shard 0/11`, 29 casos, `resultados/v10-muestra`; las demás familias no traen verdad, así que de ellas sólo cuentan nodos, ofrecido-no-fiel y fiel-sin-logo): nodos ≤ 300 en 27.8 % de los 18 con vector (sintético 4/4, sangre 1/1, variante 0/10, varios 0/1); **ofrecido con veredicto ≠ fiel: 11** (variante 7, sintético 2, varios 1, baja 1); fiel sin logo 0 en la muestra. `val-01` falla en el worktree porque las 7 fotos del negocio viven fuera del repo: no es del pipeline. Siguiente paso para estas familias: generar su verdad (los sintéticos ya tienen el SVG de origen) para que silueta, orilla y huecos se midan en todo el banco.

### Línea base del banco · `base-main` (sobre `4016f53`, 272 casos)

| Métrica                         | Medido        | Meta     |
| ------------------------------- | ------------- | -------- |
| ¿Hay logo? acierto              | 90.1 %        | ≥ 97 %   |
| Logos inventados en sin-logo    | 19 de 28      | 0        |
| IoU caja ≥ 0.85                 | 36.9 %        | ≥ 95 %   |
| IoU máscara ≥ 0.90              | 61.5 % (n=78) | ≥ 90 %   |
| Número de colores correcto      | 23.0 %        | ≥ 90 %   |
| Determinismo (Node)             | 100 %         | 100 %    |
| Tiempo p95                      | 75.8 s (14 procesos en paralelo) | ≤ 20 s |
| Texto (OCR)                     | sin medir: no hay OCR en el repo | 0 letras alteradas |

Las 7 de validación: pasan 3 (04, 05, 06). Las 4 que fallan salen como «listo».

## 2026-10-04 · Iteración «blancos internos» (fondo + trazo) — RECHAZADA

Hipótesis 1 (silueta: el fondo solo es lo que queda fuera del cierre morfológico de la tinta):
conserva el blanco entre letras y pan de Burger King, pero en el banco la máscara baja de 55.6 % a
22.2 % y los colores de 37.5 % a 20.8 % (sintético, papel, tarjeta, prenda estampada y pantalla).
Rechazada; `claros-de-la-silueta.ts` y su eval se conservan fuera del pipeline como punto de partida.

Hipótesis 2 (trazo: no fundir con el fondo una capa que la máscara declara tinta): neutra en el
banco y ayuda a Burger King (4 capas con blanco, 327 nodos), pero rompe la compuerta:
`reglas-vector-trazo-fiel` falla con el cambio y pasa sin él (bordado-sans degradado, Hausdorff
13.08 px contra piso de 12). Rechazada.

Contexto: desde este día el vector ya no es el producto (Diego: «no nos sirve»); el recorte
enderezado es el arte. Las siguientes iteraciones priorizan DETECCIÓN y CAJA en baja resolución
(línea base v10 de la familia `baja-resolucion` arriba).

## 2026-10-04 · Iteración h3 «una mancha no es el logotipo» (localizador) — PENDIENTE: compuerta con `vector-confianza` en FALLA sin diagnosticar (v11)

Hipótesis: cuando la red ve el logotipo con confianza, el localizador no puede quedarse con una
mancha. Caso: Burger King 2021 a 320 px (imagen de terceros, reproducida sólo fuera del repo): red
282 × 279 con score 0.598, clásico 14 × 15 dentro de ella (0.003 de su área). `elEntero` exigía
`SCORE_PARA_RESCATAR` = 0.6 y se quedaba sin probar; el pre-análisis juzgaba la mancha y salía
«volver a tomar · logo-muy-chico · borrosa» sobre un PNG nítido.
Cambio (`localizar-logotipo.ts`): si la caja del clásico ocupa < `PARTE_DE_UNA_MANCHA` = 0.05 de la
de la red, el entero se intenta con score ≥ `SCORE_DE_LA_MANCHA` = 0.5 (arriba de 0.38–0.45 de las
fotos inservibles). El entero sigue pidiendo IoU ≥ 0.6 con la red y la compuerta «¿hay logo?».
Medido: BK 2021 w320 → «apta», caja 286 × 311, 2 capas, 587 nodos, 69 × 76 mm; las otras 17
variantes de BK 1999/2021, idénticas. Banco: `baja-resolucion` 32/32 casos idénticos a `v10-baja`
(IoU ≥ 0.85 6 → 6, hayLogo 25 → 25, falsos positivos sin logo 1 → 1); `--shard 1/11` 26/26
idénticos a `base-v10` (IoU ≥ 0.85 14 → 14, FP 0 → 0). El juez rechaza sólo por corrida parcial
(32 de 316). **Neutro en el banco**: ningún caso del banco cae en la ventana score 0.5–0.6 con
mancha; falta un caso así en el banco (generarlo: logotipo de contorno claro sobre fondo blanco).
Compuerta `regresion.ts --base it8b --candidato h3`: RECHAZADO, 31 pasan y 2 fallan (`vector-confianza` 120 s, `vector-vtracer` 271 s; ninguna es timeout de 25 min). Sin diagnosticar si es por este cambio o por la carga de otra iteración en paralelo: correr `reglas-vector-confianza.ts` y `reglas-vector-vtracer.ts` con y sin el cambio antes de integrar. e2e del logotipo sin correr.

## 2026-10-04 · v11 = h3 + A + C — APROBADA

Tres hipótesis juzgadas juntas sobre el banco completo (316 casos) contra `base-681b127`:
- **h3 «una mancha no es el logotipo»** (`localizar-logotipo.ts:elEntero`): Burger King 2021 a 320 px pasa de
  «volver a tomar» a «apta» (caja 286 × 311). Su veredicto «PENDIENTE» de arriba queda cerrado aquí.
- **A «sin logotipo no hay vector»** (`pipeline-logotipo.ts:sinLogotipoQueTrazar`, `compuerta-fidelidad.ts:vectorTrivial`):
  «fiel sin logotipo» 5 → 0 y rectángulos de ≤ 4 nodos 4 → 0 en `baja-resolucion`.
- **C «el filtro de grano no toca el fondo»** (`compuerta-fidelidad.ts:sinGrano`): arregla la regresión de 260c5bd
  (confianza de vectores buenos en 64 %); `vector-confianza` y `vector-vtracer` vuelven a verde.

Juez `base-681b127 → cand-v11b`: APROBADO, ninguna tolerancia rota. hayLogo 75.0 → 75.3 %, iouCaja 62.9 → 63.3 %,
nColores 38.3 → 38.6 %, vectorNodos 39.3 → 39.8 %, determinismo 100 %, p95 13.7 → 11.3 s. Compuerta
`regresion.ts --etiqueta cand-v11`: 33 / 33.

Dos lecciones del día, para no repetirlas:
1. Una corrida en worktree sin las fotos de validación (`evals/logos-de-prueba/entrenamiento-herramienta-logo/fotos`,
   fuera de git) marca 7 fallos de pipeline falsos: enlazarlas antes de correr el banco.
2. `vectorNodos` contaba los rectángulos triviales como acierto; ahora cuentan como falla (`metricas.ts`). Con la
   métrica corregida la base mide 39.3 % (no 41.1 %).

## 2026-10-05 · v12 «la orilla al medio salto» (iteración D) — APROBADA

Diagnóstico: a 48–64 px el logotipo SÍ se ubicaba (lo encuentra el localizador clásico; la red lo ve débil, score
0.23–0.43), pero la caja traía 3–5 px de halo por lado por desenfoque + JPEG y el IoU quedaba en 0.63–0.78.
Cambio: `localizar-logotipo.ts:alMedioSalto`, solo con logotipo < 90 px; recorta orillas a la mitad del salto de
contraste; nunca agranda ni toca la foto; respaldo si la compuerta «¿hay logo?» rechaza la caja recortada.

Juez `cand-v11b → cand-v12b` (banco completo, 316 casos, corrido SOLO en la máquina): APROBADO. iouCaja 63.3 → 66.1 %
(+2.8 pp); en `baja-resolucion` caja ≥ 0.85 a 48 px 0/6 → 4/6 y a 64 px 0/6 → 4/6; nada empeora; p95 11.3 → 10.1 s.
Una primera corrida con dos evals pesadas en paralelo dio p95 14.3 s y el juez la rechazó por latencia: falsa alarma de
carga (la regla de esta bitácora: medir latencia solo con la máquina sola).
Compuerta `regresion.ts --etiqueta cand-v12`: 31/33. Las dos que fallan, `vector-entrenamiento` y
`vector-entrenamiento-recorte`, fallan IGUAL en v11 (2eaac3b) con las fotos de validación presentes (01 Kingston:
IoU 0.92, cobertura 0.93; 03 Kinenergy: IoU 0.90, cobertura 0.92, contra cobertura ≥ 0.97). No las causa v12: es la
siguiente iteración. Antes pasaban solo porque sin las fotos enlazadas la eval no tenía qué medir.

## 2026-10-05 · iteración E «el ® en la orilla» — RECHAZADA; corrección de la verdad de 01 y 03

Diagnóstico de los dos rojos de `vector-entrenamiento`: en 01 y 03 la caja ANOTADA traía 7–13 px de aire (contra su
propia regla «sin margen»), y con aire ni una caja perfecta a la tinta llegaba a cobertura 0.97. Medido sobre la foto:
03 — «INGENIERÍA» acaba en x≈758 y la «Y» empieza en y≈803, nada del logotipo queda fuera de la caja detectada;
01 — la tinta empieza en y≈569 y acaba en x≈1155 contando el ®. `verdad.json` se ajusta a la tinta medida, con el
«antes» y el porqué en el campo `correccion`; el ® de 01 SIGUE dentro de la verdad.
Hipótesis E («agrandar la caja cuando la tinta toca la orilla») refutada en la foto real y revertida.
Resultado con la verdad corregida: las 7 fotos originales pasan (01 IoU 0.94 cob 0.97; 03 IoU 0.96 cob 0.99).
Lo que sigue en rojo es la ESTABILIDAD: variaciones tipo WhatsApp de la misma foto pasan 1/20 (01), 4/20 (02),
1/20 (03), contra 20/20 en 04, 06 y 07. Es la siguiente iteración.

## 2026-10-05 · Diagnóstico de las variaciones tipo WhatsApp de 01 y 03 — SIN CAMBIO DE LÓGICA

Herramienta: `evals/laboratorio/diagnostico-variaciones.ts` (`DIAG_FOTOS=01,03 DIAG_N=10`). Por variación imprime las 3
cajas de la red (score, IoU contra el núcleo de la verdad), la caja del pre-análisis SIN pista (clásico) y la final. Las
fotos son validación: aquí sólo se lee el mecanismo, no se calibra nada.

**01 Kingston (1/20).** La red nunca guía: score 0.20–0.31 en 10/10; su caja #1 suele ser la foto entera (IoU 0.07–0.15) y en
4/10 la caja buena (IoU 0.45–0.58) sale con 0.21–0.30, bajo `SCORE_PARA_GUIAR` = 0.3. Todo depende del clásico, que falla de
dos formas: (a) toma sólo la cabeza roja (56×76 a 94×133, pegada a la orilla izquierda de la verdad, IoU 0.13–0.15) →
«logo-chico/muy-chico · borrosa», 3/10, o una mancha ajena (21×14; 32×85 con giro −45° espurio), 2/10; (b) toma el logotipo
con un renglón de más (alto 179–300 contra 91–150; IoU 0.54–0.73, cobertura 1.00), 4/10. Mecanismo: **red ciega + clásico
que no une el símbolo con el texto**.

**03 Kinenergy (1/20).** La red ve sólo el TRIÁNGULO (score 0.49–0.57, IoU 0.23–0.25 contra el logotipo); el clásico toma media
mochila (IoU 0.12–0.38), así que entra «al revés del pedazo» → `rescateGiradoEnTela`, que se niega en 6/7 fallas:
- 3/7 por **«tela oscura» absoluta** (luminancia del fondo del anillo ≤ 90): el anillo mide 94–105 con brillo 0.99–1.22 /
  contraste 0.77–1.08. El brillo ±25 % de WhatsApp cruza un umbral absoluto.
- 3/7 porque **la unión llega a la orilla de la ventana** (toca el borde en la vuelta 2, 32–36 piezas). Ampliar la ventana
  a 1.5× el lado (probado y revertido) rescata 1 de 4 (IoU 0.94, cobertura 0.95): en las otras la unión vuelve a crecer
  por la textura de la tela hasta la orilla (46–64 piezas).
Siguiente iteración: familia sintética «bordado en tela oscura» (símbolo + texto separados, brillo/contraste ±25 %, JPEG
q40–85) en `generar-banco.ts`, y calibrar ahí un criterio RELATIVO (contraste tinta/fondo) en lugar de `lum ≤ 90`; para 01,
familia «símbolo + texto chico en escena con piel/mano» para medir la unión símbolo–texto del clásico. Sin cambio de lógica:
no cupo construir y calibrar la familia en el presupuesto de 30 min.

## 2026-10-05 · iteración F «tela oscura relativa» — RECHAZADA; familia `bordado-tela-oscura` nueva

Hipótesis: cambiar el umbral fijo de `rescateGiradoEnTela` (luminancia del anillo ≤ 90) por la POSICIÓN del fondo entre
p1 y p99 de la luminancia de la ventana, `(L_fondo − p1)/(p99 − p1) ≤ 0.35` (afín-invariante: brillo/contraste ±25 %).
Calibración SOLO en sintéticos: familia nueva `bordado-tela-oscura` en `generar-banco.ts --solo bordado-tela-oscura`
(14 casos: símbolo multicolor + dos renglones de texto claro separados, mochila de tela oscura 58–84 con tejido y
pliegue sobre pared clara, girado 20–85°, brillo y contraste 0.75–1.25, JPEG q40–85). `banco.json`: 316 → 330 casos.
Las 7 fotos del negocio no se usaron.

Números:
- `correr-banco.ts --solo tela-oscura` (base, sin cambio): hayLogo 14/14; IoU de caja 0.34–0.93, ≥ 0.85 en 9/14.
  En NINGUNO de los 14 se llega a `rescateGiradoEnTela`: la red y el clásico coinciden, no hay «al revés del pedazo».
- `calibrar-tela-oscura.ts` (herramienta nueva: llama al rescate con la caja del SÍMBOLO, como la ve la red en 03):
  umbral fijo — la compuerta pasa 12/14 (sólo 09 y 10 cruzan 90: anillo 98–99), rescate aceptado 2/14, IoU ≥ 0.80 0/14.
  Relativo — la compuerta pasa 14/14 (posición 0.04–0.23), rescate aceptado 3/14, IoU ≥ 0.80 **0/14** (IoU 0.09–0.11).
La compuerta relativa hace lo que se pedía (deja de depender del brillo), pero NO mejora la familia: detrás de la
compuerta el rescate se niega o une otra cosa. Mecanismo probable (no verificado pieza por pieza): la ventana
(0.7 × lado de aire) alcanza la pared clara junto a la mochila, la pared queda «tinta» (> 70 del fondo) y la unión
llega a la orilla: el mismo segundo modo de falla de 03 (3/7). Revertido: sin cambio de lógica, v12 sigue.
No se corrió shard ni `reglas-vector-entrenamiento.ts`: no quedó cambio de lógica que validar.
Siguiente: (1) que la unión del rescate no tome la escena (lo que está más lejos del fondo que toda la tinta del
símbolo, o lo conectado a la orilla de la ventana) y medirlo en esta familia; (2) sólo después, la compuerta relativa.

## 2026-10-05 · Hipótesis topológica de huecos vs blancos de diseño — NO PROBADA (la premisa no se sostiene); SIN CAMBIO DE LÓGICA

Hipótesis: un claro encerrado del color del fondo es HUECO si lo rodea una sola tinta y es chico contra su pieza; es BLANCO
DE DISEÑO si colinda con ≥ 2 tintas o es grande. Se instrumentó `abrirContraformas` (contraformas.ts) con el anillo de 2–4 px
(tintas a > 70 RGB, ≥ 10 % del anillo) y área del claro / área de la pieza que lo encierra, por la ruta real
(`etapasDelPipeline` → `sinHalo` → `abrirContraformas`), con `reglas-vector-entrenamiento-recorte.ts` (`ENTRENAMIENTO_VARIACIONES=0`).

**La premisa del encargo es falsa en parte.** El fondo encerrado SÍ se alcanza: `sinHalo` ya llama a `abrirContraformas`
(regla geométrica: pared pareja / proporcionada). Lo medido en los claros de ≥ 4 px:
- **01**: 3 claros (12, 168, 156 px; tintas = 1; contraPieza 0.11 / 0.89 / 0.75), los 3 ya marcados **contraforma** por la
  regla geométrica y quitados de la máscara (fuera: 51 347 px tras separar → 59 440 tras `sinHalo`; `sinRayaDeLaOrilla` no
  cambia nada). Aun así la eval cuenta **0 huecos**: el hueco se abre y no aparece como región encerrada en la máscara del
  final. O se conecta con el fondo de afuera (pared de 1 px que se come el halo), o esos claros no son la o y la g. **No se
  resolvió cuál en el tiempo.** La regla de decisión no es el cuello de botella en 01.
- **04**: **ningún** claro llega a candidato (ninguno a ≤ 55 del fondo local, o todos tocan afuera). Los lentes del gorila no
  pasan por la decisión; ninguna regla de decisión los abre.
- **06**: 6 claros (41–127 px), 5 con tintas = 1 y uno con 2; contraPieza 0.02–0.04; la geométrica abre 2 (eval: 2 huecos); la
  topológica abriría 5. Ninguno es el blanco de diseño (ése nunca llega a candidato; hilo claro 24.6 % intacto).
- **05** (hoy todo ok): 5 claros; uno de 104 px con tintas = 1 y contraPieza 0.06 que la geométrica **conserva** y la
  topológica **abriría**; dos de 256/348 px con tintas = 1 y contraPieza 1.41/1.27 (los salvaría una guarda de tamaño con
  umbral < 1.27). Riesgo real de empeorar 05.

Conclusión: la topológica sólo movería 06 (2 → hasta 5 huecos) y arriesga 05; no toca 01 ni 04, cuyo defecto está antes
(04: candidato) o después (01: el hueco abierto no sobrevive como región encerrada). Siguiente paso: volcar la máscara de
01 tras `sinHalo` y tras `ajustarAlContorno` y ubicar los 3 claros contra la o/g; en 04, medir la distancia al fondo local
de los lentes. No se calibró en el banco ni se tocó lógica (sin v13).

Eval del limpio (antes = después, lógica sin cambio): 01 a:MAL c:MAL(0/3) d:MAL · 02 a:MAL b:MAL · 03 a:MAL d:MAL ·
04 c:MAL(0/1) f:MAL · 05 todo ok · 06 c:MAL(2/3, hilo claro 24.6 %) · 07 a:MAL. 11 en rojo.

## 2026-10-05 · Número de hilos por clusters del logotipo (enlace completo, ΔE00 20) — ACEPTADA; lógica v16

Sigue a «número de hilos por umbral con margen» (abajo): la palanca era la elección tono→hilo sin margen. Se midieron
las dos hipótesis en el banco con un calibrador temporal (no versionado) que corre la misma cadena de
`leerColoresDeDatos` sobre 58 casos del banco con `nColores` verdadero (sintéticos `sin-*`, `sangre-*`, `baja-*`; uno de
cada dos; sin `val-`/`var-`, que son las 7 fotos), recortados a su máscara verdadera como alfa (aísla la lectura de
color de la máscara), cada uno con 6 variaciones WhatsApp (la misma `variar` de la eval: brillo ±25 %, JPEG q40–85,
desenfoque). La métrica `nColores` de `correr-banco.ts` es `capas` del vector y no pasa por `leerColoresDeDatos`: no se
mueve con este cambio, por eso no se corrió.

| modo | exacto (de 58) | Σ\|n − verdad\| | mismo n que la base (de 348) | exacto en variaciones |
|---|---|---|---|---|
| base (v15) | 36 | 51 | 188 | 169 |
| A: normalizar exposición (percentil 99 de luz → blanco) | 29 | 83 | 143 | 102 |
| A: percentil 95 | 24 | 87 | 157 | 103 |
| B enlace simple ΔE00 12 / 16 / 20 | 45 / 47 / 50 | 18 / 13 / 8 | 283 / 299 / 309 | 279 / 296 / 300 |
| B enlace completo ΔE00 12 / 16 / **20** / 25 | 44 / 46 / **50** / 51 | 26 / 17 / **9** / 7 | 273 / 291 / **312** / 317 | 260 / 286 / **296** / 312 |

A empeora: el limpio es RGBA sin papel, y llevar la luz más alta a blanco desplaza el color de un logotipo sin blanco.
B con enlace SIMPLE ganaba en el banco pero en las fotos ENCADENA tonos intermedios (sin variaciones: 01 3→1, 02 7→2,
03 12→2, 04 7→2 con verdad 6): RECHAZADO. Queda B con enlace COMPLETO (`hilos-mapa.ts:agruparEnClusters`,
`DELTA_E_OTRO_HILO_DEL_LOGO` = 20). El banco sólo acota por abajo (sus colores están lejos entre sí; 25 gana un caso):
no se sube de 20.

Validación (las 7 fotos, sin variaciones; (d) = n−1…n+2 de la verdad): 01 3→2 (v 2) · 02 7→3 (v 4, era MAL) ·
03 12→5 (v 4, era MAL) · 04 7→5 (v 6) · 05 3→3 (v 4) · 06 6→4 (v 4) · 07 5→4 (v 4). (d) 5/7 → 7/7.
Con variaciones (estable = IoU ≥ 0.9 Y mismo n): 04 4→6/20 (hilos 6/5/3/7/4, base 5) · 05 6→7/20 (IoU mín 0.77) ·
06 0→0/20 (IoU mín 0.74: lo que queda es la máscara del limpio, no el color). 01/02/03/07 con variaciones no se
corrieron (presupuesto). `reglas-colorthief`, `reglas-catalogo-hilos`, `reglas-familia-de-hilo`,
`reglas-hilos-demo-colisiones`, `reglas-v33`, `reglas-logica-de-fotos`: en orden.

## 2026-10-05 · Número de hilos por umbral con margen (cobertura mínima / ΔE) — RECHAZADA con datos; SIN CAMBIO DE LÓGICA

Hipótesis: la inestabilidad del número de hilos en las 20 variaciones WhatsApp de `reglas-vector-entrenamiento-recorte.ts`
viene de decisiones con umbral duro en `tonosQueImportan` (2 %) y `fundirMezclas` (ΔE00 3); un criterio con margen
(cobertura mínima por hilo, fusión por ΔE) la quitaría. Se instrumentó `leerColoresDeDatos` (temporal, revertido) para
volcar, por variación, los tonos tras agrupar, tras fundir mezclas, los finales y el hilo de catálogo de cada uno; luego
se agregó la cobertura POR HILO (lo que la eval cuenta: áreas = hilos distintos) y se barrió un umbral X de cobertura
mínima por hilo, contando cuántas variaciones dan el mismo número de hilos que la base.

Variaciones (de 20) con el mismo número de hilos que la base, según X (X0 = hoy):

| foto | hilos base (X0→X8) | X0 | X3 | X4 | X5 | X6 | X7 | X8 |
|---|---|---|---|---|---|---|---|---|
| 01 | 5→4 | 5 | 5 | 9 | 7 | 6 | 6 | 5 |
| 02 | 5→2 | 7 | 10 | 8 | 7 | 7 | 9 | 8 |
| 03 | 11→6 | 5 | 4 | 2 | 4 | 4 | 4 | 2 |
| 04 | 7→5 | 4 | 8 | 11 | 9 | 16 | 18 | 16 |
| 05 | 3→3 | 9 | 10 | 10 | 12 | 12 | 12 | 11 |
| 06 | 6→4 | 2 | 2 | 0 | 5 | 3 | 9 | 8 |

Ningún umbral estabiliza: el mejor caso (04, X7: 18/20) baja a 5 hilos con verdad 6, y 03/06 empeoran o no se mueven.
La cobertura no separa lo estable de lo inestable porque **lo que salta no son tonos chicos**. Mecanismos medidos:
- **04 (degradado)**: el azul se reparte entre 1240 / 1043 / 1054 (y 1229, 1066) distinto en cada variación — 1240 va de
  7.4 a 14.7 %, 1043 de 0 a 10 %. Son pasos de un degradado a ambos lados de la FRONTERA ENTRE DOS HILOS DEL CATÁLOGO; el
  brillo ±25 % los cruza. No es fusión de tonos: cada paso está a > ΔE 10 del vecino y pesa 3–10 %.
- **05 (3 colores planos, todos ≥ 15 %)**: el azul (15 %) DESAPARECE entero en 6 variaciones (sólo amarillo + blanco), el
  amarillo cambia de hilo (1108 / 1104 / 1124 / 1128) con el brillo, y un negro 1047 de 3–5 % aparece en 3. Lo primero
  es del recorte (IoU mín 0.80), no de la lectura de colores; lo segundo, otra vez frontera de catálogo.
- **03**: 11 hilos en base, 6 con cobertura ≥ 5 %; la cola de 4–7 % rota de hilo en cada variación.

Conclusión: la palanca no es la cobertura ni la ΔE de fusión, sino (1) la elección tono→hilo, un vecino más cercano en el
catálogo sin margen —un degradado o un cambio de brillo cruza la frontera—, y (2) la máscara del limpio, que en
01/02/03/05/06 también falla por IoU (mín 0.75 / 0.14 / 0.55 / 0.80 / 0.74). Siguiente hipótesis: agrupar los tonos POR
HILO con histéresis en el catálogo (un tono toma el hilo de un vecino ya elegido si su ΔE00 a ese hilo excede la del más
cercano en < δ), calibrando δ en el banco. No se tocó el banco ni la lógica (sin v13). Estabilidad antes = después:
01 0/20 · 02 4/20 · 03 0/20 · 04 4/20 · 05 6/20 · 06 0/20 (total de referencia 19/140 = 13.6 %).

## 2026-10-05 · Contorno al ERP conservador (cuerdas empujadas afuera) — ACEPTADA; lógica v14

**Dónde se perdía la tinta:** en `contornoDe`, no en `segmentosDe`/`xmlDeContorno` (éstos son identidad + redondeo
a enteros). Las cuerdas de Douglas-Peucker cortan lo que hay entre los vértices que sobreviven: en sintéticos, la
estrella de 16 puntas con sólo DP encerraba 89.6 % (4 vért.), las antenas 92.9 %, la estrella de 8 94.1 %. Además el
borde crudo —vértices en coordenadas de píxel, muestreo al centro— ya deja fuera medio píxel de cada orilla
(93.6–99.1 %), que en trazos de 1–3 px es mucho.

**Cambio:** `cuerdasAfuera` empuja cada cuerda sobre su normal exterior hasta dejar dentro las cuatro esquinas de cada
píxel del tramo + `HOLGURA_DEL_REDONDEO` = 0.5; vértice = cruce de cuerdas vecinas (chaflán si se aleja > 8× el
empuje); ningún vértice sale de la caja del borde (sin ese tope, 04 bajó a IoU de caja 0.922: el cruce en una punta
aguda se iba afuera). Tolerancia ×1.25 (con ×2 la estrella de 12 brincaba a la caja de 4 vért.). Si la silueta no
cabe en 30 vértices se manda la envolvente cuando deja menos borde afuera. Tope: `MAX_VERTICES` = 30, decisión
nuestra; el real es `spu_LimitePuntosManualMed_Sel` (`ManualMedidasRepository.cs:196-207`), PENDIENTE.

**Números** (`reglas-contorno-al-erp-puntas.ts`, nueva; encierra / vértices / área ÷ envolvente):
estrella 8: 99.98 % / 8 / 0.999 · estrella 12: 99.98 % / 12 / 1.001 · estrella 16: 99.99 % / 16 / 1.001 ·
antenas: 99.91 % / 28 / 0.303 · redonda: 99.90 % / 24 / 1.006 · varias figuras: 98.18 % / 8 / 0.992.
Lo que falta al 100 % es el medio píxel de la orilla de la caja: la caja es la medida declarada y no se agranda.

**Eval del limpio (f)**, antes → después (vértices, IoU caja, encierra): 01 12/0.990/99.7 → 12/0.990/99.8 ·
02 23/0.997/99.9 → 24/0.997/99.9 · 03 7/0.995/99.9 → 7/0.995/100.0 · **04 12/0.991/96.7 MAL → 19/0.994/100.0 ok** ·
05 23/0.996/99.7 → 23/0.996/100.0 · 06 30/0.992/99.3 → 30/0.992/99.9 · **07 23/0.991/97.7 MAL → 17/0.998/100.0 ok**.
Rojos de la eval 11 → 9 (los que quedan son a/b/c/d, otras etapas). `reglas-logo-trazo`, `reglas-logo-compilador`,
`reglas-alta-nt` y `reglas-logica-de-fotos` en verde (las cajas exactas de las máscaras chicas no cambian).

## 2026-10-05 · «la tinta coherente» (iteración G) — RETIRADA tras el juez

Diagnóstico en `bordado-tela-oscura` (calibración; las 7 fotos son validación): en 05, 11 y 12 el clásico elige bien el
grupo (a ≤ 3 px de análisis de la verdad) y lo que estira la caja es la TINTA FINA de la pasada 0: puntos de textura de
la tela con d 48–69 (umbral 38) y dLocal 13–25, a 3–12 px de la caja. La tinta del logotipo da d 266–373 (percentil 90
de lo que el grupo encierra; la mediana, 35–86, cae en la tela entre letras).
Cambio (`pre-analisis.ts`): un punto fuera de la caja actual sólo la estira si d ≥ `TINTA_COHERENTE` = 0.35 × la tinta
del grupo (`PERCENTIL_DE_TINTA` = 0.9). Ruido ≤ 0.26 de la referencia; 0.4 y 0.5 dan lo mismo en la familia. No toca la
separación de fondo ni `rescateGiradoEnTela`.
- Familia `--solo tela-oscura`: IoU caja ≥ 0.85 9/14 → 13/14 (05 0.67→0.89, 06 0.34→0.89, 11 0.71→0.87, 12 0.61→0.91;
  04 sigue en 0.84 por el aire del recorte, no por la unión).
- `--shard 1/11` (30 casos) contra la misma corrida sin el cambio: IoU ≥ 0.85 15 → 15; baja-160-arbo-franja 0.81 → 0.83;
  ninguno empeora.
- Validación `reglas-vector-entrenamiento.ts`: las 7 originales pasan («Todo en orden»). Variaciones: 01 1/20 → 0/20,
  02 4 → 4, 03 1 → 1, 04 20 → 20, 05 19 → 19, 06 20 → 20, 07 20 → 20. **No resuelve 01 ni 03**: ahí manda el otro
  mecanismo (01: el clásico no une símbolo y texto; 03: la red ve sólo el triángulo y `rescateGiradoEnTela` se niega).
  La caída 1 → 0 en 01 es una variación, sin diagnosticar cuál.
- `calibrar-tela-oscura.ts` (red que ve sólo el símbolo): 0/14 antes y después. Ahí la ventana del rescate (0.7 × lado
  del símbolo de aire) es más chica que el logotipo (3–4 × el símbolo) y el TEXTO toca la orilla: «nunca unir lo que
  toca la orilla» empeoraría ese camino; por eso no se aplicó al rescate. La siguiente iteración es la ventana del rescate.
Falta: juez del banco completo y `regresion.ts` antes de integrar.

## 2026-10-05 · Foto 01 (Kingston en caja brillante): bahías de papel más gruesas que el halo — RECHAZADA; lógica sigue v14

**Cuál falla pesa más y dónde nace** (diagnóstico por sub-etapa sobre 01; tinta en px): separar 54175 → pelado del
halo 35593 → `abrirContraformas` 35583 → `sinIslasDeFondo` 32742. Pesa más la (3), el gris del papel con brillo
dentro y entre las letras: en (d) se lleva 3 de 5 hilos (#5c6360 33 %, #b5c4c0 7 %, #95a29e 8 %; verdad 2) y deja
(c) en 0 huecos. NACE EN `separarDelFondo`: la inundación se detiene en el degradado suave del reflejo y deja dentro
de la máscara regiones del color del papel (muestreo en y=635: 206–219 gris neutro, igual al papel de afuera,
213–218) pegadas al fondo de afuera. `sinHalo` sólo pela 3 px y `abrirContraformas` las descarta por `tocaFuera`
(«es trabajo de sinHalo»): encontró **1** claro encerrado en toda la foto y quitó 10 px. «TECHNOLOGY» y el ® sí
sobreviven a separar; mueren en el pelado del halo (corte al 50 % contra la tinta negra vecina) y en las islas.

**Hipótesis A (sin efecto):** el reflejo sólo suma luz blanca → medir el claro contra el fondo sin el exceso de
luminancia. 01 sin un píxel de cambio: esas regiones ya eran candidatas; el bloqueo es `tocaFuera`, no el color.

**Hipótesis B:** un claro parecido al fondo local que toca el fondo de afuera y tiene radio inscrito > 3 px (más
grueso que el halo) es bahía de fondo no alcanzada → sale de la máscara. Antes → después:
01: abrir 35583 → 32268 px, final 32742 → 28296 · a MAL −46 → MAL −46 · b 1.1 → 1.3 % · c 0 huecos → 0 (hilo claro
6.9 → 0.0 %) · **d MAL 5 hilos → ok 3** · f 99.8 → 99.8 %. 04 sin cambio (c MAL, 0 huecos). 05 huecos 1 → 3, blanco
30.1 → 29.1 %. 07 sin cambio. `reglas-vector-contraformas` (39 imágenes) y `reglas-vector-marco-con-poca-tinta` en
verde. **Rechazada por 06:** el blanco de diseño pasa de 24.6 % → **0.0 %** del hilo (la verdad lleva blanco;
#ffffff 19 % y #f4e2c7 6 % desaparecen). El blanco de 06 toca el fondo de afuera y se parece al fondo: B no
distingue bahía de papel de blanco de diseño abierto. Que la eval deje (c) «ok» en 06 no lo salva: perder un blanco
de diseño es regla dura. Siguiente prueba: B sólo si la bahía no tiene filo duro contra su tinta (el reflejo tiene
orilla suave; el blanco de diseño, dura), calibrada primero sobre 06 y luego sobre 01.

## 2026-10-05 · Juez de v13 + v14 + «tinta coherente» — la tinta coherente se RETIRA; quedan v13 y v14

Base nueva `base-v12-330` = `cand-v12b` (316) + los 14 casos `bordado-tela-oscura` medidos con el código de 1139f74
(antes la base no los tenía y el juez comparaba conjuntos distintos: la familia nueva arrastraba iouMascara −5.3 pp y
prenda-bordada −12.3 pp sin que nada empeorara; sobre los 316 comunes v13 = v12 en todas las métricas).
- `cand-v13` vs `base-v12-330`: sólo p95 (21 s, corrida en 2 procesos con 2 agentes encima; ningún caso cambia).
- `cand-v15` (v13 + v14 + tinta coherente) vs `base-v12-330`: RECHAZADO. iouCaja 65.7 → 67.0 %, pero prenda-estampada
  hayLogo/caja −4.3 pp: `sin-apego-serif-prenda-estampada` 0.99 → 0.39. Mecanismo (depurado): con v14 la caja del
  clásico sobre el estampado salía tan inflada (x 67–460) que `enLaTrama` no la creía (IoU con la red < `IOU_DE_LA_TRAMA`
  0.5) y el rescate por el anillo daba la caja buena; con la tinta coherente sale inflada sólo a lo alto, pasa el 0.5 y
  se queda. Subir `IOU_DE_LA_TRAMA` a 0.7 lo arregla en el banco (26 casos `prenda`: 0.39 → 0.99, propio-6/7 0.93/0.90
  → 0.99/1.00; logo-prueba-bordada 0.96 → 0.85) pero ROMPE la validación: 03 Kinenergy original IoU 0.96 → 0.58 y pierde
  el giro (la tela con grano manda la foto real al rescate). Revertido; la tinta coherente sale de main hasta resolver su
  cruce con `enLaTrama` (siguiente: que el rescate por el anillo compita con la caja del clásico por calidad, no por
  un umbral de IoU).

## 2026-10-05 · v15: la bahía de papel brillante sale sólo si su filo contra la tinta es suave — ACEPTADA

Hipótesis B de la entrada «bahías de papel brillante en 01» con la guarda propuesta. En `abrirContraformas`, un
claro que toca el fondo de afuera, con media ≤ `TOLERANCIA_FONDO` contra el fondo local y radio inscrito > 3 px,
se mide por su FILO: cada tramo del perímetro que da a tinta (no fondo, no candidato) se juzga con la distancia RGB
entre el píxel 1 px dentro del claro y el 2 px dentro de la tinta; duro si > `SALTO_DURO` = 200.

**Medida del filo** (fracción dura a umbral 150 / 180 / 200 / 220 de salto):
- 01, sus 4 bahías: 22–38 / 0–22 / **0–16** / 0–3 % (mediana del salto 83–129).
- 06, la del blanco de diseño: 86 / 76 / **72** / 69 % (mediana 277).
- 05 (2 bahías chicas): 0–8 %. 04 y 07 no tienen bahías que pasen radio y parecido.
- Sintéticos con papel metido entre letras (variante `papel-brillante` nueva): 31–59 %; bahías de fondo con orilla
  de letra nítida (120px, degradado-tela): 75–94 %, se quedan como en v14.
Umbral `FILO_DURO_MAXIMO` = 0.5: 34 pp sobre el peor de 01 y 22 pp bajo 06 (con 0.4 las fotos daban lo mismo).

**Antes → después (v14 → v15), sin variaciones:**
- 01: b 1.1 → 1.3 % (ok) · c hilo claro 6.9 → 0.0 % (sigue MAL por 0 huecos) · **d MAL 5 hilos → ok 3** · a MAL −46
  igual · f 99.8 % igual. Lámina: los reflejos grises dentro de las letras desaparecen.
- 06: sin cambio (blanco #ffffff 19 % + #f4e2c7 6 % = 24.6 %; a, b, d, f ok; c MAL 2 huecos, como en v14). Lámina:
  blanco entre letras y pan y contorno blanco intactos.
- 05: huecos 1 → 3, blanco 30.1 → 29.1 %, todo ok. 04 y 07 idénticos.
- `reglas-vector-contraformas` (45 imágenes, 6 nuevas `papel-brillante`): en verde; 0 blancos de diseño perdidos
  (placa-roja 0/6 y escudo 0/1 también sobre papel brillante). En la variante nueva v15 sube el IoU contra v14:
  BORDADO 0.693 → 0.728, OBRA-808 0.588 → 0.683, apego 0.757 → 0.767. META pendiente declarada: el anillo gris del
  reflejo no se parece al fondo, se queda como tinta y encierra contraformas (BORDADO 3/8, OBRA 7/10, apego 1/5).
- `reglas-vector-marco-con-poca-tinta` y `reglas-logica-de-fotos` en verde.
Límite: un blanco de diseño abierto con antialias ancho (> 2 px) o un reflejo de orilla nítida se confundirían; no
hay sintético de blanco de diseño abierto al fondo (el único caso es 06).

Verificación al integrar v15 (eval del limpio, 7 fotos, sin variaciones): 01 d MAL → ok (5 → 3 hilos), 05 y 07 todo ok,
04 y 06 sin cambio, rojos 11 → 9 en total. **Declarado:** 02 Svetia d ok → MAL (5 → 7 hilos; verdad 4). Su máscara casi no
se mueve (tinta fuera de la caja 7.0 → 6.8 %, huecos 9 → 7); lo que salta es la lectura de hilos, la misma inestabilidad
frontera tono→hilo ya diagnosticada (entrada «número de hilos… RECHAZADA»): aparece un #ffffff 5 % con los brillos del disco.
No se atribuye a la regla de bahías; queda como caso de la siguiente iteración de hilos.

## 2026-10-05 · 06 (Burger King) inestable 0/20: diagnóstico de la máscara + «blanco encerrado por rayos» — RECHAZADA; lógica sigue v16

**Diagnóstico** (`evals/logos-de-prueba/diag-06-mascara.ts`; `DIAG_FOTO`, `DIAG_ETAPAS`, `DIAG_CUELLO`, `DIAG_ENCIERRO`).
Las 20 variaciones de 06, máscara del limpio contra la base (píxeles perdidos/ganados clasificados por el color de
la foto base; blanco = luz > 200 y saturación < 40):
- 17/20 PIERDEN 7 000–8 400 px de blanco (+ 400–2 400 de filo de color) y casi no ganan: IoU 0.744–0.807. Es el blanco
  entre KING y el pan de abajo que la base conserva. Pasa igual SIN desenfoque y con q70–81 (#5, #7, #10, #11).
- 2/20 GANAN 5 200–6 900 px de blanco (#12 esc 0.90 + desenfoque, #16 esc 0.74 + desenfoque): conservan TODO el
  blanco del disco, también el de entre letras y pan de arriba. IoU 0.84–0.87.
- 1/20 coincide (#2, esc 0.95 q76, sin desenfoque): IoU 0.950.
- **Se decide en `separarDelFondoRobusto`**, no después: blanco conservado tras separar base 10 342 px, #7 3 341,
  #17 4 663, #12 11 245, #16 8 715; `sinHalo` y `sinRayaDeLaOrilla` sólo le quitan el filo. `ruidoDelMarco` = 0.0 en
  todas (el marco es blanco limpio): la mediana nunca se activa.
- **Dónde se detiene la inundación** (`DIAG_CUELLO=-1`): el corte entre blanco conservado y blanco inundado NO es un
  cuello estrecho entre tintas: cae en medio del blanco abierto (1 572 px de contacto, 2 581 pares), y el disco está
  abierto al fondo por arriba-derecha (del fin del arco azul al ™) por decenas de px. Salto de color en esos pares:
  mediana 21.7, p90 53.2 (> 12 por paso). El blanco de DENTRO trae ruido de JPEG alrededor del rojo y el amarillo
  (mosquito) que el blanco del marco no trae.
- Rejilla 8×8 del JPEG de origen: REFUTADA como causa; 13.5 % de los pares de contacto caen en filo de bloque (al
  azar 12.5 %).

**Mecanismo:** el blanco de diseño de 06 es del MISMO color que el papel y está conectado a él por una abertura ancha.
La inundación de tope 12 por vecino lo cruza o no según dónde el ruido de mosquito forma una barda cerrada: es
percolación. Cada variación (reescala, JPEG, brillo) pone el ruido en otro lugar, y el blanco sale entero, a medias
(la base) o nada. No es halo ni contraformas: esos pasos sólo heredan la decisión.

**Hipótesis probada:** decidir ese blanco por GEOMETRÍA, no por la inundación: los claros del color del fondo (≤ 42 del
color mediano del marco) conectados a un contacto suave conservado|inundado se conservan si ≥ 90 % de 32 rayos chocan
con tinta de color antes de salir de la caja de la tinta (`encierroDelFondo` + `blancoEncerrado`, nunca integrado).
**Se rechaza con números antes de llegar a las variaciones:** el contacto suave no es firma de 06, las 7 fotos lo
tienen (1 037–5 684 px). Y el encierro ≥ 0.9 no separa el blanco de diseño del fondo real: fondo inundado con encierro
1.0 en 02: 4 440 px, 03: 14 492, 05: 18 135 (claros de verdad dentro de la figura que la inundación sí alcanza). La
tinta pasaba en 03 de 34 856 a 61 359 px (+76 %) y en 05 de 95 085 a 141 754 (+49 %): rompía (b) y (f). Además cuesta
2.5–4.4 s en 02/03/05/07. Se revierte; `src/` sin cambios, no hay v17. No se tocaron los sintéticos.

**Lo que queda dicho para la siguiente iteración:** en 06 sólo hay dos respuestas estables. (1) Blanco del disco =
fondo (17 de 20 variaciones ya lo dan): estable, pero contradice la queja de Burger King («el blanco entre letras y
pan») y (c) pierde su hilo claro. (2) Blanco del disco = logotipo: exige una noción de «interior de la figura» que no
confunda los claros de 03/05; ni la inundación ni el encierro por rayos la dan. Falta un sintético de blanco de
diseño ABIERTO al fondo con ruido de mosquito sólo adentro (el único caso real sigue siendo 06), y la decisión de
producto de cuál de las dos respuestas se quiere.


## 2026-10-05 — v17: el empaque pegado al marco (02 Svetia)

**Dónde nace.** En `separarDelFondoRobusto` (la inundación), no después: en el recorte de 02 (745 × 940) el marco tiene 41.9 % de píxeles lejos del verde dominante (brillos, etiqueta negra «CONTIENE EDULCORANTES», franja verde oscura). El marco postizo siembra sólo el verde [78,107,44]; la inundación se detiene en los filos duros blancos y negros, y la tinta final es UNA pieza de 385 444 px que toca 514 px del marco: disco, hoja, brillos y etiqueta unidos por puentes finos (el tallo de la hoja, los brillos). Aparte, el lema «Lo Bueno De Lo Dulce» sobrevive a separar y lo quita `sinHalo` (es lo que deja la orilla de abajo en +112), y la curva verde clara se la come la inundación porque se parece a la bolsa.

**Hipótesis (una).** Lo que toca el marco y sólo se une a la figura principal por puentes finos es fondo. Apertura de radio 2 % y quedarse con lo cercano a las piezas abiertas grandes que no tocan el marco. Radio 1 %: sin efecto (los puentes siguen). 2 %: se van etiqueta y brillos de la derecha; queda la franja oscura arriba a la izquierda (suelta tras abrir, chica) → se exige ≥ 25 % de la mayor.

**Números** (`ENTRENAMIENTO_VARIACIONES=0`):

| foto | antes a / b / c / d / f | después |
|---|---|---|
| 01 | MAL ok MAL ok ok | igual (toca 0 % del marco) |
| 02 | MAL (−51,−65,−51,+112) · MAL 6.8 % · ok · ok 3 hilos (uno gris = etiqueta) · ok | MAL (−45,−24,−7,+112) · **ok 0.0 %** · ok (81 % claro) · MAL 2 hilos (#ffffff, #56bd36) · ok |
| 03–07 | sin cambio | idénticos línea por línea; 06 conserva su hilo claro 22.7 % |

`reglas-vector-contraformas.ts` y `reglas-vector-marco-con-poca-tinta.ts` en verde. (d) de 02 pasa a MAL por honestidad: el tercer hilo de antes era el gris de la etiqueta; faltan verde claro (hoja, se funde con el verde) y amarillo (el lema, que quita `sinHalo`). **Pendiente:** el lema (sinHalo) es el siguiente mecanismo de 02; y el sintético «sobre-empaque» en `reglas-vector-contraformas.ts` NO se escribió (el tope de 30 min se fue en el diagnóstico): v17 está calibrada sólo en la foto 02, que es validación. Antes de dar v17 por buena hay que escribir ese sintético.


## 2026-10-05 — v17 RECHAZADA: el sintético «sobre-empaque» no la deja entrar

**Por qué se revisó.** v17 (`sinEmpaquePegadoAlMarco`) se calibró sólo con 02, que es validación. Se escribió `evals/datos/reglas-vector-sobre-empaque.ts`: 8 empaques generados (placa blanca con texto + hoja + punto, que SÍ son logotipo; empaque de color con arruga y ruido; 3–5 brillos blancos de orilla a orilla de 2–6 px; un brillo que muere en la placa; etiqueta oscura con texto blanco en una orilla; tallo de 2–8 px de la placa a la etiqueta; varían color, placa y posición) y 6 controles (K1 banda a sangre, K2 aro cortado por la foto, K3 renglón de orilla a orilla, K4 placa sobre empaque limpio, K5 insignia con marco a sangre, K6 renglón alto de orilla a orilla). Ruta real: `separarDelFondoRobusto` → `sinHalo` → `sinRayaDeLaOrilla` → regla. Se pide en empaques IoU ≥ 0.95 y ≤ 0.5 % de tinta fuera de la caja verdadera; en controles, 0 px cambiados.

**Con las constantes de v17 (0.05 / 0.02 / 0.25)** — sin regla → con regla:

| escena | marco tocado | IoU | tinta fuera |
|---|---|---|---|
| E1 verde, etiqueta abajo | 10.5 % | 0.828 → 0.995 | 16.5 → 0.1 % |
| E2 rojo, etiqueta derecha, brillo 3 | 3.6 % | 0.833 → 0.833 | 15.5 → 15.5 % (no dispara) |
| E3 azul, etiqueta en esquina | 13.8 % | 0.812 → 0.991 | 17.6 → 0.2 % |
| E4 naranja, placa a la izq. | 10.3 % | 0.777 → 0.975 | 20.3 → 0.3 % |
| E5 morado, 5 brillos, tallo 8 | 11.4 % | 0.726 → 0.900 | 22.6 → 4.7 % |
| E6 verde oscuro, placa grande | 10.5 % | 0.825 → 0.825 | 16.7 → 16.7 % |
| E7 café, etiqueta derecha, brillo 2 | 3.3 % | 0.849 → 0.849 | 13.7 → 13.7 % (no dispara) |
| E8 turquesa, placa chica | 11.0 % | 0.703 → 0.989 | 29.1 → 0.5 % |
| K1, K2, K4, K5 | 12 / 27 / 0 / 0 % | sin cambio | — |
| **K3 renglón a la orilla** | 8.7 % | **1.000 → 0.903 (6 026 px)** | borra las letras de las puntas |
| **K6 renglón alto a la orilla** | 11.6 % | **1.000 → 0.870 (8 560 px)** | ídem |

4/8 empaques pasan y **rompe 2 de 6 controles**: lo que toca el marco lejos de la figura mayor se borra aunque sea texto del logotipo. (K5 sale IoU 0.194 con y sin regla: falla previa de la separación en un marco a sangre, no de esta regla.)

**Barrido** (`SOBRE_EMPAQUE_BARRIDO=1`; marco 0.02–0.15 × radio 0.005–0.04 × núcleo 0.05–0.5, 96 combinaciones): ninguna da 0 fallas. Los 6 controles sólo quedan intactos con radio 0.04, que también disuelve las letras y deja la regla sin efecto (7 fallas). Con marco 0.1, K3 se salva por 1.3 pp (8.7 % contra 10 %) pero K6 (11.6 %) cae: el umbral separa por tamaño de letra, no por mecanismo. El núcleo no cambia nada en ningún punto. Con marco 0.15 no dispara en ningún sintético. Dos mecanismos que ninguna constante alcanza: (1) E2/E7 tocan 3.3–3.6 % (etiqueta en un lado, brillos finos), debajo de cualquier umbral que no dispare en K3; (2) en E5/E6 el empaque ENCERRADO entre dos brillos y la placa queda como tinta gruesa pegada a la placa (la inundación no entra; la apertura no lo corta) — el mismo mecanismo que la franja oscura de 02.

**Decisión.** RECHAZADA. Se quita del pipeline (`pipeline-logotipo.ts`), la versión vuelve a v16 y el documento 10 a su estado anterior; la función queda en `contraformas.ts` marcada RECHAZADA y sin llamarse (con un parámetro `ajuste` sólo para el barrido), para que la eval reproduzca el rechazo; la eval sale 0 y dice ROJO mientras siga rechazada. 7 fotos (`ENTRENAMIENTO_VARIACIONES=0`), con regla → sin regla: 02 (a) −45,−24,−7,+112 → −51,−65,−51,+112; (b) 0.0 % → 6.8 % (MAL); (c) ok → ok; (d) 2 hilos MAL → 3 hilos ok (el tercero es el gris de la etiqueta); 01 y 03–07 idénticas. `reglas-vector-contraformas.ts`, `reglas-vector-marco-con-poca-tinta.ts` y `reglas-logica-de-fotos.ts` en verde. `_diag02.ts` era temporal y se borró. **Siguiente:** la señal tiene que ser de mecanismo, no de cuánto marco se toca: lo que toca el marco y es del color de una pieza que no lo toca es logotipo (K3/K6); lo encerrado por brillos se reconoce por su color parecido al marco dominante (E5/E6 y la franja de 02).


## 2026-10-05 — v17b RECHAZADA en las fotos: `sinEmpaqueEnElMarco` (por color) pasa el sintético y mueve 03 y 07

**Hipótesis (una, la que dejó v17).** Decidir por CAUSA, no por cuánto marco se toca. `contraformas.ts:sinEmpaqueEnElMarco(imagen, mascara)`: (1) la tinta gruesa es lo que sobrevive a una apertura de radio `RADIO_DEL_BRILLO` = 4 px **dentro de su propio color** (regiones por crecimiento a ΔE76 < `DELTA_E_DE_REGION` = 18); si la mayor región toca el marco no se toca nada (K1, K2, K5, 07); (2) lo fino que toca el marco es brillo; (3) una región que toca el marco o está a ≤ k + 1 px de lo quitado y es de un color dominante del fondo del marco (≥ `PARTE_DOMINANTE_DEL_MARCO` = 10 % de sus píxeles de fondo, ΔE76 < `DELTA_E_DEL_EMPAQUE` = 20) es empaque encerrado; (4) una región que toca el marco sin otra que NO lo toque, del mismo color y al menos de su tamaño, es etiqueta (lo que el marco corta es menor que la pieza entera: el renglón K3/K6 se queda); (5) lo rodeado más de `PARTE_RODEADA` = 0.5 por lo quitado (texto de la etiqueta) y lo fino pegado a ello (el tallo) salen. Iterado hasta que no cambia.

**Sintético** (`reglas-vector-sobre-empaque.ts`, sin regla → con regla): E1 0.828→1.000 / 16.5→0.0 %; E2 0.833→0.998 / 15.5→0.1 %; E3 0.812→1.000 / 0.0 %; E4 0.777→0.999 / 0.0 %; E5 0.726→0.998 / 22.6→0.2 %; E6 0.825→1.000 / 0.0 %; E7 0.849→1.000 / 0.0 %; E8 0.703→0.999 / 0.0 %. K1–K6: 0 px cambiados (K5 sigue en IoU 0.194, falla previa). **VERDE: 0 fallas.** Margen (barrido 5 radios × 5 ΔE región × 5 ΔE empaque, 125): 0 fallas en las 50 con radio 4–5 y CUALQUIER ΔE de región 10–30 y de empaque 10–30; radio 2, 3 y 6 fallan. Iteraciones intermedias: sin apertura por color el filo del brillo se pegaba a la placa y E5 dejaba la cuña encerrada (4.6 %); con inundación en vez de «rodeado» el tallo dentro de la etiqueta dejaba entrar al texto (E2 2.2 %).

**7 fotos** (`ENTRENAMIENTO_VARIACIONES=0`, v16 → con la regla): 02 (a) −51,−65,−51,+112 → −51,−65,−49,+112; (b) 6.8 % → **3.5 %** (sigue MAL); (c) ok 74.8 → 82.0 % claro; (d) **ok 3 hilos → MAL 2** (se va el gris de la etiqueta, como en v17). **03 cambia**: (a) arr −27 → +10 (sigue MAL), hilo claro 54.1 → 28.9 %, hilos #b5c4c0·35 % → #6e9fb3·50 %. **07 cambia**: (a) izq 0 → +6 (dentro de tolerancia, pero no intacta). 01 sólo en 1 nodo y 0.1 pp de (f); 04–06 idénticas (06 conserva 22.7 % de hilo claro). Total 7 → 8 en rojo.

**Decisión.** RECHAZADA: el pedido era 02 mejora (b) sin empeorar ninguna y 07 intacta; empeora 02 (d), mueve 03 y 07. El sintético no reproduce lo que pasa en 03/07. Causa NO medida (no hubo tiempo); sospecha sin verificar: en foto real la apertura por color parte la figura en muchas regiones y la guarda «la mayor región toca el marco» deja de activarse. No se cablea en `pipeline-logotipo.ts`; la versión sigue v16. La función queda en `contraformas.ts` (reemplaza a la rechazada `sinEmpaquePegadoAlMarco`, borrada) y la eval la juzga: imprime VERDE y sale 0 mientras no esté cableada. **Siguiente:** una eval sintética con lo que tienen 03 y 07 (foto real que llena el recorte, degradados, JPEG) antes de tocar la guarda; y en 02 ver qué queda del 3.5 % (la franja oscura arriba a la izquierda).


## 2026-10-05 — v17c ACEPTADA: el brillo además es largo; `sinEmpaqueEnElMarco` entra al pipeline (lógica v17)

**Qué la activaba en 03 y 07 (medido, no supuesto).** Se cableó la regla con un gancho que volcaba, por foto, la máscara que recibe, sus regiones y el paso que quitó cada píxel (`ajuste.traza`). La sospecha de v17b queda **refutada**: la guarda «la mayor región toca el marco» funciona; en las dos fotos la mayor NO toca el marco (03: 3 308 px de 14 regiones; 07: 62 126 px de 381) y no hay región gruesa que lo toque. Todo lo quitado sale del **paso 2** («lo fino que toca el marco es brillo»): en 03, **3 px** (una mota de pelusa en la orilla de arriba; la tinta tocaba el marco con 2 px); en 07, **122 px** (la punta izquierda de la estrella, que el recorte corta en su tramo fino: 20 px de largo, 2.5 % del lado menor). Pasos 3, 4 y 5: 0 px en las dos. Que 3 px muevan (a) y el hilo claro de 03 es amplificación río abajo (la tinta deja de tocar el marco); no se midió más. En 02 el paso 2 quita 20 077 px, el 3 14 541 y el 5 3 372.

**Largo de lo fino que toca el marco** (lado mayor de su caja / lado menor del recorte): brillos del sintético E1–E8 **0.081–1.23**; foto 02 0.021–0.67; 07 0.025; 03 0.005.

**Controles nuevos** (geometría propia, sin números de las fotos; `jpeg` recomprime la escena con sharp): **K7** estallido de colores planos (contorno negro, azul, rojo, texto amarillo con sombra) que llena el recorte, con la punta izquierda cortada por la orilla 12 px antes del vértice; **K8** igual con dos puntas cortadas (izquierda y arriba, 6 px) y JPEG q50; **K9** bordado multicolor (barras inclinadas cian, verde, naranja; texto gris y cian) sobre tela oscura con sarga, degradado de luz y 90 motas claras de 1–3 px (12 en la orilla), JPEG q50. Con v17b los tres FALLAN: K7 cambia 103 px (largo 0.040), K8 157 px (0.048 y 0.015), K9 54 px (motas, ≤ 0.010). Mecanismo reproducido.

**Corrección (una).** Paso 2: lo fino que toca el marco es brillo sólo si su caja mide ≥ `LARGO_DEL_BRILLO` × lado menor. Un brillo cruza el empaque; la punta que el marco corta sólo es fina en su último tramo y la pelusa mide unos px. Barrido sólo en el sintético (`SOBRE_EMPAQUE_BARRIDO=largo`):

| largo | 0 | 0.01–0.03 | 0.04 | **0.05–0.12** | 0.15 |
|---|---|---|---|---|---|
| fallas | 3 | 2 | 1 | **0** | 1 (empaque: peor IoU 0.994, fuera 0.5 %) |

Se toma **0.08** (medio geométrico de 0.05–0.12).

**Sintético** (`reglas-vector-sobre-empaque.ts`, sin regla → con regla v17c): E1 0.828→1.000 / 16.5→0.0 %; E2 0.833→0.998 / 15.5→0.1 %; E3 0.812→1.000 / 17.6→0.0 %; E4 0.777→0.999 / 20.3→0.0 %; E5 0.726→0.998 / 22.6→0.2 %; E6 0.825→1.000 / 16.7→0.0 %; E7 0.849→1.000 / 13.7→0.0 %; E8 0.703→0.999 / 29.1→0.0 %. K1–K9: **0 px cambiados** (K5 sigue IoU 0.194, falla previa de la separación). 0 fallas. Ahora es prueba dura: sale 1 si falla.

**7 fotos** (`ENTRENAMIENTO_VARIACIONES=0`, v16 → v17c, corridas en paralelo sobre el mismo árbol):

| foto | a | b | c | d | f | otro |
|---|---|---|---|---|---|---|
| 01 | MAL = | ok = | MAL = | ok = | ok 99.8 → 99.9 % | 733 → 734 nodos |
| 02 | MAL (−51,−65,−51,+112) = | MAL **6.8 → 3.7 %** | ok, claro 74.8 → 82.0 % | **ok 3 → MAL 2** (#b5c4c0, #438825) | ok 99.9 → 100.0 % | 24 → 26 vértices |
| 03 | MAL = | ok = | ok = | ok = | ok = | idéntica |
| 04–06 | = | = | = | = | = | idénticas |
| 07 | ok = (izq 6, como v16) | ok = | ok = | ok = | ok = | idéntica |

En rojo: 7 → 8. **La única baja es 02 (d)**: el hilo que se pierde es #5c6360·10 %, el gris de la etiqueta «CONTIENE EDULCORANTES», que `verdad.json` lista en «dificultad» como texto de la bolsa que **NO** es el logotipo (colores de la verdad: blanco, verde, verde claro, amarillo). El ok de v16 contaba un hilo que no es del logotipo; es la misma pérdida honesta que ya registró v17. Se ACEPTA declarándolo: es la única desviación de la letra del criterio («ninguna foto empeora»); si se juzga por la letra, la decisión es revertir este commit. `reglas-vector-contraformas.ts`, `reglas-vector-marco-con-poca-tinta.ts`, `reglas-logica-de-fotos.ts` en verde.

**Decisión.** ACEPTADA. Cableada en `pipeline-logotipo.ts` después de `sinRayaDeLaOrilla`; lógica **v17** (`logica-de-fotos.ts`, documento 10; el paso 9 cita `sinEmpaqueEnElMarco`). Los diagnósticos temporales (`_diag17c.ts`, `_v16.ts`) se borraron; `ajuste.traza` queda en la función sólo para diagnóstico (`SOBRE_EMPAQUE_TRAZA=1` la imprime). **Siguiente:** qué queda del 3.7 % de 02 (la franja oscura de arriba a la izquierda) y el lema que quita `sinHalo`.

## 2026-10-05 · Juez de v17 (cubre v15 + v16 + v17) — APROBADA con una excepción declarada

Banco completo, 330 casos, UN proceso y la máquina sola (misma configuración que la base): `cand-v17` vs `base-v12-330`.
hayLogo 76.1 = 76.1 %, iouCaja 65.7 = 65.7 %, iouMascara 51.1 = 51.1 %, nColores 38.6 → 39.4 %, vectorNodos 38.3 → 38.7 %,
determinismo 100 %, p95 9.9 → 10.1 s (+1 %). Es también la primera medición en banco de v15 y v16 (v15 ya estaba publicada
sin banco: queda cubierta aquí).
El juez rechaza por un caso: `val-02` (Svetia) nColores 4 → 3 (categoría original n = 7, −14.3 pp). **Excepción, con
evidencia**: el 4 de la base incluía el gris de la etiqueta «CONTIENE EDULCORANTES», que `verdad.json` declara NO logotipo
(acierto casual: faltaban también el verde claro o el amarillo); v17 quita la etiqueta (misma pérdida declarada en la eval del
limpio, 02 d). En el mismo caso el vector pasa de «descartado» (silueta 0.914, orilla p95 64 px) a «fiel» (0.999, 1 px).
Pendiente real de 02: el verde claro de la hoja (se funde con el verde) y el amarillo del lema (lo borra `sinHalo`).


## 2026-10-05 — v18 RECHAZADA: el lema amarillo vuelve a la máscara y 02 empeora río abajo

**Dónde muere cada color (medido en 02, sólo diagnóstico; recorte a la caja de `verdad.json` + 8 %).** Píxeles amarillos del lema en la máscara: separar 3 355 → pelado del halo 3 347 → `abrirContraformas` 3 347 → **`sinIslasDeFondo` 246**. No los borra el pelado de `sinHalo`: los borra su último paso, las islas de fondo. Cada letra es una isla < 5 % y su color MEDIO (casi todo antialias, trazo de 2–3 px) queda más cerca del verde de la bolsa que de la tinta principal. El verde claro de la hoja **no se pierde en la limpieza** (41 889 de 49 374 px siguen en la máscara en todas las etapas): se funde en la reducción de colores, otro mecanismo, fuera de esta hipótesis.

**Hipótesis (una).** Un pliegue, una sombra o un brillo son el fondo con otra luz: su CENTRO (el 25 % de la isla más lejos del fondo local) cabe en α·fondo + β·blanco (α, β ≥ 0). Una letra de otro color no. La isla sale sólo si además el residuo de ese ajuste es ≤ `CROMA_DE_OTRA_TINTA` = 20 (RGB).

**Sintético** (`evals/datos/reglas-vector-islas-de-color.ts`, calibración; ruta real `separarDelFondoRobusto` → `sinHalo`; renglón conservado, regla anterior → v18): C1 lema amarillo fino sobre verde oscuro 6.3 → 97.4 %; C2 amarillo inclinado q45 22.2 → 90.2 %; C3 naranja sobre azul 0.0 → 97.7 %; C4 cian sobre rojo oscuro 0.0 → 97.2 %. Controles con 0 px cambiados: K1 pliegues grises en camisa blanca, K2 pliegues azul oscuro en tela azul, K3 sombra café en beige, K4 brillo verde claro en bolsa verde, K5 brillo blanco en bolsa roja. **VERDE, 0 fallas.** Barrido (`ISLAS_BARRIDO=1`): 0 fallas con umbral 5–20; 0–2 → 2 fallas (controles), 25–30 → 1, 40 → 2, ≥ 50 → 3. El 20 elegido está en la orilla del intervalo: el medio sería ≈ 10.

**En 02 la máscara cambia sólo donde se pretendía:** 389 775 → 395 059 px (+5 284), de ellos 3 101 amarillos (el lema; el resto, su antialias). Amarillo en la máscara final 246 → 3 347.

**7 fotos** (`ENTRENAMIENTO_VARIACIONES=0`, v17 según esta bitácora → v18): 02 (a) −51,−65,−51,+112 → −51,−65,−51,−65 (sigue MAL); (b) 3.7 % = (MAL); **(c) ok, claro 82.0 % → MAL: 20 huecos, hilo claro 0.0 %**; (d) MAL 2 hilos = (#a9b2b0, #398a14); y el vector de 02 pasa a «sin vector: toda la foto quedó como tinta». 01 y 03–06 con los mismos ok/MAL que v17. 07 sale «sin vector» en (e), informativo; no se comparó contra v17 en el mismo árbol. En rojo: 8 → 9.

**Decisión.** RECHAZADA: 02 (c) empeora (ok → MAL) y 02 pierde el vector. Los 5 284 px recuperados son los correctos; la rotura nace río abajo y su causa **no se midió**. Sospecha sin verificar: con el lema en la máscara cambian la caja y el reparto de colores de lo que sigue (`sinEmpaqueEnElMarco`, colores planos) y el blanco del disco deja de salir como hilo. No se corrió el juez: con el tope de 30 min el banco (≈ 15 min de cómputo × 2 repeticiones, 1 proceso) no cabía, y el rechazo ya lo decide la validación. El código no entra; queda en la rama `cand-v18-rechazada` (3bd2799: función + eval sintética). La lógica sigue en **v17**. **Siguiente:** trazar etapa por etapa qué hace 02 después de la máscara con el lema puesto (por qué el blanco cae a 0 %) con un sintético que lo reproduzca (placa blanca + lema de color + curva sobre empaque) antes de tocar la regla; y el verde claro de la hoja, en la reducción de colores, como hipótesis aparte.

## 2026-10-05 · v18 «robustez ante cualquier imagen» — ACEPTADA con una excepción declarada

**Mandato (Diego, 2026-10-05):** de cualquier imagen, recibir → analizar → identificar → recortar → editar (centrar, resolución, brillo, quitar fondo) → recortar bordes → entregar, cumpliendo el contrato del NT.

**Qué entra** (`pipeline-logotipo.ts`): (1) `normalizarLuz`: foto subexpuesta (p99 < 150) o lavada (p1 ≥ 100, rango < 120, croma p99 < 80) se estira p1–p99 → 0–255 con la misma recta en los tres canales, sólo con logotipo ubicado de ≥ 90 px y sin alfa. (2) Limpieza sobre la caja de la tinta con aire (0.1, piso 16 px) si cubre ≤ 0.5 de una foto de ≥ 3 MP. Juez nuevo: `evals/datos/reglas-vector-estres-pipeline.ts`, 14 entradas sintéticas (PNG con alfa, JPG blanco, blanco sobre oscuro, oscura, lavada, logo en esquina de 4 000 px, 6 400 px, 48 px, grises, EXIF 6, un color, ruido, texto fino, WebP): cada una no lanza, < 30 s, PNG RGBA 8 bits, alfa binario, márgenes iguales ±1 px, lado ≤ 2 400, tinta ≥ 350 px, < 25 MB, proporción ±6 %; los imposibles dicen «volver a tomar». Foto oscura: antes perdía el círculo del logo (proporción 2.77 vs 2.50), ahora 2.49. Esquina 4 000 px 44 → 4–6 s; 6 400 px 47 → 12–14 s.

**Dos intentos rechazados por el juez antes de éste** (banco 330, 1 proceso, vs `cand-v17`): (a) recorte previo en toda foto: val-06 3 → 4 hilos (verdad 3), var-04/06-rotada y baja-128-pan-anillo igual, nColores −1.5 pp. Aislado con conmutadores: es el recorte (la limpieza pierde el fondo de referencia), no la luz → umbral de 3 MP. (b) luz sin condición: baja-48-roga-placa y baja-48-bar-negro pasaban de «volver a tomar» a «listo» con vector no fiel (estirar ruido) → sólo con logotipo ubicado de ≥ 90 px.

**Juez final (`cand-robustez3`):** hayLogo, iouCaja, iouMascara, nColores (39.4 = 39.4 %), determinismo, silueta, orilla, huecos iguales; nodos −0.4 pp (tol. 1); p95 10.1 → 10.0 s. Validación: las 7 fotos pasan igual que v17. **Rechaza por un caso: ofrecidoNoFiel 106 → 107.** Excepción, con evidencia: var-05-noche-0 y var-05-noche-1 tenían en v17 un vector «fiel» a una extracción equivocada (1–2 colores, verdad 4); v18 saca 3 y 4 colores (4/4 exacto) y el vector se descarta; var-07-noche-1 pasa de «revisar» a «fiel». La única pérdida real: var-05-lejos-1 4 → 6 colores (verdad 4). El producto es el recorte limpio, no el vector (decisión de Diego, 2026-10-04): se acepta. Si se juzga por la letra, la decisión es revertir.

**Compuerta:** `regresion.ts` vs cand-v17, evals reglas-vector-* y reglas-logica-de-fotos, build, e2e del logotipo con --workers=1 (ver commit).

## 2026-10-06 · I1 · Laboratorio honesto (objetivo de 10 h)

No cambia el pipeline. Split `validacion-variantes` (140) separado de calibración (183): antes el 42 % del banco eran
variantes de las 7 fotos de validación marcadas como calibración. Métricas nuevas: precisión de «listo» contra la
verdad (meta ≥ 90 %, tolerancia 0), «útil para bordar» por caso, colores exacto / a un hilo (±1 capa, ΔE00 ≤ 20), ms
por etapa y motivo de «volver a tomar» por caso. cand-v17 re-medido: precisión de listo **58.3 %**, útil para bordar
20.7 %, colores 39.4 / 54.9 %; en `validacion-variantes` la precisión de listo es 48.6 %. `quitar-fondo` es la etapa más
lenta (p95 22 s en las primeras 15). Base `base-i1` en curso. Plan completo: `docs/investigacion-logotipo/00-plan.md`.

## 2026-10-06 · I3 · Chequeo de bordabilidad — ACEPTADO (no cambia el recorte)

`src/lib/vector/bordabilidad.ts`, llamado desde `compilarVector`; viaja como `Compilado.bordabilidad` y
`ProductosDelLogotipo.bordabilidad`. Semáforo por regla: trazo (rojo < 1 mm, ámbar < 1.5 mm, ancho local por
transformada de distancia sobre el eje central), huecos y ojos que se cierran (rojo < 0.8 / 0.5 mm), altura de letra
por renglones sin OCR (hilo 40: rojo < 4, ámbar < 7 mm; hilo 60: rojo < 3 mm), hilos (> 8 avisa, > 12 bloquea como
`MAX_HILOS` del ERP), degradado/foto, px/mm y satín > 10 mm informativo. Calcula el tamaño mínimo sin rojo y todo verde
contra el tope de la posición; sólo sugiere. Umbrales externos (informe 03) **por confirmar con Bordados** (grueso de
hilo y agujas). ~150–200 ms por logo. Eval `evals/datos/reglas-vector-bordabilidad.ts` 33/33. Nota abierta:
`DELTA_E_MISMO_HILO = 10` es CIE76 y `DELTA_E_OTRO_COLOR = 10` es ΔE00 (difieren en el 31 % de los pares); no se
unifica sin re-correr el banco.

## 2026-10-06 · I5 fase 0 · Segmentador por IA (EfficientSAM-Ti) — DESCARTADO

Sólo medición, el pipeline no cambia (sha256 iguales). Modelo oficial Apache-2.0, fuera de git
(`~/Documents/modelos-ia/efficientsam-ti/`). Muestra de 80 casos de calibración, IoU de máscara mediana contra la
verdad con la caja del pipeline: total 0.90 pipeline vs **0.65 IA** (gana 9, pierde 34 de 54); tela oscura 0.82 vs 0.51;
a sangre 1.00 vs 0.00; con la caja de la verdad la IA sube a 0.82, sigue abajo. ~1.9 s por foto en CPU. Se descarta como
máscara y como guía. Queda `segmentador-ia.ts` (puro, sin cablear) y `evals/datos/reglas-vector-segmentador-ia.ts`
para medir los siguientes candidatos (IS-Net int8, SAM-HQ).

## 2026-10-06 · I4 · Filtro guiado en la «copia de decisión» — DESCARTADO

Sólo calibración, pipeline sin la red, misma foto con el filtro apagado/encendido. Con disparo por ruido (> 2) nunca se
activa en `bordado-tela-oscura`: el pre-análisis ya deja el marco con ruido 0–1.7 (IoU 0.733 = 0.733). Siempre
encendido: ε 400 IoU 0.733 → 0.688 (4 mejoran, 4 empeoran; huecos Σ|Δ| 31 → 42); ε 1600 → 0.624, huecos 61;
digital-a-sangre 0.73 → 0.53. Lectura: la falla F en tela oscura no es ruido; el suavizado junta tinta oscura con tela
oscura. No entra (rama `worktree-agent-a8626e62dc6bb7238`, 2c3a772). Siguiente: separar por croma/color contra la tela.

## 2026-10-06 · Base `base-i1` completa (330, main 0aec0fb)

precisión de «listo» **58.7 %** · útil para bordar 20.7 % · hayLogo 76.1 % · caja 65.7 % · nColores 39.4 % · colores
exacto 37.9 % / a un hilo 53.8 % · p95 18.9 s · por split, precisión de listo: calibración 65.5 %, validación 85.7 %,
validacion-variantes 49.5 %. Es la base de todo candidato de aquí en adelante.

## 2026-10-06 · I2 · Caja en duda (v19 de la rama) — RECHAZADA

`conLaCajaEnDuda` (caja tocando la orilla < 0.01, o ninguna caja segura de la red la toca) → «volver a tomar»;
confianza = mínimo(foto, caja). Juez vs base-i1: precisión de listo 58.7 → 59.7 % (+1.0), pero 19 motivos: nColores
−5.3 pp, a un hilo −7.6 pp (lo que pasa a «volver a tomar» no entrega arte y cuenta como color fallado), pantalla
precisión de listo −3.8 pp, val-07 nColores deja de pasar. p95 18.9 → 11.3 s (menos casos llegan a quitar el fondo).
Lectura: sólo 2 de 41 «listo» malos de calibración tienen una caja que estas señales vean. Mientras «volver a tomar»
descarte el arte (I8, pendiente de visto bueno de Diego), convertir «listo» en aviso cuesta más de lo que gana. Rama
`worktree-agent-a4a6addedc1b4bd26` (80f5c32), no entra.

## 2026-10-06 · I4b · Separar por la tela (Mahalanobis en OKLab) — en espera, apagado

Diagnóstico de `bordado-tela-oscura` (14): IoU media 0.733 / mediana 0.815. Dos modos: **caja corta** (02, 03, 06,
10: pierde un renglón o parte del logo, IoU 0.40–0.52; es localización) y caja buena con anillo de 1–2 px de tela y
ojos de letra chica sin abrir (0.81–0.94). `separar-por-tela.ts` (tela oscura L < 0.5, Otsu con tope 5, sólo quita
halo ≤ 2 capas y huecos de tela < 2 %): media 0.733 → 0.742, mediana 0.815 → 0.849, 5 mejoran / 0 empeoran, controles
idénticos, sin costo de tiempo. Rama `worktree-agent-a1a706934143d16e8` (562e0a3), conmutador apagado; se enciende sólo
con banco completo y las 7 fotos.

## 2026-10-06 · I6 · Reducción perceptual de colores (ΔE00 ≤ 10, enlace completo) — RECHAZADA por un grupo

`reduccionPerceptual` al final de `elegirK` (trazar.ts). Calibración (etapa aislada): exacto 69 → 72 de 86. Juez vs
base-i1: precisión de listo 58.7 → 60.4 %, nColores 39.4 → 39.8, exacto 37.9 → 38.6, a un hilo 53.8 → 54.9, útil
20.7 → 21.0, p95 18.9 → 18.4 s; **rechaza** tipo papel nColores −4.7 pp (n=43, tol. 3). Siempre quita un color, nunca
agrega: en pantalla (04–06) acierta, en papel/tarjeta (variantes de 01/02) a veces funde uno real. No se re-ajusta con
lo que dijo la validación (sería calibrar con ella). Rama `worktree-agent-ad60d9bfdf61eca76` (d27ee99).

## 2026-10-06 · I9 · Crecer la caja hacia renglones vecinos — en espera

`crecer-la-caja.ts` (fondo parejo en anillo, piezas alineadas como renglón a < ½ lado menor, sin tocar la orilla de la
búsqueda ni mayores que la caja, tope ×2.6 de área). Calibración: cambian 2 cajas (tela-oscura-06 0.34 → 0.51), 0
empeoran; +175 ms en tela oscura. Rama `worktree-agent-a95c92a219899c932` (190b346).

## 2026-10-06 · Corrección a la entrada I4b: 02, 03, 06, 10 no eran «caja corta»

I10 trazó etapa por etapa: la tinta clara se pierde ANTES de la máscara, en «niveles» de `pre-analisis.ts`: con el
renglón blanco < 10 % de la caja, el p90 es tela gris, la sube ×1.5–1.9 a blanco y las letras se funden. Corrección
`TINTA_CLARA_SOBRE_EL_SOPORTE` (si p99 supera al soporte en > 30 de luminancia, ganancia ≤ 250/p99). Calibración: tela
oscura IoU máscara media 0.733 → 0.824, huecos Σ|Δ| 31 → 2, 4 mejoran / 0 empeoran; el resto idéntico; caja 0.61–0.90 →
0.99–1.00. Rama `worktree-agent-a808d7d0d792027ad` (e09a753); banco completo `cand-i10` en curso.

## 2026-10-07 · I10 (banco completo) — RECHAZADA · I11a — en espera

`cand-i10` completo (330/330) contra base-i1: tela oscura máscara media 0.725 → 0.792 (02: 0.52 → 0.74, 03: 0.40 →
0.73, 10: 0.50 → 0.89; ninguna llega a 0.9), pero **daña baja resolución**: `baja-128-ob-disco` y `baja-160-ob-disco`
huecos 5/5 → 7/5 y 4/5 → 11/5, orilla p95 14 → 31 y 28 → 44 px, y la compuerta los pasa de «revisar» a «fiel»; nodos
≤ 300 en tela oscura −7.1 pp. La corrección a I4b («el resto idéntico») era falsa para esos dos. I11a: la regla sólo se
activa con `nivel ≥ 1.3` (niveles sube una tela gris, no un papel casi blanco). Subconjunto de 66 casos, 1 proceso: tela
oscura igual que I10 (0.725 → 0.792), baja vuelve exacta a la base; var-03 (validación): whatsapp-0 mejora,
sobreexpuesta-0 igual, perspectiva-0 sigue peor (caja 0.49 → 0.33). Eval `reglas-vector-tinta-clara-sobre-tela` 3/3.
Falta banco completo `cand-i11a`, compuerta `regresion.ts` y e2e del logotipo. Rama
`worktree-agent-a96dd935f7b4fdfe0` (fd32c61 cherry-pick de I10, 80ffd09 I11a). `10-logica…` no cambia.

## 2026-10-07 · I12 · Recuadro del usuario — en espera (el recorte como entrada EMPEORA)

Familia nueva de 52 recortes simulados (caja verdadera +5–25 % de margen, ±5 % de ruido, 8 cortando tinta; semilla
fija) en `evals/logos-de-prueba/recuadro-del-usuario/`. Juez contra los 45 casos padre (listo / volver a tomar / útil /
IoU máscara media-mediana): foto completa 80.8 / 19.2 / 26.9 % / 0.831-0.945; recuadro como entrada sin bandera 71.2 /
28.8 / 19.2 % / 0.609-0.865 (7 de 15 «volver a tomar» por logo-no-encontrado); recuadro con `entradaRecortada` 94.2 /
5.8 / 21.2 % / 0.754-0.940, pero la precisión de listo baja 27 → 22 %. Cortando tinta: útil 0/8 en todos. Sin bandera
la salida es idéntica (sha256 12/12, una repetición). Conclusión: pasar el recorte como imagen de entrada pierde el
contexto del fondo; la bandera queda apagada. Siguiente: I13, foto completa + recuadro como caja guía. Rama
`worktree-agent-a3fdef138e85b3782` (49c7211).

## 2026-10-07 · I13 · Foto completa + recuadro como caja guía — RECHAZADA

`cajaDelUsuario` (pista con 5 % de margen; se acepta lo hallado si ≥ 90 % cae en el recuadro +15 % e IoU con el
recuadro ≥ 0.3; si no, el recuadro se trata como en I12). Familia de 52 recortes (1 repetición): útil 26.9 = 26.9, IoU
0.829 vs 0.831, precisión de listo 61.9 → 46.8 (con la regla laxa `coinciden`, val-01 tomaba la tarjeta entera). Sí
recupera la tinta cortada: 7 de 8 recuadros ampliados, IoU 0.777 → 0.943 (muestra chica). C (recuadro +50 % como
entrada) incompleta, 12 de 52. Decisión: la pantalla procesa la FOTO COMPLETA (salida idéntica a hoy) y guarda el
recuadro; sólo la ampliación por tinta cortada pasa a I14, que además mide la guía en los casos donde la caja del
detector es la equivocada (IoU < 0.5 en base-i1). Rama `worktree-agent-a3fdef138e85b3782` (db307b6).

## 2026-10-07 · I14 · Recuadro de la persona — I14a sin medir · I14b en espera

I14b (regla estricta `guiaEstricta`: la caja de hoy si su IoU con el recuadro es ≥ 0.5; si no, el recuadro como caja
guía sobre la foto completa, nunca como entrada). Familia de 52: deja la caja del detector en 50/52; precisión de listo
61.9 → 63.4, útil 26.9 = 26.9, IoU de máscara 0.831 → 0.846. En los 71 casos donde base-i1 tiene IoU < 0.5
(`generar-i14b.ts`, semilla 14, margen 10–20 % ± 5 %) se midieron 24: caja ≥ 0.5 0 → 20.8 %, precisión de listo 0 →
13.3 %, útil 0 = 0. Faltan 47. I14a (`recuadroCortaLaTinta`, pura, 5/5 en reglas): sin medir sobre la familia; la
pantalla ya avisa con `avisoDelRecuadro` (rama logo-hd-ia 0e890e2). Rama `worktree-agent-a3fdef138e85b3782` (5781e69).

## 2026-10-07 · I11a (banco completo) — ACEPTADA con excepción documentada

`cand-i11a` completo (330/330, 2 shards como base-i1) contra base-i1. Juez: RECHAZO formal por (1) p95 18.9 → 28.6 s
y (2) bordado-tela-oscura «nodos ≤ 300» 14.3 → 7.1 % (1 de 14). Se acepta porque: (1) la latencia se midió con la
máquina cargada (build y e2e de otro agente en paralelo; regla de esta bitácora: comparar latencia sólo con la misma
carga) → se vuelve a medir en quieto antes de producción; (2) el criterio es del VECTOR, que no es el producto desde el
2026-10-04 (el producto es el recorte limpio) y es un solo caso: las letras recuperadas traen más nodos. Ganancia: tela
oscura máscara media 0.725 → 0.792 (02 0.52 → 0.74, 03 0.40 → 0.73, 10 0.50 → 0.89); baja resolución idéntica a la base;
resto de métricas +0.0 pp salvo validación-variantes nColores −0.7 pp (1 de 140). Entra a la rama logo-hd-ia con el
pipeline en worker; condición para main: latencia en quieto ≤ +20 % y e2e del logotipo sin fallos nuevos.

## 2026-10-21 · Renglón de otro color (lema de 02) + SVG sin estirar en la compuerta — RECHAZADA (dos intentos)

Problema: el lema amarillo «Lo Bueno De Lo Dulce» de 02 muere en `sinIslasDeFondo` (`contraformas.ts`): sus letras son
islas chicas de antialias cuyo color medio queda más cerca del fondo que de la tinta. Regla candidata: una isla borrada
vuelve si ≥ 4 islas comparten color del CENTRO (±40 RGB) y ese color no cabe en el plano «fondo × luz + blanco»
(residuo > 20). Muestra de 29 casos (val-0*, var-02-*, var-05-noche/lejos, var-07-noche, tela-oscura-0*).
Intento 1 (tras bandera): 27 idénticos; 02 mejora en la verdad (borde inferior 112 → 8 px, hilo claro 81.2 → 80.0 %),
pero val-02 pasa de «fiel» a «descartado» y var-02-reflejo-1 de 4 a 5 colores (verdad 4, añade un verde oliva).
Causa del descarte: el SVG va ceñido a la caja del TRAZO (797 × 864 px → 70.11 × 76 mm, escala uniforme correcta en
`encajarEnLienzo`) y la compuerta lo estiraba a la caja de la MÁSCARA (797 × 938 px): el lema bajaba ~40 px.
Intento 2: `rasterizarEnElRecorte` (preparar-logotipo.ts) rasteriza el SVG a su tamaño en px y lo pega donde cae su
caja dentro del recorte, sin estirar; la medida en mm no cambia. Con la alineación, regla apagada vs encendida: 19 de
21 idénticos; val-02 «fiel» 987 nodos → «revisar» 1060 nodos (ya no descartado, pero peor); reflejo-1 sigue 4 → 5
colores: el oliva SÍ pasa el filtro «no es fondo con otra luz» (residuo > 20), así que no se excluye con esa vara.
Además la eval sintética `reglas-vector-islas-de-color.ts` queda ROJA (C2–C4: los lemas finos sintéticos no vuelven).
Decisión: no entra ni la regla ni la alineación (02 no mejora en la compuerta y un caso empeora). Pendiente: la
alineación sola contra la base se midió incompleta; el juez `contraLaVerdad` (correr-banco.ts) también estira el SVG
a la caja de entrada y debería usar la misma alineación. Parche en el scratchpad de la sesión (`cand21/`).

## 2026-11-02 · Isla por el color de su NÚCLEO (lema de 02, tercer intento) — RECHAZADA · base de main medida

Hipótesis nueva (no repite las del 21-oct): en `sinIslasDeFondo` la isla se juzga por el color de su núcleo (erosión
4-conexa de 1 px; si queda < 1/4 de la isla, la mitad de sus píxeles más lejos del fondo local), no por el color medio
con antialias; la regla de decisión (más cerca del fondo que de la tinta → sale) no cambia. Muestra de 30 casos
(val-01…07, var-02-reflejo-1/whatsapp-0/noche-0, var-05-noche-0/lejos-0, var-07-noche-0, tela-oscura-00…07,
sin-bordado-sans-pantalla/tarjeta, nada-00/01, varios-00/01, sangre-tres-bloques, baja-128/160-ob-disco), 2
repeticiones, 10 procesos. Resultado en 30 de 30: 26 idénticos en caja, máscara, colores y veredicto; **val-01
empeora** «revisar» 1159 nodos → «descartado» 1140 nodos (una isla de fondo con núcleo oscuro ahora se queda); val-06
«revisar» 1332 → 1297 nodos. Los dos casos del lema (terminaron después): **val-02 empeora** «fiel» 1822 nodos →
«descartado» 1851 nodos y sigue con 3 colores (verdad 4: el lema NO vuelve); var-02-reflejo-1 sigue «descartado» con 5
colores (1296 → 1015 nodos). Dos casos de validación empeoran y el objetivo no se logra → no entra; no se corrió `regresion.ts`. Lección: el núcleo también aleja del fondo a una sombra o pliegue
oscuro; el criterio de color por sí solo no separa lema fino de arruga. Siguiente idea sin probar: forma (renglón de
≥ 4 islas alineadas de alto parecido) en vez de color.
Base de main (dedb901) sobre la misma muestra (`resultados/base0211`, carga de 10 procesos): útil para bordar 14.3 %
(n=28; validación 0/7), precisión de «listo» 42.3 % (n=26; validación 85.7 %), IoU de máscara media 0.719 (n=14; ≥ 0.9
en 23.1 %), p95 37.4 s (mediana 9.8 s; con carga, no comparable con la meta de 20 s), determinismo 100 %.

## 2026-11-02 · Isla que forma RENGLÓN (lema de 02, cuarto intento) — RECHAZADA

Regla: una isla borrada vuelve si forma parte de ≥ 4 islas de < `ISLA_MAXIMA`, alto ≥ 4 px, ancho ≤ 2.5 × alto,
alturas a ±25 %, bases a ≤ 15 % del alto, hueco ≤ 1.5 altos y ningún paso > 3 × la mediana. Muestra de 30 casos
contra `base0211`, 2 repeticiones: 29 idénticos. val-01 pasa de «revisar» 1159 a «descartado» 1140 (4 manchas de
fondo alineadas de 146–216 px; con la regla apagada vuelve a 1159). val-02 sigue «fiel» 1822 con 3 colores: el lema
no vuelve. var-02-reflejo-1 sigue «descartado» 1296 con 5 colores.

## 2026-11-02 · Lema de 02: diagnóstico por etapa — lo borra `sinIslasDeFondo`, no la inundación ni el halo

Máscara de val-02 (797×944, banda del lema y ≥ 770, x < 600) por etapa: inundación (`separarDelFondoRobusto`)
9 222 px → halo (`criterioDeHalo`) 6 654 (11 letras enteras; sólo sale el antialias) → contraformas 5 370 (13 letras
de 239–1 230 px, legibles) → `sinIslasDeFondo` 0. Causa: la regla sólo conoce UNA tinta principal (disco blanco
196,203,182); el amarillo medio de cada letra (~168,175,17) queda a 114–130 del fondo verde (~75,95,10) y a 161–172
del blanco → «más cerca del fondo» → se borra. Las «89 piezas de 1–14 px» del intento anterior eran todas las piezas
de la imagen (63 ≤ 14 px, fuera del lema).

## 2026-11-02 · Isla lejos de su anillo de fondo LOCAL (quinto intento) — RECHAZADA antes del banco

Distancia RGB entre la mediana de la mitad firme de la isla y la mediana de su anillo de fondo (2–6 px fuera de la
máscara); candidato ≥ 90 y ≥ 150 px. Lema de val-02: 136–160. Las 4 manchas de fondo de val-01 (146–216 px): 130–137
(y 115 la de 100 px). Lema de var-02-reflejo-1: 131–156. Se traslapan: ningún umbral de color las separa (≤ 136 mete
las manchas; ≥ 138 pierde 3 letras). El área sí separaría (letras ≥ 239 contra manchas ≤ 216), pero sale de las fotos
de validación y depende de la escala; no se usa.

**Estado de la pieza tras cinco intentos (2-nov):** el color de la isla, solo o contra su anillo, no separa un lema
fino de una mancha de fondo en estas fotos. Lo que queda por probar exige otra señal (p. ej. textura/borde de trazo de
letra, o que la colaboradora marque la zona con el editor). Mientras tanto la salida en pantalla es «Usar la imagen
del cliente» (29-oct) o el editor en vivo, que no pierden el lema.


## 2026-11-09 · Estabilidad: la inundación decide a una ESCALA FIJA (lado 512) — RECHAZADA

Problema: estabilidad del limpio sobre las 7 fotos (`reglas-vector-entrenamiento-recorte.ts`, 20 variaciones: reescala
50–150 %, brillo ±25 %, desenfoque, JPEG q40–85; estable = IoU de máscara ≥ 0.9 Y mismo número de hilos) en 35.7 %
(50/140) con el código de main de hoy. Diagnóstico por etapa (instrumento temporal en `pipeline-logotipo.ts`, no
subido; máscara en px llevados a la escala de la base): los interruptores NO se mueven —`fondoEsLiso`, pasadas de
mediana y recorte a la tinta salen iguales en 139 de 140 (sólo 03 v9, a 0.52×, pasa de textura a liso)—. La
divergencia nace YA en la separación (`separarDelFondoRobusto` → inundación con `TOLERANCIA_POR_PASO` = 12) y la
arrastran el halo y el interior lleno: 05 base sep 95 k / fin 113 k contra 77–88 k / 68–76 k en las agrandadas;
06 sep 45.6 k contra 35–39 k agrandada y 51–53 k achicada; 02 sep 441 k contra 348–363 k agrandada. De las 90 fallas,
64 son de máscara (IoU < 0.9) y 57 de hilos (lectura de `leer-colores.ts`, fuera de este frente).

Hipótesis: el tope de la inundación es POR PASO, así que depende de la escala (una orilla suave agrandada reparte su
salto en más pasos y se cruza). Decidir sobre una copia a lado mayor 512 (promedio de caja al achicar, bilineal al
agrandar; la máscara vuelve bilineal con corte en ½; con alfa no se toca) la haría invariante a la reescala.

Números (mismo árbol, mismas variaciones; estables por foto, base → nueva; IoU ≥ 0.9 total 76 → 72, hilos iguales
83 → 79): 01 6 → 2 · 02 7 → 17 · 03 0 → 0 · 04 8 → 7 · 05 0 → 3 · 06 13 → 2 · 07 16 → 17. **Total 50/140 (35.7 %) →
48/140 (34.3 %).** La separación de 01 sí se aquieta (sep 39–40 k en 7 de 8 contra 28–44 k), pero el interior lleno
sigue moviéndose (fin 30–39 k); 06 (303 px, se AGRANDA a 512) empeora: agrandar suaviza las orillas y la inundación
pasa a depender del brillo.

Veredicto: RECHAZADA por la eval de estabilidad, antes del banco (no se corrió juez ni `regresion.ts`); no se sube
código. Lección: la escala es una causa real en las fotos grandes (02, 05) pero no la única; la otra mitad es el
brillo contra un tope ABSOLUTO de 12 por paso. Siguiente idea sin probar —calibrarla en el banco (`var-*`,
`tela-oscura-*`), no en estas 7, que ya se miraron aquí—: sólo ACHICAR a la escala de decisión (nunca agrandar) y un
tope por paso relativo al contraste del marco. La mitad de las fallas son de hilos (`src/lib/leer-colores.ts`), fuera
del dominio del compilador de arte.

## 2026-11-09 · Rectángulo sin caja no es «listo» — RECHAZADA (sin efecto)

Problema: precisión de «listo» 42.3 % (11 buenos de 26 en la muestra `base0211`, 30 casos; re-medida hoy con el código
actual: idéntica al dígito; útil para bordar 14.3 %, determinismo 30/30). Matriz de los 15 «listo» malos: 8 tela oscura
(máscara 0.38–0.84; 5 con «sombra dura» en el pre-análisis), 4 caja equivocada (`var-05-lejos-0` 0.12, `var-05-noche-0`
0.50, `baja-128-ob-disco` 0.05, `var-02-reflejo-1` 0.71), 1 máscara (`sin-bordado-sans-tarjeta` 0.67), 1 colores de más
(`val-01`, 4 vs 2), 1 sin logotipo (`nada-00`, rectángulo de 4 nodos).

Hipótesis: un caso sin caja de logotipo cuyo trazo es un rectángulo de ≤ 4 nodos trazó la foto entera; debe salir «volver
a tomar · logo no encontrado», no «listo» (`pipeline-logotipo.ts`). Distinta de I2 (caja en duda).

Números: «listo» 26 → 26, buenos 11 → 11, precisión 42.3 % → 42.3 %; útil 14.3 % → 14.3 %; `nada-00` siguió «listo».
Causa probable sin verificar: el pre-análisis sí declara caja en `nada-00`, o `ruidoDeNodos` (`confianza.ts`) cuenta
distinto que el banco. Sin efecto, no se corrió la compuerta. Código revertido.

Veredicto: RECHAZADA. Señal para la siguiente: «sombra dura» marca 6 de los 15 «listo» malos y ninguno de los 11 buenos;
medirla en el banco completo convirtiendo «listo» en aviso, sin tirar el arte (lección de I2).

## 2026-11-09 · Sombra dura no es «listo» (lógica v20) — ACEPTADA (compuerta `regresion.ts` sin cerrar)

Problema: precisión de «listo» 42.3 % en `base0211`; la marca `sombra-dura` del pre-análisis (`diag.sombraDura > 0.18`)
estaba en 6 de los 15 «listo» malos y en ninguno de los 11 buenos.

Hipótesis: con `sombra-dura`, `pipeline-logotipo.ts:prepararDesdeLaLocalizacion` no da «listo»: sale `sin-vector` con
aviso en `motivoSinVector` y CONSERVA recorte, vector y medida (lección de I2: no tirar el arte, convertirlo en aviso).
Un solo cambio en el `return` final; el pre-análisis no se toca.

Medición: el banco completo (330 × 2 repeticiones) no cabía en 30 min; muestra estratificada de 58 casos (semilla 7:
los 14 de tela oscura, los 6 «listo» malos nombrados en la entrada anterior, 13 sintéticos, 6 baja resolución, 6 sin
logo, 5 varios, 5 digital a sangre, 6 variantes), 56 medidos en ambos lados; base = HEAD 669371fe en copia aparte.
Base → nueva: «listo» 41 → 30, buenos 11 → 11, precisión de «listo» 26.8 → 36.7 %, útil para bordar 9/50 → 9/50
(18.0 %), determinismo 56/56 → 56/56. Los 11 que dejan de ser «listo» son malos: tela-oscura 00, 01, 02, 04, 05, 07, 08,
11, 12, 13 y `var-05-noche-0`. Validación (7 fotos reales, sólo medir): idéntica (4 «listo», 3 buenos).
Evals: `reglas-logica-de-fotos` (doc v20 = código v20), `reglas-vector-fotos-malas`, `reglas-vector-estres-pipeline` en
verde. `regresion.ts` base/candidato quedó corriendo al cierre (sin falla hasta `logos-uniformes`): falta comparar.

Veredicto: ACEPTADA — sube la precisión 9.9 pp sin perder ningún «listo» bueno ni «útil». Pendiente: cerrar la
compuerta y confirmar en el banco completo. Lo que queda malo en «listo» es caja/máscara sin sombra (la otra mitad de
tela oscura y las cajas equivocadas). Rama `worktree-agent-a89b5d100a25b900d`, commit 5dbc58b1.

Compuerta cerrada por el orquestador (9-nov): `regresion.ts --base sombra-base --candidato sombra-nueva` → SIN REGRESIÓN.

## 2026-11-09 · Mezcla con más holgura para el tono CHICO (`MEZCLA_CHICA`, 3 % / ΔE00 6) — RECHAZADA en la calibración del banco

Problema: la estabilidad está en 35.7 % (50/140). En 57 de las 90 fallas, el número de hilos cambia entre variantes de la misma foto.
Diagnóstico: se volcaron los tonos finales de `leerColoresDeDatos` sobre los limpios cacheados de
`reglas-vector-entrenamiento-recorte.ts`, y la réplica da exactamente la base de 50/140. Lo que entra y sale en 06 y 07 es la franja
entre dos colores, no un color del logotipo:
- 06: un rosa entre el rojo y el blanco (≈ 2 % de la tinta);
- 07: un oliva entre el amarillo y el negro (0.5–1.2 %), que entra como «acento».

Con JPEG y cambios de brillo, esa franja queda a más de ΔE00 3 de la mezcla exacta. En 03 y 05 manda la máscara (IoU < 0.9).

Hipótesis: histéresis por área en `fundirMezclas`. Un tono de menos del 3 % de la tinta se juzga como mezcla con ΔE00 6 en vez
de 3. Las demás condiciones no cambian: tiene que caer en el segmento entre dos tonos que lo doblan en población. Es una
constante con nombre, `MEZCLA_CHICA`, que sólo pasa `leer-colores.ts`.

### Números

**Las 7 fotos** (`reglas-vector-entrenamiento-recorte.ts` real, 140 variaciones):
- estabilidad 50/140 = 35.7 % → 60/140 = 42.9 %;
- mismo número de hilos 83 → 94 de 140 (réplica);
- por foto: 01 6→6 · 02 7→7 · 03 0→0 · 04 8→11 · 05 0→1 · 06 13→15 · 07 16→20;
- la foto sin variar conserva su número de hilos en las 7.

**Acento sintético** (`reglas-vector-acento-chico.ts`, nuevo, no entra): verde oscuro, blanco y rojo con un lema amarillo de 3
renglones de 4 px (≈ 1.8 %) y una hoja verde claro (≈ 1.8 %), en la imagen limpia y 9 variantes de desenfoque, brillo y ruido.
- El lema amarillo sale en 10/10.
- Con y sin el cambio, los hilos son IDÉNTICOS en las 10.
- Hallazgo aparte, anterior al cambio: la hoja verde claro NO sale en 3 de las 10 (0, 3 y 9), ni siquiera en la imagen limpia.

**Calibración en el banco** (154 casos `var-*` y `tela-oscura-*`, `leerColoresDeDatos` sobre la caja verdadera + 8 %; estabilidad =
variantes con la moda de su grupo `var-NN`):

| ajuste | estabilidad (moda) | n exacto | cambian | bajan |
|---|---|---|---|---|
| sin cambio | 82/140 | 62/140 | — | — |
| 2 % / ΔE 4 | 81 | 60 | 2 | 0 |
| 2 % / ΔE 6 | 80 | 61 | 5 | 3 |
| 2 % / ΔE 8 | 81 | 62 | 6 | 4 |
| 3 % / ΔE 4 | 81 | 60 | 3 | 1 |
| **3 % / ΔE 6** | **79** | **59** | 13 | 9 |
| 3 % / ΔE 8 | 77 | 59 | 19 | 16 |
| 5 % / ΔE 4 | 79 | 60 | 6 | 3 |
| 5 % / ΔE 6 | 79 | 57 | 19 | 13 |
| 5 % / ΔE 8 | 77 | 57 | 23 | 19 |

Ningún ajuste mejora la base. Con 3 % / ΔE 6:
- var-04-noche-0 y var-04-sobreexpuesta-0 pasan de 6 a 5 hilos con verdad 6: **se funde un color real**;
- también bajan tela-oscura-01, -05, -07 y -11, y var-02-perspectiva-1;
- suben var-02-rotada-1, var-03-whatsapp-1, var-04-reflejo-0 y var-04-orilla-1.

**Las demás evals**:
- Con el cambio, código de salida 0 y «Todo en orden» en `reglas-ficha-de-hilos`, `reglas-hilos-del-alta`, `reglas-colorthief`,
  `reglas-catalogo-hilos`, `reglas-familia-de-hilo` y `reglas-logica-de-fotos`. La línea final que antes se leyó «vacía» era
  una línea en blanco.
- `regresion.ts` quedó interrumpida: se cortó al ver el veredicto. Hasta `nombre-logo`, todos los evals pasan con el cambio.
  La base de main ya trae en rojo `relevo-compartido`, `vector-calidad` y `vector-confianza`, sin relación con este cambio.
- El juez de 36 casos tampoco se terminó.

### Veredicto

RECHAZADA. La subida en las 7 fotos (35.7 → 42.9 %) no se reproduce en las variantes sintéticas del banco: ahí ningún umbral
mejora, y el elegido funde un hilo real en dos variantes de 04 (verdad 6). La holgura chica sí quita franjas, pero con la misma
vara alcanza pasos reales de un degradado de menos del 3 %. La fusión por ΔE no separa franja de color fino. Siguiente señal
sin probar: la forma, porque la franja es un anillo de 1–2 px pegado a la frontera de sus dos padres y un acento tiene su propio
interior; se mide con la erosión que ya hace `encogida`.

Parche (constante con nombre, eval del acento, script de calibración): `scratchpad/mezcla-chica-v2.patch` de la sesión.

## 2026-11-13 · Burger King subido como ARTE DIGITAL: la banda blanca sale a medias — DIAGNÓSTICO (sin cambio en `src/`)

Queja de Diego (13-nov): «con el logo de BURGER KING no lo recortó correctamente». **No es regresión de la foto 06**:
en main `reglas-vector-entrenamiento-recorte` da 06 a/b/c/d/f en verde (orillas −1, −1, 5, 0 px; hilo claro 25.5 %) y
`reglas-vector-entrenamiento` 06 = 20/20 (IoU 0.95). Lo que no había en el banco era el arte DIGITAL sobre fondo liso.
Sintéticos propios (`evals/datos/sinteticos-burger.ts`, no la marca: 5 variantes PNG/JPG/transparente/crema) por el
pipeline de la tablet con el detector ONNX (red 0.60–0.80, todos «listo»):
- Caja: exacta (0 px por orilla) con arco y ™. Pan claro y brillo: 100 %. Eso SÍ quedó resuelto.
- **Lo malo: la banda blanca entre las dos mitades del pan** (donde van las letras) sale MEDIO recortada: se conserva
  el 40–57 % del blanco, en islas pegadas a unas letras sí y a otras no. Mecanismo: `conInteriorLleno` (lógica v19,
  `PUERTA_CERRADA` = 1 % del lado) llena los «cuartos» que sólo cierra una puerta angosta; entre letras y entre letra y
  pan la rendija mide < 2r, así que cada hueco cuenta como cuarto y se llena, pero la banda en sí está abierta al fondo
  por los lados y se va. Resultado: letras con manchones blancos irregulares, que a ojo se lee como «recorte mal».
- Eval nueva `evals/datos/reglas-vector-burger-digital.ts`: (a) caja, (b) pan, (c) banda coherente (≤ 5 % o ≥ 95 %).
  Hoy (a) 5/5, (b) 5/5, **(c) 0/5 = cifra mala conocida** (ROJO, `BURGER_EXIGIR=1` la vuelve falla).

**Propuesta (no probada, 30 min no alcanzan para el banco):** en fondo liso, una pieza de fondo «abierto» que está
emparedada por tinta en ≥ 2 lados opuestos a lo largo de ≥ 80 % de su extensión (bahía, no fondo) se decide ENTERA:
o toda tinta (si Diego quiere la banda blanca bordada, coherente con «dentro del logo no se toca nada») o toda fondo
(y entonces los cuartos de puerta angosta que la tocan también se van). Necesita la decisión de producto de Diego y
pasar la compuerta (`regresion.ts`) contra el banco; el 10-04 el cierre morfológico global ya se rechazó (máscara
55.6 → 22.2 %), por eso la regla tiene que ser local a la banda y sólo con `fondoEsLiso`.

- **2026-11-13 · Fondo emparedado (Burger King digital) · GANADA PARCIAL, compuerta sin cerrar.**
  Regla: sólo con `fondoEsLiso`, un cuarto que `PUERTA_CERRADA` cerraba pero que toca la orilla
  por una rendija, y cuyo NÚCLEO (≥ 4 px de la tinta) es ≥ 90 % color del fondo del marco (tol. 45),
  se decide fondo entero (`predicadoColorDelFondo` + `esColorDelFondo` en `interior-lleno.ts`).
  Lo encerrado del todo (contraformas de B, R, G) se llena como dicta el 26-oct.
  `reglas-vector-burger-digital` (c), antes → después: clasico-png 51.7 → 2.6 %, clasico-jpg
  48.9 → 4.3 %, plano-png 43.5 → 2.2 %, plano-crema-jpg 39.8 → 11.1 % (ROJO), clasico-transparente
  57.3 → 57.3 % (ROJO: es el contorno blanco OPACO del archivo con alfa; no se toca). (c) 3/5 con
  `BURGER_EXIGIR=1`; (a) y (b) 5/5. Tope de regresión `TOPE_C` en la eval.
  Sin cambio: entrenamiento-recorte, contraformas, fidelidad-forma, entrada-de-imagen (61 ok) en verde.
  Compuerta `regresion.ts --base base-burger --candidato cand-burger`: NO terminó dentro del tope de
  30 min; correrla antes de integrar. Si algún eval que pasaba cae, se RECHAZA.

## 2026-11-13 · Fondo emparedado del Burger King, tercera vuelta — RECHAZADA (sin cablear)

**Regresión de 4ac819cb, reproducida.** La regla miraba sólo el color de cada cuarto que cierra
una puerta. Sobre blanco liso borraba contraformas con rendija: anillo con rendija de 3 px
36 444 → 0 px, «O» con hueco de antialias 7 033 → 0 px («e» y «B» de la prueba no las tocaba).
Viola lo de Diego del 2026-10-26: las contraformas se quedan.

**Acotada:** `esFranjaPasante` (`interior-lleno.ts`). Sólo se va la pieza que se abre al fondo
por DOS puertas en extremos opuestos, separadas por al menos la mitad de su lado mayor. Una
contraforma con rendija tiene una sola puerta. Con la regla acotada, la contraforma se conserva
en los 4 casos (36 444, 7 033, 1 061 y 3 371 px) y la franja pasante sintética se va (13 792 → 0).
En el Burger la banda queda en 0.0–2.7 % en las 5 variantes, sin topes. Los casos están en
`evals/datos/contraformas-con-rendija.ts`, que corre al inicio de `reglas-vector-burger-digital`.

**Métrica (c), corregida.** (1) Con alfa, el contorno blanco OPACO de las letras es tinta del
cliente. Ya no cuenta como banda y se exige aparte que se quede: (c0), 100 % de 6 761 px. El
57.3 % de antes medía justo lo que la regla debe conservar. (2) Lo de plano-crema-jpg (11.1 %)
sale del JPEG: los 1 083 px conservados estaban TODOS a 5 px o menos de la tinta (716 a 1 px,
255 a 2 px, 73 a 3 px) y a 6 px o más se conservaron 0 de 3 508. Es el corrimiento de croma
(q80) en la orilla de las letras, no islas de banda. Ahora (c) mide sólo el núcleo de la banda
(a más de 2 px de la tinta), como (b). Se quitaron los topes (45 % y 13 %).

**Compuerta:** con la regla cableada, `regresion.ts` no alcanzó a cerrar dentro del tope de
30 min. La base (dfd0f26c = main + evals) llevaba 24/24 en verde hasta `vector-calidad`, y el
candidato se quedó en `detector-logotipo`. Corridas sueltas del candidato, todas en verde:
vector-contraformas, vector-trazo-fiel, sin-reflejo (9/9), vector-entrenamiento-recorte,
vector-fidelidad-forma, entrada-de-imagen, logo-hd, logo-hd-cliente y logo-sin-posicion.
Faltaron vector-entrenamiento, detector-logotipo, vector-calidad, -confianza, -vtracer,
-fotos-malas y -preparar-logotipo.

**Veredicto: RECHAZADA para integrarse sin la compuerta completa.** `pipeline-logotipo.ts`
vuelve a ser idéntico a main (no pasa el predicado), así que producción no cambia.
`esFranjaPasante` y `predicadoColorDelFondo` se quedan en `interior-lleno.ts` sin uso en el
pipeline. Mientras tanto, la (c) del Burger sale en ROJO como cifra mala conocida: 18–35 % sin
la regla. Para integrarla, volver a cablear el argumento en `pipeline-logotipo.ts` (una línea)
y correr `regresion.ts --base <main> --candidato <rama>` completo.
