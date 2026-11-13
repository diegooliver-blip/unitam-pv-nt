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
   suave abajo-derecha. Ej.: PB534, LA9761, LZ19464, LP21695, ZC3656, OL6539.
2. **Escaneo de la muestra cosida**: tela real con tejido (piqué, gabardina, mezclilla,
   rayas), color de la prenda, a veces con la leyenda «EL TAMAÑO DE SU LOGOTIPO EN
   PANTALLA…». Ej.: XQ1168 (escaneo de muestra cosida sobre tela blanca, con una grapa
   suelta arriba a la izquierda; antes se listó como render por error), FL3901B, CA6622, LN25097, LN16507, LN17708. El clasificador no
   separa estas dos (y no hace falta): ambas tienen puntada visible.

## 3. Parámetros medidos

| parámetro | valor | cómo |
|---|---|---|
| tela del render (RGB) | 249–255 neutro; tela gris perla 226–238 en XD1895/ZC3656 | mediana del anillo del 3 % |
| grano de la tela | 0 (fondo liso: XQ1168, OL6539) · 1,5–4,5 (render típico, PB534 = 4,45) · 12–21 (escaneo/tela con tejido) | desviación robusta de la luz |
| energía de puntada dentro del bordado | plano ≤ 0,6 · bordado 1–15 (mediana \|L−blur\|) | `rasgosDeArte` |
| coherencia direccional (bloques 12 px con hilos paralelos) | bordado 0,15–1,0; PB534 a ojo: satín perpendicular al trazo, tatami en hileras 174° (medido sobre PB534) | tensor de estructura |
| sombra proyectada | 0,6–4,9 % de la imagen; negro con alfa ≤ 0,28 de la luz de la tela; ~2–3 % del lado menor de alcance; abajo-derecha | `quitarTela` |
| superficie de bordado | 4–28 % de la imagen en los 10 renders | `quitarTela` |

### 3.1 Medición con número (2026-11-13, 12 imágenes, `quitarTela` + autocorrelación)

Sobre la máscara de `quitarTela` (alfa 255 = bordado, negro parcial = sombra). Medida en px de
la imagen del NT; **no hay mm**: ninguna de estas 12 fichas trajo anchoCm a mano en esta
pasada, así que el paso a mm queda pendiente.

| clave | px | grosor medio del trazo (2·área/perímetro) | sombra: largo diagonal p50 / p90 | sombra: alfa p50 / p90 | período de puntada (lag de autocorrelación, px) |
|---|---|---|---|---|---|
| PB534 | 910×1225 | 39,9 | 2 / 4 | 0,04 / 0,05 | 3 (horiz.) · 14 (vert.) |
| LA9761 | 1753×1657 | 40,6 | 2 / 6 | 0,05 / 0,14 | 3 (vert.) · 13 (horiz.) |
| LZ19464 | 1555×799 | 23,2 | 4 / 8 | 0,06 / 0,12 | 3–4 |
| LP21695 | 1555×636 | 51,3 | 3 / 9 | 0,04 / 0,07 | sin pico |
| XQ1168 (escaneo) | 1458×918 | 28,8 | 3 / 7 | 0,04 / 0,06 | 6 |
| ZC3656 | 526×334 | 11,0 | 1 / 2 | 0,11 / 0,16 | 10 (débil) |
| VE482 | 1778×1806 | 34,1 | 5 / 9 | 0,05 / 0,11 | 3 (vert.) · 14 (horiz.) |
| OL6539 | 475×476 | 42,2 | 3 / 7 | 0,04 / 0,06 | 4–6 (débil) |
| XD1895 | 1212×625 | 12,5 | 4 / 9 | 0,19 / 0,27 | 6–7 |
| LN21407A | 920×353 | 7,9 | 3 / 6 | 0,04 / 0,06 | 5 |
| TA2334 (tela de color) | 388×349 | 7,3 | 2 / 3 | 0,38 / 0,53 | 5 |
| XI817 (tela de color) | 1588×1153 | 33,3 | 2 / 3 | 0,42 / 0,60 | 8–9 |

Lectura para el motor (`motor-hd`):
- **Sombra**: corta y muy tenue en render sobre tela clara: **2–5 px (p50), ≤ 9 px (p90)**
  en imágenes de ~1 000–1 800 px, es decir **≈ 0,3–0,5 % del lado menor**, con alfa
  **0,04–0,06** típico (0,14 de p90). La cifra anterior («~2–3 % del lado menor») era el
  alcance de búsqueda, no la sombra real. Sobre tela de color el «alfa» medido (0,4–0,6) es
  el oscurecimiento del tejido, no comparable.
- **Período de puntada**: el pico más fuerte cae en **3 px** a lo ancho de las hileras
  (separación hilo-hilo del satín) y **13–14 px** en la otra dirección (largo de puntada /
  paso del tatami) en los renders de 900–1 800 px. En renders chicos (< 600 px) el pico es
  débil o no aparece.
- **Dirección de la luz**: el centroide de la sombra contra el del bordado da ángulos de
  26° a 97° (abajo-derecha a abajo) pero depende de la forma; **no es confiable** como
  medida. A ojo sigue siendo abajo-derecha.
