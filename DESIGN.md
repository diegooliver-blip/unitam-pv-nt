---
name: UNITAM PV-NT
description: El pedido se cose — levantamiento de pedidos en tablet de mostrador para las sucursales de Uniformes de Tampico.
colors:
  navy: "#081d3e"
  navy-ink: "#050f22"
  azure: "#1979c3"
  tela-blanca: "hsl(0 0% 100%)"
  brand-50: "hsl(217 77% 97%)"
  brand-200: "hsl(217 77% 85%)"
  success: "hsl(152 55% 40%)"
  warning: "hsl(38 92% 50%)"
  danger: "hsl(4 74% 52%)"
  estimado-bg: "hsl(38 92% 95%)"
  estimado-text: "hsl(30 80% 30%)"
typography:
  pregunta:
    fontFamily: "Playfair Display, Georgia, serif"
    fontSize: "clamp(2.2rem, 1.2rem + 3.4vw, 4.2rem)"
    fontWeight: 600
    lineHeight: 1.08
    letterSpacing: "-0.02em"
  pregunta-taller:
    fontFamily: "Playfair Display, Georgia, serif"
    fontSize: "clamp(1.9rem, 1rem + 2.6vw, 3.2rem)"
    fontWeight: 600
    lineHeight: 1.08
    letterSpacing: "-0.02em"
  monto:
    fontFamily: "Playfair Display, Georgia, serif"
    fontSize: "clamp(2rem, 4vw, 2.75rem)"
    fontWeight: 600
    lineHeight: 1
  opcion:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 600
    lineHeight: 1.2
  campo:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.375rem"
    fontWeight: 500
    lineHeight: 1.2
  ayuda:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 400
    lineHeight: 1.5
  body:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.95rem"
    fontWeight: 400
    lineHeight: 1.35
  etiqueta-valor:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.95rem"
    fontWeight: 600
    lineHeight: 1.25
  etiqueta-campo:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.72rem"
    fontWeight: 600
    letterSpacing: "0.06em"
  pie:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.72rem"
    fontWeight: 400
rounded:
  s: "10px"
  m: "18px"
  l: "28px"
  burbuja: "999px"
spacing:
  space-1: "4px"
  space-2: "8px"
  space-3: "12px"
  space-4: "16px"
  space-6: "24px"
components:
  boton-hilo:
    backgroundColor: "{colors.navy}"
    textColor: "{colors.tela-blanca}"
    typography: "{typography.opcion}"
    rounded: "{rounded.burbuja}"
    padding: "0 28px"
    height: "56px"
  boton-hilo-suave:
    backgroundColor: "{colors.tela-blanca}"
    textColor: "{colors.navy}"
    rounded: "{rounded.burbuja}"
    padding: "0 28px"
    height: "56px"
  burbuja:
    backgroundColor: "{colors.tela-blanca}"
    textColor: "{colors.navy-ink}"
    typography: "{typography.opcion}"
    rounded: "{rounded.l}"
    padding: "12px 24px"
    height: "56px"
  burbuja-grande:
    backgroundColor: "{colors.tela-blanca}"
    textColor: "{colors.navy-ink}"
    padding: "28px 24px"
    width: "clamp(236px, 27vw, 290px)"
  etiqueta-colgante:
    backgroundColor: "{colors.brand-50}"
    textColor: "{colors.navy-ink}"
    typography: "{typography.etiqueta-valor}"
    padding: "18px 14px 10px"
    height: "56px"
  campo:
    backgroundColor: "{colors.tela-blanca}"
    textColor: "{colors.navy-ink}"
    typography: "{typography.campo}"
    rounded: "{rounded.m}"
    padding: "0 22px"
    height: "64px"
  chip:
    backgroundColor: "{colors.tela-blanca}"
    textColor: "{colors.navy-ink}"
    rounded: "{rounded.burbuja}"
    padding: "0 18px"
    height: "44px"
  chip-activo:
    backgroundColor: "{colors.navy}"
    textColor: "{colors.tela-blanca}"
    rounded: "{rounded.burbuja}"
    padding: "0 18px"
    height: "44px"
  tarjeta:
    backgroundColor: "{colors.brand-50}"
    textColor: "{colors.navy-ink}"
    rounded: "{rounded.m}"
    padding: "20px 24px"
  boton-de-camisa:
    backgroundColor: "{colors.tela-blanca}"
    textColor: "{colors.navy}"
    rounded: "{rounded.burbuja}"
    size: "48px"
  marca-sin-confirmar:
    backgroundColor: "{colors.estimado-bg}"
    textColor: "{colors.estimado-text}"
    rounded: "{rounded.burbuja}"
    padding: "1px 8px"
