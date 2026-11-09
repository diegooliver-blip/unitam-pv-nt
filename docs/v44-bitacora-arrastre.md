# v44 · Bitácora: arrastrar cae en la posición principal (2026-11-09)

## Causa raíz (una frase)

`claveDeOmision` (`Editor.tsx`, regla del 2026-10-30) escogía la posición al soltar entre TODAS las
subposiciones de la fila, filtradas por «que quepa el logotipo medido» y ordenadas por uso, sin mirar la
marca de principal del ERP (`EnListado`) ni quitar variantes: con un logotipo grande la principal salía del
filtro y el logotipo caía en una subposición de otra altura con su propio máximo. Los puntos de puño y de
espalda tenían su propia copia de «la más usada» (y la espalda se rellenaba con subposiciones sueltas).

Hipótesis del prompt: «el ancla más cercana» — **descartada** (el destino ya era el punto de la zona); «el
primer elemento de una lista sin orden» — **parcial** (había desempate por índice, pero no era la causa).

Rojo reproducido con datos reales (`evals/datos/reglas-posicion-principal.ts`, regla vieja copiada tal cual):
polo `PLCSCR0A3745U`, Pecho izquierdo, talla 0M: logotipo 6×4 → `0803U4` «Logotipo bordado lado izquierdo»;
logotipo 14×10 → `0801RP` «parte inferior izquierda». Barrido de la regla vieja contra la nueva en las 593
prendas: 90 zonas cambian de posición sólo por el tamaño del logotipo (14×10), 960 difieren aun sin logotipo.

## Decisiones y defaults tomados

1. **Criterio de «principal»** (default del prompt ajustado, a favor de la frase de negocio): el ERP no
   numera sus posiciones y `EnListado` no es único (hasta 5 por región; pecho derecho de la camisa trae 4).
   «La ClavePosic más baja» daba `08039D` «arriba del primer logotipo» — una subposición. Se tomó:
   tipo de bordado → sin variantes (TEXTO, 3D, girada) → marcadas `EnListado` si hay → más uso en la prenda →
   más uso general → `num_usos` → clave más baja. Camisa casual pecho derecho → `0803O2` «LOGOTIPO LADO
   DERECHO» (lo que Diego llama «Pecho derecho 1» y el n.º 1 de «Más posiciones»).
2. **Lado de «Pecho derecho»**: manda el ERP, no se invierte nada. En `pvuRegionPrenda` «Arriba de la Bolsa
   Derecho» tiene PoscLeft mediana 270 y la izquierda 350 (dibujo de 568 px): el ERP dibuja Pecho derecho del
   lado IZQUIERDO de la pantalla (el derecho de quien viste la prenda), igual que el estudio. Captura:
   `test-results/v72-…-ipad/subposicion.png` (el logotipo enfocado «Pecho derecho» está a la izquierda).
3. **Pedidos abiertos con subposición**: no se migran; R6 los ofrece pasar con «Pasar a [Zona] 1».
4. **Girado**: la copia `erp-posiciones-por-prenda.json` se exportó con `@pGirado = 3` y no guarda `Girado`
   por posición; se reconoce por el campo si viene (bridge vivo) o por «GIRAD» en la descripción. Hueco
   declarado.
5. **RENO / voz**: `clavePos` (`lib/reno/cerebro.ts`) traduce una ZONA nombrada a su principal con la misma
   función; una clave exacta se respeta. El motor no se tocó. Evals de RENO idénticas antes/después (las 2
   fallas de catálogo «pantalones de gabardina» y «bermudas caqui» ya estaban).
6. **Librería de arrastre**: el repo no usaba ninguna; sigue sin usarla.

## Lo que se borró

`puntoCercano`, `RADIO_IMAN` (componente), `destinoBajo`, `parteBajo`, `puntoBajo`, los dos efectos que
buscaban `[data-soltar-sobre]` en el documento, los dos juegos de manejadores de puntero (tira y logotipo
puesto) y el relleno de puntos de espalda con subposiciones. Gesto único: `useArrastreDelLogo.ts`; destino:
`lib/arrastre-destino.ts`; posición: `lib/posicion-principal.ts`.

## Fluidez (Chromium, CPU ×4, 180 movimientos, `e2e/v72-fluidez-del-arrastre.spec.ts`)

| | antes (46bb515) | después |
|---|---:|---:|
| Layouts durante el arrastre | 183–184 | 31–50 |
| Tareas largas (> 50 ms) | 1–3 (máx 68–71 ms) | 0–5 (máx 91 ms) |
| Cuadros por segundo arrastrando | 18.3–18.9 | 17.8–18.9 |
| Cuadros por segundo en reposo (referencia) | 17 | 15 |
| Lecturas del DOM por movimiento (código) | querySelectorAll + getBoundingClientRect de cada punto + elementFromPoint + re-render | 0 |

La meta de 55 fps **no se puede medir en este arnés**: la página QUIETA ya da 15–17 fps con CPU ×4 (headless,
sin GPU, animaciones del fondo). El arrastre no baja de esa referencia. El detector de «layout forzado»
(eventos Layout con pila) dio 0 en ambos: no es confiable; se reporta la cuenta por código.

## Pendiente en dispositivo (iPad real)

1. Arrastrar con el dedo un logotipo de la tira a Pecho derecho, Manga, Espalda: la página no se desplaza,
   el logotipo sigue al dedo sin saltos y la etiqueta de la zona se ve ARRIBA del dedo.
2. Lo mismo con Apple Pencil.
3. Agarrar un logotipo ya puesto y llevarlo a otra zona; soltarlo fuera de la prenda → regresa.
4. Pellizcar/ desplazar fuera del logotipo sigue funcionando.
5. Medir en Safari (Web Inspector → Timelines) un arrastre de 3 s: cuadros y tareas largas.
