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
| 5   | En los 51 casos con logo sin vector (todos `volver-a-tomar` desde el pre-análisis; ninguno llega al trazo ni a la compuerta de fidelidad) la causa mayor es `oscura-con-grano` (17): la trama de la tela oscura se lee como grano | Ninguno entra. Probado: si la guarda frena, relocalizar UNA vez sobre la foto con 2 medianas 3×3 y volver a juzgar | Casos con logo que dan vector con caja buena | 0 de 17 | 13 de 17 pasan la guarda, **solo 3 con IoU ≥ 0.5** (0.88, 0.76, 0.59); 10 saldrían «listo» con la caja en la trama (IoU 0.04–0.39) | **REFUTADA** sin correr el banco: la guarda es honesta, el que falla es el localizador sobre tela oscura con trama; ni la caja de la red las separa (acuerdo 0.6–0.7 también en las malas). Reparto de los 51 por primer motivo alto: oscura-con-grano 17, logo-muy-chico 14 (casi todos con caja en IoU ≈ 0: caja chica en otra cosa), borrosa 9 (2 con caja buena: var-04/06-borrosa-1, desenfoque real), logo-no-encontrado 6, reflejo/quemada 3 (varios-07 0.85, var-05-orilla-0 0.60, var-01-reflejo-0 0.61), confianza baja 2. Solo 8 de 51 tienen la caja sobre el logo (IoU ≥ 0.5): el cuello de botella es la localización, no la compuerta | v3 |

### Cambios al juez

- **2026-10-02 · Colores solo si la caja tocó el logo** (`IOU_CAJA_PARA_COLORES = 0.5`). Atinar el número de colores con la caja fuera es casualidad: val-03 «acertaba» 4 colores leídos de media mochila con IoU 0.08. La base de colores baja de 23.0 % a 21.2 % al quitar esos aciertos. Vale para todo candidato; salió de la iteración 1, pero no la aprueba por sí sola: la 1 sigue rechazada por la máscara.

- **2026-10-02 · «¿Hay logo?» con criterio de detección** (`IOU_DE_DETECCION = 0.5`, que reemplaza a `IOU_CAJA_PARA_COLORES`). En un caso con logo, «sí hay» solo acierta si la caja lo toca (IoU ≥ 0.5): señalar otra cosa y darlo por «listo» es un falso positivo más un logo no encontrado, el criterio estándar de detección. La motivó la iteración 3: su único caso perdido (`var-02-borrosa-1`) era un «sí hay» con caja de IoU 0 que ahora pide otra foto. Rige igual para base y candidato. **Con él, el «¿hay logo?» real de la base original es 55.9 %, no 90.1 %.**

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