---

# Design System: UNITAM PV-NT

## Overview

**Creative North Star: "El pedido se cose"**

Cada pregunta flota sola sobre una tela blanca viva, y cada respuesta se cose como una etiqueta
de papel colgada del hilo del pedido que cruza la parte alta de la pantalla. La colaboradora ve
una sola pregunta grande en Playfair, toca una burbuja, la pregunta se va hacia un lado, la
respuesta cae y se mece en el hilo, y llega la siguiente. El cliente, del otro lado del
mostrador, ve el pedido armarse como un tendedero de etiquetas: cliente, prendas, bordado,
entrega, total.

El mundo se dibuja entero en el navegador. La trama de sarga del suelo es CSS; los hilos que se
cosen solos, los botones de camisa y las agujas que flotan despacio son canvas; las puntadas son
bordes discontinuos. Los únicos rasters que se publican son las fotos del catálogo y la marca
UNITAM. Es un mundo claro y de un solo acento: navy para lo que ya se decidió, azure para el
hilo, la puntada y lo tocable.

La densidad es de mostrador, no de revista: una pregunta por pantalla, sin scroll de página, con
el trabajo (campos, tallas, cobro) en Geist y a tamaño de dedo. El movimiento cuenta la costura y
se apaga completo con movimiento reducido.

**Key Characteristics:**

- Suelo de tela blanca con trama de sarga dibujada en CSS; encima, un canvas vivo que deja libre
  la columna de lectura.
- Hilo del pedido navy arriba, con etiquetas de papel con ojal, cordón y puntada azure.
- Opciones como burbujas-carrete que flotan; la grande es redonda de verdad.
- Pregunta en Playfair, trabajo en Geist. Nunca al revés.
- Una pregunta por pantalla, sin scroll de documento, con 56 px en todo control de avance.
- Lo incompleto se dice en pantalla: «sin confirmar», «Foto pendiente», `MarcaDemo`.

## Colors

Un navy y un azure de marca leídos de unitam.com, sobre tela blanca pura; todo intermedio es una
mezcla `color-mix(in oklab, …)` de esos tokens, nunca un color nuevo. Fuente única:
`packages/design-system/tokens.css`; los alias `--tela-*` viven en `src/styles-tela.css`.

### Primary

- **Navy de hilo** (`navy`): el hilo del pedido, los cordones y ojales de las etiquetas, el
  relleno del botón-hilo, el chip o la talla ya elegidos, y la burbuja en el instante en que se
  toca. Navy quiere decir «esto ya se decidió» o «esto hace avanzar».
- **Tinta** (`navy-ink`): todo el texto de pregunta y de trabajo. Azulada, no negra.

### Secondary

- **Azure de puntada** (`azure`): la puntada discontinua bajo el botón-hilo y bajo cada etiqueta
  que llega, el nombre de campo de la etiqueta, los íconos de burbuja, la puntada activa del
  carrusel, el anillo de foco (3 px) y el cursor de los campos. Dibuja hilo y señala lo tocable;
  no rellena superficies grandes.

### Neutral

- **Tela blanca** (`tela-blanca`, `--tela-fondo`): el suelo y el cuerpo de burbujas, campos,
  chips y botones de camisa.
- **Papel de etiqueta** (`--tela-papel` = `brand-50` 60 % sobre blanco): etiquetas colgantes,
  tarjetas, el pie de la tarjeta de prenda, el total y el folio. Su borde es `--tela-papel-borde`
  (`brand-200` 70 % sobre blanco).
