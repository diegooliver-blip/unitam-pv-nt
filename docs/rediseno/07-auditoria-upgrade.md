# 07 · Auditoría para el upgrade estético (2026-10-20)

Fase 1 del prompt «Upgrade estético e inmersivo». **Sólo lectura: no se tocó código.**
Punto de regreso: tag `pre-upgrade-estetico` (19f9e52), subido a origin.
Capturas «antes»: `docs/rediseno/antes/{1920x1080,1080x810,390x844}/` (47, movimiento reducido,
build de pruebas sin ERP). ⚠ = toca algo de `docs/DEFINIDO-POR-DIEGO.md`: se propone, no se aplica.

## 0 · Lo intocable, en 10 líneas

1. Todo `DEFINIDO-POR-DIEGO.md`: medidas, colores y acomodos fijados (botón azure de 60–64 px del carrito, «Pagar ahora» navy, hoja del pedido, cinta de cobro al pie, miniatura del logo de 60 px, panel 4.3 sin scroll, `--alto-prenda-*`, filtro de género de 40 px…).
2. Lógica: `bridge/`, `src/lib/erp/`, `src/server/`, store, cálculo, firma, relevo, PDF, vector; en componentes mixtos, sólo piel.
3. Los 6 toques (consentimiento → activar → logo/texto → generar → firmar → confirmar), separados y sin preselección.
4. Contratos e2e: textos visibles, nombres accesibles, testids (`03-contratos-de-las-pruebas.md`); sin `nav[aria-label="Pasos del pedido"]`.
5. Toque ≥ 44 px (56 px en el flujo), burbujas > 200 px de alto, una pregunta por pantalla sin scroll.
6. Color y letra sólo de `tokens.css` (mezclas con `color-mix`); Playfair sólo en pregunta, título y total; Geist para el trabajo.
7. **DESIGN.md: «los montos no se animan»** y «sin blur ni backdrop-filter».
8. Placeholders honestos visibles (`MarcaDemo`, «sin confirmar», «Foto pendiente»): nunca se esconden por estética.
9. SSR sin `window`/`localStorage` en render; modales por `SobreLaPantalla`; nada de `transform` en ancestros de `fixed`; una sola `TelaViva`.
10. Sin dependencias nuevas, commits sin atribución, sin deploy sin aprobación.

## 1 · Decisiones que necesito de ti antes de la Fase 2

| # | Choque | Propuesta |
|---|---|---|
| D1 | El prompt pide **dígitos rodantes en montos**; DESIGN.md y `04-camino-rapido.md` dicen «los montos NO se animan». | Mantener la regla: sólo un **resaltado breve** (fondo que se apaga, 400 ms) en la cifra que cambió, sin mover los dígitos. Si quieres los rodantes, se cambia DESIGN.md con tu orden. |
| D2 | **Clima por paso** (tono de tela e hilo distinto por paso) vs DESIGN.md «un mundo claro y de un solo acento: navy decide, azure es hilo». | Clima **muy sutil**: sólo el lavado de la tela (2–4 % de mezcla) y la puntada del paso actual, siempre navy/azure. Nada de colores nuevos. |
| D3 | `tokens.css` declara **Montserrat** como fuente base y no se carga; la app usa Geist (PRODUCT.md: «Geist para interfaz» es decisión de marca). | Declarar Geist en `tokens.css` y dejar Montserrat como alias muerto documentado. Cambia un archivo de marca: confírmalo. |
| D4 | `estimado`, aviso y éxito usan Tailwind `bg-success/10`, `text-amber-*` en 3 archivos. | Pasarlos a tokens de estado. Es piel, pero cambia matices visibles. |

## 2 · Hallazgos

### ALTO

**A1 · Tres rampas de color que no coinciden.** `tokens.css` (hsl 217, navy `#081d3e`, azure `#1979c3`), `src/styles.css:56-62,86-122` (oklch; 200/400/600 en tono **cálido 60–90**, `--primary` más claro que el navy, `--azure`/`--ring oklch(.52 .162 258)` **no es el azure de marca**) y los alias `--tela-*` (hex directos). `tokens.css` entra como `layer(tokens)` y el `:root` sin capa de `styles.css` le gana.
- Se ve en: `05.1b-hoja-abajo.png` — «CONFIRMAR TELA DE MUESTRA» sale en un azul eléctrico que no es el de marca (`bg-azure`, `TelasDeMuestra.tsx:448`).
- Arreglo: una sola rampa; `--azure`, `--primary`, `--ring`, `--brand-*` de `styles.css` pasan a ser **alias** de `tokens.css`. Paso 1 de la Fase 2 con capturas antes/después pixel a pixel; donde cambie un pixel, se dice.

