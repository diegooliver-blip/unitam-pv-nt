---
name: UNITAM PV-NT
description: El mostrador de papel — levantamiento de pedidos en tablet para las 102 sucursales de Uniformes de Tampico.
colors:
  navy: "#081d3e"
  azure: "oklch(0.52 0.162 258)"
  primary: "oklch(0.29 0.072 258)"
  primary-foreground: "oklch(1 0 0)"
  background: "oklch(0.975 0.005 258)"
  foreground: "oklch(0.21 0.028 258)"
  card: "oklch(1 0 0)"
  muted: "oklch(0.945 0.007 258)"
  muted-foreground: "oklch(0.45 0.022 258)"
  border: "oklch(0.92 0.008 258)"
  input: "oklch(0.88 0.01 258)"
  brand-50: "oklch(0.96 0.022 258)"
  brand-100: "oklch(0.92 0.032 258)"
  success: "oklch(0.5 0.118 158)"
  warning: "oklch(0.8 0.135 70)"
  warning-foreground: "oklch(0.53 0.14 55)"
  destructive: "oklch(0.5 0.175 27)"
typography:
  display:
    fontFamily: "Playfair Display, Georgia, serif"
    fontSize: "1.5rem"
    fontWeight: 600
    lineHeight: 1.15
    letterSpacing: "-0.01em"
  headline:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "-0.026em"
  title:
    fontFamily: "Playfair Display, Georgia, serif"
    fontSize: "0.9375rem"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "normal"
  body:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.45
    letterSpacing: "normal"
  label:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.625rem"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "0.14em"
  data:
    fontFamily: "Geist Mono, ui-monospace, monospace"
    fontSize: "0.6875rem"
    fontWeight: 400
    lineHeight: 1.3
    letterSpacing: "normal"
rounded:
  sm: "0.125rem"
  md: "0.25rem"
  lg: "0.375rem"
  xl: "0.5rem"
  2xl: "0.625rem"
  3xl: "0.875rem"
  full: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "32px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primary-foreground}"
    rounded: "{rounded.xl}"
    padding: "0 32px"
    height: "48px"
  button-secondary:
    backgroundColor: "{colors.card}"
    textColor: "{colors.foreground}"
    rounded: "{rounded.xl}"
    padding: "0 16px"
    height: "44px"
  button-selected:
    backgroundColor: "{colors.brand-50}"
    textColor: "{colors.primary}"
    rounded: "{rounded.xl}"
    padding: "0 16px"
    height: "44px"
  card:
    backgroundColor: "{colors.card}"
    textColor: "{colors.foreground}"
    rounded: "{rounded.2xl}"
    padding: "16px"
  input:
    backgroundColor: "{colors.card}"
    textColor: "{colors.foreground}"
    rounded: "{rounded.xl}"
    padding: "10px 12px"
    height: "44px"
  chip:
    backgroundColor: "{colors.card}"
    textColor: "{colors.muted-foreground}"
    rounded: "{rounded.full}"
    padding: "8px 14px"
  answer-strip:
    backgroundColor: "{colors.navy}"
    textColor: "{colors.primary-foreground}"
    rounded: "{rounded.2xl}"
    padding: "12px 14px"
---

# Design System: UNITAM PV-NT

## Overview

**Creative North Star: "El mostrador de papel"**

Una escena navy, viva y con manchas de luz derivando despacio, y encima hojas de papel
blanco. Eso es todo el sistema. La escena es donde RENO pregunta y donde se está atendiendo;
el papel es el pedido y la mesa de trabajo. No es decoración que sean dos: el cliente, del
otro lado del mostrador, ve un documento de verdad tomando forma y, alrededor, una atención.

Por eso ninguna pantalla de taller —el catálogo, el estudio de bordado, el cierre— se repintó
para el fondo oscuro: se montan DENTRO de una hoja, donde el texto oscuro y los bordes claros
que ya tenían siguen leyéndose como siempre. La hoja es lo que hace que una pantalla densa de
mostrador no se sienta una terminal.

La densidad es alta y deliberada: esto se usa de pie, con el cliente enfrente y prisa
alrededor. El adorno se paga con tiempo de captura, así que la marca vive en el detalle
—la palabra en Playfair sobre un renglón de control en Geist, el orbe que respira, la franja
navy que contesta— y nunca en el volumen.