- **Texto secundario** (`--tela-texto-2` = navy 72 % sobre blanco): ayudas y subtítulos, teñidos
  del navy, nunca un gris de paleta.
- **Borde de tela** (`--tela-borde` = navy 14 % sobre blanco): el contorno de 1.5 px de todo
  control en reposo, y el relleno del botón-hilo deshabilitado.
- **Lavados** (`--tela-azure-suave` = azure 14 %; `--tela-navy-suave` = navy 8 %): el disco del
  ícono de burbuja, el halo de foco del campo, la selección de texto; el fondo de una foto que
  todavía no carga.

### Estado

- **Aviso** (`warning`, `--tela-aviso`): el borde discontinuo de todo lo pendiente o sin
  confirmar. Va con `estimado-bg` de fondo y `estimado-text` de texto.
- **Éxito** (`success`): el contorno del lienzo de la estación cuando el logotipo quedó listo.
- **Error** (`danger`): el borde del campo inválido y el botón que pierde un pedido.

### Named Rules

**La regla del hilo y la decisión.** El navy es lo decidido y lo que avanza; el azure es hilo,
puntada y foco. Una superficie que ni se decidió ni se toca no lleva ninguno de los dos: es tela
o papel.

**La regla de la mezcla.** Ningún color se escribe a mano. Si hace falta un intermedio, se mezcla
de un token con `color-mix(in oklab, …)`. El único literal tolerado es el tablero de
transparencia del resultado del logotipo.

## Typography

**Display Font:** Playfair Display 600 (fallback Georgia, serif) — `--tela-letra-pregunta`,
declarada en `tokens.css` como `--font-family-display`.
**Body Font:** Geist 400–700 (fallback ui-sans-serif, system-ui) — `--tela-letra-trabajo`.

**Character:** la pregunta habla en una serif de voz alta, con balance de renglón y a no más de
18 caracteres por línea; todo lo que se toca, se teclea o se cobra habla en una grotesca neutra.
El cambio de voz es la jerarquía.

### Hierarchy

- **Pregunta** (Playfair 600, `clamp(2.2rem, 1.2rem + 3.4vw, 4.2rem)`, 1.08, `-0.02em`,
  `max-width: 18ch`): la pregunta de cada momento. Entra palabra por palabra.
- **Pregunta de taller** (Playfair 600, `clamp(1.9rem, 1rem + 2.6vw, 3.2rem)`, dos renglones
  reservados): un escalón abajo cuando debajo va un catálogo o una herramienta. En horizontal
  bajo 900 px de alto, el cierre la baja a `clamp(2rem, 4.2vw, 2.75rem)`.
- **Monto** (Playfair 600, `clamp(2rem, 4vw, 2.75rem)`, 1): el total del cierre, en navy. Es la
  única cifra en Playfair, y no se anima.
- **Opción** (Geist 600, 20 px; 24 px en la burbuja grande): la etiqueta de una burbuja; el
  botón-hilo va a 18 px.
- **Campo** (Geist 500, 22 px): lo que se teclea; el buscador del catálogo, 19 px.
- **Ayuda** (Geist 400, 18 px, 1.5, 52ch): la línea bajo la pregunta.
- **Body** (Geist 400, 15 px, 1.35): subtítulos de burbuja, textos de modal y avisos (13 px).
- **Etiqueta** (Geist 600, 15 px valor · 11.5 px nombre de campo en mayúsculas, `0.06em`,
  azure): el nombre del dato y su valor dentro del papel colgante.
- **Pie** (Geist 400, 11.5 px, tabular): IVA, lista, serie y quién captura.

### Named Rules

**La regla de las dos voces.** Playfair solo para la pregunta, el título de una hoja o un modal,
y el monto total. Un botón, un campo, un chip o una cifra de renglón jamás van en Playfair.

**La regla de las mayúsculas de etiqueta.** Las mayúsculas solo existen como nombre de campo
dentro de una etiqueta de papel (con su valor debajo) y en el rótulo del carrete. Nunca encima de
una pregunta ni de un título: aquí no hay rótulos de sección.

**La regla del número quieto.** Todo valor, cuenta y precio va en `tabular-nums`.

