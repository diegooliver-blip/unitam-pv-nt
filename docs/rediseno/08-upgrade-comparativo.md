# 08 · Upgrade estético — antes y después (2026-10-20)

Sólo piel: ningún cambio de lógica, textos de las pruebas, medidas fijadas por Diego ni los 6
toques. Punto de regreso: `git reset --hard pre-upgrade-estetico` (19f9e52).
Capturas: `antes/` y `despues/` (1920×1080, 1080×810 y el celular 390×844), con movimiento
reducido, mismo recorrido (`GRUPO GUSI`, bata + polo, logo por archivo, firma y levantar).

## Qué cambió

| Pieza | Antes | Después | Captura |
|---|---|---|---|
| Tokens | 3 rampas de marca, 2 escalas de duración, Montserrat declarada sin cargar | Una sola fuente (`tokens.css`); `styles.css` y `--tela-*` son alias; Geist declarada | todas (≈ igual a propósito) |
| Azure | `--azure`/`--ring` eran un azul eléctrico ajeno | El azure de marca `#1979c3` | `05.1b-hoja-abajo` |
| Clima por paso | La misma tela en todo el flujo | Un lavado distinto por paso (cliente, prendas, bordado, cierre), sólo opacidad | `03`, `04.2`, `05.1` |
| Hilo del pedido | Sin marca del paso en curso | La etiqueta del paso en curso con borde navy, puntada y brillo que respira dos veces; el total se resalta al cambiar sin moverse | `04.2-donde-va` |
| Encabezado | «4.1 · Logotipo» suelto bajo la marca | Etiqueta de papel con el número en azure | `04.3-tamano` |
| Bienvenida | Burbujas a la vez que la pregunta | Las burbujas suben una tras otra después de la pregunta | (con movimiento) |
| 404 / error | Plantilla genérica, botón de 36 px | La tela, el hilo suelto, pregunta en Playfair, botones de 56 px | `12-404` |
| Celular `/subir` | Gris liso, título en Geist | La tela, título en Playfair, zona de subida como papel cosido | `390x844/11-subir-sesion` |
| Desenfoques | 11 `backdrop-filter`/blur | Ninguno (velo translúcido de siempre) | visores, hilos |
| Botón deshabilitado | Franja gris rellena | Tela con contorno: «todavía no» sin gritar | `04.1-logotipo` |
| Barras al pie | Cortaban el contenido en seco | El contenido se desvanece en la tela encima de la barra | `04.1c-resultado` |
| Cinta de cobro | Montos en mono («$1 ,794.01») | Geist tabular | `05.1b-hoja-abajo` |
| Folio | El ojal pisaba los dígitos | Ojal arriba del texto | `05.4-comprobante` |
| Estudio de hilos | Caía en system-ui (pedía Montserrat) | Geist; se alinea al ancho del resto de 4.1 | `04.1d-hilos` |
| Cargas | Spinners y brillo blanco moviendo el fondo | Esqueletos con lavado navy y brillo azure por transform; foto de prenda con esqueleto | catálogo |

## Medido por código (antes → después, mismo recorrido)

Scroll de página 1.0 en todas las pantallas en las dos tablas; controles encimados 3 → 3
(1920) y 6 → 6 (iPad), los mismos; controles < 44 px 5 → 4 y 2 → 1 (sale el de la 404).
Ningún desborde nuevo. Los que quedan ya existían: «+/−» de la hoja (30×44), «Simular envío»
(222×36), zoom «2×» de Hilos (39×44) y el `<input>` oculto de /logotipo.

## Propuesto, no aplicado (toca `DEFINIDO-POR-DIEGO.md`)

- ⚠ **Ancho de la tira 4.1–4.4** igual en los cuatro sub-pasos (hoy cambia): roza
  `--alto-prenda-*` y el acomodo de 4.2/4.3 (19-oct).
- ⚠ **Paneles 4.3 e iPad de la hoja** que siguen bajo la barra: sólo se puso el degradado; acortar
  sería cambiar medidas fijadas (18-oct, 19-oct).
- ⚠ **Tablas de la hoja del pedido** (ritmo de renglones, encabezados): formato de Antonio, seis
  vueltas de Diego el 19-oct.
- «+/−» de la hoja a 44 px de ancho y «Simular envío» a 44 px de alto: piden cambiar medidas de
  la hoja y la cinta (19-oct).
- Acentos faltantes en la firma («Confirmacion», «posicion»): es copia legal provisional, no piel.
- 55 duraciones literales y ~73 sombras sueltas: se pueden llevar a la escala, hoja por hoja,
  cuando se toque cada pantalla; hacerlo de golpe mueve tiempos en pantallas ya aceptadas.