- **Ancho de satín**: el grosor medio del trazo va de **7 a 51 px**; separar satín de
  tatami por región no se hizo.

**Pendiente (no medido):** ancho de satín en px/mm, paso
de hileras del tatami, largo de puntada y ángulo exacto de la luz. Falta la medida en mm
(anchoCm de la ficha de recodificación × px) para pasarlos a mm.

## 4. Recomendaciones

**(i) Mostrar el render tal cual (cuando hay `wilcom` + tela clara):** `quitarTela` deja el
bordado intacto con alfa 255, el canto des-mezclado de la tela (antialias) y la sombra como
negro semitransparente; así se compone sobre cualquier color de prenda sin el cuadro blanco.
Eval: 9 renders reales de tela clara separables y enteros. Hilo blanco sobre tela blanca
**no se separa** (LN21407A, XR909A: dicen «no» y caen al plan B).

**(ii) Bordado sobre tela de color (56 %):** `quitarTela` ya sirve con el mismo contrato:
el umbral sube con el **ruido de color de la orilla** (p95 de la distancia de la orilla a su
mediana, `ruido`) para que el tejido no cuente como hilo, y el resultado trae
`separable` + `motivo` + `diagnostico`. `separable` es **seguro**: ante la duda dice «no» y
la integración usa el plan B (el escaneo en su recuadro tal cual). Dice «no» cuando
(1) más del 1 % de la orilla quedó como bordado; (2) la figura es < 0,5 % o > 70 % de la
imagen; (3) más del 25 % del bordado queda en duda (café sobre vino); (4) el contraste es
< 1,4 × umbral; (5) una fila o columna tiene alfa en los dos márgenes opuestos (8 %) a la
vez: raya recta que cruza la imagen; (6) el corte pierde > 15 % de la **figura estimada**
(núcleo cerrado a ~1 % del lado menor, huecos rellenos; perdido = lo que no quedó opaco y se
aparta de la tela o tiene puntada); (7) tela clara (luz > 170) y > 5 % de hilo más claro y
más neutro que ella; (8) tela oscura (luz < 80) y > 2 % del núcleo hondo al filo del umbral
(< 1,5 × umbral alto); (9) tela clara (luz > 200), hilo típico apenas más oscuro que la tela
(caída < 110) y > 20 % del núcleo en trazo delgado: sólo queda el sombreado. Las mismas
salvaguardas valen para tela clara.

**Corrección (3.ª ola, 13-nov):** la cuenta anterior (« 8 bien ») contaba como buenos a
VM224 y LC12550A, y no lo son: VM224 pierde la H blanca sobre amarillo claro y LC12550A
arrastra la raya del escáner. Con las 9 salvaguardas, de los 14 de tela de color: **6 separables, los 6 bien** (MO2182, XJ929,
XI817, XQ356, TA2334, DL6909A) y **8 dicen «no»**, todos con razón: VM224 por (6) (pierde
17 %), LC12550A por (5), MO2570 por (8) (3,0 %), y UL3191, SL7561, LN20282A, LN12240 y
XT3520 por (1)–(4). En tela clara, de los 10 del primer censo 9 siguen separables y
enteros; LN21407A ahora dice «no» por (9). Sobre los 309 renders del censo que `claseDeArte` llama `wilcom` (a 900 px
de lado mayor): **166 separables** (67 de 130 en tela clara, 99 de 179 en tela de color).
Vistos a ojo 20 de los 166, repartidos parejo (hojas `v3-hoja1..4`): **15 bien**, 2 bien con
una raya chica de escáner en la esquina que no cruza la imagen (OL6617, VA1085), 1 dudoso
(LN9962: se va el fondo gris del parche) y **2 mal** (EL3691 y XF1695: hilo blanco *dentro*
de una figura de color sobre tela blanca se pierde: las letras de Coppel, el ave del
escudo). Pendiente: reconocer ese hilo blanco interior por su puntada antes de decir «sí».
Ojo: las reglas (5)–(9) se ajustaron sobre los mismos 24 casos del eval.

`quitarTela` también: descarta objetos sueltos lejos del bordado (grupos con < 3 % del
bordado tras agrupar a 2,5 % del lado menor: la grapa de XQ1168) **sólo si son lisos**: un
grupo chico con puntada (mediana de la desviación 3×3 en su interior ≥ 0,6 × textura de
hilo: ®, punto, leyenda) se queda; rescata el hilo gris
claro/plateado sobre blanco por su puntada (textura 3×3 ≥ max(5, 2,2·grano), ≤ 0,8 × lo que
oscurece y sin tocar tela en el 3×3: con 5×5 el borde exterior de una sombra de canto duro
se colaba como hilo gris de alfa 0,35; ahora 581 de 598 parciales de la sombra sintética son
negros, 97 %) y des-mezcla el canto de todo color (hilo negro y gris incluidos: sin halo claro
sobre prenda oscura).

**(iii) Arte plano (14 %, y la mayoría de las altas nuevas):** imitar el render: satín con
franjas perpendiculares al eje del trazo en lo angosto, tatami en hileras a 174° (medido sobre PB534) en lo ancho,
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