## Layout

Un armazón del alto exacto de la ventana (`100dvh`) y sin scroll de página, en tres filas: la
banda de arriba (botones de camisa y marca · hilo del pedido · carrete del carrito), el momento
(la Escena, lo que queda) y el pie cosido por una puntada azure. En horizontal el hilo va en
medio de la banda; por debajo de 1024 px de ancho baja a su propia fila.

El momento centra su contenido en vertical (`align-content: safe center`). La pregunta va arriba,
el cuerpo en medio y el botón-hilo abajo a la derecha, con «Atrás» en variante suave a su lado.
El cierre fija el alto de cada sub-paso (`100dvh − 250 px`; `− 400 px` en vertical) y en
horizontal abre dos columnas: lista a la izquierda, total y acciones a la derecha. El catálogo
es un carrusel que mide lo que cabe (`--cols`, `--alto-tarjeta`) en lugar de crecer.

Rejilla de 4 px (`space-1`…`space-6`); los huecos de trabajo son de 8 a 16 px, los de las
burbujas `clamp(20px, 4vw, 48px)`. Se revisa a 1180×820 y a 820×1180.

### Named Rules

**La regla de una pregunta sin scroll.** Cada momento cabe entero en la ventana, en las dos
orientaciones, con su botón de avance visible. Cuando el contenido no cabe, el scroll se muda a
un panel interno acotado y la página no se mueve. Excepciones medidas (`.impeccable/review/INDICE.md`):
el momento del bordado (1.08–1.17; el QR llega a 1.59 en horizontal y 1.14 en vertical), la
lista de partidas del pedido (2.01 H / 1.44 V, con total y botón a la vista), la lista del
consentimiento (1.07–1.28), el carrito (1.03) y la caja de 10 px del envío al NT en el
comprobante. Una excepción nueva se mide y se escribe aquí; no se da por buena en silencio.

## Elevation & Depth

La profundidad es de tela: papel que cuelga, burbujas que flotan, botones cosidos encima. Tres
sombras por capas, todas teñidas del navy y todas con desplazamiento vertical. No hay blur ni
`backdrop-filter` en ningún lado: el velo de las hojas es navy al 42 %, sin desenfoque.

### Shadow Vocabulary

- **Cosida** (`--tela-sombra-1`): etiquetas, campos, chips, botones de camisa, tarjeta de prenda,
  botón-hilo suave; y la burbuja mientras se hunde.
- **Flotando** (`--tela-sombra-2`): burbujas en reposo, botón-hilo, tarjetas, el total.
- **Levantada** (`--tela-sombra-3`): la burbuja o el botón bajo el dedo, la hoja de prenda y del
  carrito, el folio cosido.

### Named Rules

**La regla del tacto.** La sombra cambia con el dedo: flotando en reposo, levantada al pasar, cosida
al hundirse (escala 0.95–0.97). Una superficie que no se toca no sube de nivel.

## Shapes

Radios de tela: 10 px para tallas, renglones y avisos; 18 px para tarjetas, campos y el total;
28 px para la burbuja; píldora completa para botón-hilo, chips, carretes y botones de camisa. La
burbuja grande es un círculo blando e irregular (`44% 56% 52% 48% / 48% 44% 56% 52%`), del mismo
alto que ancho.

La etiqueta colgante tiene las dos esquinas superiores cortadas en chaflán de 14 px y un ojal de
9 px; la del carrito, el chaflán a la izquierda. El contorno de todo control en reposo es de
1.5 px; el de papel, de 1 px. Las puntadas son `1.5px dashed` azure. Un aviso lleva el borde
completo alrededor, nunca una franja lateral.

## Components

### Buttons

- **Botón-hilo** (primario): píldora navy de 56 px de alto, `0 28px`, Geist 600 18 px en blanco,
  sombra flotando. Una puntada azure discontinua corre bajo el texto (22 px de margen, 9 px del
  borde). Al pasar se mezcla 12 % de azure y sube a levantada; al hundirse, escala 0.97.
  Deshabilitado (desde el 2026-10-20): tela con contorno de 1.5 px navy al 18 %, texto secundario,
  sin sombra ni puntada; ya no es una franja gris rellena.
