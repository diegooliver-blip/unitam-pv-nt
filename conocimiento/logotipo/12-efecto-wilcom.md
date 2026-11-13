# 12 · El efecto Wilcom en los logotipos del NT (censo 2026-11-13)

> Origen: orden de Diego del 2026-11-13 (noche): todos los logotipos deben verse como el
> render de Wilcom de PB534 (IMSS BIENESTAR, pedido de prueba PB 10645).
> Medido sobre imágenes reales bajadas por el bridge (`GET /erp/logotipos/:clave/imagen`).
> **Las imágenes no están en el repo** (son de clientes); aquí van sólo claves y cifras.
> Código: `src/lib/bordado/clase-de-arte.ts`, `src/lib/bordado/quitar-tela.ts`.
> Eval: `evals/datos/reglas-clase-de-arte.ts` (verdad en `verdad-clase-de-arte.json`).

## 1. Muestra

- 376 claves pedidas, **360 bajadas** (16 → 404, sin imagen en el NT).
- 330 estratificadas por sucursal × tipo de alta (N nuevo / R recodificado / M modificado) ×
  año, salidas de 30 búsquedas por todas las sucursales (`/erp/logotipos/buscar`), más
  PB438–PB545 de PRUEBAS. Pausa de 150 ms entre imágenes.
- Lado mayor: p10 = 328 px, **p50 = 1 106 px**, p90 = 2 081 px. PB534 = 910×1 225.

## 2. Hallazgo principal

**El NT ya es, casi todo, imagen bordada.** De las 360:

| clase (clasificador)                     | N    | %     |
|------------------------------------------|------|-------|
| efecto de bordado (`wilcom`)              | 308  | 85,6 % |
|   · sobre tela clara (se le puede quitar) | 105  | 29,2 % |
|   · sobre tela de color                   | 203  | 56,4 % |
| arte plano (`plano`)                      | 51   | 14,2 % |
| foto sin puntada (`foto`)                 | 1    | 0,3 % |

Por tipo de alta (sin contar PRUEBAS): R (recodificado) 112 bordados / 9 planos / 1 foto
(**92 %** con efecto); N (nuevo) 98 / 16 (86 %); M (modificado) 85 / 2 (98 %).
En PRUEBAS (las altas hechas desde esta plataforma) es al revés: **24 de 37 son planas**
— el arte sube plano y aún nadie le dio el efecto (PB532 NASA es uno).

Dos fuentes producen el efecto y para la plataforma valen igual:
1. **Render de Wilcom (TrueView)**: fondo liso o con grano sintético, puntada regular, sombra
   suave abajo-derecha. Ej.: PB534, LA9761, LZ19464, LP21695, XQ1168, ZC3656, OL6539.
2. **Escaneo de la muestra cosida**: tela real con tejido (piqué, gabardina, mezclilla,
   rayas), color de la prenda, a veces con la leyenda «EL TAMAÑO DE SU LOGOTIPO EN
   PANTALLA…». Ej.: FL3901B, CA6622, LN25097, LN16507, LN17708. El clasificador no
   separa estas dos (y no hace falta): ambas tienen puntada visible.

## 3. Parámetros medidos

| parámetro | valor | cómo |
|---|---|---|
| tela del render (RGB) | 249–255 neutro; tela gris perla 226–238 en XD1895/ZC3656 | mediana del anillo del 3 % |
| grano de la tela | 0 (fondo liso: XQ1168, OL6539) · 1,5–4,5 (render típico, PB534 = 4,45) · 12–21 (escaneo/tela con tejido) | desviación robusta de la luz |
| energía de puntada dentro del bordado | plano ≤ 0,6 · bordado 1–15 (mediana \|L−blur\|) | `rasgosDeArte` |
| coherencia direccional (bloques 12 px con hilos paralelos) | bordado 0,15–1,0; PB534 a ojo: satín perpendicular al trazo, tatami en hileras ~45° | tensor de estructura |
| sombra proyectada | 0,6–4,9 % de la imagen; negro con alfa ≤ 0,28 de la luz de la tela; ~2–3 % del lado menor de alcance; abajo-derecha | `quitarTela` |
| superficie de bordado | 4–28 % de la imagen en los 10 renders | `quitarTela` |

**Pendiente (no medido con número, sólo a ojo en PB534):** ancho de satín en px/mm, paso
de hileras del tatami, largo de puntada y ángulo exacto de la luz. Falta la medida en mm
(anchoCm de la ficha de recodificación × px) para pasarlos a mm.

## 4. Recomendaciones

**(i) Mostrar el render tal cual (cuando hay `wilcom` + tela clara):** `quitarTela` deja el
bordado intacto con alfa 255, el canto des-mezclado de la tela (antialias) y la sombra como
negro semitransparente; así se compone sobre cualquier color de prenda sin el cuadro blanco.
Probado en 10 renders reales (eval). Límite: hilo blanco sobre tela blanca se recupera sólo
por su sombra (LN21407A sale con el relieve pero tenue).

**(ii) Bordado sobre tela de color (56 %):** no se puede quitar la tela por color; hace
falta separar figura/tejido por textura (pendiente). Mientras, mostrar el escaneo en su
recuadro tal cual es fiel.

**(iii) Arte plano (14 %, y la mayoría de las altas nuevas):** imitar el render: satín con
franjas perpendiculares al eje del trazo en lo angosto, tatami en hileras a 45° en lo ancho,
luz de arriba-izquierda (brillo en el canto superior, sombra suave abajo-derecha de ~2 % del
lado menor), sin cambiar la silueta (IoU = 1, regla ya vigente de `bordado-realista`).

## Integración en las pantallas (2026-11-13, noche)

`BordadoCompuesto` —que pintan el estudio, la lente, «Revisar y confirmar», las
4 vistas, la hoja del pedido y su carrusel— monta `LogoBordadoHD`
(`src/components/flujo/paso3/LogoBordadoHD.tsx`) sobre el adaptador
`src/lib/bordado/vista-bordada.ts`:

- worker `vista-bordada.worker.ts`: `claseDeArte` en ≤ 640 px; Wilcom sobre tela
  clara → `quitarTela`; Wilcom sobre tela de color → **nada** (se queda la vista
  de hoy: no hay quitarTela de color confiable); plano/foto → arte con alfa
  (fondo liso de esquinas quitado si no traía alfa) → `renderBordadoHD` con los
  hilos del mapa y la medida real.
- Lado de la capa: 2 × devicePixelRatio × ancho en pantalla, en escalones
  512/1024/1536/2048; la lente pinta más grande y recibe la versión grande.
- Caché sólo en memoria (tope 60); nunca en el borrador ni en localStorage.
- 2 trabajos a la vez para toda la página. Mientras llega: la vista de hoy
  (`BordadoRealista`), marcada `data-bordado-hd="calculando"`; si no aplica o
  falla: `data-bordado-hd="no"`. Listo: `img[data-bordado-hd="si"]`.

**La firma no depende de esta capa.** `huellaDeBordado`/`paramsDeLaFirma`
salen del arte y sus parámetros, y `capturarPosicion` dibuja el arte, no el
HD. Un bitmap asíncrono que depende del navegador dentro de la huella daría
hashes distintos para la misma firma y la invalidaría sola. Fijado por
`e2e/v75-vista-bordada-hd.spec.ts`.
