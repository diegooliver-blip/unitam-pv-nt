# 00 · Plan de las 10 horas: cualquier imagen → render útil para bordado

Síntesis de los informes 01–05 (2026-10-06). Cada iteración entra sólo si pasa juez + compuerta
(`evals/laboratorio/regresion.ts`) + e2e del logotipo con `--workers=1`. Máximo 2 procesos de banco a la vez.

## Meta medible (informe 04)
«Siempre bien» = lo que sale como `listo` está bien ≥ 90 % de las veces contra la verdad, y lo dudoso no sale como
listo. Metas de 10 h: precisión de `listo` medida y ≥ 90 % · vectores «listo» no fieles 107 → ≤ 40 · hayLogo 76 → ≥ 80 % ·
caja 66 → ≥ 70 % · colores exactos 39 → ≥ 45 % y a un hilo ≥ 75 % · p95 ≤ 15 s · determinismo y compuerta intactos.

## Iteraciones, en orden
| # | Qué | Por qué (informe) | Riesgo |
|---|---|---|---|
| I1 | Laboratorio honesto: cortar la fuga de validación del banco, medir precisión de `listo` contra la verdad, métrica «útil para bordar», tiempos por etapa y motivo de «volver a tomar» por caso | 04, 05 | bajo |
| I2 | Señal de «caja equivocada» y confianza = eslabón más débil: los 54 «listo» con caja mala pasan a aviso honesto | 05 §4.1/4.10, 04 | bajo |
| I3 | Chequeo de bordabilidad: ancho mínimo real por transformada de distancia, tamaño mínimo para bordar, huecos que se cierran, altura de letra | 03 | bajo (sólo lógica) |
| I4 | Filtros sólo en la «copia de decisión» (filtro guiado para la inundación, fondo por cierre y división), el PNG sale de la foto | 02 | medio |
| I5 | Guía de segmentación por IA dentro de la caja del detector (EfficientSAM/MobileSAM o IS-Net int8, licencias Apache), primero sólo medida | 01 | medio |
| I6 | Reducción de colores en fotos de pantalla (04–06) y en OKLab | 05 §4.5, 02 | medio |
| I7 | Dos candidatos hasta el final y elección por puntaje calibrado; si discrepan, pedir un toque | 04 | requiere visto bueno de Diego (UX) |
| I8 | Entregar el recorte marcado en «volver a tomar» cuando el logo sí se ubicó | 05 §4.3 | requiere visto bueno de Diego (UX) |

## Necesito de Diego
1. Un set real congelado de ≥ 60 fotos de mostrador (fuera del repo, sin datos personales) para medir de verdad.
2. Del área de Bordados: grueso de hilo (40/60) y número de agujas de las máquinas, para que los umbrales de
   bordabilidad sean reales.
3. Visto bueno para lo que cambia pantallas: I7 (toque de rescate), I8 (recorte marcado en «volver a tomar»), la
   «versión para bordado» como segunda vista.
