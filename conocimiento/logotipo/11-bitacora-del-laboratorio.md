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

### Cambios al juez

- **2026-10-02 · Colores solo si la caja tocó el logo** (`IOU_CAJA_PARA_COLORES = 0.5`). Atinar el número de colores con la caja fuera es casualidad: val-03 «acertaba» 4 colores leídos de media mochila con IoU 0.08. La base de colores baja de 23.0 % a 21.2 % al quitar esos aciertos. Vale para todo candidato; salió de la iteración 1, pero no la aprueba por sí sola: la 1 sigue rechazada por la máscara.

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