**A2 · Paneles cortados por la barra de abajo a 1920×1080.** El contenido sigue debajo de la barra fija sin pista de que hay más:
- `04.1b-procesando` (el lienzo del escáner se corta), `04.1c-resultado` (las tres imágenes se cortan a la mitad), `04.2-donde-va` (la tira de vistas queda tras la barra), `05.4-comprobante` (la columna «La entrega a Diseño» se corta bajo «Imprimir»), `04.1d-hilos` (el encabezado de la ficha queda tapado arriba).
- iPad: `1080x810/04.3-tamano` (el menú sigue bajo «Generar»), `05.1-hoja-del-pedido` (las cifras del producto bajo el pie).
- Arreglo de piel: degradado de borde («hay más») en el panel con scroll y `scroll-padding` para que el último renglón no quede bajo la barra. ⚠ 4.3 y la hoja tienen medidas fijadas (18-oct, 19-oct): ahí sólo el degradado, sin cambiar alturas.

**A3 · 404 y error genéricos** (`__root.tsx:16-76`): shadcn puro (`bg-background`, `rounded-md`, `bg-primary`), botón de 36 px (< 44), sin tela ni Playfair (`12-404.png`). Arreglo: llevarlos al mundo tela (pregunta en Playfair, hilo suelto/aguja dibujada en CSS/SVG, botón-hilo de 56 px). Mismos textos.

**A4 · `/subir/$sesion` (primera impresión del cliente en su celular)** sin el lenguaje de la marca (`390x844/11-subir-sesion.png`): fondo gris liso, título en Geist, caja punteada genérica. Arreglo: tela blanca con trama, título en Playfair, zona de subida como «etiqueta de papel» con puntada azure, estado de envío con la aguja de `Espera`. ⚠ «Sin avisos de Supabase al cliente» (05-oct) se respeta.

### MEDIO

**M1 · Movimiento sin escala.** Tokens 120/200/320/480 ms pisados por 140/240/420/700; **55 duraciones literales**; 6 curvas sueltas; `motion.ts` con valores fijos. Animaciones que no son transform/opacity: `filter: blur` (styles-bordado:193, styles-tela:190), `box-shadow` (hilos:967), `background-position` ×4, `width` en transiciones (hilos:562, styles-bordado:2085/2512, `PasosDelAjuste.tsx:211`). Arreglo: escala única (instante 100 · rápido 180 · normal 280 · escena 620 · celebración 2400) y 3 curvas, mapeando los literales al token más cercano (diferencias ≤ 40 ms, imperceptibles); los blur/width animados → transform/opacity.

**M2 · Sombras: tres sistemas** (`--shadow-*` gris de tokens, `--shadow-soft/lift/glow` de styles.css, `--tela-sombra-1/2/3`) + **~73 ad hoc** y negras puras (styles.css:419,427). Arreglo: los tres niveles `--tela-sombra-*` (teñidos de navy) como única escala; los demás, alias.

**M3 · Radios: ~40 valores efectivos.** `999px` literal ×75, `rounded-xl` ×243, etc. Arreglo: jerarquía control 10 · tarjeta 18 · panel 28 · píldora; alias de Tailwind `rounded-*` a esa escala. Sin cambiar radios de lo fijado por Diego.

**M4 · Blur y backdrop-filter** pese a DESIGN.md: `styles.css:444` (encabezado), `styles-escena.css:123,165,278,289`, `styles-bordado:1792`, `hilos.css:832,945`, y `backdrop-blur` en 7 componentes (CarritoHoja, VisorDeVistas, Editor…). Cuesta en tablet. Arreglo: velo navy translúcido sin desenfoque.

