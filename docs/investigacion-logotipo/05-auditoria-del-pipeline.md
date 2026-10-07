# 05 · Auditoría del pipeline del logotipo (solo lectura, 2026-10-06)

Banco usado: `evals/laboratorio/resultados/cand-v17.json` (330 casos; v18 deja las métricas iguales salvo
ofrecidoNoFiel 106→107). 7 fotos reales medidas hoy con `ENTRENAMIENTO_VARIACIONES=0`.

## 1. Mapa del pipeline (v18, doc 10)
- Entrada `entrada-de-imagen.ts` (PNG, ≤4000 px, ≤25 MB) → pre-análisis `pre-analisis.ts:preAnalizar` a 512 px
  (arte plano ≥95 % en 16 colores, σ<1.2, no se toca).
- Localización: red SSDlite `detector-logotipo.ts` + clásico por conexión que decide; `localizar-logotipo.ts`
  confirma/rescata (score ≥0.3 guía, ≥0.6 rescata) y rescate por anillo en trama. Compuerta «¿hay logo?»: renglones
  (alto<0.04) y superficies lisas (rango<24).
- Recorte a la tinta (aire 2 % por eje), `GUARDA_DEL_RECORTE`=0.04, `MARGEN_DEL_RECORTE`=0.08.
- Veredicto (`pre-analisis.ts:2860-2890`): confianza multiplicativa; ×0.3 por logo-muy-chico (<90 px), borrosa
  (σ>2.5), muy-oscura, reflejo (>12 %); ×0.4 quemada. «Volver a tomar» si hay severidad alta o confianza <0.35.
- Luz v18 `normalizarLuz`; fondo `separarDelFondoRobusto` (ΔE, parecido≤55), `sinHalo`, `abrirContraformas`,
  `sinIslasDeFondo` (<5 %); reflejo `sin-reflejo.ts`; empaque `sinEmpaqueEnElMarco`; contorno
  `ajuste-al-contorno.ts` (4 %); color `compilar.ts` (k 2–8, ΔE 10) y `leer-colores.ts` (ΔE00≤20); vector con compuerta
  de fidelidad (IoU 0.9).
- **Hecho importante:** «volver a tomar» entrega CERO arte aunque el logo se haya ubicado
  (`pipeline-logotipo.ts:279-296`).

## 2. Pareto de fallas (201 de 330 con algún rojo)

| # | Causa (etapa) | Casos |
|---|---|---|
| E | Caja buena, nº de colores mal (color/limpieza) | 62 |
| C | Caja mala y sale «listo» en silencio (localización) | 54 |
| B | Caja mala y pide volver a tomar (aviso correcto) | 37 |
| D | Caja buena pero pide volver a tomar (falso rechazo) | 18 |
| F | Caja buena, máscara IoU<0.9 (fondo) | 15 |
| A | No localiza | 12 |
| G | Inventa logo en sin-logo (ninguno llega a «listo») | 4 |

- Caja mala (A+B+C) = 103; 52 vienen de variantes de las fotos 01/02/03 (tarjeta, papel, prenda bordada): 82 % de las
  variantes malas. 04–07 (pantalla) localizan bien. Peor degradación: noche 10/14, reflejo 8, orilla 8, lejos 7,
  rotada 6, sobreexpuesta 6. Baja resolución `roga` y `bar` 5/5.
- Los 54 «listo con caja mala» son el defecto más grave: el pipeline no sabe que se equivocó (hueco doc 10 §3.4).
- Colores: 160 en rojo (49 de más, 47 de menos); 81 además con caja mala; de los 62 de E, 38 son variantes de 04–06
  (reducción de colores, no localización).
- Máscara (F): 8 `bordado-tela-oscura`, 6 sintéticos.

### Las 7 fotos reales: 8 rojos
01(a) orilla der −46 px (tol ±23) · 01(c) 0 huecos (min 3), hilo claro 0 % · 02(a) −51/−65/−51/+112 (empaque) ·
02(b) 3.7 % fuera (franja oscura) · 02(d) 2 hilos de 4 (lema amarillo lo borra `sinIslasDeFondo`; verde claro se
funde) · 03(a) −29/−27/+17/+7 (tol ±18) · 04(c) 0 huecos (min 1) · 06(c) 2 huecos (min 3). Tres de cuatro
correcciones v17/v18 chocan río abajo: acoplamiento entre `sinHalo`, `sinIslasDeFondo` y `sinEmpaqueEnElMarco`.

## 3. Tiempo y UX
- Mediana 1.3 s, p90 5.9 s, p95 10.1 s, máx 31.9 s. Los 17 casos >10 s consumen el 35 % del cómputo; los 7 >15 s son
  todos `var-03` (prenda bordada) con noche/reflejo/arrugada/sobreexpuesta (20–32 s). Sospecha (sin medir por etapa):
  ruta de trama (`enLaTrama`, `rescate-por-anillo`, bilateral).
- 65 de 300 con logo piden volver a tomar (21.7 %); 55 sí ubicaron el logo; 18 tenían caja buena (D).

## 4. Top-10 (impacto/esfuerzo; recuperables estimados salvo donde se dice)
1. Señal de «caja equivocada» (`localizar-logotipo.ts`, `pipeline-logotipo.ts`): C (54). Convierte el «listo» silencioso
   en aviso honesto. Riesgo bajo.
2. Localización en 01–03 bajo degradaciones (red + anillo): 52 casos; estimado 20–35. Riesgo alto.
3. No descartar el arte en «volver a tomar» cuando el logo se ubicó (`pipeline-logotipo.ts:279`): entregar el recorte
   marcado con baja confianza. D (18) y parte de B (hasta 55). Riesgo medio; no toca los 6 toques.
4. Revisar el ×0.3 multiplicativo (`pre-analisis.ts:2860-2890`): D (18). Riesgo medio.
5. Reducción de colores en 04–06 (`compilar.ts:elegirK`, `leer-colores.ts`): 38 de E. Riesgo medio.
6. Islas de color (`sinIslasDeFondo`): 02(d). Riesgo alto (v18 rechazada).
7. Cierre de huecos en 01/04/06 (`abrirContraformas`, `separarDelFondoRobusto`): 4 rojos reales. Riesgo medio.
8. Tela oscura (F, 8): riesgo alto (versión relativa ya rechazada).
9. Tiempo de la ruta de prenda bordada: instrumentar tiempos por etapa primero. Riesgo bajo.
10. Confianza = eslabón más débil (no promedio). Riesgo bajo.

Huecos: no hay tiempos por etapa ni motivo de «volver a tomar» por caso en el banco; estimaciones 2–8 sin medir.