**Key Characteristics:**

- Escena navy continua; el fondo no parpadea entre pasos, solo cambia lo que flota encima.
- Hoja blanca `rounded-3xl` como contenedor de todo trabajo real.
- Un solo acento, el azure, y se gasta poco.
- Área de toque mínima de 44 px en todo control; 56 px en los del flujo principal.
- Números tabulares en todo el sistema: los precios y las medidas no bailan al cambiar.
- Lo estimado o incompleto va marcado en pantalla, siempre.

## Colors

Un azul de marca leído en vivo de unitam.com, sobre papel casi blanco con una gota de azul.
No hay una segunda familia de color: lo que no es navy, azure o papel, es estado.

### Primary

- **Navy de mostrador** (`#081d3e`): el color de la marca. Es el fondo de la escena, el relleno
  de lo que ya se decidió y la superficie de la franja que contesta. Cuando una superficie se
  pone navy, está diciendo «esto es la respuesta» o «este es el paso en el que vas».
- **Azure** (`oklch(0.52 0.162 258)`): lo tocable y lo vivo. Bordes de selección, texto de
  acción, el anillo de foco, el cursor de escritura, la selección de texto. Nunca decora.
- **Primario** (`oklch(0.29 0.072 258)`): el navy operativo de los botones y los estados
  activos. Es más claro que `#081d3e` a propósito: sobre papel, el navy puro se ve un agujero.

### Neutral

- **Papel** (`oklch(1 0 0)`): la hoja. Todo trabajo real pasa aquí.
- **Fondo** (`oklch(0.975 0.005 258)`): el papel de la app fuera de la escena. No es gris: lleva
  la misma gota de azul que todo lo demás.
- **Tinta** (`oklch(0.21 0.028 258)`): el texto. Azulado, no negro.
- **Tinta tenue** (`oklch(0.45 0.022 258)`): lo secundario, siempre derivado del mismo tono.
- **Línea** (`oklch(0.92 0.008 258)`) y **borde de campo** (`oklch(0.88 0.01 258)`).
- **Lavado de marca** (`brand-50`, `oklch(0.96 0.022 258)`): el tinte de lo seleccionado y de lo
  ya hecho. Es lo que evita tener que rellenar de azure todo lo que está activo.

### Estado

- **Éxito** (`oklch(0.5 0.118 158)`) · **Aviso** (`oklch(0.8 0.135 70)`, texto en
  `oklch(0.53 0.14 55)`) · **Destructivo** (`oklch(0.5 0.175 27)`).

### Named Rules

**La regla del ancla y la señal.** El navy ANCLA: lo lleva la superficie que carga una respuesta
o una decisión ya tomada. El azure SEÑALA: lo lleva lo que se puede tocar y lo que está vivo. Un
elemento que ni contesta ni se toca no lleva ninguno de los dos.

**La regla de la sola oscuridad.** Dentro de una hoja hay UNA superficie oscura como máximo. Si
dos franjas navy compiten en la misma pantalla, ninguna de las dos es la respuesta.

**La regla del tinte.** Sobre una superficie de color, el texto secundario se tiñe de esa
superficie (blanco a opacidad parcial sobre el navy), nunca de un gris de paleta. Un gris neutro
sobre azul se ve sucio y deja de seguir al fondo si el fondo cambia.

## Typography

**Display Font:** Playfair Display (fallback Georgia, serif) — `--font-marca`
**Body Font:** Geist (fallback ui-sans-serif, system-ui) — `--font-sans` / `--font-display`
**Mono Font:** Geist Mono — claves, SKUs y todo lo que se teclea igual a como se produce

**Character:** una serif editorial diciendo dónde estás parado y una grotesca neutra operando
todo lo demás. El contraste es la jerarquía: si algo está en Playfair es un mapa o un título;
si está en Geist, es trabajo.

### Hierarchy

- **Display** (Playfair 600, 24–32 px, 1.15): el título de una pantalla de taller —«Personaliza
  el bordado», «Lo que quedó»—.
- **Headline** (Geist 600, 24–30 px, `-0.026em`): la pregunta que hace RENO en la escena.
- **Title** (Playfair 600, 15–18 px): el título de un apartado dentro de una pantalla, y el
  nombre de cada paso del ajuste.