**M5 · Mezcla de fuente monoespaciada en texto corrido.** «Arte del cliente», «Nuevo · clave pendiente», la línea del cargo de digitalización y el TOTAL de la cinta (`$1,794.01` con espaciado de máquina) salen en Geist Mono (`04.1c`, `04.3`, `05.1b`). `hilos.css:17` pide Montserrat → cae a system-ui. Arreglo: mono sólo para claves y folios; cifras en Geist `tabular-nums`. ⚠ El código del pedido «en mono» (15-oct) se queda en mono.

**M6 · Estados de carga.** `Esqueleto` existe y **no se usa**; 29 spinners en 9 archivos. La `.skeleton` sí imita layout en 6 sitios. Arreglo: esqueletos con la forma de cada vista (tarjeta de prenda, renglón de cliente, imagen del logo) con brillo de marca por `transform`; spinners → aguja de `Espera`.

**M7 · Capas mezcladas.** `text-muted-foreground` ×475 en 81 archivos; `tela-*` sólo en ~40 de 141 componentes; color/sombra inline en ~10 archivos. Arreglo progresivo, por pantalla: `--muted-foreground` como alias de `--tela-texto-2` (un solo cambio, cero archivos tocados) y lo inline a clases.

**M8 · Barra de «Siguiente» deshabilitada en 4.1** (`04.1-logotipo`): franja gris de lado a lado que pesa más que la pregunta. Arreglo: estado deshabilitado más ligero (contorno de tela, sin relleno). ⚠ «Un solo botón de avanzar · Siguiente: dónde va» (07-oct/15-oct): no se cambia texto, lugar ni tamaño; sólo el tono deshabilitado.

**M9 · Tira de sub-pasos 4.1–4.4 cambia de ancho y posición** entre pantallas (completa en 4.1, a la izquierda en 4.2, centrada en 4.3/4.4). Arreglo: mismo ancho y alineación en los cuatro. Comprobar que no rompe `--alto-prenda-*` (19-oct).

**M10 · Folio del comprobante:** el ojal de la etiqueta cae encima de los dígitos (`05.4-comprobante`: «PB3482410…»). Arreglo: ojal fuera del texto.

### BAJO

**B1 · Hilo del pedido:** etiquetas llegan con resorte, pero no hay «puntada que se dibuja» al completar un paso ni brillo del paso actual. Arreglo: `stroke-dashoffset` (ya hay 7 animaciones así) + brillo con `opacity`. ⚠ «Las etiquetas sólo regresan a un paso ya pasado» (15-oct) se respeta.

**B2 · Encabezado:** «1 · Cliente» flota bajo el logo, chico y sin relación con el hilo; el wordmark unitam se ve pequeño. Arreglo: alinear la etiqueta del paso a la línea base del logo y darle peso de «etiqueta de campo».

**B3 · Bienvenida y preguntas:** mucha tela vacía arriba (la pregunta empieza a 360 px). Entrada ya escalonada; falta respuesta táctil más clara (sombra levantada → cosida). Arreglo: coreografía pregunta → burbujas con `--retraso` por índice.

**B4 · Hoja del pedido, tablas:** encabezados de tabla en mayúsculas grises chicos, renglones sin ritmo. ⚠ Formato de Antonio y medidas (19-oct, 6 vueltas): sólo tipografía/espaciado interno, nada de columnas ni anchos.

**B5 · Textos con acentos faltantes** («Confirmacion», «posicion», «produccion» en `05.2-firma`). Es copia, no piel: lo marco; lo arreglo sólo si lo apruebas (revisar que ninguna e2e lo busque).

**B6 · Celebración** ya usa puntadas y botones de camisa en canvas: se queda; sólo afinar colores a la rampa única.

## 3 · Lo que NO se va a tocar aunque el prompt lo sugiera

- «Volar al carrito con estela más fina»: el destino `#icono-carrito` y el helper se quedan; sólo la piel de la estela.
- Chips de talla «con resorte»: se puede, pero la talla se elige con UN toque y `chip-talla` no cambia.
- Transición direccional del carrusel del catálogo: sí, por `transform`, sin tocar `medir` de `Paso2Prendas.tsx` (⚠ 11 columnas × 2 filas, 16-oct).

## 4 · Línea base de pruebas

