# 09 · Alta costura — el upgrade visual de «El pedido se cose» (2026-11-16)

Orden de Diego (2026-11-16): «quiero que se vea mucho más bonita la plataforma … animaciones que la
vuelvan más dinámica, pequeños elementos animados, manteniendo mismos procesos … colores,
animaciones, estilos, todo mejore y se sienta ultra high end … los menús tipo cristal … frosted
glass … todos los botones con buena jerarquía lógica visual … que cuando vaya paso a paso
avanzando sienta que va subiendo de nivel, un sentimiento de ganar algo». El ejemplo de los dos
mostradores en la portada «fue un ejemplo, no una orden».

## Qué es y qué no es

- **Es una elevación del mundo que ya existe** (`DESIGN.md`, «El pedido se cose»): tela blanca,
  hilo navy con etiquetas de papel, azure de puntada, Playfair para preguntar y Geist para trabajar.
  No se reemplaza el mundo: se le sube el acabado, como pasar de taller a sastrería.
- **No cambia ningún proceso.** Mismos pasos, mismos toques (los 6 taps intocables siguen), mismos
  textos de negocio, mismos `data-testid`. Si un e2e se rompe por un cambio visual, el cambio está mal.
- **No inventa colores.** Todo sale de `packages/design-system/tokens.css` y de mezclas
  `color-mix(in oklab, …)` de esos tokens. Los nuevos tokens (vidrio, elevación, movimiento) se
  declaran ahí, derivados de navy, azure y blanco.

## Las cuatro ideas

1. **Vidrio de aparador (frosted glass) con propósito.** El vidrio es el mostrador: todo lo que FLOTA
   sobre la tela (encabezado con el hilo del pedido, menús, hojas laterales, barras de acción fijas,
   modales, la ventana de personalizar) es vidrio esmerilado que deja ver la tela y la prenda detrás.
   Lo que está EN la tela (campos, tarjetas de prenda, burbujas) no es vidrio. Receta única:
   `--vidrio-fondo` (blanco 62–72 % con un toque de brand-50), `backdrop-filter: blur(18px)
   saturate(1.5)`, borde de 1 px blanco 60 % arriba y navy 8 % abajo (luz cenital), sombra de
   elevación en dos capas con desplazamiento. Fallback sin `backdrop-filter`: el mismo color a 94 %.
2. **Jerarquía de botones de cinco niveles**, la misma en toda la plataforma:
   - **Avanzar (CTA del paso)**: azure sólido de marca (regla vigente: azure = avanzar), texto
     blanco, 56 px, con «puntada» que se dibuja bajo el texto al presionarse y un brillo de luz que
     cruza UNA vez cuando el botón se habilita (el paso ya se puede cerrar).
   - **Principal / decidido**: navy sólido liso (DEFINIDO: navy liso, sin degradado).
   - **Secundario**: vidrio claro con borde de tela, texto navy.
   - **Terciario**: solo texto navy con subrayado de puntada azure al pasar/enfocar.
   - **Destructivo**: texto y borde `danger`; relleno sólo en la confirmación.
   Todos: presión con resorte (`scale(.97)`, `--ease-spring-press`), foco de 3 px azure, 44 px mínimo,
   estados deshabilitado / cargando / hecho definidos.
3. **Subir de nivel: cada paso cerrado se cose.** Al completar un paso, su etiqueta del hilo del
   pedido recibe una puntada que se cierra (trazo SVG que se dibuja), un sello con palomita y un
   pequeño estallido de 6–8 «hilos» que salen y se apagan (≤ 700 ms, nunca bloquea el toque). El
   indicador de avance del hilo se llena con un tramo de hilo nuevo. El total cambia con su cifra
   que rueda (ya existe `CifraQueCambia`). Al firmar y levantar, el momento grande: `Celebracion`
   elevada. Un solo momento por paso, nada de confeti en cada clic.
4. **La portada: dos mostradores.** «¿Ya es cliente o es la primera vez?» se responde con dos
   mostradores de vidrio de aparador, cada uno con su escena viva y quieta a la vez (respira):
   el de «Ya es cliente» con un carrete de hilo ya cosido y una etiqueta con ojal que se mece; el de
   «Es la primera vez» con una etiqueta en blanco y una aguja que da la primera puntada. Al tocar
   uno, ese mostrador crece hasta ocupar la pantalla (transición de vista / FLIP con
   `clip-path`), el otro se retira, y la escena se convierte en el paso 1. Debe seguir siendo UN
   toque y entrar en ≤ 600 ms.

## Movimiento

- Tesis: **el hilo**. Lo que entra se cose (trazo que se dibuja), lo que se decide se anuda (resorte
  corto), lo que flota se mece apenas. Nada de entradas genéricas iguales en cada sección.
- Tiempos de `tokens.css`: retroalimentación 100–150 ms, cambio de estado 240 ms, escena 620 ms,
  celebración ≤ 2.4 s y sólo en el cierre. Salir más rápido que entrar.
- **La animación nunca bloquea un toque** (C38) ni retrasa un resultado.
- **Movimiento reducido**: sin desplazamientos ni estallidos; se conservan cambios de color/opacidad
  que confirman la acción.
- **iPad**: transform/opacity/clip-path; `backdrop-filter` sólo en superficies flotantes (≤ 3 capas
  a la vez); nada de `will-change` permanente; los bucles se pausan fuera de pantalla.

## Navegador y detalles

Selección de texto, cursor, barras de desplazamiento, anillo de foco y números tabulares se tiñen
de la paleta. Cifras en `tabular-nums`. Íconos sólo de `lucide-react` con el mismo trazo.

## Cómo se verifica

- e2e existentes sin cambios en selectores ni flujo (los de cierre, v44, v72, v73, logotipo).
- Recorridos medidos (toques, segundos, INP, LCP) iguales o mejores: el upgrade no puede subir el INP
  arriba de 100 ms en iPad.
- axe sin violaciones nuevas de contraste.
