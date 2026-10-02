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