- **Botón-hilo suave**: tela blanca, texto navy, contorno de 1.5 px, sombra cosida, sin puntada.
  Es «Atrás» y toda salida secundaria.
- **Botón de camisa**: círculo de 48 px (flechas del carrusel, 56 px), inicio y atrás en la
  banda. Contorno azure al pasar, escala 0.94 al hundirse.
- **Foco**: anillo azure de 3 px con 3–5 px de separación en todo control.

### Chips

- **Style:** píldora de 44 px (48 px en los carretes de categoría), tela blanca, contorno de
  1.5 px, Geist 500.
- **State:** elegido = relleno navy, texto blanco. El carrete de categoría lleva un disco de hilo
  azure de 12 px antes del nombre y su conteo en tabular al 60 %.

### Cards / Containers

- **Tarjeta de papel**: papel de etiqueta, borde de papel, 18 px de radio, sombra flotando,
  `20px 24px`.
- **Tarjeta de prenda**: foto arriba sobre lavado navy, pie de papel separado por una puntada
  discontinua, nombre a dos renglones y precio navy tabular. Al pasar sube 3 px y toma contorno
  azure. Sin foto, el hueco queda vacío con «Foto pendiente»; nunca una imagen de relleno.
- **Hoja** (prenda, carrito): tela blanca, sombra levantada, título en Playfair.
- **Modal**: hoja de 440 px que cae girando 1.5° en 420 ms, pregunta en Playfair 1.6 rem, dos
  botones-hilo iguales.

### Inputs / Fields

- **Style:** 64 px de alto, tela blanca, contorno de 1.5 px, radio de 18 px, Geist 500 22 px,
  cursor azure, sombra cosida.
- **Focus:** contorno azure más un halo de 4 px de lavado azure, y sube a flotando.
- **Error:** contorno `danger`.

### Navigation

- **Hilo del pedido**: una cuerda navy de lado a lado; vacío dice «Aquí se irá cosiendo el
  pedido». Cada respuesta cuelga como etiqueta con cordón de 18 px, ojal y nombre de campo
  azure. Tocar una etiqueta regresa a esa pregunta.
- **Pasos del cierre**: etiquetas chicas de 44 px con ojal; la actual toma borde navy y su
  puntada azure; las hechas rellenan el ojal de azure.
- **Carrete del carrito**: píldora de 48 px con bobina, rótulo «CARRITO» y cuenta azure.
- **Puntadas del carrusel**: guiones de 14 px; el activo, 28 px en azure.

### Burbuja-carrete (signature)

La opción. Tela blanca, contorno de 1.5 px, sombra flotando, ícono en disco azure de 44 px (64 px
en la grande). Se bambolea (6.5 s, 9 px arriba, 0.8°) con desfase entre hermanas, sin fin solo
mientras hay una pregunta a la vista y dos vueltas fuera de ella; se queda quieta bajo el dedo o
con foco. Al tocarse se hunde, se vuelve navy y vuela (440 ms, escala 1.6, se desvanece).

### Etiqueta colgante (signature)

Papel con chaflán, ojal, nombre de campo y valor a dos renglones. Cuando llega cae con resorte
(900 ms), se mece dos veces (1.4 s) y descansa en 0°; el cordón se estira (420 ms) y una puntada
azure se dibuja debajo (700 ms). Se mece solo al llegar: en reposo no se mueve.

### Movimiento

- **Escena**: el paso que llega entra 14vw desde el lado de la dirección, escala 0.97 → 1, en
  620 ms con `--ease-out-expo`; el que sale se va al lado contrario en el 80 % de ese tiempo. Ya
  quieto, sin transform residual.
- **Pregunta**: palabra por palabra, 700 ms, 55 ms entre palabras.
- **Espera**: un hilo azure discontinuo que corre (900 ms, lineal) sobre su rastro; con
  movimiento reducido, una aguja quieta.
