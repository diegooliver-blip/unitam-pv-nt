# Rediseño total · 05 · Reglas del equipo de pantallas

Mundo: **«El pedido se cose»**. Contrato de dirección: `.impeccable/surfaces/src-routes-index-tsx.md`
(THESIS / OWN-WORLD / STORY / FIRST VIEWPORT). Léelo, junto con 01–04 de esta carpeta.

## Lo que pidió el dueño (literal, resumido)
Un CAMBIO TOTAL Y ABSOLUTO de todo el website: fondo blanco vivo; al entrar, «¿ya es cliente o es
nuevo?» con las dos opciones FLOTANDO; al elegir, se AVANZA a la siguiente sección; YA NO todo en
una sola pantalla ni scroll: el sistema presenta poco a poco cada sección y ACOMPAÑA; burbujas
flotando o hilos pidiendo solo lo IMPORTANTE; animaciones, efectos dinámicos, sentirse en un
website completamente nuevo. UNITAM vende uniformes y borda. Referencia de energía:
`C:\Users\SISTEMAS 11\PYTHONSQL-TUTOR` (Cosmos, Onboarding, Celebrations).

## Fundación (ya hecha, ÚSALA; no la dupliques)
`src/components/tela/` (index.ts): `TelaViva` (fondo; lo monta SOLO el armazón), `Escena`
(transición de paso; la usa el armazón y, dentro de una pantalla con sub-pasos, la pantalla),
`BurbujaOpcion`, `Pregunta`, `HiloDelPedido`, `Celebracion`, `Espera`; clases `tela-mundo`,
`tela-burbujas`, `tela-tarjeta`, `tela-boton-hilo`, `tela-campo`, `tela-chip` en
`src/styles-tela.css`. Muestra en `/tela` (solo desarrollo). Si necesitas una pieza nueva
compartida, créala en `src/components/tela/` con un nombre propio y dilo en el reporte.

## Reglas duras
1. **Una pregunta por pantalla, sin scroll** a 1180×820 y 820×1180. Lo que hoy es una pantalla
   larga se parte en sub-pasos con `Escena`. Si una lista es larga (catálogo), paginación o
   carrusel dentro del paso, nunca la página.
2. **Solo se pide lo IMPORTANTE** (ver 02-datos-obligatorios.md): lo que tiene omisión o se
   deduce no se pregunta; lo opcional se ofrece como «más opciones», plegado.
3. **La lógica no se toca** (lista NO MOVER en 01-mapa-tecnico.md). Cambia la piel y la
   secuencia de presentación, no el store, las reglas ni los cálculos. Montos del servidor.
4. **Los 6 taps intocables** siguen siendo toques separados y visibles, en el orden de hoy.
5. **Contratos de las pruebas** (03-contratos-de-las-pruebas.md): conserva los nombres
   accesibles, placeholders, labels y testids listados. Si uno no puede sobrevivir, cambia la
   prueba afectada (solo specs de TU pantalla) y explica por qué. NO edites `e2e/entrar.ts` ni
   `playwright.config.ts` (los integra el agente de pruebas); si hace falta, dilo en el reporte.
   Las pruebas corren con movimiento reducido (config global).
6. **Colores y tipografías solo de tokens** (`packages/design-system/tokens.css` vía
   `--tela-*`). Geist para trabajar, Playfair para la pregunta. Placeholders honestos visibles
   (`MarcaDemo`, «sin confirmar», «sin verificar»).
7. **Accesibilidad**: toque ≥ 44 px (56 px en el flujo principal), foco visible, contraste AA,
   `prefers-reduced-motion` respetado, sin bloquear el zoom.
8. **SSR**: nada de `window`/`localStorage` en render. Modales por `SobreLaPantalla`. Nada de
   `transform` en ancestros de modales fijos.
9. **Rendimiento de tablet**: sin blur a pantalla completa ni `backdrop-filter`; animaciones con
   transform/opacity; una sola `TelaViva` por pantalla (la del armazón).
10. Calidad: lee `…/impeccable/4.1.3/skills/impeccable/reference/craft-floor.md` antes de escribir.
11. Git: NO stash, NO checkout, NO commit. Comandos con timeout ≤ 5 min.

## Verificación de cada agente
`npx tsc --noEmit -p .` limpio, eslint y prettier en lo tuyo; dev server en TU puerto; captura tu
pantalla a 1180×820 y 820×1180 (config temporal de Playwright en el scratchpad
`C:\Users\SISTEM~1\AppData\Local\Temp\claude\C--Users-SISTEMAS-11-Documents-UNITAM-PRUEBA-2-PV-NT\fa3b7f1f-a187-4dbb-85d3-05f3798a4a5d\scratchpad\rediseno\<tu-carpeta>\`),
MIRA las capturas, corrige UNA vez; corre SOLO los e2e de tu pantalla (hay un build/preview que
comparte :4173: usa tu dev server con una config temporal apuntando a tu puerto, sin webServer).
Reporte ≤ 20 líneas: qué cambió, archivos, capturas, e2e, y lo que necesitas del armazón o de
otras pantallas.