- **Body** (Geist 400, 13–14 px, 1.45): texto de control y de ayuda.
- **Label** (Geist 700, 10 px, `0.14em`, MAYÚSCULAS): rótulos de dato. Nunca un párrafo.
- **Data** (Geist Mono 400, 11 px): claves de posición, SKUs, folios.

### Named Rules

**La regla de las dos voces.** Playfair solo en títulos y en el mapa de la pantalla. Un botón, una
etiqueta de campo o una cifra JAMÁS van en Playfair: son controles, y un control con voz
editorial se lee como adorno.

**La regla del número quieto.** Todo el sistema va en `font-variant-numeric: tabular-nums`. Un
precio que cambia de ancho al recalcularse hace parpadear la fila entera.

## Layout

Contenedor de trabajo a `max-w-6xl`; las superficies de taller llegan a `max-w-[1500px]` cuando
llevan el documento al costado. La rejilla de trabajo es de dos columnas —mesa y documento— y
colapsa a una sola por debajo de `xl`, con el documento al pie: nunca desaparece.

El ritmo vertical es de 4 px. Los apartados se separan con AIRE (`mt-6` / `mt-7`), nunca con una
línea ni con un marco nuevo: ya hay bastantes cajas. Sobre cada título va más espacio que
debajo, para que el título pertenezca a lo que sigue y no a lo que terminó.

La orientación de la tablet cambia en las dos direcciones, así que ninguna medida crítica se
ata al ancho de la ventana: lo que tiene que medir centímetros se calcula en centímetros y se
convierte a porcentaje de la foto.

Breakpoints: `sm` 640 · `md` 768 · `lg` 1024 · `xl` 1280.

## Elevation & Depth

Sistema de sombras, no de líneas. Tres pasos, que son los tres estados que de verdad tiene una
superficie aquí: **apoyada** sobre el fondo, **levantada** de la mesa y **flotando** encima de
todo. Todas llevan desplazamiento vertical y desenfoque suave, y todas se tiñen del mismo navy
de la tinta —nunca de un negro neutro—.

### Shadow Vocabulary

- **Apoyada** (`--shadow-soft`: `0 1px 2px oklch(0.21 0.028 258 / 7%), 0 6px 16px -4px oklch(0.21 0.028 258 / 10%)`):
  la hoja de trabajo, las tarjetas de un paso, la cabecera de una herramienta cerrada.
- **Levantada** (`--shadow-lift`: `0 2px 4px oklch(0.21 0.028 258 / 8%), 0 14px 28px -8px oklch(0.21 0.028 258 / 16%)`):
  lo que se está tocando o lo que pide la mirada primero dentro de una pantalla.
- **Flotando** (`--shadow-glow`: `0 2px 4px oklch(0.21 0.028 258 / 10%), 0 28px 56px -14px oklch(0.21 0.028 258 / 22%)`):
  hojas modales, la franja navy de respuesta, el botón principal de un cierre.

### Named Rules

**La regla del halo prohibido.** Una sombra sin desplazamiento es decoración, no profundidad.
Si una superficie no está más arriba que otra, no lleva sombra: lleva borde.

## Shapes

Radios grandes y consistentes, sin esquinas vivas en ningún lado. La hoja de trabajo va a
`rounded-3xl`; las tarjetas y las franjas de dato a `rounded-2xl`; los controles a `rounded-xl`;
las fichas numeradas y los chips de filtro a `rounded-full`.

El borde es de 1 px y del color `--border` salvo cuando marca selección, y entonces es del
primario. **Nunca un borde lateral de color de más de 1 px**: una barra vertical tintada al lado
de una tarjeta es un recurso que este sistema no usa.

## Components

### Buttons

- **Shape:** `rounded-xl` (0.5 rem); los de acción principal de un cierre, `rounded-xl` con
  48 px de alto.
- **Primary:** relleno `--primary`, texto blanco, `.cta-primario`, sombra flotando.
- **Secondary:** papel con borde `--border`, texto tinta.
- **Selected / activo:** borde primario sobre `brand-50`, texto primario. Es el estado que más
  se usa en todo el sistema: seleccionar sin gritar.
- **Hover / Focus:** `:focus-visible` dibuja un anillo azure de 2 px con 2 px de separación. El
  resalte gris del tap va apagado: la respuesta la da `.press`.