Suite completa sobre `19f9e52` (antes de tocar nada), 3 workers, 46 min: **502 pasan · 36 fallan · 24 omitidas · 2 sin correr**. Estos 36 ya fallaban; cualquier otro fallo después del upgrade es del upgrade.

- `[horizontal-1920x1080] › e2e/ficha.spec.ts:105:1`
- `[horizontal-1920x1080] › e2e/ficha.spec.ts:62:1`
- `[horizontal-1920x1080] › e2e/hilos-y-tela.spec.ts:183:3 › La Ficha de Logotipo`
- `[horizontal-1920x1080] › e2e/logotipo.spec.ts:108:1`
- `[horizontal-1920x1080] › e2e/logotipo.spec.ts:195:1`
- `[horizontal-1920x1080] › e2e/logotipo.spec.ts:52:1`
- `[horizontal-1920x1080] › e2e/momentos.spec.ts:29:1`
- `[horizontal-1920x1080] › e2e/momentos.spec.ts:42:1`
- `[horizontal-1920x1080] › e2e/pipeline-en-worker.spec.ts:106:3`
- `[horizontal-1920x1080] › e2e/v36-integracion-enganches.spec.ts:125:1`
- `[horizontal-1920x1080] › e2e/v36-integracion-paquete-de-diseno.spec.ts:111:1`
- `[horizontal-1920x1080] › e2e/v36-portal-decision-del-vector.spec.ts:138:3 › La decisión del vector`
- `[horizontal-1920x1080] › e2e/v36-portal-decision-del-vector.spec.ts:192:3 › La decisión del vector`
- `[horizontal-1920x1080] › e2e/v36-portal-decision-del-vector.spec.ts:91:3 › La decisión del vector`
- `[horizontal-1920x1080] › e2e/v36-portal-logotipo.spec.ts:242:3 › El portal del logotipo`
- `[horizontal-1920x1080] › e2e/v36-portal-logotipo.spec.ts:288:3 › El portal del logotipo`
- `[horizontal-1920x1080] › e2e/v36-portal-logotipo.spec.ts:313:3 › El portal del logotipo`
- `[horizontal-1920x1080] › e2e/v36-portal-logotipo.spec.ts:325:3 › El portal del logotipo`
- `[horizontal-1920x1080] › e2e/v36-portal-logotipo.spec.ts:377:3 › El portal del logotipo`
- `[horizontal-1920x1080] › e2e/v36-portal-logotipo.spec.ts:422:3 › El portal del logotipo`
- `[horizontal-1920x1080] › e2e/v36-portal-logotipo.spec.ts:464:3 › El portal del logotipo`
- `[horizontal-1920x1080] › e2e/v36-portal-logotipo.spec.ts:80:3 › El portal del logotipo`
- `[horizontal-1920x1080] › e2e/v40-render-por-prenda.spec.ts:42:1`
- `[horizontal-1920x1080] › e2e/v54-atras-desde-la-firma.spec.ts:100:3`
- `[ipad] › e2e/ajuste-logo.spec.ts:106:1`
- `[ipad] › e2e/ficha.spec.ts:105:1`
- `[ipad] › e2e/ficha.spec.ts:62:1`
- `[ipad] › e2e/flujo-automatico.spec.ts:59:1`
- `[ipad] › e2e/momentos.spec.ts:29:1`
- `[ipad] › e2e/momentos.spec.ts:42:1`
- `[ipad] › e2e/pipeline-en-worker.spec.ts:106:3`
- `[ipad] › e2e/v36-portal-logotipo.spec.ts:422:3 › El portal del logotipo`
- `[ipad] › e2e/v36-portal-logotipo.spec.ts:464:3 › El portal del logotipo`
- `[ipad] › e2e/v36-portal-zoom-extremo.spec.ts:44:1`
- `[ipad] › e2e/v42-simular-envio-nt.spec.ts:30:1`
- `[ipad] › e2e/v43-alarma-lleva-y-regresa.spec.ts:67:1`

## 5 · Orden propuesto (tras tu aprobación)

Fase 2 en 3 commits verificables por capturas: (1) rampa única + alias, (2) escala de movimiento + sombras + radios como alias, (3) clima por paso según D2.
Fase 3, un commit por pantalla: armazón/hilo → 404/error → `/subir` → bienvenida → cliente → prendas → bordado → cierre → estados → `/logotipo`.