- **Celebración**: puntadas y botones de camisa en canvas propio, 2.4 s con gravedad
  (110 pedido · 70 logotipo · 55 firma). Sin toques (`pointer-events: none`). Con el folio a la
  vista, el lienzo solo cubre la banda que hay encima de él: el folio, los montos y «Siguiente
  cliente» nunca quedan tapados. Los montos no se animan.
- **Tela viva**: 2–6 hilos y 6–22 flotantes según el área, DPR ≤ 2, en pausa con la pestaña
  oculta, la mitad menos si el cuadro pasa de 22 ms, y casi transparente en la columna de lectura
  (x 20–80 %, y 25–85 %).
- **Escala única** (`tokens.css`, 2026-10-20): instante 100 · rápido 140 · base 240 · lento 420 ·
  más lento 700 · escena 620 · celebración 2400 ms; curvas expo, quart, spring y
  `--ease-spring-press` (resorte con `linear()`). Utilidades en `src/styles-acabado.css`:
  `acabado-entra` (escalonada con `--retraso`), `acabado-presiona`, `acabado-levanta`,
  `acabado-resalta` (la cifra que cambió se resalta sin moverse) y `acabado-papel`.
- **Clima por paso**: cuatro lavados quietos dentro de la tela viva (cliente azure arriba a la
  izquierda, prendas navy desde abajo, bordado azure desde la derecha, cierre navy a los lados)
  que sólo cambian de opacidad; la etiqueta del hilo del paso en curso lleva borde navy y su
  puntada.
- **Movimiento reducido**: todo se apaga. La tela pinta un solo cuadro quieto, la escena solo
  cambia de opacidad (200 ms), las burbujas, etiquetas, palabras y esperas no se mueven, la
  celebración no lanza partículas y solo anuncia su mensaje al lector de pantalla.

### Placeholders honestos

- **Sin confirmar**: píldora de fondo `estimado-bg`, borde `1px dashed` de aviso y texto
  `estimado-text` (pie: «Sucursal · sin confirmar», «Quién atiende · sin capturar»). En una
  etiqueta colgante, la misma marca en chico dice que el valor es de ejemplo.
- **Aviso**: borde completo de 1 px discontinuo de aviso con triángulo; el error lleva borde
  sólido y círculo; la nota, borde azul. La forma dice el tono antes que el color.
- **Foto pendiente**: el hueco de la foto queda vacío y lo dice.
- **`MarcaDemo`**: el sello «demo» que acompaña a todo dato inventado, con su motivo en `title`.

## Do's and Don'ts

### Do:

- **Do** sacar todo color de `packages/design-system/tokens.css`, por sus alias `--tela-*`, y
  mezclar con `color-mix(in oklab, …)` cuando haga falta un intermedio.
- **Do** dibujar el mundo con CSS y canvas: trama, hilos, puntadas, botones de camisa, agujas.
- **Do** publicar como raster solo fotos de catálogo (`public/prendas/`) y la marca
  (`public/logo-unitam.png`, íconos de la app), cada uno con su procedencia registrada.
- **Do** dar a cada momento una sola pregunta en Playfair y hacer que quepa sin scroll de página;
  si no cabe, un panel interno acotado y medido.
- **Do** coser cada respuesta al hilo como etiqueta y dejar que regrese a su pregunta al tocarla.
- **Do** medir 56 px en todo control de avance y 44 px como mínimo absoluto.
- **Do** darle a cada animación su versión quieta en `prefers-reduced-motion`.
- **Do** marcar en pantalla lo pendiente, lo de ejemplo y lo inventado, con el motivo.

### Don't:

- **Don't** poner un rótulo en mayúsculas encima de una pregunta o de un título.
- **Don't** usar una franja lateral de color como aviso o énfasis: el borde va completo.
- **Don't** usar Playfair en un botón, un campo, un chip o una cifra de renglón.
- **Don't** usar blur ni `backdrop-filter`; el velo es navy translúcido.
- **Don't** animar un monto ni dejar que una celebración pase por encima de montos o del folio.
- **Don't** poner una imagen de relleno donde falta una foto.
- **Don't** dejar que la tela viva se mueva en la columna de lectura, ni que una etiqueta se meza
  en reposo.
- **Don't** bloquear el zoom de la página.