- **Active:** `.press` baja la escala a 0.97 en 140 ms; `.touch` a 0.965. Todo control del flujo
  principal mide 56 px; el mínimo absoluto de cualquier control es 44 px.

### Chips

- **Style:** `rounded-full`, papel con borde, texto tenue.
- **State:** el seleccionado se rellena del primario con texto blanco, o se tiñe de `brand-50`
  con borde primario cuando conviven muchos en la misma fila.

### Cards / Containers

- **Corner Style:** `rounded-2xl`; la hoja mayor, `rounded-3xl`.
- **Background:** `--card` blanco puro sobre el fondo azulado.
- **Shadow Strategy:** apoyada por omisión; levantada solo si pide la mirada primero.
- **Border:** 1 px `--border`, siempre.
- **Internal Padding:** 16 px, 20–24 px desde `sm`.
- **Nunca una tarjeta dentro de otra tarjeta.** Si un panel ya dibuja sus propias secciones con
  borde y papel, lo que lo introduce es una CABECERA, no un marco que lo encierre.

### Inputs / Fields

- **Style:** papel, borde `--input` de 1 px (2 px en los campos de cantidad, que se tocan con el
  dedo), `rounded-xl`, 44 px de alto.
- **Focus:** el borde pasa a primario y se agrega `ring-4` del `--ring` al 20 %.
- **Caret:** azure. **Selección de texto:** lavado de azure al 26 %, translúcido para que
  funcione igual sobre papel y sobre la escena navy.

### Navigation (pasos)

Un camino, no un menú. Cada paso lleva una ficha numerada con tres estados: **hecho** (ficha
rellena de primario con palomita), **en el que vas** (tarjeta navy rellena, ficha invertida) y
**por hacer** (ficha en contorno sobre papel). Una línea de 2 px enlaza los pasos y se tiñe
conforme se avanza. En pantalla angosta solo crece el paso actual; los demás se reducen a su
ficha y conservan su nombre para lectores de pantalla.

### Signature: la franja de respuesta

La única superficie oscura dentro de una hoja. Rejilla de datos sobre navy con separadores de
1 px en blanco al 12 %, esquinas `rounded-2xl` y sombra flotando. El dato que contesta la
pregunta de mostrador va al doble de tamaño que los demás; los secundarios se tiñen del propio
navy. Existe para que cuatro cifras dejen de leerse como cuatro cajas más.

### Signature: el orbe

La presencia de RENO. Respira en reposo y viaja —con un FLIP medido, no una transición
declarativa— desde el centro de la pantalla en reposo hasta su hueco en la bienvenida. No se
desmonta nunca: es el mismo elemento del DOM, porque dos orbes con un fundido se ven como un
corte de edición y no como un plano continuo.

## Do's and Don'ts

### Do:

- **Do** montar toda pantalla de taller dentro de una hoja blanca sobre la escena navy.
- **Do** usar `brand-50` con borde primario para lo seleccionado; el relleno primario se reserva
  para lo que manda en esa pantalla.
- **Do** separar apartados con aire (`mt-6`/`mt-7`), y dejar más espacio arriba del título que
  debajo.
- **Do** teñir el texto secundario de la superficie sobre la que vive.
- **Do** marcar en pantalla todo dato estimado, genérico o pendiente, con el motivo escrito.
- **Do** mantener 44 px de área de toque como piso absoluto, aunque el círculo visible sea de 28.
- **Do** dibujar los íconos con Lucide, en un solo grosor de trazo.

### Don't:

- **Don't** poner una tarjeta dentro de otra tarjeta.
- **Don't** usar Playfair en un botón, una etiqueta de campo o una cifra.
- **Don't** meter dos superficies navy en la misma hoja.
- **Don't** separar apartados con marcos o líneas nuevas cuando el aire alcanza.
- **Don't** usar un gris neutro para el texto secundario sobre una superficie de color.
- **Don't** poner una sombra sin desplazamiento vertical.
- **Don't** usar un borde lateral de color de más de 1 px como recurso de énfasis.
- **Don't** bloquear el zoom de la página: una colaboradora con la vista cansada tiene derecho a
  acercar la pantalla.
- **Don't** inventar un color o una tipografía fuera de `packages/design-system/tokens.css`.
